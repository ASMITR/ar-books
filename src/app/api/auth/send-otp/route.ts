import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { sendOtpEmail } from "@/lib/email";
import { rateLimit } from "@/lib/ratelimit";
import { sendOtpSchema } from "@/lib/validations";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_SENDS_PER_EMAIL_PER_HOUR = 5;

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function sanitizeLog(value: string): string {
  return value.replace(/[\r\n]/g, "_");
}
function errMsg(e: unknown): string {
  return sanitizeLog(e instanceof Error ? e.message : String(e));
}

/**
 * POST /api/auth/send-otp
 *
 * Generates a 6-digit OTP, stores it in Firestore `otpVerifications/{email}`,
 * and sends it to the given email address via Resend.
 *
 * Body: { email: string; name: string }
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 5, windowMs: 60_000 });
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

  const parsed = sendOtpSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues?.[0];
    return NextResponse.json({ error: issue?.message ?? "Invalid input" }, { status: 422 });
  }

  const { email, name } = parsed.data;
  const docId = email.toLowerCase().trim().replace(/[^a-z0-9@._-]/g, "_");

  // Per-email rate limit — no more than 5 OTPs per hour
  const docRef = adminDb.collection("otpVerifications").doc(docId);
  const snap = await docRef.get();
  if (snap.exists) {
    const data = snap.data()!;
    const hourAgo = Date.now() - 60 * 60 * 1000;
    const recentSends: number[] = (data.sentAt ?? []).filter((t: number) => t > hourAgo);
    if (recentSends.length >= MAX_SENDS_PER_EMAIL_PER_HOUR) {
      return NextResponse.json(
        { error: "Too many verification codes sent. Please try again later." },
        { status: 429 }
      );
    }
  }

  const otp = generateOtp();
  const now = Date.now();
  const expiresAt = now + OTP_TTL_MS;

  try {
    // Keep a rolling list of send timestamps for per-email rate limiting
    const existingData = snap.exists ? snap.data()! : {};
    const hourAgo = now - 60 * 60 * 1000;
    const recentSends: number[] = ((existingData.sentAt ?? []) as number[]).filter((t: number) => t > hourAgo);

    await docRef.set({
      email: email.toLowerCase().trim(),
      name,
      otp,
      expiresAt,
      verified: false,
      createdAt: now,
      sentAt: [...recentSends, now],
    });

    await sendOtpEmail(email, name, otp);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[auth/send-otp]", errMsg(err));
    return NextResponse.json({ error: "Failed to send verification code. Please try again." }, { status: 500 });
  }
}
