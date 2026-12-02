"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { BookCover } from "@/components/book/BookCover";
import { ArrowRight, BookOpen, Download, ShieldCheck, Star, Sparkles } from "lucide-react";
import type { Book } from "@/types";

interface HeroSectionProps {
  books:       Book[];
  latestBook?: Book | null;
  headline?:   string;
  subtext?:    string;
}

// ─── Rotating words ───────────────────────────────────────────────────────────
const WORDS = ["Bold Thinkers", "Curious Souls", "Every Mind", "Your Growth", "New Ideas"];

function RotatingWord() {
  const [idx,     setIdx]     = useState(0);
  const [show,    setShow]    = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted) return;
    const id = setInterval(() => {
      setShow(false);
      setTimeout(() => { setIdx((i) => (i + 1) % WORDS.length); setShow(true); }, 320);
    }, 3000);
    return () => clearInterval(id);
  }, [mounted]);

  if (!mounted) return <span className="italic" style={{ color: "#8B5E3C" }}>{WORDS[0]}</span>;
  return <span className={`italic rotating-word${!show ? " rotating-word--hidden" : ""}`}>{WORDS[idx]}</span>;
}

// ─── Book stack ───────────────────────────────────────────────────────────────
function BookStack({ books, small = false }: { books: Book[]; small?: boolean }) {
  const visible  = books.slice(0, 3);
  const h        = small ? 220 : 320;
  const w        = small ? 190 : 280;
  const mainSize = small ? "lg" : "xl";
  const sideSize = small ? "md" : "lg";

  return (
    <div className="relative flex items-end justify-center" style={{ height: h, width: w }}>
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none"
        style={{ width: w * 0.85, height: 40, background: "radial-gradient(ellipse at center, rgba(0,0,0,0.18) 0%, transparent 70%)", filter: "blur(6px)" }}
      />
      {visible[2] && (
        <div className="absolute bottom-3" style={{ left: "0%", opacity: 0.6, transform: "rotate(-9deg) translateY(12px) scale(0.78)", zIndex: 1, filter: "drop-shadow(0 10px 24px rgba(0,0,0,0.28))" }}>
          <BookCover src={visible[2].coverImageUrl} title={visible[2].title} size={sideSize} />
        </div>
      )}
      {visible[1] && (
        <div className="absolute bottom-3" style={{ right: "0%", opacity: 0.72, transform: "rotate(8deg) translateY(8px) scale(0.82)", zIndex: 2, filter: "drop-shadow(0 12px 26px rgba(0,0,0,0.28))" }}>
          <BookCover src={visible[1].coverImageUrl} title={visible[1].title} size={sideSize} />
        </div>
      )}
      {visible[0] && (
        <div className="relative" style={{ zIndex: 3, filter: "drop-shadow(0 20px 44px rgba(0,0,0,0.36)) drop-shadow(0 4px 10px rgba(0,0,0,0.20))" }}>
          <BookCover src={visible[0].coverImageUrl} title={visible[0].title} size={mainSize} perspective priority />
        </div>
      )}
      {visible.length === 0 && (
        <div className="border border-[#203A2B]/20 bg-white/60 flex items-center justify-center" style={{ width: 120, height: 168, zIndex: 3 }}>
          <p className="font-body text-[10px] text-[#203A2B]/50 text-center px-3 leading-relaxed">Add books<br />in admin</p>
        </div>
      )}
    </div>
  );
}

function TrustBadge({ Icon, text }: { Icon: React.ElementType; text: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon size={12} className="text-[#203A2B] shrink-0" strokeWidth={1.8} />
      <span className="font-body text-[11px] text-[#4a5568] font-medium">{text}</span>
    </div>
  );
}

const STATS: [string, string][] = [["10+", "eBooks"], ["₹0", "Shipping"], ["100%", "Digital"]];

