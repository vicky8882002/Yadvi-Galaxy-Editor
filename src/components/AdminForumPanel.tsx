import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { DEFAULT_FORUM_CATEGORIES } from '../data/defaultSiteExtras';
import type {
  ForumCategoryOption,
  ForumTicket,
  ForumTicketDetail,
  ForumTicketStatus,
} from '../types';

interface AdminForumPanelProps {
  token: string;
}

export const AdminForumPanel: React.FC<AdminForumPanelProps> = ({ token }) => {
  const [tickets, setTickets] = useState<ForumTicket[]>([]);
  const [categories, setCategories] = useState<ForumCategoryOption[]>(DEFAULT_FORUM_CATEGORIES);
  const [selected, setSelected] = useState<ForumTicketDetail | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [reply, setReply] = useState('');
  const [newCatLabel, setNewCatLabel] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const loadAll = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (catFilter !== 'all') params.set('category', catFilter);
    if (search.trim()) params.set('q', search.trim());

    const [tRes, cRes] = await Promise.all([
      fetch(`/api/forum/tickets?${params.toString()}`),
      fetch('/api/forum/categories'),
    ]);
    if (tRes.ok) {
      const tj = await tRes.json();
      setTickets(Array.isArray(tj.tickets) ? tj.tickets : []);
    }
    if (cRes.ok) {
      const cj = await cRes.json();
      if (Array.isArray(cj.categories) && cj.categories.length > 0) setCategories(cj.categories);
    }
  }, [statusFilter, catFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openDetail = async (id: string) => {
    const res = await fetch(`/api/forum/tickets/${encodeURIComponent(id)}`);
    if (res.ok) {
      const j = await res.json();
      setSelected(j.ticket);
    }
  };

  const updateStatus = async (id: string, status: ForumTicketStatus) => {
    const res = await fetch(`/api/forum/tickets/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const j = await res.json();
      setSelected(j.ticket);
      setNotice(`Ticket updated to ${status.replace('_', ' ')}.`);
      await loadAll();
    }
  };

  const togglePin = async (id: string) => {
    const res = await fetch(`/api/admin/forum/tickets/${encodeURIComponent(id)}/pin`, {
      method: 'POST',
      headers: authHeaders,
    });
    if (res.ok) {
      const j = await res.json();
      setSelected(j.ticket);
      await loadAll();
    }
  };

  const deleteTicket = async (id: string) => {
    const res = await fetch(`/api/admin/forum/tickets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    if (res.ok) {
      if (selected?.id === id) setSelected(null);
      setNotice('Ticket deleted.');
      await loadAll();
    }
  };

  const sendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    const res = await fetch(`/api/forum/tickets/${encodeURIComponent(selected.id)}/reply`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ message: reply }),
    });
    if (res.ok) {
      const j = await res.json();
      setSelected(j.ticket);
      setReply('');
      setNotice('Admin reply posted.');
      await loadAll();
    }
  };

  const saveCategories = async (nextCats: ForumCategoryOption[]) => {
    const res = await fetch('/api/admin/forum/categories', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ categories: nextCats }),
    });
    if (res.ok) {
      const j = await res.json();
      setCategories(j.categories);
      setNotice('Forum categories saved.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
          Forum &amp; Support Tickets Administration
        </h2>
        <p className="text-xs text-slate-500">
          Manage tickets, permanently close or reopen threads, pin announcements, inspect virus-scanned attachments, and customize categories.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Search & filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tickets..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="permanently_closed">Permanently Closed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Ticket list */}
        <div className="lg:col-span-5 space-y-2 max-h-[520px] overflow-y-auto">
          {tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void openDetail(t.id)}
              className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                selected?.id === t.id
                  ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                <span className="font-mono">{t.ticketNumber} · {t.category}</span>
                <span className="uppercase">{t.status.replace('_', ' ')}</span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                {t.pinned ? '📌 ' : ''}
                {t.title}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center justify-between">
                <span>{t.authorName}</span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3 h-3" /> {t.repliesCount}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Moderation pane */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          {!selected ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              Select a ticket on the left to reply, inspect scanned attachments, pin, close, or permanently lock it.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {selected.ticketNumber} · {selected.pageUrl || '/'}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selected.title}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void togglePin(selected.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                  >
                    <Pin className="w-3 h-3" /> {selected.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  {selected.status !== 'open' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(selected.id, 'open')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Unlock className="w-3 h-3" /> Reopen
                    </button>
                  )}
                  {selected.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(selected.id, 'closed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Close
                    </button>
                  )}
                  {selected.status !== 'permanently_closed' && (
                    <button
                      type="button"
                      onClick={() => void updateStatus(selected.id, 'permanently_closed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Lock className="w-3 h-3" /> Perm Close
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteTicket(selected.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {selected.description}
              </p>

              {selected.attachments.length > 0 && (
                <div className="space-y-1.5">
                  {selected.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.downloadUrl}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 text-[11px]"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {att.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        SHA256: {att.sha256.slice(0, 12)}… · Clean
                      </span>
                    </a>
                  ))}
                </div>
              )}

              <div className="space-y-2 max-h-[180px] overflow-y-auto border-t border-slate-100 dark:border-slate-800 pt-3">
                {selected.replies.map((r) => (
                  <div key={r.id} className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 text-xs">
                    <div className="font-bold text-[11px]">{r.authorName} ({r.authorRole})</div>
                    <div className="text-slate-700 dark:text-slate-300">{r.message}</div>
                  </div>
                ))}
              </div>

              <form onSubmit={sendAdminReply} className="flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Write official admin reply..."
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Reply
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Categories Editor */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Ticket Categories
        </h3>
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
            >
              {cat.label}
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => void saveCategories(categories.filter((c) => c.id !== cat.id))}
                  className="text-rose-600 cursor-pointer"
                  aria-label={`Remove ${cat.label}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        <div className="flex gap-2 max-w-sm">
          <input
            value={newCatLabel}
            onChange={(e) => setNewCatLabel(e.target.value)}
            placeholder="New category name"
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              const label = newCatLabel.trim();
              if (!label) return;
              const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
              setNewCatLabel('');
              void saveCategories([...categories, { id, label, description: '', color: 'indigo' }]);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>
    </div>
  );
};
