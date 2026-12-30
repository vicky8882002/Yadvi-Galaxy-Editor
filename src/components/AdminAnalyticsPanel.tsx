import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  RefreshCw,
  Search,
  Trash2,
  MousePointerClick,
} from 'lucide-react';
import {
  apiAdminClearAnalytics,
  apiAdminGetAnalyticsSummary,
  type AnalyticsSummaryResponse,
} from '../lib/adminApi';

interface AdminAnalyticsPanelProps {
  token: string;
  onNotify: (text: string, type?: 'ok' | 'err') => void;
}

const SOURCE_COLORS: Record<string, string> = {
  Organic: '#059669',
  Referral: '#4f46e5',
  Direct: '#64748b',
  Social: '#d97706',
  Paid: '#e11d48',
  Email: '#0284c7',
};

const FALLBACK_PALETTE = [
  '#059669',
  '#4f46e5',
  '#0284c7',
  '#d97706',
  '#e11d48',
  '#475569',
  '#0d9488',
  '#7c3aed',
];

const DATE_RANGES: Array<{ label: string; days: number }> = [
  { label: '24h', days: 1 },
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: 'All', days: 0 },
];

const TRAFFIC_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Sources' },
  { id: 'organic', label: 'Organic' },
  { id: 'referral', label: 'Referral' },
  { id: 'direct', label: 'Direct' },
  { id: 'social', label: 'Social' },
  { id: 'paid', label: 'Paid' },
  { id: 'email', label: 'Email' },
];

function sourceTextColor(type: string): string {
  const key = type.toLowerCase();
  if (key === 'organic') return 'text-emerald-700 dark:text-emerald-400';
  if (key === 'referral') return 'text-indigo-700 dark:text-indigo-400';
  if (key === 'social') return 'text-amber-700 dark:text-amber-400';
  if (key === 'paid') return 'text-rose-700 dark:text-rose-400';
  if (key === 'email') return 'text-sky-700 dark:text-sky-400';
  return 'text-slate-600 dark:text-slate-400';
}

