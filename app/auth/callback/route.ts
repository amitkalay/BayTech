import { NextResponse } from "next/server";
import { safeNextPath } from "@/lib/request-guards";
import { userClient } from "@/lib/supabase/server";

// Google returns here through Supabase Auth with a one-time PKCE code.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));
  const supabase = await userClient();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    console.error("[baytech-auth] code exchange failed", error.message);
  }
  return NextResponse.redirect(new URL("/account?error=signin", url.origin));
}
