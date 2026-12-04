import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { rateLimit } from "@/lib/ratelimit";
import { adminDb } from "@/lib/firebase/admin";
import { z } from "zod";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

const schema = z.object({
  name:    z.string().min(1).max(100),
  email:   z.string().email().max(254),
  subject: z.string().min(1).max(200),
  message: z.string().min(1).max(5000),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed, retryAfterMs } = await rateLimit(ip, { limit: 5, windowMs: 60_000 });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait before sending another message." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(retryAfterMs / 1000)) } }
    );
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "All fields are required." }, { status: 400 });
  }

  const { name, email, subject, message } = parsed.data;

  // Save to Firestore
  await adminDb.collection("contactMessages").add({
    name, email, subject, message,
    read: false,
    createdAt: new Date().toISOString(),
  });

  const resend = new Resend(process.env.RESEND_API_KEY!);
  const FROM = process.env.EMAIL_FROM ?? "AR Books <noreply@arbooks.in>";
  const TO   = process.env.CONTACT_EMAIL ?? process.env.SUPPORT_EMAIL ?? "support@asmitrajaramkarbooks.store";

  await resend.emails.send({
    from: FROM,
    to: TO,
    replyTo: email,
    subject: `[Contact] ${escapeHtml(subject)}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
        <div style="background:#080808;padding:24px 32px;">
          <h1 style="color:#FFC928;font-size:18px;margin:0;letter-spacing:2px;">AR BOOKS — Contact Form</h1>
        </div>
        <div style="padding:32px;background:#FAF9F6;border:1px solid #E9E7E2;">
          <p style="margin:0 0 8px;font-size:13px;color:#999;text-transform:uppercase;letter-spacing:1px;">From</p>
          <p style="margin:0 0 20px;font-size:15px;color:#080808;">${escapeHtml(name)} &lt;${escapeHtml(email)}&gt;</p>
          <p style="margin:0 0 8px;font-size:13px;color:#999;text-transform:uppercase;letter-spacing:1px;">Subject</p>
          <p style="margin:0 0 20px;font-size:15px;color:#080808;">${escapeHtml(subject)}</p>
          <p style="margin:0 0 8px;font-size:13px;color:#999;text-transform:uppercase;letter-spacing:1px;">Message</p>
          <p style="margin:0;font-size:15px;color:#080808;line-height:1.7;white-space:pre-wrap;">${escapeHtml(message)}</p>
        </div>
      </div>
    `,
  });

  return NextResponse.json({ ok: true });
}
