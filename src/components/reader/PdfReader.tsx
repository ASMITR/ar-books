"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import {
  ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Loader2, Moon, Sun, BookMarked, X,
  ChevronsLeft, ChevronsRight, BookOpen, AlignJustify, FileText,
} from "lucide-react";

pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

interface Props {
  bookId: string;
  bookTitle: string;
  bookAuthor?: string;
  watermarkName: string;
  watermarkEmail: string;
  initialPage?: number;
  /** Override the PDF stream URL. Defaults to /api/reader/stream?bookId=… */
  streamUrl?: string;
  /** If true, progress is not saved */
  readOnly?: boolean;
}

type Theme    = "dark" | "sepia" | "light";
type ViewMode = "single" | "double" | "scroll";

const SAVE_MS   = 1500;
const MIN_SCALE = 0.5;
const MAX_SCALE = 4.0;
const STEP      = 0.25;

const BG:  Record<Theme, string> = { dark: "#1c1c1e",  sepia: "#f4efe6", light: "#f0f0f0" };
const TB:  Record<Theme, string> = { dark: "#111111",  sepia: "#e8e0d0", light: "#ffffff" };
const TXT: Record<Theme, string> = { dark: "#a0a0a0",  sepia: "#5c4a2a", light: "#555555" };
const BDR: Record<Theme, string> = { dark: "rgba(255,255,255,0.08)", sepia: "rgba(0,0,0,0.12)", light: "rgba(0,0,0,0.12)" };

