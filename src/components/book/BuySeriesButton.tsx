"use client";

import { useRouter } from "next/navigation";
import { useCart } from "@/hooks/useCart";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { ShoppingCart, Zap, Tag, Check } from "lucide-react";
import { formatINR } from "@/lib/currency";
import type { Book } from "@/types";

interface Props {
  books: Book[];
  seriesName: string;
  bundlePriceRupees?: number | null;
}

export function BuySeriesButton({ books, seriesName, bundlePriceRupees }: Props) {
  const { addItem, items } = useCart();
  const requireAuth = useRequireAuth();
  const router = useRouter();

  if (books.length < 2) return null;

  const sumTotal = books.reduce((sum, b) => sum + b.priceRupees, 0);
  const displayPrice = bundlePriceRupees ?? sumTotal;
  const hasDiscount = bundlePriceRupees != null && bundlePriceRupees < sumTotal;
  const savingsRupees = hasDiscount ? sumTotal - bundlePriceRupees! : 0;
  const savingsPct = hasDiscount ? Math.round((savingsRupees / sumTotal) * 100) : 0;
  const alreadyInCart = books.every((b) => items.some((i) => i.bookId === b.id));

  const addAll = () => {
    if (!requireAuth()) return;
    books.forEach((b) =>
      addItem({
        bookId: b.id,
        title: b.title,
        author: b.author,
        coverImageUrl: b.coverImageUrl,
        priceRupees: hasDiscount ? bundlePriceRupees! / books.length : b.priceRupees,
        slug: b.slug,
      })
    );
  };

  const handleBuyNow = () => { addAll(); router.push("/checkout"); };
  const handleAddAll = () => addAll();

  return (
    <div className="bg-[#0D1F17] border-b border-[#1a3326]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">

          {/* Left: label + pricing */}
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/8 flex items-center justify-center shrink-0">
              <Tag size={15} className="text-[#C6A66B]" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <p className="font-body text-[10px] font-bold uppercase tracking-[0.18em] text-[#C6A66B] mb-0.5">
                Complete Series Bundle — {books.length} Books
              </p>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-heading text-[22px] sm:text-[26px] font-bold text-white leading-none">
                  {formatINR(displayPrice)}
                </span>
                {hasDiscount && (
                  <>
                    <span className="font-body text-[13px] text-white/35 line-through leading-none">
                      {formatINR(sumTotal)}
                    </span>
                    <span className="inline-flex items-center gap-1 bg-emerald-500/20 border border-emerald-500/30
                      text-emerald-400 font-body text-[10px] font-bold uppercase tracking-[0.1em]
                      px-2 py-0.5 rounded-full leading-none">
                      Save {savingsPct}% · {formatINR(savingsRupees)} off
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: action buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            {alreadyInCart ? (
              <div className="inline-flex items-center gap-2 bg-emerald-500/15 border border-emerald-500/25
                text-emerald-400 font-body text-[11px] font-bold uppercase tracking-[0.1em]
                px-4 py-2.5 rounded-xl">
                <Check size={12} strokeWidth={2.5} />
                All in Cart
              </div>
            ) : (
              <button
                onClick={handleAddAll}
                className="inline-flex items-center gap-2 border border-white/15 bg-white/6 text-white/80
                  font-body text-[11px] font-bold uppercase tracking-[0.12em]
                  px-4 py-2.5 rounded-xl hover:bg-white/12 hover:text-white hover:border-white/25
                  active:scale-[0.98] transition-all duration-200"
                title={`Add all ${books.length} books in ${seriesName} to cart`}
              >
                <ShoppingCart size={12} strokeWidth={1.8} />
                Add All to Cart
              </button>
            )}

            <button
              onClick={handleBuyNow}
              className="group relative overflow-hidden inline-flex items-center gap-2
                bg-[#C6A66B] text-[#0D1F17] font-body text-[11px] font-bold uppercase tracking-[0.12em]
                px-5 py-2.5 rounded-xl hover:bg-[#d4b77e] active:scale-[0.98] transition-all duration-200
                shadow-[0_4px_16px_rgba(198,166,107,0.35)]"
            >
              <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full
                bg-gradient-to-r from-transparent via-white/20 to-transparent
                transition-transform duration-700 pointer-events-none" />
              <Zap size={12} strokeWidth={2.5} fill="currentColor" />
              Buy Entire Series
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
