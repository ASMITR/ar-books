"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Copy, Check, Clock } from "lucide-react";
import type { Offer } from "@/types";

// ─── SVG Illustrations ────────────────────────────────────────────────────────

function IllustrationPercent() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <circle cx="60" cy="60" r="50" fill="rgba(255,255,255,0.08)" />
      <circle cx="38" cy="42" r="14" fill="rgba(255,255,255,0.22)" />
      <circle cx="82" cy="78" r="14" fill="rgba(255,255,255,0.22)" />
      <line x1="32" y1="92" x2="88" y2="28" stroke="rgba(255,255,255,0.35)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="38" cy="42" r="8" fill="rgba(255,255,255,0.15)" />
      <circle cx="82" cy="78" r="8" fill="rgba(255,255,255,0.15)" />
    </svg>
  );
}

function IllustrationBooks() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <rect x="18" y="30" width="24" height="68" rx="3" fill="rgba(255,255,255,0.25)" />
      <rect x="46" y="22" width="28" height="76" rx="3" fill="rgba(255,255,255,0.32)" />
      <rect x="78" y="34" width="22" height="64" rx="3" fill="rgba(255,255,255,0.22)" />
      <rect x="14" y="96" width="92" height="5" rx="2.5" fill="rgba(255,255,255,0.18)" />
      <rect x="22" y="42" width="12" height="3" rx="1.5" fill="rgba(255,255,255,0.4)" />
      <rect x="22" y="49" width="8" height="3" rx="1.5" fill="rgba(255,255,255,0.25)" />
      <rect x="50" y="34" width="16" height="3" rx="1.5" fill="rgba(255,255,255,0.4)" />
      <rect x="50" y="41" width="11" height="3" rx="1.5" fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

function IllustrationTicket() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <rect x="10" y="38" width="100" height="44" rx="7" fill="rgba(255,255,255,0.18)" />
      <circle cx="10" cy="60" r="9" fill="rgba(255,255,255,0.28)" />
      <circle cx="110" cy="60" r="9" fill="rgba(255,255,255,0.28)" />
      <line x1="52" y1="42" x2="52" y2="78" stroke="rgba(255,255,255,0.22)" strokeWidth="2" strokeDasharray="4 3" />
      <rect x="18" y="52" width="24" height="4" rx="2" fill="rgba(255,255,255,0.35)" />
      <rect x="18" y="60" width="18" height="4" rx="2" fill="rgba(255,255,255,0.25)" />
      <rect x="18" y="68" width="21" height="4" rx="2" fill="rgba(255,255,255,0.18)" />
      <rect x="62" y="48" width="38" height="24" rx="4" fill="rgba(255,255,255,0.15)" />
      <rect x="68" y="56" width="26" height="8" rx="2" fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

function IllustrationGift() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <rect x="20" y="54" width="80" height="54" rx="5" fill="rgba(255,255,255,0.18)" />
      <rect x="14" y="40" width="92" height="18" rx="4" fill="rgba(255,255,255,0.25)" />
      <rect x="54" y="40" width="12" height="68" fill="rgba(255,255,255,0.2)" />
      <path d="M60 40 C60 40 44 30 44 20 C44 13 51 10 56 15 C58 18 60 28 60 40Z" fill="rgba(255,255,255,0.28)" />
      <path d="M60 40 C60 40 76 30 76 20 C76 13 69 10 64 15 C62 18 60 28 60 40Z" fill="rgba(255,255,255,0.28)" />
    </svg>
  );
}

function IllustrationStar() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <circle cx="60" cy="60" r="48" fill="rgba(255,255,255,0.07)" />
      <circle cx="60" cy="60" r="32" fill="rgba(255,255,255,0.07)" />
      <path d="M60 18 L67 46 L96 46 L73 63 L81 91 L60 74 L39 91 L47 63 L24 46 L53 46 Z"
        fill="rgba(255,255,255,0.28)" />
      <circle cx="92" cy="28" r="7" fill="rgba(255,255,255,0.15)" />
      <circle cx="28" cy="92" r="5" fill="rgba(255,255,255,0.12)" />
    </svg>
  );
}