function formatDateTime(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatShortDate(isoDay: string): string {
  if (!isoDay) return '';
  const parts = isoDay.split('-');
  if (parts.length !== 3) return isoDay;
  return `${parts[1]}/${parts[2]}`;
}

export const AdminAnalyticsPanel: React.FC<AdminAnalyticsPanelProps> = ({ token, onNotify }) => {
  const [days, setDays] = useState<number>(30);
  const [trafficType, setTrafficType] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [data, setData] = useState<AnalyticsSummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);
  const [clearing, setClearing] = useState<boolean>(false);

  // Debounce search input so typing feels responsive without spamming requests
  useEffect(() => {
    const id = window.setTimeout(() => setSearchQuery(searchInput.trim()), 260);
    return () => window.clearTimeout(id);
  }, [searchInput]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiAdminGetAnalyticsSummary(token, {
        days,
        trafficType,
        search: searchQuery,
        limit: 200,
      });
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load traffic analytics.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [token, days, trafficType, searchQuery]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (days > 0) qs.set('days', String(days));
      if (trafficType && trafficType !== 'all') qs.set('trafficType', trafficType);
      if (searchQuery) qs.set('search', searchQuery);
      const res = await fetch(`/api/admin/analytics/export.csv?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Could not export analytics CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `traffic-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Exported traffic analytics CSV.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV export failed.', 'err');
    } finally {
      setExporting(false);
    }
  };

  const handleClearConfirmed = async () => {
    setClearing(true);
    try {
      await apiAdminClearAnalytics(token);
      setConfirmClear(false);
      onNotify('Cleared all recorded visitor analytics.');
      await loadSummary();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not clear analytics.', 'err');
    } finally {
      setClearing(false);
    }
  };

  const sourceChartData = useMemo(() => data?.bySource || [], [data]);
  const engineChartData = useMemo(() => data?.bySearchEngine || [], [data]);
  const countryChartData = useMemo(() => (data?.byCountry || []).slice(0, 8), [data]);
  const timelineChartData = useMemo(
    () => (data?.timeline || []).map((p) => ({ ...p, shortDate: formatShortDate(p.date) })),
    [data]
  );

  const totalForShare = data?.totalClicks || 0;

  return (
    <div className="space-y-6">
      {/* Header & Primary Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Traffic &amp; Click Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Track clicks, organic search visits, referring websites, countries, cities, and timestamps. Raw IP addresses are never stored.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exporting || !data || data.totalClicks === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={!data || data.totalClicks === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Data
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Segmented Buttons */}
            <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
              {DATE_RANGES.map((r) => (
                <button
                  key={r.days}
                  type="button"
                  onClick={() => setDays(r.days)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    days === r.days
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Traffic Source Filter Select */}
            <select
              aria-label="Filter by traffic source"
              value={trafficType}
              onChange={(e) => setTrafficType(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              {TRAFFIC_FILTERS.map((tf) => (
                <option key={tf.id} value={tf.id}>
                  {tf.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search site, engine, country, city..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="text-xs font-semibold underline whitespace-nowrap cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !data ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
            <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          </div>
        </div>
      ) : data && data.totalClicks === 0 ? (
        /* Empty State */
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
          <MousePointerClick className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No matching clicks recorded yet
          </h3>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {searchQuery || trafficType !== 'all' || days > 0
              ? 'Try widening your date range or clearing filters to view earlier visits.'
              : 'Visitor pageviews, search engine referrals, countries, and cities are recorded automatically as people browse your public pages.'}
          </p>
          {(searchQuery || trafficType !== 'all' || days !== 0) && (
            <button
              type="button"
              onClick={() => {
                setDays(0);
                setTrafficType('all');
                setSearchInput('');
                setSearchQuery('');
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
            >
              Show All Time
            </button>
          )}
        </div>
      ) : data ? (
        <>
          {/* 4-Column Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Clicks &amp; Visits</div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {data.totalClicks.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {data.directClicks.toLocaleString()} direct · {data.referralClicks.toLocaleString()} referral
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Unique Visitors</div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {data.uniqueVisitors.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {data.socialClicks.toLocaleString()} social · {data.paidClicks.toLocaleString()} paid
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Organic Search Clicks</div>
              <div className="mt-2 text-2xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {data.organicClicks.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {data.organicShare}% of total traffic
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Top Engine &amp; Country</div>
              <div className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100 truncate">
                {data.topSearchEngine}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                Top country: {data.topCountry}
              </div>
            </div>
          </div>

          {/* Primary Charts Row: Timeline Graph + Traffic Source Pie Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Clicks Over Time</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Daily total visits compared with organic search clicks</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-indigo-600 inline-block" /> Total
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-emerald-600 inline-block" /> Organic
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-amber-600 inline-block" /> Referral
                  </span>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timelineChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <defs>
                      <linearGradient id="anaTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="anaOrganic" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.24} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                    <XAxis
                      dataKey="shortDate"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Area type="monotone" dataKey="total" name="Total Clicks" stroke="#4f46e5" strokeWidth={2} fill="url(#anaTotal)" />
                    <Area type="monotone" dataKey="organic" name="Organic Clicks" stroke="#059669" strokeWidth={2} fill="url(#anaOrganic)" />
                    <Area type="monotone" dataKey="referral" name="Referral Clicks" stroke="#d97706" strokeWidth={1.5} fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Traffic Source Share</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Organic vs direct, referral, social &amp; paid</p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sourceChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={70}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {sourceChartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={SOURCE_COLORS[entry.name] || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {sourceChartData.map((entry, idx) => {
                  const pct = totalForShare > 0 ? Math.round((entry.value / totalForShare) * 1000) / 10 : 0;
                  const swatch = SOURCE_COLORS[entry.name] || FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
                  return (
                    <div key={entry.name} className="flex items-center justify-between py-1.5">
                      <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: swatch }} />
                        {entry.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {entry.value.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Secondary Charts Row: Search Engines Pie + Countries Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Search Engines</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Organic and paid clicks grouped by search engine</p>
              {engineChartData.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No search engine referrals recorded in this range yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={engineChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={68}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {engineChartData.map((entry, idx) => (
                            <Cell key={entry.name} fill={FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            border: '1px solid #334155',
                            borderRadius: '8px',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {engineChartData.map((entry, idx) => (
                      <div key={entry.name} className="flex items-center justify-between py-1.5">
                        <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length] }}
                          />
                          {entry.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {entry.value.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Clicks by Country</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Detected via proxy geo headers, IP geolocation, and timezone fallback</p>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={countryChartData}
                    layout="vertical"
                    margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={76}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" name="Clicks" fill="#4f46e5" radius={[0, 4, 4, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Ranked Breakdown Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Top Referring Websites</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.topWebsites.slice(0, 8).map((row) => (
                  <div key={row.name} className="flex items-center justify-between gap-2 py-2">
                    <span className="truncate text-slate-700 dark:text-slate-300">{row.name}</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {row.value.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Top Cities</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.topCities.slice(0, 8).map((row) => (
                  <div key={row.name} className="flex items-center justify-between gap-2 py-2">
                    <span className="truncate text-slate-700 dark:text-slate-300">{row.name}</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {row.value.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">Top Visited Pages</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.topPages.slice(0, 8).map((row) => (
                  <div key={row.name} className="flex items-center justify-between gap-2 py-2">
                    <span className="truncate font-mono text-slate-700 dark:text-slate-300">{row.name}</span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
                      {row.value.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Full Recent Clicks Log Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Clicks &amp; Visits
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing {data.recentClicks.length.toLocaleString()} of {data.totalClicks.toLocaleString()} records
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 whitespace-nowrap">Date &amp; Time</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Page</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Source</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Website / Referrer</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Search Engine</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Country</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">City</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Device</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {data.recentClicks.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTime(ev.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800 dark:text-slate-200 max-w-[180px] truncate">
                        {ev.path}
                      </td>
                      <td className={`py-2.5 px-4 font-medium capitalize whitespace-nowrap ${sourceTextColor(ev.trafficType)}`}>
                        {ev.trafficType}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-[180px] truncate">
                        {ev.referrerDomain || 'direct'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-[160px] truncate">
                        {ev.searchEngine ? (
                          <span>
                            {ev.searchEngine}
                            {ev.searchQuery ? <span className="text-slate-400"> · {ev.searchQuery}</span> : null}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {ev.country || 'Unknown'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {ev.city || 'Unknown'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {ev.deviceType} · {ev.browser}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {/* Clear Confirmation Modal */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Clear all analytics records?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              This removes every recorded click and visit from the dashboard and syncs the cleared state. Export CSV first if you want a copy.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearConfirmed()}
                disabled={clearing}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {clearing ? 'Clearing...' : 'Clear Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