// ── helpers ──────────────────────────────────────────────────────────────────
async function renderToCanvas(
  canvas: HTMLCanvasElement,
  pdfPage: Awaited<ReturnType<PDFDocumentProxy["getPage"]>>,
  sc: number,
  watermarkName: string,
  watermarkEmail: string,
): Promise<RenderTask> {
  const dpr = window.devicePixelRatio || 1;
  const viewport = pdfPage.getViewport({ scale: sc * dpr });
  canvas.width  = viewport.width;
  canvas.height = viewport.height;
  canvas.style.width  = `${viewport.width / dpr}px`;
  canvas.style.height = `${viewport.height / dpr}px`;
  const ctx = canvas.getContext("2d")!;
  const task = pdfPage.render({ canvasContext: ctx, viewport });
  await task.promise;
  // watermark
  const dprW = window.devicePixelRatio || 1;
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.font = `bold ${Math.max(14, (viewport.width / dprW) / 30)}px sans-serif`;
  ctx.fillStyle = "#888";
  ctx.translate(viewport.width / 2, viewport.height / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.textAlign = "center";
  ctx.fillText(watermarkName, 0, -20);
  ctx.fillText(watermarkEmail, 0, 20);
  ctx.restore();
  return task;
}

// ── main component ────────────────────────────────────────────────────────────
export default function PdfReader({ bookId, bookTitle, watermarkName, watermarkEmail, initialPage = 1, streamUrl, readOnly }: Props) {
  const [pdf, setPdf]             = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages]   = useState(0);
  const [page, setPage]           = useState(initialPage);
  const [scale, setScale]         = useState(1.2);
  const [fitScale, setFitScale]   = useState(1.2);
  const [theme, setTheme]         = useState<Theme>("dark");
  const [viewMode, setViewMode]   = useState<ViewMode>("single");
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [showBookmarks, setShowBookmarks] = useState(false);

  // single / double view
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const canvas2Ref     = useRef<HTMLCanvasElement>(null);
  const canvasAreaRef  = useRef<HTMLDivElement>(null);
  const renderTaskRef  = useRef<RenderTask | null>(null);
  const renderTask2Ref = useRef<RenderTask | null>(null);
  const renderingRef   = useRef(false);
  const pendingRender  = useRef<{ page: number; scale: number; mode: ViewMode } | null>(null);

  // scroll view
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollCanvasRefs   = useRef<(HTMLCanvasElement | null)[]>([]);
  const scrollObserver     = useRef<IntersectionObserver | null>(null);
  const scrollRenderQueue  = useRef<Set<number>>(new Set());

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // swipe
  const swipeRef   = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // ── Compute fit-to-width scale from first page ──────────────────────────────
  const computeFitScale = useCallback(async (doc: PDFDocumentProxy) => {
    if (!canvasAreaRef.current) return;
    const containerW = canvasAreaRef.current.clientWidth - 32; // 32 = p-4 * 2
    if (containerW <= 0) return;
    const firstPage = await doc.getPage(1);
    const viewport  = firstPage.getViewport({ scale: 1 });
    const fit       = Math.max(0.5, Math.min(containerW / viewport.width, MAX_SCALE));
    setFitScale(fit);
    setScale(fit);
  }, []);

  // ── Load PDF ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    pdfjsLib.getDocument({
      url: streamUrl ?? `/api/reader/stream?bookId=${bookId}`,
      withCredentials: !streamUrl,
    }).promise.then((doc) => {
      if (cancelled) return;
      setPdf(doc);
      setNumPages(doc.numPages);
      setLoading(false);
      computeFitScale(doc);
    }).catch((err) => {
      if (cancelled) return;
      console.error("[PdfReader] load error", err);
      setError("Failed to load book. Please try again.");
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [bookId, computeFitScale]);

  // ── Recompute fit scale on container resize ──────────────────────────────────
  useEffect(() => {
    if (!pdf || !canvasAreaRef.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => computeFitScale(pdf), 150);
    });
    ro.observe(canvasAreaRef.current);
    return () => { ro.disconnect(); clearTimeout(timer); };
  }, [pdf, computeFitScale]);

  // ── Single / Double page render ─────────────────────────────────────────────
  const renderSingleDouble = useCallback(async (
    doc: PDFDocumentProxy, pageNum: number, sc: number, mode: ViewMode,
  ) => {
    if (mode === "scroll") return;
    if (!canvasRef.current) return;

    // If already rendering, queue this request and bail — the finally block will pick it up
    if (renderingRef.current) {
      pendingRender.current = { page: pageNum, scale: sc, mode };
      return;
    }

    // Cancel any in-flight tasks
    for (const ref of [renderTaskRef, renderTask2Ref]) {
      if (ref.current) { try { ref.current.cancel(); } catch {} ref.current = null; }
    }

    renderingRef.current = true;
    setRendering(true);
    try {
      const p1 = await doc.getPage(pageNum);
      if (!canvasRef.current) return;
      renderTaskRef.current = await renderToCanvas(canvasRef.current, p1, sc, watermarkName, watermarkEmail);
      renderTaskRef.current = null;

      if (mode === "double" && canvas2Ref.current) {
        const p2Num = pageNum + 1;
        if (p2Num <= doc.numPages) {
          const p2 = await doc.getPage(p2Num);
          if (!canvas2Ref.current) return;
          renderTask2Ref.current = await renderToCanvas(canvas2Ref.current, p2, sc, watermarkName, watermarkEmail);
          renderTask2Ref.current = null;
        } else {
          const c2 = canvas2Ref.current;
          const vp = p1.getViewport({ scale: sc });
          c2.width = vp.width; c2.height = vp.height;
          c2.getContext("2d")!.clearRect(0, 0, c2.width, c2.height);
        }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "RenderingCancelledException") return;
      console.error("[PdfReader] render error", err);
    } finally {
      renderingRef.current = false;
      setRendering(false);
      // Flush any render that was queued while we were busy
      if (pendingRender.current) {
        const next = pendingRender.current;
        pendingRender.current = null;
        renderSingleDouble(doc, next.page, next.scale, next.mode);
      }
    }
  }, [watermarkName, watermarkEmail]);

  useEffect(() => {
    if (pdf && viewMode !== "scroll") renderSingleDouble(pdf, page, scale, viewMode);
  }, [pdf, page, scale, viewMode, renderSingleDouble]);

  // ── Scroll view: render visible pages via IntersectionObserver ──────────────
  const renderScrollPage = useCallback(async (doc: PDFDocumentProxy, pageNum: number, sc: number) => {
    const canvas = scrollCanvasRefs.current[pageNum - 1];
    if (!canvas || canvas.dataset.rendered === `${sc}`) return;
    try {
      const pdfPage = await doc.getPage(pageNum);
      await renderToCanvas(canvas, pdfPage, sc, watermarkName, watermarkEmail);
      canvas.dataset.rendered = String(sc);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "RenderingCancelledException") return;
    }
  }, [watermarkName, watermarkEmail]);

  // Set up scroll observer when entering scroll mode
  useEffect(() => {
    if (!pdf || viewMode !== "scroll") {
      scrollObserver.current?.disconnect();
      return;
    }

    // Reset rendered flags when scale changes
    scrollCanvasRefs.current.forEach((c) => { if (c) delete c.dataset.rendered; });

    scrollObserver.current?.disconnect();
    scrollObserver.current = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const idx = Number((entry.target as HTMLElement).dataset.pageIndex);
        if (!scrollRenderQueue.current.has(idx)) {
          scrollRenderQueue.current.add(idx);
          renderScrollPage(pdf, idx, scale).finally(() => scrollRenderQueue.current.delete(idx));
        }
      });
    }, { threshold: 0.05 });

    // Observe all page wrappers
    const container = scrollContainerRef.current;
    if (container) {
      container.querySelectorAll("[data-page-index]").forEach((el) => {
        scrollObserver.current!.observe(el);
      });
    }

    return () => scrollObserver.current?.disconnect();
  }, [pdf, viewMode, scale, renderScrollPage]);

  // ── Scroll: track current page via IntersectionObserver ────────────────────
  useEffect(() => {
    if (viewMode !== "scroll" || !scrollContainerRef.current) return;
    const obs = new IntersectionObserver((entries) => {
      const best: { ratio: number; page: number } = { ratio: 0, page: 0 };
      entries.forEach((e) => {
        const p = Number((e.target as HTMLElement).dataset.pageIndex);
        if (e.intersectionRatio > best.ratio) { best.ratio = e.intersectionRatio; best.page = p; }
      });
      if (best.ratio > 0.3 && best.page > 0) setPage(best.page);
    }, { threshold: [0.3, 0.6] });

    scrollContainerRef.current.querySelectorAll("[data-page-index]").forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [viewMode, numPages]);

  // ── Scroll to page when goTo is called in scroll mode ──────────────────────
  const scrollToPage = useCallback((n: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const el = container.querySelector(`[data-page-index="${n}"]`) as HTMLElement | null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // ── Sync page input ─────────────────────────────────────────────────────────
  useEffect(() => { setPageInput(String(page)); }, [page]);

  // ── Save progress ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!pdf || readOnly) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      fetch("/api/reader/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, page }),
      }).catch(() => {});
    }, SAVE_MS);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [bookId, page, pdf, readOnly]);

  // ── Keyboard navigation ─────────────────────────────────────────────────────
  useEffect(() => {
    const step = viewMode === "double" ? 2 : 1;
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        goTo(page + step);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        goTo(page - step);
      } else if (e.key === "+" || e.key === "=") {
        setScale((s) => Math.min(+(s + STEP).toFixed(2), MAX_SCALE));
      } else if (e.key === "-") {
        setScale((s) => Math.max(+(s - STEP).toFixed(2), MIN_SCALE));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numPages, page, viewMode]);

  // ── Swipe gestures (single & double mode only) ───────────────────────────
  useEffect(() => {
    const el = swipeRef.current;
    if (!el || viewMode === "scroll") return;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      touchStart.current = { x: t.clientX, y: t.clientY };
    };

    const onEnd = (e: TouchEvent) => {
      if (!touchStart.current) return;
      const t  = e.changedTouches[0];
      const dx = t.clientX - touchStart.current.x;
      const dy = t.clientY - touchStart.current.y;
      touchStart.current = null;
      if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) < 50) return; // vertical or too short
      const s = viewMode === "double" ? 2 : 1;
      setPage((p) => dx < 0
        ? Math.min(p + s, numPages)   // swipe left  → next
        : Math.max(p - s, 1),         // swipe right → prev
      );
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend",   onEnd,   { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend",   onEnd);
    };
  }, [viewMode, numPages]);

  const goTo = (n: number) => {
    const clamped = Math.max(1, Math.min(n, numPages));
    setPage(clamped);
    if (viewMode === "scroll") scrollToPage(clamped);
  };

  const zoomIn  = () => setScale((s) => Math.min(+(s + STEP).toFixed(2), MAX_SCALE));
  const zoomOut = () => setScale((s) => Math.max(+(s - STEP).toFixed(2), MIN_SCALE));

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseInt(pageInput, 10);
    if (!isNaN(n)) goTo(n);
  };

  const nextTheme: Theme = theme === "dark" ? "light" : theme === "light" ? "sepia" : "dark";

  // ── Loading / error states ──────────────────────────────────────────────────
  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full gap-6" style={{ background: BG.dark }}>
      {/* Animated progress bar */}
      <div className="w-64 flex flex-col items-center gap-4">
        <div className="flex items-center gap-2.5">
          <BookOpen size={18} className="text-[#FFC928]" strokeWidth={1.8} />
          <span className="text-[13px] font-semibold text-white/60">Loading book…</span>
        </div>
        <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}>
          <div
            className="h-full rounded-full bg-[#FFC928] animate-[progress_1.6s_ease-in-out_infinite]"
            style={{ width: "40%" }}
          />
        </div>
      </div>
      <style>{`
        @keyframes progress {
          0%   { transform: translateX(-100%) scaleX(0.4); }
          50%  { transform: translateX(100%) scaleX(1.2); }
          100% { transform: translateX(300%) scaleX(0.4); }
        }
      `}</style>
    </div>
  );

  if (error) return (
    <div className="flex flex-col items-center justify-center h-full gap-3" style={{ background: BG.dark }}>
      <p className="text-red-400 text-sm">{error}</p>
      <button onClick={() => window.location.reload()} className="text-[#FFC928] text-sm underline">Retry</button>
    </div>
  );

  // ── Render ──────────────────────────────────────────────────────────────────
  const step = viewMode === "double" ? 2 : 1;

  return (
    <div className="flex flex-col h-full relative" style={{ background: BG[theme] }}>

      {/* Thin progress bar — shown while rendering a page */}
      <div className="absolute top-0 left-0 right-0 h-[2px] z-30 overflow-hidden pointer-events-none">
        <div
          className="h-full bg-[#FFC928] transition-opacity duration-300"
          style={{
            opacity: rendering ? 1 : 0,
            animation: rendering ? "progress 1.2s ease-in-out infinite" : "none",
            width: "40%",
          }}
        />
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          TOP BAR — view mode · zoom · theme · bookmarks
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        className="flex items-center gap-2 px-3 py-2 shrink-0 flex-wrap"
        style={{ background: TB[theme], borderBottom: `1px solid ${BDR[theme]}` }}
      >
        {/* View mode segmented control */}
        <div className="flex items-center rounded-lg overflow-hidden" style={{ border: `1px solid ${BDR[theme]}` }}>
          {([
            { mode: "single" as ViewMode, icon: <FileText size={14} />,      label: "Single" },
            { mode: "double" as ViewMode, icon: <BookOpen size={14} />,       label: "Double" },
            { mode: "scroll" as ViewMode, icon: <AlignJustify size={14} />,   label: "Scroll" },
          ]).map(({ mode, icon, label }, i) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              title={label}
              className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold transition-all"
              style={{
                background: viewMode === mode ? "#FFC928" : "transparent",
                color:      viewMode === mode ? "#111"    : TXT[theme],
                borderLeft: i > 0 ? `1px solid ${BDR[theme]}` : undefined,
              }}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <Sep theme={theme} />

        {/* Zoom */}
        <div className="flex items-center rounded-lg overflow-hidden" style={{ border: `1px solid ${BDR[theme]}` }}>
          <TBtn onClick={zoomOut} disabled={scale <= MIN_SCALE} title="Zoom out" edge="left">
            <ZoomOut size={14} />
          </TBtn>
          <button
            onClick={() => setScale(fitScale)}
            title="Reset zoom"
            className="px-2.5 text-[11px] font-semibold tabular-nums hover:opacity-70 transition-opacity"
            style={{ color: TXT[theme], minWidth: 42 }}
          >
            {Math.round(scale * 100)}%
          </button>
          <TBtn onClick={zoomIn} disabled={scale >= MAX_SCALE} title="Zoom in" edge="right">
            <ZoomIn size={14} />
          </TBtn>
        </div>

        <Sep theme={theme} />

        {/* Theme */}
        <button
          onClick={() => setTheme(nextTheme)}
          title={`Theme: ${nextTheme}`}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium hover:opacity-70 transition-opacity"
          style={{ border: `1px solid ${BDR[theme]}`, color: TXT[theme] }}
        >
          {theme === "dark" ? <Sun size={14} /> : theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
          <span className="capitalize">{theme}</span>
        </button>

        {/* Bookmarks */}
        <button
          onClick={() => setShowBookmarks((v) => !v)}
          title="Bookmarks"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all"
          style={{
            border:     `1px solid ${showBookmarks ? "#FFC928" : BDR[theme]}`,
            background: showBookmarks ? "rgba(255,201,40,0.1)" : "transparent",
            color:      showBookmarks ? "#FFC928" : TXT[theme],
          }}
        >
          <BookMarked size={14} />
          <span>Bookmarks</span>
        </button>

        {/* Title + spinner — pushed right */}
        <div className="ml-auto flex items-center gap-2 min-w-0">
          {rendering && <Loader2 size={12} className="animate-spin shrink-0" style={{ color: TXT[theme], opacity: 0.5 }} />}
          <span className="text-[11px] truncate hidden lg:block" style={{ color: TXT[theme], opacity: 0.35 }}>
            {bookTitle}
          </span>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════
          CANVAS AREA
      ════════════════════════════════════════════════════════════════════════ */}
      {viewMode === "single" && (
        <div
          ref={(el) => { swipeRef.current = el; canvasAreaRef.current = el; }}
          className="flex-1 overflow-auto flex justify-center items-start p-4 relative"
          style={{ background: BG[theme] }}
        >
          <canvas ref={canvasRef} className="shadow-2xl" style={{ display: "block", opacity: rendering ? 0.35 : 1, transition: "opacity 0.2s" }} />
          {rendering && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pointer-events-none">
              <PageSkeleton theme={theme} />
            </div>
          )}
        </div>
      )}

      {viewMode === "double" && (
        <div ref={swipeRef} className="flex-1 overflow-auto flex justify-center items-start gap-4 p-4 relative" style={{ background: BG[theme] }}>
          <canvas ref={canvasRef}  className="shadow-2xl" style={{ display: "block", opacity: rendering ? 0.35 : 1, transition: "opacity 0.2s" }} />
          <canvas ref={canvas2Ref} className="shadow-2xl" style={{ display: "block", opacity: rendering ? 0.35 : 1, transition: "opacity 0.2s" }} />
          {rendering && (
            <div className="absolute inset-0 flex items-center justify-center gap-4 pointer-events-none">
              <PageSkeleton theme={theme} />
              <PageSkeleton theme={theme} />
            </div>
          )}
        </div>
      )}

      {viewMode === "scroll" && pdf && (
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto flex flex-col items-center gap-6 py-6 px-4"
          style={{ background: BG[theme] }}
        >
          {Array.from({ length: numPages }, (_, i) => i + 1).map((pNum) => (
            <div key={pNum} data-page-index={pNum} className="flex flex-col items-center">
              <canvas
                ref={(el) => { scrollCanvasRefs.current[pNum - 1] = el; }}
                className="shadow-2xl max-w-full"
                style={{ display: "block" }}
              />
              <span className="mt-1 text-[10px]" style={{ color: TXT[theme], opacity: 0.4 }}>{pNum}</span>
            </div>
          ))}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          BOTTOM BAR — page navigation (all screen sizes)
      ════════════════════════════════════════════════════════════════════════ */}
      <div
        className="flex items-center justify-between gap-3 px-4 py-2.5 shrink-0"
        style={{ background: TB[theme], borderTop: `1px solid ${BDR[theme]}` }}
      >
        {/* Prev buttons */}
        <div className="flex items-center gap-1">
          <TBtn onClick={() => goTo(1)} disabled={page <= 1} title="First page" edge="left">
            <ChevronsLeft size={16} />
          </TBtn>
          <TBtn onClick={() => goTo(page - step)} disabled={page <= 1} title="Previous">
            <ChevronLeft size={16} />
          </TBtn>
        </div>

        {/* Page input — centre */}
        {viewMode !== "scroll" ? (
          <form onSubmit={handlePageInputSubmit} className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5"
              style={{ border: `1px solid ${BDR[theme]}` }}
            >
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageInputSubmit}
                className="w-10 text-center text-sm font-bold bg-transparent outline-none"
                style={{ color: TXT[theme] }}
              />
              <span className="text-xs" style={{ color: TXT[theme], opacity: 0.4 }}>/ {numPages}</span>
            </div>
          </form>
        ) : (
          <span className="text-sm font-semibold" style={{ color: TXT[theme] }}>
            {page} <span style={{ opacity: 0.4 }}>/ {numPages}</span>
          </span>
        )}

        {/* Next buttons */}
        <div className="flex items-center gap-1">
          <TBtn onClick={() => goTo(page + step)} disabled={page >= numPages} title="Next">
            <ChevronRight size={16} />
          </TBtn>
          <TBtn onClick={() => goTo(numPages)} disabled={page >= numPages} title="Last page" edge="right">
            <ChevronsRight size={16} />
          </TBtn>
        </div>
      </div>

      {/* Bookmarks panel */}
      {showBookmarks && (
        <BookmarksPanel
          bookId={bookId}
          currentPage={page}
          numPages={numPages}
          theme={theme}
          onGoTo={goTo}
          onClose={() => setShowBookmarks(false)}
        />
      )}
    </div>
  );
}

