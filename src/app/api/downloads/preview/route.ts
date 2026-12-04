import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/ratelimit";
import cloudinary from "@/lib/cloudinary";

function isValidId(v: string) {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(v);
}

export async function GET(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "anon";
    const { allowed, retryAfterMs } = await rateLimit(`preview:${ip}`, {
      limit: 30,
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

    const bookDoc = await adminDb.collection("books").doc(bookId).get();
    if (!bookDoc.exists) {
      return NextResponse.json({ error: "Book not found" }, { status: 404 });
    }

    const { previewPdfPath, previewPdfUrl, published } = bookDoc.data()!;

    if (!published) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let publicId: string | null = null;
    if (typeof previewPdfPath === "string" && previewPdfPath) {
      publicId = previewPdfPath;
    } else if (typeof previewPdfUrl === "string" && previewPdfUrl.startsWith("https://")) {
      const match = previewPdfUrl.match(/\/upload\/(?:v\d+\/)?(.+)$/);
      publicId = match ? match[1].replace(/\.[^/.]+$/, "") : null;
    }

    if (!publicId) {
      return NextResponse.json({ error: "No sample available" }, { status: 404 });
    }

    const signedUrl = cloudinary.url(publicId, {
      resource_type: "raw",
      type: "upload",
      secure: true,
      sign_url: true,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });

    const upstreamHeaders: HeadersInit = {};
    const rangeHeader = req.headers.get("range");
    if (rangeHeader) upstreamHeaders["Range"] = rangeHeader;

    const upstream = await fetch(signedUrl, { headers: upstreamHeaders });
    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: "PDF fetch failed" }, { status: 502 });
    }

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", "application/pdf");
    responseHeaders.set("Cache-Control", "public, max-age=3600");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("X-Frame-Options", "SAMEORIGIN");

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
    console.error("[downloads/preview]", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: "Preview failed" }, { status: 500 });
  }
}
