import { NextResponse } from "next/server";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const allowedRegions = new Set(["bay", "portland"]);

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8_192) return NextResponse.json({ error: "Request is too large." }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const region = typeof body.region === "string" && allowedRegions.has(body.region) ? body.region : "bay";
  if (!email || email.length > 254 || !emailPattern.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const preferences = body.preferences && typeof body.preferences === "object"
    ? Object.fromEntries(Object.entries(body.preferences).slice(0, 8).map(([key, value]) => [key.slice(0, 32), String(value ?? "").slice(0, 160)]))
    : {};
  const signup = {
    id: crypto.randomUUID(),
    email,
    concierge: body.concierge === true,
    region,
    preferences,
    createdAt: new Date().toISOString(),
    source: "baytech.jobs",
  };

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const webhookUrl = process.env.BAYTECH_SIGNUP_WEBHOOK_URL;
  if (supabaseUrl && supabaseServiceKey) {
    try {
      const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/job_signups?on_conflict=email`, {
        method: "POST",
        headers: {
          apikey: supabaseServiceKey,
          authorization: `Bearer ${supabaseServiceKey}`,
          "content-type": "application/json",
          prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify({
          id: signup.id,
          email: signup.email,
          wants_concierge: signup.concierge,
          region: signup.region,
          preferences: signup.preferences,
          source: signup.source,
          updated_at: signup.createdAt,
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error(`Supabase returned ${response.status}: ${(await response.text()).slice(0, 240)}`);
    } catch (error) {
      console.error("[baytech-signup] Supabase save failed", error);
      return NextResponse.json({ error: "We couldn’t save that just now. Please try again." }, { status: 503 });
    }
  } else if (webhookUrl) {
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.BAYTECH_SIGNUP_WEBHOOK_SECRET ? { authorization: `Bearer ${process.env.BAYTECH_SIGNUP_WEBHOOK_SECRET}` } : {}),
        },
        body: JSON.stringify(signup),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) throw new Error(`Webhook returned ${response.status}`);
    } catch (error) {
      console.error("[baytech-signup] delivery failed", error);
      return NextResponse.json({ error: "We couldn’t save that just now. Please try again." }, { status: 503 });
    }
  } else {
    console.error("[baytech-signup] Supabase is not configured");
    return NextResponse.json({ error: "Job alerts are being connected. Please try again shortly." }, { status: 503 });
  }

  return NextResponse.json({ ok: true, id: signup.id });
}
