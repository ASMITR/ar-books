import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { z } from "zod";

const DELETABLE = [
  "orders", "downloadEntitlements", "downloadLogs", "paymentEvents",
  "couponRedemptions", "offerRedemptions", "books", "categories", "series",
  "articles", "reviews", "coupons", "offers", "users", "notifications",
  "auditLogs", "approvalRecords", "authorInvitations", "authorProfiles",
  "referralRewards",
] as const;

export type DeletableCollection = (typeof DELETABLE)[number];

const deleteAllSchema  = z.object({ collection: z.enum(DELETABLE) });
const deleteOneSchema  = z.object({ collection: z.enum(DELETABLE), docId: z.string().min(1) });
const fetchDocsSchema  = z.object({ collection: z.enum(DELETABLE), pageSize: z.number().int().min(1).max(100).default(50), cursor: z.string().optional() });

async function deleteCollection(name: string): Promise<number> {
  let deleted = 0;
  while (true) {
    const snap = await adminDb.collection(name).limit(400).get();
    if (snap.empty) break;
    const batch = adminDb.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.docs.length;
  }
  return deleted;
}

async function assertAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

// ── GET /api/admin/data-manager
//    ?mode=counts                          → doc counts for all collections
//    ?mode=docs&collection=X&pageSize=50   → paginated docs
//    ?mode=docs&collection=X&cursor=DOCID  → next page
export async function GET(req: NextRequest) {
  if (!await assertAdmin()) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") ?? "counts";

  if (mode === "counts") {
    const counts: Record<string, number> = {};
    await Promise.all(
      DELETABLE.map(async (col) => {
        const snap = await adminDb.collection(col).count().get();
        counts[col] = snap.data().count;
      })
    );
    return NextResponse.json({ success: true, counts });
  }

  if (mode === "docs") {
    const parsed = fetchDocsSchema.safeParse({
      collection: searchParams.get("collection"),
      pageSize: Number(searchParams.get("pageSize") ?? 50),
      cursor: searchParams.get("cursor") ?? undefined,
    });
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid params" }, { status: 400 });

    const { collection, pageSize, cursor } = parsed.data;
    // Collections without createdAt (e.g. categories) fall back to unordered
    const ORDERED = ["orders","downloadEntitlements","downloadLogs","paymentEvents",
      "couponRedemptions","offerRedemptions","books","series","articles","reviews",
      "coupons","offers","users","notifications","auditLogs","approvalRecords",
      "authorInvitations","authorProfiles","referralRewards"];
    const useOrder = ORDERED.includes(collection);
    let query: FirebaseFirestore.Query = useOrder
      ? adminDb.collection(collection).orderBy("createdAt", "desc").limit(pageSize)
      : adminDb.collection(collection).limit(pageSize);

    if (cursor) {
      const cursorDoc = await adminDb.collection(collection).doc(cursor).get();
      if (cursorDoc.exists) query = query.startAfter(cursorDoc);
    }

    const snap = await query.get();
    const docs = snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
    const nextCursor = snap.docs.length === pageSize ? snap.docs[snap.docs.length - 1].id : null;

    return NextResponse.json({ success: true, docs, nextCursor });
  }

  return NextResponse.json({ success: false, error: "Unknown mode" }, { status: 400 });
}

// ── POST /api/admin/data-manager
//    { collection }          → delete entire collection
//    { collection, docId }   → delete single document
export async function POST(req: NextRequest) {
  if (!await assertAdmin()) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }

  // Single doc delete
  const oneResult = deleteOneSchema.safeParse(body);
  if (oneResult.success) {
    try {
      await adminDb.collection(oneResult.data.collection).doc(oneResult.data.docId).delete();
      return NextResponse.json({ success: true, deleted: 1 });
    } catch (err) {
      console.error("[data-manager] single delete error:", err);
      return NextResponse.json({ success: false, error: "Delete failed" }, { status: 500 });
    }
  }

  // Full collection delete
  const allResult = deleteAllSchema.safeParse(body);
  if (allResult.success) {
    try {
      const deleted = await deleteCollection(allResult.data.collection);
      return NextResponse.json({ success: true, deleted });
    } catch (err) {
      console.error("[data-manager] collection delete error:", err);
      return NextResponse.json({ success: false, error: "Delete failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ success: false, error: "Invalid collection" }, { status: 400 });
}