function IllustrationBag() {
  return (
    <svg viewBox="0 0 120 120" fill="none" className="w-full h-full">
      <rect x="20" y="46" width="80" height="62" rx="9" fill="rgba(255,255,255,0.2)" />
      <path d="M40 46 C40 30 80 30 80 46" stroke="rgba(255,255,255,0.35)" strokeWidth="5" strokeLinecap="round" fill="none" />
      <rect x="44" y="62" width="32" height="5" rx="2.5" fill="rgba(255,255,255,0.3)" />
      <path d="M48 82 L56 90 L72 74" stroke="rgba(255,255,255,0.45)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="92" cy="36" r="12" fill="rgba(255,255,255,0.08)" />
    </svg>
  );
}

// ─── Themes ───────────────────────────────────────────────────────────────────

const THEMES = [
  {
    // Forest deep green
    bg: "linear-gradient(135deg, #203A2B 0%, #2E5240 50%, #1A3024 100%)",
    discountColor: "#C6A66B",
    labelBg: "rgba(198,166,107,0.18)",
    labelColor: "rgba(255,255,255,0.9)",
    descColor: "rgba(255,255,255,0.75)",
    pillBg: "rgba(198,166,107,0.2)",
    pillBorder: "rgba(198,166,107,0.45)",
    pillColor: "#C6A66B",
    ctaBg: "#C6A66B",
    ctaColor: "#203A2B",
    timeColor: "rgba(198,166,107,0.8)",
    Illustration: IllustrationPercent,
  },
  {
    // Teal
    bg: "linear-gradient(135deg, #315B55 0%, #3E7269 50%, #284D48 100%)",
    discountColor: "#FFFCF7",
    labelBg: "rgba(255,255,255,0.12)",
    labelColor: "rgba(255,255,255,0.9)",
    descColor: "rgba(255,255,255,0.75)",
    pillBg: "rgba(255,255,255,0.12)",
    pillBorder: "rgba(255,255,255,0.3)",
    pillColor: "#fff",
    ctaBg: "#FFFCF7",
    ctaColor: "#315B55",
    timeColor: "rgba(255,255,255,0.6)",
    Illustration: IllustrationBooks,
  },
  {
    // Gold / warm cream
    bg: "linear-gradient(135deg, #8B6914 0%, #C6A66B 50%, #A07C30 100%)",
    discountColor: "#FFFCF7",
    labelBg: "rgba(0,0,0,0.18)",
    labelColor: "rgba(255,255,255,0.9)",
    descColor: "rgba(255,255,255,0.85)",
    pillBg: "rgba(255,255,255,0.2)",
    pillBorder: "rgba(255,255,255,0.4)",
    pillColor: "#fff",
    ctaBg: "#203A2B",
    ctaColor: "#C6A66B",
    timeColor: "rgba(255,255,255,0.7)",
    Illustration: IllustrationTicket,
  },
  {
    // Charcoal ink
    bg: "linear-gradient(135deg, #242824 0%, #363C36 50%, #1C201C 100%)",
    discountColor: "#C6A66B",
    labelBg: "rgba(198,166,107,0.15)",
    labelColor: "rgba(255,255,255,0.9)",
    descColor: "rgba(255,255,255,0.7)",
    pillBg: "rgba(198,166,107,0.15)",
    pillBorder: "rgba(198,166,107,0.4)",
    pillColor: "#C6A66B",
    ctaBg: "#C6A66B",
    ctaColor: "#242824",
    timeColor: "rgba(198,166,107,0.7)",
    Illustration: IllustrationGift,
  },
  {
    // Coral / warm accent
    bg: "linear-gradient(135deg, #C4421A 0%, #FF663F 50%, #D94E25 100%)",
    discountColor: "#FFFCF7",
    labelBg: "rgba(0,0,0,0.18)",
    labelColor: "rgba(255,255,255,0.9)",
    descColor: "rgba(255,255,255,0.85)",
    pillBg: "rgba(255,255,255,0.2)",
    pillBorder: "rgba(255,255,255,0.4)",
    pillColor: "#fff",
    ctaBg: "#fff",
    ctaColor: "#C4421A",
    timeColor: "rgba(255,255,255,0.7)",
    Illustration: IllustrationStar,
  },
  {
    // Mustard / golden yellow
    bg: "linear-gradient(135deg, #A07800 0%, #FFC928 50%, #C49400 100%)",
    discountColor: "#203A2B",
    labelBg: "rgba(0,0,0,0.12)",
    labelColor: "rgba(32,58,43,0.9)",
    descColor: "rgba(32,58,43,0.8)",
    pillBg: "rgba(32,58,43,0.12)",
    pillBorder: "rgba(32,58,43,0.3)",
    pillColor: "#203A2B",
    ctaBg: "#203A2B",
    ctaColor: "#FFC928",
    timeColor: "rgba(32,58,43,0.7)",
    Illustration: IllustrationBag,
  },
];

