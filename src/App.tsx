import React, { Suspense, useEffect, useState, useCallback, useRef } from 'react';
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
  ChevronRight,
  User,
  CheckCircle2,
  Sparkles,
  Mail,
} from 'lucide-react';
import { ThemeModeSwitcher, type ThemeMode } from './components/ThemeModeSwitcher';
import { HomeHubView } from './components/HomeHubView';
import { AdUnitSlot } from './components/AdUnitSlot';
import { MenuIcon } from './components/MenuIcon';
import { TopUtilityBar } from './components/TopUtilityBar';
import { BrandLogo } from './components/BrandLogo';
import type { CartItem } from './components/StoreView';
import type { AuthCompletionMeta, AuthViewMode } from './components/LoginDesignPage';

const PdfEditorView = React.lazy(() =>
  import('./components/PdfEditorView').then((m) => ({ default: m.PdfEditorView }))
);
const UnlockPdfView = React.lazy(() =>
  import('./components/UnlockPdfView').then((m) => ({ default: m.UnlockPdfView }))
);
const WordStudioView = React.lazy(() =>
  import('./components/WordStudioView').then((m) => ({ default: m.WordStudioView }))
);
const ResumeMakerView = React.lazy(() =>
  import('./components/ResumeMakerView').then((m) => ({ default: m.ResumeMakerView }))
);
const AtsCheckerView = React.lazy(() =>
  import('./components/AtsCheckerView').then((m) => ({ default: m.AtsCheckerView }))
);
const InvoiceMakerView = React.lazy(() =>
  import('./components/InvoiceMakerView').then((m) => ({ default: m.InvoiceMakerView }))
);
const ConverterHubView = React.lazy(() =>
  import('./components/ConverterHubView').then((m) => ({ default: m.ConverterHubView }))
);
const BgRemoverView = React.lazy(() =>
  import('./components/BgRemoverView').then((m) => ({ default: m.BgRemoverView }))
);
const ImageResizerView = React.lazy(() =>
  import('./components/ImageResizerView').then((m) => ({ default: m.ImageResizerView }))
);
const BulkImageResizerView = React.lazy(() =>
  import('./components/BulkImageResizerView').then((m) => ({ default: m.BulkImageResizerView }))
);
const VaultView = React.lazy(() =>
  import('./components/VaultView').then((m) => ({ default: m.VaultView }))
);
const AdminPanelView = React.lazy(() =>
  import('./components/AdminPanelView').then((m) => ({ default: m.AdminPanelView }))
);
const RelatedToolsFooter = React.lazy(() =>
  import('./components/RelatedToolsFooter').then((m) => ({ default: m.RelatedToolsFooter }))
);
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CustomerAccountPage = React.lazy(() =>
  import('./components/CustomerAccountPage').then((m) => ({ default: m.CustomerAccountPage }))
);
const LoginDesignPage = React.lazy(() =>
  import('./components/LoginDesignPage').then((m) => ({ default: m.LoginDesignPage }))
);
const CloudShareModal = React.lazy(() =>
  import('./components/CloudShareModal').then((m) => ({ default: m.CloudShareModal }))
);
const CmsContentView = React.lazy(() =>
  import('./components/CmsContentView').then((m) => ({ default: m.CmsContentView }))
);
const StoreView = React.lazy(() =>
  import('./components/StoreView').then((m) => ({ default: m.StoreView }))
);
const DownloadGateModal = React.lazy(() =>
  import('./components/DownloadGateModal').then((m) => ({ default: m.DownloadGateModal }))
);
const PopupBoxModal = React.lazy(() =>
  import('./components/PopupBoxModal').then((m) => ({ default: m.PopupBoxModal }))
);
const LegalPageView = React.lazy(() =>
  import('./components/LegalPageView').then((m) => ({ default: m.LegalPageView }))
);
const ContactPageView = React.lazy(() =>
  import('./components/ContactPageView').then((m) => ({ default: m.ContactPageView }))
);
const ForumView = React.lazy(() =>
  import('./components/ForumView').then((m) => ({ default: m.ForumView }))
);
import {
  apiExchangeOAuthSession,
  apiFetchPublicAuthConfig,
  apiFetchVaultFiles,
  apiLogout,
  apiRestoreSession,
  apiUploadToVault,
  triggerBlobDownload,
} from './lib/api';
import { formatPassDisplayLabel } from './lib/passDuration';
import {
  apiFetchPublicCms,
  apiFetchPublicSiteConfig,
  apiReportClientError,
  apiCheckAdminRoute,
  apiAdminGetAdminSlug,
} from './lib/adminApi';
import { apiFetchMemberStatus } from './lib/monetizationApi';
import { optimizeBlobForTier, type DownloadTier } from './lib/downloadOptimizer';
import { resolveSslUrl } from './lib/ssl';
import { DEFAULT_SITE_CONFIG } from './data/defaultSiteConfig';
import { DEFAULT_CURRENCIES } from './data/currencies';
import { CONVERTER_CATEGORY_MENU_ITEMS, DEFAULT_HEADER_MENU } from './data/defaultHeaderMenu';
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
  HeaderMenuItem,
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

function cloneMenuTree(items: HeaderMenuItem[]): HeaderMenuItem[] {
  return items.map((it) => ({
    ...it,
    children: it.children ? cloneMenuTree(it.children) : [],
  }));
}

function menuHasUrlOrId(items: HeaderMenuItem[], id: string, url: string): boolean {
  const norm = (u: string | undefined) => String(u || '').trim().replace(/\/+$/, '') || '/';
  const target = norm(url);
  for (const it of items) {
    if (it.id === id || norm(it.url) === target) return true;
    if (it.children && menuHasUrlOrId(it.children, id, url)) return true;
  }
  return false;
}

