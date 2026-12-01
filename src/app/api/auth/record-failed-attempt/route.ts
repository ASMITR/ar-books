import { NextRequest, NextResponse } from "next/server";
import { recordFailedAttempt } from "@/lib/auth/lockout";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 20, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    const { email } = await req.json();
    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Missing email" }, { status: 400 });
    }
    const status = await recordFailedAttempt(email);
    return NextResponse.json(status);
  } catch (err) {
    console.error("[record-failed-attempt]", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
