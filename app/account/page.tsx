"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Check, FileText, LogOut, Sparkles, Upload } from "lucide-react";
import { MAX_WEEKLY_LIMIT, type ApplicationRecord, type ApplicationStatus, type CandidateProfile } from "@/lib/auto-apply";
import { browserClient } from "@/lib/supabase/browser";

type AccountResponse = {
  configured: boolean;
  user: { id: string; email?: string } | null;
  profile?: CandidateProfile;
  applications?: ApplicationRecord[];
  error?: string;
};

const resumeTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
const statusLabel: Record<ApplicationStatus, string> = { ready: "Ready to submit", submitted: "Submitted", skipped: "Skipped" };
const weekLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function GoogleSignIn({ failed }: { failed: boolean }) {
  const [error, setError] = useState(failed ? "Google sign-in didn’t finish. Please try again." : "");
  async function signIn() {
    const supabase = browserClient();
    if (!supabase) return setError("Accounts are being connected. Please try again shortly.");
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/account` },
    });
    if (signInError) setError("Google sign-in couldn’t start. Please try again.");
  }
  return (
    <section className="account-card account-signin">
      <p className="section-kicker"><Sparkles size={13} /> BayTech account</p>
      <h1>Let BayTech find your best roles every week<span className="title-period">.</span></h1>
      <p>Sign in with Google to save your LinkedIn profile and resume. Each week BayTech queues your top matching roles, and never the same role twice.</p>
      <button type="button" className="google-button" onClick={signIn}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        Continue with Google
      </button>
      {error && <p className="account-error" role="alert">{error}</p>}
    </section>
  );
}

function AccountDetails() {
  const params = useSearchParams();
  const router = useRouter();
  const [account, setAccount] = useState<AccountResponse | null>(null);
  const [form, setForm] = useState<CandidateProfile | null>(null);
  const [keywords, setKeywords] = useState("");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<"save" | "resume" | "picks" | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/account", { cache: "no-store" });
    const data = await response.json() as AccountResponse;
    setAccount(data);
    if (data.profile) {
      setForm(data.profile);
      setKeywords(data.profile.keywords.join(", "));
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/account", { cache: "no-store" })
      .then((response) => response.json() as Promise<AccountResponse>)
      .then((data) => {
        if (!active) return;
        setAccount(data);
        if (data.profile) {
          setForm(data.profile);
          setKeywords(data.profile.keywords.join(", "));
        }
      })
      .catch(() => { if (active) setAccount({ configured: true, user: null, error: "Your account couldn’t load just now." }); });
    return () => { active = false; };
  }, []);

  async function save(patch: Record<string, unknown>) {
    const response = await fetch("/api/account", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch) });
    const data = await response.json() as { profile?: CandidateProfile; error?: string };
    if (!response.ok || !data.profile) throw new Error(data.error ?? "We couldn’t save that just now.");
    setForm(data.profile);
    setKeywords(data.profile.keywords.join(", "));
    return data.profile;
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setBusy("save");
    setMessage(null);
    try {
      await save({
        full_name: form.full_name ?? "",
        linkedin_url: form.linkedin_url ?? "",
        auto_apply_enabled: form.auto_apply_enabled,
        weekly_limit: form.weekly_limit,
        region: form.region,
        role_category: form.role_category,
        keywords,
        min_salary: form.min_salary ?? "",
        needs_sponsorship: form.needs_sponsorship,
        include_remote: form.include_remote,
      });
      setMessage({ tone: "ok", text: "Profile saved." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "We couldn’t save that just now." });
    } finally {
      setBusy(null);
    }
  }

  async function uploadResume(file: File) {
    const supabase = browserClient();
    if (!supabase || !account?.user) return;
    if (!resumeTypes.includes(file.type)) return setMessage({ tone: "error", text: "Upload a PDF or Word document." });
    if (file.size > 5 * 1024 * 1024) return setMessage({ tone: "error", text: "Resumes can be up to 5 MB." });
    setBusy("resume");
    setMessage(null);
    const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z]/g, "") || "pdf";
    const path = `${account.user.id}/resume-${Date.now()}.${extension}`;
    const { error } = await supabase.storage.from("resumes").upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      setBusy(null);
      return setMessage({ tone: "error", text: "The resume couldn’t upload. Please try again." });
    }
    const previous = form?.resume_path;
    try {
      await save({ resume_path: path, resume_filename: file.name });
      if (previous && previous !== path) await supabase.storage.from("resumes").remove([previous]);
      setMessage({ tone: "ok", text: "Resume saved." });
    } catch (saveError) {
      await supabase.storage.from("resumes").remove([path]);
      setMessage({ tone: "error", text: saveError instanceof Error ? saveError.message : "We couldn’t save that just now." });
    } finally {
      setBusy(null);
    }
  }

  async function removeResume() {
    const supabase = browserClient();
    if (!supabase || !form?.resume_path) return;
    setBusy("resume");
    try {
      const path = form.resume_path;
      await save({ resume_path: null });
      await supabase.storage.from("resumes").remove([path]);
      setMessage({ tone: "ok", text: "Resume removed." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "We couldn’t remove that just now." });
    } finally {
      setBusy(null);
    }
  }

  async function openResume() {
    const supabase = browserClient();
    if (!supabase || !form?.resume_path) return;
    const { data } = await supabase.storage.from("resumes").createSignedUrl(form.resume_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  async function signOut() {
    await fetch("/auth/signout", { method: "POST" });
    await browserClient()?.auth.signOut();
    router.push("/");
  }

  async function findPicks() {
    setBusy("picks");
    setMessage(null);
    const response = await fetch("/api/account/picks", { method: "POST" });
    const data = await response.json() as { queued?: number; error?: string };
    setBusy(null);
    if (!response.ok) return setMessage({ tone: "error", text: data.error ?? "We couldn’t find picks just now." });
    setMessage({ tone: "ok", text: data.queued ? `Queued ${data.queued} new ${data.queued === 1 ? "role" : "roles"}.` : "No new roles to queue this week. You’re at your weekly limit or have seen every match." });
    await load();
  }

  async function setStatus(id: string, status: ApplicationStatus) {
    const response = await fetch("/api/account/applications", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, status }) });
    if (!response.ok) return setMessage({ tone: "error", text: "We couldn’t update that role just now." });
    setAccount((current) => current && { ...current, applications: current.applications?.map((item) => item.id === id ? { ...item, status } : item) });
  }

  if (!account) return <p className="account-loading">Loading your account…</p>;
  if (!account.configured) return <section className="account-card"><h1>Accounts are coming soon</h1><p>Sign-in isn’t connected on this deployment yet.</p></section>;
  if (!account.user) return <GoogleSignIn failed={params.get("error") === "signin"} />;
  if (!form) return <section className="account-card"><p className="account-error">{account.error ?? "Your profile couldn’t load just now."}</p></section>;

  const update = <K extends keyof CandidateProfile>(key: K, value: CandidateProfile[K]) => setForm({ ...form, [key]: value });
  const applications = account.applications ?? [];

  return (
    <>
      <form className="account-card" onSubmit={saveProfile}>
        <div className="account-heading">
          <div>
            <p className="section-kicker">Your profile</p>
            <h1>{form.full_name || "Your BayTech account"}<span className="title-period">.</span></h1>
          </div>
          <button type="button" className="account-quiet" onClick={signOut}><LogOut size={14} /> Sign out</button>
        </div>
        <label>Email<input value={form.email} readOnly aria-readonly="true" /><small>From your Google account.</small></label>
        <label>Name<input value={form.full_name ?? ""} onChange={(event) => update("full_name", event.target.value)} maxLength={120} /></label>
        <label>LinkedIn profile <em>Optional</em><input value={form.linkedin_url ?? ""} onChange={(event) => update("linkedin_url", event.target.value)} placeholder="https://www.linkedin.com/in/your-name" inputMode="url" /></label>
        <div className="account-field">
          <span>Resume <em>Optional</em></span>
          {form.resume_path ? <div className="resume-row">
            <button type="button" className="account-quiet" onClick={openResume}><FileText size={14} /> {form.resume_filename ?? "Resume"}</button>
            <button type="button" className="account-quiet" onClick={removeResume} disabled={busy === "resume"}>Remove</button>
          </div> : null}
          <label className="resume-upload">
            <Upload size={14} /> {busy === "resume" ? "Uploading…" : form.resume_path ? "Replace resume" : "Upload resume"}
            <input type="file" accept=".pdf,.doc,.docx" disabled={busy === "resume"} onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadResume(file); event.target.value = ""; }} />
          </label>
          <small>PDF or Word, up to 5 MB. Only you can open it.</small>
        </div>

        <h2>Weekly auto-apply</h2>
        <label className="account-toggle"><input type="checkbox" checked={form.auto_apply_enabled} onChange={(event) => update("auto_apply_enabled", event.target.checked)} /> Queue my top matching roles every Monday</label>
        <label>Roles per week
          <select value={form.weekly_limit} onChange={(event) => update("weekly_limit", Number(event.target.value))}>
            {Array.from({ length: MAX_WEEKLY_LIMIT }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        <label>Region
          <select value={form.region} onChange={(event) => update("region", event.target.value === "portland" ? "portland" : "bay")}>
            <option value="bay">Bay Area</option><option value="portland">Portland</option>
          </select>
        </label>
        <label>Role type
          <select value={form.role_category} onChange={(event) => update("role_category", event.target.value as CandidateProfile["role_category"])}>
            <option value="all">All engineering roles</option><option>Software engineering</option><option>Forward deployed</option>
          </select>
        </label>
        <label>Skills and keywords<input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="TypeScript, React, Kubernetes" /><small>Comma-separated. Roles that mention them rank higher.</small></label>
        <label>Minimum annual salary (USD)<input type="number" min={0} step={10000} value={form.min_salary ?? ""} onChange={(event) => update("min_salary", event.target.value === "" ? null : Number(event.target.value))} placeholder="Any" /></label>
        <label className="account-toggle"><input type="checkbox" checked={form.needs_sponsorship} onChange={(event) => update("needs_sponsorship", event.target.checked)} /> I need visa sponsorship</label>
        <label className="account-toggle"><input type="checkbox" checked={form.include_remote} onChange={(event) => update("include_remote", event.target.checked)} /> Include roles with a remote option</label>
        <div className="account-actions">
          <button type="submit" className="account-primary" disabled={busy === "save"}>{busy === "save" ? "Saving…" : "Save profile"}</button>
          {message && <p className={message.tone === "ok" ? "account-ok" : "account-error"} role="status">{message.tone === "ok" && <Check size={14} />} {message.text}</p>}
        </div>
      </form>

      <section className="account-card">
        <div className="account-heading">
          <div><p className="section-kicker">Your picks</p><h2>Roles BayTech queued for you</h2></div>
          <button type="button" className="account-quiet" onClick={findPicks} disabled={busy === "picks" || !form.auto_apply_enabled}>{busy === "picks" ? "Finding…" : "Find this week’s picks now"}</button>
        </div>
        <p className="account-note">Employers accept applications on their own sites, so open each pick to finish it there, then mark it submitted. BayTech never queues the same role for you twice.</p>
        {applications.length === 0 ? <p className="account-note">No picks yet. Turn on weekly auto-apply and save your profile.</p> : (
          <ul className="picks-list">
            {applications.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.company}{item.city ? ` · ${item.city}` : ""} · Week of {weekLabel.format(new Date(`${item.week_start}T00:00:00Z`))}</span>
                </div>
                <span className={`pick-status pick-${item.status}`}>{statusLabel[item.status]}</span>
                <div className="pick-actions">
                  <a href={item.apply_url} target="_blank" rel="noreferrer">Apply <ArrowUpRight size={13} /></a>
                  {item.status !== "submitted" && <button type="button" onClick={() => setStatus(item.id, "submitted")}>Mark submitted</button>}
                  {item.status === "ready" && <button type="button" onClick={() => setStatus(item.id, "skipped")}>Skip</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function AccountPage() {
  return (
    <main className="account-page">
      <nav className="role-detail-nav"><Link href="/" className="role-detail-brand">baytech<span>.</span></Link><Link href="/">← All roles</Link></nav>
      <Suspense fallback={<p className="account-loading">Loading your account…</p>}><AccountDetails /></Suspense>
      <p className="account-note account-legal">By signing in you agree to the <Link href="/terms">Terms of service</Link> and <Link href="/privacy">Privacy policy</Link>.</p>
    </main>
  );
}
