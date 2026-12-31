import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  LogOut,
  Clock,
  ChevronDown,
  Menu,
  X,
  ShieldCheck,
  Crown,
  Home,
  FileText,
  UserCheck,
  Layers,
} from 'lucide-react';
import { ThemeModeSwitcher, type ThemeMode } from './components/ThemeModeSwitcher';
import { HomeHubView } from './components/HomeHubView';
import { PdfEditorView } from './components/PdfEditorView';
import { WordStudioView } from './components/WordStudioView';
import { ResumeMakerView } from './components/ResumeMakerView';
import { AtsCheckerView } from './components/AtsCheckerView';
import { ConverterHubView } from './components/ConverterHubView';
import { BgRemoverView } from './components/BgRemoverView';
import { ImageResizerView } from './components/ImageResizerView';
import { VaultView } from './components/VaultView';
import { AdminPanelView } from './components/AdminPanelView';
import { RelatedToolsFooter } from './components/RelatedToolsFooter';
import { AdUnitSlot } from './components/AdUnitSlot';
import { AuthModal } from './components/AuthModal';
import { LoginDesignPage, type AuthViewMode } from './components/LoginDesignPage';
import { CloudShareModal } from './components/CloudShareModal';
import { CmsContentView } from './components/CmsContentView';
import { MenuIcon } from './components/MenuIcon';
import { StoreView, type CartItem } from './components/StoreView';
import { DownloadGateModal } from './components/DownloadGateModal';
import { TopUtilityBar } from './components/TopUtilityBar';
import { PopupBoxModal } from './components/PopupBoxModal';
import { LegalPageView } from './components/LegalPageView';
import {
  apiFetchPublicAuthConfig,
  apiFetchVaultFiles,
  apiLogout,
  apiRestoreSession,
  apiUploadToVault,
  triggerBlobDownload,
} from './lib/api';
import {
  apiFetchPublicCms,
  apiFetchPublicSiteConfig,
  apiReportClientError,
} from './lib/adminApi';
import { apiFetchMemberStatus } from './lib/monetizationApi';
import { optimizeBlobForTier, type DownloadTier } from './lib/downloadOptimizer';
import { resolveSslUrl } from './lib/ssl';
import { DEFAULT_SITE_CONFIG } from './data/defaultSiteConfig';
import { DEFAULT_CURRENCIES } from './data/currencies';
import { DEFAULT_HEADER_MENU } from './data/defaultHeaderMenu';
import { DEFAULT_AUTH_METHODS } from './data/defaultAuthEmailConfig';
import { getLoginDesignById } from './data/loginDesigns';
import { getTabHref, resolveRoute } from './data/routes';
import type { ConverterCategoryId } from './data/converterCatalog';
import type {
  AppTab,
  AuthUser,
  CmsContentItem,
  CurrencyEntry,
  DownloadGateRules,
  EffectiveMemberStatus,
  PendingAuthAction,
  PublicAuthConfig,
  SiteConfig,
  VaultFile,
} from './types';

function setMetaTag(selector: string, attr: string, value: string) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    if (selector.includes('property=')) {
      const m = selector.match(/property="([^"]+)"/);
      if (m) el.setAttribute('property', m[1]);
    } else if (selector.includes('name=')) {
      const m = selector.match(/name="([^"]+)"/);
      if (m) el.setAttribute('name', m[1]);
    }
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

function interceptNavClick(e: React.MouseEvent<HTMLAnchorElement>, fn: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  fn();
}

