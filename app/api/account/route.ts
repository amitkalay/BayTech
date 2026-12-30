import { NextResponse } from "next/server";
import { missingForAutoApply, missingMessage, parseProfileUpdate, profileColumns, type CandidateProfile } from "@/lib/auto-apply";
import { sameOrigin } from "@/lib/request-guards";
import { authConfigured, currentUser } from "@/lib/supabase/server";

export async function GET() {
  if (!authConfigured()) return NextResponse.json({ configured: false, user: null });
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ configured: true, user: null });
  const [profile, applications] = await Promise.all([
    supabase.from("profiles").select(profileColumns).eq("id", user.id).maybeSingle(),
    supabase.from("applications").select("id,job_key,role_fingerprint,company,title,city,apply_url,score,status,status_note,code_requested_at,week_start,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(200),
  ]);
  if (profile.error || applications.error) {
    console.error("[baytech-account] load failed", profile.error ?? applications.error);
    return NextResponse.json({ error: "Your account couldn’t load just now." }, { status: 503 });
  }
  return NextResponse.json({ configured: true, user: { id: user.id, email: user.email }, profile: profile.data, applications: applications.data },
    { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const { supabase, user } = await currentUser();
  if (!supabase || !user) return NextResponse.json({ error: "Sign in to update your profile." }, { status: 401 });
  if (Number(request.headers.get("content-length") ?? 0) > 16_384) return NextResponse.json({ error: "Request is too large." }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send the profile as JSON." }, { status: 400 });
  }
  let update: Record<string, unknown>;
  try {
    update = parseProfileUpdate(body);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Check the profile fields." }, { status: 400 });
  }
  if (body.resume_path !== undefined) {
    const path = body.resume_path;
    if (path !== null && (typeof path !== "string" || !path.startsWith(`${user.id}/`) || path.includes(".."))) {
      return NextResponse.json({ error: "Upload the resume again." }, { status: 400 });
    }
    update.resume_path = path;
    update.resume_filename = path && typeof body.resume_filename === "string" ? body.resume_filename.slice(0, 200) : null;
  }
  if (update.auto_apply_enabled === true) {
    const { data: current, error: loadError } = await supabase.from("profiles").select(profileColumns).eq("id", user.id).maybeSingle();
    if (loadError || !current) return NextResponse.json({ error: "We couldn’t save that just now. Please try again." }, { status: 503 });
    const missing = missingForAutoApply({ ...(current as unknown as CandidateProfile), ...update });
    if (missing.length > 0) return NextResponse.json({ error: missingMessage(missing), missing }, { status: 400 });
  }
  const { data, error } = await supabase.from("profiles").update({ ...update, updated_at: new Date().toISOString() })
    .eq("id", user.id).select(profileColumns).maybeSingle();
  if (error || !data) {
    console.error("[baytech-account] update failed", error);
    return NextResponse.json({ error: "We couldn’t save that just now. Please try again." }, { status: 503 });
  }
  return NextResponse.json({ profile: data });
}
