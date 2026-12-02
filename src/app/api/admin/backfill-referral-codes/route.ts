import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireAdmin } from "@/lib/firebase/auth-server";

// POST /api/admin/backfill-referral-codes
// Writes referralCode = uid.slice(0,8).toUpperCase() to every user doc missing it.
export async function POST() {
  try {
    await requireAdmin();

    const snap = await adminDb.collection("users").get();
    const batch = adminDb.batch();
    let count = 0;

    for (const doc of snap.docs) {
      const data = doc.data();
      if (!data.referralCode) {
        const code = doc.id.slice(0, 8).toUpperCase();
        batch.update(doc.ref, { referralCode: code, updatedAt: new Date().toISOString() });
        count++;
      }
    }

    if (count > 0) await batch.commit();

    return NextResponse.json({ success: true, backfilled: count });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNAUTHENTICATED" || err.message === "FORBIDDEN")) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ success: false, error: "Backfill failed" }, { status: 500 });
  }
}
