import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { requireAuthenticatedUser } from "@/lib/firebase/auth-server";
import { rateLimit } from "@/lib/ratelimit";
import cloudinary from "@/lib/cloudinary";

function isValidId(v: string) {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(v);
}

export async function GET(req: NextRequest) {
  try {
    // Auth first — before any rate-limit key derivation
    const user = await requireAuthenticatedUser();

    // Rate-limit per authenticated user (20 req/min — each covers a full PDF load)
    const { allowed, retryAfterMs } = await rateLimit(`reader:${user.uid}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
      );
    }

    const bookId = req.nextUrl.searchParams.get("bookId");
    if (!bookId || !isValidId(bookId)) {
      return NextResponse.json({ error: "Missing bookId" }, { status: 400 });
    }

    // Verify active entitlement
    const entSnap = await adminDb
      .collection("downloadEntitlements")
      .where("customerId", "==", user.uid)
      .where("productId", "==", bookId)
      .where("status", "==", "active")
      .limit(1)
      .get();

    if (entSnap.empty) {
      return NextResponse.json({ error: "No entitlement" }, { status: 403 });
    }

    const bookDoc = await adminDb.collection("books").doc(bookId).get();
    if (!bookDoc.exists) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    const { privatePdfPath, privatePdfUrl } = bookDoc.data()!;

    let publicId: string | null = null;
    if (typeof privatePdfPath === "string" && privatePdfPath) {
      publicId = privatePdfPath;
    } else if (typeof privatePdfUrl === "string" && privatePdfUrl.startsWith("https://")) {
      const match = privatePdfUrl.match(/\/upload\/(?:v\d+\/)?(.+)$/);
      publicId = match ? match[1].replace(/\.[^/.]+$/, "") : null;
    }

    if (!publicId) {
      return NextResponse.json({ error: "PDF not available" }, { status: 404 });
    }

    // Short-lived signed URL — never sent to browser
    const signedUrl = cloudinary.url(publicId, {
      resource_type: "raw",
      type: "upload",
      secure: true,
      sign_url: true,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    // Support HTTP Range requests so PDF.js can load pages efficiently
    const upstreamHeaders: HeadersInit = {};
    const rangeHeader = req.headers.get("range");
    if (rangeHeader) upstreamHeaders["Range"] = rangeHeader;

    const upstream = await fetch(signedUrl, { headers: upstreamHeaders });
    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: "PDF fetch failed" }, { status: 502 });
    }

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", "application/pdf");
    responseHeaders.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("X-Frame-Options", "SAMEORIGIN");
    responseHeaders.set("X-Robots-Tag", "noindex, nofollow");
    // Prevent downstream caches from storing this
    responseHeaders.set("Pragma", "no-cache");

    // Forward range-response headers if present
    const contentRange = upstream.headers.get("content-range");
    const contentLength = upstream.headers.get("content-length");
    if (contentRange) responseHeaders.set("Content-Range", contentRange);
    if (contentLength) responseHeaders.set("Content-Length", contentLength);
    if (rangeHeader) responseHeaders.set("Accept-Ranges", "bytes");

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "UNAUTHENTICATED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[reader/stream]", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Stream failed" }, { status: 500 });
  }
}
