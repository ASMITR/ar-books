import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { razorpay } from "@/lib/razorpay";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { generateOrderNumber } from "@/lib/utils";
import {
  validateCoupon,
  validateOffer,
  buildCouponSnapshot,
  buildOfferSnapshot,
} from "@/lib/discount";
import { getOrdersByCustomer, getStoreSettings } from "@/lib/firebase/firestore";
import { z } from "zod";
import type { OrderItem, Coupon, Offer, AppliedDiscount } from "@/types";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { rateLimit } from "@/lib/ratelimit";

const schema = z.object({
  items: z.array(z.object({ bookId: z.string() })).min(1).max(20),
  customerName: z.string().min(2).max(100),
  customerEmail: z.string().email().max(254),
  phone: z.string().max(20).optional(),
  couponCode: z.string().max(50).optional(),
  recaptchaToken: z.string().min(1, "reCAPTCHA token is required"),
});

export async function POST(req: NextRequest) {
  try {
    // ── IP rate limit (before any parsing) ───────────────────────────────────
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 10, windowMs: 60_000 });
    if (!allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    if (!keyId) {
      return NextResponse.json(
        { success: false, error: "Payment gateway is not configured" },
        { status: 500 }
      );
    }

    const { items, customerName, customerEmail, phone, couponCode, recaptchaToken } = parsed.data;

    // ── reCAPTCHA verification ────────────────────────────────────────────────
    const captchaOk = await verifyRecaptcha(recaptchaToken, 0.5);
    if (!captchaOk) {
      return NextResponse.json({ success: false, error: "reCAPTCHA verification failed" }, { status: 403 });
    }

    const sessionUser = await getSessionUser();
    const customerId = sessionUser?.uid ?? "guest";

    // ── 1. Fetch trusted book data from DB ────────────────────────────────────
    const bookDocs = await Promise.all(
      items.map((i) => adminDb.collection("books").doc(i.bookId).get())
    );

    const orderItems: OrderItem[] = [];
    let subtotalRupees = 0;
    const bookIds: string[] = [];
    const categoryIds: string[] = [];

    for (const doc of bookDocs) {
      if (!doc.exists) {
        return NextResponse.json({ success: false, error: "Book not found" }, { status: 404 });
      }
      const data = doc.data()!;
      if (!data.published) {
        return NextResponse.json({ success: false, error: "Book not available" }, { status: 400 });
      }
      orderItems.push({
        bookId: doc.id,
        title: data.title,
        priceRupees: data.priceRupees,
        coverImageUrl: data.coverImageUrl ?? null,
      });
      subtotalRupees += data.priceRupees;
      bookIds.push(doc.id);
      if (Array.isArray(data.categoryIds)) categoryIds.push(...data.categoryIds);
    }

    // ── 2. Server-side coupon / offer validation ───────────────────────────────
    let discountRupees = 0;
    let appliedDiscount: AppliedDiscount | null = null;
    let resolvedCouponId: string | null = null;
    let resolvedOfferId: string | null = null;

    if (couponCode) {
      const upperCode = couponCode.toUpperCase().trim().replace(/[^A-Z0-9\-]/g, "");
      if (!upperCode) {
        return NextResponse.json({ success: false, error: "Invalid coupon code" }, { status: 422 });
      }

      // Check legacy Coupons collection first
      const couponSnap = await adminDb
        .collection("coupons")
        .where("code", "==", upperCode)
        .limit(1)
        .get();

      if (!couponSnap.empty) {
        const coupon = { id: couponSnap.docs[0].id, ...couponSnap.docs[0].data() } as Coupon;

        // Per-customer single-use enforcement for legacy coupons
        if (customerId !== "guest") {
          const alreadyUsed = await adminDb
            .collection("couponRedemptions")
            .where("couponId", "==", coupon.id)
            .where("customerId", "==", customerId)
            .limit(1)
            .get();
          if (!alreadyUsed.empty) {
            return NextResponse.json(
              { success: false, error: "You have already used this coupon." },
              { status: 422 }
            );
          }
        }

        const result = validateCoupon(coupon, subtotalRupees);
        if (!result.valid) {
          return NextResponse.json({ success: false, error: result.error }, { status: 422 });
        }
        discountRupees = result.discountRupees;
        appliedDiscount = buildCouponSnapshot(coupon, discountRupees);
        resolvedCouponId = coupon.id;
      } else {
        // Check Offers collection — single-field query, no composite index needed
        const now = new Date().toISOString();
        const offerSnap = await adminDb
          .collection("offers")
          .where("couponCode", "==", upperCode)
          .get();

        const matchedOffer = offerSnap.docs
          .map((d) => ({ id: d.id, ...d.data() } as Offer))
          .find(
            (o) =>
              o.status === "active" &&
              o.startAt <= now &&
              (!o.endAt || o.endAt > now)
          );

        if (matchedOffer) {
          const offer = matchedOffer;

          // First-order eligibility check (server-authoritative)
          let isFirstOrder = false;
          if (offer.customerEligibility === "new_customers") {
            if (customerId === "guest") {
              return NextResponse.json(
                { success: false, error: "Sign in to use this coupon" },
                { status: 422 }
              );
            }
            const pastOrders = await getOrdersByCustomer(customerId);
            isFirstOrder = pastOrders.filter((o) => o.paymentStatus === "paid").length === 0;
          } else {
            // For "all" or "existing_customers" types
            if (customerId !== "guest") {
              const pastOrders = await getOrdersByCustomer(customerId);
              isFirstOrder = pastOrders.filter((o) => o.paymentStatus === "paid").length === 0;
            }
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
            bookIds,
            categoryIds,
            isFirstOrder,
            customerId,
            perCustomerUsage,
            couponCode: upperCode,
          });

          if (!result.valid) {
            return NextResponse.json({ success: false, error: result.error }, { status: 422 });
          }
          discountRupees = result.discountRupees;
          appliedDiscount = buildOfferSnapshot(offer, discountRupees);
          resolvedOfferId = offer.id;
        } else {
          return NextResponse.json(
            { success: false, error: "Invalid coupon code. Please check and try again." },
            { status: 422 }
          );
        }
      }
    }

    // ── 3. Fetch tax rate from store settings ─────────────────────────────────
    const settings   = await getStoreSettings();
    const taxPercent = typeof settings?.taxPercent === "number" && settings.taxPercent > 0
      ? settings.taxPercent
      : 0;

    // ── 4. Calculate final total ───────────────────────────────────────────────
    // Tax is applied on the post-discount amount (common GST practice).
    const postDiscountRupees = Math.max(subtotalRupees - discountRupees, 0);
    const taxRupees          = Math.round(postDiscountRupees * taxPercent / 100 * 100) / 100;
    const totalRupees        = Math.max(postDiscountRupees + taxRupees, 1); // Razorpay min ₹1
    const totalPaise         = Math.round(totalRupees * 100); // only for Razorpay
    if (!Number.isSafeInteger(totalPaise)) {
      return NextResponse.json(
        { success: false, error: "Order total calculation error" },
        { status: 500 }
      );
    }

    const orderNumber = generateOrderNumber();

    // ── 5. Create Razorpay order (server-side, authoritative amount) ──────────
    const rzpOrder = await razorpay.orders.create({
      amount: totalPaise,
      currency: "INR",
      receipt: orderNumber,
    });

    // ── 6. Persist pending internal order ─────────────────────────────────────
    const now = new Date().toISOString();
    const orderRef = adminDb.collection("orders").doc();
    await orderRef.set({
      orderNumber,
      customerId,
      customerEmail,
      customerName,
      phone: phone ?? null,
      items: orderItems,
      subtotalRupees,
      discountRupees,
      taxRupees,
      totalRupees,
      currency: "INR",
      paymentStatus: "pending",
      fulfillmentStatus: "pending",
      razorpayOrderId: rzpOrder.id,
      razorpayPaymentId: null,
      appliedDiscount: appliedDiscount ?? null,
      // Store references to atomically increment usageCount on payment
      _pendingCouponId: resolvedCouponId ?? null,
      _pendingOfferId: resolvedOfferId ?? null,
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    });

    return NextResponse.json({
      success: true,
      data: {
        orderId: orderRef.id,
        razorpayOrderId: rzpOrder.id,
        amount: totalPaise,
        currency: "INR",
        keyId,
        discountRupees,
        taxRupees,
        taxPercent,
        appliedDiscount,
      },
    });
  } catch (err) {
    console.error("[create-order]", err);
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number(err.statusCode)
        : undefined;
    if (statusCode === 401) {
      return NextResponse.json(
        { success: false, error: "Razorpay authentication failed" },
        { status: 401 }
      );
    }
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
