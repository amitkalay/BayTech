"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, FileText, LogOut, Sparkles, Upload } from "lucide-react";
import { ApplicationsPanel } from "@/components/applications-panel";
import { RoleInput } from "@/components/role-input";
import { MAX_WEEKLY_LIMIT, missingForAutoApply, missingMessage, workStatuses, type ApplicationRecord, type CandidateProfile, type WorkStatus } from "@/lib/auto-apply";
import { browserClient } from "@/lib/supabase/browser";

type AccountResponse = {
  configured: boolean;
  user: { id: string; email?: string } | null;
  profile?: CandidateProfile;
  applications?: ApplicationRecord[];
  error?: string;
};

const resumeTypes = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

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
      <p>Sign in with Google to save your LinkedIn profile and resume. Each week BayTech finds your top matching roles and applies to them with your details, never to the same role twice.</p>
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
  const [busy, setBusy] = useState<"save" | "resume" | null>(null);

  const reload = useCallback(async () => {
    const response = await fetch("/api/account", { cache: "no-store" });
    if (response.ok) setAccount(await response.json() as AccountResponse);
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
    const profile = data.profile;
    setAccount((current) => current && { ...current, profile });
    // A resume upload saves only the resume, so keep unsaved edits to everything else.
    if ("resume_path" in patch) setForm((current) => current && { ...current, resume_path: profile.resume_path, resume_filename: profile.resume_filename });
    else {
      setForm(profile);
      setKeywords(profile.keywords.join(", "));
    }
    return profile;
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
        roles: form.roles,
        phone: form.phone ?? "",
        location: form.location ?? "",
        work_status: form.work_status ?? "",
        keywords,
        min_salary: form.min_salary ?? "",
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

  if (!account) return <p className="account-loading">Loading your account…</p>;
  if (!account.configured) return <section className="account-card"><h1>Accounts are coming soon</h1><p>Sign-in isn’t connected on this deployment yet.</p></section>;
  if (!account.user) return <GoogleSignIn failed={params.get("error") === "signin"} />;
  if (!form) return <section className="account-card"><p className="account-error">{account.error ?? "Your profile couldn’t load just now."}</p></section>;

  const update = <K extends keyof CandidateProfile>(key: K, value: CandidateProfile[K]) => setForm({ ...form, [key]: value });
  const missing = missingForAutoApply(account.profile ?? form);
  const missingText = missing.length ? missingMessage(missing) : null;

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
        <label>Name<input value={form.full_name ?? ""} onChange={(event) => update("full_name", event.target.value)} maxLength={120} autoComplete="name" /><small>First and last name, as employers should see it.</small></label>
        <label>Phone <em>Required for auto-apply</em><input type="tel" value={form.phone ?? ""} onChange={(event) => update("phone", event.target.value)} placeholder="+1 415 555 0123" maxLength={30} autoComplete="tel" /></label>
        <label>City you live in <em>Required for auto-apply</em><input value={form.location ?? ""} onChange={(event) => update("location", event.target.value)} placeholder="San Francisco, California" maxLength={120} /></label>
        <label>US work authorization <em>Required for auto-apply</em>
          <select value={form.work_status ?? ""} onChange={(event) => update("work_status", (event.target.value || null) as WorkStatus | null)}>
            <option value="">Choose one</option>
            {Object.entries(workStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <small>BayTech answers employers’ work authorization questions with this, and skips roles that rule out sponsorship if you need it.</small>
        </label>
        <label>LinkedIn URL <em>Required for auto-apply</em><input value={form.linkedin_url ?? ""} onChange={(event) => update("linkedin_url", event.target.value)} placeholder="https://www.linkedin.com/in/your-name" inputMode="url" /></label>
        <div className="account-field">
          <span>Resume <em>Required for auto-apply</em></span>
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
        <label className="account-toggle"><input type="checkbox" checked={form.auto_apply_enabled} onChange={(event) => update("auto_apply_enabled", event.target.checked)} /> Find my top matching roles every Monday</label>
        <label>Roles per week
          <select value={form.weekly_limit} onChange={(event) => update("weekly_limit", Number(event.target.value))}>
            {Array.from({ length: MAX_WEEKLY_LIMIT }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count}</option>)}
          </select>
        </label>
        <RoleInput roles={form.roles} onChange={(roles) => update("roles", roles)} />
        <p className="account-note">Auto-apply covers Bay Area roles.</p>
        <label>Skills and keywords<input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="TypeScript, React, Kubernetes" /><small>Comma-separated. Roles that mention them rank higher.</small></label>
        <label>Minimum annual salary (USD)<input type="number" min={0} step={10000} value={form.min_salary ?? ""} onChange={(event) => update("min_salary", event.target.value === "" ? null : Number(event.target.value))} placeholder="Any" /></label>
        <label className="account-toggle"><input type="checkbox" checked={form.include_remote} onChange={(event) => update("include_remote", event.target.checked)} /> Include roles with a remote option</label>
        <div className="account-actions">
          <button type="submit" className="account-primary" disabled={busy === "save"}>{busy === "save" ? "Saving…" : "Save profile"}</button>
          {message && <p className={message.tone === "ok" ? "account-ok" : "account-error"} role="status">{message.tone === "ok" && <Check size={14} />} {message.text}</p>}
        </div>
      </form>

      <ApplicationsPanel profile={account.profile ?? form} applications={account.applications ?? []} missing={missingText} reload={reload} />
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
