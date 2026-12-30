"use client";

import { useState } from "react";

/** Collects the code Greenhouse emails some candidates before it accepts an application. */
export function CodeForm({ applicationId, company }: { applicationId: string; company: string }) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<{ busy: boolean; text?: string; failed?: boolean }>({ busy: false });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState({ busy: true });
    try {
      const response = await fetch("/api/account/applications/send", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: applicationId, code }) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "We couldn’t save that just now.");
      setState({ busy: true, text: "Code sent. Finishing your application…" });
    } catch (error) {
      setState({ busy: false, failed: true, text: (error as Error).message });
    }
  }

  return (
    <form className="code-form pick-note" onSubmit={submit}>
      <label>Code emailed to you for {company}
        <input value={code} onChange={(event) => setCode(event.target.value)} maxLength={12} required autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} />
      </label>
      <button type="submit" className="account-quiet" disabled={state.busy}>Send code</button>
      {state.text && <p className={state.failed ? "account-error" : "account-ok"} role="status">{state.text}</p>}
    </form>
  );
}
