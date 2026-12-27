import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Database,
  Download,
  Eye,
  GitMerge,
  HardDrive,
  HeartPulse,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  AlertTriangle,
  Clock,
  Activity,
} from 'lucide-react';
import type { SiteConfig } from '../types';

type BackupReason = 'auto_24h' | 'manual' | 'pre_restore' | 'pre_upgrade' | 'failover' | 'uploaded';
type RestoreMode = 'replace' | 'merge' | 'append_new';
type InsertPosition = 'start' | 'middle' | 'end';

interface BackupTableDef {
  key: string;
  label: string;
  kind: 'object' | 'array';
  currentCount: number;
}

interface BackupSummary {
  id: string;
  label: string;
  reason: BackupReason;
  createdAt: number;
  expiresAt: number;
  sizeBytes: number;
  totalRecords: number;
  tableCounts: Record<string, number>;
}

interface TableDiffPreview {
  table: string;
  label: string;
  kind: 'object' | 'array';
  currentCount: number;
  backupCount: number;
  addedCount: number;
  updatedCount: number;
  removedCount: number;
  sampleAdded: string[];
  sampleUpdated: string[];
}

interface FailoverTargetHealth {
  targetId: string;
  status: 'healthy' | 'degraded' | 'down' | 'syncing' | 'unknown';
  consecutiveFailures: number;
  lastCheckedAt: number | null;
  lastLatencyMs: number | null;
  lastError: string;
  downSince: number | null;
  needsResync: boolean;
  lastResyncedAt: number | null;
}

interface FailoverTarget {
  id: string;
  label: string;
  type: string;
  enabled?: boolean;
  host?: string;
  database?: string;
  health: FailoverTargetHealth;
}

interface FailoverEventLog {
  id: string;
  timestamp: number;
  severity: 'info' | 'warn' | 'critical' | 'ok';
  message: string;
  fromTargetId?: string;
  toTargetId?: string;
}

interface FailoverStatusResponse {
  enabled: boolean;
  primaryTargetId: string;
  activeTargetId: string;
  standbyOrder: string[];
  failureThreshold: number;
  autoFailback: boolean;
  checkIntervalSeconds: number;
  lastAutoBackupAt: number | null;
  targets: FailoverTarget[];
  events: FailoverEventLog[];
  updatedAt: number;
}

