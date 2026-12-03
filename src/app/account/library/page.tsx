import { getSessionUser } from "@/lib/firebase/auth-server";
import { getEntitlementsByCustomer } from "@/lib/firebase/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { formatDate } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, ShoppingBag, ArrowRight, Layers, BookMarked } from "lucide-react";
import type { Metadata } from "next";
import type { Book } from "@/types";

export const metadata: Metadata = { title: "My Library" };
export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const user         = await getSessionUser();
  if (!user) return null;
  const entitlements = await getEntitlementsByCustomer(user.uid);

  if (entitlements.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader count={0} />
        <div className="flex flex-col items-center justify-center py-24 px-4 text-center gap-5 bg-white border border-black/[0.06] rounded-3xl">
          <div className="relative">
            <div className="w-16 h-16 bg-[#F2EFE9] rounded-3xl flex items-center justify-center">
              <BookOpen size={24} className="text-[#C8C3BC]" strokeWidth={1.5} />
            </div>
            <div className="absolute -top-1 -right-1 w-5 h-5 bg-[#FFC928] rounded-full flex items-center justify-center">
              <span className="text-[9px] font-bold text-[#0D1F17]">0</span>
            </div>
          </div>
          <div>
            <h3 className="font-heading text-[20px] font-bold text-[#111] mb-1.5">Your library is empty</h3>
            <p className="font-body text-[13px] text-[#999] max-w-[260px] mx-auto leading-relaxed">
              Purchase eBooks to build your personal digital library.
            </p>
          </div>
          <Link href="/books"
            className="inline-flex items-center gap-2 bg-[#0D1F17] text-white font-body text-[11px] font-bold uppercase tracking-[0.14em] px-6 py-3 rounded-2xl hover:bg-[#203A2B] transition-colors">
            <ShoppingBag size={12} /> Browse Books
          </Link>
        </div>
      </div>
    );
  }

  const docRefs  = entitlements.map((ent) => adminDb.collection("books").doc(ent.productId));
  const bookDocs = await adminDb.getAll(...docRefs);
  const books    = bookDocs.map((d) => d.exists ? ({ id: d.id, ...d.data() } as Book) : null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader count={entitlements.length} />

      {/* Shelf grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
        {entitlements.map((ent, i) => {
          const book = books[i];
          if (!book) return null;
          return (
            <article key={ent.id}
              className="group relative flex flex-col bg-white rounded-2xl overflow-hidden border border-[#ECEAE5] h-full hover:border-[#203A2B]/20 hover:shadow-[0_8px_32px_rgba(0,0,0,0.09)] transition-all duration-300 ease-out">

              {/* Cover — identical height/style to BookCard */}
              <Link href={`/books/${book.slug}`} className="relative block bg-[#F2EFE9] shrink-0 h-[200px]" tabIndex={-1} aria-hidden>
                {book.coverImageUrl ? (
                  <Image
                    src={book.coverImageUrl}
                    alt={book.title}
                    fill
                    className="object-contain p-5 transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.04]"
                    style={{ filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.18))" }}
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center p-8">
                    <div className="w-full h-full bg-[#203A2B] flex items-end p-3 rounded shadow-lg transition-transform duration-500 group-hover:-translate-y-1">
                      <span className="font-heading text-white text-xs font-bold leading-tight line-clamp-3">{book.title}</span>
                    </div>
                  </div>
                )}
                <div className="absolute bottom-0 inset-x-0 h-8 bg-gradient-to-t from-white to-transparent pointer-events-none" />
              </Link>

              {/* Info */}
              <div className="flex flex-col flex-1 p-4 gap-2.5">
                <div className="flex flex-col gap-1">
                  <Link href={`/books/${book.slug}`}>
                    <h3 className="font-heading text-[13px] font-bold leading-snug text-[#111] hover:text-[#203A2B] transition-colors line-clamp-2">
                      {book.title}
                    </h3>
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <BookOpen size={9} className="text-[#C4BFB9] shrink-0" strokeWidth={2} />
                    <p className="font-body text-[10px] text-[#C4BFB9] uppercase tracking-[0.1em] truncate">{book.author}</p>
                  </div>
                </div>

                {/* Read button */}
                <div className="mt-auto pt-2.5 border-t border-[#F0EDE8]">
                  <Link
                    href={`/read/${book.id}`}
                    className="w-full flex items-center justify-center gap-1.5 bg-[#0D1F17] text-[#FFC928] font-body text-[10px] font-bold uppercase tracking-[0.12em] py-2.5 rounded-xl hover:bg-[#203A2B] active:scale-[0.98] transition-all duration-200"
                  >
                    <BookMarked size={10} strokeWidth={2.5} />
                    Read Now
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Link href="/books"
        className="group self-start inline-flex items-center gap-2 border border-black/[0.08] bg-white text-[#203A2B] font-body text-[11px] font-bold uppercase tracking-[0.11em] px-5 py-2.5 rounded-2xl hover:border-black/[0.15] hover:shadow-sm transition-all">
        <ShoppingBag size={12} /> Discover More Books
        <ArrowRight size={11} className="text-[#C8C3BC] group-hover:translate-x-0.5 transition-transform" />
      </Link>
    </div>
  );
}

function PageHeader({ count }: { count: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-[#0D1F17] rounded-2xl flex items-center justify-center shrink-0">
          <Layers size={16} className="text-[#FFC928]" strokeWidth={2} />
        </div>
        <div>
          <p className="text-[10px] font-body uppercase tracking-[0.25em] text-[#B8B3AB] leading-none mb-1">Your collection</p>
          <h1 className="font-heading text-[26px] sm:text-[30px] font-bold text-[#111] leading-none">My Library</h1>
        </div>
      </div>
      {count > 0 && (
        <div className="shrink-0 bg-[#F2EFE9] rounded-2xl px-3.5 py-2 text-center">
          <p className="font-heading text-[20px] font-bold text-[#203A2B] leading-none">{count}</p>
          <p className="text-[9px] font-body uppercase tracking-wider text-[#B8B3AB] mt-0.5">{count === 1 ? "eBook" : "eBooks"}</p>
        </div>
      )}
    </div>
  );
}
