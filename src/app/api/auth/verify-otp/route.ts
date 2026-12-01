import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/ratelimit";
import { verifyOtpSchema } from "@/lib/validations";

const MAX_ATTEMPTS = 5;

function sanitizeLog(value: string): string {
  return value.replace(/[\r\n]/g, "_");
}
function errMsg(e: unknown): string {
  return sanitizeLog(e instanceof Error ? e.message : String(e));
}

/**
 * POST /api/auth/verify-otp
 *
 * Validates the 6-digit OTP the user typed.
 * Returns { verified: true } on success, which the client uses as a gate
 * before creating the Firebase account.
 *
 * Body: { email: string; otp: string }
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 20, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const parsed = verifyOtpSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues?.[0];
    return NextResponse.json({ error: issue?.message ?? "Invalid input" }, { status: 422 });
  }

  const { email, otp } = parsed.data;
  const docId = email.toLowerCase().trim().replace(/[^a-z0-9@._-]/g, "_");

  try {
    const docRef = adminDb.collection("otpVerifications").doc(docId);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: "No verification code found. Please request a new one." }, { status: 404 });
    }

    const data = snap.data()!;

    // Guard: too many failed attempts
    const attempts = data.attempts ?? 0;
    if (attempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 }
      );
    }

    // Guard: expired
    if (Date.now() > data.expiresAt) {
      return NextResponse.json(
        { error: "Verification code has expired. Please request a new one." },
        { status: 410 }
      );
    }

    // Guard: already consumed
    if (data.verified === true) {
      return NextResponse.json({ error: "This code has already been used." }, { status: 409 });
    }

    // Wrong code — increment attempt counter
    if (data.otp !== otp) {
      await docRef.update({ attempts: attempts + 1 });
      const left = MAX_ATTEMPTS - attempts - 1;
      return NextResponse.json(
        { error: left > 0 ? `Incorrect code. ${left} attempt${left !== 1 ? "s" : ""} remaining.` : "Too many incorrect attempts. Please request a new code." },
        { status: 400 }
      );
    }

    // ✅ OTP matched — mark as verified so the client can proceed
    await docRef.update({ verified: true, verifiedAt: Date.now() });

    return NextResponse.json({ verified: true });
  } catch (err) {
    console.error("[auth/verify-otp]", errMsg(err));
    return NextResponse.json({ error: "Verification failed. Please try again." }, { status: 500 });
  }
}
