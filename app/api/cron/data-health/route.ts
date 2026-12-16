import { NextResponse } from "next/server";
import { runAccountHealthJob } from "@/lib/account-health-job";

// Can take a while on ~7,000 accounts.
export const maxDuration = 300;

/**
 * Monday data check, called by Vercel Cron (vercel.json). Vercel sends
 * "Authorization: Bearer <CRON_SECRET>"; anything else is refused.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runAccountHealthJob({
      id: 0,
      name: "Monday data check",
      email: "",
      role: "system",
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("data health job failed", error);
    return NextResponse.json({ error: "Data check failed" }, { status: 500 });
  }
}
