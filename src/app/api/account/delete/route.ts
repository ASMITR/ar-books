import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { requireMember } from "@/lib/firebase/auth-server";
import { rateLimit } from "@/lib/ratelimit";

export async function DELETE(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 5, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  let uid: string;
  let email: string | null;

  try {
    const user = await requireMember();
    uid = user.uid;
    email = user.email;
  } catch {
    return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  }

  try {
    // ── 1. Collect all Firestore collections that reference this user ─────────
    const [
      ordersSnap, entitlementsSnap, downloadLogsSnap,
      offerRedemptionsSnap, couponRedemptionsSnap,
      referralRewardsSnap, reviewsSnap, paymentEventsSnap,
    ] = await Promise.all([
      adminDb.collection("orders").where("customerId", "==", uid).get(),
      adminDb.collection("downloadEntitlements").where("customerId", "==", uid).get(),
      adminDb.collection("downloadLogs").where("customerId", "==", uid).get(),
      adminDb.collection("offerRedemptions").where("customerId", "==", uid).get(),
      adminDb.collection("couponRedemptions").where("customerId", "==", uid).get(),
      adminDb.collection("referralRewards").where("referredUserId", "==", uid).get(),
      adminDb.collection("reviews").where("customerId", "==", uid).get(),
      adminDb.collection("paymentEvents").where("customerId", "==", uid).get(),
    ]);

    // ── 2. Batch-delete all user documents ────────────────────────────────────
    const allRefs = [
      adminDb.collection("users").doc(uid),
      ...ordersSnap.docs.map((d) => d.ref),
      ...entitlementsSnap.docs.map((d) => d.ref),
      ...downloadLogsSnap.docs.map((d) => d.ref),
      ...offerRedemptionsSnap.docs.map((d) => d.ref),
      ...couponRedemptionsSnap.docs.map((d) => d.ref),
      ...referralRewardsSnap.docs.map((d) => d.ref),
      ...reviewsSnap.docs.map((d) => d.ref),
      ...paymentEventsSnap.docs.map((d) => d.ref),
    ];

    // loginAttempts and otpVerifications are keyed by email
    if (email) {
      const emailKey = email.toLowerCase().trim().replace(/[^a-z0-9@._-]/g, "_");
      allRefs.push(adminDb.collection("loginAttempts").doc(emailKey));
      allRefs.push(adminDb.collection("otpVerifications").doc(emailKey));

      // Newsletter subscriber doc is keyed by SHA-256 of the email
      const subscriberId = createHash("sha256").update(email.toLowerCase()).digest("hex");
      allRefs.push(adminDb.collection("newsletterSubscribers").doc(subscriberId));
    }

    const BATCH_LIMIT = 500;
    for (let i = 0; i < allRefs.length; i += BATCH_LIMIT) {
      const batch = adminDb.batch();
      allRefs.slice(i, i + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    // ── 3. Delete the Firebase Auth record ────────────────────────────────────
    await adminAuth.deleteUser(uid);

    // ── 4. Clear the session cookie ───────────────────────────────────────────
    const res = NextResponse.json({ success: true });
    res.cookies.set("session", "", { maxAge: 0, path: "/" });
    return res;
  } catch (err) {
    console.error("[delete-account] error:", err);
    return NextResponse.json(
      { error: "Failed to delete account. Please try again." },
      { status: 500 },
    );
  }
}