// ─── Copy pill ────────────────────────────────────────────────────────────────

function CopyPill({ code, bg, border, color }: { code: string; bg: string; border: string; color: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(code); } catch {
      const el = document.createElement("textarea");
      el.value = code; document.body.appendChild(el); el.select();
      document.execCommand("copy"); document.body.removeChild(el);
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={handleCopy}
      aria-label={`Copy coupon ${code}`}
      style={{ background: bg, borderColor: border, color }}
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px]
        font-bold tracking-widest uppercase transition-all duration-200 active:scale-95 cursor-pointer"
    >
      <span className="font-mono">{code}</span>
      {copied ? <Check size={10} strokeWidth={2.5} /> : <Copy size={10} strokeWidth={2} />}
    </button>
  );
}

// ─── Offer card ───────────────────────────────────────────────────────────────

function OfferCard({ offer, index }: { offer: Offer; index: number }) {
  const t = THEMES[index % THEMES.length];
  const { Illustration } = t;

  const badgeLabel = offer.badgeLabel ?? ({
    first_order: "First Purchase", bundle: "Bundle Offer",
    buy_x_get_y: "Buy More Save More", category: "Category Deal",
    product_specific: "Limited Offer", percent: "Limited-Time",
    flat: "Extra Savings", combo: "Combo Deal",
  } as Record<string, string>)[offer.offerType] ?? "Special Offer";

  const countdown = (() => {
    if (!offer.endAt) return null;
    const diff = new Date(offer.endAt).getTime() - Date.now();
    if (diff <= 0) return null;
    const days = Math.floor(diff / 86400000);
    const hrs  = Math.floor((diff % 86400000) / 3600000);
    return days > 0 ? `${days}d ${hrs}h left` : `${hrs}h left`;
  })();

  return (
    <article
      className="group relative flex items-stretch rounded-2xl overflow-hidden
        shadow-[0_2px_16px_rgba(0,0,0,0.15)] hover:shadow-[0_6px_32px_rgba(0,0,0,0.25)]
        transition-all duration-300 hover:-translate-y-0.5"
      style={{ background: t.bg, minHeight: 120 }}
    >
      {/* Decorative circles */}
      <div className="absolute -top-8 -right-8 w-40 h-40 rounded-full pointer-events-none"
        style={{ background: "rgba(255,255,255,0.06)" }} />
      <div className="absolute -bottom-6 -left-6 w-28 h-28 rounded-full pointer-events-none"
        style={{ background: "rgba(255,255,255,0.04)" }} />

      {/* LEFT — content */}
      <div className="relative flex-1 flex flex-col justify-center gap-2 px-5 py-5 z-10">

        {/* Badge */}
        <span
          className="self-start text-[9px] font-bold uppercase tracking-[0.18em] px-2.5 py-0.5 rounded-full"
          style={{ background: t.labelBg, color: t.labelColor }}
        >
          {badgeLabel}
        </span>

        {/* Discount */}
        <div className="flex items-end leading-none gap-0.5" style={{ color: t.discountColor }}>
          {offer.discountType === "flat" ? (
            <>
              <span className="text-lg font-bold mb-0.5">₹</span>
              <span className="text-4xl font-black tracking-tight">{offer.discountValue.toLocaleString("en-IN")}</span>
              <span className="text-sm font-bold mb-1 ml-1">OFF</span>
            </>
          ) : (
            <>
              <span className="text-4xl font-black tracking-tight">{offer.discountValue}</span>
              <span className="text-lg font-black mb-1">%</span>
              <span className="text-xs font-bold mb-1 ml-0.5 uppercase tracking-widest">off</span>
            </>
          )}
        </div>

        {/* Title */}
        <p className="text-[13px] font-semibold leading-snug line-clamp-1"
          style={{ color: "rgba(255,255,255,0.95)" }}>
          {offer.title}
        </p>

        {/* Description */}
        {offer.description && (
          <p className="text-[11px] leading-relaxed line-clamp-2"
            style={{ color: t.descColor }}>
            {offer.description}
          </p>
        )}

        {/* Coupon + CTA + countdown */}
        <div className="flex items-center gap-2 flex-wrap mt-0.5">
          {offer.couponCode && offer.displayCouponPublicly && (
            <CopyPill code={offer.couponCode} bg={t.pillBg} border={t.pillBorder} color={t.pillColor} />
          )}
          <Link
            href="/books"
            aria-label={`${offer.ctaText ?? "Shop Now"} — ${offer.title}`}
            className="inline-flex items-center px-4 py-1.5 rounded-full text-[11px] font-bold
              uppercase tracking-widest transition-all duration-200 active:scale-95 hover:opacity-90"
            style={{ background: t.ctaBg, color: t.ctaColor }}
          >
            {offer.ctaText ?? "Shop Now"}
          </Link>
          {countdown && (
            <span className="flex items-center gap-1 text-[10px] font-medium"
              style={{ color: t.timeColor }}>
              <Clock size={9} strokeWidth={2} />
              {countdown}
            </span>
          )}
        </div>
      </div>

      {/* RIGHT — illustration */}
      <div className="relative shrink-0 w-[90px] sm:w-[110px] flex items-center justify-center
        overflow-hidden pointer-events-none select-none">
        <div className="w-[72px] sm:w-[90px] h-[72px] sm:h-[90px]
          group-hover:scale-110 transition-transform duration-500 ease-out">
          <Illustration />
        </div>
      </div>
    </article>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader() {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        <div className="flex items-center gap-2.5 mb-1.5">
          <span className="w-5 h-px bg-[#C6A66B]" />
          <p className="text-[10px] font-body font-bold uppercase tracking-[0.3em] text-[#C6A66B]">
            Exclusive Deals
          </p>
        </div>
        <h2 className="font-heading text-[28px] sm:text-[34px] font-bold text-[#242824] leading-tight">
          Reader Offers
        </h2>
        <p className="font-body text-[12px] text-[#777970] mt-1 leading-relaxed">
          Curated discounts — for every kind of reader.
        </p>
      </div>
      <Link
        href="/books"
        className="inline-flex items-center gap-2 font-body text-[10px] font-bold uppercase
          tracking-[0.16em] text-[#FFFCF7] bg-[#203A2B] px-5 py-2.5
          hover:bg-[#315B55] transition-colors shrink-0 self-start sm:self-auto rounded-sm"
      >
        Browse All Books
      </Link>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function OffersSection({ offers }: { offers: Offer[] }) {
  if (offers.length === 0) return null;

  const sorted = [...offers]
    .sort((a, b) => b.priority - a.priority || b.startAt.localeCompare(a.startAt))
    .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i);

  return (
    <section id="offers" className="bg-[#F5EFE6] py-8 lg:py-12" aria-label="Exclusive reader deals">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-4">
          {sorted.map((offer, i) => (
            <OfferCard key={offer.id} offer={offer} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
