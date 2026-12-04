import { adminDb, adminAuth } from "@/lib/firebase/admin";
import { AdminShell } from "@/components/admin/AdminShell";
import { formatINR } from "@/lib/currency";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import type { Metadata } from "next";
import type { Order } from "@/types";
import {
  BookOpen, ShoppingBag, Users, TrendingUp,
  Clock, RefreshCw, DollarSign, BookMarked,
  PlusCircle, Tag, FileText, Settings, ArrowRight, Mail,
  UserCheck, UserX, Globe2, AtSign,
} from "lucide-react";
import { AdminButton } from "@/components/admin/AdminButton";
import { ClearCacheButton } from "@/components/admin/ClearCacheButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin Dashboard" };

const statusStyles: Record<string, { cls: string; dot: string }> = {
  paid:     { cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80", dot: "bg-emerald-500" },
  pending:  { cls: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",       dot: "bg-amber-400"   },
  refunded: { cls: "bg-red-50 text-red-700 ring-1 ring-red-200/80",             dot: "bg-red-500"     },
};

const quickActions = [
  { href: "/admin/books",      label: "Add Book",    icon: PlusCircle, color: "#203A2B" },
  { href: "/admin/categories", label: "Categories",  icon: Tag,        color: "#6366f1" },
  { href: "/admin/articles",   label: "New Article", icon: FileText,   color: "#f59e0b" },
  { href: "/admin/settings",   label: "Settings",    icon: Settings,   color: "#64748b" },
];

export default async function AdminDashboardPage() {
  const [
    publishedSnap, draftSnap,
    paidSnap, pendingSnap, refundedSnap,
    recentOrdersSnap, customersSnap,
    recentMsgsSnap, unreadMsgsSnap,
    allUsersSnap,
  ] = await Promise.all([
    adminDb.collection("books").where("published", "==", true).select().get(),
    adminDb.collection("books").where("published", "==", false).select().get(),
    adminDb.collection("orders").where("paymentStatus", "==", "paid").select("totalRupees").get(),
    adminDb.collection("orders").where("paymentStatus", "==", "pending").select().get(),
    adminDb.collection("orders").where("paymentStatus", "==", "refunded").select("totalRupees").get(),
    adminDb.collection("orders").orderBy("createdAt", "desc").limit(6).get(),
    adminDb.collection("users").where("emailVerified", "==", true).select().get(),
    adminDb.collection("contactMessages").orderBy("createdAt", "desc").limit(3).get(),
    adminDb.collection("contactMessages").where("read", "==", false).select().get(),
    adminDb.collection("users").select().get(),
  ]);

  // Recent users from Firebase Auth (source of truth)
  const authList = await adminAuth.listUsers(1000);
  const recentUsers = authList.users
    .filter((u) => u.customClaims?.role !== "admin")
    .sort((a, b) => new Date(b.metadata.creationTime!).getTime() - new Date(a.metadata.creationTime!).getTime())
    .slice(0, 6)
    .map((u) => ({
      uid:           u.uid,
      displayName:   u.displayName ?? null,
      email:         u.email ?? null,
      emailVerified: u.emailVerified,
      photoURL:      u.photoURL ?? null,
      provider:      u.providerData?.[0]?.providerId ?? "password",
      createdAt:     u.metadata.creationTime ?? "",
    }));

  const publishedBooks = publishedSnap.size;
  const draftBooks     = draftSnap.size;
  const paidOrders     = paidSnap.docs.map((d) => d.data() as Pick<Order, "totalRupees">);
  const refundedOrders = refundedSnap.docs.map((d) => d.data() as Pick<Order, "totalRupees">);
  const netSales       = paidOrders.reduce((s, o) => s + o.totalRupees, 0);
  const refundTotal    = refundedOrders.reduce((s, o) => s + o.totalRupees, 0);
  const recentOrders   = recentOrdersSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Order));
  const recentMessages = recentMsgsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as import("@/types").ContactMessage));
  const unreadCount    = unreadMsgsSnap.size;
  const totalOrders    = paidSnap.size + pendingSnap.size + refundedSnap.size;

  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 17 ? "Good afternoon" : "Good evening";

  const primaryStats = [
    { label: "Net Revenue",      value: formatINR(netSales - refundTotal), icon: DollarSign, accent: "#0a0a0a", bg: "#FFC928" },
    { label: "Verified Sales",   value: paidSnap.size,                     icon: TrendingUp, accent: "#16a34a", bg: "#16a34a" },
    { label: "Registered Users", value: allUsersSnap.size,                 icon: Users,      accent: "#6366f1", bg: "#6366f1" },
    { label: "Total Orders",     value: totalOrders,                       icon: ShoppingBag,accent: "#789185", bg: "#789185" },
  ];

  const secondaryStats = [
    { label: "Published", value: publishedBooks,    icon: BookOpen,   accent: "#203A2B", bg: "#203A2B" },
    { label: "Drafts",    value: draftBooks,        icon: BookMarked, accent: "#94a3b8", bg: "#94a3b8" },
    { label: "Pending",   value: pendingSnap.size,  icon: Clock,      accent: "#d97706", bg: "#d97706" },
    { label: "Refunds",   value: refundedSnap.size, icon: RefreshCw,  accent: "#dc2626", bg: "#dc2626" },
  ];

  return (
    <AdminShell
      title="Dashboard"
      subtitle={`${greeting} 👋`}
      action={
        <div className="flex items-center gap-2">
          <ClearCacheButton />
          <Link href="/admin/books">
            <AdminButton icon={<PlusCircle />}>Add Book</AdminButton>
          </Link>
        </div>
      }
    >
      <div className="space-y-5">

        {/* Primary stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {primaryStats.map(({ label, value, icon: Icon, accent, bg }) => (
            <div key={label} className="bg-white rounded-2xl border border-[#E8E4DE] p-4 sm:p-5 flex items-center gap-3.5 shadow-sm">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: bg + "15" }}>
                <Icon size={17} style={{ color: accent }} strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10.5px] font-body font-semibold uppercase tracking-[0.09em] text-[#b5b0a9] leading-none mb-1.5">{label}</p>
                <p className="font-heading text-[20px] sm:text-[24px] font-bold text-[#0a0a0a] leading-none">{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Secondary stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {secondaryStats.map(({ label, value, icon: Icon, accent, bg }) => (
            <div key={label} className="bg-white/60 rounded-xl border border-[#E8E4DE] px-4 py-3.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg + "12" }}>
                <Icon size={14} style={{ color: accent }} strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-body font-semibold uppercase tracking-[0.09em] text-[#b5b0a9] leading-none mb-1">{label}</p>
                <p className="font-heading text-[17px] font-bold text-[#0a0a0a] leading-none">{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Orders + Recent Users — side by side */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

          {/* Recent Orders */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EDE9E3]">
              <h2 className="font-heading text-[15px] font-bold text-[#0a0a0a] tracking-tight">Recent Orders</h2>
              <Link href="/admin/orders" className="inline-flex items-center gap-1 text-[12px] font-body text-[#999] hover:text-[#0a0a0a] font-semibold transition-colors">
                View all <ArrowRight size={11} />
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <ShoppingBag size={26} className="text-[#ddd] mx-auto mb-3" />
                <p className="text-[13px] font-body text-[#bbb]">No orders yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full font-body min-w-[380px]">
                  <thead>
                    <tr className="border-b border-[#EDE9E3] bg-[#FAF9F6]">
                      {["Order", "Customer", "Total", "Status"].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-[10.5px] uppercase tracking-[0.09em] text-[#b5b0a9] font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F1EC]">
                    {recentOrders.map((order) => {
                      const s = statusStyles[order.paymentStatus];
                      return (
                        <tr key={order.id} className="hover:bg-[#FAF9F6] transition-colors">
                          <td className="px-4 py-3">
                            <Link href={`/admin/orders/${order.id}`} className="text-[#789185] hover:text-[#203A2B] font-semibold text-[12px] transition-colors">
                              {order.orderNumber}
                            </Link>
                            <p className="text-[10.5px] text-[#bbb] mt-0.5">{formatDate(order.createdAt)}</p>
                          </td>
                          <td className="px-4 py-3 text-[#777] text-[12px] truncate max-w-[120px]">{order.customerEmail}</td>
                          <td className="px-4 py-3 font-semibold text-[#0a0a0a] text-[12px] whitespace-nowrap">{formatINR(order.totalRupees)}</td>
                          <td className="px-4 py-3">
                            {s ? (
                              <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-full font-semibold ${s.cls}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
                                {order.paymentStatus}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-1 text-[10px] rounded-full font-semibold bg-gray-100 text-gray-600">
                                {order.paymentStatus}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Users */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EDE9E3]">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-[#0a0a0a] tracking-tight">Recent Users</h2>
                <p className="text-[11px] font-body text-[#b5b0a9] mt-0.5">{allUsersSnap.size} total · {customersSnap.size} verified</p>
              </div>
              <Link href="/admin/customers" className="inline-flex items-center gap-1 text-[12px] font-body text-[#999] hover:text-[#0a0a0a] font-semibold transition-colors">
                View all <ArrowRight size={11} />
              </Link>
            </div>
            {recentUsers.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Users size={24} className="text-[#ddd] mx-auto mb-2" />
                <p className="text-[13px] font-body text-[#bbb]">No users yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full font-body min-w-[380px]">
                  <thead>
                    <tr className="border-b border-[#EDE9E3] bg-[#FAF9F6]">
                      {["User", "Provider", "Verified", "Joined"].map((h) => (
                        <th key={h} className="text-left px-4 py-3 text-[10.5px] uppercase tracking-[0.09em] text-[#b5b0a9] font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F1EC]">
                    {recentUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-[#FAF9F6] transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {u.photoURL ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={u.photoURL} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover shrink-0" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#6366f1]/10 flex items-center justify-center shrink-0">
                                <span className="text-[10px] font-bold text-[#6366f1]">
                                  {(u.displayName ?? u.email ?? "?")[0].toUpperCase()}
                                </span>
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-[12px] font-semibold text-[#0a0a0a] truncate max-w-[110px]">
                                {u.displayName ?? <span className="text-[#bbb] font-normal italic">No name</span>}
                              </p>
                              <p className="text-[10.5px] text-[#bbb] truncate max-w-[110px]">{u.email ?? ""}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full"
                            style={{
                              background: u.provider === "google.com" ? "#fef2f2" : "#f0f9ff",
                              color:      u.provider === "google.com" ? "#dc2626"  : "#0369a1",
                            }}>
                            {u.provider === "google.com"
                              ? <><Globe2 size={9} /> Google</>
                              : <><AtSign size={9} /> Email</>
                            }
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {u.emailVerified
                            ? <UserCheck size={14} className="text-emerald-500" />
                            : <UserX    size={14} className="text-[#ddd]" />}
                        </td>
                        <td className="px-4 py-3 text-[#aaa] text-[11.5px] whitespace-nowrap">{formatDate(u.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>

        {/* Bottom row: Quick actions · Messages · Catalog summary */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

          {/* Quick actions */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#EDE9E3]">
              <h2 className="font-heading text-[15px] font-bold text-[#0a0a0a] tracking-tight">Quick Actions</h2>
            </div>
            <div className="p-2">
              {quickActions.map(({ href, label, icon: Icon, color }) => (
                <Link key={href} href={href}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#FAF9F6] transition-colors group">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: color + "15" }}>
                    <Icon size={14} style={{ color }} strokeWidth={2} />
                  </div>
                  <span className="text-[13px] font-body text-[#666] group-hover:text-[#0a0a0a] font-medium transition-colors">{label}</span>
                  <ArrowRight size={11} className="ml-auto text-[#D0CCC6] group-hover:text-[#999] transition-colors" />
                </Link>
              ))}
            </div>
          </div>

          {/* Recent messages */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EDE9E3]">
              <div className="flex items-center gap-2">
                <h2 className="font-heading text-[15px] font-bold text-[#0a0a0a] tracking-tight">Messages</h2>
                {unreadCount > 0 && (
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#203A2B] text-white text-[10px] font-bold">{unreadCount}</span>
                )}
              </div>
              <Link href="/admin/messages" className="inline-flex items-center gap-1 text-[12px] font-body text-[#999] hover:text-[#0a0a0a] font-semibold transition-colors">
                View all <ArrowRight size={11} />
              </Link>
            </div>
            {recentMessages.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <Mail size={22} className="text-[#ddd] mx-auto mb-2" />
                <p className="text-[12px] font-body text-[#bbb]">No messages yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#F4F1EC]">
                {recentMessages.map((msg) => (
                  <Link key={msg.id} href="/admin/messages"
                    className="flex items-start gap-3 px-4 py-3 hover:bg-[#FAF9F6] transition-colors">
                    <div className="mt-0.5 shrink-0">
                      {msg.read
                        ? <Mail size={13} className="text-[#C0BBB3]" />
                        : <Mail size={13} className="text-[#203A2B]" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className={`text-[12px] font-body truncate ${msg.read ? "text-[#888] font-medium" : "text-[#0a0a0a] font-bold"}`}>{msg.name}</p>
                        <span className="text-[10px] font-body text-[#C0BBB3] shrink-0">{formatDate(msg.createdAt)}</span>
                      </div>
                      <p className="text-[11px] font-body text-[#bbb] truncate mt-0.5">{msg.subject}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Catalog summary */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl p-5 shadow-sm">
            <p className="text-[10.5px] font-body font-semibold text-[#b5b0a9] uppercase tracking-[0.09em] mb-4">Catalog Summary</p>
            <div className="flex flex-col gap-3">
              {[
                { label: "Published books",   value: publishedBooks     },
                { label: "Draft books",        value: draftBooks         },
                { label: "Registered users",   value: allUsersSnap.size  },
                { label: "Verified customers", value: customersSnap.size },
                { label: "Total orders",       value: totalOrders        },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between items-center">
                  <span className="text-[12.5px] font-body text-[#999]">{label}</span>
                  <span className="text-[15px] font-heading font-bold text-[#0a0a0a]">{value}</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </AdminShell>
  );
}
