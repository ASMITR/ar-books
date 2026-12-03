import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { adminDb } from "@/lib/firebase/admin";
import { getBookById } from "@/lib/firebase/firestore";
import PdfReader from "@/components/reader/PdfReader";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ bookId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { bookId } = await params;
  const book = await getBookById(bookId);
  return {
    title: book ? `Reading: ${book.title}` : "Reader",
    robots: { index: false, follow: false },
  };
}

export const dynamic = "force-dynamic";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const masked =
    local.length <= 2
      ? local[0] + "***"
      : local[0] + "*".repeat(Math.min(local.length - 2, 4)) + local[local.length - 1];
  return `${masked}@${domain}`;
}

export default async function ReadPage({ params }: Props) {
  const { bookId } = await params;

  const user = await getSessionUser();
  if (!user) redirect(`/login?next=/read/${bookId}`);

  const entSnap = await adminDb
    .collection("downloadEntitlements")
    .where("customerId", "==", user.uid)
    .where("productId", "==", bookId)
    .where("status", "==", "active")
    .limit(1)
    .get();

  if (entSnap.empty) redirect("/books");

  const book = await getBookById(bookId);
  if (!book) redirect("/account/library");

  const progressDoc = await adminDb
    .collection("readingProgress")
    .doc(`${user.uid}_${bookId}`)
    .get();
  const initialPage = progressDoc.exists ? (progressDoc.data()!.page as number) : 1;

  const watermarkName  = user.displayName ?? "Reader";
  const watermarkEmail = user.email ? maskEmail(user.email) : "";

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#1c1c1e]">
      {/* Back button */}
      <div className="shrink-0 px-3 py-2 bg-[#0D1F17] border-b border-white/[0.06]">
        <Link
          href="/account/library"
          className="inline-flex items-center gap-1.5 text-[#FFC928] text-xs font-semibold hover:text-white transition-colors"
        >
          <ArrowLeft size={13} />
          Back to Library
        </Link>
      </div>

      {/* Full-height reader — takes all remaining viewport */}
      <div className="flex-1 overflow-hidden">
        <PdfReader
          bookId={bookId}
          bookTitle={book.title}
          bookAuthor={book.author}
          watermarkName={watermarkName}
          watermarkEmail={watermarkEmail}
          initialPage={initialPage}
        />
      </div>
    </div>
  );
}
