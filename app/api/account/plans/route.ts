import { NextResponse } from "next/server";
import { fetchGreenhouseForm, greenhouseParts, planApplication, type ApplicationPlan } from "@/lib/application-plan";
import { missingForAutoApply, missingMessage, profileColumns, type CandidateProfile } from "@/lib/auto-apply";
import { currentUser } from "@/lib/supabase/server";

export const maxDuration = 60;

export type PlanResult = { id: string } & ({ plan: ApplicationPlan } | { problem: "closed" | "unavailable" });

// Reads each waiting role's application form and works out what BayTech can fill and what the candidate must answer.
export async function GET() {
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to see your applications." }, { status: 401 });
  const [profile, applications] = await Promise.all([
    supabase.from("profiles").select(profileColumns).eq("id", user.id).maybeSingle(),
    supabase.from("applications").select("id,job_key").eq("user_id", user.id).eq("status", "ready").order("created_at", { ascending: false }).limit(20),
  ]);
  if (profile.error || !profile.data || applications.error) return NextResponse.json({ error: "Your applications couldn’t load just now." }, { status: 503 });
  const candidate = profile.data as unknown as CandidateProfile;
  const missing = missingForAutoApply(candidate);
  if (missing.length > 0) return NextResponse.json({ error: missingMessage(missing), missing }, { status: 400 });

  const plans = await Promise.all(applications.data.map(async ({ id, job_key }): Promise<PlanResult> => {
    const parts = greenhouseParts(job_key);
    if (!parts) return { id, problem: "unavailable" };
    const lookup = await fetchGreenhouseForm(parts.board, parts.id);
    if (lookup.status !== "open") return { id, problem: lookup.status };
    try {
      return { id, plan: planApplication(parts.board, parts.id, lookup.form, candidate) };
    } catch {
      return { id, problem: "unavailable" };
    }
  }));
  return NextResponse.json({ plans }, { headers: { "Cache-Control": "no-store" } });
}
