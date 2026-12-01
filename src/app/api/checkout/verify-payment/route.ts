import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { verifyPaymentSignature } from "@/lib/razorpay";
import { sendOrderConfirmation } from "@/lib/email";
import { rateLimit } from "@/lib/ratelimit";
import { z } from "zod";
import type { Order } from "@/types";

function sanitizeLog(value: string): string {
  return value.replace(/[\r\n]/g, "_");
}
function errMsg(e: unknown): string {
  return sanitizeLog(e instanceof Error ? e.message : String(e));
}

const schema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 10, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { success: false, error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  try {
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

    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

    // Verify HMAC signature
    const valid = verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature });
    if (!valid) {
      return NextResponse.json({ success: false, error: "Invalid payment signature" }, { status: 400 });
    }

    const orderRef = adminDb.collection("orders").doc(orderId);

    await adminDb.runTransaction(async (tx) => {
      const orderDoc = await tx.get(orderRef);
      if (!orderDoc.exists) throw new Error("Order not found");

      const order = orderDoc.data() as Order & {
        _pendingCouponId?: string | null;
        _pendingOfferId?: string | null;
      };

      // Idempotency — already processed
      if (order.paymentStatus === "paid") return;

      const storedId = Buffer.from(String(order.razorpayOrderId ?? ""));
      const suppliedId = Buffer.from(razorpayOrderId);
      const idsMatch = storedId.length === suppliedId.length &&
        timingSafeEqual(storedId, suppliedId);
      if (!idsMatch) throw new Error("Order ID mismatch");

      const now = new Date().toISOString();

      tx.update(orderRef, {
        paymentStatus: "paid",
        fulfillmentStatus: "fulfilled",
        razorpayPaymentId,
        paidAt: now,
        updatedAt: now,
        // Clear internal tracking fields
        _pendingCouponId: null,
        _pendingOfferId: null,
      });

      // ── Atomically increment coupon usageCount + record per-customer redemption
      if (order._pendingCouponId) {
        const couponRef = adminDb.collection("coupons").doc(order._pendingCouponId);
        tx.update(couponRef, { usageCount: FieldValue.increment(1) });

        // Record per-customer redemption so create-order can enforce single-use
        const couponRedemptionRef = adminDb.collection("couponRedemptions").doc();
        tx.set(couponRedemptionRef, {
          couponId: order._pendingCouponId,
          couponCode: order.appliedDiscount?.couponCode ?? null,
          customerId: order.customerId,
          customerEmail: order.customerEmail,
          orderId,
          discountRupees: order.discountRupees,
          redeemedAt: now,
        });
      }

      // ── Atomically increment offer usageCount + record redemption ───────────
      if (order._pendingOfferId) {
        const offerRef = adminDb.collection("offers").doc(order._pendingOfferId);
        tx.update(offerRef, { usageCount: FieldValue.increment(1) });

        // Record per-customer redemption
        const redemptionRef = adminDb.collection("offerRedemptions").doc();
        tx.set(redemptionRef, {
          offerId: order._pendingOfferId,
          couponCode: order.appliedDiscount?.couponCode ?? null,
          customerId: order.customerId,
          customerEmail: order.customerEmail,
          orderId,
          discountRupees: order.discountRupees,
          redeemedAt: now,
        });
      }

      // ── Create download entitlements ────────────────────────────────────────
      for (const item of order.items) {
        const entRef = adminDb.collection("downloadEntitlements").doc();
        tx.set(entRef, {
          orderId,
          customerId: order.customerId,
          productId: item.bookId,
          status: "active",
          createdAt: now,
        });
      }

      // ── Log payment event ───────────────────────────────────────────────────
      const eventRef = adminDb.collection("paymentEvents").doc();
      tx.set(eventRef, {
        provider: "razorpay",
        providerEventId: razorpayPaymentId,
        eventType: "payment.captured",
        internalOrderId: orderId,
        processingStatus: "processed",
        receivedAt: now,
        processedAt: now,
      });
    });

    // Send confirmation email (outside transaction — non-critical)
    try {
      const orderDoc = await orderRef.get();
      await sendOrderConfirmation({ id: orderId, ...orderDoc.data() } as Order);
    } catch (emailErr) {
      console.error("[verify-payment] email error:", errMsg(emailErr));
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[verify-payment]", errMsg(err));
    return NextResponse.json({ success: false, error: "Verification failed" }, { status: 500 });
  }
}
