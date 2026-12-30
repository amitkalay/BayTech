import { NextResponse } from "next/server";
import type { ApplicationStatus } from "@/lib/auto-apply";
import { sameOrigin } from "@/lib/request-guards";
import { currentUser } from "@/lib/supabase/server";

// Which statuses each change may start from. Claiming ("submitting") works once per role, so two tabs can't both send it.
const allowedFrom: Record<ApplicationStatus, ApplicationStatus[]> = {
  ready: ["submitting", "skipped"],
  submitting: ["ready"],
  submitted: ["ready", "submitting", "skipped"],
  skipped: ["ready", "submitting"],
};

// Records what happened to a pick. Skipped roles stay tracked so they are never picked again.
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to update applications." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { id?: unknown; status?: unknown; note?: unknown };
  if (typeof body.id !== "string" || typeof body.status !== "string" || !Object.hasOwn(allowedFrom, body.status)) {
    return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
  }
  const status = body.status as ApplicationStatus;
  const now = new Date().toISOString();
  const { data, error } = await supabase.from("applications").update({
    status, updated_at: now,
    status_note: typeof body.note === "string" ? body.note.trim().slice(0, 300) || null : null,
    submitted_at: status === "submitted" ? now : null,
  }).eq("id", body.id).eq("user_id", user.id).in("status", allowedFrom[status]).select("id,status,status_note").maybeSingle();
  if (error) return NextResponse.json({ error: "We couldn’t save that just now." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "That application was already updated. Refresh to see it." }, { status: 409 });
  return NextResponse.json({ application: data });
}