// ── Page skeleton (shown while rendering) ───────────────────────────────────
function PageSkeleton({ theme }: { theme: Theme }) {
  const base = theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
  const shine = theme === "dark" ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.04)";
  return (
    <div
      className="rounded shadow-2xl flex flex-col gap-3 p-6 animate-pulse"
      style={{ background: base, width: 320, maxWidth: "90vw", aspectRatio: "0.707" }}
    >
      {/* Title lines */}
      <div className="h-3 rounded-full w-3/4" style={{ background: shine }} />
      <div className="h-3 rounded-full w-1/2" style={{ background: shine }} />
      <div className="flex-1" />
      {/* Body lines */}
      {["w-full","w-5/6","w-full","w-4/5","w-full","w-3/4"].map((w, i) => (
        <div key={i} className={`h-2 rounded-full ${w}`} style={{ background: shine }} />
      ))}
      <div className="flex-1" />
      {/* Page number */}
      <div className="h-2 rounded-full w-10 mx-auto" style={{ background: shine }} />
    </div>
  );
}

// ── Toolbar icon button (inside pill groups) ─────────────────────────────────
function TBtn({ onClick, disabled, title, edge, children }: {
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  edge?: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="p-1.5 transition-colors text-[#888] hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:cursor-not-allowed"
      style={{ paddingLeft: edge === "left" ? 10 : undefined, paddingRight: edge === "right" ? 10 : undefined }}
    >
      {children}
    </button>
  );
}

