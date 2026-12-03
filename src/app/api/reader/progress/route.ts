import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireAuthenticatedUser } from "@/lib/firebase/auth-server";

function isValidId(v: string) {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(v);
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const bookId = req.nextUrl.searchParams.get("bookId");
    if (!bookId || !isValidId(bookId)) {
      return NextResponse.json({ error: "Missing bookId" }, { status: 400 });
    }

    const doc = await adminDb
      .collection("readingProgress")
      .doc(`${user.uid}_${bookId}`)
      .get();

    return NextResponse.json({
      page: doc.exists ? (doc.data()!.page as number) : 1,
    });
  } catch {
    return NextResponse.json({ page: 1 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser();
    const { bookId, page } = await req.json();
    if (!bookId || !isValidId(bookId) || typeof page !== "number" || page < 1) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    await adminDb
      .collection("readingProgress")
      .doc(`${user.uid}_${bookId}`)
      .set({ page, updatedAt: new Date().toISOString() }, { merge: true });

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