function ensureCoreMenusInList(
  rawMenu: typeof DEFAULT_HEADER_MENU
): typeof DEFAULT_HEADER_MENU {
  let next = [...rawMenu];
  const hasHome = next.some(
    (it) =>
      it.id === 'nav-home' ||
      String(it.url || '').trim().replace(/\/+$/, '') === '' ||
      String(it.url || '').trim() === '/'
  );
  if (!hasHome) {
    const homeEntry = DEFAULT_HEADER_MENU.find((it) => it.id === 'nav-home');
    if (homeEntry) {
      next = [homeEntry, ...next];
    }
  }
  const hasResume = next.some(
    (it) =>
      it.id === 'nav-resume-maker' ||
      String(it.url || '').replace(/\/+$/, '') === '/resume-maker' ||
      (it.children || []).some(
        (c) =>
          c.id === 'nav-resume-maker' ||
          String(c.url || '').replace(/\/+$/, '') === '/resume-maker'
      )
  );
  if (!hasResume) {
    const resumeEntry = DEFAULT_HEADER_MENU.find((it) => it.id === 'nav-resume-maker');
    if (resumeEntry) {
      const wordIdx = next.findIndex(
        (it) =>
          it.id === 'nav-word-studio' ||
          String(it.url || '').replace(/\/+$/, '') === '/word-studio'
      );
      if (wordIdx >= 0) {
        next.splice(wordIdx + 1, 0, resumeEntry);
      } else {
        next.splice(1, 0, resumeEntry);
      }
    }
  }
  return next;
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('yadvi-galaxy-theme');
      if (saved === 'dark' || saved === 'dim' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const initialRoute = resolveRoute(
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [tab, setTab] = useState<AppTab>(initialRoute.tab);
  const [converterCat, setConverterCat] = useState<ConverterCategoryId>(initialRoute.categoryId);
  const [converterToolId, setConverterToolId] = useState<string | null>(initialRoute.toolId);
  const [resumeInitialMode, setResumeInitialMode] = useState<'content' | 'import' | 'ats' | undefined>(undefined);
  const [cmsSlug, setCmsSlug] = useState<string | null>(initialRoute.cmsSlug || null);
  const [cmsItems, setCmsItems] = useState<CmsContentItem[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Auth state hydrated from server HttpOnly session cookie (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<PendingAuthAction | null>(null);

  // Wallet files
  const [vaultFiles, setVaultFiles] = useState<VaultFile[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);

  // Share to free cloud drives modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareFile, setShareFile] = useState<VaultFile | null>(null);
  const [shareBlob, setShareBlob] = useState<Blob | null>(null);

  // Cross-tool image & PDF handoffs into PDF Editor
  const [incomingPdfImage, setIncomingPdfImage] = useState<{ dataUrl: string; name: string } | null>(null);
  const [incomingPdf, setIncomingPdf] = useState<{ bytes: Uint8Array; name: string } | null>(null);

  // Live admin-editable site settings (branding, logo, homepage, footer, Google Ads)
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [authConfig, setAuthConfig] = useState<PublicAuthConfig>({
    emailPasswordEnabled: DEFAULT_AUTH_METHODS.emailPasswordEnabled,
    registrationEnabled: DEFAULT_AUTH_METHODS.registrationEnabled,
    forgotPasswordEnabled: DEFAULT_AUTH_METHODS.forgotPasswordEnabled,
    magicLinkOtpEnabled: DEFAULT_AUTH_METHODS.magicLinkOtpEnabled,
    loginDesignId: DEFAULT_AUTH_METHODS.loginDesignId,
    oauthProviders: DEFAULT_AUTH_METHODS.oauthProviders.map((p) => ({
      ...p,
      configured: false,
    })),
  });

  // Monetization: download gate rules, member entitlement, currencies, and storefront cart handoff
  const [monetizationRules, setMonetizationRules] = useState<DownloadGateRules | null>(null);
  const [memberStatus, setMemberStatus] = useState<EffectiveMemberStatus | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyEntry[]>(DEFAULT_CURRENCIES);
  const [activeCurrencyCode, setActiveCurrencyCode] = useState<string>(() => {
    try {
      return window.localStorage.getItem('yadvi-galaxy-currency') || 'USD';
    } catch {
      return 'USD';
    }
  });
  const [cartCount, setCartCount] = useState(0);
  const [openCartSignal, setOpenCartSignal] = useState(0);
  const [presetCartItem, setPresetCartItem] = useState<CartItem | null>(null);
  const [dlGateState, setDlGateState] = useState<{
    blob: Blob;
    filename: string;
    mimeType: string;
    tool: string;
    rules: DownloadGateRules;
    member: EffectiveMemberStatus;
    authToken: string;
  } | null>(null);

  // Subtle global status notice
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const headerNavRef = useRef<HTMLElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const handleCurrencyChange = useCallback((code: string) => {
    const clean = code.toUpperCase();
    setActiveCurrencyCode(clean);
    try {
      window.localStorage.setItem('yadvi-galaxy-currency', clean);
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshMonetization = useCallback(async (tok?: string | null) => {
    try {
      const res = await apiFetchMemberStatus(tok ?? null);
      setMonetizationRules(res.rules);
      setMemberStatus(res.member);
      if (Array.isArray(res.currencies) && res.currencies.length > 0) {
        setCurrencies(res.currencies);
        const serverDef = (res.rules?.currencyCode || res.currencies[0].code || 'USD').toUpperCase();
        let prevServerDef: string | null = null;
        try {
          prevServerDef = window.localStorage.getItem('yadvi-galaxy-last-default-currency');
          if (prevServerDef !== serverDef) {
            window.localStorage.setItem('yadvi-galaxy-last-default-currency', serverDef);
            window.localStorage.setItem('yadvi-galaxy-currency', serverDef);
          }
        } catch {
          // ignore storage errors
        }
        setActiveCurrencyCode((prev) => {
          if (prevServerDef !== serverDef) {
            return serverDef;
          }
          const valid = res.currencies!.some((c) => c.code === prev);
          return valid ? prev : serverDef;
        });
      }
      return res;
    } catch {
      return null;
    }
  }, []);

  // Load live CMS configuration & register lightweight client error logger
  useEffect(() => {
    apiFetchPublicSiteConfig()
      .then((cfg) => setSiteConfig(cfg))
      .catch(() => undefined);
    apiFetchPublicCms()
      .then((items) => setCmsItems(items))
      .catch(() => undefined);
    apiFetchPublicAuthConfig()
      .then((cfg) => setAuthConfig(cfg))
      .catch(() => undefined);
    apiRestoreSession()
      .then((res) => {
        if (res?.token && res?.user) {
          setToken(res.token);
          setUser(res.user);
          void refreshMonetization(res.token);
        } else {
          void refreshMonetization(null);
        }
      })
      .finally(() => setAuthChecking(false));

    const onError = (e: ErrorEvent) => {
      if (e.message) {
        apiReportClientError({ message: e.message, path: window.location.pathname, level: 'error' });
      }
    };
    const onRejection = (e: PromiseRejectionEvent) => {
      const msg = e.reason instanceof Error ? e.reason.message : String(e.reason || 'Unhandled promise rejection');
      apiReportClientError({ message: msg, path: window.location.pathname, level: 'error' });
    };
    let lastRestoreCheckAt = Date.now();
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastRestoreCheckAt < 6 * 60 * 60 * 1000) return;
      lastRestoreCheckAt = now;
      apiRestoreSession()
        .then((res) => {
          if (res?.token && res?.user) {
            setToken(res.token);
            setUser(res.user);
          }
        })
        .catch(() => undefined);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Sync Tailwind v4 .dark / .dim classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
      root.classList.remove('dim');
    } else if (themeMode === 'dim') {
      root.classList.add('dark', 'dim');
    } else {
      root.classList.remove('dark', 'dim');
    }
    root.dataset.theme = themeMode;
    try {
      window.localStorage.setItem('yadvi-galaxy-theme', themeMode);
    } catch {
      // ignore
    }
  }, [themeMode]);

  // Dynamically toggle upgrade-insecure-requests CSP meta tag to match Admin SSL settings
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const selector = 'meta[http-equiv="Content-Security-Policy"][data-yadvi-ssl="true"]';
    const existing = document.querySelector(selector);
    const shouldUpgrade =
      Boolean(siteConfig.sslUpgradeAssets) &&
      (Boolean(siteConfig.forceSsl) || window.location.protocol === 'https:');
    if (shouldUpgrade) {
      if (!existing) {
        const meta = document.createElement('meta');
        meta.setAttribute('http-equiv', 'Content-Security-Policy');
        meta.setAttribute('content', 'upgrade-insecure-requests');
        meta.setAttribute('data-yadvi-ssl', 'true');
        document.head.appendChild(meta);
      }
    } else if (existing) {
      existing.remove();
    }
  }, [siteConfig.forceSsl, siteConfig.sslUpgradeAssets]);

  // Re-resolve current URL once toolOverrides or published CMS posts/pages load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const resolved = resolveRoute(window.location.pathname, siteConfig.toolOverrides, cmsItems);
    setTab(resolved.tab);
    setConverterCat(resolved.categoryId);
    setConverterToolId(resolved.toolId);
    setCmsSlug(resolved.cmsSlug || null);
  }, [siteConfig.toolOverrides, cmsItems]);

  // Load any custom Google Fonts referenced in the admin Header Menu Builder
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const menuItems = Array.isArray(siteConfig.headerMenu) ? siteConfig.headerMenu : [];
    const families = new Set<string>();
    for (const it of menuItems) {
      if (it.fontFamily && it.fontFamily !== 'Georgia' && /^[a-zA-Z0-9 ]+$/.test(it.fontFamily)) {
        families.add(it.fontFamily.trim());
      }
    }
    if (families.size === 0) return;
    const href = `https://fonts.googleapis.com/css2?${Array.from(families)
      .map((f) => `family=${encodeURIComponent(f)}:wght@100;200;300;400;500;600;700;800;900`)
      .join('&')}&display=swap`;
    const id = 'yadvi-menu-google-fonts';
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  }, [siteConfig.headerMenu]);

  // Close dropdown menus on outside click
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (headerNavRef.current && !headerNavRef.current.contains(e.target as Node)) {
        setOpenDropdownId(null);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const flashBanner = useCallback((msg: string) => {
    setBannerNotice(msg);
    window.setTimeout(() => setBannerNotice(null), 3200);
  }, []);

  const refreshVault = useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? token;
    if (!activeToken) {
      setVaultFiles([]);
      return;
    }
    setVaultLoading(true);
    try {
      const data = await apiFetchVaultFiles(activeToken);
      setVaultFiles(data.files);
    } catch {
      // silently ignore transient fetch errors
    } finally {
      setVaultLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) refreshVault(token);
  }, [token, refreshVault]);

  // Keep app state in sync with browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      const next = resolveRoute(window.location.pathname, siteConfig.toolOverrides, cmsItems);
      setTab(next.tab);
      setConverterCat(next.categoryId);
      setConverterToolId(next.toolId);
      setCmsSlug(next.cmsSlug || null);
      setMobileMenuOpen(false);
      setOpenDropdownId(null);
      setAccountMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [siteConfig.toolOverrides, cmsItems]);

  // Dynamically sync SEO title, description, canonical, OpenGraph, Twitter & JSON-LD
  useEffect(() => {
    const currentPath = getTabHref(tab, converterCat, converterToolId, siteConfig.toolOverrides, cmsSlug);
    const meta = resolveRoute(currentPath, siteConfig.toolOverrides, cmsItems);
    const effectiveOrigin = resolveSslUrl(window.location.origin, siteConfig) || window.location.origin;
    const fullUrl = `${effectiveOrigin}${meta.canonicalPath}`;
    const resolvedTitle =
      meta.canonicalPath === '/' && siteConfig.seoDefaultTitle
        ? siteConfig.seoDefaultTitle
        : meta.title;
    const resolvedDesc =
      meta.canonicalPath === '/' && siteConfig.seoDefaultDescription
        ? siteConfig.seoDefaultDescription
        : meta.description;

    // Lightweight privacy-safe visitor analytics ping:
    // - waits for auth check so logged-in admins are NEVER counted
    // - skips /admin routes
    // - preserves initial search engine referrer (Google, Bing, DuckDuckGo, etc.)
    if (
      typeof window !== 'undefined' &&
      !authChecking &&
      user?.role !== 'admin' &&
      !meta.canonicalPath.startsWith('/admin')
    ) {
      const win = window as unknown as {
        __yadviLastTracked?: string;
        __yadviInitialReferrer?: string;
        __yadviInitialSearch?: string;
      };
      if (win.__yadviInitialReferrer === undefined) {
        win.__yadviInitialReferrer = document.referrer || '';
        win.__yadviInitialSearch = window.location.search || '';
      }
      const isFirstPing = !win.__yadviLastTracked;
      const trackKey = `${meta.canonicalPath}${window.location.search || ''}`;
      if (win.__yadviLastTracked !== trackKey) {
        win.__yadviLastTracked = trackKey;
        let timeZone = '';
        try {
          timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        } catch {
          timeZone = '';
        }
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        fetch('/api/analytics/track', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            path: meta.canonicalPath,
            eventType: 'pageview',
            referrer: isFirstPing ? win.__yadviInitialReferrer : document.referrer || '',
            pageSearch: window.location.search || (isFirstPing ? win.__yadviInitialSearch : '') || '',
            timeZone,
          }),
          keepalive: true,
        }).catch(() => undefined);
      }
    }

    document.title = resolvedTitle;
    setMetaTag('meta[name="description"]', 'content', resolvedDesc);
    setMetaTag('meta[name="robots"]', 'content', meta.canonicalPath === '/admin' ? 'noindex, nofollow' : 'index, follow');
    setMetaTag('meta[property="og:title"]', 'content', resolvedTitle);
    setMetaTag('meta[property="og:description"]', 'content', resolvedDesc);
    setMetaTag('meta[property="og:url"]', 'content', fullUrl);
    setMetaTag('meta[property="og:site_name"]', 'content', siteConfig.brandName || 'Yadvi Galaxy');
    setMetaTag('meta[name="twitter:title"]', 'content', resolvedTitle);
    setMetaTag('meta[name="twitter:description"]', 'content', resolvedDesc);

    let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = fullUrl;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: meta.canonicalPath === '/' ? siteConfig.brandName : `${meta.heading} — ${siteConfig.brandName}`,
          url: fullUrl,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'All',
          description: resolvedDesc,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: meta.breadcrumbs.map((b, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: b.name,
            item: `${effectiveOrigin}${b.path}`,
          })),
        },
      ],
    };
    let ldEl = document.getElementById('yadvi-galaxy-jsonld') as HTMLScriptElement | null;
    if (!ldEl) {
      ldEl = document.createElement('script');
      ldEl.type = 'application/ld+json';
      ldEl.id = 'yadvi-galaxy-jsonld';
      document.head.appendChild(ldEl);
    }
    ldEl.textContent = JSON.stringify(jsonLd);
  }, [tab, converterCat, converterToolId, cmsSlug, siteConfig, cmsItems, authChecking, user?.role, token]);

  const handleNavigate = useCallback(
    (
      nextTab: AppTab,
      category?: ConverterCategoryId,
      toolId?: string | null,
      nextCmsSlug?: string | null
    ) => {
      const nextCat = category ?? (nextTab === 'converter' ? converterCat : 'pdf-office');
      const nextTool = toolId !== undefined ? toolId : null;
      const targetPath = getTabHref(nextTab, category, nextTool, siteConfig.toolOverrides, nextCmsSlug);

      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }

      if (nextTab === 'converter') {
        setConverterCat(nextCat);
        setConverterToolId(nextTool);
      } else {
        setConverterToolId(null);
      }
      setCmsSlug(nextTab === 'post' || nextTab === 'page' ? nextCmsSlug || null : null);
      setTab(nextTab);
      setMobileMenuOpen(false);
      setOpenDropdownId(null);
      setAccountMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [converterCat, siteConfig.toolOverrides]
  );

  const handleConverterRouteChange = useCallback(
    (nextCat: ConverterCategoryId, nextToolId: string | null) => {
      setConverterCat(nextCat);
      setConverterToolId(nextToolId);
      const targetPath = getTabHref('converter', nextCat, nextToolId, siteConfig.toolOverrides);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    },
    [siteConfig.toolOverrides]
  );

  const executeExportUpload = useCallback(
    async (
      authToken: string,
      blob: Blob,
      filename: string,
      mimeType: string,
      tool: string,
      mode: 'download' | 'share'
    ) => {
      try {
        const uploaded = await apiUploadToVault(authToken, blob, filename, mimeType, tool);
        refreshVault(authToken);
        if (mode === 'download') {
          triggerBlobDownload(blob, filename);
          flashBanner(`Downloaded "${filename}". Saved in your Wallet (auto-deletes after 30 days).`);
        } else {
          setShareFile(uploaded);
          setShareBlob(blob);
          setShareOpen(true);
        }
      } catch (err: any) {
        // Always allow download fallback notice on transient upload error
        flashBanner(err?.message || 'Could not save file to your Wallet.');
        if (mode === 'download') {
          triggerBlobDownload(blob, filename);
        }
      }
    },
    [refreshVault, flashBanner]
  );

  const handleProtectedExport = useCallback(
    async (
      blob: Blob,
      filename: string,
      mimeType: string,
      tool: string,
      mode: 'download' | 'share'
    ) => {
      const runWithAuth = async (authToken: string) => {
        if (mode === 'download') {
          const fresh = await refreshMonetization(authToken);
          if (fresh?.rules?.enabled) {
            setDlGateState({
              blob,
              filename,
              mimeType,
              tool,
              rules: fresh.rules,
              member: fresh.member,
              authToken,
            });
            return;
          }
        }
        await executeExportUpload(authToken, blob, filename, mimeType, tool, mode);
      };

      if (!token || !user) {
        setAuthReason(
          mode === 'download'
            ? `Sign in to download "${filename}" and save a temporary copy in your Wallet.`
            : `Sign in to save "${filename}" to your Wallet and share it with free cloud drives.`
        );
        setPendingAction({ label: filename, run: runWithAuth });
        setAuthModalOpen(true);
        return;
      }

      await runWithAuth(token);
    },
    [token, user, refreshMonetization, executeExportUpload]
  );

  const handleDownloadGateProceed = useCallback(
    async (tier: DownloadTier, nextMember: EffectiveMemberStatus) => {
      if (!dlGateState) return;
      const { blob, filename, mimeType, tool, rules, authToken } = dlGateState;
      setMemberStatus(nextMember);
      setDlGateState(null);
      const opt = await optimizeBlobForTier(blob, filename, tier, {
        freeMaxKb: rules.freeMaxKb,
        freeQualityPercent: rules.freeQualityPercent,
      });
      await executeExportUpload(authToken, opt.blob, opt.filename, opt.blob.type || mimeType, tool, 'download');
    },
    [dlGateState, executeExportUpload]
  );

  const handleAuthenticated = async (newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    setAuthModalOpen(false);
    setAuthReason(undefined);
    refreshVault(newToken);
    void refreshMonetization(newToken);
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      await action.run(newToken, newUser);
    } else {
      flashBanner(`Welcome, ${newUser.name}.`);
    }
  };

  const handleLogout = async () => {
    await apiLogout(token);
    setToken(null);
    setUser(null);
    setVaultFiles([]);
    setAccountMenuOpen(false);
    setShareOpen(false);
    void refreshMonetization(null);
    flashBanner('Logged out.');
  };

  const handleAttachToPdf = (dataUrl: string, name: string) => {
    setIncomingPdfImage({ dataUrl, name });
    handleNavigate('pdf-editor');
  };

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 ${
      active
        ? 'text-slate-900 dark:text-slate-50 border-rose-600'
        : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100'
    }`;

  return (
    <div className={`min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${tab !== 'admin' ? 'pb-[60px] md:pb-0' : ''}`}>
      {/* Editable Top Utility Bar: Welcome/Offer Note, Google Translate, Currency Switcher, Cart & Theme Mode */}
      {tab !== 'admin' && siteConfig.topBarConfig && (
        <TopUtilityBar
          config={siteConfig.topBarConfig}
          currencies={currencies}
          activeCurrencyCode={activeCurrencyCode}
          onCurrencyChange={handleCurrencyChange}
          cartCount={cartCount}
          onOpenCart={() => {
            handleNavigate('store');
            setOpenCartSignal((n) => n + 1);
          }}
          themeMode={themeMode}
          onChangeTheme={setThemeMode}
          onNavigateUrl={(url) => {
            const r = resolveRoute(url, siteConfig.toolOverrides, cmsItems);
            handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
          }}
        />
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 h-14 md:h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark + Optional Custom Logo */}
          <a
            href="/"
            onClick={(e) => interceptNavClick(e, () => handleNavigate('home'))}
            className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {siteConfig.logoUrl && (
              <img
                src={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
                alt={siteConfig.brandName}
                className="h-7 w-auto max-w-[120px] object-contain rounded"
              />
            )}
            <span>
              {siteConfig.brandFirst}{' '}
              <span
                className={
                  siteConfig.accentColor === 'indigo'
                    ? 'text-indigo-600'
                    : siteConfig.accentColor === 'emerald'
                    ? 'text-emerald-600'
                    : siteConfig.accentColor === 'amber'
                    ? 'text-amber-600'
                    : siteConfig.accentColor === 'slate'
                    ? 'text-slate-600 dark:text-slate-400'
                    : 'text-rose-600'
                }
              >
                {siteConfig.brandAccent}
              </span>
            </span>
          </a>

          {/* Zone 2: Dynamic Admin-Editable Header Menu (drag/drop, icons, colors, fonts, custom links) */}
          <nav
            ref={headerNavRef}
            className="hidden md:flex items-center gap-4 lg:gap-6"
            aria-label="Primary navigation"
          >
            {(() => {
              const baseMenuList =
                Array.isArray(siteConfig.headerMenu) && siteConfig.headerMenu.length > 0
                  ? siteConfig.headerMenu
                  : DEFAULT_HEADER_MENU;
              const menuList = ensureCoreMenusInList(baseMenuList);
              const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
              const isUrlActive = (url: string) => {
                if (!url || /^https?:\/\//i.test(url)) return false;
                const cleanUrl = url.replace(/\/+$/, '') || '/';
                const cleanCur = currentPath.replace(/\/+$/, '') || '/';
                if (cleanUrl === '/') return cleanCur === '/';
                return cleanCur === cleanUrl || cleanCur.startsWith(`${cleanUrl}/`);
              };
              return menuList
                .filter(
                  (it) =>
                    it.visible !== false &&
                    it.id !== 'nav-admin' &&
                    String(it.url || '').replace(/\/+$/, '') !== '/admin'
                )
                .map((item) => {
                  const visibleChildren = (item.children || []).filter((c) => c.visible !== false);
                  const active =
                    isUrlActive(item.url) || visibleChildren.some((c) => isUrlActive(c.url));
                  const itemUrl = resolveSslUrl(item.url, siteConfig);
                  const isExternal = /^https?:\/\//i.test(itemUrl) || Boolean(item.openInNewTab);
                  const style: React.CSSProperties = {
                    color: active && item.activeColor ? item.activeColor : item.color || undefined,
                    borderBottomColor: active && item.activeColor ? item.activeColor : undefined,
                    fontFamily: item.fontFamily ? `"${item.fontFamily}", sans-serif` : undefined,
                    fontSize: item.fontSize ? `${item.fontSize}px` : undefined,
                    fontWeight: item.fontWeight || undefined,
                  };

                  if (visibleChildren.length > 0) {
                    const isOpen = openDropdownId === item.id;
                    return (
                      <div key={item.id} className="relative">
                        <button
                          type="button"
                          onClick={() => setOpenDropdownId(isOpen ? null : item.id)}
                          style={style}
                          className={`inline-flex items-center gap-1.5 ${navLinkClass(active)}`}
                        >
                          {item.icon && <MenuIcon name={item.icon} className="w-3.5 h-3.5 shrink-0" />}
                          {item.label}
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        {isOpen && (
                          <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-50">
                            {visibleChildren.map((child) => {
                              const childUrl = resolveSslUrl(child.url, siteConfig);
                              const childExt =
                                /^https?:\/\//i.test(childUrl) || Boolean(child.openInNewTab);
                              return (
                                <a
                                  key={child.id}
                                  href={childUrl}
                                  target={childExt ? '_blank' : undefined}
                                  rel={childExt ? 'noopener noreferrer' : undefined}
                                  onClick={(e) => {
                                    if (!childExt && childUrl.startsWith('/')) {
                                      interceptNavClick(e, () => {
                                        const r = resolveRoute(
                                          childUrl,
                                          siteConfig.toolOverrides,
                                          cmsItems
                                        );
                                        handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
                                      });
                                    }
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  {child.icon && (
                                    <MenuIcon
                                      name={child.icon}
                                      className="w-4 h-4 mt-0.5 text-rose-600 dark:text-rose-400 shrink-0"
                                    />
                                  )}
                                  <div>
                                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                      {child.label}
                                    </div>
                                    {child.description && (
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {child.description}
                                      </div>
                                    )}
                                  </div>
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <a
                      key={item.id}
                      href={itemUrl}
                      target={isExternal ? '_blank' : undefined}
                      rel={isExternal ? 'noopener noreferrer' : undefined}
                      style={style}
                      onClick={(e) => {
                        if (!isExternal && itemUrl.startsWith('/')) {
                          interceptNavClick(e, () => {
                            const r = resolveRoute(itemUrl, siteConfig.toolOverrides, cmsItems);
                            handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
                          });
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 ${navLinkClass(active)}`}
                    >
                      {item.icon && <MenuIcon name={item.icon} className="w-3.5 h-3.5 shrink-0" />}
                      {item.label}
                    </a>
                  );
                });
            })()}
          </nav>

          {/* Zone 3: Pricing shortcut + Account Action */}
          <div className="flex items-center gap-2 shrink-0">
            {monetizationRules?.enableStorePage !== false && (
              <a
                href="/pricing"
                onClick={(e) => interceptNavClick(e, () => handleNavigate('pricing'))}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  tab === 'pricing' || tab === 'store'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-rose-600" />
                {memberStatus?.isPremium ? memberStatus.planName : 'Pricing'}
              </a>
            )}
            {user ? (
              <div ref={accountMenuRef} className="relative flex flex-col items-end">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  title={user.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer leading-tight"
                >
                  <span className="max-w-[130px] truncate">Hi, {user.name.split(/\s+/)[0] || user.name}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline leading-tight whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  Log out
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-50">
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Hi, {user.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('vault')}
                      className="w-full flex items-center gap-2 px-3 py-2 mt-1 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Wallet ({vaultFiles.length})
                    </button>
                    {user.role === 'admin' && (
                      <a
                        href="/admin"
                        onClick={(e) => interceptNavClick(e, () => handleNavigate('admin'))}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                        Admin Panel
                      </a>
                    )}
                    <div className="px-2 py-2 border-t border-slate-100 dark:border-slate-800 mt-1">
                      <ThemeModeSwitcher
                        mode={themeMode}
                        onChange={(m) => {
                          setThemeMode(m);
                          setAccountMenuOpen(false);
                        }}
                        size="xs"
                        fullWidth
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Log out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthReason(undefined);
                  setPendingAction(null);
                  setAuthModalOpen(true);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-1 shadow-xl rounded-b-3xl max-h-[75dvh] overflow-y-auto">
            {ensureCoreMenusInList(
              Array.isArray(siteConfig.headerMenu) && siteConfig.headerMenu.length > 0
                ? siteConfig.headerMenu
                : DEFAULT_HEADER_MENU
            )
              .filter(
                (it) =>
                  it.visible !== false &&
                  it.id !== 'nav-admin' &&
                  String(it.url || '').replace(/\/+$/, '') !== '/admin'
              )
              .flatMap((it) => {
                const kids = (it.children || []).filter(
                  (c) =>
                    c.visible !== false &&
                    c.id !== 'nav-admin' &&
                    String(c.url || '').replace(/\/+$/, '') !== '/admin'
                );
                return kids.length > 0 ? [it, ...kids] : [it];
              })
              .map((it) => {
                const itemUrl = resolveSslUrl(it.url, siteConfig);
                const isExt = /^https?:\/\//i.test(itemUrl) || Boolean(it.openInNewTab);
                return (
                  <a
                    key={it.id}
                    href={itemUrl}
                    target={isExt ? '_blank' : undefined}
                    rel={isExt ? 'noopener noreferrer' : undefined}
                    style={{
                      color: it.color || undefined,
                      fontFamily: it.fontFamily ? `"${it.fontFamily}", sans-serif` : undefined,
                      fontWeight: it.fontWeight || undefined,
                    }}
                    onClick={(e) => {
                      if (!isExt && itemUrl.startsWith('/')) {
                        interceptNavClick(e, () => {
                          const r = resolveRoute(itemUrl, siteConfig.toolOverrides, cmsItems);
                          handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
                        });
                      } else {
                        setMobileMenuOpen(false);
                      }
                    }}
                    className="flex items-center gap-2.5 w-full min-h-[44px] text-left px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200/70 dark:active:bg-slate-800 cursor-pointer"
                  >
                    {it.icon && <MenuIcon name={it.icon} className="w-4 h-4 shrink-0" />}
                    {it.label}
                  </a>
                );
              })}
            {user && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 mt-2 px-3 space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Hi, {user.name}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Log out
                </button>
              </div>
            )}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 mt-2 px-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-2">
                Display theme
              </div>
              <ThemeModeSwitcher mode={themeMode} onChange={setThemeMode} size="sm" fullWidth />
            </div>
          </div>
        )}
      </header>

      {/* Optional Admin Announcement Bar */}
      {tab !== 'admin' && siteConfig.announcementEnabled && siteConfig.announcementText && (
        <div className="bg-slate-900 dark:bg-rose-600 text-white text-xs py-2 px-4 text-center">
          {siteConfig.announcementUrl ? (
            <a
              href={resolveSslUrl(siteConfig.announcementUrl, siteConfig)}
              onClick={(e) => {
                if (siteConfig.announcementUrl.startsWith('/')) {
                  interceptNavClick(e, () => {
                    const r = resolveRoute(siteConfig.announcementUrl);
                    handleNavigate(r.tab, r.categoryId, r.toolId);
                  });
                }
              }}
              className="underline underline-offset-2 font-medium hover:opacity-90"
            >
              {siteConfig.announcementText}
            </a>
          ) : (
            <span>{siteConfig.announcementText}</span>
          )}
        </div>
      )}

      {/* Optional Header-Below Google AdSense Slot (skipped on full-height studio editors so toolbars stay locked in place) */}
      {tab !== 'admin' &&
        tab !== 'auth' &&
        tab !== 'pdf-editor' &&
        tab !== 'word-studio' &&
        tab !== 'resume-maker' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full overflow-hidden shrink-0">
            <AdUnitSlot siteConfig={siteConfig} placement="header_below" className="my-2" />
          </div>
        )}

      {/* Main Content View */}
      <div className="flex-1 min-w-0">
        {tab === 'home' && (
          <HomeHubView
            themeMode={themeMode}
            siteConfig={siteConfig}
            onChangeTheme={setThemeMode}
            onNavigate={handleNavigate}
            onOpenResume={(mode) => {
              const path =
                mode === 'import'
                  ? '/resume-maker?mode=import'
                  : mode === 'ats'
                    ? '/resume-maker?mode=ats'
                    : '/resume-maker';
              setResumeInitialMode(mode === 'import' ? 'import' : mode === 'ats' ? 'ats' : 'content');
              window.history.pushState({}, '', path);
              setTab('resume-maker');
              setMobileMenuOpen(false);
              setOpenDropdownId(null);
              setAccountMenuOpen(false);
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          />
        )}
        {tab === 'pdf-editor' && (
          <PdfEditorView
            incomingImage={incomingPdfImage}
            incomingPdf={incomingPdf}
            onConsumeIncomingImage={() => setIncomingPdfImage(null)}
            onConsumeIncomingPdf={() => setIncomingPdf(null)}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'word-studio' && (
          <WordStudioView onProtectedExport={handleProtectedExport} />
        )}
        {tab === 'resume-maker' && (
          <ResumeMakerView
            initialMode={resumeInitialMode}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'ats-checker' && (
          <AtsCheckerView
            onOpenResumeEditor={() => {
              setResumeInitialMode('ats');
              handleNavigate('resume-maker');
            }}
            onEditPdf={(pdf) => {
              if (pdf.bytes.length > 0) {
                setIncomingPdf(pdf);
              }
              handleNavigate('pdf-editor');
            }}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'converter' && (
          <ConverterHubView
            initialCategory={converterCat}
            initialToolId={converterToolId}
            siteConfig={siteConfig}
            onSelectRoute={handleConverterRouteChange}
            onGoHome={() => handleNavigate('home')}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'bg-remover' && (
          <BgRemoverView
            onAttachToPdf={handleAttachToPdf}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'resizer' && (
          <ImageResizerView
            onAttachToPdf={handleAttachToPdf}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'vault' && (
          <VaultView
            user={user}
            token={token}
            files={vaultFiles}
            loading={vaultLoading}
            onRefresh={() => refreshVault()}
            onRequireLogin={() => {
              setAuthReason('Sign in to access your Wallet and share files.');
              setAuthModalOpen(true);
            }}
            onShareFile={(file) => {
              setShareFile(file);
              setShareBlob(null);
              setShareOpen(true);
            }}
            onGoToTool={(t) => handleNavigate(t)}
          />
        )}
        {(tab === 'blog' || tab === 'post' || tab === 'page') && (
          <CmsContentView
            mode={tab}
            slug={cmsSlug}
            items={cmsItems}
            siteConfig={siteConfig}
            onNavigate={handleNavigate}
          />
        )}
        {(tab === 'pricing' || tab === 'store') && (
          <StoreView
            mode={tab}
            user={user}
            token={token}
            activeCurrencyCode={activeCurrencyCode}
            openCartSignal={openCartSignal}
            onCartCountChange={setCartCount}
            presetCartItem={presetCartItem}
            onConsumePresetCartItem={() => setPresetCartItem(null)}
            onNavigate={handleNavigate}
            onRequireLogin={() => {
              setAuthReason('Sign in so your plans and credits sync across devices.');
              setPendingAction(null);
              setAuthModalOpen(true);
            }}
            onEntitlementUpdated={(m) => setMemberStatus(m)}
          />
        )}
        {(tab === 'privacy-policy' || tab === 'terms-and-conditions' || tab === 'refund-policy') && (
          <LegalPageView
            page={tab}
            brandName={siteConfig.brandName}
            contactEmail={siteConfig.contactEmail}
            onBackHome={() => handleNavigate('home')}
            onNavigateTab={(nextTab) => handleNavigate(nextTab)}
          />
        )}
        {tab === 'auth' && (() => {
          const p = typeof window !== 'undefined' ? window.location.pathname : '/login';
          const sp = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
          const resetTok = sp?.get('token') || '';
          const initialMode: AuthViewMode =
            p === '/signup'
              ? 'signup'
              : p === '/forgot-password'
                ? 'forgot'
                : p === '/reset-password'
                  ? 'reset'
                  : 'login';
          return (
            <LoginDesignPage
              design={getLoginDesignById(authConfig.loginDesignId)}
              authConfig={authConfig}
              brandName={siteConfig.brandName}
              logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
              initialMode={initialMode}
              resetToken={resetTok}
              onAuthenticated={(nextToken, nextUser) => {
                handleAuthenticated(nextToken, nextUser);
                handleNavigate('home');
              }}
              onBackHome={() => handleNavigate('home')}
              onNavigateMode={(nextMode) => {
                const routeMap: Record<AuthViewMode, string> = {
                  login: '/login',
                  signup: '/signup',
                  forgot: '/forgot-password',
                  reset: '/reset-password',
                  otp: '/login',
                };
                if (typeof window !== 'undefined' && window.location.pathname !== routeMap[nextMode]) {
                  window.history.pushState({}, '', routeMap[nextMode]);
                }
              }}
            />
          );
        })()}
        {tab === 'admin' && (
          <AdminPanelView
            user={user}
            token={token}
            authChecking={authChecking}
            siteConfig={siteConfig}
            onConfigSaved={(next) => setSiteConfig(next)}
            onCmsUpdated={(next) => setCmsItems(next)}
            onPublicAuthUpdated={(next) => setAuthConfig(next)}
            onAuthenticated={handleAuthenticated}
            onLogout={handleLogout}
            onRequireLogin={() => {
              setAuthReason('Sign in with an administrator account to access the backend.');
              setPendingAction(null);
              setAuthModalOpen(true);
            }}
            onBackToSite={() => handleNavigate('home')}
            onMonetizationUpdated={(newDef) => {
              if (newDef) {
                const upper = newDef.toUpperCase();
                handleCurrencyChange(upper);
                try {
                  window.localStorage.setItem('yadvi-galaxy-last-default-currency', upper);
                } catch {
                  // ignore storage errors
                }
              }
              void refreshMonetization(token);
            }}
          />
        )}
      </div>

      {/* Optional Below-Editor Google AdSense Slot */}
      {tab !== 'home' && tab !== 'admin' && tab !== 'auth' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full overflow-hidden shrink-0">
          <AdUnitSlot siteConfig={siteConfig} placement="editor_below" className="my-4" />
        </div>
      )}

      {/* Reference directory of all other editors & converters below every editor/tool */}
      {tab !== 'home' && tab !== 'admin' && tab !== 'auth' && (
        <RelatedToolsFooter
          currentTab={tab}
          currentCategoryId={converterCat}
          currentToolId={converterToolId}
          toolOverrides={siteConfig.toolOverrides}
          onNavigate={handleNavigate}
        />
      )}

      {/* Optional Above-Footer Google AdSense Slot */}
      {tab !== 'admin' && tab !== 'auth' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full overflow-hidden shrink-0">
          <AdUnitSlot siteConfig={siteConfig} placement="footer_above" className="my-3" />
        </div>
      )}

      {/* Admin-Editable Editorial Footer */}
      {tab !== 'admin' && (
        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="text-center md:text-left space-y-1">
              <div className="text-slate-700 dark:text-slate-300 font-medium">
                {siteConfig.brandName} · {siteConfig.footerTagline}
              </div>
              <div className="text-[11px] opacity-80">
                {siteConfig.footerCopyright}
                {siteConfig.contactEmail ? ` · ${siteConfig.contactEmail}` : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {siteConfig.footerLinks.map((lnk, idx) => {
                const resolvedFooterUrl = resolveSslUrl(lnk.url, siteConfig);
                return (
                <a
                  key={`${lnk.label}-${idx}`}
                  href={resolvedFooterUrl}
                  onClick={(e) => {
                    if (lnk.url.startsWith('/')) {
                      interceptNavClick(e, () => {
                        const r = resolveRoute(lnk.url);
                        handleNavigate(r.tab, r.categoryId, r.toolId);
                      });
                    }
                  }}
                  target={resolvedFooterUrl.startsWith('http') ? '_blank' : undefined}
                  rel={resolvedFooterUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="hover:text-slate-900 dark:hover:text-slate-100"
                >
                  {lnk.label}
                </a>
                );
              })}
              {monetizationRules?.enableStorePage !== false && (
                <>
                  <a
                    href="/pricing"
                    onClick={(e) => interceptNavClick(e, () => handleNavigate('pricing'))}
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Pricing
                  </a>
                  <a
                    href="/store"
                    onClick={(e) => interceptNavClick(e, () => handleNavigate('store'))}
                    className="hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Store
                  </a>
                </>
              )}
              <a
                href="/privacy-policy"
                onClick={(e) => interceptNavClick(e, () => handleNavigate('privacy-policy'))}
                className="hover:text-slate-900 dark:hover:text-slate-100"
              >
                Privacy Policy
              </a>
              <a
                href="/terms-and-conditions"
                onClick={(e) => interceptNavClick(e, () => handleNavigate('terms-and-conditions'))}
                className="hover:text-slate-900 dark:hover:text-slate-100"
              >
                Terms &amp; Conditions
              </a>
              <a
                href="/refund-policy"
                onClick={(e) => interceptNavClick(e, () => handleNavigate('refund-policy'))}
                className="hover:text-slate-900 dark:hover:text-slate-100"
              >
                Refund Policy
              </a>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-900 dark:hover:text-slate-100"
              >
                Sitemap
              </a>
              <ThemeModeSwitcher mode={themeMode} onChange={setThemeMode} size="xs" />
            </div>
          </div>
        </footer>
      )}

      {/* Auth & Cloud Drive Share Modals */}
      <AuthModal
        open={authModalOpen}
        reason={authReason}
        authConfig={authConfig}
        brandName={siteConfig.brandName}
        logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingAction(null);
        }}
        onAuthenticated={handleAuthenticated}
      />

      {token && (
        <CloudShareModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          token={token}
          file={shareFile}
          localBlob={shareBlob}
          onVaultUpdated={() => refreshVault()}
        />
      )}

      {dlGateState && (
        <DownloadGateModal
          open={Boolean(dlGateState)}
          filename={dlGateState.filename}
          blob={dlGateState.blob}
          rules={dlGateState.rules}
          member={dlGateState.member}
          token={dlGateState.authToken}
          onClose={() => setDlGateState(null)}
          onProceed={handleDownloadGateProceed}
          onOpenStore={(target) => {
            setDlGateState(null);
            handleNavigate(target);
          }}
          onBuySingleUnlock={(kind) => {
            const r = dlGateState.rules;
            setDlGateState(null);
            setPresetCartItem({
              kind,
              refId: kind,
              name:
                kind === 'single_unlock'
                  ? r.singleUnlockLabel || 'One-Time HD File Unlock'
                  : 'One-Time High Compression Unlock',
              unitPrice: kind === 'single_unlock' ? r.oneTimeUnlockPrice : r.highCompressionPrice,
              quantity: 1,
            });
            handleNavigate('store');
          }}
        />
      )}

      {/* Mobile App Bottom Tab Navigation */}
      {tab !== 'admin' && tab !== 'auth' && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-stretch justify-around px-1"
        >
          {(
            [
              { id: 'home', label: 'Home', icon: Home, href: '/' },
              { id: 'pdf-editor', label: 'PDF', icon: FileText, href: '/pdf-editor' },
              { id: 'resume-maker', label: 'Resume', icon: UserCheck, href: '/resume-maker' },
              { id: 'converter', label: 'Tools', icon: Layers, href: '/converters' },
              { id: 'vault', label: 'Wallet', icon: Clock, href: '/vault' },
            ] as const
          ).map((navItem) => {
            const Icon = navItem.icon;
            const active = tab === navItem.id;
            return (
              <a
                key={navItem.id}
                href={navItem.href}
                onClick={(e) => interceptNavClick(e, () => handleNavigate(navItem.id))}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors active:scale-95 min-h-[44px] ${
                  active
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{navItem.label}</span>
              </a>
            );
          })}
        </nav>
      )}

      {bannerNotice && (
        <div className="fixed bottom-[76px] md:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-xs font-medium shadow-xl max-w-[90vw] text-center">
          {bannerNotice}
        </div>
      )}

      {siteConfig.popupConfig && (
        <PopupBoxModal
          config={siteConfig.popupConfig}
          currentTab={tab}
          onNavigateUrl={(url) => {
            const r = resolveRoute(url, siteConfig.toolOverrides, cmsItems);
            handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
          }}
        />
      )}
    </div>
  );
}