// ── Separator ─────────────────────────────────────────────────────────────────
function Sep({ theme }: { theme: Theme }) {
  return <div className="w-px h-5 shrink-0" style={{ background: BDR[theme] }} />;
}

// ── Bookmarks panel ───────────────────────────────────────────────────────────
interface Bookmark { page: number; label: string; createdAt: number; }

function BookmarksPanel({ bookId, currentPage, numPages, theme, onGoTo, onClose }: {
  bookId: string;
  currentPage: number;
  numPages: number;
  theme: Theme;
  onGoTo: (n: number) => void;
  onClose: () => void;
}) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`bm_${bookId}`);
      if (raw) setBookmarks(JSON.parse(raw));
    } catch {}
  }, [bookId]);

  const save = (bms: Bookmark[]) => {
    setBookmarks(bms);
    localStorage.setItem(`bm_${bookId}`, JSON.stringify(bms));
  };

  const addBookmark = () => {
    if (bookmarks.some((b) => b.page === currentPage)) return;
    save([...bookmarks, { page: currentPage, label: `Page ${currentPage}`, createdAt: Date.now() }]
      .sort((a, b) => a.page - b.page));
  };

  const removeBookmark = (p: number) => save(bookmarks.filter((b) => b.page !== p));
  const isBookmarked = bookmarks.some((b) => b.page === currentPage);

  // suppress unused warning
  void numPages;

  return (
    <div
      className="absolute right-0 top-0 bottom-0 w-64 flex flex-col shadow-2xl z-20"
      style={{ background: TB[theme], borderLeft: `1px solid ${BDR[theme]}` }}
    >
      <div className="flex items-center justify-between px-3 py-2" style={{ borderBottom: `1px solid ${BDR[theme]}` }}>
        <span className="text-xs font-semibold" style={{ color: TXT[theme] }}>Bookmarks</span>
        <button onClick={onClose} className="text-[#888] hover:text-white p-1"><X size={14} /></button>
      </div>

      <button
        onClick={addBookmark}
        disabled={isBookmarked}
        className="mx-3 mt-2 mb-1 py-1.5 rounded text-xs font-semibold bg-[#FFC928]/10 text-[#FFC928] hover:bg-[#FFC928]/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {isBookmarked ? "Already bookmarked" : `Bookmark page ${currentPage}`}
      </button>

      <div className="flex-1 overflow-y-auto px-2 py-1">
        {bookmarks.length === 0 ? (
          <p className="text-xs text-center mt-4" style={{ color: TXT[theme] }}>No bookmarks yet</p>
        ) : (
          bookmarks.map((bm) => (
            <div
              key={bm.page}
              className="flex items-center justify-between rounded px-2 py-1.5 mb-0.5 cursor-pointer hover:bg-white/5 group"
              onClick={() => onGoTo(bm.page)}
            >
              <span className="text-xs" style={{ color: TXT[theme] }}>{bm.label}</span>
              <button
                onClick={(e) => { e.stopPropagation(); removeBookmark(bm.page); }}
                className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 p-0.5"
              >
                <X size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
