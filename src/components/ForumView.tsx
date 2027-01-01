import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { DEFAULT_FORUM_CATEGORIES } from '../data/defaultSiteExtras';
import type {
  AuthUser,
  ForumCategoryOption,
  ForumTicket,
  ForumTicketDetail,
  ForumTicketStatus,
} from '../types';

interface PendingUpload {
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
}

interface ForumViewProps {
  user: AuthUser | null;
  token: string | null;
  initialPageContext?: string;
  onAdminMagicLogin?: (token: string, user: AuthUser) => void;
}

const CAT_BADGE: Record<string, string> = {
  rose: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
  emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  indigo: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300',
  sky: 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300',
  slate: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
};

const STATUS_BADGE: Record<ForumTicketStatus, { label: string; cls: string }> = {
  open: {
    label: 'Open',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  closed: {
    label: 'Closed',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  },
  permanently_closed: {
    label: 'Permanently Closed',
    cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300',
  },
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ForumView: React.FC<ForumViewProps> = ({
  user,
  token,
  initialPageContext,
  onAdminMagicLogin,
}) => {
  const isAdmin = user?.role === 'admin';
  const [categories, setCategories] = useState<ForumCategoryOption[]>(DEFAULT_FORUM_CATEGORIES);
  const [tickets, setTickets] = useState<ForumTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<ForumTicketDetail | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('issue');
  const [newDescription, setNewDescription] = useState('');
  const [newPageUrl, setNewPageUrl] = useState(initialPageContext || '/');
  const [newAuthorName, setNewAuthorName] = useState(user?.name || '');
  const [newAuthorEmail, setNewAuthorEmail] = useState(user?.email || '');
  const [newAttachments, setNewAttachments] = useState<PendingUpload[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [replySuggestion, setReplySuggestion] = useState('');
  const [replyAuthorName, setReplyAuthorName] = useState(user?.name || '');
  const [replyAttachments, setReplyAttachments] = useState<PendingUpload[]>([]);
  const [postingReply, setPostingReply] = useState(false);

  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const magicAttemptedRef = useRef(false);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, [token]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/forum/categories');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.categories) && json.categories.length > 0) {
          setCategories(json.categories);
          setNewCategory((prev) =>
            json.categories.some((c: ForumCategoryOption) => c.id === prev)
              ? prev
              : json.categories[0].id
          );
        }
      }
    } catch {
      // keep defaults
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/forum/tickets?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setTickets(Array.isArray(json.tickets) ? json.tickets : []);
      }
    } catch {
      setNotice({ kind: 'err', text: 'Failed to load forum tickets.' });
    } finally {
      setLoadingList(false);
    }
  }, [categoryFilter, statusFilter, searchQuery]);

  const openTicket = useCallback(async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/forum/tickets/${encodeURIComponent(id)}`);
      if (res.ok) {
        const json = await res.json();
        setSelectedTicket(json.ticket);
      } else {
        setNotice({ kind: 'err', text: 'Ticket could not be found.' });
      }
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (user?.name) {
      setNewAuthorName((p) => p || user.name);
      setReplyAuthorName((p) => p || user.name);
    }
    if (user?.email) {
      setNewAuthorEmail((p) => p || user.email);
    }
  }, [user]);

  // Handle ?ticket=<id>&adminToken=<token> one-time magic reply link from email
  useEffect(() => {
    if (magicAttemptedRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ticketId = params.get('ticket');
    const adminToken = params.get('adminToken');
    const fromPage = params.get('from');
    const wantNew = params.get('new');

    if (fromPage) setNewPageUrl(fromPage);
    if (wantNew === '1') setCreateOpen(true);

    if (adminToken) {
      magicAttemptedRef.current = true;
      void (async () => {
        try {
          const res = await fetch('/api/forum/admin-magic-login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: adminToken }),
          });
          const json = await res.json();
          if (res.ok && json.ok) {
            onAdminMagicLogin?.(json.token, json.user);
            setNotice({
              kind: 'ok',
              text: 'Signed in as Administrator via one-time email reply link.',
            });
            await openTicket(json.ticketId || ticketId || '');
          } else {
            setNotice({
              kind: 'err',
              text: json.error || 'This admin reply link is invalid or already used.',
            });
            if (ticketId) await openTicket(ticketId);
          }
        } catch {
          setNotice({ kind: 'err', text: 'Could not verify the admin reply link.' });
        } finally {
          // Strip secret token from URL bar
          params.delete('adminToken');
          const qs = params.toString();
          window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
        }
      })();
      return;
    }

    if (ticketId) {
      magicAttemptedRef.current = true;
      void openTicket(ticketId);
    }
  }, [onAdminMagicLogin, openTicket]);

  const handleFilePick = async (
    files: FileList | null,
    target: 'new' | 'reply'
  ) => {
    if (!files || files.length === 0) return;
    setNotice(null);
    const nextItems: PendingUpload[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      if (file.size > 5 * 1024 * 1024) {
        setNotice({ kind: 'err', text: `"${file.name}" exceeds the 5 MB limit.` });
        continue;
      }
      const base64Data = await fileToBase64(file);
      nextItems.push({ name: file.name, mimeType: file.type, size: file.size, base64Data });
    }
    if (target === 'new') {
      setNewAttachments((prev) => [...prev, ...nextItems].slice(0, 4));
    } else {
      setReplyAttachments((prev) => [...prev, ...nextItems].slice(0, 4));
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/forum/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          description: newDescription,
          pageUrl: newPageUrl,
          authorName: newAuthorName,
          authorEmail: newAuthorEmail,
          attachments: newAttachments.map(({ name, mimeType, base64Data }) => ({
            name,
            mimeType,
            base64Data,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ kind: 'err', text: json.error || 'Could not submit ticket.' });
      } else {
        setCreateOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewAttachments([]);
        setSelectedTicket(json.ticket);
        setNotice({
          kind: 'ok',
          text: `Ticket ${json.ticket.ticketNumber} submitted! Attachments passed security scan and admin has been notified.`,
        });
        await loadTickets();
      }
    } catch {
      setNotice({ kind: 'err', text: 'Network error while submitting ticket.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    setNotice(null);
    setPostingReply(true);
    try {
      const res = await fetch(`/api/forum/tickets/${encodeURIComponent(selectedTicket.id)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          authorName: replyAuthorName,
          authorEmail: user?.email,
          message: replyText,
          suggestion: replySuggestion,
          attachments: replyAttachments.map(({ name, mimeType, base64Data }) => ({
            name,
            mimeType,
            base64Data,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ kind: 'err', text: json.error || 'Could not post reply.' });
      } else {
        setSelectedTicket(json.ticket);
        setReplyText('');
        setReplySuggestion('');
        setReplyAttachments([]);
        await loadTickets();
      }
    } catch {
      setNotice({ kind: 'err', text: 'Network error while posting reply.' });
    } finally {
      setPostingReply(false);
    }
  };

  const handleStatusChange = async (nextStatus: ForumTicketStatus) => {
    if (!selectedTicket) return;
    setNotice(null);
    const res = await fetch(`/api/forum/tickets/${encodeURIComponent(selectedTicket.id)}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ kind: 'err', text: json.error || 'Could not update ticket status.' });
    } else {
      setSelectedTicket(json.ticket);
      setNotice({ kind: 'ok', text: `Ticket status updated to ${STATUS_BADGE[nextStatus].label}.` });
      await loadTickets();
    }
  };

  const getCategoryMeta = (id: string) =>
    categories.find((c) => c.id === id) || { id, label: id, description: '', color: 'slate' as const };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            Community Forum &amp; Tickets
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Report issues, request features, attach screenshots (virus-scanned automatically), and discuss updates openly.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedTicket(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Raise New Ticket
        </button>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs font-semibold border ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create Ticket Form */}
      {createOpen && (
        <form
          onSubmit={handleCreateTicket}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Raise a Ticket / Suggestion
            </h2>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Ticket Title *
              </label>
              <input
                required
                minLength={3}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Export button not working on mobile"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Your Name
              </label>
              <input
                value={newAuthorName}
                onChange={(e) => setNewAuthorName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Your Email (optional)
              </label>
              <input
                type="email"
                value={newAuthorEmail}
                onChange={(e) => setNewAuthorEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Details &amp; What Should Change *
            </label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Describe the issue, steps to reproduce, or feature change you want..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:border-rose-400">
              <Paperclip className="w-4 h-4 text-rose-600" />
              Attach Screenshot / File (Auto-scanned, max 5 MB)
              <input
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.docx,.txt,.csv"
                className="sr-only"
                onChange={(e) => void handleFilePick(e.target.files, 'new')}
              />
            </label>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" /> Virus &amp; script scan active
            </span>
          </div>

          {newAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {newAttachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                >
                  <span className="truncate max-w-[160px] font-medium">{att.name}</span>
                  <span className="text-[10px] text-slate-500">{formatBytes(att.size)}</span>
                  <button
                    type="button"
                    onClick={() => setNewAttachments((p) => p.filter((_, i) => i !== idx))}
                    className="text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Submit Ticket
            </button>
          </div>
        </form>
      )}

      {/* Selected Ticket Thread */}
      {selectedTicket ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedTicket(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to all tickets
          </button>

          {loadingDetail ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading ticket...</div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="font-mono text-slate-500">{selectedTicket.ticketNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full ${CAT_BADGE[getCategoryMeta(selectedTicket.category).color]}`}>
                      {getCategoryMeta(selectedTicket.category).label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full ${STATUS_BADGE[selectedTicket.status].cls}`}>
                      {STATUS_BADGE[selectedTicket.status].label}
                    </span>
                    {selectedTicket.pinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                        <Pin className="w-3 h-3" /> Pinned
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                    {selectedTicket.title}
                  </h2>
                  <div className="text-xs text-slate-500">
                    Posted by <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedTicket.authorName}</span>
                    {selectedTicket.authorRole === 'admin' && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">ADMIN</span>
                    )}{' '}
                    · {new Date(selectedTicket.createdAt).toLocaleString()}
                    {selectedTicket.pageUrl ? ` · Page: ${selectedTicket.pageUrl}` : ''}
                  </div>
                </div>

                {/* Status controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedTicket.status !== 'open' && (isAdmin || (selectedTicket.status === 'closed' && user?.id && user.id === selectedTicket.authorUserId)) && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange('open')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Reopen
                    </button>
                  )}
                  {selectedTicket.status === 'open' && (isAdmin || (user?.id && user.id === selectedTicket.authorUserId)) && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange('closed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Close
                    </button>
                  )}
                  {isAdmin && selectedTicket.status !== 'permanently_closed' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange('permanently_closed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Permanent Close
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-4">
                {selectedTicket.description}
              </p>

              {selectedTicket.attachments.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Scanned Attachments
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedTicket.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.downloadUrl}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-emerald-400"
                      >
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="truncate max-w-[180px]">{att.name}</span>
                        <span className="text-[10px] text-slate-500">{formatBytes(att.size)}</span>
                        <Download className="w-3.5 h-3.5 text-slate-400" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Replies */}
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-rose-600" />
                  Replies &amp; Suggestions ({selectedTicket.replies.length})
                </h3>
                {selectedTicket.replies.length === 0 ? (
                  <p className="text-xs text-slate-500">No replies yet. Be the first to respond or suggest a change.</p>
                ) : (
                  <div className="space-y-3">
                    {selectedTicket.replies.map((rep) => (
                      <div
                        key={rep.id}
                        className={`rounded-xl p-3.5 border space-y-2 ${
                          rep.authorRole === 'admin'
                            ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {rep.authorName}
                            {rep.authorRole === 'admin' && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold">ADMIN</span>
                            )}
                          </span>
                          <span>{new Date(rep.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                          {rep.message}
                        </p>
                        {rep.suggestion && (
                          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
                            <strong>Suggested change:</strong> {rep.suggestion}
                          </div>
                        )}
                        {rep.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {rep.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={att.downloadUrl}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                {att.name}
                                <Download className="w-3 h-3 text-slate-400" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Reply Composer */}
                {(selectedTicket.status === 'permanently_closed' && !isAdmin) ? (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    This ticket is permanently closed. Only an administrator can reopen or reply.
                  </div>
                ) : (selectedTicket.status === 'closed' && !isAdmin) ? (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    This ticket is closed. Reopen it to post another reply.
                  </div>
                ) : (
                  <form onSubmit={handlePostReply} className="space-y-3 pt-2">
                    {!user && (
                      <input
                        value={replyAuthorName}
                        onChange={(e) => setReplyAuthorName(e.target.value)}
                        placeholder="Your name"
                        className="w-full sm:w-64 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                    )}
                    <textarea
                      required
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write a helpful reply or update..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                    />
                    <input
                      value={replySuggestion}
                      onChange={(e) => setReplySuggestion(e.target.value)}
                      placeholder="Optional: concise change suggestion"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer">
                        <Paperclip className="w-3.5 h-3.5 text-rose-600" /> Attach file
                        <input
                          type="file"
                          multiple
                          accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.docx,.txt,.csv"
                          className="sr-only"
                          onChange={(e) => void handleFilePick(e.target.files, 'reply')}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={postingReply}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {postingReply ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        Post Reply
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Filter & List */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tickets by ID, title, keyword, or page..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="permanently_closed">Permanently Closed</option>
            </select>
          </div>

          {loadingList ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading tickets...</div>
          ) : tickets.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No tickets match your filter.
              </p>
              <p className="text-xs text-slate-500">
                Raise a new ticket to report an issue or suggest an improvement.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tickets.map((t) => {
                const cat = getCategoryMeta(t.category);
                const st = STATUS_BADGE[t.status];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void openTicket(t.id)}
                    className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-700 p-4 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                        <span className="font-mono text-slate-500">{t.ticketNumber}</span>
                        <span className={`px-2 py-0.5 rounded-full ${CAT_BADGE[cat.color]}`}>{cat.label}</span>
                        <span className={`px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                        {t.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                            <Pin className="w-2.5 h-2.5" /> Pinned
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-3">
                        {t.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="w-3 h-3" /> {t.attachments.length}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" /> {t.repliesCount}
                        </span>
                      </div>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {t.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {t.description}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
