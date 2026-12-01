import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { sendEmailVerificationLink } from "@/lib/email";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { rateLimit } from "@/lib/ratelimit";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 5, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
    }

    if (sessionUser.emailVerified) {
      return NextResponse.json({ error: "Email already verified" }, { status: 400 });
    }

    const email = sessionUser.email;
    if (!email) {
      return NextResponse.json({ error: "No email on account" }, { status: 422 });
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_BASE_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "https://arbooks.in";

    // Generate the verification link via Firebase Admin SDK
    const verificationLink = await adminAuth.generateEmailVerificationLink(email, {
      url: `${baseUrl}/account/dashboard`,
    });

    const name = sessionUser.displayName ?? "there";
    await sendEmailVerificationLink(email, name, verificationLink);

    return NextResponse.json({ success: true });
  } catch (err) {
    const safeErr = (err instanceof Error ? err.message : String(err)).replace(/[\r\n]/g, " ");
    console.error("[auth/send-verification]", safeErr);
    return NextResponse.json({ error: "Failed to send verification email" }, { status: 500 });
  }
}
