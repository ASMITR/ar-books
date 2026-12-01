import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { getApprovedReviews, getUserReviewForBook, getEntitlementsByCustomer } from "@/lib/firebase/firestore";
import { rateLimit } from "@/lib/ratelimit";
import { z } from "zod";

const reviewSchema = z.object({
  bookId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  body: z.string().min(10).max(2000),
});

// GET /api/reviews?bookId=xxx  — public, returns approved reviews
export async function GET(req: NextRequest) {
  const bookId = req.nextUrl.searchParams.get("bookId");
  if (!bookId) return NextResponse.json({ error: "bookId required" }, { status: 400 });

  const reviews = await getApprovedReviews(bookId);
  return NextResponse.json({ success: true, data: reviews });
}

// POST /api/reviews  — authenticated, one review per purchased book
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 10, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });

  const body = await req.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { bookId, rating, body: reviewBody } = parsed.data;

  // Must have purchased the book
  const entitlements = await getEntitlementsByCustomer(user.uid);
  const hasPurchased = entitlements.some((e) => e.productId === bookId);
  if (!hasPurchased) {
    return NextResponse.json({ error: "You must purchase this book before reviewing it." }, { status: 403 });
  }

  // One review per user per book
  const existing = await getUserReviewForBook(user.uid, bookId);
  if (existing) {
    return NextResponse.json({ error: "You have already reviewed this book." }, { status: 409 });
  }

  const now = new Date().toISOString();
  const ref = adminDb.collection("reviews").doc();
  await ref.set({
    bookId,
    customerId: user.uid,
    customerName: user.displayName ?? "Reader",
    rating,
    body: reviewBody,
    approved: false, // admin must approve
    createdAt: now,
  });

  return NextResponse.json({ success: true, data: { id: ref.id } }, { status: 201 });
}