function StatsRow({ small = false }: { small?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-${small ? "5" : "8"} pt-${small ? "4" : "6"} border-t border-[#203A2B]/10`}>
      {STATS.map(([v, l], i) => (
        <div key={l} className="flex items-center gap-5">
          <div className="flex flex-col items-center gap-0.5">
            <span className={`font-heading font-bold text-[#203A2B] leading-none ${small ? "text-[22px]" : "text-[26px] sm:text-[30px]"}`}>{v}</span>
            <span className="font-body text-[9px] uppercase tracking-[0.18em] text-[#777970]">{l}</span>
          </div>
          {i < STATS.length - 1 && <span className="h-6 w-px bg-[#C6A66B]/30" />}
        </div>
      ))}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export function HeroSection({ books, latestBook, headline, subtext }: HeroSectionProps) {
  return (
    <section className="relative w-full overflow-hidden" aria-label="Hero">

      {/* Background */}
      <Image src="/hero-bg.jpg" alt="" fill priority quality={80} sizes="100vw" className="object-cover object-center" aria-hidden />

      {/* Overlays */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(105deg, rgba(250,249,246,0.97) 0%, rgba(250,249,246,0.93) 38%, rgba(250,249,246,0.70) 58%, rgba(250,249,246,0.15) 100%)" }} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(to bottom, rgba(250,249,246,0.55) 0%, transparent 25%, transparent 75%, rgba(250,249,246,0.55) 100%)" }} />
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-transparent via-[#C6A66B]/70 to-transparent z-10" />

      {/* ── MOBILE (< md) ────────────────────────────────────────────── */}
      <div className="relative z-10 md:hidden flex flex-col items-center px-5 pt-10 pb-14 gap-7">

        {/* Eyebrow */}
        <div className="flex items-center gap-2">
          <span className="h-px w-5 bg-[#C6A66B]" />
          <span className="font-body text-[9px] font-bold uppercase tracking-[0.28em] text-[#8B5E3C]">AR Books · Official eBook Store</span>
          <span className="h-px w-5 bg-[#C6A66B]" />
        </div>

        {/* New release pill */}
        {latestBook && (
          <Link href={`/books/${latestBook.slug}`} className="inline-flex items-center gap-2 bg-[#203A2B]/8 border border-[#203A2B]/20 rounded-full px-3 py-1.5 hover:bg-[#203A2B]/14 transition-colors">
            <span className="flex items-center gap-1 bg-[#C6A66B] text-white font-body text-[8px] font-bold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-full"><Sparkles size={7} /> New</span>
            <span className="font-body text-[11px] font-semibold text-[#203A2B] truncate max-w-[190px]">{latestBook.title}</span>
            <ArrowRight size={10} className="text-[#203A2B] shrink-0" />
          </Link>
        )}

        {/* Headline */}
        <h1 className="font-heading font-bold text-[#1a2419] tracking-tight leading-[1.08] text-[34px] text-center">
          {headline ?? (<>Books Written<br />for <RotatingWord /></>)}
        </h1>

        {/* Glass card with books */}
        <div
          className="w-full max-w-[340px] rounded-2xl p-5 flex flex-col items-center gap-5"
          style={{ background: "rgba(255,255,255,0.60)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.72)", boxShadow: "0 6px 32px rgba(0,0,0,0.07)" }}
        >
          <BookStack books={books} small />
          <StatsRow small />
          <div className="flex items-center gap-1.5">
            <div className="flex gap-0.5">{[...Array(5)].map((_, i) => <Star key={i} size={10} className="fill-[#C6A66B] text-[#C6A66B]" />)}</div>
            <span className="font-body text-[10px] text-[#777970]">Loved by readers</span>
          </div>
        </div>

        {/* Subtext */}
        <p className="font-body text-[#555f52] text-[13px] leading-[1.8] text-center max-w-[320px]">
          {subtext ?? "Handpicked titles across business, fiction, finance, and personal growth — written to inspire and inform."}
        </p>

        {/* CTAs */}
        <div className="flex flex-col gap-3 w-full max-w-[320px]">
          <Link href="/books" className="flex items-center justify-center gap-2 font-body text-[11px] font-bold uppercase tracking-[0.14em] text-[#FAF9F6] bg-[#203A2B] px-6 py-3.5 hover:bg-[#2a4d36] transition-colors shadow-md shadow-[#203A2B]/20">
            Browse Collection <ArrowRight size={11} />
          </Link>
          <Link href="/about" className="flex items-center justify-center gap-2 font-body text-[11px] font-semibold text-[#203A2B] border border-[#203A2B]/35 px-6 py-3.5 hover:bg-[#203A2B] hover:text-[#FAF9F6] transition-colors">
            About the Author <ArrowRight size={11} />
          </Link>
        </div>

        {/* Trust badges */}
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-4 border-t border-[#203A2B]/10 w-full max-w-[320px]">
          <TrustBadge Icon={BookOpen}    text="Handpicked titles" />
          <TrustBadge Icon={Download}    text="Instant download"  />
          <TrustBadge Icon={ShieldCheck} text="Secure checkout"   />
        </div>
      </div>

      {/* ── TABLET + DESKTOP (md+) ────────────────────────────────────── */}
      <div
        className="relative z-10 hidden md:flex max-w-[1320px] mx-auto px-6 lg:px-12 xl:px-16 flex-row items-center gap-8 lg:gap-0"
        style={{ minHeight: "100svh", paddingTop: "clamp(56px, 8vh, 96px)", paddingBottom: "clamp(56px, 8vh, 96px)" }}
      >

        {/* ── Left: copy ── */}
        <div className="flex-1 flex flex-col justify-center md:pr-8 lg:pr-12 xl:pr-20">

          <div className="flex items-center gap-3 mb-5 hero-fade-up" style={{ animationDelay: "0s" }}>
            <span className="h-px w-7 bg-[#C6A66B]" />
            <span className="font-body text-[10px] font-bold uppercase tracking-[0.32em] text-[#8B5E3C]">AR Books · Official eBook Store</span>
            <span className="h-px w-7 bg-[#C6A66B]" />
          </div>

          {latestBook && (
            <Link href={`/books/${latestBook.slug}`} className="inline-flex items-center gap-2.5 self-start bg-[#203A2B]/8 border border-[#203A2B]/20 rounded-full px-4 py-2 mb-5 hover:bg-[#203A2B]/14 transition-colors hero-fade-up" style={{ animationDelay: "0.04s" }}>
              <span className="flex items-center gap-1 bg-[#C6A66B] text-white font-body text-[9px] font-bold uppercase tracking-[0.15em] px-2 py-0.5 rounded-full"><Sparkles size={8} /> New</span>
              <span className="font-body text-[11.5px] font-semibold text-[#203A2B] truncate max-w-[220px]">{latestBook.title}</span>
              <ArrowRight size={11} className="text-[#203A2B] shrink-0" />
            </Link>
          )}

          <h1
            className="font-heading font-bold text-[#1a2419] tracking-tight leading-[1.06] mb-5 hero-fade-up text-[38px] lg:text-[52px] xl:text-[64px]"
            style={{ animationDelay: "0.08s" }}
          >
            {headline ?? (<>Books Written<br />for <RotatingWord /></>)}
          </h1>

          <div className="flex items-center gap-3 mb-5 hero-fade-up" style={{ animationDelay: "0.14s" }}>
            <span className="h-px w-14 bg-[#C6A66B]/40" />
            <Sparkles size={11} className="text-[#C6A66B]" />
            <span className="h-px w-14 bg-[#C6A66B]/40" />
          </div>

          <p className="font-body text-[#555f52] text-[14px] lg:text-[15px] leading-[1.85] mb-8 max-w-[460px] hero-fade-up" style={{ animationDelay: "0.19s" }}>
            {subtext ?? "Handpicked titles across business, fiction, finance, and personal growth — written to inspire, inform, and stay with you long after the last page."}
          </p>

          <div className="flex flex-wrap items-center gap-4 mb-9 hero-fade-up" style={{ animationDelay: "0.26s" }}>
            <Link href="/books" className="group relative inline-flex items-center gap-2.5 overflow-hidden font-body text-[11px] font-bold uppercase tracking-[0.16em] text-[#FAF9F6] bg-[#203A2B] px-7 py-[14px] hover:bg-[#2a4d36] active:scale-[0.98] transition-all duration-200 shadow-md shadow-[#203A2B]/20">
              <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-500 pointer-events-none" />
              Browse the Collection <ArrowRight size={12} className="transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link href="/about" className="inline-flex items-center gap-2 font-body text-[11px] font-semibold text-[#203A2B] border border-[#203A2B]/35 px-6 py-[13px] hover:bg-[#203A2B] hover:text-[#FAF9F6] hover:border-[#203A2B] transition-all duration-200">
              About the Author <ArrowRight size={12} />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-5 border-t border-[#203A2B]/10 hero-fade-up" style={{ animationDelay: "0.32s" }}>
            <TrustBadge Icon={BookOpen}    text="Handpicked titles" />
            <TrustBadge Icon={Download}    text="Instant download"  />
            <TrustBadge Icon={ShieldCheck} text="Secure checkout"   />
          </div>
        </div>

        {/* ── Right: books + stats ── */}
        <div className="relative flex flex-col items-center justify-center md:w-[40%] lg:w-[46%] xl:w-[44%] shrink-0 hero-fade-up" style={{ animationDelay: "0.06s" }}>

          <div className="hidden lg:block absolute left-0 top-1/2 -translate-y-1/2 h-[52%] w-px" style={{ background: "linear-gradient(to bottom, transparent, rgba(198,166,107,0.35), transparent)" }} />

          <div
            className="relative md:ml-6 lg:ml-14 xl:ml-20 rounded-2xl p-6 md:p-7 lg:p-9"
            style={{ background: "rgba(255,255,255,0.55)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.70)", boxShadow: "0 8px 40px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.05)" }}
          >
            {/* Tablet uses small stack, desktop uses full */}
            <div className="hidden lg:block"><BookStack books={books} /></div>
            <div className="lg:hidden"><BookStack books={books} small /></div>

            <div className="mt-6 hero-fade-up" style={{ animationDelay: "0.38s" }}>
              <StatsRow />
            </div>

            <div className="flex items-center justify-center gap-2 mt-4 hero-fade-up" style={{ animationDelay: "0.44s" }}>
              <div className="flex gap-0.5">{[...Array(5)].map((_, i) => <Star key={i} size={11} className="fill-[#C6A66B] text-[#C6A66B]" />)}</div>
              <span className="font-body text-[11px] text-[#777970]">Loved by readers</span>
            </div>
          </div>
        </div>

      </div>

      {/* Bottom fade */}
      <div className="absolute bottom-0 left-0 right-0 h-16 pointer-events-none z-10" style={{ background: "linear-gradient(to bottom, transparent, #FAF9F6)" }} />
    </section>
  );
}
