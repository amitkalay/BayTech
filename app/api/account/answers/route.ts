import { NextResponse } from "next/server";
import type { SavedAnswers } from "@/lib/auto-apply";
import { sameOrigin } from "@/lib/request-guards";
import { currentUser } from "@/lib/supabase/server";

const MAX_ANSWERS = 500;

// Saves the candidate's own answers to employer questions so later applications can reuse them.
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to save answers." }, { status: 401 });
  const body = await request.json().catch(() => null) as { answers?: unknown } | null;
  if (!body?.answers || typeof body.answers !== "object" || Array.isArray(body.answers)) {
    return NextResponse.json({ error: "Send your answers as JSON." }, { status: 400 });
  }
  const answers: SavedAnswers = {};
  for (const [key, value] of Object.entries(body.answers)) {
    if (!/^[a-z0-9_-]{1,120}\|[a-z0-9 ]{1,300}$/.test(key)) return NextResponse.json({ error: "That question wasn’t recognized." }, { status: 400 });
    if (typeof value === "string" && value.length <= 5_000) answers[key] = value;
    else if (Array.isArray(value) && value.length <= 50 && value.every((item) => typeof item === "string" && item.length <= 500)) answers[key] = value;
    else return NextResponse.json({ error: "Answers can be up to 5,000 characters." }, { status: 400 });
  }
  const { data, error } = await supabase.from("profiles").select("saved_answers").eq("id", user.id).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "We couldn’t save that just now." }, { status: 503 });
  const merged = { ...(data.saved_answers as SavedAnswers), ...answers };
  if (Object.keys(merged).length > MAX_ANSWERS) return NextResponse.json({ error: "You’ve saved as many answers as BayTech can keep." }, { status: 400 });
  const { error: saveError } = await supabase.from("profiles").update({ saved_answers: merged, updated_at: new Date().toISOString() }).eq("id", user.id);
  if (saveError) return NextResponse.json({ error: "We couldn’t save that just now." }, { status: 503 });
  return NextResponse.json({ saved: Object.keys(answers).length });
}
