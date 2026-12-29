import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  History,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiAdminClearDbSyncHistory,
  apiAdminCreateDbTarget,
  apiAdminDeleteDbTarget,
  apiAdminRestoreBackup,
  apiAdminRunDbSync,
  apiAdminSaveDbSchedule,
  apiAdminTestDbConnection,
  apiAdminUpdateDbTarget,
  type DbSyncStatusResponse,
  type DbSyncTargetInput,
  type DbTargetEngine,
  type DbTestConnectionResult,
  type PublicDbSyncTarget,
} from '../lib/adminApi';
import type { SiteConfig } from '../types';

interface AdminDbSyncManagerProps {
  token: string;
  dbStatus: DbSyncStatusResponse | null;
  onStatusChange: (next: DbSyncStatusResponse) => void;
  onConfigRestored: (next: SiteConfig) => void;
  onNotify: (text: string, type?: 'ok' | 'err') => void;
}

const INTERVAL_PRESETS = [
  { label: '5m', value: 5 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '6h', value: 360 },
  { label: '12h', value: 720 },
  { label: '24h', value: 1440 },
];

const ENGINE_META: Record<DbTargetEngine, { label: string; badge: string; defaultPort: number }> = {
  mysql: {
    label: 'MySQL',
    badge: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    defaultPort: 3306,
  },
  postgresql: {
    label: 'PostgreSQL',
    badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
    defaultPort: 5432,
  },
  nodejs: {
    label: 'Node.js DB',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    defaultPort: 0,
  },
};

function makeEmptyForm(engine: DbTargetEngine = 'mysql'): DbSyncTargetInput {
  return {
    label: '',
    engine,
    enabled: true,
    autoSync: true,
    intervalMinutes: null,
    host: engine === 'nodejs' ? 'local' : '127.0.0.1',
    port: ENGINE_META[engine].defaultPort,
    database: engine === 'nodejs' ? '' : 'yadvi_galaxy',
    user: '',
    password: '',
    ssl: false,
    localFolder: engine === 'nodejs' ? 'replica-1' : undefined,
    formats: ['json', 'csv', 'sql'],
  };
}

