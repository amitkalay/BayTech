import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/request-guards";
import { currentUser } from "@/lib/supabase/server";

const statuses = new Set(["ready", "submitted", "skipped"]);

// Candidates record what they did with a pick. Skipped roles stay tracked so they are never picked again.
export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to update applications." }, { status: 401 });
  const body = await request.json().catch(() => ({})) as { id?: unknown; status?: unknown };
  if (typeof body.id !== "string" || typeof body.status !== "string" || !statuses.has(body.status)) {
    return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
  }
  const { data, error } = await supabase.from("applications").update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("id", body.id).eq("user_id", user.id).select("id,status").maybeSingle();
  if (error) return NextResponse.json({ error: "We couldn’t save that just now." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "That application was not found." }, { status: 404 });
  return NextResponse.json({ application: data });
}
