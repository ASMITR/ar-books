"use client";

import { useState, useEffect, useCallback } from "react";
import { Star, MessageSquare, Send } from "lucide-react";
import type { Review } from "@/types";

interface Props {
  bookId: string;
}

function StarRating({
  value,
  onChange,
}: {
  value: number;
  onChange?: (v: number) => void;
}) {
  const [hovered, setHovered] = useState(0);
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n)}
          onMouseEnter={() => onChange && setHovered(n)}
          onMouseLeave={() => onChange && setHovered(0)}
          className={onChange ? "cursor-pointer" : "cursor-default"}
        >
          <Star
            size={onChange ? 22 : 14}
            className={
              n <= (hovered || value)
                ? "fill-[#FFC928] text-[#FFC928]"
                : "fill-transparent text-[#D0CCC6]"
            }
          />
        </button>
      ))}
    </div>
  );
}

export function ReviewsSection({ bookId }: Props) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  // form state
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchReviews = useCallback(async () => {
    const res = await fetch(`/api/reviews?bookId=${bookId}`);
    const json = await res.json();
    if (json.success) setReviews(json.data);
    setLoading(false);
  }, [bookId]);

  useEffect(() => { fetchReviews(); }, [fetchReviews]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (rating === 0) { setFormMsg({ type: "err", text: "Please select a star rating." }); return; }
    if (body.trim().length < 10) { setFormMsg({ type: "err", text: "Review must be at least 10 characters." }); return; }

    setSubmitting(true);
    setFormMsg(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, rating, body: body.trim() }),
      });
      const json = await res.json();
      if (res.ok) {
        setFormMsg({ type: "ok", text: "Thanks! Your review is pending approval." });
        setRating(0);
        setBody("");
      } else {
        setFormMsg({ type: "err", text: json.error ?? "Something went wrong." });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <div className="bg-white rounded-2xl border border-[#ECEAE5] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[#F0EDE8]">
        <div className="w-7 h-7 bg-[#F2F0EC] rounded-lg flex items-center justify-center shrink-0">
          <MessageSquare size={14} className="text-[#203A2B]" strokeWidth={1.5} />
        </div>
        <h2 className="font-heading text-[18px] font-bold text-[#111] flex-1">Reader Reviews</h2>
        {avg && (
          <div className="flex items-center gap-1.5">
            <Star size={13} className="fill-[#FFC928] text-[#FFC928]" />
            <span className="text-[13px] font-body font-bold text-[#111]">{avg}</span>
            <span className="text-[11px] font-body text-[#BDB8B0]">({reviews.length})</span>
          </div>
        )}
      </div>

      <div className="px-6 py-5 flex flex-col gap-6">
        {/* Submit form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 bg-[#FAFAF7] border border-[#ECEAE5] rounded-xl p-4">
          <p className="text-[11px] font-body font-bold uppercase tracking-[0.14em] text-[#888]">
            Write a Review
          </p>
          <StarRating value={rating} onChange={setRating} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share your thoughts about this book… (min 10 characters)"
            rows={3}
            className="w-full text-[13px] font-body text-[#333] bg-white border border-[#E8E4DF] rounded-lg px-3 py-2.5 resize-none focus:outline-none focus:border-[#203A2B] transition-colors placeholder:text-[#C4BFB9]"
          />
          {formMsg && (
            <p className={`text-[12px] font-body ${formMsg.type === "ok" ? "text-emerald-600" : "text-red-500"}`}>
              {formMsg.text}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="self-start inline-flex items-center gap-2 bg-[#0D1F17] text-white font-body text-[11px] font-bold uppercase tracking-[0.14em] px-5 py-2.5 rounded-xl hover:bg-[#203A2B] transition-colors disabled:opacity-50"
          >
            <Send size={12} />
            {submitting ? "Submitting…" : "Submit Review"}
          </button>
        </form>

        {/* Reviews list */}
        {loading ? (
          <p className="text-[13px] font-body text-[#BDB8B0]">Loading reviews…</p>
        ) : reviews.length === 0 ? (
          <p className="text-[13px] font-body text-[#BDB8B0]">No reviews yet. Be the first to review!</p>
        ) : (
          <div className="flex flex-col divide-y divide-[#F0EDE8]">
            {reviews.map((r) => (
              <div key={r.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[#0D1F17] flex items-center justify-center shrink-0">
                      <span className="text-[10px] font-body font-bold text-white uppercase">
                        {r.customerName.charAt(0)}
                      </span>
                    </div>
                    <span className="text-[13px] font-body font-semibold text-[#111]">{r.customerName}</span>
                  </div>
                  <StarRating value={r.rating} />
                </div>
                <p className="text-[13px] font-body text-[#555] leading-relaxed pl-9">{r.body}</p>
                <p className="text-[10px] font-body text-[#C4BFB9] mt-1 pl-9">
                  {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
