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
  SlidersHorizontal,
  LogOut,
  ChevronRight,
  LifeBuoy,
  Crop,
  Globe,
} from 'lucide-react';
import { AdminAuthEmailPanels } from './AdminAuthEmailPanels';
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel';
import { AdminPhpExportPanel } from './AdminPhpExportPanel';
import { AdminBackupRestoreFailoverPanel } from './AdminBackupRestoreFailoverPanel';
import { LogoCropModal } from './LogoCropModal';
import { BrandLogo, type LogoTextPosition } from './BrandLogo';
import { FontPicker } from './FontPicker';
import { optimizeLogoFile, optimizeFaviconFile, formatBytesCompact } from '../lib/logoOptimizer';
import { AdminContactPanel } from './AdminContactPanel';
import { AdminForumPanel } from './AdminForumPanel';
import { getAllSeoRoutes } from '../data/routes';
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
  apiAdminGetAdminSlug,
  apiAdminUpdateAdminSlug,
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
  | 'backups-failover'
  | 'contact-form'
  | 'forum-tickets';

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
  'contact-form',
  'forum-tickets',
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
  onAdminSlugChanged?: (newSlug: string) => void;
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
  onAdminSlugChanged,
}) => {
  const [section, setSectionState] = useState<AdminSection>(readInitialAdminSection);
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [adminLeftDrawerOpen, setAdminLeftDrawerOpen] = useState(false);
  const [adminRightDrawerOpen, setAdminRightDrawerOpen] = useState(false);
  const [logoCropSrc, setLogoCropSrc] = useState<{ src: string; name: string } | null>(null);
  const [logoOptimizing, setLogoOptimizing] = useState(false);
  const [logoMeta, setLogoMeta] = useState<string>('');
  const [logoPreviewDark, setLogoPreviewDark] = useState(false);
  const [selectedSeoPath, setSelectedSeoPath] = useState('/');
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const [adminSlugCurrent, setAdminSlugCurrent] = useState('admin');
  const [adminSlugDraft, setAdminSlugDraft] = useState('admin');
  const [adminSlugBusy, setAdminSlugBusy] = useState(false);
  const [adminSlugCopied, setAdminSlugCopied] = useState(false);

  const setSection = useCallback((next: AdminSection) => {
    setSectionState(next);
    setAdminLeftDrawerOpen(false);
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
    if (!adminLeftDrawerOpen && !adminRightDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAdminLeftDrawerOpen(false);
        setAdminRightDrawerOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [adminLeftDrawerOpen, adminRightDrawerOpen]);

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
    if (!token || user?.role !== 'admin') return;
    apiAdminGetAdminSlug(token)
      .then((slug) => {
        setAdminSlugCurrent(slug);
        setAdminSlugDraft(slug);
        onAdminSlugChanged?.(slug);
      })
      .catch(() => undefined);
  }, [token, user?.role, onAdminSlugChanged]);

  const handleSaveAdminSlug = async () => {
    if (!token) return;
    const cleaned = adminSlugDraft
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!cleaned || cleaned.length < 3) {
      flash('Admin page link must be at least 3 characters (letters, numbers, or hyphens).', 'err');
      return;
    }
    setAdminSlugBusy(true);
    try {
      const saved = await apiAdminUpdateAdminSlug(token, cleaned);
      setAdminSlugCurrent(saved);
      setAdminSlugDraft(saved);
      onAdminSlugChanged?.(saved);
      try {
        const url = new URL(window.location.href);
        url.pathname = `/${saved}`;
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // ignore history errors
      }
      flash(
        `Admin link updated to /${saved}. Old link disabled. Bookmark this URL — you can also request it via "Forgot Admin Link?" on Sign In.`
      );
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not update admin link.', 'err');
    } finally {
      setAdminSlugBusy(false);
    }
  };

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
    jobTitle: '',
    website: '',
    address: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
    taxId: '',
    bio: '',
    avatarUrl: '',
    customFieldsRows: [] as Array<{ key: string; value: string }>,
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
      try {
        const ov = await apiAdminOverview(token);
        setStats(ov);
      } catch {
        // Overview stats refresh is non-fatal after settings are already saved
      }
      flash('Site settings saved and published live.');
    } catch (err: any) {
      flash(err?.message || 'Could not save settings.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const isSupportedImageFile = (file: File) =>
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico|tiff?)$/i.test(file.name);

  const handleImageUpload = async (file: File, target: 'logoUrl' | 'heroImageUrl') => {
    if (!isSupportedImageFile(file)) {
      flash('Please select an image file.', 'err');
      return;
    }
    if (target === 'logoUrl') {
      setLogoOptimizing(true);
      try {
        const result = await optimizeLogoFile(file);
        setDraft((d) => ({ ...d, logoUrl: result.dataUrl }));
        const savedNote =
          result.savedPercent > 0 ? `, saved ${result.savedPercent}%` : '';
        const summary = `${result.width}×${result.height}px · ${result.format.toUpperCase()} · ${formatBytesCompact(result.outputBytes)}${savedNote}`;
        setLogoMeta(summary);
        flash(`Logo auto-compressed & fitted (${summary}). Click Save Changes to publish.`);
      } catch (err) {
        flash(
          err instanceof Error ? err.message : 'Failed to process logo image.',
          'err'
        );
      } finally {
        setLogoOptimizing(false);
      }
      return;
    }
    try {
      const result = await optimizeLogoFile(file, {
        maxWidth: 1600,
        maxHeight: 900,
        targetBytes: 240 * 1024,
        trimPadding: false,
      });
      setDraft((d) => ({ ...d, [target]: result.dataUrl }));
      const savedNote =
        result.savedPercent > 0 ? `, saved ${result.savedPercent}%` : '';
      flash(
        `Hero image auto-compressed (${result.width}×${result.height}px · ${formatBytesCompact(result.outputBytes)}${savedNote}). Click Save Changes to publish.`
      );
    } catch (err) {
      flash(
        err instanceof Error ? err.message : 'Failed to process hero image.',
        'err'
      );
    }
  };

  const handleFaviconUpload = async (file: File) => {
    if (!isSupportedImageFile(file)) {
      flash('Please select an image file for the website icon.', 'err');
      return;
    }
    try {
      const dataUrl = await optimizeFaviconFile(file);
      setDraft((d) => ({ ...d, faviconUrl: dataUrl }));
      flash('Website icon auto-resized & compressed (128×128 PNG). Click Save Changes to publish.');
    } catch (err) {
      flash(
        err instanceof Error ? err.message : 'Failed to process website icon.',
        'err'
      );
    }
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
      jobTitle: '',
      website: '',
      address: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      taxId: '',
      bio: '',
      avatarUrl: '',
      customFieldsRows: [],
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
      jobTitle: c.jobTitle || '',
      website: c.website || '',
      address: c.address || '',
      city: c.city || '',
      state: c.state || '',
      country: c.country || '',
      postalCode: c.postalCode || '',
      taxId: c.taxId || '',
      bio: c.bio || '',
      avatarUrl: c.avatarUrl || '',
      customFieldsRows: Object.entries(c.customFields || {}).map(([key, value]) => ({
        key,
        value: String(value ?? ''),
      })),
    });
    setCustomerModalOpen(true);
  };

  const handleSubmitCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    const customFields: Record<string, string> = {};
    for (const row of custForm.customFieldsRows) {
      const k = row.key.trim();
      if (k) customFields[k] = row.value.trim();
    }
    try {
      if (editingCustomer) {
        await apiAdminUpdateCustomer(token, editingCustomer.id, {
          name: custForm.name,
          email: custForm.email,
          role: custForm.role,
          phone: custForm.phone,
          company: custForm.company,
          notes: custForm.notes,
          jobTitle: custForm.jobTitle,
          website: custForm.website,
          address: custForm.address,
          city: custForm.city,
          state: custForm.state,
          country: custForm.country,
          postalCode: custForm.postalCode,
          taxId: custForm.taxId,
          bio: custForm.bio,
          avatarUrl: custForm.avatarUrl,
          customFields,
          newPassword: custForm.password || undefined,
        });
        flash('Customer profile updated.');
      } else {
        await apiAdminCreateCustomer(token, {
          name: custForm.name,
          email: custForm.email,
          password: custForm.password,
          role: custForm.role,
          phone: custForm.phone,
          company: custForm.company,
          notes: custForm.notes,
          jobTitle: custForm.jobTitle,
          website: custForm.website,
          address: custForm.address,
          city: custForm.city,
          state: custForm.state,
          country: custForm.country,
          postalCode: custForm.postalCode,
          taxId: custForm.taxId,
          bio: custForm.bio,
          avatarUrl: custForm.avatarUrl,
          customFields,
        });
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
                Enter the server-configured admin passcode to manage site content, Google Ads, customers, Wallet files, and error logs.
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
                    : 'Sign in with an administrator account to access site settings, Google Ads, customer management, Wallet cleanup, and error logs.'}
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
    { id: 'contact-form', label: 'Contact Form', icon: Mail },
    { id: 'forum-tickets', label: 'Forum & Tickets', icon: LifeBuoy },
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

  const activeNavLabel = navItems.find((n) => n.id === section)?.label || 'Dashboard';

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-slate-100 dark:bg-slate-950">
      {/* Mobile / Tablet Sticky Admin App Bar with Left & Right Drawer Triggers */}
      <div className="lg:hidden sticky top-14 md:top-16 z-30 h-14 px-3 bg-slate-900 text-white border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setAdminRightDrawerOpen(false);
            setAdminLeftDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer shrink-0 active:scale-95 transition-all"
          aria-label="Open admin menu"
        >
          <MenuIconLucide className="w-4 h-4" />
          <span>Menu</span>
        </button>

        <div className="min-w-0 text-center flex-1 px-1">
          <div className="text-xs font-bold text-white truncate">{activeNavLabel}</div>
          <div className="text-[10px] text-slate-400 truncate">{siteConfig.brandName} Admin</div>
        </div>

        <button
          type="button"
          onClick={() => {
            setAdminLeftDrawerOpen(false);
            setAdminRightDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer shrink-0 active:scale-95 transition-all"
          aria-label="Open admin controls"
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Tools</span>
        </button>
      </div>

      {/* Mobile Left Slide-Over Admin Navigation Drawer */}
      {adminLeftDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
        >
          <div
            className="app-drawer-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setAdminLeftDrawerOpen(false)}
          />
          <aside className="app-drawer-left relative z-10 w-[min(86vw,300px)] h-[100dvh] bg-slate-900 text-slate-200 border-r border-slate-800 shadow-2xl flex flex-col pt-safe">
            <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold text-white truncate">{siteConfig.brandName}</div>
                <div className="text-[10px] text-slate-400">Admin Navigation</div>
              </div>
              <button
                type="button"
                onClick={() => setAdminLeftDrawerOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close admin menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-1" aria-label="Admin mobile menu">
              {navItems.map((it) => {
                const Icon = it.icon;
                const active = section === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setSection(it.id)}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-rose-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{it.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {typeof it.badge === 'number' && it.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {it.badge}
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 opacity-45" />
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="shrink-0 p-3.5 pb-safe border-t border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setAdminLeftDrawerOpen(false);
                  onBackToSite();
                }}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View live site
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Right Slide-Over Admin Controls & Profile Drawer */}
      {adminRightDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Admin controls drawer"
        >
          <div
            className="app-drawer-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setAdminRightDrawerOpen(false)}
          />
          <aside className="app-drawer-right relative z-10 w-[min(82vw,290px)] h-[100dvh] bg-slate-900 text-slate-200 border-l border-slate-800 shadow-2xl flex flex-col pt-safe">
            <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <span className="text-sm font-bold text-white">Admin Controls</span>
              <button
                type="button"
                onClick={() => setAdminRightDrawerOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close admin controls"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              <div className="rounded-xl bg-slate-800/80 border border-slate-700/70 p-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {(user?.name?.trim()[0] || 'A').toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {user?.name || 'Admin'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{user?.email}</div>
                </div>
              </div>

              {(section === 'branding' ||
                section === 'footer-seo' ||
                section === 'ads' ||
                section === 'popups') && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminRightDrawerOpen(false);
                    handleSaveSettings();
                  }}
                  disabled={busy}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  Save Changes
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAdminRightDrawerOpen(false);
                  void loadAllAdminData(true);
                }}
                disabled={busy}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                Manual Refresh
              </button>

              <label
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-medium cursor-pointer select-none ${
                  autoRefreshEnabled
                    ? 'border-emerald-700 bg-emerald-950/50 text-emerald-300'
                    : 'border-slate-700 bg-slate-800/70 text-slate-300'
                }`}
              >
                <span>Auto-Refresh (1h)</span>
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
                  className="accent-emerald-500 w-4 h-4"
                />
              </label>

              {lastRefreshedAt && (
                <div className="text-[11px] text-slate-400 text-center tabular-nums">
                  Last updated{' '}
                  {new Date(lastRefreshedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setAdminRightDrawerOpen(false);
                  onBackToSite();
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                Back to live site
              </button>
            </div>

            {onLogout && (
              <div className="shrink-0 p-3.5 pb-safe border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAdminRightDrawerOpen(false);
                    onLogout();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-800/70 bg-rose-950/40 text-xs font-semibold text-rose-300 hover:bg-rose-950/70 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Log out
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Classic WordPress-style dark backend sidebar (desktop) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-slate-900 text-slate-200 border-r border-slate-800 flex-col">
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

        <nav className="flex flex-col gap-1 p-2.5 overflow-y-auto" aria-label="Admin menu">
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

        <div className="mt-auto p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1.5">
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
                <div className="text-xs text-slate-500 dark:text-slate-400">Active Wallet Files</div>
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
                <div className="space-y-2.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300 block">
                    Custom Logo Image (Auto-resized &amp; compressed for crisp quality)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImageUpload(f, 'logoUrl');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={logoOptimizing}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {logoOptimizing ? 'Optimizing...' : 'Upload Logo'}
                    </button>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft((d) => ({ ...d, logoUrl: '' }));
                          setLogoMeta('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Remove Logo
                      </button>
                    )}
                  </div>
                  {logoMeta && draft.logoUrl && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Auto-optimized: {logoMeta}
                    </div>
                  )}
                  <input
                    type="text"
                    value={draft.logoUrl.startsWith('data:') ? '' : draft.logoUrl}
                    onChange={(e) => {
                      setLogoMeta('');
                      setDraft((d) => ({ ...d, logoUrl: e.target.value }));
                    }}
                    placeholder="Or paste https://... logo URL"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Live Header Preview</span>
                    <button
                      type="button"
                      onClick={() => setLogoPreviewDark((v) => !v)}
                      className="text-[11px] px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {logoPreviewDark ? 'Light Bg' : 'Dark Bg'}
                    </button>
                  </div>
                  <div
                    className={`flex items-center justify-center rounded-xl border border-dashed p-4 min-h-[96px] transition-colors ${
                      logoPreviewDark
                        ? 'bg-slate-950 border-slate-700 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <BrandLogo
                      logoUrl={draft.logoUrl}
                      logoImageEnabled={draft.logoImageEnabled}
                      brandName={draft.brandName}
                      brandFirst={draft.brandFirst}
                      brandAccent={draft.brandAccent}
                      accentColor={draft.accentColor}
                      logoTextEnabled={draft.logoTextEnabled}
                      logoTextPosition={draft.logoTextPosition}
                      logoTextFirstColor={draft.logoTextFirstColor}
                      logoTextAccentColor={draft.logoTextAccentColor}
                      logoFontFamily={draft.logoFontFamily}
                      logoFontSize={draft.logoFontSize}
                      logoFontWeight={draft.logoFontWeight}
                      logoTaglineEnabled={draft.logoTaglineEnabled}
                      logoTaglineText={draft.logoTaglineText}
                      logoTaglineColor={draft.logoTaglineColor}
                      variant="preview"
                      forceLightText={logoPreviewDark}
                    />
                  </div>
                </div>
              </div>

              {/* Site Protocol (HTTP / HTTPS) & SSL */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-3">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Site Protocol &amp; SSL Settings (HTTP vs HTTPS)
                </div>
                <p className="text-[11px] text-slate-500">
                  Choose whether your website runs on HTTP or HTTPS. Enabling Force HTTPS upgrades insecure asset URLs and enforces TLS redirects.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    onClick={() => setDraft((d) => ({ ...d, forceSsl: false, sslUpgradeAssets: false }))}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      !draft.forceSsl
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="siteProtocol"
                      checked={!draft.forceSsl}
                      onChange={() => setDraft((d) => ({ ...d, forceSsl: false, sslUpgradeAssets: false }))}
                      className="accent-indigo-600 mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100">HTTP (http://)</div>
                      <div className="text-[11px] text-slate-500">Standard non-encrypted protocol. Useful for local development or non-SSL staging.</div>
                    </div>
                  </label>
                  <label
                    onClick={() => setDraft((d) => ({ ...d, forceSsl: true, sslUpgradeAssets: true }))}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                      draft.forceSsl
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="siteProtocol"
                      checked={draft.forceSsl}
                      onChange={() => setDraft((d) => ({ ...d, forceSsl: true, sslUpgradeAssets: true }))}
                      className="accent-emerald-600 mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100">HTTPS (https://)</div>
                      <div className="text-[11px] text-slate-500">Secure encrypted HTTPS connection with automatic asset URL upgrading.</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Independent Toggles, Side Placement & Custom Colors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2 border border-slate-200 dark:border-slate-800">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={draft.logoImageEnabled !== false}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoImageEnabled: e.target.checked }))
                        }
                        className="accent-rose-600 w-4 h-4"
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Show Logo Image
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={draft.logoTextEnabled !== false}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoTextEnabled: e.target.checked }))
                        }
                        className="accent-rose-600 w-4 h-4"
                      />
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Show Brand Text
                      </span>
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-300 block">
                      Text Position Around Logo
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'left', label: 'Left' },
                          { id: 'right', label: 'Right' },
                          { id: 'top', label: 'Top' },
                          { id: 'bottom', label: 'Bottom' },
                        ] as { id: LogoTextPosition; label: string }[]
                      ).map((pos) => {
                        const active = (draft.logoTextPosition || 'right') === pos.id;
                        const disabled = draft.logoTextEnabled === false;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => setDraft((d) => ({ ...d, logoTextPosition: pos.id }))}
                            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              active && !disabled
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {draft.logoImageEnabled === false && draft.logoTextEnabled === false && !(draft.logoTaglineEnabled && draft.logoTaglineText?.trim()) && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Turn on Logo Image, Brand Text, or Tagline—otherwise Brand Text remains visible as fallback.
                    </p>
                  )}
                </div>

                <div className="space-y-2.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300 block">
                    Custom Brand Text Colors
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500">Word 1 Color</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(draft.logoTextFirstColor || '')
                              ? draft.logoTextFirstColor
                              : '#0f172a'
                          }
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, logoTextFirstColor: e.target.value }))
                          }
                          className="w-8 h-8 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0"
                          aria-label="Brand Word 1 custom color"
                        />
                        <input
                          type="text"
                          value={draft.logoTextFirstColor || ''}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, logoTextFirstColor: e.target.value }))
                          }
                          placeholder="Default"
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                        />
                        {draft.logoTextFirstColor && (
                          <button
                            type="button"
                            onClick={() => setDraft((d) => ({ ...d, logoTextFirstColor: '' }))}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Reset Word 1 color to default"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500">Accent Word Color</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={
                            /^#[0-9a-fA-F]{6}$/.test(draft.logoTextAccentColor || '')
                              ? draft.logoTextAccentColor
                              : '#e11d48'
                          }
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, logoTextAccentColor: e.target.value }))
                          }
                          className="w-8 h-8 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0"
                          aria-label="Brand Accent Word custom color"
                        />
                        <input
                          type="text"
                          value={draft.logoTextAccentColor || ''}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, logoTextAccentColor: e.target.value }))
                          }
                          placeholder="Default"
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                        />
                        {draft.logoTextAccentColor && (
                          <button
                            type="button"
                            onClick={() => setDraft((d) => ({ ...d, logoTextAccentColor: '' }))}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Reset Accent Word color to default"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Logo Font Editor & Tagline Below Logo */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Logo Font Editor
                    </span>
                    {draft.logoFontFamily && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            logoFontFamily: '',
                            logoFontSize: 0,
                            logoFontWeight: '700',
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset Font
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500">Font Family</span>
                      <FontPicker
                        value={draft.logoFontFamily || 'Plus Jakarta Sans'}
                        onChange={(family) =>
                          setDraft((d) => ({ ...d, logoFontFamily: family }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-500">Font Weight</span>
                      <select
                        value={draft.logoFontWeight || '700'}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            logoFontWeight: e.target.value as '500' | '600' | '700' | '800' | '900',
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                      >
                        <option value="500">Medium (500)</option>
                        <option value="600">SemiBold (600)</option>
                        <option value="700">Bold (700)</option>
                        <option value="800">ExtraBold (800)</option>
                        <option value="900">Black (900)</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Font Size</span>
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {draft.logoFontSize && draft.logoFontSize > 0
                          ? `${draft.logoFontSize}px`
                          : 'Auto'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={14}
                        max={32}
                        step={1}
                        value={draft.logoFontSize && draft.logoFontSize > 0 ? draft.logoFontSize : 20}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoFontSize: Number(e.target.value) }))
                        }
                        className="flex-1 accent-rose-600"
                      />
                      {Boolean(draft.logoFontSize && draft.logoFontSize > 0) && (
                        <button
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, logoFontSize: 0 }))}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Tagline Below Logo
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.logoTaglineEnabled)}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoTaglineEnabled: e.target.checked }))
                        }
                        className="accent-rose-600 w-4 h-4"
                      />
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {draft.logoTaglineEnabled ? 'On' : 'Off'}
                      </span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={draft.logoTaglineText || ''}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, logoTaglineText: e.target.value }))
                    }
                    placeholder="e.g. ATS Resume · PDF & Converter Studio"
                    maxLength={90}
                    disabled={!draft.logoTaglineEnabled}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 disabled:opacity-50"
                  />
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-500">Tagline Text Color</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        disabled={!draft.logoTaglineEnabled}
                        value={
                          /^#[0-9a-fA-F]{6}$/.test(draft.logoTaglineColor || '')
                            ? draft.logoTaglineColor
                            : '#64748b'
                        }
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoTaglineColor: e.target.value }))
                        }
                        className="w-8 h-8 rounded border border-slate-200 dark:border-slate-700 bg-transparent cursor-pointer p-0.5 shrink-0 disabled:opacity-50"
                        aria-label="Tagline custom color"
                      />
                      <input
                        type="text"
                        disabled={!draft.logoTaglineEnabled}
                        value={draft.logoTaglineColor || ''}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, logoTaglineColor: e.target.value }))
                        }
                        placeholder="Default muted"
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] disabled:opacity-50"
                      />
                      {draft.logoTaglineColor && (
                        <button
                          type="button"
                          onClick={() => setDraft((d) => ({ ...d, logoTaglineColor: '' }))}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Reset tagline color"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Website Icon (Favicon) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="space-y-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300 block">
                    Website Icon / Favicon (Auto-resized to 128×128 PNG)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={faviconInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFaviconUpload(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => faviconInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-rose-600" />
                      Upload Website Icon
                    </button>
                    {draft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoCropSrc({ src: draft.logoUrl, name: 'current-logo.png' })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5" /> Re-crop Logo
                      </button>
                    )}
                    {draft.faviconUrl && (
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, faviconUrl: undefined }))}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset Icon
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3">
                  {draft.faviconUrl ? (
                    <img src={draft.faviconUrl} alt="Website icon" className="w-8 h-8 rounded object-contain bg-white p-0.5 border border-slate-200" />
                  ) : (
                    <div className="w-8 h-8 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-500">
                      ICO
                    </div>
                  )}
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">Browser Tab Icon</div>
                    <div>{draft.faviconUrl ? 'Custom icon active across all pages.' : 'Using default site icon.'}</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <Lock className="w-4 h-4 text-rose-600" />
                    Admin Page Link (Custom Secret URL)
                  </h2>
                  <p className="text-slate-500 mt-0.5">
                    Change your private Admin Panel URL so only you know where to open it. If you ever forget it, use &ldquo;Forgot Admin Link?&rdquo; on the Sign In page to email it to your admin email.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  Active: /{adminSlugCurrent}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <label className="md:col-span-8 space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Custom Admin URL Slug</span>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                    <span className="px-3 py-2 text-slate-500 border-r border-slate-200 dark:border-slate-700 font-mono whitespace-nowrap">
                      {typeof window !== 'undefined' ? window.location.origin : ''}/
                    </span>
                    <input
                      type="text"
                      value={adminSlugDraft}
                      onChange={(e) => setAdminSlugDraft(e.target.value)}
                      placeholder="my-control-panel"
                      className="w-full px-3 py-2 bg-transparent font-mono focus:outline-none"
                    />
                  </div>
                </label>
                <div className="md:col-span-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={adminSlugBusy}
                    onClick={() => void handleSaveAdminSlug()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {adminSlugBusy ? 'Updating…' : 'Update Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fullUrl = `${window.location.origin}/${adminSlugCurrent}`;
                      navigator.clipboard?.writeText(fullUrl).then(() => {
                        setAdminSlugCopied(true);
                        window.setTimeout(() => setAdminSlugCopied(false), 1800);
                      }).catch(() => undefined);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    title="Copy current Admin URL"
                  >
                    {adminSlugCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {adminSlugCopied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                When changed from <span className="font-mono">/admin</span>, visiting <span className="font-mono">/admin</span> will immediately stop opening the Admin Panel. Recovery emails use your configured Admin / Contact email (<span className="font-mono">{draft.contactEmail || user?.email || 'not set'}</span>).
              </p>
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
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImageUpload(f, 'heroImageUrl');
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

            {/* Per-Page SEO Manager (Auto-generated + editable) */}
            {(() => {
              const allRoutes = getAllSeoRoutes(draft.toolOverrides, cmsItems);
              const activeRoute =
                allRoutes.find((r) => r.path === selectedSeoPath) || allRoutes[0];
              const ov = draft.seoPageOverrides?.[activeRoute?.path || '/'] || {};
              const effectiveTitle = ov.title || activeRoute?.title || draft.seoDefaultTitle;
              const effectiveDesc = ov.description || activeRoute?.description || draft.seoDefaultDescription;
              const effectiveCanonical =
                ov.canonicalUrl ||
                `${typeof window !== 'undefined' ? window.location.origin : ''}${activeRoute?.path || '/'}`;
              const updateOverride = (patch: Partial<NonNullable<SiteConfig['seoPageOverrides']>[string]>) => {
                const key = activeRoute?.path || '/';
                setDraft((d) => ({
                  ...d,
                  seoPageOverrides: {
                    ...(d.seoPageOverrides || {}),
                    [key]: {
                      ...(d.seoPageOverrides?.[key] || {}),
                      ...patch,
                    },
                  },
                }));
              };
              const resetOverride = () => {
                const key = activeRoute?.path || '/';
                setDraft((d) => {
                  const next = { ...(d.seoPageOverrides || {}) };
                  delete next[key];
                  return { ...d, seoPageOverrides: next };
                });
              };
              return (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold">Per-Page SEO Editor (Auto-Generated + Editable)</h2>
                      <p className="text-slate-500 mt-0.5">
                        Every page is auto-optimized for search. Select any page below to customize its header, link, keywords, meta tags, or SEO content.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetOverride}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset to Auto
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">Select Page</span>
                      <select
                        value={activeRoute?.path || '/'}
                        onChange={(e) => setSelectedSeoPath(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                      >
                        {allRoutes.map((r) => (
                          <option key={r.path} value={r.path}>
                            {r.path} {draft.seoPageOverrides?.[r.path] ? '(Customized)' : '(Auto)'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Search Indexing (Robots)</span>
                      <select
                        value={ov.robots || 'index, follow'}
                        onChange={(e) =>
                          updateOverride({
                            robots: e.target.value as NonNullable<SiteConfig['seoPageOverrides']>[string]['robots'],
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="index, follow">index, follow (Recommended)</option>
                        <option value="noindex, follow">noindex, follow</option>
                        <option value="index, nofollow">index, nofollow</option>
                        <option value="noindex, nofollow">noindex, nofollow</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">SEO Header / Title</span>
                      <input
                        type="text"
                        value={ov.title ?? ''}
                        placeholder={activeRoute?.title}
                        onChange={(e) => updateOverride({ title: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Canonical Link (Optional Override)</span>
                      <input
                        type="text"
                        value={ov.canonicalUrl ?? ''}
                        placeholder={activeRoute?.path || '/'}
                        onChange={(e) => updateOverride({ canonicalUrl: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-medium">Meta Description</span>
                    <textarea
                      rows={2}
                      value={ov.description ?? ''}
                      placeholder={activeRoute?.description}
                      onChange={(e) => updateOverride({ description: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">Target Keywords (comma-separated)</span>
                      <input
                        type="text"
                        value={ov.keywords ?? ''}
                        placeholder="ats resume builder, free pdf editor, cv maker"
                        onChange={(e) => updateOverride({ keywords: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Page Schema Heading</span>
                      <input
                        type="text"
                        value={ov.heading ?? ''}
                        placeholder={draft.brandName}
                        onChange={(e) => updateOverride({ heading: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-medium">Searchable SEO Content Summary (Optional)</span>
                    <textarea
                      rows={2}
                      value={ov.content ?? ''}
                      placeholder="Optional extra description/content snippet shown for search engines..."
                      onChange={(e) => updateOverride({ content: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>

                  {/* Live Google Search Snippet Preview */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Live Search Preview
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate">
                      {effectiveCanonical}
                    </div>
                    <div className="text-sm font-semibold text-blue-700 dark:text-blue-400 truncate">
                      {effectiveTitle}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {effectiveDesc}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* --- CONTACT FORM BUILDER --- */}
        {section === 'contact-form' && (
          <AdminContactPanel
            config={draft}
            token={token || ''}
            onChangeConfig={(patch) => setDraft((d) => ({ ...d, ...patch }))}
            onSaveConfig={() => handleSaveSettings()}
            saving={busy}
          />
        )}

        {/* --- FORUM & TICKETS ADMIN --- */}
        {section === 'forum-tickets' && <AdminForumPanel token={token || ''} />}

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
                          {(c.jobTitle || c.city || c.country) && (
                            <div className="text-[11px] text-slate-400">
                              {[c.jobTitle, [c.city, c.country].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                            </div>
                          )}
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
                      message: `This will immediately remove all ${files.length} active file(s) from the Wallet across every customer account.`,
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
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 text-xs"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Email Address</span>
                <input
                  type="email"
                  required
                  value={custForm.email}
                  onChange={(e) => setCustForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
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
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Phone</span>
                <input
                  type="text"
                  value={custForm.phone}
                  onChange={(e) => setCustForm((f) => ({ ...f, phone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Company</span>
                <input
                  type="text"
                  value={custForm.company}
                  onChange={(e) => setCustForm((f) => ({ ...f, company: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Job Title</span>
                <input
                  type="text"
                  value={custForm.jobTitle}
                  onChange={(e) => setCustForm((f) => ({ ...f, jobTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Website</span>
                <input
                  type="text"
                  placeholder="https://..."
                  value={custForm.website}
                  onChange={(e) => setCustForm((f) => ({ ...f, website: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Tax / GST / VAT ID</span>
                <input
                  type="text"
                  value={custForm.taxId}
                  onChange={(e) => setCustForm((f) => ({ ...f, taxId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium">Street Address</span>
              <input
                type="text"
                value={custForm.address}
                onChange={(e) => setCustForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="font-medium">City</span>
                <input
                  type="text"
                  value={custForm.city}
                  onChange={(e) => setCustForm((f) => ({ ...f, city: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">State / Region</span>
                <input
                  type="text"
                  value={custForm.state}
                  onChange={(e) => setCustForm((f) => ({ ...f, state: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Country</span>
                <input
                  type="text"
                  value={custForm.country}
                  onChange={(e) => setCustForm((f) => ({ ...f, country: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Postal Code</span>
                <input
                  type="text"
                  value={custForm.postalCode}
                  onChange={(e) => setCustForm((f) => ({ ...f, postalCode: e.target.value }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-medium">Bio / Profile Summary</span>
                <textarea
                  rows={2}
                  value={custForm.bio}
                  onChange={(e) => setCustForm((f) => ({ ...f, bio: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Internal Notes</span>
                <textarea
                  rows={2}
                  value={custForm.notes}
                  onChange={(e) => setCustForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Custom Profile Fields (Saved to Database)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCustForm((f) => ({
                      ...f,
                      customFieldsRows: [...f.customFieldsRows, { key: '', value: '' }],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Field
                </button>
              </div>
              {custForm.customFieldsRows.length === 0 ? (
                <div className="text-[11px] text-slate-500">
                  Add any extra profile fields (e.g., PAN, License No, Plan Tier, Preferred Currency).
                </div>
              ) : (
                <div className="space-y-1.5">
                  {custForm.customFieldsRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Field label"
                        value={row.key}
                        onChange={(e) =>
                          setCustForm((f) => ({
                            ...f,
                            customFieldsRows: f.customFieldsRows.map((r, i) =>
                              i === idx ? { ...r, key: e.target.value } : r
                            ),
                          }))
                        }
                        className="w-2/5 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                      <input
                        type="text"
                        placeholder="Value"
                        value={row.value}
                        onChange={(e) =>
                          setCustForm((f) => ({
                            ...f,
                            customFieldsRows: f.customFieldsRows.map((r, i) =>
                              i === idx ? { ...r, value: e.target.value } : r
                            ),
                          }))
                        }
                        className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCustForm((f) => ({
                            ...f,
                            customFieldsRows: f.customFieldsRows.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove field"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {editingCustomer && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                <div className="font-medium text-slate-700 dark:text-slate-300">
                  Active Wallet Files ({files.filter((f) => f.ownerId === editingCustomer.id).length})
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

      <LogoCropModal
        open={Boolean(logoCropSrc)}
        imageSrc={logoCropSrc?.src || ''}
        fileName={logoCropSrc?.name}
        onClose={() => setLogoCropSrc(null)}
        onApply={(dataUrl, note) => {
          setDraft((d) => ({ ...d, logoUrl: dataUrl }));
          setLogoCropSrc(null);
          flash(`${note} Click Save Changes to publish.`);
        }}
      />
    </div>
  );
};
