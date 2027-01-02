import type {
  AdminCustomerRecord,
  AdminProviderStatusItem,
  AdminVaultFile,
  AuthMethodsConfig,
  AuthUser,
  EmailOutboxEntry,
  EmailSettingsConfig,
  EmailTemplateConfig,
  EmailTemplateId,
  EmailTemplatesMap,
  PublicAuthConfig,
  SiteConfig,
  SystemErrorLog,
  UserRole,
} from '../types';

export interface AdminStatusResponse {
  hasAdmin: boolean;
  passcodeConfigured: boolean;
  persistentSessionSecret?: boolean;
  sessionTimeoutDays?: number;
}

export interface AdminOverviewStats {
  totalCustomers: number;
  totalAdmins: number;
  activeFiles: number;
  totalVaultBytes: number;
  enabledAds: number;
  errorCount: number;
  retentionMinutes: number;
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function apiFetchPublicSiteConfig(): Promise<SiteConfig> {
  const data = await reqJson<{ config: SiteConfig }>('/api/site-config');
  return data.config;
}

export async function apiReportClientError(payload: {
  message: string;
  source?: string;
  path?: string;
  level?: 'error' | 'warn';
}): Promise<void> {
  try {
    await fetch('/api/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Never throw from error reporter
  }
}

export async function apiAdminStatus(): Promise<AdminStatusResponse> {
  return reqJson<AdminStatusResponse>('/api/admin/status');
}

export async function apiAdminBootstrap(payload: {
  name: string;
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<{ token: string; user: AuthUser }> {
  return reqJson('/api/admin/bootstrap', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, rememberMe: payload.rememberMe !== false }),
  });
}

export async function apiAdminPasscodeLogin(
  passcode: string,
  rememberMe = true
): Promise<{ token: string; user: AuthUser }> {
  return reqJson('/api/admin/passcode-login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode, rememberMe }),
  });
}

export async function apiAdminOverview(token: string): Promise<AdminOverviewStats> {
  return reqJson('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminUpdateSettings(
  token: string,
  patch: Partial<SiteConfig>
): Promise<SiteConfig> {
  const payload = JSON.stringify(patch);
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  let res = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers,
    body: payload,
  });
  // Some reverse proxies/WAFs drop PUT or hit a transient keep-alive reset with 502/503/504;
  // retry once using the identical POST /api/admin/settings handler.
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers,
      body: payload,
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data as { error?: string }).error ||
        (res.status === 502 || res.status === 503 || res.status === 504
          ? `Server gateway error (${res.status}) while saving settings. Please check server logs or retry.`
          : `Request failed (${res.status})`)
    );
  }
  return (data as { config: SiteConfig }).config;
}

