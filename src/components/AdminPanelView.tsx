import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Palette,
  FileCode2,
  Megaphone,
  Users,
  HardDrive,
  AlertTriangle,
  Plus,
  Trash2,
  Edit3,
  Download,
  RefreshCw,
  Check,
  Copy,
  ShieldCheck,
  Upload,
  X,
  Search,
  Save,
  Lock,
  ExternalLink,
  RotateCcw,
  KeyRound,
  Mail,
  Sparkles,
  LayoutGrid,
  FileArchive,
  Menu as MenuIconLucide,
  Newspaper,
  Link2,
  FileText,
  ShoppingBag,
  LayoutTemplate,
  Database,
  BarChart3,
} from 'lucide-react';
import { AdminAuthEmailPanels } from './AdminAuthEmailPanels';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';
import { AdminPhpExportPanel } from './AdminPhpExportPanel';
import { AdminBackupRestoreFailoverPanel } from './AdminBackupRestoreFailoverPanel';
import { AdminMenuBuilderPanel } from './AdminMenuBuilderPanel';
import { AdminCmsPanel } from './AdminCmsPanel';
import { AdminToolSlugsPanel } from './AdminToolSlugsPanel';
import { AdminAdsTxtPanel } from './AdminAdsTxtPanel';
import { AdminEcommercePanel } from './AdminEcommercePanel';
import { AdminPopupPanel } from './AdminPopupPanel';
import {
  apiAdminBootstrap,
  apiAdminClearLogs,
  apiAdminCreateCustomer,
  apiAdminDeleteCustomer,
  apiAdminDeleteFile,
  apiAdminDownloadFile,
  apiAdminGetLogs,
  apiAdminListCms,
  apiAdminListCustomers,
  apiAdminListFiles,
  apiAdminOverview,
  apiAdminPasscodeLogin,
  apiAdminPurgeFiles,
  apiAdminStatus,
  apiAdminUpdateCustomer,
  apiAdminUpdateSettings,
  type AdminOverviewStats,
  type AdminStatusResponse,
} from '../lib/adminApi';
import { formatBytes, formatCountdown } from '../lib/api';
import { parseAdSenseSnippet } from './AdUnitSlot';
import type {
  AdFormat,
  AdminCustomerRecord,
  AdminVaultFile,
  AuthUser,
  CmsContentItem,
  PublicAuthConfig,
  SiteConfig,
  SystemErrorLog,
  UserRole,
} from '../types';
import { DEFAULT_HEADER_MENU } from '../data/defaultHeaderMenu';

type AdminSection =
  | 'overview'
  | 'analytics'
  | 'branding'
  | 'menu-builder'
  | 'tool-slugs'
  | 'posts'
  | 'pages'
  | 'footer-seo'
  | 'ads'
  | 'popups'
  | 'ecommerce'
  | 'customers'
  | 'files'
  | 'logs'
  | 'auth-methods'
  | 'email-providers'
  | 'email-designer'
  | 'login-designs'
  | 'php-export'
  | 'backups-failover';

const ADMIN_SECTION_STORAGE_KEY = 'yadvi-galaxy-admin-section';
const ADMIN_AUTO_REFRESH_KEY = 'yadvi-galaxy-admin-auto-refresh';
const ONE_HOUR_MS = 60 * 60 * 1000;
const VALID_ADMIN_SECTIONS = new Set<AdminSection>([
  'overview',
  'analytics',
  'branding',
  'menu-builder',
  'tool-slugs',
  'posts',
  'pages',
  'footer-seo',
  'ads',
  'popups',
  'ecommerce',
  'customers',
  'files',
  'logs',
  'auth-methods',
  'email-providers',
  'email-designer',
  'login-designs',
  'php-export',
  'backups-failover',
]);