interface AdminBackupRestoreFailoverPanelProps {
  token: string;
  onConfigRestored?: (next: SiteConfig) => void;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

function formatBytesShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function daysRemaining(expiresAt: number): number {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

function reasonBadge(reason: BackupReason): { label: string; className: string } {
  switch (reason) {
    case 'auto_24h':
      return {
        label: 'Auto 24h',
        className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800',
      };
    case 'pre_restore':
      return {
        label: 'Pre-Restore Safety',
        className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
    case 'pre_upgrade':
      return {
        label: 'Pre-Upgrade',
        className: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800',
      };
    case 'failover':
      return {
        label: 'Failover Safety',
        className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      };
    case 'uploaded':
      return {
        label: 'Uploaded',
        className: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800',
      };
    default:
      return {
        label: 'Manual',
        className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      };
  }
}

function healthBadge(status: FailoverTargetHealth['status']): { label: string; className: string } {
  switch (status) {
    case 'healthy':
      return {
        label: 'Healthy',
        className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      };
    case 'degraded':
      return {
        label: 'Degraded',
        className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
    case 'down':
      return {
        label: 'Down',
        className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      };
    case 'syncing':
      return {
        label: 'Syncing...',
        className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800',
      };
    default:
      return {
        label: 'Not Checked',
        className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      };
  }
}

export const AdminBackupRestoreFailoverPanel: React.FC<AdminBackupRestoreFailoverPanelProps> = ({
  token,
  onConfigRestored,
  onNotify,
}) => {
  const onNotifyRef = useRef(onNotify);
  const onConfigRestoredRef = useRef(onConfigRestored);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);
  useEffect(() => {
    onConfigRestoredRef.current = onConfigRestored;
  }, [onConfigRestored]);

  const [tab, setTab] = useState<'backups' | 'failover'>('backups');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Backup state
  const [retentionDays, setRetentionDays] = useState(30);
  const [lastAutoBackupAt, setLastAutoBackupAt] = useState<number | null>(null);
  const [tables, setTables] = useState<BackupTableDef[]>([]);
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [manualLabel, setManualLabel] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore wizard state
  const [restoreTarget, setRestoreTarget] = useState<BackupSummary | null>(null);
  const [restoreScope, setRestoreScope] = useState<string>('whole');
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [insertPosition, setInsertPosition] = useState<InsertPosition>('end');
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffPreview, setDiffPreview] = useState<TableDiffPreview[] | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [lastRestoreResult, setLastRestoreResult] = useState<string | null>(null);

  // Failover state
  const [failover, setFailover] = useState<FailoverStatusResponse | null>(null);
  const [foEnabled, setFoEnabled] = useState(false);
  const [foPrimaryId, setFoPrimaryId] = useState('local');
  const [foStandbyOrder, setFoStandbyOrder] = useState<string[]>(['local']);
  const [foThreshold, setFoThreshold] = useState(2);
  const [foIntervalSec, setFoIntervalSec] = useState(60);
  const [foAutoFailback, setFoAutoFailback] = useState(false);
  const [resyncingId, setResyncingId] = useState<string | null>(null);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, {
        ...init,
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
    },
    [token]
  );

  const hydrateFailoverDraft = (data: FailoverStatusResponse) => {
    setFailover(data);
    setFoEnabled(Boolean(data.enabled));
    setFoPrimaryId(data.primaryTargetId || 'local');
    setFoStandbyOrder(Array.isArray(data.standbyOrder) ? data.standbyOrder : ['local']);
    setFoThreshold(data.failureThreshold || 2);
    setFoIntervalSec(data.checkIntervalSeconds || 60);
    setFoAutoFailback(Boolean(data.autoFailback));
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bkRes, foRes] = await Promise.all([
        authFetch('/api/admin/backups'),
        authFetch('/api/admin/failover/status'),
      ]);
      if (!bkRes.ok) {
        const err = await bkRes.json().catch(() => ({}));
        throw new Error(err?.error || 'Could not load backup archive.');
      }
      const bkData = await bkRes.json();
      setRetentionDays(Number(bkData?.retentionDays) || 30);
      setLastAutoBackupAt(bkData?.lastAutoBackupAt || null);
      setTables(Array.isArray(bkData?.tables) ? bkData.tables : []);
      setBackups(Array.isArray(bkData?.backups) ? bkData.backups : []);

      if (foRes.ok) {
        const foData = (await foRes.json()) as FailoverStatusResponse;
        hydrateFailoverDraft(foData);
      }
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Failed to load backup & failover status.', 'err');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Clear preview diff whenever scope/mode changes
  useEffect(() => {
    setDiffPreview(null);
  }, [restoreScope, restoreMode, restoreTarget?.id]);

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/admin/backups/create', {
        method: 'POST',
        body: JSON.stringify({ label: manualLabel.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Backup creation failed.');
      setBackups(Array.isArray(data?.backups) ? data.backups : []);
      setManualLabel('');
      onNotifyRef.current?.(`Created 30-day backup snapshot: ${data?.summary?.label || data?.summary?.id}.`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Backup creation failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const downloadAuthenticated = async (url: string, fallbackName: string) => {
    const res = await authFetch(url);
    if (!res.ok) throw new Error('Could not download backup file.');
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || fallbackName;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
    return filename;
  };

  const handleDownloadWholeStore = async (format: 'json' | 'csv') => {
    setBusy(true);
    try {
      const fn = await downloadAuthenticated(
        `/api/admin/backups/export.${format}`,
        `whole-store-backup.${format}`
      );
      onNotifyRef.current?.(`Downloaded ${fn} (passwords excluded).`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Export failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = async (bk: BackupSummary, format: 'json' | 'csv' = 'json') => {
    try {
      const endpoint =
        format === 'csv'
          ? `/api/admin/backups/${encodeURIComponent(bk.id)}/download-csv`
          : `/api/admin/backups/${encodeURIComponent(bk.id)}/download`;
      const fn = await downloadAuthenticated(endpoint, `${bk.id}.${format}`);
      onNotifyRef.current?.(`Downloaded ${fn}`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Download failed.', 'err');
    }
  };

  const handleDeleteBackup = async (id: string) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/admin/backups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not delete backup.');
      setBackups(Array.isArray(data?.backups) ? data.backups : []);
      setConfirmDeleteId(null);
      if (restoreTarget?.id === id) setRestoreTarget(null);
      onNotifyRef.current?.(`Deleted backup ${id}.`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Delete failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const isCsv =
        file.name.toLowerCase().endsWith('.csv') ||
        (file.type.includes('csv') && !text.trimStart().startsWith('{'));

      let res: Response;
      if (isCsv) {
        res = await authFetch('/api/admin/backups/upload-csv', {
          method: 'POST',
          body: JSON.stringify({
            label: `Uploaded CSV: ${file.name}`,
            csv: text,
          }),
        });
      } else {
        const parsed = JSON.parse(text);
        const tablesPayload =
          parsed && typeof parsed === 'object' && parsed.tables && typeof parsed.tables === 'object'
            ? parsed.tables
            : parsed && typeof parsed === 'object'
              ? parsed
              : null;
        if (!tablesPayload) {
          throw new Error('Invalid JSON backup file.');
        }
        res = await authFetch('/api/admin/backups/upload', {
          method: 'POST',
          body: JSON.stringify({
            label: parsed?.label || `Uploaded: ${file.name}`,
            tables: tablesPayload,
          }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Upload failed.');
      setBackups(Array.isArray(data?.backups) ? data.backups : []);
      onNotifyRef.current?.(
        `Loaded "${data?.summary?.label}" — choose Whole Store or a specific table to restore.`,
        'ok'
      );
      if (data?.summary) {
        openRestoreWizard(data.summary as BackupSummary);
      }
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Invalid JSON or CSV backup file.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const openRestoreWizard = (bk: BackupSummary) => {
    setRestoreTarget(bk);
    setRestoreScope('whole');
    setRestoreMode('merge');
    setInsertPosition('end');
    setDiffPreview(null);
  };

  const handlePreviewDiff = async () => {
    if (!restoreTarget) return;
    setDiffLoading(true);
    try {
      const res = await authFetch('/api/admin/backups/preview', {
        method: 'POST',
        body: JSON.stringify({
          backupId: restoreTarget.id,
          scope: restoreScope,
          mode: restoreMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not compute diff preview.');
      setDiffPreview(Array.isArray(data?.diff) ? data.diff : []);
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Diff preview failed.', 'err');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoreBusy(true);
    try {
      const res = await authFetch('/api/admin/backups/restore', {
        method: 'POST',
        body: JSON.stringify({
          backupId: restoreTarget.id,
          scope: restoreScope,
          mode: restoreMode,
          insertPosition,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Restore failed.');
      setBackups(Array.isArray(data?.backups) ? data.backups : []);
      if (data?.config && onConfigRestoredRef.current) {
        onConfigRestoredRef.current(data.config);
      }
      const scopeLabel =
        restoreScope === 'whole'
          ? 'whole database'
          : tables.find((t) => t.key === restoreScope)?.label || restoreScope;
      const modeLabel =
        restoreMode === 'replace'
          ? 'Replaced'
          : restoreMode === 'append_new'
            ? `Added as new records (${insertPosition})`
            : 'Merged';
      const msg = `${modeLabel} "${scopeLabel}" from ${restoreTarget.id}. Auto safety backup saved: ${data.safetyBackupId}`;
      setLastRestoreResult(msg);
      onNotifyRef.current?.(msg, 'ok');
      setRestoreTarget(null);
      void loadAll();
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Restore failed.', 'err');
    } finally {
      setRestoreBusy(false);
    }
  };

  // Failover actions
  const moveStandby = (idx: number, dir: -1 | 1) => {
    setFoStandbyOrder((prev) => {
      const next = [...prev];
      const swap = idx + dir;
      if (swap < 0 || swap >= next.length) return prev;
      [next[idx], next[swap]] = [next[swap], next[idx]];
      return next;
    });
  };

  const handleSaveFailoverConfig = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/admin/failover/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: foEnabled,
          primaryTargetId: foPrimaryId,
          standbyOrder: foStandbyOrder,
          failureThreshold: foThreshold,
          checkIntervalSeconds: foIntervalSec,
          autoFailback: foAutoFailback,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not save failover policy.');
      hydrateFailoverDraft(data as FailoverStatusResponse);
      onNotifyRef.current?.('Auto-failover policy saved.', 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Save failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckHealthNow = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/admin/failover/check-now', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Health check failed.');
      hydrateFailoverDraft(data as FailoverStatusResponse);
      onNotifyRef.current?.('Database health check completed.', 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Health check failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleManualSwitch = async (targetId: string) => {
    setBusy(true);
    try {
      const res = await authFetch('/api/admin/failover/switch', {
        method: 'POST',
        body: JSON.stringify({ targetId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Switch failed.');
      hydrateFailoverDraft(data as FailoverStatusResponse);
      onNotifyRef.current?.(`Active database switched to "${targetId}". Safety backup created.`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Switch failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleResyncTarget = async (targetId: string) => {
    setResyncingId(targetId);
    try {
      const res = await authFetch(`/api/admin/failover/resync/${encodeURIComponent(targetId)}`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Resync failed.');
      hydrateFailoverDraft(data as FailoverStatusResponse);
      onNotifyRef.current?.(`Resynced latest data to "${targetId}".`, 'ok');
    } catch (err: any) {
      onNotifyRef.current?.(err?.message || 'Resync failed.', 'err');
    } finally {
      setResyncingId(null);
    }
  };

  const targetById = (id: string) => failover?.targets.find((t) => t.id === id);
  const activeTarget = failover ? targetById(failover.activeTargetId) : undefined;
  const activeHealth = activeTarget?.health;

  return (
    <div className="space-y-6 text-xs">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
          <button
            type="button"
            onClick={() => setTab('backups')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
              tab === 'backups'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            30-Day Backup Store &amp; Restore
            <span className="ml-1 px-1.5 py-0.5 rounded bg-black/15 text-[10px] tabular-nums">
              {backups.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('failover')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
              tab === 'failover'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <HeartPulse className="w-3.5 h-3.5" />
            Auto-Failover &amp; Recovery Sync
            {failover?.enabled && (
              <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-[10px]">
                ON
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading || busy}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Reload Archive &amp; Status
        </button>
      </div>

      {lastRestoreResult && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start justify-between gap-3 text-emerald-800 dark:text-emerald-200">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{lastRestoreResult}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastRestoreResult(null)}
            className="text-emerald-700 dark:text-emerald-300 hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: 30-DAY BACKUP STORE & RESTORE ==================== */}
      {tab === 'backups' && (
        <div className="space-y-5">
          {/* Overview banner & create controls */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  {retentionDays}-Day Rolling Backup Store
                </h2>
                <p className="text-slate-500 mt-0.5 max-w-2xl">
                  Snapshots are created automatically every 24 hours and retained for {retentionDays} days before older archives auto-delete. Every restore automatically takes a Pre-Restore Safety Backup first.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadWholeStore('json')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  Download Whole Store (.JSON)
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadWholeStore('csv')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  Download Whole Store (.CSV)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Clock className="w-3.5 h-3.5" />
              <span>
                Last auto backup:{' '}
                <strong className="text-slate-700 dark:text-slate-300">
                  {lastAutoBackupAt ? new Date(lastAutoBackupAt).toLocaleString() : 'Scheduled (pending)'}
                </strong>
                {' · '}Whole-store exports automatically exclude user passwords &amp; secret tokens.
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Stored Snapshots</div>
                <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {backups.length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Protected Tables</div>
                <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {tables.length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] text-slate-500">Archive Disk Size</div>
                <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {formatBytesShort(backups.reduce((sum, b) => sum + (b.sizeBytes || 0), 0))}
                </div>
              </div>
            </div>

            {/* Create & Upload actions */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={manualLabel}
                onChange={(e) => setManualLabel(e.target.value)}
                placeholder="Optional backup label (e.g. Before pricing change)"
                className="flex-1 min-w-[220px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="button"
                onClick={() => void handleCreateBackup()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Manual Backup Now
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={(e) => void handleUploadFile(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload .JSON / .CSV to Inspect &amp; Restore
              </button>
            </div>
          </div>

          {/* Archive list */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Snapshot</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Expires</th>
                  <th className="px-4 py-3 font-semibold">Records / Size</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No backup snapshots stored yet. Click <strong>Create Manual Backup Now</strong> to save your first 30-day archive point.
                    </td>
                  </tr>
                ) : (
                  backups.map((bk) => {
                    const badge = reasonBadge(bk.reason);
                    const daysLeft = daysRemaining(bk.expiresAt);
                    return (
                      <tr key={bk.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{bk.label}</div>
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">{bk.id}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {new Date(bk.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span className={daysLeft <= 3 ? 'text-rose-600 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
                            {daysLeft} day{daysLeft === 1 ? '' : 's'} left
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {bk.totalRecords} items &middot; {formatBytesShort(bk.sizeBytes)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRestoreWizard(bk)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold hover:opacity-90 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Compare &amp; Restore
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadBackup(bk, 'json')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="Download backup as JSON"
                            >
                              <Download className="w-3 h-3" />
                              JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadBackup(bk, 'csv')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                              title="Download backup as CSV"
                            >
                              <Download className="w-3 h-3" />
                              CSV
                            </button>
                            {confirmDeleteId === bk.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteBackup(bk.id)}
                                  className="px-2 py-1.5 rounded-lg bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(bk.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="Delete backup"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: AUTO-FAILOVER & RECOVERY SYNC ==================== */}
      {tab === 'failover' && (
        <div className="space-y-5">
          {/* Active DB status banner */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-rose-600" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Active Database:{' '}
                  <span className="text-rose-600">
                    {activeTarget?.label || failover?.activeTargetId || 'Local Store'}
                  </span>
                </span>
                {activeHealth && (
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${healthBadge(activeHealth.status).className}`}>
                    {healthBadge(activeHealth.status).label}
                  </span>
                )}
              </div>
              <p className="text-slate-500">
                When enabled, the server checks every connected database every {foIntervalSec}s. If the active database fails {foThreshold} consecutive check{foThreshold === 1 ? '' : 's'}, traffic auto-switches to the next healthy standby and automatically resyncs the failed database once repaired.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckHealthNow()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" />
              Check Health Now
            </button>
          </div>

          {/* Policy config + Standby chain */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Failover Policy</h3>
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Enable Automatic Failover</div>
                  <div className="text-[11px] text-slate-500">Auto-switch to standby DB if active DB goes down</div>
                </div>
                <input
                  type="checkbox"
                  checked={foEnabled}
                  onChange={(e) => setFoEnabled(e.target.checked)}
                  className="accent-rose-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">Auto-Failback to Primary</div>
                  <div className="text-[11px] text-slate-500">Switch back automatically after primary is repaired and resynced</div>
                </div>
                <input
                  type="checkbox"
                  checked={foAutoFailback}
                  onChange={(e) => setFoAutoFailback(e.target.checked)}
                  className="accent-rose-600 w-4 h-4"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 sm:col-span-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Primary Target</span>
                  <select
                    value={foPrimaryId}
                    onChange={(e) => setFoPrimaryId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {(failover?.targets || []).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Failure Threshold</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={foThreshold}
                    onChange={(e) => setFoThreshold(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Check Every (sec)</span>
                  <input
                    type="number"
                    min={15}
                    max={3600}
                    value={foIntervalSec}
                    onChange={(e) => setFoIntervalSec(Math.max(15, Math.min(3600, Number(e.target.value) || 60)))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 tabular-nums"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => void handleSaveFailoverConfig()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Save Failover Policy
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ordered Standby Priority Chain</h3>
                <p className="text-slate-500 mt-0.5 text-[11px]">
                  If the active DB fails, failover tries these targets from top to bottom. Add more MySQL/PostgreSQL targets in <strong>PHP + MySQL Export</strong>.
                </p>
              </div>
              <div className="space-y-2">
                {foStandbyOrder.map((id, idx) => {
                  const t = targetById(id);
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {t?.label || id}
                          </span>
                          <span className="ml-2 text-[10px] text-slate-500 uppercase">
                            {t?.type || 'db'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveStandby(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStandby(idx, 1)}
                          disabled={idx === foStandbyOrder.length - 1}
                          className="p-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Target health table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Database Target</th>
                  <th className="px-4 py-3 font-semibold">Health Status</th>
                  <th className="px-4 py-3 font-semibold">Latency / Failures</th>
                  <th className="px-4 py-3 font-semibold">Sync State</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(failover?.targets || []).map((t) => {
                  const hb = healthBadge(t.health.status);
                  const isActive = failover?.activeTargetId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                          <HardDrive className="w-3.5 h-3.5 text-slate-400" />
                          <span>{t.label}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">
                              ACTIVE
                            </span>
                          )}
                          {failover?.primaryTargetId === t.id && (
                            <span className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                          {t.id} &middot; {t.type}{t.host ? ` (${t.host})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${hb.className}`}>
                          {hb.label}
                        </span>
                        {t.health.lastError && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[240px] truncate" title={t.health.lastError}>
                            {t.health.lastError}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                        <div>{t.health.lastLatencyMs != null ? `${t.health.lastLatencyMs} ms` : '—'}</div>
                        <div className="text-[10px] text-slate-500">
                          Fails: {t.health.consecutiveFailures}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {t.health.needsResync ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            <AlertTriangle className="w-3 h-3" />
                            Needs Resync
                          </span>
                        ) : (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            {t.health.lastResyncedAt
                              ? `Synced ${new Date(t.health.lastResyncedAt).toLocaleTimeString()}`
                              : 'Up to date'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => void handleManualSwitch(t.id)}
                              disabled={busy}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Switch Active Here
                            </button>
                          )}
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => void handleResyncTarget(t.id)}
                              disabled={resyncingId === t.id || busy}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3 h-3 ${resyncingId === t.id ? 'animate-spin' : ''}`} />
                              Resync Now
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Event log */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Failover &amp; Recovery Event Log
            </h3>
            {(failover?.events || []).length === 0 ? (
              <p className="text-slate-500">No failover or recovery events recorded yet.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {(failover?.events || []).map((ev) => (
                  <div key={ev.id} className="px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2 text-[11px]">
                    <div className="flex items-start gap-2 min-w-0">
                      <span
                        className={`shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          ev.severity === 'critical'
                            ? 'bg-rose-600 text-white'
                            : ev.severity === 'warn'
                              ? 'bg-amber-500 text-white'
                              : ev.severity === 'ok'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {ev.severity}
                      </span>
                      <span className="text-slate-800 dark:text-slate-200">{ev.message}</span>
                    </div>
                    <span className="text-slate-400 tabular-nums shrink-0">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== RESTORE WIZARD MODAL ==================== */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-rose-600" />
                  Restore from Snapshot
                </h3>
                <p className="text-slate-500 mt-0.5">
                  <strong>{restoreTarget.label}</strong> &middot;{' '}
                  <span className="font-mono text-[11px]">{restoreTarget.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                An automatic <strong>Pre-Restore Safety Backup</strong> of your current live database will be saved before any changes are applied.
              </span>
            </div>

            {/* Step 1: Scope */}
            <div className="space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                1. What do you want to restore?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label
                  className={`rounded-lg border p-3 cursor-pointer flex items-start gap-2 ${
                    restoreScope === 'whole'
                      ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="restoreScope"
                    checked={restoreScope === 'whole'}
                    onChange={() => setRestoreScope('whole')}
                    className="accent-rose-600 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">Whole Database</div>
                    <div className="text-[11px] text-slate-500">All {tables.length} tables at once</div>
                  </div>
                </label>
                <label
                  className={`rounded-lg border p-3 cursor-pointer flex items-start gap-2 ${
                    restoreScope !== 'whole'
                      ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="restoreScope"
                    checked={restoreScope !== 'whole'}
                    onChange={() => setRestoreScope(tables[0]?.key || 'siteConfig')}
                    className="accent-rose-600 mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">Single Selected Table</div>
                    <div className="text-[11px] text-slate-500">Restore only one specific table</div>
                  </div>
                </label>
              </div>
              {restoreScope !== 'whole' && (
                <select
                  value={restoreScope}
                  onChange={(e) => setRestoreScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {tables.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label} (Live: {t.currentCount} &middot; Backup: {restoreTarget.tableCounts[t.key] ?? 0})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Step 2: Restore Mode */}
            <div className="space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                2. How should the backup data be applied?
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label
                  className={`rounded-lg border p-3 cursor-pointer space-y-1 ${
                    restoreMode === 'replace'
                      ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                      className="accent-rose-600"
                    />
                    Replace
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Overwrite selected data completely with backup.
                  </div>
                </label>
                <label
                  className={`rounded-lg border p-3 cursor-pointer space-y-1 ${
                    restoreMode === 'merge'
                      ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'merge'}
                      onChange={() => setRestoreMode('merge')}
                      className="accent-rose-600"
                    />
                    Merge
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Update matching IDs &amp; keep existing records not in backup.
                  </div>
                </label>
                <label
                  className={`rounded-lg border p-3 cursor-pointer space-y-1 ${
                    restoreMode === 'append_new'
                      ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'append_new'}
                      onChange={() => setRestoreMode('append_new')}
                      className="accent-rose-600"
                    />
                    Add as New Query
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Keep all live rows &amp; insert backup rows with new IDs.
                  </div>
                </label>
              </div>
            </div>

            {/* Step 3: Insert position when Add as New Query */}
            {restoreMode === 'append_new' && (
              <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  3. Where should the new records be inserted?
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['start', 'middle', 'end'] as InsertPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setInsertPosition(pos)}
                      className={`py-2 px-3 rounded-lg border font-semibold capitalize cursor-pointer ${
                        insertPosition === pos
                          ? 'bg-rose-600 border-rose-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Diff preview */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Compare Differences (Live vs Backup)
                </span>
                <button
                  type="button"
                  onClick={() => void handlePreviewDiff()}
                  disabled={diffLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {diffLoading ? 'Comparing...' : 'Preview Differences'}
                </button>
              </div>
              {diffPreview && (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Table</th>
                        <th className="px-3 py-2 font-semibold">Live</th>
                        <th className="px-3 py-2 font-semibold">Backup</th>
                        <th className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">+ Add</th>
                        <th className="px-3 py-2 font-semibold text-amber-700 dark:text-amber-400">~ Update</th>
                        <th className="px-3 py-2 font-semibold text-rose-700 dark:text-rose-400">- Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {diffPreview.map((d) => (
                        <tr key={d.table}>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{d.label}</div>
                            {(d.sampleAdded.length > 0 || d.sampleUpdated.length > 0) && (
                              <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[260px]">
                                {d.sampleAdded.length > 0 ? `+ ${d.sampleAdded.join(', ')}` : ''}
                                {d.sampleAdded.length > 0 && d.sampleUpdated.length > 0 ? ' · ' : ''}
                                {d.sampleUpdated.length > 0 ? `~ ${d.sampleUpdated.join(', ')}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{d.currentCount}</td>
                          <td className="px-3 py-2 tabular-nums">{d.backupCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{d.addedCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-amber-700 dark:text-amber-400">{d.updatedCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-rose-700 dark:text-rose-400">{d.removedCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                disabled={restoreBusy}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={restoreBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {restoreBusy ? 'Creating Safety Backup & Restoring...' : 'Confirm & Restore (Auto Safety Backup)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