export async function apiAdminListCustomers(token: string): Promise<AdminCustomerRecord[]> {
  const data = await reqJson<{ customers: AdminCustomerRecord[] }>('/api/admin/customers', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.customers;
}

export async function apiAdminCreateCustomer(
  token: string,
  payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string;
    company?: string;
    notes?: string;
    jobTitle?: string;
    website?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    taxId?: string;
    bio?: string;
    avatarUrl?: string;
    customFields?: Record<string, string>;
  }
): Promise<AdminCustomerRecord> {
  const data = await reqJson<{ customer: AdminCustomerRecord }>('/api/admin/customers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return data.customer;
}

export async function apiAdminUpdateCustomer(
  token: string,
  id: string,
  patch: {
    name?: string;
    email?: string;
    role?: UserRole;
    phone?: string;
    company?: string;
    notes?: string;
    jobTitle?: string;
    website?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    taxId?: string;
    bio?: string;
    avatarUrl?: string;
    customFields?: Record<string, string>;
    newPassword?: string;
  }
): Promise<AdminCustomerRecord> {
  const data = await reqJson<{ customer: AdminCustomerRecord }>(
    `/api/admin/customers/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    }
  );
  return data.customer;
}

export async function apiAdminDeleteCustomer(token: string, id: string): Promise<void> {
  await reqJson(`/api/admin/customers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminListFiles(token: string): Promise<AdminVaultFile[]> {
  const data = await reqJson<{ files: AdminVaultFile[] }>('/api/admin/files', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.files;
}

export async function apiAdminDeleteFile(token: string, id: string): Promise<void> {
  await reqJson(`/api/admin/files/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminPurgeFiles(
  token: string,
  mode: 'expired' | 'all'
): Promise<{ deleted: number }> {
  return reqJson('/api/admin/files/purge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ mode }),
  });
}

export async function apiAdminDownloadFile(
  token: string,
  id: string,
  filename: string
): Promise<void> {
  const res = await fetch(`/api/admin/files/${encodeURIComponent(id)}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error || 'File could not be downloaded.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function apiAdminGetLogs(token: string): Promise<SystemErrorLog[]> {
  const data = await reqJson<{ logs: SystemErrorLog[] }>('/api/admin/logs', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.logs;
}

export async function apiAdminClearLogs(token: string): Promise<void> {
  await reqJson('/api/admin/logs', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface AdminAuthEmailPayload {
  authMethods: AuthMethodsConfig;
  oauthStatuses: AdminProviderStatusItem[];
  emailSettings: EmailSettingsConfig;
  emailProviderStatuses: AdminProviderStatusItem[];
  emailTemplates: EmailTemplatesMap;
  outbox: EmailOutboxEntry[];
  callbackUrl: string;
}

export async function apiAdminGetAuthEmail(token: string): Promise<AdminAuthEmailPayload> {
  return reqJson('/api/admin/auth-email', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function apiAdminSaveAuthMethods(
  token: string,
  patch: Partial<AuthMethodsConfig>
): Promise<{ authMethods: AuthMethodsConfig; publicAuthConfig: PublicAuthConfig }> {
  return reqJson('/api/admin/auth-methods', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
}

export async function apiAdminSaveEmailSettings(
  token: string,
  patch: Partial<EmailSettingsConfig>
): Promise<{ emailSettings: EmailSettingsConfig }> {
  return reqJson('/api/admin/email/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
}

export async function apiAdminSaveEmailTemplates(
  token: string,
  templates: EmailTemplatesMap
): Promise<{ emailTemplates: EmailTemplatesMap }> {
  return reqJson('/api/admin/email/templates', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(templates),
  });
}

export async function apiAdminSendTestEmail(
  token: string,
  payload: { to: string; templateId: EmailTemplateId; template?: EmailTemplateConfig }
): Promise<{ entry: EmailOutboxEntry; previewHtml: string }> {
  return reqJson('/api/admin/email/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function apiAdminClearOutbox(token: string): Promise<void> {
  await reqJson('/api/admin/email/outbox', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface PhpBundleFile {
  filename: string;
  description: string;
  content: string;
}

export type DbTargetEngine = 'mysql' | 'postgresql' | 'nodejs';

export interface PublicDbSyncTarget {
  id: string;
  label: string;
  engine: DbTargetEngine;
  enabled: boolean;
  autoSync: boolean;
  intervalMinutes: number | null;
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
  hasPassword: boolean;
  localFolder?: string;
  formats?: Array<'json' | 'csv' | 'sql'>;
  builtIn?: boolean;
  lastSyncAt: number | null;
  lastSyncOk: boolean | null;
  lastSyncMessage: string;
  createdAt: number;
}

export interface DbSyncTargetInput {
  label: string;
  engine: DbTargetEngine;
  enabled: boolean;
  autoSync: boolean;
  intervalMinutes: number | null;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  clearPassword?: boolean;
  ssl?: boolean;
  localFolder?: string;
  formats?: Array<'json' | 'csv' | 'sql'>;
}

export interface DbSyncScheduleInfo {
  enabled: boolean;
  defaultIntervalMinutes: number;
  dailyTimes: string[];
  sourceTargetId: string;
  lastScheduledRunAt: number | null;
  lastDailySlotKey: string;
  nextRunAt: number | null;
  serverClock: string;
  serverTimezone: string;
}

export interface DbSyncHistoryEntry {
  id: string;
  timestamp: number;
  trigger: 'manual' | 'interval' | 'daily-time' | 'target-interval';
  sourceLabel: string;
  targetId: string;
  targetLabel: string;
  engine: DbTargetEngine;
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface DbSyncStatusResponse {
  activeEngine: string;
  activeLabel: string;
  targets: PublicDbSyncTarget[];
  schedule: DbSyncScheduleInfo;
  history: DbSyncHistoryEntry[];
  isSyncing: boolean;
  lastBackupAt: number | null;
  lastSyncAt: number | null;
  lastSyncSummary: string;
  hasLocalBackup: boolean;
}

export async function apiAdminFetchPhpBundle(token: string): Promise<{ files: PhpBundleFile[] }> {
  return reqJson('/api/admin/php-bundle', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function apiAdminDownloadBundleZip(token: string): Promise<void> {
  const res = await fetch('/api/admin/download-bundle', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || 'ZIP download failed.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'php-website-with-db.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function apiAdminDownloadConfigManualPdf(token: string): Promise<void> {
  const res = await fetch('/api/admin/config-manual.pdf', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || 'PDF manual download failed.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Configuration-Manual.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function apiAdminGetDbSyncStatus(token: string): Promise<DbSyncStatusResponse> {
  return reqJson('/api/admin/db-sync/status', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function apiAdminCreateDbTarget(
  token: string,
  payload: DbSyncTargetInput
): Promise<{ target: PublicDbSyncTarget; status: DbSyncStatusResponse }> {
  return reqJson('/api/admin/db-sync/targets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function apiAdminUpdateDbTarget(
  token: string,
  id: string,
  patch: Partial<DbSyncTargetInput>
): Promise<{ target: PublicDbSyncTarget; status: DbSyncStatusResponse }> {
  return reqJson(`/api/admin/db-sync/targets/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
}

export async function apiAdminDeleteDbTarget(
  token: string,
  id: string
): Promise<{ ok: boolean; status: DbSyncStatusResponse }> {
  return reqJson(`/api/admin/db-sync/targets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminSaveDbSchedule(
  token: string,
  payload: {
    enabled: boolean;
    defaultIntervalMinutes: number;
    dailyTimes: string[];
    sourceTargetId: string;
  }
): Promise<{ status: DbSyncStatusResponse }> {
  return reqJson('/api/admin/db-sync/schedule', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export interface DbTestConnectionResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  errorCode?: string;
  target?: {
    engine: DbTargetEngine;
    host: string;
    port: number;
    database: string;
    user: string;
    ssl: boolean;
    authMode: 'saved-or-input' | 'env-fallback' | 'empty' | 'local';
  };
  hints?: string[];
}

export async function apiAdminTestDbConnection(
  token: string,
  payload: Partial<DbSyncTargetInput> & { targetId?: string }
): Promise<DbTestConnectionResult> {
  return reqJson('/api/admin/db-sync/test', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function apiAdminRunDbSync(
  token: string,
  payload: { sourceTargetId?: string; targetIds?: string[] }
): Promise<{
  sourceLabel: string;
  results: Array<{
    targetId: string;
    label: string;
    engine: DbTargetEngine;
    ok: boolean;
    latencyMs: number;
    message: string;
  }>;
  status: DbSyncStatusResponse;
  safetyBackup?: { id: string; label?: string } | null;
  backupWarning?: string | null;
}> {
  return reqJson('/api/admin/db-sync/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export async function apiAdminClearDbSyncHistory(
  token: string
): Promise<{ ok: boolean; status: DbSyncStatusResponse }> {
  return reqJson('/api/admin/db-sync/history', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminRestoreBackup(
  token: string
): Promise<{ ok: boolean; config: SiteConfig; restoredAt: number }> {
  return reqJson('/api/admin/db-sync/restore', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface SslStatusResponse {
  forceSsl: boolean;
  sslUpgradeAssets: boolean;
  sslHstsEnabled: boolean;
  requestProtocol: 'http' | 'https';
  requestHost: string;
  isLocalhost: boolean;
  proxyForwardedProto: string;
  cfVisitor: string;
  forwardedSsl: string;
  appUrlEnv: string;
  cookieMode: 'secure' | 'http-only';
  effectiveOrigin: string;
  hstsActive: boolean;
  upgradeInsecureHeaderActive: boolean;
}

export interface SslTestResponse {
  ok: boolean;
  url: string;
  statusCode?: number;
  latencyMs?: number;
  message: string;
}

export async function apiAdminGetSslStatus(token: string): Promise<SslStatusResponse> {
  return reqJson('/api/admin/ssl-status', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
}

export async function apiAdminTestHttps(token: string): Promise<SslTestResponse> {
  return reqJson('/api/admin/ssl-test', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- CMS Posts & Pages API ---
export async function apiFetchPublicCms(): Promise<import('../types').CmsContentItem[]> {
  try {
    const data = await reqJson<{ items: import('../types').CmsContentItem[] }>('/api/cms/public', {
      cache: 'no-store',
    });
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function apiAdminListCms(
  token: string,
  type?: import('../types').CmsContentType
): Promise<import('../types').CmsContentItem[]> {
  const qs = type ? `?type=${encodeURIComponent(type)}` : '';
  const data = await reqJson<{ items: import('../types').CmsContentItem[] }>(`/api/admin/cms${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  return Array.isArray(data.items) ? data.items : [];
}

export async function apiAdminCreateCms(
  token: string,
  payload: Partial<import('../types').CmsContentItem>
): Promise<import('../types').CmsContentItem> {
  const data = await reqJson<{ item: import('../types').CmsContentItem }>('/api/admin/cms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return data.item;
}

export async function apiAdminUpdateCms(
  token: string,
  id: string,
  payload: Partial<import('../types').CmsContentItem>
): Promise<import('../types').CmsContentItem> {
  const data = await reqJson<{ item: import('../types').CmsContentItem }>(
    `/api/admin/cms/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
  return data.item;
}

export async function apiAdminDeleteCms(token: string, id: string): Promise<void> {
  await reqJson(`/api/admin/cms/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface AnalyticsClickRecord {
  id: string;
  eventType: 'pageview' | 'click';
  path: string;
  referrerUrl: string;
  referrerDomain: string;
  trafficType: 'organic' | 'referral' | 'social' | 'direct' | 'paid' | 'email';
  searchEngine: string;
  searchQuery: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  country: string;
  city: string;
  deviceType: string;
  browser: string;
  os: string;
  createdAt: number;
}

export interface AnalyticsSummaryResponse {
  totalClicks: number;
  uniqueVisitors: number;
  organicClicks: number;
  organicShare: number;
  referralClicks: number;
  directClicks: number;
  socialClicks: number;
  paidClicks: number;
  emailClicks: number;
  topSearchEngine: string;
  topCountry: string;
  timeline: Array<{
    date: string;
    total: number;
    organic: number;
    referral: number;
    direct: number;
    social: number;
    paid: number;
  }>;
  bySource: Array<{ name: string; value: number }>;
  bySearchEngine: Array<{ name: string; value: number }>;
  byCountry: Array<{ name: string; value: number }>;
  byDevice: Array<{ name: string; value: number }>;
  topWebsites: Array<{ name: string; value: number }>;
  topCities: Array<{ name: string; value: number }>;
  topPages: Array<{ name: string; value: number }>;
  recentClicks: AnalyticsClickRecord[];
}

export async function apiAdminGetAnalyticsSummary(
  token: string,
  opts: { days?: number; trafficType?: string; search?: string; limit?: number }
): Promise<AnalyticsSummaryResponse> {
  const qs = new URLSearchParams();
  if (opts.days && opts.days > 0) qs.set('days', String(opts.days));
  if (opts.trafficType && opts.trafficType !== 'all') qs.set('trafficType', opts.trafficType);
  if (opts.search) qs.set('search', opts.search);
  if (opts.limit) qs.set('limit', String(opts.limit));
  return reqJson<AnalyticsSummaryResponse>(`/api/admin/analytics/summary?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiAdminClearAnalytics(token: string): Promise<{ ok: boolean }> {
  return reqJson<{ ok: boolean }>('/api/admin/analytics/clear', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiCheckAdminRoute(pathname: string): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/check-admin-route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: pathname }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { isAdminRoute?: boolean };
    return Boolean(data.isAdminRoute);
  } catch {
    return false;
  }
}

export async function apiRequestAdminLink(
  email: string
): Promise<{ ok: boolean; message: string }> {
  return reqJson<{ ok: boolean; message: string }>('/api/auth/request-admin-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

export async function apiAdminGetAdminSlug(token: string): Promise<string> {
  const data = await reqJson<{ adminSlug: string }>('/api/admin/admin-slug', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.adminSlug || 'admin';
}

export async function apiAdminUpdateAdminSlug(
  token: string,
  adminSlug: string
): Promise<string> {
  const data = await reqJson<{ ok: boolean; adminSlug: string }>('/api/admin/admin-slug', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ adminSlug }),
  });
  return data.adminSlug;
}