function readInitialAdminSection(): AdminSection {
  if (typeof window === 'undefined') return 'overview';
  try {
    const param = new URLSearchParams(window.location.search).get('section') as AdminSection | null;
    if (param && VALID_ADMIN_SECTIONS.has(param)) return param;
    const saved = window.localStorage.getItem(ADMIN_SECTION_STORAGE_KEY) as AdminSection | null;
    if (saved && VALID_ADMIN_SECTIONS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'overview';
}

interface AdminPanelViewProps {
  user: AuthUser | null;
  token: string | null;
  authChecking?: boolean;
  siteConfig: SiteConfig;
  onConfigSaved: (next: SiteConfig) => void;
  onCmsUpdated?: (next: CmsContentItem[]) => void;
  onPublicAuthUpdated?: (next: PublicAuthConfig) => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onLogout?: () => void;
  onRequireLogin: () => void;
  onBackToSite: () => void;
  onMonetizationUpdated?: (newDefaultCode?: string) => void;
}

const ACCENT_OPTIONS: Array<{ id: SiteConfig['accentColor']; label: string; swatch: string }> = [
  { id: 'rose', label: 'Rose', swatch: 'bg-rose-600' },
  { id: 'indigo', label: 'Indigo', swatch: 'bg-indigo-600' },
  { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-600' },
  { id: 'amber', label: 'Amber', swatch: 'bg-amber-600' },
  { id: 'slate', label: 'Slate', swatch: 'bg-slate-800' },
];

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  user,
  token,
  authChecking = false,
  siteConfig,
  onConfigSaved,
  onCmsUpdated,
  onPublicAuthUpdated,
  onAuthenticated,
  onLogout,
  onRequireLogin,
  onBackToSite,
  onMonetizationUpdated,
}) => {
  const [section, setSectionState] = useState<AdminSection>(readInitialAdminSection);
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const setSection = useCallback((next: AdminSection) => {
    setSectionState(next);
    try {
      window.localStorage.setItem(ADMIN_SECTION_STORAGE_KEY, next);
      const url = new URL(window.location.href);
      url.searchParams.set('section', next);
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // ignore history/storage errors
    }
  }, []);

  useEffect(() => {
    // Ensure the URL reflects the persisted section on refresh so bookmarking/reloading preserves it
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('section') !== section) {
        url.searchParams.set('section', section);
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
      window.localStorage.setItem(ADMIN_SECTION_STORAGE_KEY, section);
    } catch {
      // ignore
    }
  }, [section]);

  useEffect(() => {
    const onPop = () => {
      const param = new URLSearchParams(window.location.search).get('section') as AdminSection | null;
      if (param && VALID_ADMIN_SECTIONS.has(param)) {
        setSectionState(param);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // First-run bootstrap & passcode login states
  const [bootName, setBootName] = useState('');
  const [bootEmail, setBootEmail] = useState('');
  const [bootPass, setBootPass] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminRememberMe, setAdminRememberMe] = useState(true);

  // Admin data states
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [draft, setDraft] = useState<SiteConfig>(siteConfig);
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [files, setFiles] = useState<AdminVaultFile[]>([]);
  const [logs, setLogs] = useState<SystemErrorLog[]>([]);
  const [now, setNow] = useState(Date.now());
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ADMIN_AUTO_REFRESH_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Search / filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [logLevel, setLogLevel] = useState<'all' | 'error' | 'warn' | 'info'>('all');
  const [logSearch, setLogSearch] = useState('');

  // Ad snippet paste parser
  const [snippetInput, setSnippetInput] = useState('');
  const [snippetTarget, setSnippetTarget] = useState(siteConfig.adSlots[0]?.id || 'home_mid');
  const [copiedShortcode, setCopiedShortcode] = useState<string | null>(null);

  // CMS Posts & Pages state
  const [cmsItems, setCmsItems] = useState<CmsContentItem[]>([]);

  // Customer modals
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<AdminCustomerRecord | null>(null);
  const [custForm, setCustForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'customer' as UserRole,
    phone: '',
    company: '',
    notes: '',
  });
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    run: () => Promise<void>;
  } | null>(null);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);

  const onCmsUpdatedRef = useRef(onCmsUpdated);
  useEffect(() => {
    onCmsUpdatedRef.current = onCmsUpdated;
  }, [onCmsUpdated]);

  const userRole = user?.role;
  const isAdmin = Boolean(token && userRole === 'admin');

  useEffect(() => {
    setDraft(siteConfig);
  }, [siteConfig]);

  useEffect(() => {
    apiAdminStatus()
      .then(setStatus)
      .catch(() => setStatus({ hasAdmin: true, passcodeConfigured: false }));
  }, [user?.id, user?.role]);

  // Only tick countdown timestamps every 60s when viewing Customer Files (never re-render the whole admin every 1s)
  useEffect(() => {
    if (section !== 'files') return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [section]);

  const flash = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3500);
  }, []);

  const loadAllAdminData = useCallback(async (manual = false) => {
    if (!token || userRole !== 'admin') return;
    setBusy(true);
    try {
      const [ov, custs, fls, lgs, cms] = await Promise.all([
        apiAdminOverview(token),
        apiAdminListCustomers(token),
        apiAdminListFiles(token),
        apiAdminGetLogs(token),
        apiAdminListCms(token).catch(() => [] as CmsContentItem[]),
      ]);
      const ts = Date.now();
      setStats(ov);
      setCustomers(custs);
      setFiles(fls);
      setLogs(lgs);
      setCmsItems(cms);
      setNow(ts);
      setLastRefreshedAt(ts);
      if (manual) {
        setRefreshKey((k) => k + 1);
      }
      onCmsUpdatedRef.current?.(cms.filter((it) => it.status === 'published'));
    } catch (err: any) {
      flash(err?.message || 'Could not load admin dashboard data.', 'err');
    } finally {
      setBusy(false);
    }
  }, [token, userRole, flash]);

  const initialLoadedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isAdmin || !token) {
      initialLoadedForRef.current = null;
      return;
    }
    if (initialLoadedForRef.current === token) return;
    initialLoadedForRef.current = token;
    void loadAllAdminData(false);
  }, [isAdmin, token, loadAllAdminData]);

  // Optional 1-hour auto-refresh (OFF by default until toggled ON by admin)
  useEffect(() => {
    try {
      window.localStorage.setItem(ADMIN_AUTO_REFRESH_KEY, String(autoRefreshEnabled));
    } catch {
      // ignore storage errors
    }
    if (!isAdmin || !autoRefreshEnabled) return;
    const id = window.setInterval(() => {
      void loadAllAdminData(true);
    }, ONE_HOUR_MS);
    return () => window.clearInterval(id);
  }, [isAdmin, autoRefreshEnabled, loadAllAdminData]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiAdminBootstrap({
        name: bootName,
        email: bootEmail,
        password: bootPass,
        rememberMe: adminRememberMe,
      });
      onAuthenticated(res.token, res.user);
      flash('Administrator account created.');
    } catch (err: any) {
      flash(err?.message || 'Could not set up admin account.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiAdminPasscodeLogin(adminPasscode, adminRememberMe);
      setAdminPasscode('');
      onAuthenticated(res.token, res.user);
      flash('Signed in as Administrator.');
    } catch (err: any) {
      flash(err?.message || 'Invalid admin passcode.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (patch?: Partial<SiteConfig>) => {
    if (!token) return;
    setBusy(true);
    try {
      const updated = await apiAdminUpdateSettings(token, patch || draft);
      onConfigSaved(updated);
      setDraft(updated);
      const ov = await apiAdminOverview(token);
      setStats(ov);
      flash('Site settings saved and published live.');
    } catch (err: any) {
      flash(err?.message || 'Could not save settings.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleImageUpload = (file: File, target: 'logoUrl' | 'heroImageUrl') => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      flash('Upload a PNG, JPG, WEBP, or GIF raster image.', 'err');
      return;
    }
    if (file.size > 320 * 1024) {
      flash('Image must be under 320 KB. Resize it first in Image Resizer.', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((d) => ({ ...d, [target]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleParseAdSnippet = () => {
    const parsed = parseAdSenseSnippet(snippetInput);
    if (!parsed.clientId && !parsed.slotId) {
      flash('No valid ca-pub-... client ID or data-ad-slot found in snippet.', 'err');
      return;
    }
    setDraft((d) => ({
      ...d,
      adsenseEnabled: true,
      adsenseClientId: parsed.clientId || d.adsenseClientId,
      adSlots: d.adSlots.map((s) =>
        s.id === snippetTarget
          ? { ...s, slotId: parsed.slotId || s.slotId, enabled: true }
          : s
      ),
    }));
    setSnippetInput('');
    flash(
      `Extracted ${parsed.clientId ? `Client ${parsed.clientId}` : ''}${
        parsed.clientId && parsed.slotId ? ' & ' : ''
      }${parsed.slotId ? `Slot ${parsed.slotId}` : ''}. Click Save Changes to publish.`
    );
  };

  const openAddCustomer = () => {
    setEditingCustomer(null);
    setCustForm({
      name: '',
      email: '',
      password: '',
      role: 'customer',
      phone: '',
      company: '',
      notes: '',
    });
    setCustomerModalOpen(true);
  };

  const openEditCustomer = (c: AdminCustomerRecord) => {
    setEditingCustomer(c);
    setCustForm({
      name: c.name,
      email: c.email,
      password: '',
      role: c.role,
      phone: c.phone || '',
      company: c.company || '',
      notes: c.notes || '',
    });
    setCustomerModalOpen(true);
  };

  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    try {
      if (editingCustomer) {
        await apiAdminUpdateCustomer(token, editingCustomer.id, {
          name: custForm.name,
          email: custForm.email,
          role: custForm.role,
          phone: custForm.phone,
          company: custForm.company,
          notes: custForm.notes,
          newPassword: custForm.password || undefined,
        });
        flash('Customer profile updated.');
      } else {
        await apiAdminCreateCustomer(token, custForm);
        flash('Customer account created.');
      }
      setCustomerModalOpen(false);
      await loadAllAdminData();
    } catch (err: any) {
      flash(err?.message || 'Could not save customer.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleExportLogs = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yadvi-galaxy-error-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // --- Session Restore Wait ---
  if (authChecking) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3 text-sm text-slate-600 dark:text-slate-300 shadow-sm">
          <RefreshCw className="w-4 h-4 animate-spin text-rose-600" />
          Restoring session...
        </div>
      </div>
    );
  }

  // --- Gatekeeper Screens (before Admin Auth) ---
  if (!isAdmin) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Admin Dashboard
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {siteConfig.brandName} Backend Management
              </p>
            </div>
          </div>

          {notice && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-xs ${
                notice.type === 'err'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {notice.text}
            </div>
          )}

          {status?.passcodeConfigured ? (
            <form onSubmit={handlePasscodeLogin} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Enter the server-configured admin passcode to manage site content, Google Ads, customers, vault files, and error logs.
              </p>
              <input
                type="password"
                required
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Admin passcode"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={adminRememberMe}
                  onChange={(e) => setAdminRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 accent-rose-600"
                />
                Remember me for 30 days (auto-renews while active)
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Unlock Admin Panel'}
              </button>
            </form>
          ) : status && !status.hasAdmin ? (
            <form onSubmit={handleBootstrap} className="space-y-3.5">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong>First-run setup:</strong> No administrator account exists yet. Create the initial admin account below to lock the backend to your credentials.
              </p>
              <input
                type="text"
                required
                value={bootName}
                onChange={(e) => setBootName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="email"
                required
                value={bootEmail}
                onChange={(e) => setBootEmail(e.target.value)}
                placeholder="Admin email"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="password"
                required
                minLength={8}
                value={bootPass}
                onChange={(e) => setBootPass(e.target.value)}
                placeholder="Strong password (min 8 chars)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={adminRememberMe}
                  onChange={(e) => setAdminRememberMe(e.target.checked)}
                  className="h-3.5 w-3.5 accent-rose-600"
                />
                Remember me for 30 days (auto-renews while active)
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create Initial Admin Account'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 p-3 text-xs text-slate-600 dark:text-slate-300">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {user
                    ? `Signed in as ${user.email} (${user.role}). Administrator privileges are required to open this backend.`
                    : 'Sign in with an administrator account to access site settings, Google Ads, customer management, vault cleanup, and error logs.'}
                </span>
              </div>
              <button
                type="button"
                onClick={onRequireLogin}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                {user ? 'Switch Account' : 'Sign in as Administrator'}
              </button>
            </div>
          )}

          {status && (
            <div
              className={`rounded-lg border px-3 py-2 text-[11px] leading-relaxed ${
                status.persistentSessionSecret
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
              }`}
            >
              {status.persistentSessionSecret ? (
                <>30-day auto-renewing login is active and survives GitHub imports &amp; redeploys. Only 30 idle days will sign you out.</>
              ) : (
                <>
                  <strong>Why logins reset on GitHub import:</strong> Set <code className="font-mono font-semibold">SESSION_SECRET</code> (16+ characters) in your server Secrets / <code className="font-mono">.env</code> and keep <code className="font-mono">YADVI_DATA_DIR</code> outside your Git folder so your 30-day session survives redeploys.
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onBackToSite}
            className="w-full text-center text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            &larr; Return to {siteConfig.brandName}
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'analytics', label: 'Traffic & Clicks', icon: BarChart3 },
    { id: 'branding', label: 'Home & Branding', icon: Palette },
    { id: 'menu-builder', label: 'Menu Builder', icon: MenuIconLucide },
    { id: 'tool-slugs', label: 'Tool Headers & Slugs', icon: Link2 },
    {
      id: 'posts',
      label: 'Posts (Blog)',
      icon: Newspaper,
      badge: cmsItems.filter((it) => it.type === 'post').length,
    },
    {
      id: 'pages',
      label: 'Pages',
      icon: FileText,
      badge: cmsItems.filter((it) => it.type === 'page').length,
    },
    { id: 'footer-seo', label: 'Footer & SEO', icon: FileCode2 },
    { id: 'ads', label: 'Google Ads & ads.txt', icon: Megaphone, badge: stats?.enabledAds || 0 },
    { id: 'popups', label: 'Top Bar & Popups (200)', icon: LayoutTemplate, badge: 200 },
    { id: 'ecommerce', label: 'Store, Plans & Quotas', icon: ShoppingBag },
    { id: 'auth-methods', label: 'Sign-In Methods', icon: KeyRound },
    { id: 'email-providers', label: 'Email Providers', icon: Mail },
    { id: 'email-designer', label: 'Email Designer', icon: Sparkles },
    { id: 'login-designs', label: 'Login Designs (200)', icon: LayoutGrid, badge: 200 },
    { id: 'php-export', label: 'PHP + MySQL Export', icon: FileArchive },
    { id: 'backups-failover', label: 'Backups (30d) & Failover', icon: Database },
    { id: 'customers', label: 'Customers', icon: Users, badge: stats?.totalCustomers || 0 },
    { id: 'files', label: 'Customer Files', icon: HardDrive, badge: stats?.activeFiles || 0 },
    { id: 'logs', label: 'Error Logs', icon: AlertTriangle, badge: stats?.errorCount || 0 },
  ];

  const filteredCustomers = customers.filter((c) => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.company || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    );
  });

  const filteredFiles = files.filter((f) => {
    const q = fileSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.ownerEmail.toLowerCase().includes(q) ||
      f.ownerName.toLowerCase().includes(q) ||
      f.tool.toLowerCase().includes(q)
    );
  });

  const filteredLogs = logs.filter((l) => {
    if (logLevel !== 'all' && l.level !== logLevel) return false;
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.message.toLowerCase().includes(q) ||
      l.source.toLowerCase().includes(q) ||
      (l.path || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-slate-100 dark:bg-slate-950">
      {/* Classic WordPress-style dark backend sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-slate-900 text-slate-200 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-white truncate">{siteConfig.brandName}</div>
            <div className="text-[11px] text-slate-400">Admin Backend</div>
          </div>
          <button
            type="button"
            onClick={onBackToSite}
            title="View live site"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1 p-2.5 overflow-x-auto lg:overflow-x-visible" aria-label="Admin menu">
          {navItems.map((it) => {
            const Icon = it.icon;
            const active = section === it.id;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => setSection(it.id)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {it.label}
                </span>
                {typeof it.badge === 'number' && it.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {it.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1.5">
          <div className="font-medium text-slate-200 truncate">Hi, {user?.name}</div>
          <div className="truncate">{user?.email}</div>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 hover:underline cursor-pointer"
            >
              Log out
            </button>
          )}
        </div>
      </aside>

      {/* Main Backend Workspace */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {navItems.find((n) => n.id === section)?.label}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {lastRefreshedAt && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mr-1">
                Updated {new Date(lastRefreshedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <label
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer select-none transition-colors ${
                autoRefreshEnabled
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
              title="Automatically refresh dashboard data once every 1 hour"
            >
              <input
                type="checkbox"
                checked={autoRefreshEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoRefreshEnabled(next);
                  flash(
                    next
                      ? 'Auto-refresh enabled (every 1 hour).'
                      : 'Auto-refresh turned off. Use Manual Refresh anytime.'
                  );
                }}
                className="accent-emerald-600 w-3.5 h-3.5"
              />
              <span>Auto-Refresh (1h): {autoRefreshEnabled ? 'On' : 'Off'}</span>
            </label>
            <button
              type="button"
              onClick={() => void loadAllAdminData(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              Manual Refresh
            </button>
            {(section === 'branding' || section === 'footer-seo' || section === 'ads' || section === 'popups') && (
              <button
                type="button"
                onClick={() => handleSaveSettings()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Changes
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium border ${
              notice.type === 'err'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* --- 1. OVERVIEW --- */}
        {section === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Registered Customers</div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums">{stats?.totalCustomers ?? 0}</div>
                <div className="mt-1 text-[11px] text-slate-500">{stats?.totalAdmins ?? 0} admin account(s)</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Active 30-Day Files</div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums">{stats?.activeFiles ?? 0}</div>
                <div className="mt-1 text-[11px] text-slate-500">{formatBytes(stats?.totalVaultBytes ?? 0)} on server</div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Active Ad Placements</div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums">{stats?.enabledAds ?? 0}</div>
                <div className="mt-1 text-[11px] text-slate-500">
                  {draft.adsenseClientId || 'No AdSense ID set'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Logged Errors</div>
                <div className="mt-2 text-2xl font-bold font-mono tabular-nums">{stats?.errorCount ?? 0}</div>
                <div className="mt-1 text-[11px] text-slate-500">{logs.length} total log entries</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-semibold">Quick Backend Actions</h2>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setSection('branding')}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Edit Homepage &amp; Logo
                </button>
                <button
                  type="button"
                  onClick={() => setSection('ads')}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Configure Google Ads
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSection('customers');
                    openAddCustomer();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                >
                  + Add Customer Manually
                </button>
                <button
                  type="button"
                  onClick={() => setSection('files')}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Manage Customer Files
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- 2. HOME & BRANDING --- */}
        {section === 'branding' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <h2 className="text-base font-semibold">Brand Name &amp; Logo</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Brand Word 1</span>
                  <input
                    type="text"
                    value={draft.brandFirst}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        brandFirst: e.target.value,
                        brandName: `${e.target.value} ${d.brandAccent}`.trim(),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Brand Accent Word</span>
                  <input
                    type="text"
                    value={draft.brandAccent}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        brandAccent: e.target.value,
                        brandName: `${d.brandFirst} ${e.target.value}`.trim(),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
                <div className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300 block">Theme Accent</span>
                  <div className="flex items-center gap-2 pt-1">
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, accentColor: opt.id }))}
                        title={opt.label}
                        className={`w-7 h-7 rounded-full ${opt.swatch} cursor-pointer ring-offset-2 dark:ring-offset-slate-900 ${
                          draft.accentColor === opt.id ? 'ring-2 ring-slate-900 dark:ring-white' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300 block">Custom Logo Image (PNG / JPG / WEBP, max 320 KB)</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageUpload(f, 'logoUrl');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo
                    </button>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, logoUrl: '' }))}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset to text
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={draft.logoUrl.startsWith('data:') ? '' : draft.logoUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, logoUrl: e.target.value }))}
                    placeholder="Or paste https://... logo URL"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 min-h-[90px]">
                  <div className="flex items-center gap-2.5">
                    {draft.logoUrl && (
                      <img src={draft.logoUrl} alt="Logo preview" className="h-9 w-auto max-w-[140px] object-contain rounded" />
                    )}
                    <span className="text-xl font-bold tracking-tight">
                      {draft.brandFirst}{' '}
                      <span className="text-rose-600">{draft.brandAccent}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Announcement Bar</h2>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.announcementEnabled}
                    onChange={(e) => setDraft((d) => ({ ...d, announcementEnabled: e.target.checked }))}
                    className="accent-rose-600"
                  />
                  <span>Show top bar</span>
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={draft.announcementText}
                  onChange={(e) => setDraft((d) => ({ ...d, announcementText: e.target.value }))}
                  placeholder="e.g. New: Convert Scanned PDFs with OCR for free!"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={draft.announcementUrl}
                  onChange={(e) => setDraft((d) => ({ ...d, announcementUrl: e.target.value }))}
                  placeholder="Optional link (/convert/ocr-searchable or https://...)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
              <h2 className="text-base font-semibold">Homepage Hero Editor</h2>
              <label className="block space-y-1">
                <span className="font-medium">Top Eyebrow Text</span>
                <input
                  type="text"
                  value={draft.heroBadge}
                  onChange={(e) => setDraft((d) => ({ ...d, heroBadge: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Main Headline (H1)</span>
                <input
                  type="text"
                  value={draft.heroTitle}
                  onChange={(e) => setDraft((d) => ({ ...d, heroTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Subtitle Paragraph</span>
                <textarea
                  rows={3}
                  value={draft.heroSubtitle}
                  onChange={(e) => setDraft((d) => ({ ...d, heroSubtitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium">Primary Button Text</span>
                  <input
                    type="text"
                    value={draft.heroPrimaryCta}
                    onChange={(e) => setDraft((d) => ({ ...d, heroPrimaryCta: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Secondary Button Text</span>
                  <input
                    type="text"
                    value={draft.heroSecondaryCta}
                    onChange={(e) => setDraft((d) => ({ ...d, heroSecondaryCta: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="font-medium block">Hero Banner Image</span>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={heroInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f, 'heroImageUrl');
                      e.target.value = '';
                    }}
                  />
                  <input
                    type="text"
                    value={draft.heroImageUrl.startsWith('data:') ? '' : draft.heroImageUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, heroImageUrl: e.target.value }))}
                    placeholder="/src/assets/... or https://..."
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => heroInputRef.current?.click()}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Upload Image
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- 2B. DRAG & DROP MENU BUILDER --- */}
        {section === 'menu-builder' && (
          <AdminMenuBuilderPanel
            draft={draft}
            setDraft={setDraft}
            cmsItems={cmsItems}
            busy={busy}
            onSave={handleSaveSettings}
          />
        )}

        {/* --- 2C. TOOL HEADERS & CUSTOM SLUGS --- */}
        {section === 'tool-slugs' && (
          <AdminToolSlugsPanel
            draft={draft}
            setDraft={setDraft}
            busy={busy}
            onSave={handleSaveSettings}
          />
        )}

        {/* --- 2D. BLOG POSTS --- */}
        {section === 'posts' && token && (
          <AdminCmsPanel
            type="post"
            token={token}
            items={cmsItems}
            siteConfig={siteConfig}
            authorName={user?.name || 'Admin'}
            onItemsChanged={(next) => {
              setCmsItems(next);
              onCmsUpdated?.(next.filter((it) => it.status === 'published'));
            }}
            onAddToMenu={(label, url) => {
              const currentMenu =
                Array.isArray(draft.headerMenu) && draft.headerMenu.length > 0
                  ? draft.headerMenu
                  : DEFAULT_HEADER_MENU;
              const nextMenu = [
                ...currentMenu,
                {
                  id: `nav-${Date.now().toString(36)}`,
                  label,
                  url,
                  icon: 'BookOpen',
                  color: '',
                  activeColor: '',
                  fontFamily: '',
                  fontSize: 14,
                  fontWeight: 500,
                  openInNewTab: false,
                  visible: true,
                  children: [],
                },
              ];
              setDraft((d) => ({ ...d, headerMenu: nextMenu }));
              void handleSaveSettings({ headerMenu: nextMenu });
            }}
            onFlash={flash}
          />
        )}

        {/* --- 2E. CUSTOM PAGES --- */}
        {section === 'pages' && token && (
          <AdminCmsPanel
            type="page"
            token={token}
            items={cmsItems}
            siteConfig={siteConfig}
            authorName={user?.name || 'Admin'}
            onItemsChanged={(next) => {
              setCmsItems(next);
              onCmsUpdated?.(next.filter((it) => it.status === 'published'));
            }}
            onAddToMenu={(label, url) => {
              const currentMenu =
                Array.isArray(draft.headerMenu) && draft.headerMenu.length > 0
                  ? draft.headerMenu
                  : DEFAULT_HEADER_MENU;
              const nextMenu = [
                ...currentMenu,
                {
                  id: `nav-${Date.now().toString(36)}`,
                  label,
                  url,
                  icon: 'FileText',
                  color: '',
                  activeColor: '',
                  fontFamily: '',
                  fontSize: 14,
                  fontWeight: 500,
                  openInNewTab: false,
                  visible: true,
                  children: [],
                },
              ];
              setDraft((d) => ({ ...d, headerMenu: nextMenu }));
              void handleSaveSettings({ headerMenu: nextMenu });
            }}
            onFlash={flash}
          />
        )}

        {/* --- 3. FOOTER & SEO --- */}
        {section === 'footer-seo' && (
          <div className="space-y-6 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-base font-semibold">Footer Content</h2>
              <label className="block space-y-1">
                <span className="font-medium">Footer Tagline</span>
                <input
                  type="text"
                  value={draft.footerTagline}
                  onChange={(e) => setDraft((d) => ({ ...d, footerTagline: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium">Copyright Line</span>
                  <input
                    type="text"
                    value={draft.footerCopyright}
                    onChange={(e) => setDraft((d) => ({ ...d, footerCopyright: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Support Contact Email</span>
                  <input
                    type="email"
                    value={draft.contactEmail}
                    onChange={(e) => setDraft((d) => ({ ...d, contactEmail: e.target.value }))}
                    placeholder="support@yourdomain.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Footer Links</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        footerLinks: [...d.footerLinks, { label: 'New Link', url: '/' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add link
                  </button>
                </div>
                {draft.footerLinks.map((lnk, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={lnk.label}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          footerLinks: d.footerLinks.map((it, i) =>
                            i === idx ? { ...it, label: e.target.value } : it
                          ),
                        }))
                      }
                      placeholder="Label"
                      className="w-40 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={lnk.url}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          footerLinks: d.footerLinks.map((it, i) =>
                            i === idx ? { ...it, url: e.target.value } : it
                          ),
                        }))
                      }
                      placeholder="/path or https://..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          footerLinks: d.footerLinks.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Remove link"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Homepage SEO Defaults</h2>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-rose-600 hover:underline"
                >
                  Open /sitemap.xml
                </a>
              </div>
              <label className="block space-y-1">
                <span className="font-medium">Default Title Tag</span>
                <input
                  type="text"
                  value={draft.seoDefaultTitle}
                  onChange={(e) => setDraft((d) => ({ ...d, seoDefaultTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Default Meta Description</span>
                <textarea
                  rows={2}
                  value={draft.seoDefaultDescription}
                  onChange={(e) => setDraft((d) => ({ ...d, seoDefaultDescription: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
          </div>
        )}

        {/* --- 4. GOOGLE ADS / SHORTCODES --- */}
        {section === 'ads' && (
          <div className="space-y-6 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">Global Google AdSense Settings</h2>
                  <p className="text-slate-500 mt-0.5">
                    Configure your Publisher ID and assign AdSense slots (or sponsored house banners) anywhere on the site.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.adsenseEnabled}
                    onChange={(e) => setDraft((d) => ({ ...d, adsenseEnabled: e.target.checked }))}
                    className="accent-rose-600"
                  />
                  Enable Google Ads
                </label>
              </div>
              <label className="block space-y-1 max-w-md">
                <span className="font-medium">Publisher ID (accepts ca-pub-... or pub-...)</span>
                <input
                  type="text"
                  value={draft.adsenseClientId}
                  onChange={(e) => setDraft((d) => ({ ...d, adsenseClientId: e.target.value.trim() }))}
                  placeholder="ca-pub-1234567890123456 or pub-1234567890123456"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>

              {/* Safe Google Ads Snippet Importer */}
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Paste Google AdSense Code to Auto-Fill Safely
                </div>
                <p className="text-[11px] text-slate-500">
                  Paste your AdSense snippet below. Only the validated <code>ca-pub-...</code> and <code>data-ad-slot</code> IDs are extracted—raw scripts are never executed inline.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={snippetTarget}
                    onChange={(e) => setSnippetTarget(e.target.value as typeof snippetTarget)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {draft.adSlots.map((s) => (
                      <option key={s.id} value={s.id}>
                        Apply to: {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={snippetInput}
                  onChange={(e) => setSnippetInput(e.target.value)}
                  placeholder='<ins class="adsbygoogle" data-ad-client="ca-pub-..." data-ad-slot="1234567890"></ins>'
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleParseAdSnippet}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
                >
                  Extract IDs into Slot
                </button>
              </div>
            </div>

            <AdminAdsTxtPanel
              adsenseClientId={draft.adsenseClientId}
              value={draft.adsTxtContent || ''}
              onChange={(val) => setDraft((d) => ({ ...d, adsTxtContent: val }))}
              onSaveNow={(patch) => handleSaveSettings({ ...draft, ...patch })}
              saving={busy}
              onNotify={flash}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {draft.adSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {slot.label}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {slot.shortcode}
                        </code>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(slot.shortcode).catch(() => undefined);
                            setCopiedShortcode(slot.id);
                            window.setTimeout(() => setCopiedShortcode(null), 1500);
                          }}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          title="Copy shortcode"
                        >
                          {copiedShortcode === slot.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            adSlots: d.adSlots.map((s) =>
                              s.id === slot.id ? { ...s, enabled: e.target.checked } : s
                            ),
                          }))
                        }
                        className="accent-rose-600"
                      />
                      Active
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-slate-500">Ad Slot ID</span>
                      <input
                        type="text"
                        value={slot.slotId}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            adSlots: d.adSlots.map((s) =>
                              s.id === slot.id ? { ...s, slotId: e.target.value.trim() } : s
                            ),
                          }))
                        }
                        placeholder="1234567890"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Format</span>
                      <select
                        value={slot.format}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            adSlots: d.adSlots.map((s) =>
                              s.id === slot.id ? { ...s, format: e.target.value as AdFormat } : s
                            ),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="auto">Auto</option>
                        <option value="horizontal">Horizontal Banner</option>
                        <option value="rectangle">Rectangle</option>
                        <option value="vertical">Vertical</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <label className="space-y-1">
                      <span className="text-slate-500">Fallback Banner Text (optional)</span>
                      <input
                        type="text"
                        value={slot.houseTitle || ''}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            adSlots: d.adSlots.map((s) =>
                              s.id === slot.id ? { ...s, houseTitle: e.target.value } : s
                            ),
                          }))
                        }
                        placeholder="Promote your offer"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Fallback URL</span>
                      <input
                        type="text"
                        value={slot.houseUrl || ''}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            adSlots: d.adSlots.map((s) =>
                              s.id === slot.id ? { ...s, houseUrl: e.target.value } : s
                            ),
                          }))
                        }
                        placeholder="https://..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* --- 5. CUSTOMERS --- */}
        {section === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customers by name, email, phone..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <button
                type="button"
                onClick={openAddCustomer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Customer
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-medium">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Phone / Company</th>
                    <th className="py-3 px-4 text-right">Active Files</th>
                    <th className="py-3 px-4 text-right">Joined</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No customers found.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</div>
                          <div className="text-slate-500">{c.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-medium text-[11px] ${
                              c.role === 'admin'
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {c.role}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          <div>{c.phone || '—'}</div>
                          <div className="text-[11px] text-slate-400">{c.company || ''}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {c.activeFiles} ({formatBytes(c.activeBytes)})
                        </td>
                        <td className="py-3 px-4 text-right text-slate-500 font-mono tabular-nums">
                          {new Date(c.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditCustomer(c)}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              title="Edit profile"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {c.id !== user?.id && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'Delete customer account?',
                                    message: `Permanently delete "${c.name}" (${c.email}) and all ${c.activeFiles} active file(s) from the server?`,
                                    confirmLabel: 'Delete customer',
                                    run: async () => {
                                      if (!token) return;
                                      await apiAdminDeleteCustomer(token, c.id);
                                      flash(`Deleted ${c.email}.`);
                                      await loadAllAdminData();
                                    },
                                  })
                                }
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="Delete customer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* --- 6. CUSTOMER FILES (7-DAY VAULT) --- */}
        {section === 'files' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder="Search files by filename, customer, tool..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!token) return;
                    const res = await apiAdminPurgeFiles(token, 'expired');
                    flash(`Purged ${res.deleted} expired file(s).`);
                    await loadAllAdminData();
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Purge Expired
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: 'Delete ALL customer files?',
                      message: `This will immediately remove all ${files.length} active file(s) from the server vault across every customer account.`,
                      confirmLabel: 'Delete all files',
                      run: async () => {
                        if (!token) return;
                        const res = await apiAdminPurgeFiles(token, 'all');
                        flash(`Deleted ${res.deleted} file(s) from server.`);
                        await loadAllAdminData();
                      },
                    })
                  }
                  disabled={files.length === 0}
                  className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Delete All Files
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-medium">
                    <th className="py-3 px-4">File</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Tool</th>
                    <th className="py-3 px-4 text-right">Size</th>
                    <th className="py-3 px-4 text-right">Auto-delete in</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredFiles.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No active customer files on server.
                      </td>
                    </tr>
                  ) : (
                    filteredFiles.map((f) => {
                      const rem = Math.max(0, f.expiresAt - now);
                      return (
                        <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
                              {f.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {f.shareActive ? 'Share link active' : 'Private'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="text-slate-800 dark:text-slate-200">{f.ownerName}</div>
                            <div className="text-[11px] text-slate-500">{f.ownerEmail}</div>
                          </td>
                          <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-400">
                            {f.tool.replace(/-/g, ' ')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {formatBytes(f.size)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatCountdown(rem)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => token && apiAdminDownloadFile(token, f.id, f.name).catch((e) => flash(e.message, 'err'))}
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Download file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'Delete customer file?',
                                    message: `Immediately remove "${f.name}" uploaded by ${f.ownerEmail}?`,
                                    confirmLabel: 'Delete now',
                                    run: async () => {
                                      if (!token) return;
                                      await apiAdminDeleteFile(token, f.id);
                                      flash(`Deleted "${f.name}".`);
                                      await loadAllAdminData();
                                    },
                                  })
                                }
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="Delete file"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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

        {/* --- 7. ERROR LOGS --- */}
        {section === 'logs' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={logLevel}
                  onChange={(e) => setLogLevel(e.target.value as any)}
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="all">All levels</option>
                  <option value="error">Errors</option>
                  <option value="warn">Warnings</option>
                  <option value="info">Info / Audit</option>
                </select>
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter message or source..."
                  className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-56"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({
                      title: 'Clear all error logs?',
                      message: `Remove all ${logs.length} stored log entries from the server?`,
                      confirmLabel: 'Clear logs',
                      run: async () => {
                        if (!token) return;
                        await apiAdminClearLogs(token);
                        setLogs([]);
                        flash('Error logs cleared.');
                      },
                    })
                  }
                  disabled={logs.length === 0}
                  className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                >
                  Clear Logs
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-medium">
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-slate-500">
                        No log entries match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                          {new Date(l.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                              l.level === 'error'
                                ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : l.level === 'warn'
                                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {l.level}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                          {l.source}
                          {l.path ? ` · ${l.path}` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200 break-words max-w-lg">
                          {l.message}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(section === 'auth-methods' ||
          section === 'email-providers' ||
          section === 'email-designer' ||
          section === 'login-designs') &&
          token && (
            <AdminAuthEmailPanels
              mode={section}
              token={token}
              brandName={siteConfig.brandName}
              logoUrl={siteConfig.logoUrl}
              adminEmail={user?.email}
              onPublicAuthUpdated={onPublicAuthUpdated}
              onNotify={flash}
            />
          )}

        {section === 'analytics' && token && (
          <AdminAnalyticsPanel token={token} onNotify={flash} />
        )}

        {section === 'php-export' && token && (
          <AdminPhpExportPanel
            token={token}
            brandName={siteConfig.brandName}
            onConfigRestored={(next) => {
              setDraft(next);
              onConfigSaved(next);
            }}
            onOpenBackupsTab={() => setSection('backups-failover')}
            onNotify={flash}
          />
        )}

        {section === 'backups-failover' && token && (
          <AdminBackupRestoreFailoverPanel
            token={token}
            onConfigRestored={(next) => {
              setDraft(next);
              onConfigSaved(next);
            }}
            onNotify={flash}
          />
        )}

        {section === 'popups' && (
          <AdminPopupPanel
            topBarConfig={
              draft.topBarConfig || {
                enabled: true,
                welcomeText: 'Welcome to Yadvi Galaxy — Free PDF, Word & File Converter Studio',
                linkUrl: '/pricing',
                bgColor: '#0f172a',
                textColor: '#ffffff',
                showTranslator: true,
                showCurrencySwitcher: true,
                showCartButton: true,
              }
            }
            popupConfig={
              draft.popupConfig || {
                enabled: false,
                designId: 'popup-001',
                badgeText: 'Special Offer',
                title: 'Upgrade to Pro & Unlock Unlimited HD Downloads',
                body: 'Get full-resolution exports, maximum compression, and priority processing.',
                imageUrl: '',
                couponCode: '',
                primaryCtaLabel: 'View Plans',
                primaryCtaUrl: '/pricing',
                dismissLabel: 'No thanks',
                trigger: 'delay',
                delaySeconds: 4,
                frequency: 'once_per_session',
                targetPages: 'all',
                showBackdrop: true,
              }
            }
            onChangeTopBar={(next) => setDraft((d) => ({ ...d, topBarConfig: next }))}
            onChangePopup={(next) => setDraft((d) => ({ ...d, popupConfig: next }))}
          />
        )}

        {section === 'ecommerce' && token && (
          <AdminEcommercePanel
            token={token}
            refreshKey={refreshKey}
            onNotify={flash}
            onMonetizationUpdated={onMonetizationUpdated}
          />
        )}
      </main>

      {/* Add / Edit Customer Modal */}
      {customerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSubmitCustomer}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingCustomer ? 'Edit Customer Profile' : 'Add Customer Manually'}
              </h3>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  value={custForm.name}
                  onChange={(e) => setCustForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Role</span>
                <select
                  value={custForm.role}
                  onChange={(e) => setCustForm((f) => ({ ...f, role: e.target.value as UserRole }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="customer">Customer</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium">Email Address</span>
              <input
                type="email"
                required
                value={custForm.email}
                onChange={(e) => setCustForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">
                {editingCustomer ? 'Reset Password (leave blank to keep)' : 'Password (min 8 chars)'}
              </span>
              <input
                type="password"
                required={!editingCustomer}
                minLength={editingCustomer ? undefined : 8}
                value={custForm.password}
                onChange={(e) => setCustForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Phone (optional)</span>
                <input
                  type="text"
                  value={custForm.phone}
                  onChange={(e) => setCustForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Company (optional)</span>
                <input
                  type="text"
                  value={custForm.company}
                  onChange={(e) => setCustForm((f) => ({ ...f, company: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium">Internal Notes</span>
              <textarea
                rows={2}
                value={custForm.notes}
                onChange={(e) => setCustForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>
            {editingCustomer && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                <div className="font-medium text-slate-700 dark:text-slate-300">
                  Active 30-Day Files ({files.filter((f) => f.ownerId === editingCustomer.id).length})
                </div>
                {files.filter((f) => f.ownerId === editingCustomer.id).length === 0 ? (
                  <div className="text-[11px] text-slate-500">No active files stored for this customer.</div>
                ) : (
                  <ul className="space-y-1 max-h-28 overflow-y-auto">
                    {files
                      .filter((f) => f.ownerId === editingCustomer.id)
                      .map((f) => (
                        <li key={f.id} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            {f.name} ({formatBytes(f.size)})
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!token) return;
                              await apiAdminDeleteFile(token, f.id);
                              flash(`Deleted "${f.name}".`);
                              await loadAllAdminData();
                            }}
                            className="text-rose-600 hover:underline shrink-0 cursor-pointer"
                          >
                            Delete
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCustomerModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                {editingCustomer ? 'Save Profile' : 'Create Customer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Destructive Action Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-semibold">{confirmAction.title}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmAction.message}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const act = confirmAction;
                  setConfirmAction(null);
                  setBusy(true);
                  try {
                    await act.run();
                  } catch (err: any) {
                    flash(err?.message || 'Action failed.', 'err');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                {confirmAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
