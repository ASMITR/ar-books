import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/firebase/auth-server";
import { adminDb } from "@/lib/firebase/admin";
import { getBookById } from "@/lib/firebase/firestore";
import PdfReader from "@/components/reader/PdfReader";
import Link from "next/link";
import { ArrowLeft, Library } from "lucide-react";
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

      {/* ── Back bar ── */}
      <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 bg-[#0D1F17] border-b border-white/[0.06]">
        <Link
          href="/account/library"
          className="group inline-flex items-center gap-2 bg-white/[0.06] hover:bg-[#FFC928] border border-white/[0.08] hover:border-[#FFC928] rounded-xl px-3 py-1.5 transition-all duration-200"
        >
          <ArrowLeft size={13} className="text-[#FFC928] group-hover:text-[#0D1F17] transition-colors" />
          <Library size={12} className="text-white/40 group-hover:text-[#0D1F17] transition-colors" />
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFC928] group-hover:text-[#0D1F17] transition-colors">
            Library
          </span>
        </Link>

        {/* Book title centred */}
        <div className="flex-1 min-w-0 text-center">
          <p className="text-[11px] font-semibold text-white/50 truncate">{book.title}</p>
        </div>

        {/* Spacer to balance the left button */}
        <div className="w-[88px] shrink-0" />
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
