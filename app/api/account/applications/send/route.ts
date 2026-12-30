import { NextResponse } from "next/server";
import { fetchGreenhouseForm, greenhouseParts, planApplication } from "@/lib/application-plan";
import { missingForAutoApply, missingMessage } from "@/lib/auto-apply";
import { loadProfile } from "@/lib/auto-apply-runner";
import { sameOrigin } from "@/lib/request-guards";
import { sendApplication, type ServerResult } from "@/lib/server-apply";
import { currentUser, serviceClient } from "@/lib/supabase/server";

export const maxDuration = 300;
const TIME_LIMIT_MS = 280_000;
const UNCONFIRMED = "BayTech pressed submit but didn’t see the employer’s confirmation. Check your email before trying again.";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Finds the signed-in candidate and checks that the pilot is on for them. */
async function pilotCandidate(request: Request) {
  if (!sameOrigin(request)) return { refused: NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 }) };
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return { refused: NextResponse.json({ error: "Sign in to apply." }, { status: 401 }) };
  const db = serviceClient();
  const profile = db && await loadProfile(db, user.id).catch(() => null);
  if (!db || !profile) return { refused: NextResponse.json({ error: "Your profile couldn’t load just now." }, { status: 503 }) };
  if (!profile.server_apply) return { refused: NextResponse.json({ error: "Applying from BayTech’s server isn’t on for this account." }, { status: 403 }) };
  return { supabase, db, profile };
}

// Pilot: fills and submits one application from BayTech's server. Answers when the attempt is over.
export async function POST(request: Request) {
  const deadline = Date.now() + TIME_LIMIT_MS;
  const candidate = await pilotCandidate(request);
  if (candidate.refused) return candidate.refused;
  const { supabase, db, profile } = candidate;
  const missing = missingForAutoApply(profile);
  if (missing.length > 0) return NextResponse.json({ error: missingMessage(missing), missing }, { status: 400 });

  const { id } = await request.json().catch(() => ({})) as { id?: unknown };
  if (typeof id !== "string") return NextResponse.json({ error: "Choose a role." }, { status: 400 });
  const { data: application } = await db.from("applications").select("job_key").eq("id", id).eq("user_id", profile.id).eq("status", "ready").maybeSingle();
  const parts = application && greenhouseParts(application.job_key);
  if (!parts) return NextResponse.json({ error: "That role isn’t waiting to be sent. Refresh to see it." }, { status: 409 });
  const lookup = await fetchGreenhouseForm(parts.board, parts.id);
  if (lookup.status !== "open") return NextResponse.json({ error: lookup.status === "closed" ? "This role has closed." : "The employer’s form couldn’t load just now." }, { status: 409 });
  let plan;
  try {
    plan = planApplication(parts.board, parts.id, lookup.form, profile);
  } catch {
    return NextResponse.json({ error: "This form has a question BayTech can’t read." }, { status: 409 });
  }
  if (plan.open.length > 0) return NextResponse.json({ error: "Answer this employer’s questions first." }, { status: 409 });
  // Read as the candidate, so storage rules limit it to their own folder.
  const { data: file } = await supabase.storage.from("resumes").download(profile.resume_path!);
  if (!file) return NextResponse.json({ error: "Your resume couldn’t load. Upload it again, then retry." }, { status: 409 });

  const update = async (values: Record<string, unknown>, from: "ready" | "submitting") => {
    const { data, error } = await db.from("applications").update({ ...values, updated_at: new Date().toISOString() })
      .eq("id", id).eq("user_id", profile.id).eq("status", from).select("id,verification_code").maybeSingle();
    if (error) throw new Error(error.message);
    return data as { id: string; verification_code: string | null } | null;
  };

  let claimed = false;
  let result: ServerResult;
  try {
    result = await sendApplication({
      formUrl: plan.formUrl, fields: plan.fields, deadline,
      resume: { name: profile.resume_filename ?? "resume.pdf", type: file.type, base64: Buffer.from(await file.arrayBuffer()).toString("base64") },
      claim: async () => {
        const taken = await update({ status: "submitting", status_note: UNCONFIRMED, code_requested_at: null, verification_code: null }, "ready");
        if (taken) claimed = true;
        return Boolean(taken);
      },
      askForCode: async (until, problem) => {
        await update({ code_requested_at: new Date().toISOString(), verification_code: null, status_note: problem ?? "Greenhouse emailed you a code to confirm this application." }, "submitting");
        while (Date.now() < until) {
          await wait(2_000);
          const { data } = await db.from("applications").select("verification_code").eq("id", id).eq("status", "submitting").maybeSingle();
          if (!data) return null;
          if (data.verification_code) {
            await update({ code_requested_at: null, verification_code: null, status_note: UNCONFIRMED }, "submitting");
            return data.verification_code as string;
          }
        }
        return null;
      },
    });
  } catch (error) {
    console.error("[baytech-send] attempt failed", error);
    // Once claimed, the form may have gone out, so the candidate has to check.
    result = claimed ? { outcome: "unconfirmed" } : { outcome: "not_sent", reason: "BayTech’s browser couldn’t finish this form." };
  }

  if (claimed) {
    const done = { code_requested_at: null, verification_code: null };
    const values = result.outcome === "submitted" ? { ...done, status: "submitted", status_note: null, submitted_at: new Date().toISOString() }
      : result.outcome === "not_sent" ? { ...done, status: "ready", status_note: null }
        : { ...done, status_note: UNCONFIRMED };
    await update(values, "submitting").catch((error) => console.error("[baytech-send] result not saved", error));
  }
  console.info("[baytech-send]", parts.board, parts.id, result.outcome, result.reason ?? "");
  return NextResponse.json(result);
}

// Hands the code an employer emailed to the run that is waiting for it.
export async function PUT(request: Request) {
  const candidate = await pilotCandidate(request);
  if (candidate.refused) return candidate.refused;
  const { id, code } = await request.json().catch(() => ({})) as { id?: unknown; code?: unknown };
  const entered = typeof code === "string" ? code.replace(/\s/g, "") : "";
  if (typeof id !== "string" || !/^[A-Za-z0-9]{8}$/.test(entered)) return NextResponse.json({ error: "Enter the 8-character code from the email." }, { status: 400 });
  const { data, error } = await candidate.db.from("applications").update({ verification_code: entered })
    .eq("id", id).eq("user_id", candidate.profile.id).eq("status", "submitting").not("code_requested_at", "is", null).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "We couldn’t save that just now." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "This application is no longer waiting for a code." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
