"use client";

import { useState, useEffect } from "react";
import { Star, Check, Trash2 } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminButton } from "@/components/admin/AdminButton";
import { AdminModal } from "@/components/admin/AdminModal";
import type { Review } from "@/types";

const filters = [
  { value: "all",      label: "All"      },
  { value: "pending",  label: "Pending"  },
  { value: "approved", label: "Approved" },
];

function StarDisplay({ rating }: { rating: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={11}
          className={n <= rating ? "fill-[#FFC928] text-[#FFC928]" : "fill-transparent text-[#D0CCC6]"}
        />
      ))}
    </div>
  );
}

export default function AdminReviewsPage() {
  const [reviews, setReviews]   = useState<Review[]>([]);
  const [loading, setLoading]   = useState(true);
  const [filter, setFilter]     = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [approving, setApproving] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const res  = await fetch("/api/admin/reviews");
    const json = await res.json();
    if (json.success) setReviews(json.data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function approve(id: string) {
    setApproving(id);
    await fetch(`/api/admin/reviews/${id}`, { method: "PATCH" });
    setReviews((prev) => prev.map((r) => r.id === id ? { ...r, approved: true } : r));
    setApproving(null);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    await fetch(`/api/admin/reviews/${deleteTarget.id}`, { method: "DELETE" });
    setReviews((prev) => prev.filter((r) => r.id !== deleteTarget.id));
    setDeleting(false);
    setDeleteTarget(null);
  }

  const filtered = reviews.filter((r) =>
    filter === "all"      ? true :
    filter === "pending"  ? !r.approved :
    r.approved
  );

  const pendingCount  = reviews.filter((r) => !r.approved).length;
  const approvedCount = reviews.filter((r) =>  r.approved).length;

  return (
    <AdminShell
      title="Reviews"
      subtitle={`${reviews.length} total · ${pendingCount} pending`}
    >
      {/* Filter tabs */}
      <div className="flex gap-1.5 flex-wrap mb-5">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`inline-flex items-center text-[12px] font-body font-semibold px-3.5 py-2 rounded-lg border transition-all ${
              filter === f.value
                ? "bg-[#FFC928] text-[#080808] border-[#FFC928] shadow-sm"
                : "border-[#E6E3DD] text-[#888] hover:border-[#bbb] hover:text-[#444] bg-white"
            }`}
          >
            {f.label}
            {f.value === "pending"  && pendingCount  > 0 && (
              <span className="ml-1.5 bg-amber-500 text-white text-[10px] font-bold rounded-full px-1.5 py-0.5 leading-none">
                {pendingCount}
              </span>
            )}
            {f.value === "approved" && (
              <span className="ml-1.5 text-[10px] text-[#aaa]">{approvedCount}</span>
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E6E3DD] rounded-xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-20 text-center">
            <p className="text-sm font-body text-[#bbb]">Loading reviews…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 text-center">
            <p className="text-sm font-body text-[#bbb]">No reviews found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-body min-w-[640px]">
              <thead>
                <tr className="border-b border-[#EDE9E3] bg-[#FAF9F6]">
                  <th className="text-left px-5 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold">Reviewer</th>
                  <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold">Rating</th>
                  <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold">Review</th>
                  <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold">Date</th>
                  <th className="text-left px-4 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold">Status</th>
                  <th className="px-4 py-3.5 text-[11px] uppercase tracking-[0.07em] text-[#b0aca6] font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F0EC]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-[#0D1F17] flex items-center justify-center shrink-0">
                          <span className="text-[10px] font-bold text-white uppercase">
                            {r.customerName.charAt(0)}
                          </span>
                        </div>
                        <span className="font-semibold text-[#080808] text-xs truncate max-w-[120px]">
                          {r.customerName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StarDisplay rating={r.rating} />
                    </td>
                    <td className="px-4 py-3.5 text-[#555] text-xs max-w-[280px]">
                      <p className="line-clamp-2 leading-relaxed">{r.body}</p>
                    </td>
                    <td className="px-4 py-3.5 text-[#aaa] text-xs whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric", month: "short", year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-1 text-[11px] rounded-full font-semibold ring-1 ${
                        r.approved
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-amber-50 text-amber-700 ring-amber-200"
                      }`}>
                        {r.approved ? "Approved" : "Pending"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {!r.approved && (
                          <button
                            onClick={() => approve(r.id)}
                            disabled={approving === r.id}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold border border-emerald-200 text-emerald-600 px-2.5 py-1.5 rounded hover:bg-emerald-50 transition-colors disabled:opacity-50"
                          >
                            <Check size={11} />
                            {approving === r.id ? "…" : "Approve"}
                          </button>
                        )}
                        <button
                          onClick={() => setDeleteTarget(r)}
                          className="w-7 h-7 flex items-center justify-center rounded text-[#ccc] hover:text-red-600 hover:bg-red-50 transition-all"
                          title="Delete review"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      <AdminModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Review"
      >
        <div className="p-6 flex flex-col gap-4">
          <p className="text-sm font-body text-[#555]">
            Are you sure you want to permanently delete the review by{" "}
            <span className="font-semibold text-[#080808]">{deleteTarget?.customerName}</span>?
            This action cannot be undone.
          </p>
          <div className="flex gap-3">
            <AdminButton variant="secondary" className="flex-1" onClick={() => setDeleteTarget(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="danger"
              className="flex-1"
              loading={deleting}
              loadingText="Deleting…"
              onClick={handleDelete}
            >
              Delete Review
            </AdminButton>
          </div>
        </div>
      </AdminModal>
    </AdminShell>
  );
}
