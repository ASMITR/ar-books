"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Mail, MailOpen, Trash2, RefreshCw } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { ContactMessage } from "@/types";

export default function AdminMessagesPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading]   = useState(true);
  const [selected, setSelected] = useState<ContactMessage | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/admin/messages");
    if (res.ok) setMessages(await res.json());
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function markRead(id: string) {
    await fetch(`/api/admin/messages/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read: true }) });
    setMessages((prev) => prev.map((m) => m.id === id ? { ...m, read: true } : m));
    setSelected((prev) => prev?.id === id ? { ...prev, read: true } : prev);
  }

  async function deleteMsg(id: string) {
    await fetch(`/api/admin/messages/${id}`, { method: "DELETE" });
    setMessages((prev) => prev.filter((m) => m.id !== id));
    if (selected?.id === id) setSelected(null);
  }

  function open(msg: ContactMessage) {
    setSelected(msg);
    if (!msg.read) markRead(msg.id);
  }

  const unread = messages.filter((m) => !m.read).length;

  return (
    <AdminShell
      title="Messages"
      subtitle={unread > 0 ? `${unread} unread` : "All caught up"}
      action={
        <button onClick={load} className="inline-flex items-center gap-1.5 text-[12px] font-body text-[#999] hover:text-[#0a0a0a] font-semibold transition-colors">
          <RefreshCw size={12} /> Refresh
        </button>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#bbb] text-[13px] font-body">Loading…</div>
      ) : messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Mail size={32} className="text-[#ddd]" />
          <p className="text-[13px] font-body text-[#bbb]">No messages yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">

          {/* List */}
          <div className="bg-white border border-[#E8E4DE] rounded-2xl overflow-hidden shadow-sm divide-y divide-[#F4F1EC]">
            {messages.map((msg) => (
              <button
                key={msg.id}
                onClick={() => open(msg)}
                className={`w-full text-left px-4 py-3.5 hover:bg-[#FAF9F6] transition-colors flex items-start gap-3 ${selected?.id === msg.id ? "bg-[#FAF9F6]" : ""}`}
              >
                <div className="mt-0.5 shrink-0">
                  {msg.read
                    ? <MailOpen size={14} className="text-[#C0BBB3]" />
                    : <Mail size={14} className="text-[#203A2B]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-[12.5px] font-body truncate ${msg.read ? "text-[#888] font-medium" : "text-[#0a0a0a] font-bold"}`}>
                      {msg.name}
                    </p>
                    <span className="text-[10.5px] font-body text-[#C0BBB3] shrink-0">{formatDate(msg.createdAt)}</span>
                  </div>
                  <p className={`text-[11.5px] font-body truncate mt-0.5 ${msg.read ? "text-[#bbb]" : "text-[#555]"}`}>{msg.subject}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Detail */}
          {selected ? (
            <div className="bg-white border border-[#E8E4DE] rounded-2xl shadow-sm overflow-hidden">
              <div className="flex items-start justify-between px-6 py-4 border-b border-[#EDE9E3]">
                <div>
                  <h2 className="font-heading text-[16px] font-bold text-[#0a0a0a]">{selected.subject}</h2>
                  <p className="text-[12px] font-body text-[#888] mt-0.5">
                    {selected.name} &middot; <a href={`mailto:${selected.email}`} className="text-[#203A2B] hover:underline">{selected.email}</a>
                  </p>
                  <p className="text-[11px] font-body text-[#C0BBB3] mt-0.5">{formatDate(selected.createdAt)}</p>
                </div>
                <button
                  onClick={() => deleteMsg(selected.id)}
                  className="shrink-0 w-8 h-8 flex items-center justify-center rounded-xl text-[#C0BBB3] hover:text-red-500 hover:bg-red-50 transition-all"
                  title="Delete"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <div className="px-6 py-5">
                <p className="font-body text-[13.5px] text-[#333] leading-relaxed whitespace-pre-wrap">{selected.message}</p>
              </div>
              <div className="px-6 py-4 border-t border-[#EDE9E3]">
                <a
                  href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.subject}`)}&body=${encodeURIComponent(`\n\n---\nOriginal message from ${selected.name}:\n${selected.message}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 bg-[#0D1F17] text-white font-body text-[11.5px] font-bold uppercase tracking-[0.1em] px-5 py-2.5 rounded-xl hover:bg-[#203A2B] transition-colors"
                >
                  Reply via Email
                </a>
              </div>
            </div>
          ) : (
            <div className="hidden lg:flex items-center justify-center bg-white border border-[#E8E4DE] rounded-2xl shadow-sm py-20">
              <p className="text-[13px] font-body text-[#C0BBB3]">Select a message to read</p>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
