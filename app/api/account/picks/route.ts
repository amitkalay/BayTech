import { NextResponse } from "next/server";
import { missingForAutoApply, missingMessage } from "@/lib/auto-apply";
import { loadProfile, queueWeeklyPicks } from "@/lib/auto-apply-runner";
import { getJobs } from "@/lib/jobs";
import { sameOrigin } from "@/lib/request-guards";
import { currentUser, serviceClient } from "@/lib/supabase/server";

export const maxDuration = 60;

// Lets a candidate fill this week's remaining picks right away instead of waiting for the weekly run.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const { user } = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in to find picks." }, { status: 401 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Auto-apply is being connected. Please try again shortly." }, { status: 503 });
  const profile = await loadProfile(db, user.id).catch(() => null);
  if (!profile) return NextResponse.json({ error: "Your profile couldn’t load just now." }, { status: 503 });
  const missing = missingForAutoApply(profile);
  if (missing.length > 0) return NextResponse.json({ error: missingMessage(missing), missing }, { status: 400 });
  if (!profile.auto_apply_enabled) return NextResponse.json({ error: "Turn on weekly auto-apply first." }, { status: 400 });
  const { jobs } = await getJobs(profile.region);
  const result = await queueWeeklyPicks(db, profile, jobs);
  if (result.error) {
    console.error("[baytech-picks] queue failed", result.error);
    return NextResponse.json({ error: "We couldn’t queue picks just now." }, { status: 503 });
  }
  return NextResponse.json({ queued: result.queued });
}
