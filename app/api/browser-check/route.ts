import { NextResponse } from "next/server";
import { connection } from "next/server";
import { checkBrowser } from "@/lib/server-apply";

export const maxDuration = 60;

// Temporary: confirms the bundled browser starts on Vercel and can open one public form. Fills and sends nothing.
export async function GET() {
  await connection();
  try {
    return NextResponse.json(await checkBrowser());
  } catch (error) {
    return NextResponse.json({ error: String(error).slice(0, 1500) }, { status: 500 });
  }
}
