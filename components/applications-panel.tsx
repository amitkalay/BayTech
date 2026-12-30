"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { ApplicationPlan } from "@/lib/application-plan";
import type { ApplicationRecord, ApplicationStatus, CandidateProfile, SavedAnswers } from "@/lib/auto-apply";
import { extensionInstalled, fillApplication, submitApplication } from "@/lib/extension-bridge";
import { browserClient } from "@/lib/supabase/browser";
import { CodeForm } from "./code-form";
import { QuestionForm } from "./question-form";

type PlanResult = { id: string; plan?: ApplicationPlan; problem?: "closed" | "unavailable" };
type SendResult = { outcome?: "submitted" | "not_sent" | "unconfirmed"; reason?: string; error?: string };
type Message = { tone: "ok" | "error"; text: string };

const UNCONFIRMED = "BayTech pressed submit but didn’t see the employer’s confirmation. Check your email before trying again.";
/** A server run stops waiting for a code before this. */
const CODE_WAIT_MS = 5 * 60_000;
const weekLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

async function base64(blob: Blob) {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(",") + 1);
}

export function ApplicationsPanel({ profile, applications, missing, reload }: {
  /** The saved profile, not unsaved edits. */
  profile: CandidateProfile;
  applications: ApplicationRecord[];
  /** Message naming required details the saved profile lacks, if any. */
  missing: string | null;
  reload: () => Promise<void>;
}) {
  const [plans, setPlans] = useState<Record<string, PlanResult>>({});
  const [extension, setExtension] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [notes, setNotes] = useState<Record<string, string>>({});
  const fromServer = profile.server_apply === true;
  const waiting = applications.filter((item) => item.status === "ready").map((item) => item.id).join(",");

  const loadPlans = useCallback(async () => {
    const response = await fetch("/api/account/plans", { cache: "no-store" });
    const data = await response.json().catch(() => ({})) as { plans?: PlanResult[]; error?: string };
    if (!response.ok || !data.plans) throw new Error(data.error ?? "The application forms couldn’t load just now.");
    setPlans(Object.fromEntries(data.plans.map((result) => [result.id, result])));
  }, []);

  useEffect(() => {
    let active = true;
    const check = () => extensionInstalled().then((installed) => { if (active) setExtension(installed); });
    check();
    // Notices an extension installed in another tab.
    window.addEventListener("focus", check);
    return () => { active = false; window.removeEventListener("focus", check); };
  }, []);

  useEffect(() => {
    if (!waiting || missing) return;
    let active = true;
    // Deferred so the effect only reacts to the finished request.
    Promise.resolve().then(loadPlans).catch((error: Error) => { if (active) setMessage({ tone: "error", text: error.message }); });
    return () => { active = false; };
  }, [waiting, missing, loadPlans]);

  const awaitingCode = (item: ApplicationRecord) => item.status === "submitting" && Boolean(item.code_requested_at)
    && now - new Date(item.code_requested_at!).getTime() < CODE_WAIT_MS;
  const watching = fromServer && (busy !== null || applications.some(awaitingCode));

  // While BayTech's server works, its requests for a code show up here.
  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(() => { setNow(Date.now()); reload().catch(() => {}); }, 3_000);
    return () => clearInterval(timer);
  }, [watching, reload]);

  const ready = applications.filter((item) => item.status === "ready" && plans[item.id]?.plan?.open.length === 0);

  async function patch(id: string, status: ApplicationStatus, note?: string) {
    const response = await fetch("/api/account/applications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, status, note }) });
    if (!response.ok) {
      const data = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(data.error ?? "We couldn’t update that role just now.");
    }
  }

  async function change(id: string, status: ApplicationStatus) {
    try {
      await patch(id, status);
      setMessage(null);
      await reload();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    }
  }

  async function findMatches() {
    if (missing) return setMessage({ tone: "error", text: missing });
    if (!profile.auto_apply_enabled) return setMessage({ tone: "error", text: "Turn on weekly auto-apply and save your profile first." });
    setBusy("Finding your matches…");
    setMessage(null);
    try {
      const response = await fetch("/api/account/picks", { method: "POST" });
      const data = await response.json() as { queued?: number; error?: string };
      if (!response.ok) throw new Error(data.error ?? "We couldn’t find matches just now.");
      setMessage({ tone: "ok", text: data.queued ? `Found ${data.queued} new ${data.queued === 1 ? "match" : "matches"}.` : "No new matches this week. You’re at your weekly limit or have seen every match." });
      await reload();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function saveAnswers(answers: SavedAnswers) {
    try {
      const response = await fetch("/api/account/answers", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ answers }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "We couldn’t save that just now.");
      await loadPlans();
      setMessage({ tone: "ok", text: "Answers saved." });
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    }
  }

  /** Pilot: BayTech's server fills and submits the form. */
  async function applyFromServer(item: ApplicationRecord) {
    if (missing) return setMessage({ tone: "error", text: missing });
    setMessage(null);
    setBusy(`Applying to ${item.company}…`);
    let note: string | null = null;
    try {
      const response = await fetch("/api/account/applications/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: item.id }) });
      const result = await response.json().catch(() => ({})) as SendResult;
      if (result.outcome === "submitted") setMessage({ tone: "ok", text: `Applied to ${item.title} at ${item.company}.` });
      else if (result.outcome === "unconfirmed") setMessage({ tone: "error", text: UNCONFIRMED });
      else if (result.outcome || result.error) note = `Not sent. ${result.reason ?? result.error ?? "The form didn’t accept an answer."}`;
      else throw new Error();
    } catch {
      setMessage({ tone: "error", text: "BayTech lost track of this one. Refresh in a few minutes to see whether it was sent." });
    } finally {
      setNotes((current) => ({ ...current, [item.id]: note ?? "" }));
      setBusy(null);
      await reload().catch(() => {});
    }
  }

  async function applyAll() {
    if (missing) return setMessage({ tone: "error", text: missing });
    setMessage(null);
    let sent = 0;
    const problems: Record<string, string> = {};
    try {
      setBusy("Getting your resume…");
      const { data: file } = await browserClient()?.storage.from("resumes").download(profile.resume_path!) ?? { data: null };
      if (!file) throw new Error("Your resume couldn’t load. Upload it again, then retry.");
      const resume = { name: profile.resume_filename ?? "resume.pdf", type: file.type, base64: await base64(file) };
      for (const [index, item] of ready.entries()) {
        setBusy(`Applying to ${item.company} (${index + 1} of ${ready.length})…`);
        const plan = plans[item.id].plan!;
        const filled = await fillApplication({ url: plan.formUrl, fields: plan.fields, resume });
        if (!filled.ok) {
          problems[item.id] = `Not sent. ${filled.reason}`;
          continue;
        }
        // Recorded before the form is sent, so a crash here can't lead to a second application.
        await patch(item.id, "submitting", UNCONFIRMED);
        const result = await submitApplication();
        if (result.outcome === "submitted") {
          await patch(item.id, "submitted");
          sent += 1;
        } else if (result.outcome === "not_sent") {
          await patch(item.id, "ready");
          problems[item.id] = `Not sent. ${result.reason ?? "The form didn’t accept an answer."}`;
        }
      }
      setMessage({ tone: sent ? "ok" : "error", text: sent === ready.length ? `Applied to ${sent} ${sent === 1 ? "role" : "roles"}.` : `Applied to ${sent} of ${ready.length} roles. The others need you, as noted below.` });
    } catch (error) {
      setMessage({ tone: "error", text: `${sent ? `Applied to ${sent}, then stopped. ` : ""}${(error as Error).message}` });
    } finally {
      setNotes(problems);
      setBusy(null);
      await reload();
    }
  }

  function statusOf(item: ApplicationRecord): string {
    if (item.status === "submitted") return "Applied";
    if (item.status === "skipped") return "Skipped";
    if (awaitingCode(item)) return "Needs your code";
    if (item.status === "submitting") return busy && fromServer ? "Sending" : "Check this one";
    const result = plans[item.id];
    if (!result) return "Queued";
    if (result.problem) return result.problem === "closed" ? "Closed" : "Finish by hand";
    const count = result.plan!.open.length;
    return count ? `Needs ${count} ${count === 1 ? "answer" : "answers"}` : "Ready to apply";
  }

  return (
    <section className="account-card">
      <div className="account-heading">
        <div><p className="section-kicker">Auto-apply</p><h2>Your top matches</h2></div>
        <button type="button" className="account-quiet" onClick={findMatches} disabled={busy !== null}>Find my top {profile.weekly_limit}</button>
      </div>
      {missing && <p className="account-error" role="alert">{missing}</p>}
      {fromServer
        ? <p className="account-note"><strong>Pilot:</strong> BayTech’s server fills in and submits each form, with nothing to install. Keep this page open: if Greenhouse emails you a code, enter it here within about 3 minutes. Employers may see that the application came from a data center. You never apply to the same role twice.</p>
        : <p className="account-note">BayTech fills in each employer’s form with your saved details and submits it from your browser. If an employer asks you to verify yourself, the tab stays open for you to finish. You never apply to the same role twice.</p>}
      {!fromServer && extension === false && <p className="account-note">Applying needs the BayTech extension for Chrome on a computer. <Link href="/extension" target="_blank">Install it</Link>, then come back to this tab.</p>}
      <div className="account-actions">
        {fromServer ? busy && <p className="account-note" role="status">{busy}</p> : (
          <button type="button" className="account-primary" onClick={applyAll} disabled={busy !== null || !extension || ready.length === 0 || Boolean(missing)}>
            {busy ?? (ready.length ? `Apply to ${ready.length} ${ready.length === 1 ? "role" : "roles"} now` : "Apply now")}
          </button>
        )}
        {message && <p className={message.tone === "ok" ? "account-ok" : "account-error"} role="status">{message.text}</p>}
      </div>
      {applications.length === 0 ? <p className="account-note">No matches yet.</p> : (
        <ul className="picks-list">
          {applications.map((item) => {
            const plan = plans[item.id]?.plan;
            const coding = awaitingCode(item);
            const sending = busy !== null && fromServer && item.status === "submitting";
            const note = sending && !coding ? null : item.status === "ready" ? notes[item.id] || item.status_note : item.status_note;
            return (
              <li key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.company}{item.city ? ` · ${item.city}` : ""} · Week of {weekLabel.format(new Date(`${item.week_start}T00:00:00Z`))}</span>
                </div>
                <span className={`pick-status pick-${item.status}`}>{statusOf(item)}</span>
                {note && <p className="account-note pick-note">{note}</p>}
                {item.status === "ready" && plan && plan.open.length > 0 && (
                  <details className="pick-note"><summary>Answer {plan.open.length} {plan.open.length === 1 ? "question" : "questions"}</summary>
                    <QuestionForm key={plan.open.map((question) => question.key).join()} questions={plan.open} applyUrl={item.apply_url} onSave={saveAnswers} />
                  </details>
                )}
                {coding && <CodeForm key={item.code_requested_at} applicationId={item.id} company={item.company} />}
                {fromServer && item.status === "ready" && plan?.open.length === 0 && (
                  <div className="pick-note"><button type="button" className="account-primary" disabled={busy !== null || Boolean(missing)} onClick={() => applyFromServer(item)}>Apply to this role</button></div>
                )}
                <div className="pick-actions">
                  <a href={item.apply_url} target="_blank" rel="noreferrer">Open posting <ArrowUpRight size={13} /></a>
                  {item.status !== "submitted" && !coding && <button type="button" disabled={busy !== null} onClick={() => change(item.id, "submitted")}>I applied</button>}
                  {item.status === "submitting" && !coding && <button type="button" disabled={busy !== null} onClick={() => change(item.id, "ready")}>It didn’t go through</button>}
                  {item.status === "ready" && <button type="button" disabled={busy !== null} onClick={() => change(item.id, "skipped")}>Skip</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
