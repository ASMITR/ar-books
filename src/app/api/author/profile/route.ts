import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { requireAuthor } from "@/lib/firebase/auth-server";
import { writeAuditLog } from "@/lib/audit";
import { z } from "zod";

const updateSchema = z.object({
  displayName: z.string().min(2).optional(),
  bio: z.string().max(1000).optional(),
  website: z.string().url().optional().or(z.literal("")),
  institution: z.string().optional(),
  socialLinks: z.array(z.object({ platform: z.string(), url: z.string().url() })).optional(),
});

export async function GET() {
  try {
    const user = await requireAuthor();
    const doc = await adminDb.collection("authorProfiles").doc(user.uid).get();
    if (!doc.exists) {
      return NextResponse.json({ error: "Author profile not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: { id: doc.id, ...doc.data() } });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNAUTHENTICATED" || err.message === "FORBIDDEN")) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuthor();
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    await adminDb.collection("authorProfiles").doc(user.uid).update({
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNAUTHENTICATED" || err.message === "FORBIDDEN")) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await requireAuthor();
    const uid = user.uid;

    const profileDoc = await adminDb.collection("authorProfiles").doc(uid).get();
    const profileData = profileDoc.data() ?? {};

    // Unpublish all books by this author
    const booksSnap = await adminDb.collection("books").where("authorUid", "==", uid).get();
    if (!booksSnap.empty) {
      const bookBatch = adminDb.batch();
      booksSnap.docs.forEach((d) =>
        bookBatch.update(d.ref, { published: false, updatedAt: new Date().toISOString() })
      );
      await bookBatch.commit();
    }

    // Delete Firestore docs
    const deleteBatch = adminDb.batch();
    deleteBatch.delete(adminDb.collection("authorProfiles").doc(uid));
    deleteBatch.delete(adminDb.collection("users").doc(uid));
    await deleteBatch.commit();

    // Delete Firebase Auth account
    await adminAuth.revokeRefreshTokens(uid);
    await adminAuth.deleteUser(uid);

    writeAuditLog({
      actorUid: uid,
      actorEmail: user.email ?? "",
      actorRole: "author",
      action: "author_self_deleted",
      resourceType: "authorProfile",
      resourceId: uid,
      resourceTitle: profileData.displayName as string,
    }).catch(() => {});

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof Error && (err.message === "UNAUTHENTICATED" || err.message === "FORBIDDEN")) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
