// Firestore-backed distributed rate limiter.
// Safe on Vercel serverless — state is shared across all instances and regions.
// Documents auto-expire via a Firestore TTL policy on the `expireAt` field.
// To enable TTL: Firebase Console → Firestore → Indexes → TTL → collection `_rateLimits`, field `expireAt`.

import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

export async function rateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number }
): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const bucket = Math.floor(Date.now() / windowMs);
  const docId  = `${key}:${bucket}`;
  const ref    = adminDb.collection("_rateLimits").doc(docId);
  const expireAt = new Date(Date.now() + windowMs * 2); // keep doc alive for 2 windows

  try {
    const newCount = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? (snap.data()!.count as number) : 0;
      const next = current + 1;
      tx.set(ref, { count: FieldValue.increment(1), expireAt }, { merge: true });
      return next;
    });

    if (newCount > limit) {
      const windowEnd = (bucket + 1) * windowMs;
      return { allowed: false, retryAfterMs: windowEnd - Date.now() };
    }
    return { allowed: true, retryAfterMs: 0 };
  } catch {
    // Fail open — never block a legitimate request due to a Firestore error.
    return { allowed: true, retryAfterMs: 0 };
  }
}
