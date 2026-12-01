import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/ratelimit";
import { getLockoutStatus, recordSuccessfulLogin } from "@/lib/auth/lockout";

function sanitizeLog(value: string): string {
  return value.replace(/[\r\n]/g, "_");
}

function errMsg(e: unknown): string {
  return sanitizeLog(e instanceof Error ? e.message : String(e));
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 10, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    const { idToken, recaptchaToken } = await req.json();
    if (!idToken) return NextResponse.json({ error: "Missing token" }, { status: 400 });

    const decoded = await adminAuth.verifyIdToken(idToken);
    const userRecord = await adminAuth.getUser(decoded.uid);

    // ── Email-based lockout check (covers both email/password and Google) ─────
    const email = userRecord.email;
    if (email) {
      const lockStatus = await getLockoutStatus(email);
      if (lockStatus.blocked) {
        return NextResponse.json(
          { error: lockStatus.permanent ? "Account permanently blocked. Contact support." : "Account temporarily locked. Try again later.", lockout: lockStatus },
          { status: 403 }
        );
      }
    }

    const expiresIn = 60 * 60 * 24 * 7 * 1000; // 7 days
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

    // ── Upsert user doc — ensures every user appears in the admin dashboard
    //    even if they registered before the Firestore write was added.
    if (userRecord.email) {
      const now = new Date().toISOString();
      await adminDb
        .collection("users")
        .doc(userRecord.uid)
        .set(
          {
            displayName: userRecord.displayName ?? null,
            email: userRecord.email,
            emailVerified: userRecord.emailVerified ?? false,
            photoURL: userRecord.photoURL ?? null,
            role: userRecord.customClaims?.admin === true ? "admin"
                : userRecord.customClaims?.author === true ? "author"
                : "member",
            updatedAt: now,
            lastLoginAt: now,
            provider: userRecord.providerData?.[0]?.providerId ?? "password",
            // Only set createdAt if the document doesn't already have it
          },
          { merge: true }
        )
        .catch((e) => console.error("[auth/login] user doc upsert failed:", errMsg(e)));

      // Set createdAt only if doc is new (merge won't overwrite existing fields,
      // but set() with merge does overwrite — so we do a conditional set via update fallback)
      const docRef = adminDb.collection("users").doc(userRecord.uid);
      const snap = await docRef.get();
      if (!snap.exists || !snap.data()?.createdAt) {
        await docRef.set(
          { createdAt: new Date(userRecord.metadata.creationTime).toISOString() },
          { merge: true }
        ).catch(() => {});
      }
    }

    // ── Reset lockout counter on successful login ─────────────────────────
    if (email) await recordSuccessfulLogin(email).catch(() => {});

    const res = NextResponse.json({ success: true });
    res.cookies.set("session", sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: expiresIn / 1000,
      path: "/",
    });
    return res;
  } catch (err) {
    console.error("[auth/login]", errMsg(err));
    return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
  }
}
