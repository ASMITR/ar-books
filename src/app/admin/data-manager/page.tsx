"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Trash2, RefreshCw, AlertTriangle, Loader2, CheckCircle2, X,
  ChevronRight, ChevronLeft, Search, Eye, DatabaseZap,
  ShoppingBag, Download, CreditCard, BookOpen, Tag, FileText,
  Users, Gift, Layers, MessageSquare, Bell, ClipboardList,
  UserCheck, Award, Share2, Receipt,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type Danger = "low" | "high" | "critical";
type DocRecord = Record<string, unknown> & { _id: string };

interface CollectionConfig {
  key: string;
  label: string;
  description: string;
  icon: React.ElementType;
  danger: Danger;
  // which fields to show as columns in the table
  columns: { key: string; label: string; type?: "badge" | "money" | "date" | "text" }[];
}

// ─── Collection config ────────────────────────────────────────────────────────
const GROUPS: { label: string; color: string; items: CollectionConfig[] }[] = [
  {
    label: "Commerce", color: "text-amber-700",
    items: [
      {
        key: "orders", label: "Orders", description: "Customer orders", icon: Receipt, danger: "critical",
        columns: [
          { key: "orderNumber", label: "Order #" },
          { key: "customerEmail", label: "Email" },
          { key: "totalRupees", label: "Total", type: "money" },
          { key: "paymentStatus", label: "Status", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "downloadEntitlements", label: "Download Entitlements", description: "Book access records", icon: Download, danger: "critical",
        columns: [
          { key: "customerId", label: "Customer ID" },
          { key: "productId", label: "Book ID" },
          { key: "status", label: "Status", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "downloadLogs", label: "Download Logs", description: "File download history", icon: Download, danger: "low",
        columns: [
          { key: "customerId", label: "Customer ID" },
          { key: "productId", label: "Book ID" },
          { key: "outcome", label: "Outcome", type: "badge" },
          { key: "timestamp", label: "Date", type: "date" },
        ],
      },
      {
        key: "paymentEvents", label: "Payment Events", description: "Razorpay webhook log", icon: CreditCard, danger: "low",
        columns: [
          { key: "providerEventId", label: "Payment ID" },
          { key: "eventType", label: "Event", type: "badge" },
          { key: "processingStatus", label: "Status", type: "badge" },
          { key: "receivedAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "couponRedemptions", label: "Coupon Redemptions", description: "Per-customer coupon usage", icon: Gift, danger: "high",
        columns: [
          { key: "couponCode", label: "Code" },
          { key: "customerEmail", label: "Email" },
          { key: "discountRupees", label: "Discount", type: "money" },
          { key: "redeemedAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "offerRedemptions", label: "Offer Redemptions", description: "Per-customer offer usage", icon: Gift, danger: "high",
        columns: [
          { key: "couponCode", label: "Code" },
          { key: "customerEmail", label: "Email" },
          { key: "discountRupees", label: "Discount", type: "money" },
          { key: "redeemedAt", label: "Date", type: "date" },
        ],
      },
    ],
  },
  {
    label: "Catalog", color: "text-emerald-700",
    items: [
      {
        key: "books", label: "Books", description: "All books", icon: BookOpen, danger: "critical",
        columns: [
          { key: "title", label: "Title" },
          { key: "author", label: "Author" },
          { key: "priceRupees", label: "Price", type: "money" },
          { key: "published", label: "Status", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "categories", label: "Categories", description: "Book categories", icon: Tag, danger: "high",
        columns: [
          { key: "name", label: "Name" },
          { key: "slug", label: "Slug" },
          { key: "visible", label: "Visible", type: "badge" },
        ],
      },
      {
        key: "series", label: "Series", description: "Book series", icon: Layers, danger: "high",
        columns: [
          { key: "name", label: "Name" },
          { key: "author", label: "Author" },
          { key: "visible", label: "Visible", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "articles", label: "Articles", description: "Blog articles", icon: FileText, danger: "high",
        columns: [
          { key: "title", label: "Title" },
          { key: "published", label: "Status", type: "badge" },
          { key: "publishedAt", label: "Published", type: "date" },
        ],
      },
      {
        key: "reviews", label: "Reviews", description: "Customer reviews", icon: MessageSquare, danger: "low",
        columns: [
          { key: "customerName", label: "Customer" },
          { key: "rating", label: "Rating" },
          { key: "approved", label: "Approved", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
    ],
  },
  {
    label: "Promotions", color: "text-purple-700",
    items: [
      {
        key: "coupons", label: "Coupons", description: "Discount codes", icon: Gift, danger: "high",
        columns: [
          { key: "code", label: "Code" },
          { key: "discountType", label: "Type", type: "badge" },
          { key: "discountValue", label: "Value" },
          { key: "usageCount", label: "Used" },
          { key: "enabled", label: "Active", type: "badge" },
        ],
      },
      {
        key: "offers", label: "Offers", description: "Promotional offers", icon: Award, danger: "high",
        columns: [
          { key: "internalName", label: "Name" },
          { key: "offerType", label: "Type", type: "badge" },
          { key: "status", label: "Status", type: "badge" },
          { key: "usageCount", label: "Used" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "referralRewards", label: "Referral Rewards", description: "Referral records", icon: Share2, danger: "low",
        columns: [
          { key: "referredEmail", label: "Referred Email" },
          { key: "couponCode", label: "Coupon" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
    ],
  },
  {
    label: "Users & Authors", color: "text-blue-700",
    items: [
      {
        key: "users", label: "Users", description: "Customer Firestore docs", icon: Users, danger: "critical",
        columns: [
          { key: "displayName", label: "Name" },
          { key: "email", label: "Email" },
          { key: "role", label: "Role", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "authorProfiles", label: "Author Profiles", description: "Author accounts", icon: UserCheck, danger: "critical",
        columns: [
          { key: "displayName", label: "Name" },
          { key: "email", label: "Email" },
          { key: "accountStatus", label: "Status", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "authorInvitations", label: "Author Invitations", description: "Invitations", icon: UserCheck, danger: "high",
        columns: [
          { key: "email", label: "Email" },
          { key: "name", label: "Name" },
          { key: "status", label: "Status", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
    ],
  },
  {
    label: "System", color: "text-slate-600",
    items: [
      {
        key: "notifications", label: "Notifications", description: "In-app notifications", icon: Bell, danger: "low",
        columns: [
          { key: "type", label: "Type", type: "badge" },
          { key: "title", label: "Title" },
          { key: "read", label: "Read", type: "badge" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "auditLogs", label: "Audit Logs", description: "Admin audit trail", icon: ClipboardList, danger: "low",
        columns: [
          { key: "actorEmail", label: "Actor" },
          { key: "action", label: "Action", type: "badge" },
          { key: "resourceType", label: "Resource" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
      {
        key: "approvalRecords", label: "Approval Records", description: "Book/series approvals", icon: ShoppingBag, danger: "low",
        columns: [
          { key: "resourceType", label: "Type", type: "badge" },
          { key: "action", label: "Action", type: "badge" },
          { key: "snapshotTitle", label: "Title" },
          { key: "createdAt", label: "Date", type: "date" },
        ],
      },
    ],
  },
];

const dangerStyles: Record<Danger, { badge: string; btn: string; confirmBg: string }> = {
  low:      { badge: "bg-slate-100 text-slate-500",  btn: "bg-slate-700 hover:bg-slate-800",  confirmBg: "bg-slate-50 border-b border-slate-100" },
  high:     { badge: "bg-amber-50 text-amber-700",   btn: "bg-amber-600 hover:bg-amber-700",  confirmBg: "bg-amber-50 border-b border-amber-100" },
  critical: { badge: "bg-red-50 text-red-600",       btn: "bg-red-600 hover:bg-red-700",      confirmBg: "bg-red-50 border-b border-red-100"     },
};

// ─── Cell renderer ────────────────────────────────────────────────────────────
function CellValue({ value, type }: { value: unknown; type?: string }) {
  if (value === undefined || value === null || value === "") return <span className="text-[#ddd]">—</span>;

  if (type === "date") {
    const d = new Date(value as string);
    return <span className="whitespace-nowrap text-[#aaa]">{isNaN(d.getTime()) ? String(value) : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>;
  }
  if (type === "money") {
    return <span className="font-semibold text-[#080808]">₹{Number(value).toLocaleString("en-IN")}</span>;
  }
  if (type === "badge") {
    const str = String(value);
    const colorMap: Record<string, string> = {
      paid: "bg-emerald-50 text-emerald-700", active: "bg-emerald-50 text-emerald-700",
      true: "bg-emerald-50 text-emerald-700", published: "bg-emerald-50 text-emerald-700",
      approved: "bg-emerald-50 text-emerald-700", success: "bg-emerald-50 text-emerald-700",
      pending: "bg-amber-50 text-amber-700", draft: "bg-amber-50 text-amber-700",
      scheduled: "bg-amber-50 text-amber-700",
      failed: "bg-red-50 text-red-600", denied: "bg-red-50 text-red-600",
      false: "bg-slate-100 text-slate-500", refunded: "bg-slate-100 text-slate-500",
      revoked: "bg-slate-100 text-slate-500", suspended: "bg-slate-100 text-slate-500",
    };
    return (
      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${colorMap[str] ?? "bg-slate-100 text-slate-600"}`}>
        {str}
      </span>
    );
  }
  const str = String(value);
  return <span className="truncate max-w-[180px] block" title={str}>{str}</span>;
}

// ─── Confirm Delete All Modal ─────────────────────────────────────────────────
function ConfirmAllModal({ config, onConfirm, onCancel, busy }: {
  config: CollectionConfig; onConfirm: () => void; onCancel: () => void; busy: boolean;
}) {
  const [typed, setTyped] = useState("");
  const required = config.label.toUpperCase();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-[#E8E4DE] overflow-hidden">
        <div className={`px-6 py-4 flex items-center gap-3 ${dangerStyles[config.danger].confirmBg}`}>
          <AlertTriangle size={18} className={config.danger === "critical" ? "text-red-500" : "text-amber-500"} />
          <h2 className="font-heading text-[16px] font-bold text-[#0a0a0a]">Delete all {config.label}?</h2>
          <button onClick={onCancel} className="ml-auto text-[#aaa] hover:text-[#333]"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 flex flex-col gap-4">
          <p className="text-sm font-body text-[#555] leading-relaxed">
            Permanently deletes <strong>every document</strong> in{" "}
            <code className="bg-[#F3F1ED] px-1.5 py-0.5 rounded text-[12px] font-mono">{config.key}</code>.
            This <strong>cannot be undone</strong>.
          </p>
          <div>
            <label className="block text-[11px] font-body font-semibold uppercase tracking-[0.12em] text-[#999] mb-1.5">
              Type <span className="font-mono text-[#333]">{required}</span> to confirm
            </label>
            <input
              autoFocus value={typed}
              onChange={(e) => setTyped(e.target.value.toUpperCase())}
              placeholder={required}
              className="w-full border border-[#E8E4DF] rounded-xl px-4 py-2.5 text-sm font-mono uppercase tracking-wider focus:outline-none focus:border-red-400 bg-white"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={onCancel} disabled={busy} className="flex-1 border border-[#E8E4DF] text-[#555] font-body text-[12px] font-semibold py-2.5 rounded-xl hover:bg-[#F3F1ED] transition-colors disabled:opacity-50">Cancel</button>
            <button onClick={onConfirm} disabled={typed !== required || busy} className="flex-1 bg-red-600 hover:bg-red-700 text-white font-body text-[12px] font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              {busy ? "Deleting…" : "Delete All"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Browse Panel (slide-over) ────────────────────────────────────────────────
function BrowsePanel({ config, onClose, onCountChange, showToast }: {
  config: CollectionConfig;
  onClose: () => void;
  onCountChange: (key: string, delta: number) => void;
  showToast: (msg: string, ok: boolean) => void;
}) {
  const [docs, setDocs]           = useState<DocRecord[]>([]);
  const [loading, setLoading]     = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [prevCursors, setPrevCursors] = useState<string[]>([]);
  const [search, setSearch]       = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busyAll, setBusyAll]     = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchPage = useCallback(async (cursor?: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ mode: "docs", collection: config.key, pageSize: "50" });
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`/api/admin/data-manager?${params}`);
      const json = await res.json();
      if (json.success) { setDocs(json.docs); setNextCursor(json.nextCursor); }
    } finally { setLoading(false); }
  }, [config.key]);

  useEffect(() => { fetchPage(); }, [fetchPage]);

  // close on Escape
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  const goNext = () => {
    if (!nextCursor) return;
    setPrevCursors((p) => [...p, docs[0]?._id ?? ""]);
    fetchPage(nextCursor);
  };
  const goPrev = () => {
    const prev = [...prevCursors];
    const cursor = prev.pop();
    setPrevCursors(prev);
    fetchPage(cursor);
  };

  const deleteOne = async (docId: string) => {
    setDeletingId(docId);
    try {
      const res = await fetch("/api/admin/data-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collection: config.key, docId }),
      });
      const json = await res.json();
      if (json.success) {
        setDocs((prev) => prev.filter((d) => d._id !== docId));
        onCountChange(config.key, -1);
        showToast("Document deleted", true);
      } else {
        showToast(json.error ?? "Delete failed", false);
      }
    } catch { showToast("Network error", false); }
    finally { setDeletingId(null); }
  };

  const deleteAll = async () => {
    setBusyAll(true);
    try {
      const res = await fetch("/api/admin/data-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collection: config.key }),
      });
      const json = await res.json();
      if (json.success) {
        setDocs([]);
        setNextCursor(null);
        setPrevCursors([]);
        onCountChange(config.key, -(json.deleted as number));
        showToast(`Deleted ${json.deleted} documents`, true);
        setConfirmAll(false);
      } else {
        showToast(json.error ?? "Delete failed", false);
      }
    } catch { showToast("Network error", false); }
    finally { setBusyAll(false); }
  };

  const filtered = search.trim()
    ? docs.filter((d) =>
        Object.values(d).some((v) =>
          String(v ?? "").toLowerCase().includes(search.toLowerCase())
        )
      )
    : docs;

  const page = prevCursors.length + 1;

  return (
    <div className="fixed inset-0 z-40 flex">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div ref={panelRef} className="relative ml-auto w-full max-w-5xl h-full bg-[#F3F1ED] flex flex-col shadow-2xl border-l border-[#E0DDD8]">

        {/* Header */}
        <div className="shrink-0 bg-white border-b border-[#E8E4DE] px-6 py-4 flex items-center gap-3">
          <config.icon size={16} className="text-[#789185]" strokeWidth={1.8} />
          <div className="flex-1 min-w-0">
            <h2 className="font-heading text-[17px] font-bold text-[#0a0a0a] leading-tight">{config.label}</h2>
            <p className="text-[11px] font-body text-[#aaa]">{config.description}</p>
          </div>
          <button
            onClick={() => setConfirmAll(true)}
            className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-body text-[11px] font-bold uppercase tracking-[0.1em] px-3.5 py-2 rounded-xl transition-colors"
          >
            <Trash2 size={12} /> Delete All
          </button>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl text-[#aaa] hover:text-[#333] hover:bg-[#F3F1ED] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Search */}
        <div className="shrink-0 px-6 py-3 bg-white border-b border-[#F0EDE8]">
          <div className="relative max-w-sm">
            <Search size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#ccc] pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter visible rows…"
              className="w-full border border-[#E8E4DF] rounded-xl pl-9 pr-4 py-2 text-sm font-body focus:outline-none focus:border-[#789185] bg-white"
            />
            {search && (
              <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#ccc] hover:text-[#555]">
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full gap-3 text-[#bbb]">
              <Loader2 size={18} className="animate-spin" />
              <span className="text-sm font-body">Loading…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-sm font-body text-[#bbb]">{search ? "No matching rows." : "Collection is empty."}</p>
            </div>
          ) : (
            <table className="w-full text-sm font-body min-w-[600px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#FAF9F6] border-b border-[#EDE9E3]">
                  <th className="text-left px-4 py-3 text-[10px] uppercase tracking-[0.08em] text-[#b0aca6] font-semibold w-[120px]">Doc ID</th>
                  {config.columns.map((col) => (
                    <th key={col.key} className="text-left px-4 py-3 text-[10px] uppercase tracking-[0.08em] text-[#b0aca6] font-semibold">{col.label}</th>
                  ))}
                  <th className="px-4 py-3 w-[60px]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F0EC]">
                {filtered.map((doc) => (
                  <tr key={doc._id} className="bg-white hover:bg-[#FAF9F6] transition-colors">
                    <td className="px-4 py-3 text-[10px] font-mono text-[#bbb] truncate max-w-[120px]" title={doc._id}>{doc._id.slice(0, 10)}…</td>
                    {config.columns.map((col) => (
                      <td key={col.key} className="px-4 py-3 text-[12px] text-[#444]">
                        <CellValue value={doc[col.key]} type={col.type} />
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => deleteOne(doc._id)}
                        disabled={deletingId === doc._id}
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-[#ccc] hover:text-red-600 hover:bg-red-50 transition-all disabled:opacity-40 ml-auto"
                        title="Delete this document"
                      >
                        {deletingId === doc._id
                          ? <Loader2 size={12} className="animate-spin" />
                          : <Trash2 size={12} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && !search && (nextCursor || prevCursors.length > 0) && (
          <div className="shrink-0 bg-white border-t border-[#E8E4DE] px-6 py-3 flex items-center justify-between">
            <span className="text-[12px] font-body text-[#aaa]">Page {page}</span>
            <div className="flex gap-2">
              <button onClick={goPrev} disabled={prevCursors.length === 0} className="inline-flex items-center gap-1.5 border border-[#E6E3DD] text-[#555] font-body text-[12px] font-semibold px-3 py-1.5 rounded-lg hover:bg-[#F3F1ED] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                <ChevronLeft size={13} /> Prev
              </button>
              <button onClick={goNext} disabled={!nextCursor} className="inline-flex items-center gap-1.5 border border-[#E6E3DD] text-[#555] font-body text-[12px] font-semibold px-3 py-1.5 rounded-lg hover:bg-[#F3F1ED] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
      </div>

      {confirmAll && (
        <ConfirmAllModal
          config={config}
          onConfirm={deleteAll}
          onCancel={() => setConfirmAll(false)}
          busy={busyAll}
        />
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function DataManagerPage() {
  const [counts, setCounts]         = useState<Record<string, number>>({});
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [browsing, setBrowsing]     = useState<CollectionConfig | null>(null);
  const [toast, setToast]           = useState<{ msg: string; ok: boolean } | null>(null);

  const showToast = useCallback((msg: string, ok: boolean) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchCounts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true); else setRefreshing(true);
    try {
      const res = await fetch("/api/admin/data-manager?mode=counts");
      const json = await res.json();
      if (json.success) setCounts(json.counts);
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchCounts(); }, [fetchCounts]);

  const handleCountChange = useCallback((key: string, delta: number) => {
    setCounts((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] ?? 0) + delta) }));
  }, []);

  return (
    <>
      <AdminShell
        title="Data Manager"
        subtitle="Browse, delete individual records, or wipe entire collections"
        action={
          <button
            onClick={() => fetchCounts(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 border border-[#E6E3DD] text-[#555] font-body text-[12px] font-semibold px-3.5 py-2 rounded-xl hover:bg-white transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      >
        {/* Warning */}
        <div className="mb-6 flex items-start gap-3 bg-red-50 border border-red-200 rounded-2xl px-5 py-4">
          <AlertTriangle size={16} className="text-red-500 mt-0.5 shrink-0" />
          <p className="text-sm font-body text-red-700 leading-relaxed">
            <strong>Danger zone.</strong> All deletes are permanent and cannot be undone.
            Store settings and Firebase Auth accounts are not affected.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24 gap-3 text-[#bbb]">
            <Loader2 size={18} className="animate-spin" />
            <span className="text-sm font-body">Loading…</span>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {GROUPS.map((group) => (
              <div key={group.label}>
                <p className={`text-[11px] font-body font-bold uppercase tracking-[0.18em] mb-3 ${group.color}`}>
                  {group.label}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {group.items.map((cfg) => {
                    const count = counts[cfg.key] ?? 0;
                    const styles = dangerStyles[cfg.danger];
                    return (
                      <div key={cfg.key} className="bg-white border border-[#E8E4DE] rounded-2xl px-5 py-4 flex items-start gap-4 hover:shadow-sm transition-shadow">
                        <div className="w-9 h-9 rounded-xl bg-[#F3F1ED] flex items-center justify-center shrink-0 mt-0.5">
                          <cfg.icon size={15} className="text-[#789185]" strokeWidth={1.8} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-[13px] font-body font-semibold text-[#0a0a0a]">{cfg.label}</p>
                            <span className={`text-[10px] font-body font-bold px-2 py-0.5 rounded-full ${styles.badge}`}>{cfg.danger}</span>
                          </div>
                          <p className="text-[11px] font-body text-[#aaa] mt-0.5 leading-snug">{cfg.description}</p>
                          <p className="text-[12px] font-body font-semibold text-[#555] mt-2">
                            {count.toLocaleString()} {count === 1 ? "document" : "documents"}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5 shrink-0">
                          {/* Browse button */}
                          <button
                            onClick={() => setBrowsing(cfg)}
                            title={`Browse ${cfg.label}`}
                            className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#F3F1ED] hover:bg-[#E8E5DF] text-[#789185] hover:text-[#0a0a0a] transition-colors"
                          >
                            <Eye size={13} />
                          </button>
                          {/* Delete all button */}
                          <button
                            onClick={() => setBrowsing(cfg)}
                            disabled={count === 0}
                            title={count === 0 ? "Empty" : `Delete all ${cfg.label}`}
                            className={`w-8 h-8 flex items-center justify-center rounded-xl text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${styles.btn}`}
                          >
                            <DatabaseZap size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminShell>

      {browsing && (
        <BrowsePanel
          config={browsing}
          onClose={() => setBrowsing(null)}
          onCountChange={handleCountChange}
          showToast={showToast}
        />
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl text-sm font-body font-medium border ${
          toast.ok ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
        }`}>
          {toast.ok ? <CheckCircle2 size={15} className="text-emerald-500 shrink-0" /> : <X size={15} className="text-red-500 shrink-0" />}
          {toast.msg}
        </div>
      )}
    </>
  );
}
