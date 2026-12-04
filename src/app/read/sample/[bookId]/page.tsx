import { notFound } from "next/navigation";
import { getBookById } from "@/lib/firebase/firestore";
import PdfReader from "@/components/reader/PdfReader";
import Link from "next/link";
import { ArrowLeft, ShoppingCart } from "lucide-react";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ bookId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { bookId } = await params;
  const book = await getBookById(bookId);
  return {
    title: book ? `Free Sample: ${book.title}` : "Sample Reader",
    robots: { index: false, follow: false },
  };
}

export const dynamic = "force-dynamic";

export default async function SampleReadPage({ params }: Props) {
  const { bookId } = await params;
  const book = await getBookById(bookId);

  if (!book || !book.published || (!book.previewPdfPath && !book.previewPdfUrl)) {
    notFound();
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#1c1c1e]">

      {/* ── Top bar ── */}
      <div className="shrink-0 flex items-center gap-3 px-4 py-2.5 bg-[#0D1F17] border-b border-white/[0.06]">
        <Link
          href={`/books/${book.slug}`}
          className="group inline-flex items-center gap-2 bg-white/[0.06] hover:bg-[#FFC928] border border-white/[0.08] hover:border-[#FFC928] rounded-xl px-3 py-1.5 transition-all duration-200"
        >
          <ArrowLeft size={13} className="text-[#FFC928] group-hover:text-[#0D1F17] transition-colors" />
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FFC928] group-hover:text-[#0D1F17] transition-colors">
            Back
          </span>
        </Link>

        <div className="flex-1 min-w-0 text-center">
          <p className="text-[11px] font-semibold text-white/50 truncate">
            Free Sample — {book.title}
          </p>
        </div>

        <Link
          href={`/books/${book.slug}`}
          className="group inline-flex items-center gap-2 bg-[#FFC928] hover:bg-[#FFD54F] rounded-xl px-3 py-1.5 transition-all duration-200"
        >
          <ShoppingCart size={13} className="text-[#0D1F17]" />
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0D1F17]">
            Buy Full Book
          </span>
        </Link>
      </div>

      {/* ── Reader ── */}
      <div className="flex-1 overflow-hidden">
        <PdfReader
          bookId={bookId}
          bookTitle={`Sample: ${book.title}`}
          watermarkName="Free Sample"
          watermarkEmail="ar-books.com"
          streamUrl={`/api/downloads/preview?bookId=${bookId}`}
          readOnly
        />
      </div>
    </div>
  );
}
