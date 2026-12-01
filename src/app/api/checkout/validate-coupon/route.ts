/**
 * POST /api/checkout/validate-coupon
 *
 * Validates a coupon code or offer code server-side and returns the discount
 * amount. Does NOT consume the coupon — that happens atomically in create-order.
 *
 * Never trust the discount amount from the client. Always call this to preview,
 * then re-validate inside create-order before charging.
 */

import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { validateCoupon, validateOffer } from "@/lib/discount";
import { getOrdersByCustomer } from "@/lib/firebase/firestore";
import { rateLimit } from "@/lib/ratelimit";
import { z } from "zod";
import type { Coupon, Offer } from "@/types";

const schema = z.object({
  code: z.string().min(1),
  bookIds: z.array(z.string()).min(1),
  categoryIds: z.array(z.string()).default([]),
  subtotalRupees: z.number().positive(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 20, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const { code, bookIds, categoryIds, subtotalRupees } = parsed.data;
    const upperCode = code.toUpperCase().trim().replace(/[^A-Z0-9\-]/g, "");
    if (!upperCode) {
      return NextResponse.json({ success: false, error: "Invalid coupon code" }, { status: 422 });
    }
    const safeBookIds = bookIds.map((id) => id.replace(/[^a-zA-Z0-9_\-]/g, "")).filter(Boolean);
    const safeCategoryIds = categoryIds.map((id) => id.replace(/[^a-zA-Z0-9_\-]/g, "")).filter(Boolean);

    const sessionUser = await getSessionUser();
    const customerId = sessionUser?.uid ?? "guest";

    // ── 1. Check legacy Coupons collection ──────────────────────────────────
    const couponSnap = await adminDb
      .collection("coupons")
      .where("code", "==", upperCode)
      .limit(1)
      .get();

    if (!couponSnap.empty) {
      const coupon = { id: couponSnap.docs[0].id, ...couponSnap.docs[0].data() } as Coupon;
      const result = validateCoupon(coupon, subtotalRupees);
      if (!result.valid) {
        return NextResponse.json({ success: false, error: result.error }, { status: 422 });
      }
      return NextResponse.json({
        success: true,
        data: {
          type: "coupon",
          couponId: coupon.id,
          code: upperCode,
          discountRupees: result.discountRupees,
          title: `Coupon: ${upperCode}`,
          discountType: coupon.discountType,
          discountValue: coupon.discountValue,
        },
      });
    }

    // ── 2. Check Offers collection ───────────────────────────────────────────
    // Single-field query only — no composite index required
    const now = new Date().toISOString();
    const offerSnap = await adminDb
      .collection("offers")
      .where("couponCode", "==", upperCode)
      .get();

    const matchingOffer = offerSnap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Offer))
      .find(
        (o) =>
          o.status === "active" &&
          o.startAt <= now &&
          (!o.endAt || o.endAt > now)
      );

    if (matchingOffer) {
      const offer = matchingOffer;

      // First-order check (server-side)
      let isFirstOrder = false;
      if (offer.customerEligibility === "new_customers") {
        if (customerId === "guest") {
          return NextResponse.json(
            { success: false, error: "Sign in to use this coupon" },
            { status: 422 }
          );
        }
        const pastOrders = await getOrdersByCustomer(customerId);
        const paidOrders = pastOrders.filter((o) => o.paymentStatus === "paid");
        isFirstOrder = paidOrders.length === 0;
      }

      // Per-customer usage
      let perCustomerUsage = 0;
      if (offer.usageLimitPerCustomer != null && customerId !== "guest") {
        const redSnap = await adminDb
          .collection("offerRedemptions")
          .where("offerId", "==", offer.id)
          .where("customerId", "==", customerId)
          .get();
        perCustomerUsage = redSnap.size;
      }

      const result = validateOffer(offer, {
        subtotalRupees,
        bookIds: safeBookIds,
        categoryIds: safeCategoryIds,
        isFirstOrder,
        customerId,
        perCustomerUsage,
        couponCode: upperCode,
      });

      if (!result.valid) {
        return NextResponse.json({ success: false, error: result.error }, { status: 422 });
      }

      return NextResponse.json({
        success: true,
        data: {
          type: "offer",
          offerId: offer.id,
          code: upperCode,
          discountRupees: result.discountRupees,
          title: offer.title,
          discountType: offer.discountType,
          discountValue: offer.discountValue,
        },
      });
    }

    // ── 3. Not found ─────────────────────────────────────────────────────────
    return NextResponse.json(
      { success: false, error: "Invalid coupon code. Please check and try again." },
      { status: 422 }
    );
  } catch (err) {
    const safeErr = String(err instanceof Error ? err.message : err).replace(/[\r\n]/g, " ");
    console.error("[validate-coupon]", safeErr);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