export function AdminDbSyncManager({
  token,
  dbStatus,
  onStatusChange,
  onConfigRestored,
  onNotify,
}: AdminDbSyncManagerProps) {
  const [engineFilter, setEngineFilter] = useState<'all' | DbTargetEngine>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sourceTargetId, setSourceTargetId] = useState<string>('local');

  // Schedule state
  const [schedEnabled, setSchedEnabled] = useState(false);
  const [schedInterval, setSchedInterval] = useState(15);
  const [schedDailyTimes, setSchedDailyTimes] = useState<string[]>([]);
  const [newTimeInput, setNewTimeInput] = useState('02:00');
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Add / Edit form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DbSyncTargetInput>(makeEmptyForm('mysql'));
  const [formIntervalMode, setFormIntervalMode] = useState<'global' | 'custom'>('global');
  const [formSaving, setFormSaving] = useState(false);
  const [formTestBusy, setFormTestBusy] = useState(false);
  const [formTestResult, setFormTestResult] = useState<DbTestConnectionResult | null>(null);

  // Per-card states
  const [cardBusyId, setCardBusyId] = useState<string | null>(null);
  const [cardTestResults, setCardTestResults] = useState<Record<string, DbTestConnectionResult>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Batch sync / restore / history
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncResults, setSyncResults] = useState<
    Array<{ targetId: string; label: string; engine: DbTargetEngine; ok: boolean; latencyMs: number; message: string }>
  >([]);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(true);

  useEffect(() => {
    if (!dbStatus) return;
    setSchedEnabled(dbStatus.schedule.enabled);
    setSchedInterval(dbStatus.schedule.defaultIntervalMinutes || 15);
    setSchedDailyTimes(dbStatus.schedule.dailyTimes || []);
    setSourceTargetId(dbStatus.schedule.sourceTargetId || 'local');
    setSelectedIds((prev) => {
      if (prev.length === 0) {
        return dbStatus.targets.filter((t) => t.enabled).map((t) => t.id);
      }
      const valid = new Set(dbStatus.targets.map((t) => t.id));
      return prev.filter((id) => valid.has(id));
    });
  }, [dbStatus]);

  const targets = dbStatus?.targets || [];
  const filteredTargets = useMemo(() => {
    if (engineFilter === 'all') return targets;
    return targets.filter((t) => t.engine === engineFilter);
  }, [targets, engineFilter]);

  const counts = useMemo(
    () => ({
      all: targets.length,
      mysql: targets.filter((t) => t.engine === 'mysql').length,
      postgresql: targets.filter((t) => t.engine === 'postgresql').length,
      nodejs: targets.filter((t) => t.engine === 'nodejs').length,
    }),
    [targets]
  );

  const openAddForm = (engine: DbTargetEngine = 'mysql') => {
    setEditingId(null);
    setForm(makeEmptyForm(engine));
    setFormIntervalMode('global');
    setFormTestResult(null);
    setFormOpen(true);
  };

  const openEditForm = (t: PublicDbSyncTarget) => {
    setEditingId(t.id);
    setForm({
      label: t.label,
      engine: t.engine,
      enabled: t.enabled,
      autoSync: t.autoSync,
      intervalMinutes: t.intervalMinutes,
      host: t.host,
      port: t.port,
      database: t.database,
      user: t.user,
      password: t.hasPassword ? '********' : '',
      ssl: t.ssl,
      localFolder: t.localFolder,
      formats: t.formats || ['json', 'csv', 'sql'],
    });
    setFormIntervalMode(t.intervalMinutes ? 'custom' : 'global');
    setFormTestResult(null);
    setFormOpen(true);
  };

  const handleEngineSwitch = (engine: DbTargetEngine) => {
    if (editingId) return;
    setForm((prev) => ({
      ...makeEmptyForm(engine),
      label: prev.label,
      enabled: prev.enabled,
      autoSync: prev.autoSync,
      intervalMinutes: prev.intervalMinutes,
    }));
    setFormTestResult(null);
  };

  const toggleFormFormat = (fmt: 'json' | 'csv' | 'sql') => {
    setForm((prev) => {
      const cur = prev.formats || ['json', 'csv', 'sql'];
      const next = cur.includes(fmt) ? cur.filter((f) => f !== fmt) : [...cur, fmt];
      return { ...prev, formats: next.length > 0 ? next : ['json'] };
    });
  };

  const handleSaveForm = async () => {
    const label = form.label.trim();
    if (!label) {
      onNotify('Enter a friendly label for this database target.', 'err');
      return;
    }
    if (form.engine !== 'nodejs' && (!form.host?.trim() || !form.database?.trim() || !form.user?.trim())) {
      onNotify('Host, database name, and username are required.', 'err');
      return;
    }
    setFormSaving(true);
    try {
      const payload: DbSyncTargetInput = {
        ...form,
        label,
        intervalMinutes: formIntervalMode === 'custom' ? Math.max(1, Number(form.intervalMinutes) || 15) : null,
      };
      const res = editingId
        ? await apiAdminUpdateDbTarget(token, editingId, payload)
        : await apiAdminCreateDbTarget(token, payload);
      onStatusChange(res.status);
      if (!editingId) {
        setSelectedIds((prev) => [...prev, res.target.id]);
      }
      setFormOpen(false);
      setEditingId(null);
      onNotify(editingId ? `Updated "${res.target.label}".` : `Added "${res.target.label}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save database target.', 'err');
    } finally {
      setFormSaving(false);
    }
  };

  const handleTestForm = async () => {
    setFormTestBusy(true);
    setFormTestResult(null);
    try {
      const res = await apiAdminTestDbConnection(token, {
        ...form,
        targetId: editingId || undefined,
      });
      setFormTestResult(res);
      onNotify(res.message, res.ok ? 'ok' : 'err');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection test failed.';
      setFormTestResult({
        ok: false,
        latencyMs: 0,
        errorCode: 'REQUEST_ERROR',
        message: msg,
        hints: ['Check that you are still signed in as admin and that the server is reachable.'],
      });
      onNotify(msg, 'err');
    } finally {
      setFormTestBusy(false);
    }
  };

  const handleToggleTargetEnabled = async (t: PublicDbSyncTarget) => {
    setCardBusyId(t.id);
    try {
      const res = await apiAdminUpdateDbTarget(token, t.id, { enabled: !t.enabled });
      onStatusChange(res.status);
      onNotify(`${t.label} ${!t.enabled ? 'enabled' : 'paused'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update target.', 'err');
    } finally {
      setCardBusyId(null);
    }
  };

  const handleTestCard = async (t: PublicDbSyncTarget) => {
    setCardBusyId(t.id);
    try {
      const res = await apiAdminTestDbConnection(token, { targetId: t.id });
      setCardTestResults((prev) => ({
        ...prev,
        [t.id]: res,
      }));
      onNotify(`${t.label}: ${res.message}`, res.ok ? 'ok' : 'err');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection test failed.';
      setCardTestResults((prev) => ({
        ...prev,
        [t.id]: {
          ok: false,
          latencyMs: 0,
          errorCode: 'REQUEST_ERROR',
          message: msg,
          hints: ['Check that you are still signed in as admin and that the server is reachable.'],
        },
      }));
      onNotify(msg, 'err');
    } finally {
      setCardBusyId(null);
    }
  };

  const handleSyncSingle = async (t: PublicDbSyncTarget) => {
    setCardBusyId(t.id);
    try {
      const res = await apiAdminRunDbSync(token, {
        sourceTargetId,
        targetIds: [t.id],
      });
      setSyncResults(res.results);
      onStatusChange(res.status);
      const first = res.results[0];
      const bkNote = res.safetyBackup ? `Backup saved (${res.safetyBackup.id}) → ` : '';
      onNotify(first ? `${bkNote}${t.label}: ${first.message}` : `${bkNote}Sync finished.`, first?.ok ? 'ok' : 'err');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sync failed.', 'err');
    } finally {
      setCardBusyId(null);
    }
  };

  const handleDeleteTarget = async (t: PublicDbSyncTarget) => {
    setCardBusyId(t.id);
    try {
      const res = await apiAdminDeleteDbTarget(token, t.id);
      onStatusChange(res.status);
      setSelectedIds((prev) => prev.filter((id) => id !== t.id));
      setConfirmDeleteId(null);
      onNotify(`Deleted "${t.label}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'err');
    } finally {
      setCardBusyId(null);
    }
  };

  const handleAddDailyTime = () => {
    const val = newTimeInput.trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) {
      onNotify('Choose a valid 24-hour time (HH:MM).', 'err');
      return;
    }
    if (schedDailyTimes.includes(val)) return;
    if (schedDailyTimes.length >= 24) {
      onNotify('Maximum 24 daily sync times allowed.', 'err');
      return;
    }
    setSchedDailyTimes((prev) => [...prev, val].sort());
  };

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await apiAdminSaveDbSchedule(token, {
        enabled: schedEnabled,
        defaultIntervalMinutes: Math.max(1, Math.min(1440, Math.round(schedInterval || 15))),
        dailyTimes: schedDailyTimes,
        sourceTargetId,
      });
      onStatusChange(res.status);
      onNotify(
        schedEnabled
          ? `Auto-sync enabled (every ${res.status.schedule.defaultIntervalMinutes} min${schedDailyTimes.length ? ` + ${schedDailyTimes.length} daily time(s)` : ''}).`
          : 'Auto-sync paused.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save schedule.', 'err');
    } finally {
      setSavingSchedule(false);
    }
  };

  const toggleSelectTarget = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleRunBatchSync = async () => {
    if (selectedIds.length === 0) {
      onNotify('Check at least one target database to sync.', 'err');
      return;
    }
    setSyncBusy(true);
    try {
      const res = await apiAdminRunDbSync(token, {
        sourceTargetId,
        targetIds: selectedIds,
      });
      setSyncResults(res.results);
      onStatusChange(res.status);
      const anyFailed = res.results.some((r) => !r.ok);
      const bkNote = res.safetyBackup ? `Backup saved (${res.safetyBackup.id}) → ` : '';
      onNotify(
        `${bkNote}Cross-DB sync complete: ${res.status.lastSyncSummary}`,
        anyFailed ? 'err' : 'ok'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cross-DB sync failed.', 'err');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleRestore = async () => {
    setRestoreBusy(true);
    try {
      const res = await apiAdminRestoreBackup(token);
      onConfigRestored(res.config);
      onNotify('Restored site settings from latest_settings_backup.json.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Restore failed.', 'err');
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      const res = await apiAdminClearDbSyncHistory(token);
      onStatusChange(res.status);
      onNotify('Cleared sync history.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not clear history.', 'err');
    }
  };

  const history = dbStatus?.history || [];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Database className="h-4 w-4 text-rose-600" />
            Multi-Database Sync, Cross-Sync &amp; Auto-Scheduler
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Add multiple <strong>MySQL</strong>, <strong>PostgreSQL</strong>, and <strong>Node.js DB</strong> targets, cross-sync between them, and schedule automatic runs every 15 minutes or at multiple daily times.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={restoreBusy || !dbStatus?.hasLocalBackup}
            onClick={() => void handleRestore()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${restoreBusy ? 'animate-spin' : ''}`} />
            Restore Backup
          </button>
          <button
            type="button"
            onClick={() => openAddForm(engineFilter === 'all' ? 'mysql' : engineFilter)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Sync DB
          </button>
        </div>
      </div>

      {/* Auto-Sync Scheduler Bar */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <input
                type="checkbox"
                checked={schedEnabled}
                onChange={(e) => setSchedEnabled(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              <Clock className="h-4 w-4 text-rose-600" />
              Automatic Cross-DB Sync
            </label>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                dbStatus?.schedule.enabled
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {dbStatus?.schedule.enabled ? 'Active' : 'Paused'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Server time: <strong className="font-mono">{dbStatus?.schedule.serverClock || '--:--'}</strong>{' '}
              ({dbStatus?.schedule.serverTimezone || 'UTC'})
            </span>
            {dbStatus?.schedule.nextRunAt && (
              <span>
                Next run: <strong>{new Date(dbStatus.schedule.nextRunAt).toLocaleTimeString()}</strong>
              </span>
            )}
            <button
              type="button"
              disabled={savingSchedule}
              onClick={() => void handleSaveSchedule()}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {savingSchedule ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Schedule
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-3 lg:grid-cols-12">
          {/* Source DB */}
          <div className="lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Source Database (Cross-Sync From)
            </label>
            <select
              value={sourceTargetId}
              onChange={(e) => setSourceTargetId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="local">Primary Node.js Store (Live)</option>
              {targets
                .filter((t) => !t.builtIn)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    [{ENGINE_META[t.engine].label}] {t.label}
                  </option>
                ))}
            </select>
          </div>

          {/* Interval */}
          <div className="lg:col-span-4">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Default Interval (Minutes)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {INTERVAL_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setSchedInterval(p.value)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                    schedInterval === p.value
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={1440}
                value={schedInterval}
                onChange={(e) => setSchedInterval(Math.max(1, Math.min(1440, Number(e.target.value) || 15)))}
                title="Custom interval in minutes"
                className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          {/* Multiple Daily Times */}
          <div className="lg:col-span-5">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Multiple Daily Sync Times (optional, 24h)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="time"
                value={newTimeInput}
                onChange={(e) => setNewTimeInput(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={handleAddDailyTime}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Plus className="h-3 w-3" /> Add Time
              </button>
              {schedDailyTimes.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => setSchedDailyTimes((prev) => prev.filter((x) => x !== t))}
                    className="hover:text-rose-600"
                    aria-label={`Remove ${t}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {schedDailyTimes.length === 0 && (
                <span className="text-[11px] text-slate-400">None added (interval only)</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Inline Form */}
      {formOpen && (
        <div className="mb-5 rounded-xl border-2 border-rose-200 bg-rose-50/40 p-4 text-xs dark:border-rose-900/70 dark:bg-rose-950/20">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              {editingId ? 'Edit Sync Database Target' : 'Add New Sync Database Target'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Engine Picker */}
          {!editingId && (
            <div className="mb-3 flex flex-wrap gap-2">
              {(['mysql', 'postgresql', 'nodejs'] as const).map((eng) => (
                <button
                  key={eng}
                  type="button"
                  onClick={() => handleEngineSwitch(eng)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    form.engine === eng
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  {eng === 'mysql' ? 'MySQL / MariaDB' : eng === 'postgresql' ? 'PostgreSQL' : 'Node.js Local DB'}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Friendly Name / Label
              </label>
              <input
                value={form.label}
                onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))}
                placeholder={
                  form.engine === 'mysql'
                    ? 'e.g. DirectAdmin MySQL Replica'
                    : form.engine === 'postgresql'
                      ? 'e.g. Production Postgres #2'
                      : 'e.g. Hourly Node.js Archive'
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            {form.engine === 'nodejs' ? (
              <>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Backup Folder (inside data/backups/)
                  </label>
                  <input
                    value={form.localFolder || ''}
                    disabled={Boolean(editingId && targets.find((t) => t.id === editingId)?.builtIn)}
                    onChange={(e) => setForm((p) => ({ ...p, localFolder: e.target.value }))}
                    placeholder="replica-1"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Formats to Sync
                  </label>
                  <div className="flex gap-2">
                    {(['json', 'csv', 'sql'] as const).map((fmt) => {
                      const active = (form.formats || ['json', 'csv', 'sql']).includes(fmt);
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => toggleFormFormat(fmt)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase ${
                            active
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          {fmt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">Host</label>
                  <input
                    value={form.host || ''}
                    onChange={(e) => setForm((p) => ({ ...p, host: e.target.value }))}
                    placeholder="db.example.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">Port</label>
                  <input
                    type="number"
                    value={form.port || ENGINE_META[form.engine].defaultPort}
                    onChange={(e) => setForm((p) => ({ ...p, port: Number(e.target.value) || ENGINE_META[form.engine].defaultPort }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">Database Name</label>
                  <input
                    value={form.database || ''}
                    onChange={(e) => setForm((p) => ({ ...p, database: e.target.value }))}
                    placeholder="yadvi_galaxy"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">Username</label>
                  <input
                    value={form.user || ''}
                    onChange={(e) => setForm((p) => ({ ...p, user: e.target.value }))}
                    placeholder="db_user"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Password (kept on server only, masked once saved)
                  </label>
                  <input
                    type="password"
                    value={form.password || ''}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Enter password (leave ******** to keep saved)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              </>
            )}

            {/* Schedule Override */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Sync Frequency for this DB
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={formIntervalMode}
                  onChange={(e) => {
                    const mode = e.target.value === 'custom' ? 'custom' : 'global';
                    setFormIntervalMode(mode);
                    setForm((p) => ({ ...p, intervalMinutes: mode === 'custom' ? p.intervalMinutes || 15 : null }));
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="global">Follow global schedule ({schedInterval}m + daily times)</option>
                  <option value="custom">Custom interval (minutes)</option>
                </select>
                {formIntervalMode === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={form.intervalMinutes || 15}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, intervalMinutes: Math.max(1, Math.min(1440, Number(e.target.value) || 15)) }))
                    }
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center dark:border-slate-700 dark:bg-slate-950"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                  className="accent-rose-600"
                />
                Enabled
              </label>
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={form.autoSync}
                  onChange={(e) => setForm((p) => ({ ...p, autoSync: e.target.checked }))}
                  className="accent-rose-600"
                />
                Include in Auto-Sync
              </label>
              {form.engine !== 'nodejs' && (
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(form.ssl)}
                    onChange={(e) => setForm((p) => ({ ...p, ssl: e.target.checked }))}
                    className="accent-rose-600"
                  />
                  Require SSL/TLS
                </label>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={formTestBusy}
                onClick={() => void handleTestForm()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
              >
                {formTestBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Server className="h-3.5 w-3.5" />}
                Test Connection
              </button>
              <button
                type="button"
                disabled={formSaving}
                onClick={() => void handleSaveForm()}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {formSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? 'Save Changes' : 'Add Database'}
              </button>
            </div>
          </div>

          {form.engine !== 'nodejs' && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white/80 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                Required {ENGINE_META[form.engine].label} Configuration
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                <li>
                  <strong>Host:</strong>{' '}
                  {form.engine === 'mysql' ? (
                    <>use <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">mysql</code> for Docker Compose (<code>--profile mysql</code>), <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">host.docker.internal</code> for MySQL on your host machine, or your remote DB hostname/IP.</>
                  ) : (
                    <>use <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">postgres</code> for Docker Compose (<code>--profile postgres</code>), <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">host.docker.internal</code> for PostgreSQL on your host machine, or your remote DB hostname/IP.</>
                  )}
                </li>
                <li>
                  <strong>Port / Required Fields:</strong> Port <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">{ENGINE_META[form.engine].defaultPort}</code>, existing Database Name, Username, and Password (leave blank only if using server <code>.env</code> <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">{form.engine === 'mysql' ? 'DB_PASS' : 'PG_PASSWORD'}</code>).
                </li>
                <li>
                  <strong>Privileges:</strong> User must allow connections from the app host (e.g. <code>'user'@'%'</code> for remote/Docker MySQL) with CREATE, SELECT, INSERT, and UPDATE privileges.
                </li>
              </ul>
            </div>
          )}

          {formTestResult && (
            <div
              className={`mt-2.5 rounded-lg border p-3 text-[11px] ${
                formTestResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {formTestResult.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <span>{formTestResult.ok ? 'Connection OK' : 'Connection Failed'}</span>
                    {formTestResult.errorCode && !formTestResult.ok && (
                      <code className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-rose-900/60">
                        {formTestResult.errorCode}
                      </code>
                    )}
                    <span className="font-mono text-[10px] font-normal opacity-75">
                      {formTestResult.latencyMs}ms
                    </span>
                  </div>
                  <p className="break-words font-mono text-[10.5px] leading-relaxed">
                    {formTestResult.message || 'Connection failed without a detailed error message.'}
                  </p>
                  {formTestResult.target && formTestResult.target.engine !== 'nodejs' && (
                    <div className="text-[10px] opacity-80">
                      Tested: <code>{formTestResult.target.user || '(empty)'}@{formTestResult.target.host || '(empty)'}:{formTestResult.target.port}/{formTestResult.target.database || '(empty)'}</code>
                      {' · '}SSL: <strong>{formTestResult.target.ssl ? 'ON' : 'OFF'}</strong>
                      {' · '}Password: <strong>{formTestResult.target.authMode === 'env-fallback' ? '.env fallback' : formTestResult.target.authMode === 'saved-or-input' ? 'provided' : 'empty'}</strong>
                    </div>
                  )}
                  {formTestResult.hints && formTestResult.hints.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-1 border-t border-current/15 pt-1.5 pl-4 text-[10.5px] leading-relaxed">
                      {formTestResult.hints.map((hint, idx) => (
                        <li key={idx}>{hint}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter Tabs + Batch Cross-Sync Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'mysql', label: `MySQL (${counts.mysql})` },
              { id: 'postgresql', label: `PostgreSQL (${counts.postgresql})` },
              { id: 'nodejs', label: `Node.js DB (${counts.nodejs})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEngineFilter(tab.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                engineFilter === tab.id
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedIds(targets.filter((t) => t.enabled).map((t) => t.id))}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Select Enabled
          </button>
          <button
            type="button"
            disabled={syncBusy || selectedIds.length === 0}
            onClick={() => void handleRunBatchSync()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
            Run Cross-DB Sync ({selectedIds.length})
          </button>
        </div>
      </div>

      {/* Target Cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {filteredTargets.map((t) => {
          const isSelected = selectedIds.includes(t.id);
          const isBusy = cardBusyId === t.id;
          const testRes = cardTestResults[t.id];
          return (
            <div
              key={t.id}
              className={`rounded-xl border p-3.5 text-xs transition ${
                t.enabled
                  ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  : 'border-dashed border-slate-300 bg-slate-50/70 opacity-80 dark:border-slate-700 dark:bg-slate-950/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <label className="flex min-w-0 cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectTarget(t.id)}
                    className="mt-0.5 h-3.5 w-3.5 accent-rose-600"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${ENGINE_META[t.engine].badge}`}>
                        {ENGINE_META[t.engine].label}
                      </span>
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{t.label}</span>
                      {t.id === sourceTargetId && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Source
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {t.engine === 'nodejs'
                        ? `${t.database} · ${(t.formats || ['json', 'csv', 'sql']).join(', ').toUpperCase()}`
                        : `${t.user}@${t.host}:${t.port}/${t.database}${t.ssl ? ' (SSL)' : ''}`}
                    </div>
                  </div>
                </label>

                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    !t.enabled
                      ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      : !t.autoSync
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                  }`}
                >
                  {!t.enabled
                    ? 'Paused'
                    : !t.autoSync
                      ? 'Manual only'
                      : t.intervalMinutes
                        ? `Every ${t.intervalMinutes}m`
                        : `Global (${dbStatus?.schedule.defaultIntervalMinutes || 15}m)`}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <div className="min-w-0 flex-1 break-words text-[10px] text-slate-500 dark:text-slate-400">
                  {t.lastSyncAt ? (
                    <span className={t.lastSyncOk ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                      {t.lastSyncOk ? 'OK' : 'Failed'} · {new Date(t.lastSyncAt).toLocaleTimeString()} · {t.lastSyncMessage || 'No message recorded'}
                    </span>
                  ) : (
                    <span>Not synced yet</span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleTargetEnabled(t)}
                    className="rounded border border-slate-200 px-2 py-1 text-[10px] font-semibold hover:bg-slate-50 dark:border-slate-700"
                  >
                    {t.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTestCard(t)}
                    title="Test connection"
                    className="rounded border border-slate-200 p-1 hover:bg-slate-50 dark:border-slate-700"
                  >
                    {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Server className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSyncSingle(t)}
                    title="Sync now"
                    className="rounded border border-slate-200 p-1 text-rose-600 hover:bg-rose-50 dark:border-slate-700"
                  >
                    <Play className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditForm(t)}
                    title="Edit target"
                    className="rounded border border-slate-200 p-1 hover:bg-slate-50 dark:border-slate-700"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  {!t.builtIn && (
                    confirmDeleteId === t.id ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteTarget(t)}
                        className="rounded bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(t.id)}
                        title="Delete target"
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )
                  )}
                </div>
              </div>

              {testRes && (
                <div
                  className={`mt-2 rounded-lg border px-2.5 py-2 text-[10px] ${
                    testRes.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  <div className="flex items-start gap-1.5">
                    {testRes.ok ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" /> : <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="break-words font-mono leading-relaxed">
                        {testRes.errorCode && !testRes.ok && (
                          <strong className="mr-1">[{testRes.errorCode}]</strong>
                        )}
                        {testRes.message || 'Connection failed without a detailed error message.'} ({testRes.latencyMs}ms)
                      </div>
                      {testRes.hints && testRes.hints.length > 0 && (
                        <ul className="list-disc space-y-0.5 border-t border-current/15 pt-1 pl-3.5 text-[10px] leading-snug">
                          {testRes.hints.map((hint, idx) => (
                            <li key={idx}>{hint}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {filteredTargets.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-slate-300 py-8 text-center text-xs text-slate-500 dark:border-slate-700">
            No {engineFilter === 'all' ? '' : ENGINE_META[engineFilter].label} sync targets yet. Click <strong>Add Sync DB</strong> to add one.
          </div>
        )}
      </div>

      {/* Latest Batch Results */}
      {syncResults.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {syncResults.map((r) => (
            <div
              key={r.targetId}
              className={`rounded-lg border px-3 py-2 text-[11px] ${
                r.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300'
              }`}
            >
              <strong>{r.label}</strong> ({ENGINE_META[r.engine].label} · {r.latencyMs}ms): {r.message}
            </div>
          ))}
        </div>
      )}

      {/* Recent Sync History */}
      <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 dark:text-slate-300"
          >
            <History className="h-3.5 w-3.5 text-rose-600" />
            Sync History ({history.length})
          </button>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="text-[11px] font-medium text-slate-500 hover:text-rose-600"
            >
              Clear History
            </button>
          )}
        </div>

        {showHistory && history.length > 0 && (
          <div className="max-h-48 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500 dark:bg-slate-950">
                <tr>
                  <th className="px-3 py-1.5">Time</th>
                  <th className="px-3 py-1.5">Trigger</th>
                  <th className="px-3 py-1.5">Route</th>
                  <th className="px-3 py-1.5">Status</th>
                  <th className="px-3 py-1.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[10px] text-slate-500">
                      {new Date(h.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 capitalize">{h.trigger.replace('-', ' ')}</td>
                    <td className="px-3 py-1.5">
                      {h.sourceLabel} → <strong>{h.targetLabel}</strong>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <span
                        className={`font-semibold ${
                          h.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {h.ok ? 'OK' : 'Failed'} ({h.latencyMs}ms)
                      </span>
                    </td>
                    <td className="max-w-sm break-words px-3 py-1.5 text-slate-500" title={h.message}>
                      {h.message || 'No details recorded'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
