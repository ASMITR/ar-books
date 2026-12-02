import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { z } from "zod";

const schema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try { body = await req.json(); } catch {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }

    const { orderId, razorpayOrderId } = parsed.data;
    const orderRef = adminDb.collection("orders").doc(orderId);
    const orderDoc = await orderRef.get();

    if (!orderDoc.exists) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    const order = orderDoc.data()!;

    // Only mark pending orders as failed; never downgrade paid orders
    if (order.paymentStatus !== "pending") {
      return NextResponse.json({ success: true });
    }

    // Verify the razorpayOrderId matches to prevent cross-order tampering
    if (order.razorpayOrderId !== razorpayOrderId) {
      return NextResponse.json({ success: false, error: "Order mismatch" }, { status: 400 });
    }

    const now = new Date().toISOString();
    await orderRef.update({ paymentStatus: "failed", updatedAt: now });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[cancel-order]", err);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
