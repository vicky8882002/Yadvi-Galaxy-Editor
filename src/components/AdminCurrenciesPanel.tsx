import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw,
  Search,
  Check,
  Coins,
  Save,
  Star,
  Clock,
  AlertCircle,
  Globe,
  CheckCircle2,
  ArrowRight,
  X,
} from 'lucide-react';
import type { CurrencyEntry, FxSyncMeta, StoreProduct, SubscriptionPlan } from '../types';
import {
  apiAdminSaveCurrencies,
  apiAdminSyncLiveCurrencies,
  type AdminEcommerceStateResponse,
} from '../lib/monetizationApi';
import { mergeCurrenciesWithDefaults } from '../data/currencies';

interface AdminCurrenciesPanelProps {
  token: string;
  currencies: CurrencyEntry[];
  defaultCurrencyCode: string;
  plans?: SubscriptionPlan[];
  products?: StoreProduct[];
  fxSync?: FxSyncMeta;
  onUpdated: (state: AdminEcommerceStateResponse, newDefaultCode?: string) => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

const COMMON_CODES = new Set([
  'USD',
  'INR',
  'EUR',
  'GBP',
  'AED',
  'SAR',
  'CAD',
  'AUD',
  'SGD',
  'JPY',
  'CNY',
  'HKD',
  'NZD',
  'CHF',
  'MYR',
]);

function fmtTime(ts: number | null | undefined): string {
  if (!ts) return 'Never';
  try {
    return new Date(ts).toLocaleString();
  } catch {
    return 'Unknown';
  }
}

export const AdminCurrenciesPanel: React.FC<AdminCurrenciesPanelProps> = ({
  token,
  currencies,
  defaultCurrencyCode,
  plans = [],
  products = [],
  fxSync,
  onUpdated,
  onNotify,
}) => {
  const onNotifyRef = useRef(onNotify);
  const onUpdatedRef = useRef(onUpdated);
  onNotifyRef.current = onNotify;
  onUpdatedRef.current = onUpdated;

  const serverDefaultCode = (defaultCurrencyCode || 'USD').toUpperCase();
  const [draft, setDraft] = useState<CurrencyEntry[]>(() => mergeCurrenciesWithDefaults(currencies));
  const [defaultCode, setDefaultCode] = useState<string>(serverDefaultCode);
  const [pendingDefaultModal, setPendingDefaultModal] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(fxSync?.autoSyncEnabled ?? true);
  const [intervalHours, setIntervalHours] = useState<number>(fxSync?.intervalHours ?? 24);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Sync local draft when server state updates externally (only when not actively editing unsaved changes)
  useEffect(() => {
    if (!dirty) {
      setDraft(mergeCurrenciesWithDefaults(currencies));
      setDefaultCode((defaultCurrencyCode || 'USD').toUpperCase());
      setAutoSyncEnabled(fxSync?.autoSyncEnabled ?? true);
      setIntervalHours(fxSync?.intervalHours ?? 24);
    }
  }, [currencies, defaultCurrencyCode, fxSync?.autoSyncEnabled, fxSync?.intervalHours, dirty]);

  const enabledCount = useMemo(() => draft.filter((c) => c.enabled || c.code === defaultCode).length, [draft, defaultCode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return draft.filter((c) => {
      const isDef = c.code === defaultCode;
      const effEnabled = c.enabled || isDef;
      if (filterMode === 'enabled' && !effEnabled) return false;
      if (filterMode === 'disabled' && effEnabled) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
      );
    });
  }, [draft, search, filterMode, defaultCode]);

  const handleToggle = (code: string) => {
    if (code === defaultCode) {
      onNotifyRef.current(`Cannot disable ${code} because it is the active default currency.`, 'err');
      return;
    }
    setDirty(true);
    setDraft((prev) => prev.map((c) => (c.code === code ? { ...c, enabled: !c.enabled } : c)));
  };

  const handleSetDefault = (code: string) => {
    const upper = code.toUpperCase();
    if (upper === serverDefaultCode) {
      setDefaultCode(upper);
      return;
    }
    setPendingDefaultModal(upper);
  };