function ensureCoreMenusInList(
  rawMenu: HeaderMenuItem[],
  cmsItems: CmsContentItem[] = []
): HeaderMenuItem[] {
  const next = cloneMenuTree(rawMenu);
  const norm = (u: string | undefined) => String(u || '').trim().replace(/\/+$/, '') || '/';
  const hasUrlOrId = (id: string, url: string) => menuHasUrlOrId(next, id, url);

  // Ensure Home is first if missing
  if (!hasUrlOrId('nav-home', '/')) {
    const homeEntry = DEFAULT_HEADER_MENU.find((it) => it.id === 'nav-home');
    if (homeEntry) next.unshift(cloneMenuTree([homeEntry])[0]);
  }

  // Ensure Documents has PDF Editor, Word Studio, Invoice Generator
  const docItems: HeaderMenuItem[] = [
    {
      id: 'nav-pdf-editor',
      label: 'PDF Editor',
      url: '/pdf-editor',
      icon: 'FileEdit',
      description: 'Edit text, images, signatures & export PDF',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-unlock-pdf',
      label: 'Unlock PDF',
      url: '/unlock-pdf',
      icon: 'Unlock',
      description: 'Remove password protection & download unlocked PDF',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-word-studio',
      label: 'Word Studio',
      url: '/word-studio',
      icon: 'FileText',
      description: 'Edit .docx files with auto font matching',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-invoice',
      label: 'Invoice Generator',
      url: '/invoice',
      icon: 'Receipt',
      description: 'Create, import & export PDF, DOCX, PSD invoices',
      visible: true,
      openInNewTab: false,
    },
  ];
  for (const docItem of docItems) {
    if (hasUrlOrId(docItem.id, docItem.url)) continue;
    const docsGroup = next.find(
      (it) => it.id === 'nav-documents' && (it.children?.length || 0) > 0
    );
    if (docsGroup) {
      docsGroup.children = [...(docsGroup.children || []), docItem];
    } else if (docItem.id === 'nav-invoice') {
      const idx = next.findIndex(
        (it) =>
          it.id === 'nav-resume-maker' ||
          it.id === 'nav-resume-group' ||
          it.id === 'nav-word-studio' ||
          it.id === 'nav-pdf-editor'
      );
      const topItem: HeaderMenuItem = {
        ...docItem,
        color: '',
        activeColor: '',
        fontFamily: '',
        fontSize: 14,
        fontWeight: 500,
        children: [],
      };
      if (idx >= 0) next.splice(idx + 1, 0, topItem);
      else next.push(topItem);
    } else {
      next.push({
        ...docItem,
        color: '',
        activeColor: '',
        fontFamily: '',
        fontSize: 14,
        fontWeight: 500,
        children: [],
      });
    }
  }

  // Ensure Converters is always present with ALL 10 categories & ALL individual converter pages
  const buildConvertersChildren = (): HeaderMenuItem[] => [
    {
      id: 'nav-converters-all',
      label: 'All 78 Converters Directory',
      url: '/converters',
      icon: 'LayoutGrid',
      description: 'Browse every converter in one view',
      visible: true,
      openInNewTab: false,
    },
    ...cloneMenuTree(CONVERTER_CATEGORY_MENU_ITEMS),
  ];

  let convNode = next.find(
    (it) => it.id === 'nav-converters' || norm(it.url) === '/converters'
  );
  if (!convNode) {
    // Also check if nested inside Documents from older saved menus
    for (const parent of next) {
      const nested = (parent.children || []).find(
        (c) => c.id === 'nav-converters' || norm(c.url) === '/converters'
      );
      if (nested) {
        convNode = nested;
        break;
      }
    }
  }
  if (!convNode) {
    const newConv: HeaderMenuItem = {
      id: 'nav-converters',
      label: 'Converters',
      url: '/converters',
      icon: 'Layers',
      color: '',
      activeColor: '',
      fontFamily: '',
      fontSize: 14,
      fontWeight: 500,
      openInNewTab: false,
      visible: true,
      children: buildConvertersChildren(),
    };
    const afterIdx = next.findIndex((it) => it.id === 'nav-documents' || it.id === 'nav-invoice');
    if (afterIdx >= 0) next.splice(afterIdx + 1, 0, newConv);
    else next.push(newConv);
  } else {
    // Guarantee every single converter category & individual tool exists in the submenu
    const existingCats = convNode.children || [];
    const hasAllDir = existingCats.some((c) => norm(c.url) === '/converters');
    const merged: HeaderMenuItem[] = hasAllDir
      ? [...existingCats]
      : [
          {
            id: 'nav-converters-all',
            label: 'All 78 Converters Directory',
            url: '/converters',
            icon: 'LayoutGrid',
            description: 'Browse every converter in one view',
            visible: true,
            openInNewTab: false,
          },
          ...existingCats,
        ];
    for (const catItem of cloneMenuTree(CONVERTER_CATEGORY_MENU_ITEMS)) {
      const foundCat = merged.find(
        (c) => c.id === catItem.id || norm(c.url) === norm(catItem.url)
      );
      if (!foundCat) {
        merged.push(catItem);
      } else {
        const existingTools = foundCat.children || [];
        for (const toolItem of catItem.children || []) {
          if (
            !existingTools.some(
              (t) => t.id === toolItem.id || norm(t.url) === norm(toolItem.url)
            )
          ) {
            existingTools.push(toolItem);
          }
        }
        foundCat.children = existingTools;
      }
    }
    convNode.children = merged;
  }

  // Ensure Resume Maker & ATS Resume Checker are both in menu
  const resumeItems: HeaderMenuItem[] = [
    {
      id: 'nav-resume-maker',
      label: 'Resume Maker',
      url: '/resume-maker',
      icon: 'FileEdit',
      description: 'Build ATS-ready resumes with live preview',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-ats-checker',
      label: 'ATS Resume Checker',
      url: '/ats-checker',
      icon: 'ShieldCheck',
      description: 'Check score across 36 job portals & boost',
      visible: true,
      openInNewTab: false,
    },
  ];
  for (const rItem of resumeItems) {
    if (hasUrlOrId(rItem.id, rItem.url)) continue;
    const resumeGroup = next.find(
      (it) => it.id === 'nav-resume-group' && (it.children?.length || 0) > 0
    );
    if (resumeGroup) {
      resumeGroup.children = [...(resumeGroup.children || []), rItem];
    } else {
      const resumeSingle = next.find((it) => it.id === 'nav-resume-maker');
      if (resumeSingle) {
        resumeSingle.label = 'Resume & ATS';
        resumeSingle.children = [
          {
            id: 'nav-resume-maker-page',
            label: 'Resume Maker',
            url: '/resume-maker',
            icon: 'FileEdit',
            description: 'Build ATS-ready resumes with live preview',
            visible: true,
            openInNewTab: false,
          },
          rItem,
        ];
      } else {
        const moreGroup = next.find((it) => it.id === 'nav-more');
        if (moreGroup) moreGroup.children = [...(moreGroup.children || []), rItem];
        else
          next.push({
            ...rItem,
            color: '',
            activeColor: '',
            fontFamily: '',
            fontSize: 14,
            fontWeight: 500,
            children: [],
          });
      }
    }
  }

  // Ensure Image Tools are present
  const imageItems: HeaderMenuItem[] = [
    {
      id: 'nav-bg-remover',
      label: 'Background Remover',
      url: '/background-remover',
      icon: 'Eraser',
      description: 'Batch transparent PNG cutouts',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-image-resizer',
      label: 'Image Resizer',
      url: '/image-resizer',
      icon: 'Maximize2',
      description: 'Resize by px, cm, inch, mm, % & KB',
      visible: true,
      openInNewTab: false,
    },
    {
      id: 'nav-bulk-resizer',
      label: 'Bulk Resize & Rename (100)',
      url: '/bulk-image-resizer',
      icon: 'Images',
      description: 'Resize & rename up to 100 images',
      visible: true,
      openInNewTab: false,
    },
  ];
  for (const imgItem of imageItems) {
    if (hasUrlOrId(imgItem.id, imgItem.url)) continue;
    const imgGroup = next.find((it) => it.id === 'nav-image-tools');
    if (imgGroup) imgGroup.children = [...(imgGroup.children || []), imgItem];
    else
      next.push({
        ...imgItem,
        color: '',
        activeColor: '',
        fontFamily: '',
        fontSize: 14,
        fontWeight: 500,
        children: [],
      });
  }

  // Ensure all remaining pages live inside "More" submenu if not already in the menu
  const secondaryPages: HeaderMenuItem[] = [
    { id: 'nav-vault', label: 'Wallet & Files', url: '/vault', icon: 'Clock', description: 'Saved exports, QR links & cloud drives', visible: true, openInNewTab: false },
    { id: 'nav-blog', label: 'Blog & Tutorials', url: '/blog', icon: 'Newspaper', description: 'Guides, updates & document tips', visible: true, openInNewTab: false },
    { id: 'nav-pricing', label: 'Pricing & Plans', url: '/pricing', icon: 'Tag', description: 'Free & premium subscription plans', visible: true, openInNewTab: false },
    { id: 'nav-store', label: 'Store & Credit Packs', url: '/store', icon: 'Zap', description: 'Buy credit packs & single-file unlocks', visible: true, openInNewTab: false },
    { id: 'nav-forum', label: 'Forum & Support Tickets', url: '/forum', icon: 'MessageSquare', description: 'Raise tickets, report issues & suggest updates', visible: true, openInNewTab: false },
    { id: 'nav-contact', label: 'Contact Us', url: '/contact', icon: 'Mail', description: 'Email, phone, WhatsApp & inquiry form', visible: true, openInNewTab: false },
    { id: 'nav-privacy-policy', label: 'Privacy Policy', url: '/privacy-policy', icon: 'Lock', description: 'DPDP Act & GDPR data protection', visible: true, openInNewTab: false },
    { id: 'nav-terms', label: 'Terms & Conditions', url: '/terms-and-conditions', icon: 'BookOpen', description: 'Usage rules & file retention policy', visible: true, openInNewTab: false },
    { id: 'nav-refund-policy', label: 'Refund Policy', url: '/refund-policy', icon: 'Info', description: 'Billing & no-refund terms', visible: true, openInNewTab: false },
  ];

  // Append any published custom CMS pages automatically too
  const publishedPages: HeaderMenuItem[] = cmsItems
    .filter((c) => c.type === 'page' && c.status === 'published' && c.slug)
    .map((p) => ({
      id: `nav-cms-page-${p.slug}`,
      label: p.title,
      url: `/${p.slug}`,
      icon: 'FileText',
      description: p.excerpt ? p.excerpt.slice(0, 60) : 'Custom page',
      visible: true,
      openInNewTab: false,
    }))
    .filter((p) => !hasUrlOrId(p.id, p.url));

  const missingSecondary = secondaryPages.filter((sp) => !hasUrlOrId(sp.id, sp.url));
  if (missingSecondary.length > 0 || publishedPages.length > 0) {
    let moreGroup = next.find((it) => it.id === 'nav-more');
    if (!moreGroup) {
      moreGroup = {
        id: 'nav-more',
        label: 'More',
        url: '/blog',
        icon: 'LayoutGrid',
        color: '',
        activeColor: '',
        fontFamily: '',
        fontSize: 14,
        fontWeight: 500,
        openInNewTab: false,
        visible: true,
        children: [],
      };
      next.push(moreGroup);
    }
    const extraChildren = [...missingSecondary];
    if (publishedPages.length > 0) {
      extraChildren.push({
        id: 'nav-more-cms-pages',
        label: 'Pages',
        url: publishedPages[0].url,
        icon: 'Folder',
        description: `${publishedPages.length} published pages`,
        visible: true,
        openInNewTab: false,
        children: publishedPages,
      });
    }
    moreGroup.children = [...(moreGroup.children || []), ...extraChildren];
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
  const [tab, setTab] = useState<AppTab>(initialRoute.tab === 'admin' ? 'home' : initialRoute.tab);
  const [converterCat, setConverterCat] = useState<ConverterCategoryId>(initialRoute.categoryId);
  const [converterToolId, setConverterToolId] = useState<string | null>(initialRoute.toolId);
  const [resumeInitialMode, setResumeInitialMode] = useState<'content' | 'import' | 'ats' | undefined>(undefined);
  const [cmsSlug, setCmsSlug] = useState<string | null>(initialRoute.cmsSlug || null);
  const [cmsItems, setCmsItems] = useState<CmsContentItem[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminSlug, setAdminSlug] = useState<string>('admin');
  const adminRouteVerifiedRef = useRef<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [expandedDesktopMenus, setExpandedDesktopMenus] = useState<Record<string, boolean>>({});
  const [expandedMobileMenus, setExpandedMobileMenus] = useState<Record<string, boolean>>({});
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Auth state hydrated from server HttpOnly session cookie (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<PendingAuthAction | null>(null);
  const [postAuthPrompt, setPostAuthPrompt] = useState<{
    user: AuthUser;
    isNewUser?: boolean;
    emailNotice?: string;
    stayLabel?: string;
  } | null>(null);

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
    authToken: string | null;
  } | null>(null);

  // Subtle global status notice
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const headerNavRef = useRef<HTMLElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountDrawerRef = useRef<HTMLDivElement>(null);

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
    const sp = new URLSearchParams(window.location.search);
    const hasOAuthComplete = sp.get('oauth_complete') === '1';
    if (hasOAuthComplete) {
      sp.delete('oauth_complete');
      const cleanQs = sp.toString();
      window.history.replaceState(
        {},
        '',
        window.location.pathname + (cleanQs ? `?${cleanQs}` : '') + window.location.hash
      );
      apiExchangeOAuthSession(true)
        .then((res) => {
          if (res?.token && res?.user) {
            setToken(res.token);
            setUser(res.user);
            refreshVault(res.token);
            void refreshMonetization(res.token);
            setPostAuthPrompt({
              user: res.user,
              isNewUser: res.isNewUser,
              emailNotice: res.emailNotice,
              stayLabel: 'Continue on Current Page',
            });
            return;
          }
          return apiRestoreSession().then((restored) => {
            if (restored?.token && restored?.user) {
              setToken(restored.token);
              setUser(restored.user);
              void refreshMonetization(restored.token);
            } else {
              void refreshMonetization(null);
            }
          });
        })
        .catch(() => {
          return apiRestoreSession().then((restored) => {
            if (restored?.token && restored?.user) {
              setToken(restored.token);
              setUser(restored.user);
              void refreshMonetization(restored.token);
            } else {
              void refreshMonetization(null);
            }
          });
        })
        .finally(() => setAuthChecking(false));
    } else {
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
    }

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

  // Fetch private admin slug only for authenticated admins
  useEffect(() => {
    if (!token || user?.role !== 'admin') {
      setAdminSlug('admin');
      return;
    }
    apiAdminGetAdminSlug(token)
      .then((slug) => setAdminSlug(slug))
      .catch(() => undefined);
  }, [token, user?.role]);

  // Verify /admin or unknown single-segment path against server-side custom admin slug
  const verifyAndApplyRoute = useCallback(
    async (pathname: string) => {
      const clean = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
      const resolved = resolveRoute(clean, siteConfig.toolOverrides, cmsItems);
      const isSingleSegment = clean !== '/' && !clean.slice(1).includes('/');
      const shouldCheckAdmin =
        resolved.tab === 'admin' || (isSingleSegment && resolved.tab === 'home');

      if (shouldCheckAdmin) {
        const isMatch = await apiCheckAdminRoute(clean);
        if (isMatch) {
          adminRouteVerifiedRef.current = clean;
          setTab('admin');
          setConverterToolId(null);
          setCmsSlug(null);
          return;
        }
        if (resolved.tab === 'admin') {
          // Old /admin link requested while a custom slug is active -> send back to home
          if (window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          }
          setTab('home');
          return;
        }
      }

      setTab(resolved.tab);
      setConverterCat(resolved.categoryId);
      setConverterToolId(resolved.toolId);
      setCmsSlug(resolved.cmsSlug || null);
    },
    [siteConfig.toolOverrides, cmsItems]
  );

  // Re-resolve current URL once toolOverrides or published CMS posts/pages load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    void verifyAndApplyRoute(window.location.pathname);
  }, [verifyAndApplyRoute]);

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
    if (siteConfig.logoFontFamily && /^[a-zA-Z0-9 .,'-]+$/.test(siteConfig.logoFontFamily)) {
      families.add(siteConfig.logoFontFamily.trim());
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
  }, [siteConfig.headerMenu, siteConfig.logoFontFamily]);

  // Close dropdown menus on outside click & Escape; lock body scroll for mobile sidebars
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const target = e.target as Node;
      if (headerNavRef.current && !headerNavRef.current.contains(target)) {
        setOpenDropdownId(null);
      }
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(target) &&
        (!accountDrawerRef.current || !accountDrawerRef.current.contains(target))
      ) {
        setAccountMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdownId(null);
        setMobileMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if ((mobileMenuOpen || accountMenuOpen) && isMobile) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
    return undefined;
  }, [mobileMenuOpen, accountMenuOpen]);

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
      void verifyAndApplyRoute(window.location.pathname);
      setMobileMenuOpen(false);
      setOpenDropdownId(null);
      setAccountMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [verifyAndApplyRoute]);

  // Dynamically sync SEO title, description, canonical, OpenGraph, Twitter & JSON-LD
  useEffect(() => {
    const currentPath = getTabHref(tab, converterCat, converterToolId, siteConfig.toolOverrides, cmsSlug);
    const meta = resolveRoute(currentPath, siteConfig.toolOverrides, cmsItems);
    const seoOv = siteConfig.seoPageOverrides?.[meta.canonicalPath];
    const effectiveOrigin = resolveSslUrl(window.location.origin, siteConfig) || window.location.origin;
    const fullUrl = seoOv?.canonicalUrl?.trim()
      ? seoOv.canonicalUrl.startsWith('/')
        ? `${effectiveOrigin}${seoOv.canonicalUrl}`
        : seoOv.canonicalUrl
      : `${effectiveOrigin}${meta.canonicalPath}`;
    const resolvedTitle =
      seoOv?.title?.trim() ||
      (meta.canonicalPath === '/' && siteConfig.seoDefaultTitle
        ? siteConfig.seoDefaultTitle
        : meta.title);
    const resolvedDesc =
      seoOv?.description?.trim() ||
      (meta.canonicalPath === '/' && siteConfig.seoDefaultDescription
        ? siteConfig.seoDefaultDescription
        : meta.description);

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
    if (seoOv?.keywords?.trim()) {
      setMetaTag('meta[name="keywords"]', 'content', seoOv.keywords.trim());
    }
    setMetaTag(
      'meta[name="robots"]',
      'content',
      seoOv?.robots || (meta.canonicalPath === '/admin' ? 'noindex, nofollow' : 'index, follow')
    );
    setMetaTag('meta[property="og:title"]', 'content', resolvedTitle);
    setMetaTag('meta[property="og:description"]', 'content', resolvedDesc);
    setMetaTag('meta[property="og:url"]', 'content', fullUrl);
    setMetaTag('meta[property="og:site_name"]', 'content', siteConfig.brandName || 'Yadvi Galaxy');
    setMetaTag('meta[name="twitter:title"]', 'content', resolvedTitle);
    setMetaTag('meta[name="twitter:description"]', 'content', resolvedDesc);

    if (siteConfig.faviconUrl) {
      let iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        document.head.appendChild(iconLink);
      }
      iconLink.href = siteConfig.faviconUrl;
    }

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
      const targetPath =
        nextTab === 'admin'
          ? `/${adminSlug || 'admin'}`
          : getTabHref(nextTab, category, nextTool, siteConfig.toolOverrides, nextCmsSlug);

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
    [converterCat, siteConfig.toolOverrides, adminSlug]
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
      mode: 'download' | 'share' = 'download'
    ) => {
      if (mode === 'download') {
        // Always open DownloadGateModal for downloads (guest gets first 3 free downloads/emails -> login required after!)
        const fresh = await refreshMonetization(token);
        if (fresh) {
          setDlGateState({
            blob,
            filename,
            mimeType,
            tool,
            rules: fresh.rules,
            member: fresh.member,
            authToken: token || null,
          });
          return;
        }
        triggerBlobDownload(blob, filename);
        return;
      }

      // Share mode saves to Wallet -> requires login
      if (!token || !user) {
        setAuthReason(
          `Sign in to save "${filename}" to your Wallet and share it with free cloud drives.`
        );
        setPendingAction({
          label: filename,
          run: async (authToken: string) => {
            await executeExportUpload(authToken, blob, filename, mimeType, tool, 'share');
          },
        });
        setAuthModalOpen(true);
        return;
      }

      await executeExportUpload(token, blob, filename, mimeType, tool, 'share');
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
      if (authToken) {
        await executeExportUpload(authToken, opt.blob, opt.filename, opt.blob.type || mimeType, tool, 'download');
      } else {
        triggerBlobDownload(opt.blob, opt.filename);
        flashBanner(`Downloaded "${opt.filename}" (${Math.max(0, (rules.guestFreeDownloadsLimit ?? 3) - nextMember.used)} free guest downloads left).`);
      }
    },
    [dlGateState, executeExportUpload, flashBanner]
  );

  const handleAuthenticated = async (
    newToken: string,
    newUser: AuthUser,
    meta?: AuthCompletionMeta
  ) => {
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
      if (meta?.emailNotice) {
        flashBanner(meta.emailNotice);
      }
    } else {
      setPostAuthPrompt({
        user: newUser,
        isNewUser: meta?.isNewUser,
        emailNotice: meta?.emailNotice,
        stayLabel: tab === 'auth' ? 'Continue to Page' : 'Stay on Current Page',
      });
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
        <div className="h-full max-w-[1440px] mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Left app drawer trigger (mobile) + Single-line Brand Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                setMobileMenuOpen((v) => !v);
              }}
              className="md:hidden p-2 -ml-1 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer"
              aria-label="Open left navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <a
              href="/"
              onClick={(e) => interceptNavClick(e, () => handleNavigate('home'))}
              className="inline-flex items-center whitespace-nowrap shrink-0 cursor-pointer"
              aria-label={siteConfig.brandName}
            >
              <BrandLogo
                logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
                logoImageEnabled={siteConfig.logoImageEnabled}
                brandName={siteConfig.brandName}
                brandFirst={siteConfig.brandFirst}
                brandAccent={siteConfig.brandAccent}
                accentColor={siteConfig.accentColor}
                logoTextEnabled={siteConfig.logoTextEnabled}
                logoTextPosition={siteConfig.logoTextPosition}
                logoTextFirstColor={siteConfig.logoTextFirstColor}
                logoTextAccentColor={siteConfig.logoTextAccentColor}
                logoFontFamily={siteConfig.logoFontFamily}
                logoFontSize={siteConfig.logoFontSize}
                logoFontWeight={siteConfig.logoFontWeight}
                logoTaglineEnabled={siteConfig.logoTaglineEnabled}
                logoTaglineText={siteConfig.logoTaglineText}
                logoTaglineColor={siteConfig.logoTaglineColor}
                variant="header"
              />
            </a>
          </div>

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
              const menuList = ensureCoreMenusInList(baseMenuList, cmsItems);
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
                          <div className="absolute left-0 top-full mt-2 w-80 max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-50 space-y-0.5">
                            {visibleChildren.map((child) => {
                              const grandKids = (child.children || []).filter(
                                (g) =>
                                  g.visible !== false &&
                                  g.id !== 'nav-admin' &&
                                  String(g.url || '').replace(/\/+$/, '') !== '/admin'
                              );
                              const childUrl = resolveSslUrl(child.url, siteConfig);
                              const childExt =
                                /^https?:\/\//i.test(childUrl) || Boolean(child.openInNewTab);

                              if (grandKids.length > 0) {
                                const isSubOpen = Boolean(expandedDesktopMenus[child.id]);
                                return (
                                  <div key={child.id} className="rounded-lg overflow-hidden">
                                    <button
                                      type="button"
                                      aria-expanded={isSubOpen}
                                      onClick={() =>
                                        setExpandedDesktopMenus((prev) => ({
                                          ...prev,
                                          [child.id]: !isSubOpen,
                                        }))
                                      }
                                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                                        isSubOpen ? 'bg-slate-50 dark:bg-slate-800/70' : ''
                                      }`}
                                    >
                                      <span className="flex items-start gap-2.5 min-w-0">
                                        {child.icon && (
                                          <MenuIcon
                                            name={child.icon}
                                            className="w-4 h-4 mt-0.5 text-rose-600 dark:text-rose-400 shrink-0"
                                          />
                                        )}
                                        <span className="min-w-0">
                                          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                            <span className="truncate">{child.label}</span>
                                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                                              {grandKids.length}
                                            </span>
                                          </span>
                                          {child.description && (
                                            <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                              {child.description}
                                            </span>
                                          )}
                                        </span>
                                      </span>
                                      <ChevronDown
                                        className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                                          isSubOpen ? 'rotate-180' : ''
                                        }`}
                                      />
                                    </button>
                                    {isSubOpen && (
                                      <div className="ml-4 my-1 pl-2 border-l-2 border-slate-200 dark:border-slate-700 space-y-0.5">
                                        <a
                                          href={childUrl}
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
                                          className="block px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                        >
                                          View all in {child.label} →
                                        </a>
                                        {grandKids.map((gk) => {
                                          const gkUrl = resolveSslUrl(gk.url, siteConfig);
                                          const gkExt =
                                            /^https?:\/\//i.test(gkUrl) || Boolean(gk.openInNewTab);
                                          return (
                                            <a
                                              key={gk.id}
                                              href={gkUrl}
                                              target={gkExt ? '_blank' : undefined}
                                              rel={gkExt ? 'noopener noreferrer' : undefined}
                                              onClick={(e) => {
                                                if (!gkExt && gkUrl.startsWith('/')) {
                                                  interceptNavClick(e, () => {
                                                    const r = resolveRoute(
                                                      gkUrl,
                                                      siteConfig.toolOverrides,
                                                      cmsItems
                                                    );
                                                    handleNavigate(
                                                      r.tab,
                                                      r.categoryId,
                                                      r.toolId,
                                                      r.cmsSlug
                                                    );
                                                  });
                                                }
                                                setOpenDropdownId(null);
                                              }}
                                              className="block px-2.5 py-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                            >
                                              <div className="text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">
                                                {gk.label}
                                              </div>
                                              {gk.description && (
                                                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                                  {gk.description}
                                                </div>
                                              )}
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
                                  className="w-full flex items-start gap-2.5 px-3 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  {child.icon && (
                                    <MenuIcon
                                      name={child.icon}
                                      className="w-4 h-4 mt-0.5 text-rose-600 dark:text-rose-400 shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {child.label}
                                    </div>
                                    {child.description && (
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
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
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAccountMenuOpen((o) => !o);
                  }}
                  title={user.name}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 md:py-1 rounded-xl md:rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer leading-tight"
                  aria-label="Open account and admin menu"
                >
                  <span className="md:hidden w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                    {(user.name.trim()[0] || 'U').toUpperCase()}
                  </span>
                  <span className="max-w-[96px] sm:max-w-[130px] truncate">
                    Hi, {user.name.split(/\s+/)[0] || user.name}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden md:inline-flex mt-0.5 items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline leading-tight whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  Log out
                </button>
                {accountMenuOpen && (
                  <div className="hidden md:block absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-50">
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
                      onClick={() => {
                        setAccountMenuOpen(false);
                        handleNavigate('account');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 mt-1 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-rose-600" />
                      My Account
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNavigate('vault')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Wallet ({vaultFiles.length})
                    </button>
                    {user.role === 'admin' && (
                      <a
                        href={`/${adminSlug || 'admin'}`}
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
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAuthReason(undefined);
                    setPendingAction(null);
                    setAuthModalOpen(true);
                  }}
                  className="px-3.5 sm:px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAccountMenuOpen((o) => !o);
                  }}
                  className="md:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Open quick menu"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Left Slide-Over Navigation App Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Main navigation drawer"
        >
          <div
            className="app-drawer-backdrop fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="app-drawer-left relative z-10 w-[min(84vw,320px)] h-[100dvh] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col pt-safe">
            <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center min-w-0">
                <BrandLogo
                  logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
                  logoImageEnabled={siteConfig.logoImageEnabled}
                  brandName={siteConfig.brandName}
                  brandFirst={siteConfig.brandFirst}
                  brandAccent={siteConfig.brandAccent}
                  accentColor={siteConfig.accentColor}
                  logoTextEnabled={siteConfig.logoTextEnabled}
                  logoTextPosition={siteConfig.logoTextPosition}
                  logoTextFirstColor={siteConfig.logoTextFirstColor}
                  logoTextAccentColor={siteConfig.logoTextAccentColor}
                  logoFontFamily={siteConfig.logoFontFamily}
                  logoFontSize={siteConfig.logoFontSize}
                  logoFontWeight={siteConfig.logoFontWeight}
                  logoTaglineEnabled={siteConfig.logoTaglineEnabled}
                  logoTaglineText={siteConfig.logoTaglineText}
                  logoTaglineColor={siteConfig.logoTaglineColor}
                  variant="mobile"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Mobile navigation">
              {(() => {
                const cleanCur =
                  (typeof window !== 'undefined' ? window.location.pathname : '/').replace(
                    /\/+$/,
                    ''
                  ) || '/';
                const isNodeUrlActive = (node: HeaderMenuItem): boolean => {
                  const u = resolveSslUrl(node.url, siteConfig);
                  const isExt = /^https?:\/\//i.test(u) || Boolean(node.openInNewTab);
                  if (isExt) return false;
                  const cleanUrl = u.replace(/\/+$/, '') || '/';
                  return cleanUrl === '/'
                    ? cleanCur === '/'
                    : cleanCur === cleanUrl || cleanCur.startsWith(`${cleanUrl}/`);
                };
                const hasActiveDescendant = (node: HeaderMenuItem): boolean =>
                  (node.children || []).some(
                    (c) =>
                      c.visible !== false && (isNodeUrlActive(c) || hasActiveDescendant(c))
                  );
                const renderMobileNode = (it: HeaderMenuItem, depth = 0): React.ReactNode => {
                  const kids = (it.children || []).filter(
                    (c) =>
                      c.visible !== false &&
                      c.id !== 'nav-admin' &&
                      String(c.url || '').replace(/\/+$/, '') !== '/admin'
                  );
                  if (kids.length > 0) {
                    const activeBranch = hasActiveDescendant(it);
                    const isExpanded =
                      expandedMobileMenus[it.id] !== undefined
                        ? expandedMobileMenus[it.id]
                        : activeBranch;
                    return (
                      <div key={it.id} className="space-y-0.5">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedMobileMenus((prev) => ({
                              ...prev,
                              [it.id]: !isExpanded,
                            }))
                          }
                          style={{
                            color: !activeBranch && it.color ? it.color : undefined,
                            fontFamily: it.fontFamily ? `"${it.fontFamily}", sans-serif` : undefined,
                            fontWeight: it.fontWeight || undefined,
                          }}
                          className={`flex items-center justify-between gap-2 w-full ${
                            depth === 0 ? 'min-h-[44px] text-sm px-3 py-2.5' : 'min-h-[40px] text-[13px] px-2.5 py-2'
                          } text-left rounded-xl transition-colors cursor-pointer ${
                            activeBranch
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-semibold'
                              : 'font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            {it.icon && (
                              <MenuIcon
                                name={it.icon}
                                className={`${depth === 0 ? 'w-4 h-4' : 'w-3.5 h-3.5 text-rose-600 dark:text-rose-400'} shrink-0`}
                              />
                            )}
                            <span className="truncate">{it.label}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                              {kids.length}
                            </span>
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 opacity-60 shrink-0 transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isExpanded && (
                          <div className="ml-3.5 pl-2.5 border-l-2 border-slate-200 dark:border-slate-700 space-y-0.5 pb-1">
                            {kids.map((child) => renderMobileNode(child, depth + 1))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const itemUrl = resolveSslUrl(it.url, siteConfig);
                  const isExt = /^https?:\/\//i.test(itemUrl) || Boolean(it.openInNewTab);
                  const isActive = isNodeUrlActive(it);
                  return (
                    <a
                      key={it.id}
                      href={itemUrl}
                      target={isExt ? '_blank' : undefined}
                      rel={isExt ? 'noopener noreferrer' : undefined}
                      style={{
                        color: !isActive && it.color ? it.color : undefined,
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
                      className={`flex items-start justify-between gap-2 w-full ${
                        depth === 0 ? 'min-h-[44px] px-3 py-2.5 text-sm' : 'min-h-[40px] px-2.5 py-2 text-[13px]'
                      } text-left rounded-xl transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold'
                          : 'font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200/70'
                      }`}
                    >
                      <span className="inline-flex items-start gap-2.5 min-w-0">
                        {it.icon && (
                          <MenuIcon
                            name={it.icon}
                            className={`${depth > 0 ? 'w-3.5 h-3.5 mt-0.5 text-rose-600 dark:text-rose-400' : 'w-4 h-4 mt-0.5'} shrink-0`}
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block leading-snug truncate">{it.label}</span>
                          {depth > 0 && it.description && (
                            <span className="block text-[10px] font-normal text-slate-500 dark:text-slate-400 truncate">
                              {it.description}
                            </span>
                          )}
                        </span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 mt-1 opacity-40 shrink-0" />
                    </a>
                  );
                };

                return ensureCoreMenusInList(
                  Array.isArray(siteConfig.headerMenu) && siteConfig.headerMenu.length > 0
                    ? siteConfig.headerMenu
                    : DEFAULT_HEADER_MENU,
                  cmsItems
                )
                  .filter(
                    (it) =>
                      it.visible !== false &&
                      it.id !== 'nav-admin' &&
                      String(it.url || '').replace(/\/+$/, '') !== '/admin'
                  )
                  .map((it) => renderMobileNode(it, 0));
              })()}

              {monetizationRules?.enableStorePage !== false && (
                <a
                  href="/pricing"
                  onClick={(e) => interceptNavClick(e, () => handleNavigate('pricing'))}
                  className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3 py-2.5 mt-2 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Crown className="w-4 h-4 text-rose-600" />
                    {memberStatus?.isPremium ? memberStatus.planName : 'Pricing & Plans'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-40" />
                </a>
              )}

              {user?.role === 'admin' && (
                <a
                  href={`/${adminSlug || 'admin'}`}
                  onClick={(e) => interceptNavClick(e, () => handleNavigate('admin'))}
                  className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-rose-400" />
                    Admin Panel
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                </a>
              )}
            </nav>

            <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 p-4 pb-safe space-y-2">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Display theme
              </div>
              <ThemeModeSwitcher mode={themeMode} onChange={setThemeMode} size="sm" fullWidth />
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Right Slide-Over Account & Admin App Drawer */}
      {accountMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Account and admin drawer"
        >
          <div
            className="app-drawer-backdrop fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setAccountMenuOpen(false)}
          />
          <aside
            ref={accountDrawerRef}
            className="app-drawer-right relative z-10 w-[min(82vw,300px)] h-[100dvh] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col pt-safe"
          >
            <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {user ? 'Account & Admin' : 'Quick Menu'}
              </span>
              <button
                type="button"
                onClick={() => setAccountMenuOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close right menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {user ? (
                <>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 p-3 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-rose-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
                      {(user.name.trim()[0] || 'U').toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {user.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </div>
                      <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                        {user.role === 'admin'
                          ? 'Administrator'
                          : memberStatus?.isPremium
                            ? memberStatus.planName
                            : 'Member'}
                      </div>
                    </div>
                  </div>

                  {user.role === 'admin' && (
                    <a
                      href={`/${adminSlug || 'admin'}`}
                      onClick={(e) => interceptNavClick(e, () => handleNavigate('admin'))}
                      className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-900 dark:bg-rose-600 text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        Open Admin Panel
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-75" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      handleNavigate('account');
                    }}
                    className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <User className="w-4 h-4" />
                      My Account (Profile &amp; Orders)
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-75" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigate('vault')}
                    className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-slate-500" />
                      Wallet &amp; Files
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {vaultFiles.length}
                    </span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setAuthReason(undefined);
                    setPendingAction(null);
                    setAuthModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Sign in / Create Account
                </button>
              )}

              <a
                href="/ats-checker"
                onClick={(e) => interceptNavClick(e, () => handleNavigate('ats-checker'))}
                className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl ats-shiny-btn text-sm font-semibold cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  Check Free ATS
                </span>
                <ChevronRight className="w-4 h-4 opacity-85" />
              </a>

              {monetizationRules?.enableStorePage !== false && (
                <a
                  href="/pricing"
                  onClick={(e) => interceptNavClick(e, () => handleNavigate('pricing'))}
                  className="flex items-center justify-between gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Crown className="w-4 h-4 text-rose-600" />
                    {memberStatus?.isPremium ? memberStatus.planName : 'Pricing & Plans'}
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-40" />
                </a>
              )}
            </div>

            <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 p-4 pb-safe space-y-3">
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Display theme
                </div>
                <ThemeModeSwitcher
                  mode={themeMode}
                  onChange={(m) => {
                    setThemeMode(m);
                  }}
                  size="sm"
                  fullWidth
                />
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    void handleLogout();
                  }}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Log out
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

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
        <Suspense
          fallback={
            <div className="flex min-h-[45vh] items-center justify-center p-8 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2.5">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-rose-600 dark:border-slate-700 dark:border-t-rose-500" />
                <span>Loading tool…</span>
              </div>
            </div>
          }
        >
        {tab === 'pdf-editor' && (
          <PdfEditorView
            incomingImage={incomingPdfImage}
            incomingPdf={incomingPdf}
            onConsumeIncomingImage={() => setIncomingPdfImage(null)}
            onConsumeIncomingPdf={() => setIncomingPdf(null)}
            onProtectedExport={handleProtectedExport}
          />
        )}
        {tab === 'unlock-pdf' && (
          <UnlockPdfView
            onProtectedExport={handleProtectedExport}
            onOpenInPdfEditor={(pdf) => {
              setIncomingPdf(pdf);
              handleNavigate('pdf-editor');
            }}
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
        {tab === 'invoice' && (
          <InvoiceMakerView onProtectedExport={handleProtectedExport} />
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
        {tab === 'bulk-resizer' && (
          <BulkImageResizerView onProtectedExport={handleProtectedExport} />
        )}
        {tab === 'vault' && (
          <VaultView
            user={user}
            token={token}
            files={vaultFiles}
            loading={vaultLoading}
            onRefresh={() => refreshVault()}
            onUserUpdated={(updatedUser) => setUser(updatedUser)}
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
              brandFirst={siteConfig.brandFirst}
              brandAccent={siteConfig.brandAccent}
              logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
              logoImageEnabled={siteConfig.logoImageEnabled}
              logoTextEnabled={siteConfig.logoTextEnabled}
              logoTextPosition={siteConfig.logoTextPosition}
              logoTextFirstColor={siteConfig.logoTextFirstColor}
              logoTextAccentColor={siteConfig.logoTextAccentColor}
              logoFontFamily={siteConfig.logoFontFamily}
              logoFontSize={siteConfig.logoFontSize}
              logoFontWeight={siteConfig.logoFontWeight}
              logoTaglineEnabled={siteConfig.logoTaglineEnabled}
              logoTaglineText={siteConfig.logoTaglineText}
              logoTaglineColor={siteConfig.logoTaglineColor}
              initialMode={initialMode}
              resetToken={resetTok}
              onAuthenticated={(nextToken, nextUser, meta) => {
                void handleAuthenticated(nextToken, nextUser, meta);
                const returnTarget = meta?.returnTo;
                const isSafeRelative =
                  typeof returnTarget === 'string' &&
                  returnTarget.startsWith('/') &&
                  !returnTarget.startsWith('//') &&
                  !returnTarget.includes('\\') &&
                  returnTarget !== '/' &&
                  !/^\/(login|signup|forgot-password|reset-password)/i.test(returnTarget);
                if (isSafeRelative) {
                  window.history.replaceState({}, '', returnTarget);
                  void verifyAndApplyRoute(returnTarget);
                } else {
                  handleNavigate('home');
                }
              }}
              onBackHome={() => handleNavigate('home')}
              onNavigateMode={(nextMode) => {
                const routeMap: Record<AuthViewMode, string> = {
                  login: '/login',
                  signup: '/signup',
                  forgot: '/forgot-password',
                  reset: '/reset-password',
                  otp: '/login',
                  'admin-link': '/login',
                };
                if (typeof window !== 'undefined' && window.location.pathname !== routeMap[nextMode]) {
                  window.history.pushState({}, '', routeMap[nextMode]);
                }
              }}
            />
          );
        })()}
        {tab === 'contact' && (
          <ContactPageView
            siteConfig={siteConfig}
            onOpenForum={() => handleNavigate('forum')}
          />
        )}
        {tab === 'account' && (
          <CustomerAccountPage
            user={user}
            token={token}
            authChecking={authChecking}
            memberStatus={memberStatus}
            vaultFiles={vaultFiles}
            onUserUpdated={(updated) => {
              setUser(updated);
              flashBanner('Account profile updated.');
            }}
            onRequireLogin={() => {
              setAuthReason('Sign in or create an account to manage your profile, plan, and orders.');
              setPendingAction(null);
              setAuthModalOpen(true);
            }}
            onOpenPricing={() => handleNavigate('pricing')}
            onOpenStore={() => handleNavigate('store')}
            onOpenWallet={() => handleNavigate('vault')}
            onOpenAdmin={user?.role === 'admin' ? () => handleNavigate('admin') : undefined}
            onBackHome={() => handleNavigate('home')}
            onLogout={handleLogout}
          />
        )}
        {tab === 'forum' && (
          <ForumView
            user={user}
            token={token}
            initialPageContext={
              typeof window !== 'undefined'
                ? new URLSearchParams(window.location.search).get('from') || '/'
                : '/'
            }
            onAdminMagicLogin={(nextToken, nextUser) => {
              handleAuthenticated(nextToken, nextUser);
            }}
          />
        )}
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
            onAdminSlugChanged={(newSlug) => setAdminSlug(newSlug)}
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
        </Suspense>
      </div>

      {/* Optional Below-Editor Google AdSense Slot */}
      {tab !== 'home' && tab !== 'admin' && tab !== 'auth' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full overflow-hidden shrink-0">
          <AdUnitSlot siteConfig={siteConfig} placement="editor_below" className="my-4" />
        </div>
      )}

      {/* Reference directory of all other editors & converters below every editor/tool */}
      {tab !== 'home' && tab !== 'admin' && tab !== 'auth' && tab !== 'account' && (
        <Suspense fallback={null}>
          <RelatedToolsFooter
            currentTab={tab}
            currentCategoryId={converterCat}
            currentToolId={converterToolId}
            toolOverrides={siteConfig.toolOverrides}
            onNavigate={handleNavigate}
          />
        </Suspense>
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
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            open={authModalOpen}
            reason={authReason}
            authConfig={authConfig}
            brandName={siteConfig.brandName}
            brandFirst={siteConfig.brandFirst}
            brandAccent={siteConfig.brandAccent}
            logoUrl={resolveSslUrl(siteConfig.logoUrl, siteConfig)}
            logoImageEnabled={siteConfig.logoImageEnabled}
            logoTextEnabled={siteConfig.logoTextEnabled}
            logoTextPosition={siteConfig.logoTextPosition}
            logoTextFirstColor={siteConfig.logoTextFirstColor}
            logoTextAccentColor={siteConfig.logoTextAccentColor}
            logoFontFamily={siteConfig.logoFontFamily}
            logoFontSize={siteConfig.logoFontSize}
            logoFontWeight={siteConfig.logoFontWeight}
            logoTaglineEnabled={siteConfig.logoTaglineEnabled}
            logoTaglineText={siteConfig.logoTaglineText}
            logoTaglineColor={siteConfig.logoTaglineColor}
            onClose={() => {
              setAuthModalOpen(false);
              setPendingAction(null);
            }}
            onAuthenticated={handleAuthenticated}
          />
        </Suspense>
      )}

      {postAuthPrompt && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Signed in"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {postAuthPrompt.isNewUser
                    ? `Welcome, ${postAuthPrompt.user.name}!`
                    : `Signed in as ${postAuthPrompt.user.name}`}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {postAuthPrompt.isNewUser
                    ? 'Your customer account is ready and your saved files are protected for 30 days.'
                    : 'Choose where you would like to go next.'}
                </p>
              </div>
            </div>

            {postAuthPrompt.emailNotice && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>{postAuthPrompt.emailNotice}</span>
              </div>
            )}

            <div className="mt-5 grid gap-2.5">
              <button
                type="button"
                onClick={() => setPostAuthPrompt(null)}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                {postAuthPrompt.stayLabel || 'Stay on Current Page'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPostAuthPrompt(null);
                  handleNavigate('account');
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:opacity-90 dark:bg-rose-600 cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                Go to My Account (Profile, Plan &amp; Orders)
              </button>
              {!memberStatus?.isPremium && (
                <button
                  type="button"
                  onClick={() => {
                    setPostAuthPrompt(null);
                    handleNavigate('pricing');
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200 transition-colors hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  View Subscription Plans &amp; Offers
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {token && shareOpen && (
        <Suspense fallback={null}>
          <CloudShareModal
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            token={token}
            file={shareFile}
            localBlob={shareBlob}
            onVaultUpdated={() => refreshVault()}
          />
        </Suspense>
      )}

      {dlGateState && (
        <Suspense fallback={null}>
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
          onRequireLogin={() => {
            setAuthReason('Sign in or create a free account to continue downloading or emailing files.');
            setPendingAction(null);
            setAuthModalOpen(true);
          }}
          onMemberUpdated={(nextMember) => {
            setMemberStatus(nextMember);
            setDlGateState((prev) => (prev ? { ...prev, member: nextMember } : prev));
          }}
          onBuySingleUnlock={(kind) => {
            const r = dlGateState.rules;
            setDlGateState(null);
            setPresetCartItem({
              kind,
              refId:
                kind === 'single_unlimited_pass'
                  ? 'single-unlimited-pass'
                  : kind === 'hc_unlimited_pass'
                    ? 'hc-unlimited-pass'
                    : kind,
              name:
                kind === 'single_unlock'
                  ? r.singleUnlockLabel || 'One-Time HD File Unlock'
                  : kind === 'single_unlimited_pass'
                    ? formatPassDisplayLabel(
                        r.singleUnlimitedHours ?? 24,
                        r.singleUnlimitedMinutes ?? 0,
                        'HD + Max Compression',
                        r.singleUnlimitedLabel
                      )
                    : kind === 'multi_file_pack'
                      ? `Multi-File Pack (${r.multiFilePackCount ?? 10} unlocks)`
                      : kind === 'hc_unlimited_pass'
                        ? formatPassDisplayLabel(
                            r.hcUnlimitedHours ?? 24,
                            r.hcUnlimitedMinutes ?? 0,
                            'High Compression',
                            r.hcUnlimitedLabel
                          )
                        : 'One-Time High Compression Unlock',
              unitPrice:
                kind === 'single_unlock'
                  ? r.oneTimeUnlockPrice
                  : kind === 'single_unlimited_pass'
                    ? r.singleUnlimitedPrice ?? 4.99
                    : kind === 'multi_file_pack'
                      ? r.multiFilePackPrice ?? 5.99
                      : kind === 'hc_unlimited_pass'
                        ? r.hcUnlimitedPrice ?? 3.49
                        : r.highCompressionPrice,
              quantity: 1,
            });
            handleNavigate('store');
          }}
        />
        </Suspense>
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

      {siteConfig.popupConfig?.enabled && (
        <Suspense fallback={null}>
          <PopupBoxModal
            config={siteConfig.popupConfig}
            currentTab={tab}
            onNavigateUrl={(url) => {
              const r = resolveRoute(url, siteConfig.toolOverrides, cmsItems);
              handleNavigate(r.tab, r.categoryId, r.toolId, r.cmsSlug);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
