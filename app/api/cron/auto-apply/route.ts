import { NextResponse } from "next/server";
import { runWeeklyAutoApply } from "@/lib/auto-apply-runner";
import { serviceClient } from "@/lib/supabase/server";

export const maxDuration = 300;

// Vercel Cron calls this weekly with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const results = await runWeeklyAutoApply(db);
  const failed = results.filter((result) => result.error);
  for (const failure of failed) console.error("[baytech-auto-apply] candidate run failed", failure.userId, failure.error);
  return NextResponse.json({
    candidates: results.length,
    queued: results.reduce((total, result) => total + result.queued, 0),
    failed: failed.length,
  }, { headers: { "Cache-Control": "no-store" } });
}