  const commitSave = async (targetDefaultCode: string, convertPrices: boolean) => {
    setSaving(true);
    setStatusBanner(null);
    try {
      const normalized = draft.map((c) => ({
        ...c,
        rateFromUsd: c.code === 'USD' ? 1 : c.rateFromUsd > 0 ? c.rateFromUsd : 1,
        enabled: c.code === targetDefaultCode ? true : c.enabled,
      }));
      const next = await apiAdminSaveCurrencies(token, {
        defaultCurrencyCode: targetDefaultCode,
        currencies: normalized,
        autoSyncEnabled,
        intervalHours,
        convertPrices,
      });
      const savedDef = (next.rules?.currencyCode || targetDefaultCode).toUpperCase();
      setDefaultCode(savedDef);
      if (Array.isArray(next.currencies)) {
        setDraft(mergeCurrenciesWithDefaults(next.currencies));
      }
      setPendingDefaultModal(null);
      setDirty(false);
      onUpdatedRef.current(next, savedDef !== serverDefaultCode ? savedDef : undefined);
      const msg =
        convertPrices && next.convertedPrices
          ? `Default currency changed ${serverDefaultCode} → ${savedDef} and converted ${next.convertedCount || 0} subscription, product & unlock prices!`
          : `Saved ${enabledCount} enabled currencies. Default currency is now ${savedDef}.`;
      setStatusBanner({ text: msg, tone: 'ok' });
      onNotifyRef.current(msg, 'ok');
    } catch (err: any) {
      const msg = err?.message || 'Failed to save currencies.';
      setStatusBanner({ text: msg, tone: 'err' });
      onNotifyRef.current(msg, 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleRateChange = (code: string, rawVal: string) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 0) return;
    setDirty(true);
    setDraft((prev) =>
      prev.map((c) => (c.code === code ? { ...c, rateFromUsd: code === 'USD' ? 1 : num } : c))
    );
  };

  const handleBulk = (mode: 'common' | 'all' | 'only_default') => {
    setDirty(true);
    setDraft((prev) =>
      prev.map((c) => {
        if (c.code === defaultCode) return { ...c, enabled: true };
        if (mode === 'all') return { ...c, enabled: true };
        if (mode === 'only_default') return { ...c, enabled: false };
        return { ...c, enabled: COMMON_CODES.has(c.code) };
      })
    );
  };

  const handleSave = async () => {
    if (defaultCode !== serverDefaultCode) {
      setPendingDefaultModal(defaultCode);
      return;
    }
    await commitSave(defaultCode, false);
  };

  const handleSyncLive = async () => {
    setSyncing(true);
    try {
      const res = await apiAdminSyncLiveCurrencies(token);
      setDirty(false);
      onUpdatedRef.current(res);
      if (res.currencies) setDraft(mergeCurrenciesWithDefaults(res.currencies));
      onNotifyRef.current(
        `Synced ${res.syncResult?.updatedCount || 0} live exchange rates from ${res.syncResult?.source || 'market FX feed'}.`,
        'ok'
      );
    } catch (err: any) {
      onNotifyRef.current(err?.message || 'Could not sync live exchange rates.', 'err');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2 ${
            statusBanner.tone === 'err'
              ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {statusBanner.tone === 'err' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            {statusBanner.text}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Daily FX Rate Auto-Sync Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Live Exchange Rate Auto-Sync
              </h3>
              {fxSync?.lastStatus === 'ok' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Synced
                </span>
              )}
              {fxSync?.lastStatus === 'error' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-3 h-3" />
                  Retry pending
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              Google Finance does not offer a free public JSON API, so live daily market FX rates are automatically
              fetched from reliable public FX feeds (ExchangeRate-API Open Access with jsDelivr fallback). You can also
              manually override any rate below.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSyncLive}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing Live Rates...' : 'Sync Live Rates Now'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 cursor-pointer">
            <span className="font-medium text-slate-700 dark:text-slate-200">Auto-Sync Daily</span>
            <input
              type="checkbox"
              checked={autoSyncEnabled}
              onChange={(e) => {
                setDirty(true);
                setAutoSyncEnabled(e.target.checked);
              }}
              className="w-4 h-4 accent-emerald-600"
            />
          </label>

          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5">
            <span className="font-medium text-slate-700 dark:text-slate-200">Refresh Interval</span>
            <select
              value={intervalHours}
              onChange={(e) => {
                setDirty(true);
                setIntervalHours(Number(e.target.value) || 24);
              }}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs"
            >
              <option value={6}>Every 6 hrs</option>
              <option value={12}>Every 12 hrs</option>
              <option value={24}>Every 24 hrs (Daily)</option>
              <option value={48}>Every 2 days</option>
              <option value={168}>Weekly</option>
            </select>
          </label>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 space-y-0.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Clock className="w-3 h-3" /> Last Synced
            </div>
            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
              {fmtTime(fxSync?.lastSyncedAt)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 space-y-0.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Next Auto-Sync</div>
            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
              {autoSyncEnabled ? fmtTime(fxSync?.nextSyncAt) : 'Paused'}
            </div>
          </div>
        </div>

        {(fxSync?.source || fxSync?.lastError) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            {fxSync?.source && (
              <span>
                Feed: <strong className="text-slate-700 dark:text-slate-200">{fxSync.source}</strong> · Updated{' '}
                {fxSync.updatedCount} currencies
              </span>
            )}
            {fxSync?.lastError && (
              <span className="text-rose-600 dark:text-rose-400">Last error: {fxSync.lastError}</span>
            )}
          </div>
        )}
      </div>

      {/* Default Currency & Actions Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-[240px]">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-rose-600" />
              Store Default Base Currency
            </label>
            <select
              value={defaultCode}
              onChange={(e) => handleSetDefault(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-medium outline-none focus:border-rose-500"
            >
              {draft.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500">
              {enabledCount} of {draft.length} world currencies enabled for visitors on the top bar switcher.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleBulk('common')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Enable Top 15
            </button>
            <button
              type="button"
              onClick={() => handleBulk('all')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Enable All ({draft.length})
            </button>
            <button
              type="button"
              onClick={() => handleBulk('only_default')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Only Default
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : dirty ? 'Save Currencies *' : 'Save Currencies'}
            </button>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, or symbol (e.g. INR, Euro, £)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs outline-none focus:border-rose-500"
            />
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
            {(['all', 'enabled', 'disabled'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`px-3 py-1 rounded-lg capitalize font-medium cursor-pointer transition-colors ${
                  filterMode === m
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Currencies Table */}
        <div className="overflow-x-auto max-h-[480px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs text-left">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 z-10">
              <tr>
                <th className="py-2.5 px-3">Active</th>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Currency Name</th>
                <th className="py-2.5 px-3">Symbol</th>
                <th className="py-2.5 px-3">Rate per 1 USD</th>
                <th className="py-2.5 px-3 text-right">Default</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((c) => {
                const isDef = c.code === defaultCode;
                const effEnabled = c.enabled || isDef;
                return (
                  <tr
                    key={c.code}
                    className={`${
                      isDef
                        ? 'bg-rose-50/40 dark:bg-rose-500/10'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggle(c.code)}
                        disabled={isDef}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                          effEnabled
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        } ${isDef ? 'cursor-not-allowed opacity-90' : 'cursor-pointer hover:opacity-80'}`}
                      >
                        {effEnabled ? <Check className="w-3 h-3" /> : null}
                        {effEnabled ? 'On' : 'Off'}
                      </button>
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-slate-100">{c.code}</td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{c.name}</td>
                    <td className="py-2 px-3 font-medium text-slate-600 dark:text-slate-400">{c.symbol}</td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="any"
                        min="0.000001"
                        value={c.code === 'USD' ? 1 : c.rateFromUsd}
                        disabled={c.code === 'USD'}
                        onChange={(e) => handleRateChange(c.code, e.target.value)}
                        className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs disabled:opacity-60 outline-none focus:border-rose-500"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      {isDef ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          Default
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(c.code)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:border-rose-500 hover:text-rose-600 cursor-pointer"
                        >
                          Set Default
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No currencies match &quot;{search}&quot;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Modal when Default Currency changes (rendered in document.body portal so nothing can clip/hide it) */}
      {pendingDefaultModal && typeof document !== 'undefined' && createPortal((() => {
        const oldCur = draft.find((c) => c.code === serverDefaultCode) || draft[0];
        const newCur = draft.find((c) => c.code === pendingDefaultModal) || draft[0];
        const ratio = oldCur.rateFromUsd > 0 ? newCur.rateFromUsd / oldCur.rateFromUsd : 1;
        const dec = newCur.decimals ?? 2;
        const fmtNew = (amt: number) => {
          const v = amt * ratio;
          return `${newCur.symbol}${v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
        };
        const previewItems: Array<{ label: string; oldAmt: number }> = [];
        const firstPlan = plans.find((p) => p.interval !== 'free' && Number(p.price) > 0);
        if (firstPlan) previewItems.push({ label: `Plan: ${firstPlan.name}`, oldAmt: Number(firstPlan.price) });
        const firstProd = products.find((p) => Number(p.price) > 0);
        if (firstProd) previewItems.push({ label: `Product: ${firstProd.name}`, oldAmt: Number(firstProd.price) });
        if (previewItems.length === 0) {
          previewItems.push({ label: 'Sample plan', oldAmt: 9.99 });
          previewItems.push({ label: 'Sample unlock', oldAmt: 1.99 });
        }
        return (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => !saving && setPendingDefaultModal(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Convert All Subscription &amp; Product Prices?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    You are changing the store&apos;s default base currency:
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPendingDefaultModal(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 flex items-center justify-center gap-3 text-sm font-bold">
                <span>
                  {oldCur.code} ({oldCur.symbol})
                </span>
                <ArrowRight className="w-4 h-4 text-rose-600" />
                <span className="text-rose-600 dark:text-rose-400">
                  {newCur.code} ({newCur.symbol})
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Live Preview (1 {oldCur.code} = {ratio.toFixed(ratio >= 10 ? 2 : 4)} {newCur.code})
                </div>
                {previewItems.map((it) => (
                  <div key={it.label} className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-400 truncate">{it.label}</span>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {oldCur.symbol}{it.oldAmt.toFixed(oldCur.decimals ?? 2)} → {fmtNew(it.oldAmt)}
                    </span>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Choose <strong>Yes, Convert All Prices</strong> to recalculate all subscription plans, shop products, compare prices, per-product subscription overrides, and one-time unlock prices right now.
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void commitSave(pendingDefaultModal, true)}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Converting & Saving...' : `Yes, Convert All Prices to ${newCur.code}`}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void commitSave(pendingDefaultModal, false)}
                  className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                >
                  No, Change Currency Only (Keep Numbers)
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPendingDefaultModal(null)}
                  className="w-full py-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })(), document.body)}
    </div>
  );
};
