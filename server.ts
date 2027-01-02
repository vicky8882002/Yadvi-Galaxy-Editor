import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { execFile } from 'child_process';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { parseInvoiceWithGemini } from './server/invoiceParserService.ts';
import { inspectPdfLockStatus, unlockPdfWorkflow } from './server/pdfUnlockEngine.ts';

const execFileAsync = promisify(execFile);
import { getAllSeoRoutes, resolveRoute } from './src/data/routes.ts';
import { DEFAULT_SITE_CONFIG } from './src/data/defaultSiteConfig.ts';
import {
  DEFAULT_HEADER_MENU,
  isSafeHexColor,
  isValidSlug,
  slugifyText,
} from './src/data/defaultHeaderMenu.ts';
import {
  DEFAULT_AUTH_METHODS,
  DEFAULT_EMAIL_SETTINGS,
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_LAYOUT_PRESETS,
  EMAIL_PROVIDER_META,
  OAUTH_PROVIDER_META,
} from './src/data/defaultAuthEmailConfig.ts';
import { LOGIN_DESIGNS } from './src/data/loginDesigns.ts';
import {
  OAUTH_NONCE_COOKIE,
  OAUTH_PROVIDER_DEFS,
  buildAuthorizeUrl,
  consumeOAuthLoginCookie,
  consumeOAuthState,
  detectHttpsRequest,
  exchangeCodeForProfile,
  getExpectedOrigin,
  getOAuthCredentials,
  getOAuthRedirectUri,
  isAllowedRequestOrigin,
  isLocalhostHostname,
  renderOAuthCallbackHtml,
  saveOAuthLoginCookie,
} from './server/oauthHelpers.ts';
import {
  dispatchEmail,
  getEmailProviderStatuses,
  renderPetalEmailHtml,
} from './server/emailService.ts';
import {
  buildCompleteZipBuffer,
  buildPhpBundleFiles,
  canAddDbTarget,
  computeNextScheduledRunAt,
  evaluateDueScheduledSync,
  generateConfigurationManualPdf,
  getEnvDbConfig,
  getServerClockLabel,
  loadDbSyncStore,
  loadExternalDbState,
  normalizeDbSyncTarget,
  runMultiTargetSync,
  sanitizeDailyTimes,
  saveDbSyncStore,
  testDbSyncTarget,
  testExternalDbConnection,
  toPublicDbSyncTarget,
  type HostingExportContext,
} from './server/hostingBundleService.ts';
import {
  DEFAULT_FX_SYNC,
  applyPaidOrderEntitlements,
  applySandboxPersona,
  buildSandboxViewStore,
  computeMemberStatus,
  consumeDownloadQuota,
  convertAllCatalogPrices,
  createDefaultSandboxStore,
  createOrderFromServerCatalog,
  createSandboxOrder,
  getSandboxIdentity,
  loadEcommerceStore,
  loadSandboxStore,
  logSandboxEvent,
  sanitizeAdsTxtContent,
  sanitizeCurrencies,
  sanitizeFxSync,
  sanitizePlan,
  sanitizeProduct,
  sanitizeProductSubscriptionOverride,
  sanitizeRules,
  saveEcommerceStore,
  saveSandboxStore,
  syncLiveCurrencyRates,
  type EcommerceStore,
  type OrderStatus,
  type SandboxPersonaId,
  type SandboxStore,
} from './server/ecommerceService.ts';
import {
  BACKUP_RETENTION_DAYS,
  BACKUP_TABLES,
  applyTableRestore,
  computeDirectoryFootprint,
  createBackupSnapshot,
  deleteBackupSnapshot,
  isValidBackupTableKey,
  listBackupSnapshots,
  loadBackupSnapshot,
  loadFailoverStore,
  logFailoverEvent,
  parseBackupCsv,
  previewRestoreDiff,
  restoreBackupSnapshotFromDb,
  sanitizeTablesForExport,
  saveFailoverStore,
  serializeBackupToCsv,
  type BackupTableKey,
  type InsertPosition,
  type RestoreMode,
} from './server/backupFailoverService.ts';
import {
  analyticsEventsToCsv,
  buildAnalyticsEvent,
  buildAnalyticsSummary,
  extractClientIp,
  loadAnalyticsEvents,
  replaceAnalyticsEvents,
  resolveVisitorGeo,
  saveAnalyticsEvents,
} from './server/analyticsService.ts';
import { createForumService } from './server/forumService.ts';
import { DEFAULT_CONTACT_CONFIG } from './src/data/defaultSiteExtras.ts';
import type {
  AdFormat,
  AdPlacementId,
  AuthMethodsConfig,
  CmsContentItem,
  CmsContentStatus,
  CmsContentType,
  ContactFieldType,
  ContactFormConfig,
  ContactFormField,
  EmailOutboxEntry,
  EmailSettingsConfig,
  EmailTemplateConfig,
  EmailTemplateId,
  EmailTemplatesMap,
  ForumTicketStatus,
  HeaderMenuItem,
  OAuthProviderId,
  PublicAuthConfig,
  SeoPageOverride,
  SiteConfig,
  SystemErrorLog,
  ToolOverride,
  UserRole,
} from './src/types.ts';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getSafeRequestHost(req: Request): string {
  const rawHost =
    (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() ||
    req.get('host') ||
    `localhost:${PORT}`;
  return rawHost.replace(/[^a-zA-Z0-9.:[\]-]/g, '') || `localhost:${PORT}`;
}

function upgradeUrlIfSsl(rawUrl: string, shouldUpgrade: boolean): string {
  if (!shouldUpgrade || !rawUrl || !/^http:\/\//i.test(rawUrl)) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (isLocalhostHostname(parsed.hostname)) return rawUrl;
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function getBaseOrigin(req: Request): string {
  const host = getSafeRequestHost(req);
  const reqIsLocal = isLocalhostHostname(host);
  const reqIsHttps = detectHttpsRequest(req);
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    try {
      const parsed = new URL(configured);
      if (!isLocalhostHostname(parsed.hostname)) {
        if (siteConfig?.forceSsl) {
          parsed.protocol = 'https:';
          return parsed.origin;
        }
        // When Force SSL is OFF, respect the visitor's actual protocol (HTTP vs HTTPS)
        if (!reqIsLocal && reqIsHttps !== (parsed.protocol === 'https:')) {
          return `${reqIsHttps ? 'https' : 'http'}://${host}`;
        }
        return parsed.origin;
      }
    } catch {
      // fall through to request-derived origin
    }
  }
  const proto = siteConfig?.forceSsl && !reqIsLocal ? 'https' : reqIsHttps ? 'https' : 'http';
  return `${proto}://${host}`;
}

const RESERVED_ADMIN_SLUGS = new Set([
  'login',
  'signup',
  'forgot-password',
  'reset-password',
  'pricing',
  'store',
  'invoice',
  'invoice-maker',
  'invoice-generator',
  'billing',
  'pdf-editor',
  'unlock-pdf',
  'pdf-unlock',
  'word-studio',
  'resume-maker',
  'ats-checker',
  'ats-resume-checker',
  'background-remover',
  'image-resizer',
  'converters',
  'convert',
  'vault',
  'blog',
  'contact',
  'contact-us',
  'forum',
  'tickets',
  'support',
  'privacy-policy',
  'terms-and-conditions',
  'refund-policy',
  'api',
  'assets',
  'robots.txt',
  'sitemap.xml',
  'ads.txt',
  'favicon.ico',
]);

function normalizeAdminSlugInput(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function validateAdminSlug(raw: unknown): { ok: true; slug: string } | { ok: false; error: string } {
  const slug = normalizeAdminSlugInput(raw);
  if (!slug || slug.length < 3 || slug.length > 48) {
    return { ok: false, error: 'Admin link slug must be 3–48 characters using lowercase letters, numbers, or hyphens.' };
  }
  if (RESERVED_ADMIN_SLUGS.has(slug)) {
    return { ok: false, error: `"/${slug}" is reserved for an existing page. Choose a different slug.` };
  }
  if (slug.includes('/')) {
    return { ok: false, error: 'Admin link slug must be a single path segment without slashes.' };
  }
  return { ok: true, slug };
}

function getActiveAdminSlug(): string {
  const checked = validateAdminSlug(siteConfig?.adminSlug || 'admin');
  return checked.ok ? checked.slug : 'admin';
}

function getPublicSiteConfigForClient(): SiteConfig {
  const { adminSlug: _omitAdminSlug, ...publicCfg } = siteConfig;
  const upgrade = Boolean(siteConfig.forceSsl && siteConfig.sslUpgradeAssets);
  if (!upgrade) return publicCfg as SiteConfig;
  return {
    ...publicCfg,
    logoUrl: upgradeUrlIfSsl(siteConfig.logoUrl, true),
    announcementUrl: upgradeUrlIfSsl(siteConfig.announcementUrl, true),
    heroImageUrl: upgradeUrlIfSsl(siteConfig.heroImageUrl, true),
    footerLinks: siteConfig.footerLinks.map((l) => ({
      ...l,
      url: upgradeUrlIfSsl(l.url, true),
    })),
    adSlots: siteConfig.adSlots.map((s) => ({
      ...s,
      houseUrl: s.houseUrl ? upgradeUrlIfSsl(s.houseUrl, true) : s.houseUrl,
    })),
  } as SiteConfig;
}

function injectRouteSeo(html: string, reqPath: string, origin: string): string {
  const meta = resolveRoute(reqPath, siteConfig?.toolOverrides, getPublishedCmsItems());
  const seoOverride = siteConfig?.seoPageOverrides?.[meta.canonicalPath];
  const canonicalRaw = seoOverride?.canonicalUrl?.trim();
  const fullUrl =
    canonicalRaw && (/^https?:\/\//i.test(canonicalRaw) || canonicalRaw.startsWith('/'))
      ? canonicalRaw.startsWith('/')
        ? `${origin}${canonicalRaw}`
        : canonicalRaw
      : `${origin}${meta.canonicalPath}`;
  const titleText =
    seoOverride?.title?.trim() ||
    (meta.canonicalPath === '/' && siteConfig?.seoDefaultTitle
      ? siteConfig.seoDefaultTitle
      : meta.title);
  const descText =
    seoOverride?.description?.trim() ||
    (meta.canonicalPath === '/' && siteConfig?.seoDefaultDescription
      ? siteConfig.seoDefaultDescription
      : meta.description);
  const keywordsText = seoOverride?.keywords?.trim() || '';
  const escTitle = escapeHtmlAttr(titleText);
  const escDesc = escapeHtmlAttr(descText);
  const escUrl = escapeHtmlAttr(fullUrl);
  const brand = siteConfig?.brandName || 'Yadvi Galaxy';
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name:
          seoOverride?.heading?.trim() ||
          (meta.canonicalPath === '/' ? brand : `${meta.heading} — ${brand}`),
        url: fullUrl,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'All',
        description: descText,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: meta.breadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.name,
          item: `${origin}${b.path}`,
        })),
      },
    ],
  }).replace(/</g, '\\u003c');

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${escDesc}" />`
  );
  if (keywordsText) {
    const escKw = escapeHtmlAttr(keywordsText);
    if (/<meta\s+name="keywords"[^>]*>/i.test(out)) {
      out = out.replace(/<meta\s+name="keywords"[^>]*>/i, `<meta name="keywords" content="${escKw}" />`);
    } else {
      out = out.replace('</head>', `  <meta name="keywords" content="${escKw}" />\n</head>`);
    }
  }
  const robotsValue =
    seoOverride?.robots?.trim() ||
    (meta.canonicalPath === '/admin' ||
    meta.canonicalPath === '/login' ||
    meta.canonicalPath === '/signup' ||
    meta.canonicalPath === '/forgot-password' ||
    meta.canonicalPath === '/reset-password'
      ? 'noindex, nofollow'
      : '');
  if (robotsValue) {
    out = out.replace(
      /<meta\s+name="robots"[^>]*>/i,
      `<meta name="robots" content="${escapeHtmlAttr(robotsValue)}" />`
    );
  }
  if (siteConfig?.faviconUrl) {
    const safeFav = escapeHtmlAttr(siteConfig.faviconUrl);
    if (/<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*>/i.test(out)) {
      out = out.replace(
        /<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*>/i,
        `<link rel="icon" href="${safeFav}" />`
      );
    } else {
      out = out.replace('</head>', `  <link rel="icon" href="${safeFav}" />\n</head>`);
    }
  }
  out = out.replace(
    /<meta\s+property="og:title"[^>]*>/i,
    `<meta property="og:title" content="${escTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"[^>]*>/i,
    `<meta property="og:description" content="${escDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:site_name"[^>]*>/i,
    `<meta property="og:site_name" content="${escapeHtmlAttr(brand)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"[^>]*>/i,
    `<meta name="twitter:title" content="${escTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"[^>]*>/i,
    `<meta name="twitter:description" content="${escDesc}" />`
  );
  out = out.replace(
    /<script\s+type="application\/ld\+json"\s+id="yadvi-galaxy-jsonld">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json" id="yadvi-galaxy-jsonld">${jsonLd}</script>`
  );
  out = out.replace(
    '</head>',
    `  <link rel="canonical" href="${escUrl}" />\n  <meta property="og:url" content="${escUrl}" />\n</head>`
  );
  return out;
}

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Persistent storage defaults to workspace root; set YADVI_DATA_DIR / YADVI_VAULT_DIR
// outside the Git checkout folder so GitHub deploys never wipe accounts or sessions.
const ROOT_DIR = process.cwd();
let storagePermissionWarning = '';
let dataDirWritable = true;
let vaultDirWritable = true;

function tryChmodWritable(dir: string): void {
  try {
    if (fs.existsSync(dir)) {
      fs.chmodSync(dir, 0o775);
    }
  } catch {
    // Not owner or read-only filesystem; ignore
  }
}

function isDirWritable(dir: string, requiredSubdirs: string[] = []): boolean {
  const dirsToCheck = [dir, ...requiredSubdirs.map((sub) => path.resolve(dir, sub))];
  for (const target of dirsToCheck) {
    try {
      fs.mkdirSync(target, { recursive: true, mode: 0o775 });
    } catch {
      tryChmodWritable(path.dirname(target));
      try {
        fs.mkdirSync(target, { recursive: true, mode: 0o775 });
      } catch {
        return false;
      }
    }
    const probe = path.join(target, `.yg-write-probe-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    try {
      fs.writeFileSync(probe, 'ok', 'utf8');
      fs.unlinkSync(probe);
    } catch {
      tryChmodWritable(target);
      try {
        fs.writeFileSync(probe, 'ok', 'utf8');
        fs.unlinkSync(probe);
      } catch {
        return false;
      }
    }
  }
  return true;
}

function copyJsonTreeSafe(srcDir: string, dstDir: string, depth = 0): void {
  if (depth > 3) return;
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(srcDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const src = path.join(srcDir, entry.name);
    const dst = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      try {
        fs.mkdirSync(dst, { recursive: true });
        copyJsonTreeSafe(src, dst, depth + 1);
      } catch {
        // skip unreadable subdir
      }
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    if (fs.existsSync(dst)) continue;
    try {
      fs.copyFileSync(src, dst);
    } catch {
      // skip unreadable file
    }
  }
}

const resolveStorageDir = (
  envVar: string | undefined,
  fallbackName: string,
  requiredSubdirs: string[] = []
): { dir: string; fallbackUsed: boolean; primary: string } => {
  const trimmed = typeof envVar === 'string' ? envVar.trim() : '';
  const primary = trimmed ? path.resolve(trimmed) : path.resolve(ROOT_DIR, fallbackName);
  if (isDirWritable(primary, requiredSubdirs)) {
    return { dir: primary, fallbackUsed: false, primary };
  }
  const fallback = path.resolve(os.tmpdir(), `yadvi-galaxy-${fallbackName}`);
  try {
    fs.mkdirSync(fallback, { recursive: true });
    for (const sub of requiredSubdirs) {
      fs.mkdirSync(path.resolve(fallback, sub), { recursive: true });
    }
    // Preserve readable JSON files (including backups/archive) from the read-only primary dir
    copyJsonTreeSafe(primary, fallback);
  } catch {
    // ignore
  }
  const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
  const gid = typeof process.getgid === 'function' ? process.getgid() : uid;
  console.warn(
    `[storage] Permission denied writing to "${primary}". Falling back to writable "${fallback}" so saving and database sync keep working. ` +
      `To persist local files in "${primary}", run on host: chown -R ${uid}:${gid} "${primary}"`
  );
  return { dir: fallback, fallbackUsed: true, primary };
};

const rebuildStoragePermissionWarning = () => {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
  const gid = typeof process.getgid === 'function' ? process.getgid() : uid;
  const issues: string[] = [];
  if (!dataDirWritable) {
    issues.push(
      `Cannot write to "${dataResolved.primary}" (EACCES). Using temporary writable folder "${DATA_DIR}" so MySQL/PostgreSQL sync and settings keep working safely.`
    );
  }
  if (!vaultDirWritable) {
    issues.push(
      `Cannot write to "${vaultResolved.primary}" (EACCES). Using temporary writable folder "${VAULT_DIR}" for Wallet uploads.`
    );
  }
  if (issues.length === 0) {
    storagePermissionWarning = '';
    return;
  }
  storagePermissionWarning =
    `${issues.join(' ')} On your host server run: mkdir -p ./data/backups/archive ./tmp_vault && chown -R ${uid}:${gid} ./data ./tmp_vault ` +
    `(or rebuild with the updated Docker image which auto-repairs folder ownership on startup).`;
};

const vaultResolved = resolveStorageDir(process.env.YADVI_VAULT_DIR, 'tmp_vault');
const dataResolved = resolveStorageDir(process.env.YADVI_DATA_DIR, 'data', ['backups', 'backups/archive']);
const VAULT_DIR = vaultResolved.dir;
let DATA_DIR = dataResolved.dir;
const forumService = createForumService(DATA_DIR);
vaultDirWritable = !vaultResolved.fallbackUsed;
dataDirWritable = !dataResolved.fallbackUsed;
rebuildStoragePermissionWarning();
let USERS_FILE = path.resolve(DATA_DIR, 'users.json');
let SITE_CONFIG_FILE = path.resolve(DATA_DIR, 'site_config.json');
let CMS_CONTENT_FILE = path.resolve(DATA_DIR, 'cms_content.json');
let ERROR_LOGS_FILE = path.resolve(DATA_DIR, 'error_logs.json');
let AUTH_EMAIL_CONFIG_FILE = path.resolve(DATA_DIR, 'auth_email_config.json');
let EMAIL_OUTBOX_FILE = path.resolve(DATA_DIR, 'email_outbox.json');
let SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
let VAULT_INDEX_FILE = path.resolve(DATA_DIR, '_index.json');
const SESSION_COOKIE = 'yg_session';

function syncDataFilePaths(dir: string) {
  DATA_DIR = dir;
  USERS_FILE = path.resolve(dir, 'users.json');
  SITE_CONFIG_FILE = path.resolve(dir, 'site_config.json');
  CMS_CONTENT_FILE = path.resolve(dir, 'cms_content.json');
  ERROR_LOGS_FILE = path.resolve(dir, 'error_logs.json');
  AUTH_EMAIL_CONFIG_FILE = path.resolve(dir, 'auth_email_config.json');
  EMAIL_OUTBOX_FILE = path.resolve(dir, 'email_outbox.json');
  SESSIONS_FILE = path.resolve(dir, 'sessions.json');
  VAULT_INDEX_FILE = path.resolve(dir, '_index.json');
}

function writeDataFileAtomic(
  fileName: string,
  payload: string,
  opts?: { mode?: number }
): void {
  const tryDir = (dir: string): boolean => {
    const target = path.resolve(dir, fileName);
    const tmp = `${target}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(tmp, payload, opts?.mode ? { encoding: 'utf8', mode: opts.mode } : 'utf8');
      try {
        fs.renameSync(tmp, target);
      } catch {
        fs.writeFileSync(target, payload, opts?.mode ? { encoding: 'utf8', mode: opts.mode } : 'utf8');
      }
      return true;
    } catch {
      return false;
    } finally {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore
      }
    }
  };

  if (tryDir(DATA_DIR)) return;

  const fallbackDir = path.resolve(os.tmpdir(), 'yadvi-galaxy-data');
  if (path.resolve(DATA_DIR) !== fallbackDir && tryDir(fallbackDir)) {
    const prevDir = DATA_DIR;
    try {
      fs.mkdirSync(path.resolve(fallbackDir, 'backups', 'archive'), { recursive: true });
      copyJsonTreeSafe(prevDir, fallbackDir);
    } catch {
      // ignore
    }
    syncDataFilePaths(fallbackDir);
    dataResolved.fallbackUsed = true;
    dataDirWritable = false;
    rebuildStoragePermissionWarning();
    console.warn(
      `[storage] Data directory "${prevDir}" became unavailable at runtime; switched active storage to "${fallbackDir}" so the site keeps running.`
    );
    return;
  }

  throw new Error(`Could not write ${fileName} to "${DATA_DIR}" or fallback storage.`);
}

try {
  fs.mkdirSync(VAULT_DIR, { recursive: true });
} catch {
  // handled by fallback above
}
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
} catch {
  // handled by fallback above
}

// 30-day retention policy in milliseconds
const FILE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 30 * 1000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_RENEW_THROTTLE_MS = 60 * 1000;
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024; // 40 MB per file
const MAX_FILES_PER_USER = 50;

// Secret stays strictly in server memory / env var (for share/CSRF & deploy-surviving session tokens)
const ENV_SESSION_SECRET = typeof process.env.SESSION_SECRET === 'string' ? process.env.SESSION_SECRET.trim() : '';
const HAS_PERSISTENT_SESSION_SECRET = ENV_SESSION_SECRET.length >= 16;
const SESSION_SECRET = ENV_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (ENV_SESSION_SECRET && !HAS_PERSISTENT_SESSION_SECRET) {
  console.warn('[auth] SESSION_SECRET should be at least 16 characters to enable deploy-surviving signed sessions.');
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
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
  passwordSalt: string;
  passwordHash: string;
  createdAt: number;
  updatedAt?: number;
}

interface VaultFileMeta {
  id: string;
  ownerId: string;
  ownerEmail: string;
  originalName: string;
  safeDownloadName: string;
  mimeType: string;
  size: number;
  tool: string;
  createdAt: number;
  expiresAt: number;
  shareNonce: string;
  shareActive: boolean;
}

interface StoredSession {
  uid: string;
  name?: string;
  email: string;
  role: UserRole;
  rememberMe: boolean;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  jti?: string;
}

interface SignedSessionPayload {
  v: 2;
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  rememberMe: boolean;
  iat: number;
  exp: number;
  jti: string;
}

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    token: string;
    tokenHash: string;
    rememberMe: boolean;
    expiresAt: number;
    viaCookie: boolean;
    jti?: string;
    renewed?: boolean;
    signedFallback?: boolean;
  };
}

// Persistent account records (hashed passwords only)
const usersByEmail = new Map<string, StoredUser>();
const usersById = new Map<string, StoredUser>();
const revokedTokens = new Map<string, number>();
// Persisted revoked session keys (SHA-256 token hashes and signed-token jtis)
const revokedSessionKeys = new Map<string, number>();
// Active sessions keyed by SHA-256 hash of session token (never plaintext)
const sessionsByHash = new Map<string, StoredSession>();
const MAX_ACTIVE_SESSIONS = 2000;
const MAX_REVOKED_SESSION_KEYS = 5000;

// Ephemeral 30-day file metadata map
const vaultFiles = new Map<string, VaultFileMeta>();

// Persistent CMS settings & error logs
let siteConfig: SiteConfig = structuredClone(DEFAULT_SITE_CONFIG);
let errorLogs: SystemErrorLog[] = [];
const MAX_ERROR_LOGS = 250;

// Persistent Auth & Email configuration (NO secrets stored here — all secrets come from process.env)
let authMethodsConfig: AuthMethodsConfig = structuredClone(DEFAULT_AUTH_METHODS);
let emailSettingsConfig: EmailSettingsConfig = structuredClone(DEFAULT_EMAIL_SETTINGS);
let emailTemplatesConfig: EmailTemplatesMap = structuredClone(DEFAULT_EMAIL_TEMPLATES);
let emailOutbox: EmailOutboxEntry[] = [];
const MAX_OUTBOX_ENTRIES = 80;

// Ephemeral single-use hashed OTP & Password Reset tokens
interface HashedActionToken {
  email: string;
  userId?: string;
  hash: string;
  expiresAt: number;
  attempts: number;
}
const emailOtpStore = new Map<string, HashedActionToken>();
const passwordResetStore = new Map<string, HashedActionToken>();

function sha256HexServer(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function loadAuthEmailConfig() {
  try {
    if (fs.existsSync(AUTH_EMAIL_CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(AUTH_EMAIL_CONFIG_FILE, 'utf8'));
      if (raw?.authMethods && typeof raw.authMethods === 'object') {
        authMethodsConfig = sanitizeAuthMethods(raw.authMethods, authMethodsConfig);
      }
      if (raw?.emailSettings && typeof raw.emailSettings === 'object') {
        emailSettingsConfig = sanitizeEmailSettings(raw.emailSettings, emailSettingsConfig);
      }
      if (raw?.emailTemplates && typeof raw.emailTemplates === 'object') {
        emailTemplatesConfig = sanitizeEmailTemplates(raw.emailTemplates, emailTemplatesConfig);
      }
    }
  } catch {
    // Keep defaults on malformed file
  }
  try {
    if (fs.existsSync(EMAIL_OUTBOX_FILE)) {
      const raw = JSON.parse(fs.readFileSync(EMAIL_OUTBOX_FILE, 'utf8'));
      if (Array.isArray(raw)) emailOutbox = raw.slice(0, MAX_OUTBOX_ENTRIES);
    }
  } catch {
    emailOutbox = [];
  }
}

function saveAuthEmailConfig() {
  try {
    writeDataFileAtomic(
      'auth_email_config.json',
      JSON.stringify(
        {
          authMethods: authMethodsConfig,
          emailSettings: emailSettingsConfig,
          emailTemplates: emailTemplatesConfig,
        },
        null,
        2
      )
    );
  } catch {
    // Ignore persistence error
  }
}

function recordOutboxEntry(entry: EmailOutboxEntry) {
  emailOutbox.unshift(entry);
  if (emailOutbox.length > MAX_OUTBOX_ENTRIES) emailOutbox.length = MAX_OUTBOX_ENTRIES;
  try {
    writeDataFileAtomic('email_outbox.json', JSON.stringify(emailOutbox));
  } catch {
    // Ignore outbox persistence error
  }
}

const VALID_DESIGN_IDS = new Set(LOGIN_DESIGNS.map((d) => d.id));
const VALID_OAUTH_IDS = new Set(OAUTH_PROVIDER_META.map((p) => p.id));
const VALID_EMAIL_PROVIDERS = new Set(EMAIL_PROVIDER_META.map((p) => p.id));
const VALID_EMAIL_LAYOUTS = new Set(EMAIL_LAYOUT_PRESETS.map((l) => l.id));

function sanitizeAuthMethods(raw: any, base: AuthMethodsConfig): AuthMethodsConfig {
  const incomingProviders = Array.isArray(raw?.oauthProviders) ? raw.oauthProviders : [];
  const oauthProviders = OAUTH_PROVIDER_META.map((meta, idx) => {
    const existing = base.oauthProviders.find((p) => p.id === meta.id);
    const match = incomingProviders.find((p: any) => p && p.id === meta.id && VALID_OAUTH_IDS.has(p.id));
    return {
      id: meta.id,
      label: meta.label,
      enabled: match?.enabled !== undefined ? Boolean(match.enabled) : existing?.enabled ?? false,
      order: Number.isFinite(Number(match?.order)) ? Math.max(1, Math.min(20, Number(match.order))) : existing?.order ?? idx + 1,
      buttonText: cleanStr(match?.buttonText, existing?.buttonText || meta.defaultButtonText, 50),
    };
  }).sort((a, b) => a.order - b.order);

  const designCandidate = typeof raw?.loginDesignId === 'string' ? raw.loginDesignId.trim() : base.loginDesignId;
  const loginDesignId = VALID_DESIGN_IDS.has(designCandidate) ? designCandidate : base.loginDesignId;

  return {
    emailPasswordEnabled: raw?.emailPasswordEnabled !== undefined ? Boolean(raw.emailPasswordEnabled) : base.emailPasswordEnabled,
    registrationEnabled: raw?.registrationEnabled !== undefined ? Boolean(raw.registrationEnabled) : base.registrationEnabled,
    forgotPasswordEnabled: raw?.forgotPasswordEnabled !== undefined ? Boolean(raw.forgotPasswordEnabled) : base.forgotPasswordEnabled,
    magicLinkOtpEnabled: raw?.magicLinkOtpEnabled !== undefined ? Boolean(raw.magicLinkOtpEnabled) : base.magicLinkOtpEnabled,
    otpExpiryMinutes: Math.max(5, Math.min(60, Number(raw?.otpExpiryMinutes ?? base.otpExpiryMinutes) || 15)),
    resetExpiryMinutes: Math.max(10, Math.min(120, Number(raw?.resetExpiryMinutes ?? base.resetExpiryMinutes) || 30)),
    requireVerificationNotice: Boolean(raw?.requireVerificationNotice ?? base.requireVerificationNotice),
    loginDesignId,
    oauthProviders,
    updatedAt: Date.now(),
  };
}

function sanitizeEmailSettings(raw: any, base: EmailSettingsConfig): EmailSettingsConfig {
  const provider = VALID_EMAIL_PROVIDERS.has(raw?.activeProvider)
    ? raw.activeProvider
    : base.activeProvider;
  const fromEmailRaw = typeof raw?.fromEmail === 'string' ? raw.fromEmail.trim() : base.fromEmail;
  const replyToRaw = typeof raw?.replyTo === 'string' ? raw.replyTo.trim() : base.replyTo;
  const port = Math.max(1, Math.min(65535, Number(raw?.smtpPort ?? base.smtpPort) || 587));
  return {
    activeProvider: provider,
    fromName: cleanStr(raw?.fromName, base.fromName, 80) || 'Yadvi Galaxy',
    fromEmail: isValidEmail(fromEmailRaw) ? fromEmailRaw : base.fromEmail,
    replyTo: !replyToRaw || isValidEmail(replyToRaw) ? replyToRaw : base.replyTo,
    smtpHost: cleanStr(raw?.smtpHost, base.smtpHost, 160).replace(/[^a-zA-Z0-9.-]/g, ''),
    smtpPort: port,
    smtpSecure: raw?.smtpSecure !== undefined ? Boolean(raw.smtpSecure) : base.smtpSecure,
    mailgunDomain: cleanStr(raw?.mailgunDomain, base.mailgunDomain, 160).replace(/[^a-zA-Z0-9.-]/g, ''),
    mailgunRegion: raw?.mailgunRegion === 'eu' ? 'eu' : 'us',
    updatedAt: Date.now(),
  };
}

function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function sanitizeEmailTemplate(raw: any, base: EmailTemplateConfig): EmailTemplateConfig {
  const allowedFonts = new Set(['system', 'inter', 'georgia', 'mono']);
  return {
    id: base.id,
    label: base.label,
    layout: VALID_EMAIL_LAYOUTS.has(raw?.layout) ? raw.layout : base.layout,
    subject: cleanStr(raw?.subject, base.subject, 160),
    preheader: cleanStr(raw?.preheader, base.preheader, 200),
    badgeText: cleanStr(raw?.badgeText, base.badgeText, 48),
    greeting: cleanStr(raw?.greeting, base.greeting, 120),
    heading: cleanStr(raw?.heading, base.heading, 140),
    bodyText: cleanStr(raw?.bodyText, base.bodyText, 1200),
    secondaryText: cleanStr(raw?.secondaryText, base.secondaryText, 600),
    ctaLabel: cleanStr(raw?.ctaLabel, base.ctaLabel, 60),
    footerNote: cleanStr(raw?.footerNote, base.footerNote, 360),
    brandColor: sanitizeHexColor(raw?.brandColor, base.brandColor),
    bgColor: sanitizeHexColor(raw?.bgColor, base.bgColor),
    cardBgColor: sanitizeHexColor(raw?.cardBgColor, base.cardBgColor),
    textColor: sanitizeHexColor(raw?.textColor, base.textColor),
    buttonTextColor: sanitizeHexColor(raw?.buttonTextColor, base.buttonTextColor),
    logoUrl: raw?.logoUrl !== undefined ? sanitizeSafeUrl(raw.logoUrl, false) : base.logoUrl,
    borderRadius: Math.max(0, Math.min(28, Number(raw?.borderRadius ?? base.borderRadius) || 14)),
    showCodeBox: raw?.showCodeBox !== undefined ? Boolean(raw.showCodeBox) : base.showCodeBox,
    fontFamily: allowedFonts.has(raw?.fontFamily) ? raw.fontFamily : base.fontFamily,
  };
}

function sanitizeEmailTemplates(raw: any, base: EmailTemplatesMap): EmailTemplatesMap {
  return {
    signin_code: sanitizeEmailTemplate(raw?.signin_code, base.signin_code),
    signup_welcome: sanitizeEmailTemplate(raw?.signup_welcome, base.signup_welcome),
    forgot_password: sanitizeEmailTemplate(raw?.forgot_password, base.forgot_password),
    password_changed: sanitizeEmailTemplate(raw?.password_changed, base.password_changed),
  };
}

function getPublicAuthConfig(): PublicAuthConfig {
  return {
    emailPasswordEnabled: authMethodsConfig.emailPasswordEnabled,
    registrationEnabled: authMethodsConfig.registrationEnabled,
    forgotPasswordEnabled: authMethodsConfig.forgotPasswordEnabled,
    magicLinkOtpEnabled: authMethodsConfig.magicLinkOtpEnabled,
    loginDesignId: authMethodsConfig.loginDesignId,
    oauthProviders: authMethodsConfig.oauthProviders
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((p) => ({
        id: p.id,
        label: p.label,
        buttonText: p.buttonText,
        enabled: p.enabled,
        configured: getOAuthCredentials(p.id).configured,
        order: p.order,
      })),
  };
}

function isHttpsRequest(req: Request): boolean {
  return detectHttpsRequest(req);
}

function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean) {
  const secure = isHttpsRequest(req);
  const maxAgeSec = Math.floor(REMEMBER_SESSION_TTL_MS / 1000);
  const expiresUtc = new Date(Date.now() + REMEMBER_SESSION_TTL_MS).toUTCString();
  const lifetime = rememberMe ? `; Max-Age=${maxAgeSec}; Expires=${expiresUtc}` : '';
  const attrs = secure
    ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned${lifetime}`
    : `Path=/; HttpOnly; SameSite=Lax${lifetime}`;
  res.append('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${attrs}`);
}

function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req);
  const attrs = secure
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  res.append('Set-Cookie', `${SESSION_COOKIE}=; ${attrs}`);
}

const SIGNED_SESSION_PREFIX = 's2.';

function signSessionToken(payload: SignedSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`${SIGNED_SESSION_PREFIX}${body}`).digest('base64url');
  return `${SIGNED_SESSION_PREFIX}${body}.${sig}`;
}

function verifySignedSessionToken(token: string): SignedSessionPayload | null {
  if (!HAS_PERSISTENT_SESSION_SECRET || !token.startsWith(SIGNED_SESSION_PREFIX)) return null;
  const rest = token.slice(SIGNED_SESSION_PREFIX.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== rest.lastIndexOf('.')) return null;
  const body = rest.slice(0, dotIdx);
  const sig = rest.slice(dotIdx + 1);
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`${SIGNED_SESSION_PREFIX}${body}`).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SignedSessionPayload>;
    if (
      parsed.v !== 2 ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string' ||
      !parsed.jti
    ) {
      return null;
    }
    return {
      v: 2,
      uid: parsed.uid,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 120) : 'User',
      email: parsed.email,
      role: parsed.role === 'admin' ? 'admin' : 'customer',
      rememberMe: Boolean(parsed.rememberMe),
      iat: Number(parsed.iat) || Date.now(),
      exp: parsed.exp,
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

function isSessionRevoked(token: string, tokenHash: string, jti?: string): boolean {
  const now = Date.now();
  if (revokedTokens.has(token)) return true;
  const hashExp = revokedSessionKeys.get(`h:${tokenHash}`);
  if (typeof hashExp === 'number' && hashExp > now) return true;
  if (jti) {
    const jtiExp = revokedSessionKeys.get(`j:${jti}`);
    if (typeof jtiExp === 'number' && jtiExp > now) return true;
  }
  return false;
}

function revokeSessionKey(token: string, tokenHash: string, jti?: string, expiresAt?: number) {
  const now = Date.now();
  const ttlUntil = Math.max(now + SESSION_TTL_MS, expiresAt || now + REMEMBER_SESSION_TTL_MS);
  revokedTokens.set(token, ttlUntil);
  revokedSessionKeys.set(`h:${tokenHash}`, ttlUntil);
  if (jti) {
    revokedSessionKeys.set(`j:${jti}`, ttlUntil);
  }
  if (revokedSessionKeys.size > MAX_REVOKED_SESSION_KEYS) {
    const sorted = Array.from(revokedSessionKeys.entries()).sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < sorted.length - MAX_REVOKED_SESSION_KEYS; i++) {
      revokedSessionKeys.delete(sorted[i][0]);
    }
  }
}

function loadSessions() {
  sessionsByHash.clear();
  revokedSessionKeys.clear();
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object') return;
    const now = Date.now();
    // Support both v2 envelope ({ version: 2, sessions, revoked }) and legacy flat map
    const isV2 = raw.version === 2 && raw.sessions && typeof raw.sessions === 'object';
    const sessionEntries = (isV2 ? raw.sessions : raw) as Record<string, StoredSession>;
    for (const [hash, s] of Object.entries(sessionEntries)) {
      if (s && typeof s.uid === 'string' && typeof s.expiresAt === 'number' && s.expiresAt > now) {
        sessionsByHash.set(hash, {
          uid: s.uid,
          name: typeof s.name === 'string' ? s.name : undefined,
          email: String(s.email || ''),
          role: s.role === 'admin' ? 'admin' : 'customer',
          rememberMe: Boolean(s.rememberMe),
          createdAt: Number(s.createdAt) || now,
          lastSeenAt: Number(s.lastSeenAt) || now,
          expiresAt: s.expiresAt,
          jti: typeof s.jti === 'string' ? s.jti : undefined,
        });
      }
    }
    if (isV2 && raw.revoked && typeof raw.revoked === 'object') {
      for (const [key, exp] of Object.entries(raw.revoked as Record<string, number>)) {
        if (typeof exp === 'number' && exp > now) {
          revokedSessionKeys.set(key, exp);
        }
      }
    }
  } catch (err) {
    console.error('[auth] Failed to load persisted sessions from disk:', err);
  }
}

function saveSessions() {
  try {
    const now = Date.now();
    const sessionsObj: Record<string, StoredSession> = {};
    for (const [hash, s] of sessionsByHash.entries()) {
      if (s.expiresAt > now) sessionsObj[hash] = s;
    }
    const revokedObj: Record<string, number> = {};
    for (const [key, exp] of revokedSessionKeys.entries()) {
      if (exp > now) revokedObj[key] = exp;
    }
    writeDataFileAtomic(
      'sessions.json',
      JSON.stringify({ version: 2, sessions: sessionsObj, revoked: revokedObj }),
      { mode: 0o600 }
    );
  } catch (err) {
    console.error('[auth] Failed to persist sessions to disk:', err);
  }
}

function createPersistentSession(
  req: Request,
  res: Response,
  uid: string,
  email: string,
  role: UserRole,
  rememberMe: boolean,
  name = 'User'
) {
  const now = Date.now();
  // Prune expired sessions and cap total entries
  for (const [h, s] of sessionsByHash.entries()) {
    if (s.expiresAt <= now) sessionsByHash.delete(h);
  }
  if (sessionsByHash.size >= MAX_ACTIVE_SESSIONS) {
    const oldest = Array.from(sessionsByHash.entries()).sort((a, b) => a[1].lastSeenAt - b[1].lastSeenAt);
    for (let i = 0; i < Math.max(1, oldest.length - MAX_ACTIVE_SESSIONS + 1); i++) {
      sessionsByHash.delete(oldest[i][0]);
    }
  }
  const expiresAt = now + (rememberMe ? REMEMBER_SESSION_TTL_MS : SESSION_TTL_MS);
  const jti = crypto.randomBytes(16).toString('base64url');
  const token = HAS_PERSISTENT_SESSION_SECRET
    ? signSessionToken({ v: 2, uid, name, email, role, rememberMe, iat: now, exp: expiresAt, jti })
    : crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256HexServer(token);
  sessionsByHash.set(tokenHash, {
    uid,
    name,
    email,
    role,
    rememberMe,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    jti,
  });
  saveSessions();
  setSessionCookie(req, res, token, rememberMe);
  return { token, expiresAt, rememberMe };
}

function issueUserSession(req: Request, res: Response, user: StoredUser, rememberMe = true) {
  const session = createPersistentSession(
    req,
    res,
    user.id,
    user.email,
    getUserRole(user),
    rememberMe,
    user.name
  );
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    rememberMe: session.rememberMe,
    user: serializePublicUser(user),
  };
}

function getRequestSessionToken(req: Request): { token: string; viaCookie: boolean } | null {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = (req.cookies as Record<string, string | undefined> | undefined) || {};
  const cookieTok = cookies[SESSION_COOKIE];
  if (typeof cookieTok === 'string' && cookieTok.trim()) {
    return { token: cookieTok.trim(), viaCookie: true };
  }
  return null;
}

function isSafeCookieMutation(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.get('x-requested-with')) return true;
  const origin = req.get('origin');
  if (!origin) return false;
  if (isAllowedRequestOrigin(req)) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const fwdHost = (req.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase();
    const reqHost = (req.get('host') || '').trim().toLowerCase();
    if (fwdHost && originHost === fwdHost) return true;
    if (reqHost && originHost === reqHost) return true;
  } catch {
    return false;
  }
  return false;
}

async function sendAuthEmailSafe(
  templateId: EmailTemplateId,
  to: string,
  name: string,
  extra?: { code?: string; actionUrl?: string; expiresMinutes?: number }
): Promise<{ status: 'sent' | 'captured' | 'failed'; notice: string }> {
  const tpl = emailTemplatesConfig[templateId];
  const brandName = siteConfig?.brandName || 'Yadvi Galaxy';
  const entry = await dispatchEmail({
    provider: emailSettingsConfig.activeProvider,
    settings: emailSettingsConfig,
    template: tpl,
    templateId,
    to,
    vars: {
      name,
      email: to,
      brandName,
      code: extra?.code,
      actionUrl: extra?.actionUrl,
      expiresMinutes: extra?.expiresMinutes,
    },
    onLog: (logEntry) => {
      recordOutboxEntry(logEntry);
      if (logEntry.status === 'failed') {
        logSystemError(
          'warn',
          'auth',
          `Email failed (${logEntry.provider}): ${logEntry.error || 'error'}`,
          `/email/${templateId}`
        );
      }
    },
  });

  if (entry.status === 'sent') {
    return { status: 'sent', notice: `Welcome email sent to ${to}.` };
  }
  if (entry.status === 'captured') {
    return {
      status: 'captured',
      notice: `Welcome email saved in Admin Preview Outbox (configure an email provider in Admin → Email Providers to deliver to ${to}).`,
    };
  }
  return {
    status: 'failed',
    notice: `Account created, but welcome email could not be delivered (${entry.error || 'check Email Provider settings'}).`,
  };
}

async function sendNotificationEmailSafe(params: {
  to: string;
  subject: string;
  badgeText: string;
  heading: string;
  bodyText: string;
  secondaryText?: string;
  ctaLabel?: string;
  actionUrl?: string;
  greeting?: string;
  recipientName?: string;
}): Promise<{ ok: boolean; status: string; note?: string }> {
  const brandName = siteConfig?.brandName || 'Yadvi Galaxy';
  const baseTpl =
    Object.values(DEFAULT_EMAIL_TEMPLATES)[0] as EmailTemplateConfig;
  const tpl: EmailTemplateConfig = {
    ...baseTpl,
    layout: 'petal_split_accent',
    subject: params.subject,
    preheader: params.heading,
    badgeText: params.badgeText,
    greeting: params.greeting || 'Hello Admin,',
    heading: params.heading,
    bodyText: params.bodyText,
    secondaryText: params.secondaryText || '',
    ctaLabel: params.ctaLabel || 'Open Dashboard',
    footerNote: `Sent automatically by ${brandName}.`,
    brandColor: '#e11d48',
  };
  const entry = await dispatchEmail({
    provider: emailSettingsConfig.activeProvider,
    settings: emailSettingsConfig,
    template: tpl,
    templateId: 'test',
    to: params.to,
    vars: {
      name: params.recipientName || 'Admin',
      email: params.to,
      brandName,
      actionUrl: params.actionUrl,
    },
    onLog: (e) => {
      recordOutboxEntry(e);
      if (e.status === 'failed') {
        logSystemError('warn', 'server', `Notification email failed: ${e.error || 'error'}`, '/notify-email');
      }
    },
  });
  return {
    ok: entry.status === 'sent' || entry.status === 'captured',
    status: entry.status,
    note:
      entry.status === 'captured'
        ? 'Captured in Admin Email Outbox (configure SMTP/provider to deliver externally).'
        : entry.error,
  };
}

function getClientIp(req: Request): string {
  const cfIp = (req.get('cf-connecting-ip') || '').trim();
  const xff = (req.get('x-forwarded-for') || '').split(',')[0].trim();
  const realIp = (req.get('x-real-ip') || '').trim();
  const raw = cfIp || xff || realIp || req.ip || 'Unknown';
  return raw.replace(/^::ffff:/i, '').slice(0, 80) || 'Unknown';
}

function summarizeUserAgent(req: Request): string {
  const ua = (req.get('user-agent') || '').trim();
  if (!ua) return 'Unknown device';
  const browser =
    /Edg\//i.test(ua)
      ? 'Microsoft Edge'
      : /OPR\//i.test(ua)
        ? 'Opera'
        : /Chrome\//i.test(ua)
          ? 'Chrome'
          : /Firefox\//i.test(ua)
            ? 'Firefox'
            : /Safari\//i.test(ua)
              ? 'Safari'
              : 'Browser';
  const os =
    /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Android/i.test(ua)
          ? 'Android'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Macintosh|Mac OS X/i.test(ua)
              ? 'macOS'
              : /Linux/i.test(ua)
                ? 'Linux'
                : 'Unknown OS';
  return `${browser} on ${os}`;
}

async function sendLoginAlertEmailSafe(
  req: Request,
  user: StoredUser,
  methodLabel: string
): Promise<{ status: string; notice: string }> {
  const ip = getClientIp(req);
  const device = summarizeUserAgent(req);
  const when = new Date().toUTCString();
  const brandName = siteConfig?.brandName || 'Yadvi Galaxy';
  const origin = getExpectedOrigin(req);

  const res = await sendNotificationEmailSafe({
    to: user.email,
    recipientName: user.name,
    greeting: `Hello ${user.name},`,
    subject: `New sign-in to your ${brandName} account`,
    badgeText: 'Login Security Alert',
    heading: 'New sign-in detected',
    bodyText:
      `We noticed a new sign-in to your ${brandName} account (${user.email}).\n\n` +
      `Method: ${methodLabel}\n` +
      `IP Address: ${ip}\n` +
      `Device / Browser: ${device}\n` +
      `Time (UTC): ${when}`,
    secondaryText:
      'If this was you, no action is needed. If you did not sign in, please review your account and update your password immediately.',
    ctaLabel: 'Review My Account',
    actionUrl: `${origin}/account`,
  });

  if (res.status === 'sent') {
    return { status: 'sent', notice: `Login alert email sent to ${user.email} (IP: ${ip}).` };
  }
  if (res.status === 'captured') {
    return {
      status: 'captured',
      notice: `Login alert email saved in Admin Preview Outbox (IP: ${ip}). Configure a live email provider in Admin → Email Providers to deliver externally.`,
    };
  }
  return {
    status: 'failed',
    notice: `Signed in, but login alert email could not be delivered (${res.note || 'check Email Provider settings'}).`,
  };
}

const ADMIN_ENV_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_ENV_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ENV_ADMIN_ID = 'env-admin-root';

function getUserRole(user: StoredUser): UserRole {
  if (ADMIN_ENV_EMAIL && user.email.toLowerCase() === ADMIN_ENV_EMAIL) return 'admin';
  return user.role === 'admin' ? 'admin' : 'customer';
}

function hasAnyAdmin(): boolean {
  for (const u of usersById.values()) {
    if (getUserRole(u) === 'admin') return true;
  }
  return false;
}

function sanitizeCustomFieldsMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 25) break;
    const key = cleanStr(k, '', 80);
    if (!key) continue;
    const val = cleanStr(typeof v === 'string' ? v : String(v ?? ''), '', 500);
    out[key] = val;
    count += 1;
  }
  return out;
}

function sanitizeProfileFieldsPatch(body: any) {
  const patch: Partial<StoredUser> = {};
  if (typeof body?.phone === 'string') patch.phone = cleanStr(body.phone, '', 40);
  if (typeof body?.company === 'string') patch.company = cleanStr(body.company, '', 80);
  if (typeof body?.jobTitle === 'string') patch.jobTitle = cleanStr(body.jobTitle, '', 120);
  if (typeof body?.website === 'string') {
    const rawSite = body.website.trim();
    patch.website = rawSite ? sanitizeSafeUrl(rawSite, false) || cleanStr(rawSite, '', 240) : '';
  }
  if (typeof body?.address === 'string') patch.address = cleanStr(body.address, '', 300);
  if (typeof body?.city === 'string') patch.city = cleanStr(body.city, '', 120);
  if (typeof body?.state === 'string') patch.state = cleanStr(body.state, '', 120);
  if (typeof body?.country === 'string') patch.country = cleanStr(body.country, '', 120);
  if (typeof body?.postalCode === 'string') patch.postalCode = cleanStr(body.postalCode, '', 40);
  if (typeof body?.taxId === 'string') patch.taxId = cleanStr(body.taxId, '', 80);
  if (typeof body?.bio === 'string') patch.bio = cleanStr(body.bio, '', 1000);
  if (typeof body?.avatarUrl === 'string') {
    patch.avatarUrl = body.avatarUrl.trim() ? sanitizeSafeUrl(body.avatarUrl, true) : '';
  }
  if (body?.customFields !== undefined) {
    patch.customFields = sanitizeCustomFieldsMap(body.customFields);
  }
  return patch;
}

function serializePublicUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: getUserRole(u),
    phone: u.phone || '',
    company: u.company || '',
    notes: u.notes || '',
    jobTitle: u.jobTitle || '',
    website: u.website || '',
    address: u.address || '',
    city: u.city || '',
    state: u.state || '',
    country: u.country || '',
    postalCode: u.postalCode || '',
    taxId: u.taxId || '',
    bio: u.bio || '',
    avatarUrl: u.avatarUrl || '',
    customFields: u.customFields && typeof u.customFields === 'object' ? u.customFields : {},
    createdAt: u.createdAt,
    updatedAt: u.updatedAt || u.createdAt,
  };
}

function loadErrorLogs() {
  try {
    if (!fs.existsSync(ERROR_LOGS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(ERROR_LOGS_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      errorLogs = raw.slice(0, MAX_ERROR_LOGS);
    }
  } catch {
    errorLogs = [];
  }
}

function saveErrorLogs() {
  try {
    writeDataFileAtomic('error_logs.json', JSON.stringify(errorLogs.slice(0, MAX_ERROR_LOGS)));
  } catch {
    // ignore log persistence failure
  }
}

function logSystemError(
  level: SystemErrorLog['level'],
  source: SystemErrorLog['source'],
  message: string,
  reqPath?: string
) {
  const cleanMsg = String(message || 'Unknown event')
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .trim()
    .slice(0, 400);
  const entry: SystemErrorLog = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    level,
    source,
    message: cleanMsg,
    path: reqPath ? String(reqPath).replace(/[\x00-\x1F\x7F]/g, '').slice(0, 140) : undefined,
  };
  errorLogs.unshift(entry);
  if (errorLogs.length > MAX_ERROR_LOGS) errorLogs.length = MAX_ERROR_LOGS;
  saveErrorLogs();
}

function sanitizeSafeUrl(raw: unknown, allowRasterDataUrl = false): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 480_000) return '';
  if (allowRasterDataUrl && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.slice(0, 300);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString().slice(0, 400);
  } catch {
    return '';
  }
  return '';
}

function cleanStr(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim().slice(0, maxLen);
}

const VALID_ACCENTS = new Set(['rose', 'indigo', 'emerald', 'amber', 'slate']);
const VALID_FORMATS = new Set<AdFormat>(['auto', 'horizontal', 'rectangle', 'vertical']);
const VALID_PLACEMENTS = new Set<AdPlacementId>([
  'header_below',
  'home_mid',
  'converter_top',
  'sidebar_slot',
  'editor_below',
  'footer_above',
]);

function mergeAndSanitizeSiteConfig(raw: any, base: SiteConfig): SiteConfig {
  const brandFirst = cleanStr(raw?.brandFirst, base.brandFirst, 40);
  const brandAccent = cleanStr(raw?.brandAccent, base.brandAccent, 40);
  const brandName = cleanStr(
    raw?.brandName,
    `${brandFirst}${brandAccent ? ` ${brandAccent}` : ''}`.trim() || base.brandName,
    80
  );
  const accentColor = VALID_ACCENTS.has(raw?.accentColor)
    ? raw.accentColor
    : base.accentColor;

  const clientIdRaw = typeof raw?.adsenseClientId === 'string' ? raw.adsenseClientId.trim() : base.adsenseClientId;
  let adsenseClientId = '';
  const caPubMatch = /(?:ca-)?(pub-\d{10,20})/i.exec(clientIdRaw);
  if (caPubMatch) {
    adsenseClientId = `ca-${caPubMatch[1].toLowerCase()}`;
  }

  const incomingSlots = Array.isArray(raw?.adSlots) ? raw.adSlots : [];
  const adSlots = DEFAULT_SITE_CONFIG.adSlots.map((def) => {
    const match = incomingSlots.find((s: any) => s && s.id === def.id && VALID_PLACEMENTS.has(s.id));
    if (!match) {
      return base.adSlots.find((b) => b.id === def.id) || def;
    }
    const rawSlotId = typeof match.slotId === 'string' ? match.slotId.trim() : '';
    const slotId = /^\d{6,20}$/.test(rawSlotId) ? rawSlotId : '';
    const format: AdFormat = VALID_FORMATS.has(match.format) ? match.format : def.format;
    return {
      id: def.id,
      label: def.label,
      shortcode: def.shortcode,
      enabled: Boolean(match.enabled),
      slotId,
      format,
      fullWidthResponsive: Boolean(match.fullWidthResponsive),
      houseTitle: cleanStr(match.houseTitle, '', 120),
      houseUrl: sanitizeSafeUrl(match.houseUrl, false),
    };
  });

  const incomingLinks = Array.isArray(raw?.footerLinks) ? raw.footerLinks : base.footerLinks;
  const footerLinks = incomingLinks
    .slice(0, 12)
    .map((l: any) => ({
      label: cleanStr(l?.label, '', 40),
      url: sanitizeSafeUrl(l?.url, false),
    }))
    .filter((l: { label: string; url: string }) => l.label && l.url);

  const contactRaw = typeof raw?.contactEmail === 'string' ? raw.contactEmail.trim() : base.contactEmail;
  const contactEmail = !contactRaw || isValidEmail(contactRaw) ? contactRaw : base.contactEmail;

  const sanitizeMenuItem = (it: any, depth = 0): HeaderMenuItem | null => {
    if (!it || typeof it !== 'object') return null;
    const label = cleanStr(it.label, '', 48);
    const url = sanitizeSafeUrl(it.url, false);
    if (!label || !url) return null;
    const rawIcon = typeof it.icon === 'string' ? it.icon.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32) : '';
    const rawFont = typeof it.fontFamily === 'string' ? it.fontFamily.replace(/[^a-zA-Z0-9 ,'-]/g, '').slice(0, 48) : '';
    const rawSize = Number(it.fontSize);
    const fontSize = Number.isFinite(rawSize) ? Math.min(22, Math.max(11, Math.round(rawSize))) : 14;
    const rawWeight = Number(it.fontWeight);
    const fontWeight =
      Number.isFinite(rawWeight) && rawWeight >= 100 && rawWeight <= 900
        ? Math.round(rawWeight / 100) * 100
        : 500;
    const id =
      typeof it.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(it.id)
        ? it.id
        : `nav-${crypto.randomUUID().slice(0, 8)}`;
    const children =
      depth === 0 && Array.isArray(it.children)
        ? (it.children
            .slice(0, 20)
            .map((c: any) => sanitizeMenuItem(c, depth + 1))
            .filter(Boolean) as HeaderMenuItem[])
        : [];
    return {
      id,
      label,
      url,
      icon: rawIcon,
      color: isSafeHexColor(it.color),
      activeColor: isSafeHexColor(it.activeColor),
      fontFamily: rawFont,
      fontSize,
      fontWeight,
      openInNewTab: Boolean(it.openInNewTab),
      visible: it.visible !== false,
      description: cleanStr(it.description, '', 100),
      children,
    };
  };

  let headerMenu: HeaderMenuItem[];
  if (Array.isArray(raw?.headerMenu)) {
    headerMenu = raw.headerMenu
      .slice(0, 24)
      .map((m: any) => sanitizeMenuItem(m, 0))
      .filter(Boolean) as HeaderMenuItem[];
  } else if (Array.isArray(base.headerMenu)) {
    headerMenu = base.headerMenu;
  } else {
    headerMenu = structuredClone(DEFAULT_HEADER_MENU);
  }

  const toolOverrides: Record<string, ToolOverride> = {};
  const srcOverrides =
    raw?.toolOverrides && typeof raw.toolOverrides === 'object' && !Array.isArray(raw.toolOverrides)
      ? raw.toolOverrides
      : base.toolOverrides && typeof base.toolOverrides === 'object'
        ? base.toolOverrides
        : {};
  const usedSlugs = new Set<string>();
  const RESERVED_SLUGS = new Set([
    'admin', 'api', 'auth', 'blog', 'page', 'login', 'signup',
    'forgot-password', 'reset-password', 'convert', 'converters', 'sitemap.xml', 'robots.txt',
  ]);
  for (const [key, val] of Object.entries(srcOverrides)) {
    if (!/^[a-z0-9_-]{1,64}$/i.test(key) || !val || typeof val !== 'object') continue;
    const v = val as any;
    const title = cleanStr(v.title, '', 90);
    const rawSlug = typeof v.slug === 'string' && v.slug.trim() ? slugifyText(v.slug) : '';
    const slug =
      rawSlug && isValidSlug(rawSlug) && !RESERVED_SLUGS.has(rawSlug) && !usedSlugs.has(rawSlug)
        ? rawSlug
        : '';
    if (slug) usedSlugs.add(slug);
    const description = cleanStr(v.description, '', 260);
    const seoTitle = cleanStr(v.seoTitle, '', 90);
    const seoDescription = cleanStr(v.seoDescription, '', 180);
    if (title || slug || description || seoTitle || seoDescription) {
      toolOverrides[key] = {
        ...(title ? { title } : {}),
        ...(slug ? { slug } : {}),
        ...(description ? { description } : {}),
        ...(seoTitle ? { seoTitle } : {}),
        ...(seoDescription ? { seoDescription } : {}),
      };
    }
  }

  const sanitizeHexOrEmpty = (val: unknown, fallback = ''): string => {
    if (typeof val !== 'string') return fallback;
    const t = val.trim();
    if (!t) return '';
    return isSafeHexColor(t) ? t : fallback;
  };

  const defTopBar = DEFAULT_SITE_CONFIG.topBarConfig!;
  const rawTopBar = raw?.topBarConfig && typeof raw.topBarConfig === 'object' ? raw.topBarConfig : base.topBarConfig || defTopBar;
  const topBarConfig = {
    enabled: rawTopBar?.enabled !== undefined ? Boolean(rawTopBar.enabled) : defTopBar.enabled,
    welcomeText: cleanStr(rawTopBar?.welcomeText, defTopBar.welcomeText, 220),
    linkUrl: rawTopBar?.linkUrl !== undefined ? sanitizeSafeUrl(rawTopBar.linkUrl, false) : defTopBar.linkUrl,
    bgColor: sanitizeHexOrEmpty(rawTopBar?.bgColor, defTopBar.bgColor) || defTopBar.bgColor,
    textColor: sanitizeHexOrEmpty(rawTopBar?.textColor, defTopBar.textColor) || defTopBar.textColor,
    showTranslator: rawTopBar?.showTranslator !== undefined ? Boolean(rawTopBar.showTranslator) : defTopBar.showTranslator,
    showCurrencySwitcher:
      rawTopBar?.showCurrencySwitcher !== undefined
        ? Boolean(rawTopBar.showCurrencySwitcher)
        : defTopBar.showCurrencySwitcher,
    showCartButton: rawTopBar?.showCartButton !== undefined ? Boolean(rawTopBar.showCartButton) : defTopBar.showCartButton,
  };

  const defPopup = DEFAULT_SITE_CONFIG.popupConfig!;
  const rawPopup = raw?.popupConfig && typeof raw.popupConfig === 'object' ? raw.popupConfig : base.popupConfig || defPopup;
  const validTriggers = new Set(['on_load', 'delay', 'exit_intent', 'scroll']);
  const validFreqs = new Set(['always', 'once_per_session', 'once_per_day']);
  const validTargets = new Set(['all', 'home_only', 'store_only']);
  const designIdRaw = typeof rawPopup?.designId === 'string' ? rawPopup.designId.trim() : defPopup.designId;
  const popupConfig = {
    enabled: rawPopup?.enabled !== undefined ? Boolean(rawPopup.enabled) : defPopup.enabled,
    designId: /^popup-\d{3}$/.test(designIdRaw) ? designIdRaw : defPopup.designId,
    badgeText: cleanStr(rawPopup?.badgeText, '', 48),
    title: cleanStr(rawPopup?.title, defPopup.title, 120),
    body: cleanStr(rawPopup?.body, '', 500),
    imageUrl: rawPopup?.imageUrl !== undefined ? sanitizeSafeUrl(rawPopup.imageUrl, true) : defPopup.imageUrl,
    couponCode: cleanStr(rawPopup?.couponCode, '', 40),
    primaryCtaLabel: cleanStr(rawPopup?.primaryCtaLabel, '', 48),
    primaryCtaUrl:
      rawPopup?.primaryCtaUrl !== undefined ? sanitizeSafeUrl(rawPopup.primaryCtaUrl, false) : defPopup.primaryCtaUrl,
    dismissLabel: cleanStr(rawPopup?.dismissLabel, defPopup.dismissLabel, 40),
    trigger: (validTriggers.has(rawPopup?.trigger) ? rawPopup.trigger : defPopup.trigger) as
      | 'on_load'
      | 'delay'
      | 'exit_intent'
      | 'scroll',
    delaySeconds: Math.max(0, Math.min(120, Math.round(Number(rawPopup?.delaySeconds ?? defPopup.delaySeconds) || 0))),
    frequency: (validFreqs.has(rawPopup?.frequency) ? rawPopup.frequency : defPopup.frequency) as
      | 'always'
      | 'once_per_session'
      | 'once_per_day',
    targetPages: (validTargets.has(rawPopup?.targetPages) ? rawPopup.targetPages : defPopup.targetPages) as
      | 'all'
      | 'home_only'
      | 'store_only',
    showBackdrop: rawPopup?.showBackdrop !== undefined ? Boolean(rawPopup.showBackdrop) : defPopup.showBackdrop,
    customPrimaryColor: sanitizeHexOrEmpty(rawPopup?.customPrimaryColor, '') || undefined,
    customBgColor: sanitizeHexOrEmpty(rawPopup?.customBgColor, '') || undefined,
    customTextColor: sanitizeHexOrEmpty(rawPopup?.customTextColor, '') || undefined,
  };

  return {
    brandName,
    brandFirst,
    brandAccent,
    accentColor,
    logoUrl: raw?.logoUrl !== undefined ? sanitizeSafeUrl(raw.logoUrl, true) : base.logoUrl,
    logoImageEnabled:
      raw?.logoImageEnabled !== undefined
        ? Boolean(raw.logoImageEnabled)
        : base.logoImageEnabled !== false,
    logoTextEnabled:
      raw?.logoTextEnabled !== undefined
        ? Boolean(raw.logoTextEnabled)
        : base.logoTextEnabled !== false,
    logoTextPosition: (() => {
      const p = raw?.logoTextPosition !== undefined ? raw.logoTextPosition : base.logoTextPosition;
      return p === 'left' || p === 'top' || p === 'bottom' || p === 'right' ? p : 'right';
    })(),
    logoTextFirstColor:
      raw?.logoTextFirstColor !== undefined
        ? sanitizeHexOrEmpty(raw.logoTextFirstColor, '')
        : sanitizeHexOrEmpty(base.logoTextFirstColor, ''),
    logoTextAccentColor:
      raw?.logoTextAccentColor !== undefined
        ? sanitizeHexOrEmpty(raw.logoTextAccentColor, '')
        : sanitizeHexOrEmpty(base.logoTextAccentColor, ''),
    logoFontFamily: (() => {
      const f = cleanStr(
        raw?.logoFontFamily !== undefined ? raw.logoFontFamily : base.logoFontFamily || '',
        '',
        60
      );
      return /^[a-zA-Z0-9 .,'-]+$/.test(f) ? f : '';
    })(),
    logoFontSize: (() => {
      const n = Number(
        raw?.logoFontSize !== undefined ? raw.logoFontSize : base.logoFontSize || 0
      );
      if (!Number.isFinite(n) || n <= 0) return 0;
      return Math.max(12, Math.min(36, Math.round(n)));
    })(),
    logoFontWeight: (() => {
      const w = String(
        raw?.logoFontWeight !== undefined ? raw.logoFontWeight : base.logoFontWeight || '700'
      );
      return w === '500' || w === '600' || w === '700' || w === '800' || w === '900'
        ? w
        : '700';
    })(),
    logoTaglineEnabled:
      raw?.logoTaglineEnabled !== undefined
        ? Boolean(raw.logoTaglineEnabled)
        : Boolean(base.logoTaglineEnabled),
    logoTaglineText: cleanStr(
      raw?.logoTaglineText !== undefined ? raw.logoTaglineText : base.logoTaglineText || '',
      '',
      90
    ),
    logoTaglineColor:
      raw?.logoTaglineColor !== undefined
        ? sanitizeHexOrEmpty(raw.logoTaglineColor, '')
        : sanitizeHexOrEmpty(base.logoTaglineColor, ''),
    announcementEnabled:
      raw?.announcementEnabled !== undefined ? Boolean(raw.announcementEnabled) : base.announcementEnabled,
    announcementText: cleanStr(raw?.announcementText, base.announcementText, 180),
    announcementUrl:
      raw?.announcementUrl !== undefined ? sanitizeSafeUrl(raw.announcementUrl, false) : base.announcementUrl,
    heroBadge: cleanStr(raw?.heroBadge, base.heroBadge, 120),
    heroTitle: cleanStr(raw?.heroTitle, base.heroTitle, 140),
    heroSubtitle: cleanStr(raw?.heroSubtitle, base.heroSubtitle, 360),
    heroPrimaryCta: cleanStr(raw?.heroPrimaryCta, base.heroPrimaryCta, 40),
    heroSecondaryCta: cleanStr(raw?.heroSecondaryCta, base.heroSecondaryCta, 40),
    heroImageUrl:
      raw?.heroImageUrl !== undefined
        ? sanitizeSafeUrl(raw.heroImageUrl, true) || DEFAULT_SITE_CONFIG.heroImageUrl
        : base.heroImageUrl,
    footerTagline: cleanStr(raw?.footerTagline, base.footerTagline, 180),
    footerCopyright: cleanStr(raw?.footerCopyright, base.footerCopyright, 120),
    contactEmail,
    footerLinks,
    seoDefaultTitle: cleanStr(raw?.seoDefaultTitle, base.seoDefaultTitle, 80),
    seoDefaultDescription: cleanStr(raw?.seoDefaultDescription, base.seoDefaultDescription, 170),
    adsenseEnabled: raw?.adsenseEnabled !== undefined ? Boolean(raw.adsenseEnabled) : base.adsenseEnabled,
    adsenseClientId,
    adsTxtContent: (() => {
      const provided =
        raw?.adsTxtContent !== undefined
          ? sanitizeAdsTxtContent(raw.adsTxtContent)
          : base.adsTxtContent || '';
      if (provided.trim()) return provided;
      if (adsenseClientId) {
        const pubOnly = adsenseClientId.replace(/^ca-/i, '');
        return `google.com, ${pubOnly}, DIRECT, f08c47fec0942fa0`;
      }
      return '';
    })(),
    adSlots,
    forceSsl: false,
    sslUpgradeAssets:
      raw?.sslUpgradeAssets !== undefined ? Boolean(raw.sslUpgradeAssets) : base.sslUpgradeAssets ?? true,
    sslHstsEnabled: false,
    headerMenu,
    toolOverrides,
    topBarConfig,
    popupConfig,
    faviconUrl:
      raw?.faviconUrl !== undefined
        ? sanitizeSafeUrl(raw.faviconUrl, true) || undefined
        : base.faviconUrl,
    seoPageOverrides: (() => {
      const src = raw?.seoPageOverrides !== undefined ? raw.seoPageOverrides : base.seoPageOverrides;
      if (!src || typeof src !== 'object' || Array.isArray(src)) return undefined;
      const out: Record<string, SeoPageOverride> = {};
      const validRobots = new Set([
        'index, follow',
        'noindex, nofollow',
        'noindex, follow',
        'index, nofollow',
      ]);
      for (const [k, v] of Object.entries(src as Record<string, unknown>).slice(0, 120)) {
        if (!k.startsWith('/') || !v || typeof v !== 'object') continue;
        const r = v as Record<string, unknown>;
        const entry: SeoPageOverride = {
          title: r.title ? cleanStr(r.title, '', 110) : undefined,
          description: r.description ? cleanStr(r.description, '', 260) : undefined,
          keywords: r.keywords ? cleanStr(r.keywords, '', 260) : undefined,
          canonicalUrl: r.canonicalUrl ? sanitizeSafeUrl(r.canonicalUrl, false) || undefined : undefined,
          heading: r.heading ? cleanStr(r.heading, '', 140) : undefined,
          content: r.content ? cleanStr(r.content, '', 1600) : undefined,
          robots:
            typeof r.robots === 'string' && validRobots.has(r.robots)
              ? (r.robots as SeoPageOverride['robots'])
              : undefined,
        };
        if (Object.values(entry).some(Boolean)) {
          out[k.slice(0, 120)] = entry;
        }
      }
      return out;
    })(),
    contactConfig: (() => {
      const defC = base.contactConfig || DEFAULT_CONTACT_CONFIG;
      const rawC = raw?.contactConfig && typeof raw.contactConfig === 'object' ? raw.contactConfig : {};
      const validFieldTypes = new Set<ContactFieldType>([
        'text',
        'email',
        'phone',
        'textarea',
        'dropdown',
        'checkbox',
      ]);
      const fieldsSource = Array.isArray(rawC.fields) ? rawC.fields : defC.fields;
      const fields: ContactFormField[] = fieldsSource
        .slice(0, 25)
        .map((f: any, idx: number) => {
          const type: ContactFieldType = validFieldTypes.has(f?.type) ? f.type : 'text';
          const id =
            String(f?.id || `field-${idx}`)
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, '-')
              .slice(0, 40) || `field-${idx}`;
          const options = Array.isArray(f?.options)
            ? f.options
                .map((opt: unknown) => cleanStr(opt, '', 80))
                .filter(Boolean)
                .slice(0, 20)
            : undefined;
          return {
            id,
            label: cleanStr(f?.label, `Field ${idx + 1}`, 80),
            type,
            placeholder: f?.placeholder ? cleanStr(f.placeholder, '', 120) : undefined,
            required: Boolean(f?.required),
            options: type === 'dropdown' ? options || [] : undefined,
            enabled: f?.enabled !== undefined ? Boolean(f.enabled) : true,
          };
        });
      const recipientEmails = (() => {
        const rawList = Array.isArray(rawC.recipientEmails)
          ? rawC.recipientEmails.join(',')
          : typeof rawC.recipientEmails === 'string'
            ? rawC.recipientEmails
            : defC.recipientEmails || '';
        return rawList
          .split(',')
          .map((e: string) => e.trim().toLowerCase())
          .filter((e: string) => isValidEmail(e))
          .slice(0, 10)
          .join(', ');
      })();
      return {
        enabled: rawC.enabled !== undefined ? Boolean(rawC.enabled) : defC.enabled,
        heading: cleanStr(rawC.heading, defC.heading, 120),
        subheading: cleanStr(rawC.subheading, defC.subheading, 300),
        recipientEmails,
        phoneNumber: cleanStr(rawC.phoneNumber ?? rawC.phone, defC.phoneNumber || '', 40),
        whatsappNumber: cleanStr(rawC.whatsappNumber, defC.whatsappNumber || '', 40),
        whatsappDefaultMessage: cleanStr(
          rawC.whatsappDefaultMessage,
          defC.whatsappDefaultMessage || '',
          200
        ),
        address: cleanStr(rawC.address, defC.address || '', 240),
        officeHours: cleanStr(rawC.officeHours, defC.officeHours || '', 120),
        submitLabel: cleanStr(rawC.submitLabel, defC.submitLabel || 'Send Message', 40),
        successMessage: cleanStr(rawC.successMessage, defC.successMessage, 240),
        showForumButtonEveryPage:
          rawC.showForumButtonEveryPage !== undefined
            ? Boolean(rawC.showForumButtonEveryPage)
            : defC.showForumButtonEveryPage,
        forumButtonLabel: cleanStr(rawC.forumButtonLabel, defC.forumButtonLabel, 40),
        fields: fields.length > 0 ? fields : defC.fields,
      } satisfies ContactFormConfig;
    })(),
    adminSlug: (() => {
      if (typeof raw?.adminSlug === 'string' && raw.adminSlug.trim()) {
        const check = validateAdminSlug(raw.adminSlug);
        if (check.ok) return check.slug;
      }
      if (typeof base?.adminSlug === 'string' && base.adminSlug.trim()) {
        const check = validateAdminSlug(base.adminSlug);
        if (check.ok) return check.slug;
      }
      return 'admin';
    })(),
    updatedAt: Date.now(),
  };
}

function loadSiteConfig() {
  try {
    if (!fs.existsSync(SITE_CONFIG_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(SITE_CONFIG_FILE, 'utf8'));
    siteConfig = mergeAndSanitizeSiteConfig(raw, DEFAULT_SITE_CONFIG);
  } catch {
    siteConfig = structuredClone(DEFAULT_SITE_CONFIG);
  }
}

function saveSiteConfig() {
  try {
    writeDataFileAtomic('site_config.json', JSON.stringify(siteConfig, null, 2));
  } catch (err) {
    console.error('Failed to save site config:', err);
  }
}

// --- CMS Posts & Pages Persistence (WordPress-style Blog & Custom Pages) ---
const cmsItems = new Map<string, CmsContentItem>();
const CMS_RESERVED_SLUGS = new Set([
  'admin', 'api', 'auth', 'blog', 'page', 'login', 'signup',
  'forgot-password', 'reset-password', 'convert', 'converters',
  'pdf-editor', 'word-studio', 'resume-maker', 'background-remover', 'image-resizer', 'vault',
  'sitemap.xml', 'robots.txt', 'ads.txt', 'pricing', 'store',
]);

function getPublishedCmsItems(): CmsContentItem[] {
  return Array.from(cmsItems.values())
    .filter((it) => it.status === 'published')
    .sort((a, b) => (b.publishedAt || b.updatedAt) - (a.publishedAt || a.updatedAt));
}

function loadCmsContent() {
  try {
    if (!fs.existsSync(CMS_CONTENT_FILE)) return;
    const arr = JSON.parse(fs.readFileSync(CMS_CONTENT_FILE, 'utf8'));
    if (!Array.isArray(arr)) return;
    cmsItems.clear();
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object' || !raw.id || !raw.title || !raw.slug) continue;
      const type: CmsContentType = raw.type === 'page' ? 'page' : 'post';
      const status: CmsContentStatus = raw.status === 'published' ? 'published' : 'draft';
      cmsItems.set(String(raw.id), {
        id: String(raw.id),
        type,
        title: String(raw.title).slice(0, 180),
        slug: String(raw.slug).slice(0, 80),
        excerpt: String(raw.excerpt || '').slice(0, 500),
        contentHtml: String(raw.contentHtml || '').slice(0, 400_000),
        featuredImage: sanitizeSafeUrl(raw.featuredImage, true),
        videoUrl: sanitizeSafeUrl(raw.videoUrl, false),
        category: String(raw.category || (type === 'post' ? 'Guides' : '')).slice(0, 60),
        tags: Array.isArray(raw.tags)
          ? raw.tags.map((t: any) => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 15)
          : [],
        author: String(raw.author || 'Admin').slice(0, 80),
        status,
        seoTitle: String(raw.seoTitle || '').slice(0, 120),
        seoDescription: String(raw.seoDescription || '').slice(0, 220),
        showInFooter: Boolean(raw.showInFooter),
        createdAt: Number(raw.createdAt) || Date.now(),
        updatedAt: Number(raw.updatedAt) || Date.now(),
        publishedAt: raw.publishedAt ? Number(raw.publishedAt) : undefined,
      });
    }
  } catch (err) {
    console.error('Failed to load CMS content:', err);
  }
}

function saveCmsContent() {
  try {
    const arr = Array.from(cmsItems.values());
    writeDataFileAtomic('cms_content.json', JSON.stringify(arr, null, 2));
  } catch (err) {
    console.error('Failed to save CMS content:', err);
  }
}

function sanitizeCmsPayload(body: any, existing?: CmsContentItem): { item?: CmsContentItem; error?: string } {
  const type: CmsContentType = (body?.type ?? existing?.type) === 'page' ? 'page' : 'post';
  const title = cleanStr(body?.title, existing?.title || '', 180);
  if (!title) return { error: 'Title is required.' };

  const slugInput = typeof body?.slug === 'string' && body.slug.trim() ? body.slug : title;
  const slug = slugifyText(slugInput);
  if (!slug || !isValidSlug(slug)) {
    return { error: 'Please provide a valid URL slug (letters, numbers, and hyphens only).' };
  }
  if (type === 'page' && CMS_RESERVED_SLUGS.has(slug)) {
    return { error: `Slug "${slug}" is reserved by a built-in route. Choose another slug.` };
  }

  for (const other of cmsItems.values()) {
    if (existing && other.id === existing.id) continue;
    if (other.type === type && other.slug === slug) {
      return { error: `Another ${type} already uses the slug "${slug}".` };
    }
  }

  const rawHtml = typeof body?.contentHtml === 'string' ? body.contentHtml : existing?.contentHtml || '';
  if (rawHtml.length > 400_000) {
    return { error: 'Content is too large (max 400 KB HTML).' };
  }

  const status: CmsContentStatus =
    (body?.status ?? existing?.status) === 'published' ? 'published' : 'draft';
  const now = Date.now();
  const rawTags = Array.isArray(body?.tags)
    ? body.tags
    : typeof body?.tags === 'string'
      ? body.tags.split(',')
      : existing?.tags || [];
  const tags = rawTags
    .map((t: any) => String(t || '').trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 15);

  const item: CmsContentItem = {
    id: existing?.id || `${type}-${crypto.randomUUID().slice(0, 10)}`,
    type,
    title,
    slug,
    excerpt: cleanStr(body?.excerpt, existing?.excerpt || '', 500),
    contentHtml: rawHtml,
    featuredImage:
      body?.featuredImage !== undefined
        ? sanitizeSafeUrl(body.featuredImage, true)
        : existing?.featuredImage || '',
    videoUrl:
      body?.videoUrl !== undefined
        ? sanitizeSafeUrl(body.videoUrl, false)
        : existing?.videoUrl || '',
    category: cleanStr(body?.category, existing?.category ?? (type === 'post' ? 'Guides' : ''), 60),
    tags,
    author: cleanStr(body?.author, existing?.author || 'Admin', 80),
    status,
    seoTitle: cleanStr(body?.seoTitle, existing?.seoTitle || '', 120),
    seoDescription: cleanStr(body?.seoDescription, existing?.seoDescription || '', 220),
    showInFooter:
      body?.showInFooter !== undefined ? Boolean(body.showInFooter) : Boolean(existing?.showInFooter),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    publishedAt:
      status === 'published' ? existing?.publishedAt || now : existing?.publishedAt,
  };
  return { item };
}

// Simple per-IP rate limiting for auth & error reporting endpoints
const authRateMap = new Map<string, number[]>();

function loadUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return;
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredUser[];
    if (Array.isArray(parsed)) {
      for (const u of parsed) {
        if (u && typeof u.id === 'string' && typeof u.email === 'string') {
          const normalized: StoredUser = {
            ...u,
            phone: u.phone || '',
            company: u.company || '',
            notes: u.notes || '',
            jobTitle: u.jobTitle || '',
            website: u.website || '',
            address: u.address || '',
            city: u.city || '',
            state: u.state || '',
            country: u.country || '',
            postalCode: u.postalCode || '',
            taxId: u.taxId || '',
            bio: u.bio || '',
            avatarUrl: u.avatarUrl || '',
            customFields: sanitizeCustomFieldsMap(u.customFields),
            updatedAt: Number(u.updatedAt) || Number(u.createdAt) || Date.now(),
          };
          usersByEmail.set(normalized.email.toLowerCase(), normalized);
          usersById.set(normalized.id, normalized);
        }
      }
    }
  } catch (err) {
    console.error('[auth] Failed to load user accounts:', err);
  }
}

function saveUsers() {
  try {
    writeDataFileAtomic('users.json', JSON.stringify(Array.from(usersById.values()), null, 2));
  } catch (err) {
    console.error('Failed to persist user accounts:', err);
  }
}

function safeVaultPath(id: string): string | null {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return null;
  const resolved = path.resolve(VAULT_DIR, `${id}.bin`);
  if (!resolved.startsWith(VAULT_DIR + path.sep)) return null;
  return resolved;
}

function saveVaultIndex() {
  try {
    writeDataFileAtomic('_index.json', JSON.stringify(Array.from(vaultFiles.values())));
  } catch (err) {
    console.error('Failed to save vault index:', err);
  }
}

function deleteVaultFileFromDisk(id: string) {
  const filePath = safeVaultPath(id);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Already deleted
    }
  }
  vaultFiles.delete(id);
}

function loadVaultIndex() {
  try {
    if (!fs.existsSync(VAULT_INDEX_FILE)) return;
    const raw = fs.readFileSync(VAULT_INDEX_FILE, 'utf8');
    const parsed = JSON.parse(raw) as VaultFileMeta[];
    const now = Date.now();
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.id === 'string' && typeof item.expiresAt === 'number') {
          if (item.expiresAt <= now) {
            deleteVaultFileFromDisk(item.id);
          } else {
            const fp = safeVaultPath(item.id);
            if (fp && fs.existsSync(fp)) {
              vaultFiles.set(item.id, item);
            }
          }
        }
      }
    }
  } catch {
    // Ignore corrupted index
  }
}

function purgeExpiredFiles(): number {
  const now = Date.now();
  let removed = 0;

  for (const [id, meta] of vaultFiles.entries()) {
    if (meta.expiresAt <= now) {
      deleteVaultFileFromDisk(id);
      removed += 1;
    }
  }

  // Sweep orphaned .bin files older than 30 days
  try {
    const entries = fs.readdirSync(VAULT_DIR);
    for (const name of entries) {
      if (!name.endsWith('.bin')) continue;
      const id = name.slice(0, -4);
      const resolved = safeVaultPath(id);
      if (!resolved) continue;
      if (!vaultFiles.has(id)) {
        const stat = fs.statSync(resolved);
        if (now - stat.mtimeMs > FILE_TTL_MS) {
          fs.unlinkSync(resolved);
          removed += 1;
        }
      }
    }
  } catch {
    // Ignore read errors
  }

  // Also prune expired revoked tokens and expired sessions
  for (const [tok, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(tok);
  }
  let sessionsPruned = false;
  for (const [hash, s] of sessionsByHash.entries()) {
    if (s.expiresAt <= now) {
      sessionsByHash.delete(hash);
      sessionsPruned = true;
    }
  }
  for (const [key, exp] of revokedSessionKeys.entries()) {
    if (exp <= now) {
      revokedSessionKeys.delete(key);
      sessionsPruned = true;
    }
  }
  if (sessionsPruned) saveSessions();

  if (removed > 0) {
    saveVaultIndex();
  }
  return removed;
}

loadUsers();
loadSiteConfig();
loadCmsContent();
loadErrorLogs();
loadVaultIndex();
loadSessions();
purgeExpiredFiles();
console.log(
  `[auth] Loaded ${sessionsByHash.size} active session(s); persistent signed sessions: ${
    HAS_PERSISTENT_SESSION_SECRET ? 'enabled' : 'disabled (set SESSION_SECRET in host env to survive folder wipes)'
  }; external data dir: ${process.env.YADVI_DATA_DIR ? 'enabled' : 'default'}.`
);

const cleanupTimer = setInterval(() => {
  purgeExpiredFiles();
}, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

// Password hashing via scrypt
function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// HMAC-signed stateless Bearer tokens
function signPayload(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedToken<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function sanitizeFilename(input: string): string {
  const base = path.basename(input || 'document.pdf');
  const cleaned = base
    .replace(/[\r\n"\\/<>:*?|]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'document.pdf';
  return cleaned.slice(0, 140);
}

function sanitizeMime(input: string): string {
  const allowedPrefixes = [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation',
    'application/msword',
    'application/epub+zip',
    'application/zip',
    'application/gzip',
    'application/x-tar',
    'application/rtf',
    'application/json',
    'application/xml',
    'application/octet-stream',
    'audio/mpeg',
    'audio/wav',
    'audio/x-wav',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/tiff',
    'image/avif',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/svg+xml',
    'text/plain',
    'text/csv',
    'text/tab-separated-values',
    'text/yaml',
    'text/xml',
    'text/html',
    'text/markdown',
  ];
  const base = (input || '').split(';')[0].trim().toLowerCase();
  if (allowedPrefixes.includes(base)) return base;
  return 'application/octet-stream';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

function checkRateLimit(ip: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const hits = (authRateMap.get(ip) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxRequests) return false;
  hits.push(now);
  authRateMap.set(ip, hits);
  return true;
}

function refreshSessionCookieIfNeeded(
  req: Request,
  res: Response,
  token: string,
  tokenHash: string,
  storedSession: StoredSession,
  name: string,
  email: string,
  role: UserRole,
  force = false
): { token: string; tokenHash: string; expiresAt: number; renewed: boolean } {
  const now = Date.now();
  if (!storedSession.rememberMe) {
    return { token, tokenHash, expiresAt: storedSession.expiresAt, renewed: false };
  }
  if (!force && now - storedSession.lastSeenAt < SESSION_RENEW_THROTTLE_MS) {
    return { token, tokenHash, expiresAt: storedSession.expiresAt, renewed: false };
  }
  const newExpiresAt = now + REMEMBER_SESSION_TTL_MS;
  const jti = storedSession.jti || crypto.randomBytes(16).toString('base64url');
  let nextToken = token;
  let nextHash = tokenHash;
  // Re-sign s2. tokens so stateless deploy survival also keeps extending for 30 days
  if (HAS_PERSISTENT_SESSION_SECRET && token.startsWith(SIGNED_SESSION_PREFIX)) {
    nextToken = signSessionToken({
      v: 2,
      uid: storedSession.uid,
      name,
      email,
      role,
      rememberMe: true,
      iat: now,
      exp: newExpiresAt,
      jti,
    });
    nextHash = sha256HexServer(nextToken);
    if (nextHash !== tokenHash) {
      // Keep the previous token hash valid briefly so parallel in-flight requests using the old Bearer token never 401.
      const graceExpiresAt = Math.min(storedSession.expiresAt, now + 2 * 60 * 1000);
      sessionsByHash.set(tokenHash, {
        ...storedSession,
        expiresAt: graceExpiresAt,
      });
    }
  }
  const updated: StoredSession = {
    ...storedSession,
    name,
    email,
    role,
    jti,
    lastSeenAt: now,
    expiresAt: newExpiresAt,
  };
  sessionsByHash.set(nextHash, updated);
  saveSessions();
  setSessionCookie(req, res, nextToken, true);
  return { token: nextToken, tokenHash: nextHash, expiresAt: newExpiresAt, renewed: true };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const found = getRequestSessionToken(req);
  if (!found) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const { token, viaCookie } = found;
  if (viaCookie && !isSafeCookieMutation(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  if (!token) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  const now = Date.now();
  const tokenHash = sha256HexServer(token);
  let storedSession = sessionsByHash.get(tokenHash);
  let signedPayload: SignedSessionPayload | null = null;
  let signedFallback = false;

  if (isSessionRevoked(token, tokenHash, storedSession?.jti)) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  // Fallback to HMAC-signed token when sessions.json was wiped by a GitHub deploy
  if (!storedSession && HAS_PERSISTENT_SESSION_SECRET && token.startsWith(SIGNED_SESSION_PREFIX)) {
    signedPayload = verifySignedSessionToken(token);
    if (signedPayload && signedPayload.exp > now) {
      if (isSessionRevoked(token, tokenHash, signedPayload.jti)) {
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }
      storedSession = {
        uid: signedPayload.uid,
        name: signedPayload.name,
        email: signedPayload.email,
        role: signedPayload.role,
        rememberMe: signedPayload.rememberMe,
        createdAt: signedPayload.iat,
        lastSeenAt: now,
        expiresAt: signedPayload.exp,
        jti: signedPayload.jti,
      };
      sessionsByHash.set(tokenHash, storedSession);
      saveSessions();
    }
  }

  if (!storedSession || storedSession.expiresAt <= now) {
    if (storedSession) {
      sessionsByHash.delete(tokenHash);
      saveSessions();
    }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  if (storedSession.uid === ENV_ADMIN_ID && ADMIN_ENV_PASSCODE) {
    const refreshed = refreshSessionCookieIfNeeded(
      req,
      res,
      token,
      tokenHash,
      storedSession,
      'Administrator',
      ADMIN_ENV_EMAIL || 'admin@local',
      'admin'
    );
    req.user = {
      id: ENV_ADMIN_ID,
      name: 'Administrator',
      email: ADMIN_ENV_EMAIL || 'admin@local',
      role: 'admin',
      token: refreshed.token,
      tokenHash: refreshed.tokenHash,
      rememberMe: storedSession.rememberMe,
      expiresAt: refreshed.expiresAt,
      viaCookie,
      jti: storedSession.jti,
      renewed: refreshed.renewed,
    };
    next();
    return;
  }

  const user = usersById.get(storedSession.uid);
  if (!user) {
    // If users.json itself was wiped during deploy and we have a server-signed s2. token,
    // keep verifying it on every request so the user stays signed in rather than getting logged out.
    if (
      HAS_PERSISTENT_SESSION_SECRET &&
      usersById.size === 0 &&
      storedSession.uid !== ENV_ADMIN_ID &&
      token.startsWith(SIGNED_SESSION_PREFIX)
    ) {
      const verified = signedPayload || verifySignedSessionToken(token);
      if (verified && verified.exp > now && !isSessionRevoked(token, tokenHash, verified.jti)) {
        signedFallback = true;
        const refreshed = refreshSessionCookieIfNeeded(
          req,
          res,
          token,
          tokenHash,
          storedSession,
          verified.name,
          verified.email,
          verified.role
        );
        req.user = {
          id: verified.uid,
          name: verified.name,
          email: verified.email,
          role: verified.role,
          token: refreshed.token,
          tokenHash: refreshed.tokenHash,
          rememberMe: storedSession.rememberMe,
          expiresAt: refreshed.expiresAt,
          viaCookie,
          jti: verified.jti,
          renewed: refreshed.renewed,
          signedFallback,
        };
        next();
        return;
      }
    }
    sessionsByHash.delete(tokenHash);
    saveSessions();
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  const role = getUserRole(user);
  const refreshed = refreshSessionCookieIfNeeded(
    req,
    res,
    token,
    tokenHash,
    storedSession,
    user.name,
    user.email,
    role
  );
  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role,
    token: refreshed.token,
    tokenHash: refreshed.tokenHash,
    rememberMe: storedSession.rememberMe,
    expiresAt: refreshed.expiresAt,
    viaCookie,
    jti: storedSession.jti,
    renewed: refreshed.renewed,
  };
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function isRequestFromAdmin(req: Request): boolean {
  try {
    const found = getRequestSessionToken(req);
    if (!found || !found.token) return false;
    const token = found.token;
    const now = Date.now();
    const tokenHash = sha256HexServer(token);
    const stored = sessionsByHash.get(tokenHash);
    if (isSessionRevoked(token, tokenHash, stored?.jti)) return false;

    if (stored && stored.expiresAt > now) {
      if (stored.uid === ENV_ADMIN_ID && ADMIN_ENV_PASSCODE) return true;
      const u = usersById.get(stored.uid);
      if (u && getUserRole(u) === 'admin') return true;
      if (stored.role === 'admin') return true;
      return false;
    }
    if (HAS_PERSISTENT_SESSION_SECRET && token.startsWith(SIGNED_SESSION_PREFIX)) {
      const verified = verifySignedSessionToken(token);
      if (verified && verified.exp > now && !isSessionRevoked(token, tokenHash, verified.jti)) {
        return verified.role === 'admin';
      }
    }
  } catch {
    return false;
  }
  return false;
}

function serializeFileMeta(meta: VaultFileMeta) {
  const now = Date.now();
  return {
    id: meta.id,
    name: meta.originalName,
    mimeType: meta.mimeType,
    size: meta.size,
    tool: meta.tool,
    createdAt: meta.createdAt,
    expiresAt: meta.expiresAt,
    remainingMs: Math.max(0, meta.expiresAt - now),
    shareActive: meta.shareActive,
  };
}

function createShareToken(meta: VaultFileMeta): string {
  return signPayload({
    fid: meta.id,
    nonce: meta.shareNonce,
    exp: meta.expiresAt,
  });
}

async function startServer() {
  const hadSiteConfigAtBoot = fs.existsSync(SITE_CONFIG_FILE);
  const hadAuthEmailAtBoot = fs.existsSync(AUTH_EMAIL_CONFIG_FILE);
  const hadCmsAtBoot = fs.existsSync(CMS_CONTENT_FILE);
  const hadEcoFileAtBoot = fs.existsSync(path.resolve(DATA_DIR, 'ecommerce.json'));
  const hadDbSyncAtBoot = fs.existsSync(path.resolve(DATA_DIR, 'db_sync_config.json'));
  const hadFailoverAtBoot = fs.existsSync(path.resolve(DATA_DIR, 'db_failover.json'));
  let triggerDbSyncSafe: () => void = () => {};
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  loadAuthEmailConfig();

  // Auto-hydrate non-secret .env settings (SMTP host/port/from, brand, contact email)
  // Note: Google AdSense and ads.txt are intentionally NOT read from .env — they are stored strictly in the database.
  // Private secrets (passwords, API keys, DB_PASS, SESSION_SECRET) stay strictly in process.env.
  const hydrateNonSecretEnvSettings = () => {
    let siteChanged = false;
    let emailChanged = false;

    const envBrand = (process.env.BRAND_NAME || '').trim();
    if (envBrand && (!siteConfig.brandName || siteConfig.brandName === DEFAULT_SITE_CONFIG.brandName)) {
      siteConfig.brandName = envBrand.slice(0, 80);
      siteChanged = true;
    }

    const envContactEmail = (process.env.CONTACT_EMAIL || process.env.ADMIN_EMAIL || '').trim();
    if (envContactEmail && !siteConfig.contactEmail && isValidEmail(envContactEmail)) {
      siteConfig.contactEmail = envContactEmail;
      siteChanged = true;
    }

    const envSmtpHost = (process.env.SMTP_HOST || '').trim();
    if (envSmtpHost && (!emailSettingsConfig.smtpHost || emailSettingsConfig.smtpHost === DEFAULT_EMAIL_SETTINGS.smtpHost)) {
      emailSettingsConfig.smtpHost = envSmtpHost.slice(0, 190);
      emailChanged = true;
    }
    const envSmtpPort = Number(process.env.SMTP_PORT);
    if (Number.isFinite(envSmtpPort) && envSmtpPort > 0 && envSmtpPort <= 65535 && emailSettingsConfig.smtpPort === DEFAULT_EMAIL_SETTINGS.smtpPort) {
      emailSettingsConfig.smtpPort = Math.round(envSmtpPort);
      emailChanged = true;
    }
    if (process.env.SMTP_SECURE !== undefined && process.env.SMTP_SECURE !== '') {
      const wantSecure = ['true', '1', 'yes', 'ssl'].includes(process.env.SMTP_SECURE.trim().toLowerCase());
      if (emailSettingsConfig.smtpSecure !== wantSecure) {
        emailSettingsConfig.smtpSecure = wantSecure;
        emailChanged = true;
      }
    }
    const envFromEmail = (
      process.env.SMTP_FROM ||
      process.env.EMAIL_FROM ||
      process.env.MAIL_FROM_ADDRESS ||
      process.env.MAIL_FROM ||
      process.env.SMTP_USER ||
      process.env.GMAIL_USER ||
      process.env.OUTLOOK_USER ||
      process.env.YAHOO_EMAIL ||
      process.env.ZOHO_USER ||
      process.env.ICLOUD_USER ||
      ''
    ).trim();
    if (envFromEmail && isValidEmail(envFromEmail) && (!emailSettingsConfig.fromEmail || emailSettingsConfig.fromEmail === DEFAULT_EMAIL_SETTINGS.fromEmail)) {
      emailSettingsConfig.fromEmail = envFromEmail;
      emailChanged = true;
    }
    const envFromName = (process.env.SMTP_FROM_NAME || process.env.EMAIL_FROM_NAME || process.env.MAIL_FROM_NAME || envBrand || '').trim();
    if (envFromName && (!emailSettingsConfig.fromName || emailSettingsConfig.fromName === DEFAULT_EMAIL_SETTINGS.fromName)) {
      emailSettingsConfig.fromName = envFromName.slice(0, 120);
      emailChanged = true;
    }
    const envReplyTo = (process.env.EMAIL_REPLY_TO || process.env.SMTP_REPLY_TO || envContactEmail || '').trim();
    if (envReplyTo && isValidEmail(envReplyTo) && (!emailSettingsConfig.replyTo || emailSettingsConfig.replyTo === DEFAULT_EMAIL_SETTINGS.replyTo)) {
      emailSettingsConfig.replyTo = envReplyTo;
      emailChanged = true;
    }
    const envMailgunDomain = (process.env.MAILGUN_DOMAIN || '').trim();
    if (envMailgunDomain && !emailSettingsConfig.mailgunDomain) {
      emailSettingsConfig.mailgunDomain = envMailgunDomain;
      emailChanged = true;
    }

    if (emailSettingsConfig.activeProvider === 'preview_outbox') {
      if (envSmtpHost && (process.env.SMTP_USER || '').trim()) {
        emailSettingsConfig.activeProvider = 'custom_smtp';
        emailChanged = true;
      } else if ((process.env.GMAIL_USER || '').trim() && (process.env.GMAIL_APP_PASSWORD || '').trim()) {
        emailSettingsConfig.activeProvider = 'gmail_smtp';
        emailChanged = true;
      } else if ((process.env.OUTLOOK_USER || '').trim() && (process.env.OUTLOOK_PASSWORD || '').trim()) {
        emailSettingsConfig.activeProvider = 'outlook_smtp';
        emailChanged = true;
      } else if ((process.env.YAHOO_EMAIL || '').trim() && (process.env.YAHOO_APP_PASSWORD || '').trim()) {
        emailSettingsConfig.activeProvider = 'yahoo_smtp';
        emailChanged = true;
      } else if ((process.env.ZOHO_USER || '').trim() && (process.env.ZOHO_PASSWORD || '').trim()) {
        emailSettingsConfig.activeProvider = 'zoho_smtp';
        emailChanged = true;
      } else if ((process.env.ICLOUD_USER || '').trim() && (process.env.ICLOUD_APP_PASSWORD || '').trim()) {
        emailSettingsConfig.activeProvider = 'icloud_smtp';
        emailChanged = true;
      } else if ((process.env.AWS_SES_SMTP_HOST || '').trim() && (process.env.AWS_SES_SMTP_USER || '').trim()) {
        emailSettingsConfig.activeProvider = 'amazon_ses_smtp';
        emailChanged = true;
      } else if ((process.env.RESEND_API_KEY || '').trim()) {
        emailSettingsConfig.activeProvider = 'resend';
        emailChanged = true;
      } else if ((process.env.SENDGRID_API_KEY || '').trim()) {
        emailSettingsConfig.activeProvider = 'sendgrid';
        emailChanged = true;
      }
    }

    if (siteChanged) {
      siteConfig.updatedAt = Date.now();
      saveSiteConfig();
      console.log('[env] Hydrated brand/contact site config from server .env');
    }
    if (emailChanged) {
      emailSettingsConfig.updatedAt = Date.now();
      saveAuthEmailConfig();
      console.log(`[env] Hydrated email/SMTP config from server .env (provider: ${emailSettingsConfig.activeProvider})`);
    }
  };
  hydrateNonSecretEnvSettings();

  // Security headers (allow visitors on whichever protocol they open: HTTP or HTTPS)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');

    const httpsReq = detectHttpsRequest(req);
    if (httpsReq) {
      // Clear any previously cached HSTS so HTTP remains accessible
      res.setHeader('Strict-Transport-Security', 'max-age=0');
      if (siteConfig.sslUpgradeAssets) {
        res.setHeader('Content-Security-Policy', 'upgrade-insecure-requests');
      }
    }

    next();
  });

  // JSON parser for API endpoints except raw binary upload
  const jsonParser = express.json({ limit: '5mb' });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      retentionMinutes: 30 * 24 * 60,
      activeFiles: vaultFiles.size,
    });
  });

  // --- Public Auth Configuration (non-secret enabled methods + active login design) ---
  app.get('/api/auth/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicAuthConfig());
  });

  // --- Authentication Endpoints ---
  app.post('/api/auth/register', jsonParser, async (req, res) => {
    if (!authMethodsConfig.registrationEnabled) {
      res.status(403).json({ error: 'New account registration is currently disabled by the administrator.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 15, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawName.length < 2 || rawName.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (usersByEmail.has(rawEmail)) {
      res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
      return;
    }

    const { salt, hash } = hashPassword(rawPassword);
    const user: StoredUser = {
      id: crypto.randomUUID(),
      name: rawName,
      email: rawEmail,
      role: ADMIN_ENV_EMAIL && rawEmail === ADMIN_ENV_EMAIL ? 'admin' : 'customer',
      phone: '',
      company: '',
      notes: 'Signed up via Email & Password',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    usersByEmail.set(rawEmail, user);
    usersById.set(user.id, user);
    saveUsers();
    triggerDbSyncSafe();
    logSystemError('info', 'auth', `New customer registered: ${user.email}`, '/api/auth/register');

    const emailResult = await sendAuthEmailSafe('signup_welcome', user.email, user.name, {
      actionUrl: `${getExpectedOrigin(req)}/pdf-editor`,
    });

    const rememberMe = req.body?.rememberMe !== false;
    res.status(201).json({
      ...issueUserSession(req, res, user, rememberMe),
      isNewUser: true,
      emailNotice: emailResult.notice,
    });
  });

  app.post('/api/auth/login', jsonParser, async (req, res) => {
    if (!authMethodsConfig.emailPasswordEnabled) {
      res.status(403).json({ error: 'Email & password sign-in is disabled. Use another sign-in option.' });
      return;
    }
    const ip = getClientIp(req);
    if (!checkRateLimit(ip, 20, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(rawEmail) || !rawPassword) {
      res.status(400).json({ error: 'Please enter both your email and password.' });
      return;
    }

    const user = usersByEmail.get(rawEmail);
    if (!user || !verifyPassword(rawPassword, user.passwordSalt, user.passwordHash)) {
      logSystemError('warn', 'auth', `Failed sign-in attempt for ${rawEmail} (IP: ${ip})`, '/api/auth/login');
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    logSystemError('info', 'auth', `Customer signed in via Email & Password: ${user.email} (IP: ${ip})`, '/api/auth/login');
    const loginEmail = await sendLoginAlertEmailSafe(req, user, 'Email & Password');
    const rememberMe = req.body?.rememberMe !== false;
    res.json({
      ...issueUserSession(req, res, user, rememberMe),
      isNewUser: false,
      emailNotice: loginEmail.notice,
    });
  });

  // --- Email OTP / Magic Code Sign-In ---
  app.post('/api/auth/otp/request', jsonParser, async (req, res) => {
    if (!authMethodsConfig.magicLinkOtpEnabled) {
      res.status(403).json({ error: 'Email code sign-in is currently disabled.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`otp:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many code requests. Please wait a minute.' });
      return;
    }
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const user = usersByEmail.get(rawEmail);
    const code = String(crypto.randomInt(100000, 999999));
    const expiresMinutes = authMethodsConfig.otpExpiryMinutes || 15;
    if (user || authMethodsConfig.registrationEnabled) {
      emailOtpStore.set(rawEmail, {
        email: rawEmail,
        userId: user?.id,
        hash: sha256HexServer(code),
        expiresAt: Date.now() + expiresMinutes * 60_000,
        attempts: 0,
      });
      await sendAuthEmailSafe('signin_code', rawEmail, user?.name || rawEmail.split('@')[0], {
        code,
        actionUrl: `${getExpectedOrigin(req)}/login`,
        expiresMinutes,
      });
    }
    res.json({
      ok: true,
      message: 'If your email is eligible, a 6-digit sign-in code has been sent.',
    });
  });

  app.post('/api/auth/otp/verify', jsonParser, async (req, res) => {
    if (!authMethodsConfig.magicLinkOtpEnabled) {
      res.status(403).json({ error: 'Email code sign-in is currently disabled.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`otpv:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many verification attempts. Please wait a minute.' });
      return;
    }
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    if (!isValidEmail(rawEmail) || rawCode.length !== 6) {
      res.status(400).json({ error: 'Enter your email and the 6-digit verification code.' });
      return;
    }

    const record = emailOtpStore.get(rawEmail);
    if (!record || record.expiresAt <= Date.now()) {
      emailOtpStore.delete(rawEmail);
      res.status(401).json({ error: 'Verification code expired or invalid. Request a new code.' });
      return;
    }
    record.attempts += 1;
    if (record.attempts > 5) {
      emailOtpStore.delete(rawEmail);
      res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
      return;
    }
    const expected = Buffer.from(record.hash, 'hex');
    const actual = Buffer.from(sha256HexServer(rawCode), 'hex');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      res.status(401).json({ error: 'Incorrect verification code.' });
      return;
    }
    emailOtpStore.delete(rawEmail);

    let user = usersByEmail.get(rawEmail);
    let isNewUser = false;
    let emailNotice: string | undefined;
    if (!user) {
      if (!authMethodsConfig.registrationEnabled) {
        res.status(403).json({ error: 'Account registration is disabled.' });
        return;
      }
      isNewUser = true;
      const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = {
        id: crypto.randomUUID(),
        name: rawEmail.split('@')[0],
        email: rawEmail,
        role: ADMIN_ENV_EMAIL && rawEmail === ADMIN_ENV_EMAIL ? 'admin' : 'customer',
        phone: '',
        company: '',
        notes: 'Signed up via email code',
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      usersByEmail.set(rawEmail, user);
      usersById.set(user.id, user);
      saveUsers();
      triggerDbSyncSafe();
      logSystemError('info', 'auth', `New customer registered via email code: ${user.email}`, '/api/auth/otp/verify');
      const emailResult = await sendAuthEmailSafe('signup_welcome', user.email, user.name, {
        actionUrl: `${getExpectedOrigin(req)}/pdf-editor`,
      });
      emailNotice = emailResult.notice;
    } else {
      logSystemError(
        'info',
        'auth',
        `Customer signed in via email code: ${user.email} (IP: ${getClientIp(req)})`,
        '/api/auth/otp/verify'
      );
      const loginEmail = await sendLoginAlertEmailSafe(req, user, 'Email Code (OTP)');
      emailNotice = loginEmail.notice;
    }
    const rememberMe = req.body?.rememberMe !== false;
    res.json({
      ...issueUserSession(req, res, user, rememberMe),
      isNewUser,
      emailNotice,
    });
  });

  // --- Forgot & Reset Password ---
  app.post('/api/auth/forgot-password', jsonParser, async (req, res) => {
    if (!authMethodsConfig.forgotPasswordEnabled) {
      res.status(403).json({ error: 'Password reset is currently disabled by the administrator.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`fp:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return;
    }
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const user = usersByEmail.get(rawEmail);
    if (user) {
      const token = crypto.randomBytes(24).toString('base64url');
      const code = String(crypto.randomInt(100000, 999999));
      const expiresMinutes = authMethodsConfig.resetExpiryMinutes || 30;
      const hash = sha256HexServer(token);
      passwordResetStore.set(hash, {
        email: user.email,
        userId: user.id,
        hash,
        expiresAt: Date.now() + expiresMinutes * 60_000,
        attempts: 0,
      });
      await sendAuthEmailSafe('forgot_password', user.email, user.name, {
        code,
        actionUrl: `${getExpectedOrigin(req)}/reset-password?token=${encodeURIComponent(token)}`,
        expiresMinutes,
      });
    }
    res.json({
      ok: true,
      message: 'If an account exists for that email, a password reset link has been sent.',
    });
  });

  app.post('/api/auth/reset-password', jsonParser, async (req, res) => {
    if (!authMethodsConfig.forgotPasswordEnabled) {
      res.status(403).json({ error: 'Password reset is currently disabled.' });
      return;
    }
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!token || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Provide a valid reset token and a password of at least 8 characters.' });
      return;
    }
    const hash = sha256HexServer(token);
    const entry = passwordResetStore.get(hash);
    if (!entry || entry.expiresAt <= Date.now()) {
      passwordResetStore.delete(hash);
      res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
      return;
    }
    passwordResetStore.delete(hash);
    const user = entry.userId ? usersById.get(entry.userId) : usersByEmail.get(entry.email);
    if (!user) {
      res.status(400).json({ error: 'Account not found.' });
      return;
    }
    const { salt, hash: pwHash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = pwHash;
    user.updatedAt = Date.now();
    saveUsers();
    triggerDbSyncSafe();

    await sendAuthEmailSafe('password_changed', user.email, user.name, {
      actionUrl: `${getExpectedOrigin(req)}/login`,
    });

    res.json({ ok: true, message: 'Your password has been updated. You can now sign in.' });
  });

  // --- OAuth 2.0 Popup Sign-In (10 Providers) ---
  app.get('/api/auth/oauth/:provider/url', (req, res) => {
    const providerId = String(req.params.provider) as OAuthProviderId;
    if (!VALID_OAUTH_IDS.has(providerId)) {
      res.status(404).json({ error: 'Unknown sign-in provider.' });
      return;
    }
    const toggle = authMethodsConfig.oauthProviders.find((p) => p.id === providerId);
    if (!toggle?.enabled) {
      res.status(403).json({ error: `${OAUTH_PROVIDER_DEFS[providerId].label} sign-in is disabled.` });
      return;
    }
    try {
      const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : undefined;
      const url = buildAuthorizeUrl(providerId, req, res, returnTo);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ url, provider: providerId });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'OAuth provider is not configured yet.',
      });
    }
  });

  const handleOAuthCallback = async (req: Request, res: Response) => {
    const expectedOrigin = getExpectedOrigin(req);
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const providerError = typeof req.query.error === 'string' ? req.query.error : undefined;
    const nonceCookie = (req.cookies as Record<string, string | undefined> | undefined)?.[
      OAUTH_NONCE_COOKIE
    ];

    const stateInfo = consumeOAuthState(state, nonceCookie, req, res);
    if (providerError) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          renderOAuthCallbackHtml(false, 'Sign-in was canceled or denied by the provider.', expectedOrigin, {
            returnTo: stateInfo?.returnTo,
          })
        );
      return;
    }
    if (!stateInfo || !code) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(renderOAuthCallbackHtml(false, 'Invalid or expired sign-in state. Please try again.', expectedOrigin));
      return;
    }

    try {
      const profile = await exchangeCodeForProfile(
        stateInfo.provider,
        code,
        getOAuthRedirectUri(req),
        stateInfo.codeVerifier
      );
      let user = usersByEmail.get(profile.email);
      let isNewUser = false;
      let emailSentNote: string | undefined;
      if (!user) {
        if (!authMethodsConfig.registrationEnabled) {
          res
            .status(403)
            .setHeader('Content-Type', 'text/html; charset=utf-8')
            .send(
              renderOAuthCallbackHtml(false, 'New account registration is disabled.', expectedOrigin, {
                returnTo: stateInfo.returnTo,
              })
            );
          return;
        }
        isNewUser = true;
        const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));
        user = {
          id: crypto.randomUUID(),
          name: profile.name.slice(0, 80) || profile.email.split('@')[0],
          email: profile.email,
          role: ADMIN_ENV_EMAIL && profile.email === ADMIN_ENV_EMAIL ? 'admin' : 'customer',
          phone: '',
          company: '',
          notes: `Signed up via ${OAUTH_PROVIDER_DEFS[stateInfo.provider].label}`,
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        usersByEmail.set(user.email, user);
        usersById.set(user.id, user);
        saveUsers();
        triggerDbSyncSafe();
        logSystemError(
          'info',
          'auth',
          `New customer registered via ${OAUTH_PROVIDER_DEFS[stateInfo.provider].label}: ${user.email}`,
          '/auth/callback'
        );
        const emailResult = await sendAuthEmailSafe('signup_welcome', user.email, user.name, {
          actionUrl: `${expectedOrigin}/pdf-editor`,
        });
        emailSentNote = emailResult.notice;
      } else {
        const providerLabel = OAUTH_PROVIDER_DEFS[stateInfo.provider].label;
        logSystemError(
          'info',
          'auth',
          `Customer signed in via ${providerLabel}: ${user.email} (IP: ${getClientIp(req)})`,
          '/auth/callback'
        );
        const loginEmail = await sendLoginAlertEmailSafe(req, user, `${providerLabel} OAuth`);
        emailSentNote = loginEmail.notice;
      }

      saveOAuthLoginCookie(user.id, stateInfo.provider, req, res, {
        isNewUser,
        emailSentNote,
        returnTo: stateInfo.returnTo,
      });
      res
        .status(200)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          renderOAuthCallbackHtml(
            true,
            isNewUser
              ? `Account created for ${user.email}! Returning to Yadvi Galaxy...`
              : `Signed in as ${user.email}. Returning to Yadvi Galaxy...`,
            expectedOrigin,
            { isNewUser, returnTo: stateInfo.returnTo }
          )
        );
    } catch (err) {
      logSystemError(
        'warn',
        'auth',
        `OAuth ${stateInfo.provider} failed: ${err instanceof Error ? err.message : 'unknown'}`,
        '/auth/callback'
      );
      res
        .status(400)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          renderOAuthCallbackHtml(
            false,
            err instanceof Error ? err.message : 'Could not complete sign-in.',
            expectedOrigin,
            { returnTo: stateInfo.returnTo }
          )
        );
    }
  };

  app.get('/auth/callback', handleOAuthCallback);
  app.get('/auth/callback/', handleOAuthCallback);

  app.post('/api/auth/oauth/exchange', jsonParser, (req, res) => {
    if (!isAllowedRequestOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const login = consumeOAuthLoginCookie(req, res);
    if (!login) {
      res.status(401).json({ error: 'No pending sign-in session found.' });
      return;
    }
    const user = usersById.get(login.userId);
    if (!user) {
      res.status(401).json({ error: 'Account no longer exists.' });
      return;
    }
    const rememberMe = req.body?.rememberMe !== false;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ...issueUserSession(req, res, user, rememberMe),
      isNewUser: Boolean(login.isNewUser),
      returnTo: login.returnTo,
      emailNotice: login.emailSentNote,
    });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const found = getRequestSessionToken(req);
    if (found) {
      if (found.viaCookie && !isSafeCookieMutation(req)) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
      const tokenHash = sha256HexServer(found.token);
      const existing = sessionsByHash.get(tokenHash);
      const signed = existing?.jti ? null : verifySignedSessionToken(found.token);
      const jti = existing?.jti || signed?.jti;
      const exp = existing?.expiresAt || signed?.exp;
      sessionsByHash.delete(tokenHash);
      revokeSessionKey(found.token, tokenHash, jti, exp);
      saveSessions();
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const session = req.user!;
    // Always refresh the sliding 30-day expiry on page load / refresh when Remember Me is on
    if (session.rememberMe && !session.renewed) {
      const stored = sessionsByHash.get(session.tokenHash);
      if (stored) {
        const refreshed = refreshSessionCookieIfNeeded(
          req,
          res,
          session.token,
          session.tokenHash,
          stored,
          session.name,
          session.email,
          session.role,
          true
        );
        session.token = refreshed.token;
        session.tokenHash = refreshed.tokenHash;
        session.expiresAt = refreshed.expiresAt;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    if (session.id === ENV_ADMIN_ID && ADMIN_ENV_PASSCODE) {
      res.json({
        token: session.token,
        expiresAt: session.expiresAt,
        rememberMe: session.rememberMe,
        user: {
          id: ENV_ADMIN_ID,
          name: 'Administrator',
          email: ADMIN_ENV_EMAIL || 'admin@local',
          role: 'admin',
          createdAt: Date.now(),
        },
      });
      return;
    }
    const user = usersById.get(session.id);
    if (!user) {
      if (session.signedFallback) {
        res.json({
          token: session.token,
          expiresAt: session.expiresAt,
          rememberMe: session.rememberMe,
          user: {
            id: session.id,
            name: session.name,
            email: session.email,
            role: session.role,
            createdAt: Date.now(),
          },
        });
        return;
      }
      sessionsByHash.delete(session.tokenHash);
      saveSessions();
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session invalid.' });
      return;
    }
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      rememberMe: session.rememberMe,
      user: serializePublicUser(user),
    });
  });

  app.put('/api/auth/profile', requireAuth, jsonParser, (req: AuthenticatedRequest, res) => {
    const session = req.user!;
    if (session.id === ENV_ADMIN_ID) {
      res.status(400).json({ error: 'Passcode-only session cannot edit stored user profile fields. Sign in with an account email.' });
      return;
    }
    const user = usersById.get(session.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (typeof req.body?.name === 'string') {
      const n = cleanStr(req.body.name, '', 80);
      if (n.length < 2) {
        res.status(400).json({ error: 'Name must be at least 2 characters.' });
        return;
      }
      user.name = n;
    }
    const profilePatch = sanitizeProfileFieldsPatch(req.body || {});
    Object.assign(user, profilePatch);
    user.updatedAt = Date.now();
    saveUsers();
    triggerDbSyncSafe();
    res.json({ user: serializePublicUser(user) });
  });

  // --- Public Site Config, CMS Posts/Pages & Client Error Telemetry ---
  app.get('/api/site-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ config: getPublicSiteConfigForClient() });
  });

  // --- Invoice AI Format, Color & Image Importer (Gemini Interactions API) ---
  app.post('/api/invoice/parse', express.json({ limit: '16mb' }), async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`invoice-parse:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many invoice analysis requests. Please wait a minute and try again.' });
      return;
    }
    try {
      const base64Data = String(req.body?.base64Data || '');
      const mimeType = String(req.body?.mimeType || 'image/png');
      const parsed = await parseInvoiceWithGemini({ base64Data, mimeType });
      res.json(parsed);
    } catch (err: any) {
      const status =
        typeof err?.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
          ? err.statusCode
          : typeof err?.status === 'number' && err.status >= 400 && err.status < 600
            ? err.status
            : 502;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not analyze the uploaded invoice right now.';
      logSystemError('error', 'server', `Invoice parse failed: ${msg}`, '/api/invoice/parse');
      res.status(status).json({ error: msg });
    }
  });

  // --- Private Admin Link Route Verification & Recovery ---
  app.post('/api/auth/check-admin-route', jsonParser, (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`check-admin-route:${ip}`, 60, 60_000)) {
      res.json({ isAdminRoute: false });
      return;
    }
    const rawPath = String(req.body?.path || '').split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!rawPath || rawPath.includes('/')) {
      res.json({ isAdminRoute: false });
      return;
    }
    const activeSlug = getActiveAdminSlug();
    const a = Buffer.from(rawPath, 'utf8');
    const b = Buffer.from(activeSlug, 'utf8');
    const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);
    res.json({ isAdminRoute: isMatch });
  });

  app.post('/api/auth/request-admin-link', jsonParser, async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`request-admin-link:${ip}`, 5, 10 * 60_000)) {
      res.status(429).json({
        error: 'Too many requests. Please wait a few minutes before requesting the admin link again.',
      });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const safeMessage =
      'If that email belongs to an administrator, the current Admin Panel link has been sent to your inbox.';

    const adminEmails = new Set<string>();
    if (ADMIN_ENV_EMAIL && isValidEmail(ADMIN_ENV_EMAIL)) {
      adminEmails.add(ADMIN_ENV_EMAIL.toLowerCase());
    }
    if (siteConfig?.contactEmail && isValidEmail(siteConfig.contactEmail)) {
      adminEmails.add(siteConfig.contactEmail.toLowerCase());
    }
    for (const u of usersById.values()) {
      if (getUserRole(u) === 'admin' && isValidEmail(u.email)) {
        adminEmails.add(u.email.toLowerCase());
      }
    }

    if (adminEmails.has(email)) {
      const origin = getExpectedOrigin(req);
      const slug = getActiveAdminSlug();
      const adminUrl = `${origin}/${slug}`;
      try {
        await sendNotificationEmailSafe({
          to: email,
          subject: `Your Admin Panel Link — ${siteConfig.brandName || 'Yadvi Galaxy'}`,
          badgeText: 'Admin Recovery',
          heading: 'Admin Panel Access Link',
          bodyText: `Someone requested the current Admin Panel link for ${siteConfig.brandName || 'Yadvi Galaxy'}.\n\nAdmin URL: ${adminUrl}\n\nIf you did not request this, you can safely ignore this email.`,
          secondaryText: 'Keep this URL private. You can update it anytime inside Admin Panel → Home & Branding.',
          ctaLabel: 'Open Admin Panel',
          actionUrl: adminUrl,
        });
      } catch (err: any) {
        logSystemError('warn', 'server', err?.message || 'Admin link email failed', '/api/auth/request-admin-link');
      }
    }

    res.json({ ok: true, message: safeMessage });
  });

  app.get('/api/admin/admin-slug', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ adminSlug: getActiveAdminSlug() });
  });

  app.put('/api/admin/admin-slug', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const check = validateAdminSlug(req.body?.adminSlug);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    siteConfig = { ...siteConfig, adminSlug: check.slug, updatedAt: Date.now() };
    saveSiteConfig();
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Admin page link updated to /${check.slug} by ${req.user!.email}`,
      '/api/admin/admin-slug'
    );
    res.json({ ok: true, adminSlug: check.slug });
  });

  app.get('/api/cms/public', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: getPublishedCmsItems() });
  });

  app.get('/api/cms/public/:type/:slug', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const type = req.params.type === 'page' ? 'page' : req.params.type === 'post' ? 'post' : null;
    const slug = slugifyText(req.params.slug || '');
    if (!type || !slug) {
      res.status(404).json({ error: 'Not found.' });
      return;
    }
    const found = getPublishedCmsItems().find((it) => it.type === type && it.slug === slug);
    if (!found) {
      res.status(404).json({ error: 'Content not found.' });
      return;
    }
    res.json({ item: found });
  });

  // --- Helper: optional session lookup for public/authenticated forum endpoints ---
  const getOptionalActor = (req: Request): {
    userId?: string;
    name?: string;
    email?: string;
    role: 'admin' | 'customer' | 'guest';
  } => {
    try {
      const found = getRequestSessionToken(req);
      if (!found?.token) return { role: 'guest' };
      const tokenHash = sha256HexServer(found.token);
      const stored = sessionsByHash.get(tokenHash);
      if (!stored || stored.expiresAt <= Date.now() || isSessionRevoked(found.token, tokenHash, stored.jti)) {
        return { role: 'guest' };
      }
      if (stored.uid === ENV_ADMIN_ID) {
        return {
          userId: ENV_ADMIN_ID,
          name: 'Administrator',
          email: ADMIN_ENV_EMAIL || siteConfig.contactEmail || 'admin@local',
          role: 'admin',
        };
      }
      const user = usersById.get(stored.uid);
      if (!user) return { role: 'guest' };
      const role = getUserRole(user);
      return { userId: user.id, name: user.name, email: user.email, role };
    } catch {
      return { role: 'guest' };
    }
  };

  const getAdminNotificationRecipients = (): string[] => {
    const out = new Set<string>();
    const cfgRaw = siteConfig?.contactConfig?.recipientEmails || '';
    for (const e of cfgRaw.split(',').map((s) => s.trim())) {
      if (isValidEmail(e)) out.add(e.toLowerCase());
    }
    if (siteConfig?.contactEmail && isValidEmail(siteConfig.contactEmail)) {
      out.add(siteConfig.contactEmail.toLowerCase());
    }
    if (ADMIN_ENV_EMAIL && isValidEmail(ADMIN_ENV_EMAIL)) {
      out.add(ADMIN_ENV_EMAIL.toLowerCase());
    }
    if (out.size === 0) {
      for (const u of usersById.values()) {
        if (getUserRole(u) === 'admin' && isValidEmail(u.email)) {
          out.add(u.email.toLowerCase());
          break;
        }
      }
    }
    return Array.from(out);
  };

  const forumUploadJsonParser = express.json({ limit: '16mb' });

  // --- Contact Form Public & Admin APIs ---
  app.post('/api/contact', jsonParser, async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`contact:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many messages sent. Please wait a minute and try again.' });
      return;
    }
    const cfg = siteConfig.contactConfig || DEFAULT_CONTACT_CONFIG;
    if (!cfg.enabled) {
      res.status(403).json({ error: 'The contact form is currently disabled.' });
      return;
    }
    const rawFields = req.body?.fields && typeof req.body.fields === 'object' ? req.body.fields : {};
    const sanitizedFields: Record<string, string> = {};
    for (const f of cfg.fields) {
      if (f.enabled === false) continue;
      const rawVal = String(rawFields[f.id] ?? '').trim().slice(0, 2000);
      if (f.required && !rawVal) {
        res.status(400).json({ error: `Please complete "${f.label}".` });
        return;
      }
      if (f.type === 'email' && rawVal && !isValidEmail(rawVal)) {
        res.status(400).json({ error: `Please enter a valid email address for "${f.label}".` });
        return;
      }
      if (rawVal) sanitizedFields[f.label] = rawVal;
    }
    if (Object.keys(sanitizedFields).length === 0) {
      res.status(400).json({ error: 'Please fill in at least one field before sending.' });
      return;
    }

    const recipients = getAdminNotificationRecipients();
    const bodyLines = Object.entries(sanitizedFields)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');

    let emailed = false;
    let emailNote: string | undefined;
    if (recipients.length > 0) {
      const origin = getExpectedOrigin(req);
      for (const to of recipients) {
        const result = await sendNotificationEmailSafe({
          to,
          subject: `[Contact] New inquiry on ${siteConfig.brandName || 'Yadvi Galaxy'}`,
          badgeText: 'Contact Form',
          heading: 'New Contact Inquiry Received',
          bodyText: bodyLines,
          secondaryText: cfg.phoneNumber || cfg.whatsappNumber ? `Admin replies can also be sent via your configured email/WhatsApp.` : '',
          ctaLabel: 'Open Admin Inbox',
          actionUrl: `${origin}/${getActiveAdminSlug()}?section=contact-form`,
        });
        if (result.ok) emailed = true;
        if (result.note) emailNote = result.note;
      }
    } else {
      emailNote = 'No recipient email configured yet. Add one in Admin → Contact Form.';
    }

    const rec = forumService.recordContactSubmission(sanitizedFields, recipients, emailed, emailNote);
    triggerDbSyncSafe();
    res.json({ ok: true, id: rec.id, message: cfg.successMessage, emailed, emailNote });
  });

  app.get('/api/admin/contact-submissions', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ submissions: forumService.listContactSubmissions() });
  });

  // --- Community Forum & Support Tickets APIs ---
  app.get('/api/forum/categories', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ categories: forumService.getCategories() });
  });

  app.put('/api/admin/forum/categories', requireAdmin, jsonParser, (req, res) => {
    const updated = forumService.setCategories(req.body?.categories);
    triggerDbSyncSafe();
    res.json({ categories: updated });
  });

  app.get('/api/forum/tickets', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const tickets = forumService.listTickets({
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      status: typeof req.query.status === 'string' ? req.query.status : 'all',
      q: typeof req.query.q === 'string' ? req.query.q : '',
    });
    res.json({ tickets });
  });

  app.get('/api/forum/tickets/:id', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ticket = forumService.getTicketDetail(req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json({ ticket });
  });

  app.post('/api/forum/tickets', forumUploadJsonParser, async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`forum-create:${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many tickets submitted recently. Please wait a minute.' });
      return;
    }
    const actor = getOptionalActor(req);
    const authorName =
      actor.name || String(req.body?.authorName || '').trim() || 'Community Member';
    const authorEmail =
      actor.email || (isValidEmail(String(req.body?.authorEmail || '')) ? String(req.body.authorEmail).trim() : undefined);

    const created = forumService.createTicket({
      title: String(req.body?.title || ''),
      category: String(req.body?.category || 'general'),
      description: String(req.body?.description || ''),
      pageUrl: typeof req.body?.pageUrl === 'string' ? req.body.pageUrl : undefined,
      authorName,
      authorEmail,
      authorUserId: actor.userId,
      authorRole: actor.role,
      attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : [],
    });

    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }

    // Email admin with a single-use 48-hour auto-login reply link
    const recipients = getAdminNotificationRecipients();
    const origin = getExpectedOrigin(req);
    for (const to of recipients) {
      const token = forumService.createAdminMagicLinkToken(created.ticket.id, to);
      const replyUrl = `${origin}/forum?ticket=${encodeURIComponent(created.ticket.id)}&adminToken=${encodeURIComponent(token)}`;
      await sendNotificationEmailSafe({
        to,
        subject: `[Ticket ${created.ticket.ticketNumber}] ${created.ticket.title}`,
        badgeText: `New ${created.ticket.category} ticket`,
        heading: `${created.ticket.ticketNumber}: ${created.ticket.title}`,
        bodyText: `Submitted by: ${authorName}${authorEmail ? ` (${authorEmail})` : ''}\nPage: ${created.ticket.pageUrl || '/'}\n\n${created.ticket.description}`,
        secondaryText: `Attachments scanned & verified: ${created.ticket.attachments.length}. Click the button below to auto-sign in as Admin and reply directly to this ticket (one-time secure link, expires in 48 hours).`,
        ctaLabel: 'Auto-Login & Reply to Ticket',
        actionUrl: replyUrl,
      });
    }

    triggerDbSyncSafe();
    res.status(201).json({ ticket: created.ticket });
  });

  app.post('/api/forum/tickets/:id/reply', forumUploadJsonParser, (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`forum-reply:${ip}`, 25, 60_000)) {
      res.status(429).json({ error: 'Please wait a moment before posting another reply.' });
      return;
    }
    const actor = getOptionalActor(req);
    const authorName =
      actor.name || String(req.body?.authorName || '').trim() || 'Community Member';
    const authorEmail =
      actor.email || (isValidEmail(String(req.body?.authorEmail || '')) ? String(req.body.authorEmail).trim() : undefined);

    const result = forumService.addReply(req.params.id, {
      authorName,
      authorEmail,
      authorRole: actor.role,
      message: String(req.body?.message || ''),
      suggestion: typeof req.body?.suggestion === 'string' ? req.body.suggestion : undefined,
      attachments: Array.isArray(req.body?.attachments) ? req.body.attachments : [],
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    triggerDbSyncSafe();
    res.json({ ticket: result.ticket });
  });

  app.post('/api/forum/tickets/:id/status', jsonParser, (req, res) => {
    const actor = getOptionalActor(req);
    const rawStatus = String(req.body?.status || '').trim();
    const allowedStatuses = new Set<ForumTicketStatus>(['open', 'closed', 'permanently_closed']);
    if (!allowedStatuses.has(rawStatus as ForumTicketStatus)) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    const result = forumService.updateTicketStatus(
      req.params.id,
      rawStatus as ForumTicketStatus,
      actor
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    triggerDbSyncSafe();
    res.json({ ticket: result.ticket });
  });

  app.post('/api/admin/forum/tickets/:id/pin', requireAdmin, (req, res) => {
    const updated = forumService.togglePin(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    triggerDbSyncSafe();
    res.json({ ticket: updated });
  });

  app.delete('/api/admin/forum/tickets/:id', requireAdmin, (req, res) => {
    const ok = forumService.deleteTicket(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    triggerDbSyncSafe();
    res.json({ ok: true });
  });

  app.get('/api/forum/attachments/:id', (req, res) => {
    const found = forumService.findAttachmentPath(req.params.id);
    if (!found) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    const safeDownloadName = found.attachment.name.replace(/["\\\r\n]/g, '_');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', found.attachment.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.sendFile(found.path);
  });

  app.post('/api/forum/admin-magic-login', jsonParser, (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`magic-login:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    const consumed = forumService.consumeAdminMagicToken(String(req.body?.token || ''));
    if (!consumed.ok) {
      res.status(401).json({ error: consumed.error });
      return;
    }
    let adminUser: StoredUser | undefined;
    const byEmail = usersByEmail.get(consumed.adminEmail.toLowerCase());
    if (byEmail && getUserRole(byEmail) === 'admin') {
      adminUser = byEmail;
    } else {
      for (const u of usersById.values()) {
        if (getUserRole(u) === 'admin') {
          adminUser = u;
          break;
        }
      }
    }

    if (!adminUser) {
      if (ADMIN_ENV_EMAIL && ADMIN_ENV_EMAIL.toLowerCase() === consumed.adminEmail.toLowerCase()) {
        const now = Date.now();
        const issuedEnv = createPersistentSession(
          req,
          res,
          ENV_ADMIN_ID,
          ADMIN_ENV_EMAIL,
          'admin',
          true,
          'Administrator'
        );
        res.json({
          ok: true,
          ticketId: consumed.ticketId,
          token: issuedEnv.token,
          user: {
            id: ENV_ADMIN_ID,
            name: 'Administrator',
            email: ADMIN_ENV_EMAIL,
            role: 'admin',
            createdAt: now,
          },
        });
        return;
      }
      res.status(403).json({ error: 'No administrator account is available to complete auto-login.' });
      return;
    }

    const issued = issueUserSession(req, res, adminUser, true);
    res.json({
      ok: true,
      ticketId: consumed.ticketId,
      token: issued.token,
      user: serializePublicUser(adminUser),
    });
  });

  // --- Admin CMS Posts & Pages CRUD ---
  app.get('/api/admin/cms', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const filterType = req.query.type === 'post' || req.query.type === 'page' ? req.query.type : null;
    const items = Array.from(cmsItems.values())
      .filter((it) => !filterType || it.type === filterType)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ items });
  });

  app.post('/api/admin/cms', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const result = sanitizeCmsPayload({
      ...req.body,
      author: req.body?.author || req.user?.name || 'Admin',
    });
    if (!result.item) {
      res.status(400).json({ error: result.error || 'Could not create content.' });
      return;
    }
    cmsItems.set(result.item.id, result.item);
    saveCmsContent();
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Created ${result.item.type} "${result.item.title}" (/${result.item.slug})`,
      '/api/admin/cms'
    );
    res.status(201).json({ item: result.item });
  });

  app.put('/api/admin/cms/:id', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const existing = cmsItems.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    const result = sanitizeCmsPayload(req.body || {}, existing);
    if (!result.item) {
      res.status(400).json({ error: result.error || 'Could not update content.' });
      return;
    }
    cmsItems.set(result.item.id, result.item);
    saveCmsContent();
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Updated ${result.item.type} "${result.item.title}" (/${result.item.slug})`,
      `/api/admin/cms/${result.item.id}`
    );
    res.json({ item: result.item });
  });

  app.delete('/api/admin/cms/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const existing = cmsItems.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    cmsItems.delete(req.params.id);
    saveCmsContent();
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Deleted ${existing.type} "${existing.title}"`,
      `/api/admin/cms/${req.params.id}`
    );
    res.json({ ok: true });
  });

  app.post('/api/client-error', jsonParser, (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`err:${ip}`, 30, 60_000)) {
      res.status(429).json({ ok: false });
      return;
    }
    const msg = typeof req.body?.message === 'string' ? req.body.message : '';
    const level = req.body?.level === 'warn' ? 'warn' : 'error';
    const pathVal = typeof req.body?.path === 'string' ? req.body.path : '/';
    if (msg.trim()) {
      logSystemError(level, 'client', msg, pathVal);
    }
    res.status(204).end();
  });

  // --- Admin Panel APIs (WordPress-style backend, strictly role-verified on server) ---
  app.get('/api/admin/status', (_req, res) => {
    res.json({
      hasAdmin: hasAnyAdmin(),
      passcodeConfigured: Boolean(ADMIN_ENV_PASSCODE),
      persistentSessionSecret: HAS_PERSISTENT_SESSION_SECRET,
      sessionTimeoutDays: Math.floor(REMEMBER_SESSION_TTL_MS / (24 * 60 * 60 * 1000)),
    });
  });

  // One-time first-run admin claim (locks permanently once any admin exists or ADMIN_PASSCODE is set)
  app.post('/api/admin/bootstrap', jsonParser, (req, res) => {
    if (ADMIN_ENV_PASSCODE) {
      res.status(403).json({ error: 'Admin passcode is configured on the server. Use passcode sign-in instead.' });
      return;
    }
    if (hasAnyAdmin()) {
      res.status(403).json({ error: 'An administrator account already exists. Please sign in.' });
      return;
    }
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`boot:${ip}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return;
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (rawName.length < 2 || rawName.length > 80) {
      res.status(400).json({ error: 'Please enter a valid admin name (2–80 characters).' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid admin email address.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    let adminUser = usersByEmail.get(rawEmail);
    const { salt, hash } = hashPassword(rawPassword);
    if (adminUser) {
      adminUser.role = 'admin';
      adminUser.name = rawName;
      adminUser.passwordSalt = salt;
      adminUser.passwordHash = hash;
      adminUser.updatedAt = Date.now();
    } else {
      adminUser = {
        id: crypto.randomUUID(),
        name: rawName,
        email: rawEmail,
        role: 'admin',
        phone: '',
        company: '',
        notes: 'Initial site administrator',
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      usersByEmail.set(rawEmail, adminUser);
      usersById.set(adminUser.id, adminUser);
    }
    saveUsers();
    triggerDbSyncSafe();
    logSystemError('info', 'admin', `Initial admin account claimed by ${rawEmail}`, '/api/admin/bootstrap');

    const rememberMe = req.body?.rememberMe !== false;
    res.status(201).json(issueUserSession(req, res, adminUser, rememberMe));
  });

  app.post('/api/admin/passcode-login', jsonParser, (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`apass:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
      return;
    }
    if (!ADMIN_ENV_PASSCODE) {
      res.status(400).json({ error: 'Server ADMIN_PASSCODE is not configured.' });
      return;
    }
    const rawPass = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const a = crypto.createHash('sha256').update(rawPass).digest();
    const b = crypto.createHash('sha256').update(ADMIN_ENV_PASSCODE).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      logSystemError('warn', 'admin', 'Invalid admin passcode login attempt', '/api/admin/passcode-login');
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const rememberMe = req.body?.rememberMe !== false;
    const session = createPersistentSession(
      req,
      res,
      ENV_ADMIN_ID,
      ADMIN_ENV_EMAIL || 'admin@local',
      'admin',
      rememberMe,
      'Administrator'
    );
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      rememberMe: session.rememberMe,
      user: {
        id: ENV_ADMIN_ID,
        name: 'Administrator',
        email: ADMIN_ENV_EMAIL || 'admin@local',
        role: 'admin',
        createdAt: Date.now(),
      },
    });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    purgeExpiredFiles();
    let totalAdmins = 0;
    for (const u of usersById.values()) {
      if (getUserRole(u) === 'admin') totalAdmins += 1;
    }
    let totalVaultBytes = 0;
    for (const f of vaultFiles.values()) totalVaultBytes += f.size;
    res.json({
      totalCustomers: usersById.size,
      totalAdmins,
      activeFiles: vaultFiles.size,
      totalVaultBytes,
      enabledAds: siteConfig.adSlots.filter((s) => s.enabled).length,
      errorCount: errorLogs.filter((l) => l.level === 'error').length,
      retentionMinutes: 30 * 24 * 60,
    });
  });

  const handleUpdateAdminSettings = (req: AuthenticatedRequest, res: Response) => {
    try {
      const payload = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      siteConfig = mergeAndSanitizeSiteConfig(payload, siteConfig);
      saveSiteConfig();
      scheduleExternalDbSync();
      try {
        logSystemError('info', 'admin', `Site settings updated by ${req.user?.email || 'admin'}`, '/api/admin/settings');
      } catch {
        // non-fatal log error
      }
      res.json({ config: getPublicSiteConfigForClient() });
    } catch (err: any) {
      try {
        logSystemError('error', 'admin', err?.message || 'Failed to update site settings', '/api/admin/settings');
      } catch {
        // non-fatal log error
      }
      res.status(400).json({ error: 'Could not save site settings.' });
    }
  };
  app.put('/api/admin/settings', requireAdmin, jsonParser, handleUpdateAdminSettings);
  app.post('/api/admin/settings', requireAdmin, jsonParser, handleUpdateAdminSettings);

  // Live SSL diagnostics for the Admin Panel
  app.get('/api/admin/ssl-status', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const host = getSafeRequestHost(req);
    const localReq = isLocalhostHostname(host);
    const httpsReq = detectHttpsRequest(req);
    res.json({
      forceSsl: Boolean(siteConfig.forceSsl),
      sslUpgradeAssets: Boolean(siteConfig.sslUpgradeAssets),
      sslHstsEnabled: Boolean(siteConfig.sslHstsEnabled),
      requestProtocol: httpsReq ? 'https' : 'http',
      requestHost: host,
      isLocalhost: localReq,
      proxyForwardedProto: String(req.get('x-forwarded-proto') || ''),
      cfVisitor: String(req.get('cf-visitor') || ''),
      forwardedSsl: String(req.get('x-forwarded-ssl') || ''),
      appUrlEnv: (process.env.APP_URL || '').trim(),
      cookieMode: httpsReq ? 'secure' : 'http-only',
      effectiveOrigin: getBaseOrigin(req),
      hstsActive: Boolean(siteConfig.forceSsl && siteConfig.sslHstsEnabled && httpsReq),
      upgradeInsecureHeaderActive: Boolean(siteConfig.sslUpgradeAssets && (siteConfig.forceSsl || httpsReq)),
    });
  });

  // Safe self-probe checking whether HTTPS responds on this server's own public hostname
  app.post('/api/admin/ssl-test', requireAdmin, async (req, res) => {
    const host = getSafeRequestHost(req);
    const hostnameOnly = host.replace(/:\d+$/, '').toLowerCase();
    const targetUrl = `https://${hostnameOnly}/api/health`;

    if (isLocalhostHostname(hostnameOnly)) {
      res.json({
        ok: false,
        url: targetUrl,
        message: 'Running on localhost. Deploy to your domain (e.g. yadvi.com) to test a live SSL certificate.',
      });
      return;
    }

    try {
      if (net.isIP(hostnameOnly)) {
        if (isPrivateAddress(hostnameOnly)) {
          res.json({ ok: false, url: targetUrl, message: 'Cannot probe private IP addresses.' });
          return;
        }
      } else {
        const records = await dns.lookup(hostnameOnly, { all: true });
        if (records.length === 0 || records.some((r) => isPrivateAddress(r.address))) {
          res.json({ ok: false, url: targetUrl, message: 'Domain resolves to a private network address.' });
          return;
        }
      }
    } catch {
      res.json({ ok: false, url: targetUrl, message: `Could not resolve DNS for ${hostnameOnly}.` });
      return;
    }

    const started = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'YadviGalaxy-SSL-Check/1.0' },
      }).finally(() => clearTimeout(timeout));
      const latencyMs = Date.now() - started;
      if (upstream.status >= 200 && upstream.status < 400) {
        res.json({
          ok: true,
          url: targetUrl,
          statusCode: upstream.status,
          latencyMs,
          message: `SSL certificate is active and ${targetUrl} responded with HTTP ${upstream.status} (${latencyMs}ms). Safe to turn Force SSL ON.`,
        });
      } else {
        res.json({
          ok: false,
          url: targetUrl,
          statusCode: upstream.status,
          latencyMs,
          message: `${targetUrl} responded with HTTP ${upstream.status}. Verify HTTPS configuration on your host before forcing SSL.`,
        });
      }
    } catch (err: any) {
      res.json({
        ok: false,
        url: targetUrl,
        latencyMs: Date.now() - started,
        message: `HTTPS check failed for ${hostnameOnly}: ${err?.cause?.code || err?.message || 'connection refused or invalid SSL certificate'}. Keep Force SSL OFF until SSL is installed on your domain.`,
      });
    }
  });

  app.get('/api/admin/customers', requireAdmin, (_req, res) => {
    purgeExpiredFiles();
    const fileStats = new Map<string, { count: number; bytes: number }>();
    for (const f of vaultFiles.values()) {
      const cur = fileStats.get(f.ownerId) || { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.size;
      fileStats.set(f.ownerId, cur);
    }
    const customers = Array.from(usersById.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((u) => {
        const st = fileStats.get(u.id) || { count: 0, bytes: 0 };
        return {
          ...serializePublicUser(u),
          activeFiles: st.count,
          activeBytes: st.bytes,
        };
      });
    res.json({ customers });
  });

  app.post('/api/admin/customers', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const rawName = cleanStr(req.body?.name, '', 80);
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const role: UserRole = req.body?.role === 'admin' ? 'admin' : 'customer';

    if (rawName.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (usersByEmail.has(rawEmail)) {
      res.status(409).json({ error: 'A customer with this email already exists.' });
      return;
    }

    const { salt, hash } = hashPassword(rawPassword);
    const extraPatch = sanitizeProfileFieldsPatch(req.body || {});
    const user: StoredUser = {
      id: crypto.randomUUID(),
      name: rawName,
      email: rawEmail,
      role,
      phone: cleanStr(req.body?.phone, '', 40),
      company: cleanStr(req.body?.company, '', 80),
      notes: cleanStr(req.body?.notes, '', 500),
      ...extraPatch,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    usersByEmail.set(rawEmail, user);
    usersById.set(user.id, user);
    saveUsers();
    triggerDbSyncSafe();
    logSystemError('info', 'admin', `Customer ${rawEmail} added manually by ${req.user!.email}`, '/api/admin/customers');
    res.status(201).json({
      customer: { ...serializePublicUser(user), activeFiles: 0, activeBytes: 0 },
    });
  });

  app.put('/api/admin/customers/:id', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const user = usersById.get(id);
    if (!user) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    if (typeof req.body?.name === 'string') {
      const n = cleanStr(req.body.name, '', 80);
      if (n.length < 2) {
        res.status(400).json({ error: 'Name must be at least 2 characters.' });
        return;
      }
      user.name = n;
    }
    if (typeof req.body?.email === 'string') {
      const nextEmail = req.body.email.trim().toLowerCase();
      if (!isValidEmail(nextEmail)) {
        res.status(400).json({ error: 'Invalid email address.' });
        return;
      }
      const existing = usersByEmail.get(nextEmail);
      if (existing && existing.id !== user.id) {
        res.status(409).json({ error: 'Another account already uses this email.' });
        return;
      }
      if (nextEmail !== user.email.toLowerCase()) {
        usersByEmail.delete(user.email.toLowerCase());
        user.email = nextEmail;
        usersByEmail.set(nextEmail, user);
      }
    }
    if (req.body?.role === 'admin' || req.body?.role === 'customer') {
      if (user.id === req.user!.id && req.body.role === 'customer') {
        res.status(400).json({ error: 'You cannot remove your own admin access.' });
        return;
      }
      user.role = req.body.role;
    }
    if (typeof req.body?.notes === 'string') user.notes = cleanStr(req.body.notes, '', 500);
    Object.assign(user, sanitizeProfileFieldsPatch(req.body || {}));
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 8 || req.body.newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }
      const { salt, hash } = hashPassword(req.body.newPassword);
      user.passwordSalt = salt;
      user.passwordHash = hash;
    }
    user.updatedAt = Date.now();
    saveUsers();
    triggerDbSyncSafe();

    const userFiles = Array.from(vaultFiles.values()).filter((f) => f.ownerId === user.id);
    res.json({
      customer: {
        ...serializePublicUser(user),
        activeFiles: userFiles.length,
        activeBytes: userFiles.reduce((s, f) => s + f.size, 0),
      },
    });
  });

  app.delete('/api/admin/customers/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ error: 'You cannot delete the currently signed-in admin account.' });
      return;
    }
    const user = usersById.get(id);
    if (!user) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    // Delete all active 30-day files owned by this customer
    let deletedFiles = 0;
    for (const [fid, meta] of vaultFiles.entries()) {
      if (meta.ownerId === id) {
        deleteVaultFileFromDisk(fid);
        deletedFiles += 1;
      }
    }
    if (deletedFiles > 0) saveVaultIndex();
    usersByEmail.delete(user.email.toLowerCase());
    usersById.delete(id);
    saveUsers();
    triggerDbSyncSafe();
    logSystemError(
      'info',
      'admin',
      `Deleted customer ${user.email} and ${deletedFiles} file(s)`,
      '/api/admin/customers'
    );
    res.json({ ok: true, deletedFiles });
  });

  app.get('/api/admin/files', requireAdmin, (_req, res) => {
    purgeExpiredFiles();
    const list = Array.from(vaultFiles.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((f) => {
        const owner = usersById.get(f.ownerId);
        return {
          ...serializeFileMeta(f),
          ownerId: f.ownerId,
          ownerEmail: f.ownerEmail,
          ownerName: owner?.name || f.ownerEmail,
        };
      });
    res.json({ files: list });
  });

  app.get('/api/admin/files/:id/download', requireAdmin, (req, res) => {
    purgeExpiredFiles();
    const meta = vaultFiles.get(String(req.params.id));
    if (!meta) {
      res.status(404).json({ error: 'File not found or expired.' });
      return;
    }
    const fp = safeVaultPath(meta.id);
    if (!fp || !fs.existsSync(fp)) {
      deleteVaultFileFromDisk(meta.id);
      saveVaultIndex();
      res.status(404).json({ error: 'File no longer exists on disk.' });
      return;
    }
    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${meta.safeDownloadName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(fp);
  });

  app.delete('/api/admin/files/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const meta = vaultFiles.get(id);
    if (!meta) {
      res.status(404).json({ error: 'File not found or already deleted.' });
      return;
    }
    deleteVaultFileFromDisk(id);
    saveVaultIndex();
    triggerDbSyncSafe();
    logSystemError(
      'info',
      'admin',
      `Manually deleted file "${meta.originalName}" (${meta.ownerEmail})`,
      '/api/admin/files'
    );
    res.json({ ok: true });
  });

  app.post('/api/admin/files/purge', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const mode = req.body?.mode === 'all' ? 'all' : 'expired';
    let deleted = 0;
    if (mode === 'all') {
      const ids = Array.from(vaultFiles.keys());
      for (const id of ids) {
        deleteVaultFileFromDisk(id);
        deleted += 1;
      }
      saveVaultIndex();
      logSystemError('warn', 'admin', `Admin purged ALL ${deleted} customer files`, '/api/admin/files/purge');
    } else {
      deleted = purgeExpiredFiles();
    }
    if (deleted > 0) {
      triggerDbSyncSafe();
    }
    res.json({ deleted });
  });

  app.get('/api/admin/logs', requireAdmin, (_req, res) => {
    res.json({ logs: errorLogs });
  });

  app.delete('/api/admin/logs', requireAdmin, (_req, res) => {
    errorLogs = [];
    saveErrorLogs();
    res.json({ ok: true });
  });

  // --- Admin Auth Methods, Email Providers, Petal Templates & Outbox ---
  app.get('/api/admin/auth-email', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const oauthStatuses = OAUTH_PROVIDER_META.map((meta) => ({
      id: meta.id,
      label: meta.label,
      envVars: [
        { name: meta.clientIdEnv, configured: Boolean((process.env[meta.clientIdEnv] || '').trim()) },
        { name: meta.clientSecretEnv, configured: Boolean((process.env[meta.clientSecretEnv] || '').trim()) },
      ],
      configured: getOAuthCredentials(meta.id).configured,
    }));
    res.json({
      authMethods: authMethodsConfig,
      oauthStatuses,
      emailSettings: emailSettingsConfig,
      emailProviderStatuses: getEmailProviderStatuses(),
      emailTemplates: emailTemplatesConfig,
      outbox: emailOutbox.slice(0, 40),
      callbackUrl: getOAuthRedirectUri(req),
    });
  });

  app.put('/api/admin/auth-methods', requireAdmin, jsonParser, (req, res) => {
    authMethodsConfig = sanitizeAuthMethods(req.body, authMethodsConfig);
    saveAuthEmailConfig();
    scheduleExternalDbSync();
    logSystemError('info', 'admin', 'Updated sign-in methods / active login design', '/api/admin/auth-methods');
    res.json({ authMethods: authMethodsConfig, publicAuthConfig: getPublicAuthConfig() });
  });

  app.put('/api/admin/email/settings', requireAdmin, jsonParser, (req, res) => {
    emailSettingsConfig = sanitizeEmailSettings(req.body, emailSettingsConfig);
    saveAuthEmailConfig();
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Updated email provider to ${emailSettingsConfig.activeProvider}`,
      '/api/admin/email/settings'
    );
    res.json({ emailSettings: emailSettingsConfig });
  });

  app.put('/api/admin/email/templates', requireAdmin, jsonParser, (req, res) => {
    emailTemplatesConfig = sanitizeEmailTemplates(req.body, emailTemplatesConfig);
    saveAuthEmailConfig();
    scheduleExternalDbSync();
    logSystemError('info', 'admin', 'Updated Petal email templates', '/api/admin/email/templates');
    res.json({ emailTemplates: emailTemplatesConfig });
  });

  app.post('/api/admin/email/test', requireAdmin, jsonParser, async (req: AuthenticatedRequest, res) => {
    const to = typeof req.body?.to === 'string' ? req.body.to.trim().toLowerCase() : '';
    const rawTplId = typeof req.body?.templateId === 'string' ? req.body.templateId : 'signin_code';
    const allowed: EmailTemplateId[] = ['signin_code', 'signup_welcome', 'forgot_password', 'password_changed'];
    const tplId: EmailTemplateId = allowed.includes(rawTplId as EmailTemplateId)
      ? (rawTplId as EmailTemplateId)
      : 'signin_code';
    if (!isValidEmail(to)) {
      res.status(400).json({ error: 'Please enter a valid recipient email address.' });
      return;
    }
    const baseTemplate = emailTemplatesConfig[tplId];
    const overrideTpl = req.body?.template ? sanitizeEmailTemplate(req.body.template, baseTemplate) : baseTemplate;
    const entry = await dispatchEmail({
      provider: emailSettingsConfig.activeProvider,
      settings: emailSettingsConfig,
      template: overrideTpl,
      templateId: 'test',
      to,
      vars: {
        name: req.user?.name || 'Admin Preview',
        email: to,
        brandName: siteConfig?.brandName || 'Yadvi Galaxy',
        code: '482915',
        actionUrl: `${getExpectedOrigin(req)}/login`,
        expiresMinutes: authMethodsConfig.otpExpiryMinutes || 15,
      },
      onLog: recordOutboxEntry,
    });
    res.json({
      entry,
      previewHtml: renderPetalEmailHtml(overrideTpl, {
        name: req.user?.name || 'Admin Preview',
        email: to,
        brandName: siteConfig?.brandName || 'Yadvi Galaxy',
        code: '482915',
        actionUrl: `${getExpectedOrigin(req)}/login`,
        expiresMinutes: authMethodsConfig.otpExpiryMinutes || 15,
      }),
    });
  });

  app.get('/api/admin/email/outbox', requireAdmin, (_req, res) => {
    res.json({ outbox: emailOutbox.slice(0, 60) });
  });

  app.delete('/api/admin/email/outbox', requireAdmin, (_req, res) => {
    emailOutbox = [];
    try {
      if (fs.existsSync(EMAIL_OUTBOX_FILE)) fs.unlinkSync(EMAIL_OUTBOX_FILE);
    } catch {
      // ignore
    }
    res.json({ ok: true });
  });

  // --- Shared Hosting PHP + MySQL Bundle Export & Database Sync/Backup ---
  const buildExportContext = (): HostingExportContext => {
    const secretKeysToCheck = [
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'MICROSOFT_CLIENT_ID',
      'GITHUB_CLIENT_ID',
      'SMTP_HOST',
      'SMTP_USER',
      'SMTP_PASS',
      'GMAIL_USER',
      'GMAIL_APP_PASSWORD',
      'OUTLOOK_USER',
      'RESEND_API_KEY',
      'SENDGRID_API_KEY',
      'MAILGUN_API_KEY',
      'BREVO_API_KEY',
      'POSTMARK_SERVER_TOKEN',
      'DB_PASS',
      'PG_PASSWORD',
    ];
    const configuredSecretNames = secretKeysToCheck.filter((k) =>
      Boolean((process.env[k] || '').trim())
    );
    const oauthConfiguredCount = OAUTH_PROVIDER_META.filter(
      (m) => getOAuthCredentials(m.id).configured
    ).length;

    const eco = loadEcommerceStore(DATA_DIR);
    const customers = Array.from(usersById.values()).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: getUserRole(u),
      phone: u.phone || '',
      company: u.company || '',
      notes: u.notes || '',
      jobTitle: u.jobTitle || '',
      website: u.website || '',
      address: u.address || '',
      city: u.city || '',
      state: u.state || '',
      country: u.country || '',
      postalCode: u.postalCode || '',
      taxId: u.taxId || '',
      bio: u.bio || '',
      avatarUrl: u.avatarUrl || '',
      customFields: u.customFields || {},
      createdAt: u.createdAt,
      updatedAt: u.updatedAt || u.createdAt,
    }));
    const fullDbUsers = Array.from(usersById.values()).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: getUserRole(u),
      phone: u.phone || '',
      company: u.company || '',
      notes: u.notes || '',
      jobTitle: u.jobTitle || '',
      website: u.website || '',
      address: u.address || '',
      city: u.city || '',
      state: u.state || '',
      country: u.country || '',
      postalCode: u.postalCode || '',
      taxId: u.taxId || '',
      bio: u.bio || '',
      avatarUrl: u.avatarUrl || '',
      customFields: u.customFields || {},
      passwordSalt: u.passwordSalt,
      passwordHash: u.passwordHash,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt || u.createdAt,
    }));
    const MAX_VAULT_DB_BYTES = 12 * 1024 * 1024;
    const nowForVault = Date.now();
    const vaultFilesForDb = Array.from(vaultFiles.values())
      .filter((meta) => meta.expiresAt > nowForVault)
      .map((meta) => {
        let fileBase64: string | undefined;
        try {
          const fp = safeVaultPath(meta.id);
          if (fp && fs.existsSync(fp)) {
            const stat = fs.statSync(fp);
            if (stat.size <= MAX_VAULT_DB_BYTES) {
              fileBase64 = fs.readFileSync(fp).toString('base64');
            }
          }
        } catch {
          fileBase64 = undefined;
        }
        return {
          id: meta.id,
          ownerId: meta.ownerId,
          ownerEmail: meta.ownerEmail,
          originalName: meta.originalName,
          safeDownloadName: meta.safeDownloadName,
          mimeType: meta.mimeType,
          size: meta.size,
          tool: meta.tool,
          createdAt: meta.createdAt,
          expiresAt: meta.expiresAt,
          shareNonce: meta.shareNonce,
          shareActive: meta.shareActive,
          fileBase64,
        };
      });
    const forumDataSnapshot = forumService.exportForDbSync();
    let backups: ReturnType<typeof listBackupSnapshots> = [];
    try {
      backups = listBackupSnapshots(DATA_DIR);
    } catch {
      backups = [];
    }
    const syncStoreSnapshot = loadDbSyncStore(DATA_DIR);
    const failoverSnapshot = loadFailoverStore(DATA_DIR);
    const analyticsSnapshot = loadAnalyticsEvents(DATA_DIR);
    const safeTargetsMeta = syncStoreSnapshot.targets.map((t) => ({
      id: t.id,
      label: t.label,
      engine: t.engine,
      enabled: Boolean(t.enabled),
      autoSync: Boolean(t.autoSync),
      intervalMinutes: t.intervalMinutes ?? null,
      host: t.host || '',
      port: Number(t.port) || 0,
      database: t.database || '',
      user: t.user || '',
      ssl: Boolean(t.ssl),
      localFolder: t.localFolder,
      formats: Array.isArray(t.formats) ? t.formats : undefined,
      builtIn: Boolean(t.builtIn),
      lastSyncAt: t.lastSyncAt ?? null,
      lastSyncOk: t.lastSyncOk ?? null,
      lastSyncMessage: t.lastSyncMessage || '',
      createdAt: Number(t.createdAt) || 0,
    }));

    return {
      rootDir: ROOT_DIR,
      dataDir: DATA_DIR,
      siteConfig,
      customers,
      authEmailSummary: {
        activeEmailProvider: emailSettingsConfig.activeProvider,
        emailPasswordEnabled: authMethodsConfig.emailPasswordEnabled,
        registrationEnabled: authMethodsConfig.registrationEnabled,
        forgotPasswordEnabled: authMethodsConfig.forgotPasswordEnabled,
        magicLinkOtpEnabled: authMethodsConfig.magicLinkOtpEnabled,
        loginDesignId: authMethodsConfig.loginDesignId,
        oauthConfiguredCount,
      },
      configuredSecretNames,
      fullDbData: {
        siteConfig,
        defaultHeaderMenu: DEFAULT_HEADER_MENU,
        users: fullDbUsers,
        vaultSyncComplete: externalDbBootRestoreDone,
        vaultFiles: vaultFilesForDb,
        forumData: forumDataSnapshot,
        cmsItems: Array.from(cmsItems.values()).map((it) => ({
          id: it.id,
          type: it.type,
          status: it.status,
          slug: it.slug,
          title: it.title,
          excerpt: it.excerpt,
          contentHtml: it.contentHtml,
          featuredImage: it.featuredImage,
          videoUrl: it.videoUrl,
          category: it.category,
          tags: it.tags,
          author: it.author,
          seoTitle: it.seoTitle,
          seoDescription: it.seoDescription,
          showInFooter: it.showInFooter,
          createdAt: it.createdAt,
          publishedAt: it.publishedAt,
          updatedAt: it.updatedAt,
        })),
        ecommerce: {
          rules: {
            ...eco.rules,
            ...(eco.fxSync ? { fxSync: eco.fxSync } : {}),
          } as unknown as Record<string, any>,
          plans: eco.plans as unknown as Array<Record<string, any>>,
          products: eco.products as unknown as Array<Record<string, any>>,
          currencies: eco.currencies as unknown as Array<Record<string, any>>,
          orders: eco.orders as unknown as Array<Record<string, any>>,
          entitlements: eco.entitlements as unknown as Record<string, any>,
        },
        emailSettings: {
          activeProvider: emailSettingsConfig.activeProvider,
          fromName: emailSettingsConfig.fromName,
          fromEmail: emailSettingsConfig.fromEmail,
          replyTo: emailSettingsConfig.replyTo,
          smtpHost: emailSettingsConfig.smtpHost,
          smtpPort: emailSettingsConfig.smtpPort,
          smtpSecure: emailSettingsConfig.smtpSecure,
          mailgunDomain: emailSettingsConfig.mailgunDomain,
          mailgunRegion: emailSettingsConfig.mailgunRegion,
          updatedAt: emailSettingsConfig.updatedAt,
        },
        emailTemplates: emailTemplatesConfig as unknown as Record<string, { id: string; [key: string]: any }>,
        authMethods: {
          emailPasswordEnabled: authMethodsConfig.emailPasswordEnabled,
          registrationEnabled: authMethodsConfig.registrationEnabled,
          forgotPasswordEnabled: authMethodsConfig.forgotPasswordEnabled,
          magicLinkOtpEnabled: authMethodsConfig.magicLinkOtpEnabled,
          loginDesignId: authMethodsConfig.loginDesignId,
          oauthProviders: authMethodsConfig.oauthProviders as unknown as Array<Record<string, any>>,
          updatedAt: authMethodsConfig.updatedAt,
        },
        errorLogs: errorLogs.slice(0, 100).map((lg) => ({
          id: lg.id,
          level: lg.level,
          source: lg.source,
          path: lg.path,
          message: lg.message,
          timestamp: lg.timestamp,
        })),
        backupSyncComplete: externalDbBootRestoreDone,
        backupSnapshots: backups.map((b) => {
          let snapshotJson: string | undefined;
          try {
            const fullSnap = loadBackupSnapshot(DATA_DIR, b.id);
            if (fullSnap && fullSnap.tables) {
              const sanitizedSnap = {
                ...fullSnap,
                tables: sanitizeTablesForExport(fullSnap.tables),
              };
              const serialized = JSON.stringify(sanitizedSnap);
              if (Buffer.byteLength(serialized, 'utf8') <= 12 * 1024 * 1024) {
                snapshotJson = serialized;
              }
            }
          } catch {
            snapshotJson = undefined;
          }
          return {
            id: b.id,
            reason: b.reason,
            label: b.label,
            sizeBytes: b.sizeBytes,
            createdAt: b.createdAt,
            expiresAt: b.expiresAt,
            tableCounts: b.tableCounts,
            snapshotJson,
          };
        }),
        dbSyncSettings: {
          enabled: Boolean(syncStoreSnapshot.schedule.enabled),
          defaultIntervalMinutes: syncStoreSnapshot.schedule.defaultIntervalMinutes,
          dailyTimes: syncStoreSnapshot.schedule.dailyTimes,
          sourceTargetId: syncStoreSnapshot.schedule.sourceTargetId,
          targetsMeta: safeTargetsMeta,
          history: syncStoreSnapshot.history,
          lastBackupAt: syncStoreSnapshot.lastBackupAt ?? null,
          lastSyncAt: syncStoreSnapshot.lastSyncAt ?? null,
          lastSyncSummary: syncStoreSnapshot.lastSyncSummary || '',
          lastScheduledRunAt: syncStoreSnapshot.schedule.lastScheduledRunAt ?? null,
          lastDailySlotKey: syncStoreSnapshot.schedule.lastDailySlotKey || '',
          updatedAt: syncStoreSnapshot.updatedAt || syncStoreSnapshot.lastSyncAt || 0,
        },
        failoverSettings: {
          enabled: Boolean(failoverSnapshot.enabled),
          primaryTargetId: failoverSnapshot.primaryTargetId,
          activeTargetId: failoverSnapshot.activeTargetId,
          standbyOrder: failoverSnapshot.standbyOrder,
          failureThreshold: failoverSnapshot.failureThreshold,
          autoFailback: Boolean(failoverSnapshot.autoFailback),
          checkIntervalSeconds: failoverSnapshot.checkIntervalSeconds,
          lastAutoBackupAt: failoverSnapshot.lastAutoBackupAt ?? null,
          health: failoverSnapshot.health || {},
          events: failoverSnapshot.events || [],
          updatedAt: failoverSnapshot.updatedAt || 0,
        },
        analyticsEvents: analyticsSnapshot,
      },
    };
  };

  const startupEnvCfg = getEnvDbConfig();
  let externalDbBootRestoreDone =
    startupEnvCfg.preferredEngine !== 'mysql' && startupEnvCfg.preferredEngine !== 'postgresql';
  let externalSyncDebounce: ReturnType<typeof setTimeout> | null = null;
  const scheduleExternalDbSync = (targetIds?: string[]) => {
    if (!externalDbBootRestoreDone) return;
    if (externalSyncDebounce) {
      clearTimeout(externalSyncDebounce);
    }
    externalSyncDebounce = setTimeout(async () => {
      externalSyncDebounce = null;
      if (dbSyncInFlight || !externalDbBootRestoreDone) return;
      try {
        const store = loadDbSyncStore(DATA_DIR);
        const externalTargets = store.targets.filter(
          (t) =>
            t.engine !== 'nodejs' &&
            t.enabled &&
            t.host &&
            t.database &&
            t.user &&
            (!targetIds || targetIds.includes(t.id))
        );
        if (externalTargets.length === 0) return;
        dbSyncInFlight = true;
        await runMultiTargetSync({
          store,
          ctx: buildExportContext(),
          sourceTargetId: 'local',
          targetIds: externalTargets.map((t) => t.id),
          trigger: 'manual',
        });
      } catch (err: any) {
        console.warn(`[DB Auto-Sync] Background mirror warning: ${err?.message || err}`);
      } finally {
        dbSyncInFlight = false;
      }
    }, 2000);
    externalSyncDebounce.unref?.();
  };
  triggerDbSyncSafe = () => scheduleExternalDbSync();

  const flushExternalDbSyncNow = async (
    targetIds?: string[]
  ): Promise<{ synced: boolean; summary?: string; error?: string }> => {
    if (!externalDbBootRestoreDone) {
      return { synced: false, error: 'Database startup restore still in progress.' };
    }
    if (externalSyncDebounce) {
      clearTimeout(externalSyncDebounce);
      externalSyncDebounce = null;
    }
    const store = loadDbSyncStore(DATA_DIR);
    const externalTargets = store.targets.filter(
      (t) =>
        t.engine !== 'nodejs' &&
        t.enabled &&
        t.host &&
        t.database &&
        t.user &&
        (!targetIds || targetIds.includes(t.id))
    );
    if (externalTargets.length === 0) {
      return { synced: false };
    }
    if (dbSyncInFlight) {
      scheduleExternalDbSync(targetIds);
      return { synced: false, error: 'Sync already running; follow-up sync queued.' };
    }
    dbSyncInFlight = true;
    try {
      const outcome = await runMultiTargetSync({
        store,
        ctx: buildExportContext(),
        sourceTargetId: 'local',
        targetIds: externalTargets.map((t) => t.id),
        trigger: 'manual',
      });
      const okTargets = outcome.results.filter((r) => r.ok);
      const failedTargets = outcome.results.filter((r) => !r.ok);
      if (failedTargets.length > 0 && okTargets.length === 0) {
        return {
          synced: false,
          error: failedTargets.map((f) => `${f.label}: ${f.message || 'failed'}`).join('; '),
        };
      }
      return {
        synced: okTargets.length > 0,
        summary: `Saved to ${okTargets.map((t) => t.label).join(', ')}`,
        ...(failedTargets.length > 0
          ? { error: failedTargets.map((f) => `${f.label}: ${f.message || 'failed'}`).join('; ') }
          : {}),
      };
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.warn(`[DB Immediate Sync] Warning: ${msg}`);
      return { synced: false, error: msg };
    } finally {
      dbSyncInFlight = false;
    }
  };

  app.get('/api/admin/php-bundle', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const files = buildPhpBundleFiles(buildExportContext());
    res.json({ files });
  });

  app.get('/api/admin/download-bundle', requireAdmin, async (_req, res) => {
    try {
      const zipBuffer = await buildCompleteZipBuffer(buildExportContext());
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="php-website-with-db.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(zipBuffer);
    } catch (err) {
      logSystemError(
        'error',
        'admin',
        `ZIP bundle export failed: ${err instanceof Error ? err.message : 'unknown'}`,
        '/api/admin/download-bundle'
      );
      res.status(500).json({ error: 'Could not generate PHP + MySQL ZIP bundle.' });
    }
  });

  app.get('/api/admin/config-manual.pdf', requireAdmin, async (_req, res) => {
    try {
      const pdfBytes = await generateConfigurationManualPdf(buildExportContext());
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="Configuration-Manual.pdf"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(Buffer.from(pdfBytes));
    } catch (err) {
      res.status(500).json({ error: 'Could not generate PDF manual.' });
    }
  });

  let dbSyncInFlight = false;
  let envDbStartupStatus: {
    checkedAt: number;
    engine: 'mysql' | 'postgresql';
    ok: boolean;
    message: string;
    latencyMs: number;
    hints?: string[];
  } | null = null;

  const resolveActiveDbTarget = (
    syncStore = loadDbSyncStore(DATA_DIR),
    fo = loadFailoverStore(DATA_DIR)
  ) => {
    const envCfg = getEnvDbConfig();
    if (fo.activeTargetId && fo.activeTargetId !== 'local') {
      const explicit = syncStore.targets.find((t) => t.id === fo.activeTargetId);
      if (explicit) return explicit;
    }
    if (envCfg.preferredEngine === 'mysql') {
      const my = syncStore.targets.find((t) => t.engine === 'mysql' && t.enabled) || syncStore.targets.find((t) => t.engine === 'mysql');
      if (my) return my;
    }
    if (envCfg.preferredEngine === 'postgresql') {
      const pgTarget = syncStore.targets.find((t) => t.engine === 'postgresql' && t.enabled) || syncStore.targets.find((t) => t.engine === 'postgresql');
      if (pgTarget) return pgTarget;
    }
    return syncStore.targets.find((t) => t.id === fo.activeTargetId) || syncStore.targets[0];
  };

  const buildDbSyncStatusPayload = (store = loadDbSyncStore(DATA_DIR)) => {
    const activeTarget = resolveActiveDbTarget(store);
    const activeEngine = activeTarget?.engine || 'nodejs';
    const activeLabel =
      activeEngine === 'mysql'
        ? activeTarget?.label || 'MySQL / MariaDB'
        : activeEngine === 'postgresql'
          ? activeTarget?.label || 'PostgreSQL'
          : 'Primary Node.js Store (JSON / CSV / SQL)';
    return {
      activeEngine,
      activeLabel,
      targets: store.targets.map(toPublicDbSyncTarget),
      schedule: {
        ...store.schedule,
        nextRunAt: computeNextScheduledRunAt(store),
        serverClock: getServerClockLabel(),
        serverTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      },
      history: store.history,
      isSyncing: dbSyncInFlight,
      lastBackupAt: store.lastBackupAt,
      lastSyncAt: store.lastSyncAt,
      lastSyncSummary: store.lastSyncSummary,
      hasLocalBackup: fs.existsSync(path.resolve(DATA_DIR, 'backups', 'latest_settings_backup.json')),
    };
  };

  // Server-side automatic multi-DB sync scheduler (checks every 30s)
  const dbScheduleTimer = setInterval(async () => {
    if (!externalDbBootRestoreDone || dbSyncInFlight) return;
    try {
      const store = loadDbSyncStore(DATA_DIR);
      const due = evaluateDueScheduledSync(store, new Date());
      if (!due) return;
      dbSyncInFlight = true;
      if (due.trigger === 'daily-time' && due.slotKey) {
        store.schedule.lastDailySlotKey = due.slotKey;
      }
      if (due.trigger === 'interval' || due.trigger === 'daily-time') {
        store.schedule.lastScheduledRunAt = Date.now();
      }
      saveDbSyncStore(DATA_DIR, store);
      await runMultiTargetSync({
        store,
        ctx: buildExportContext(),
        sourceTargetId: store.schedule.sourceTargetId,
        targetIds: due.targetIds,
        trigger: due.trigger,
      });
      scheduleExternalDbSync();
      logSystemError('info', 'admin', `Auto-sync (${due.trigger}): ${store.lastSyncSummary}`, 'scheduler');
    } catch (err) {
      logSystemError(
        'error',
        'admin',
        `Auto-sync error: ${err instanceof Error ? err.message.slice(0, 140) : 'unknown'}`,
        'scheduler'
      );
    } finally {
      dbSyncInFlight = false;
    }
  }, 30_000);
  dbScheduleTimer.unref();

  app.get('/api/admin/db-sync/status', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildDbSyncStatusPayload());
  });

  app.post('/api/admin/db-sync/targets', requireAdmin, jsonParser, (req, res) => {
    const store = loadDbSyncStore(DATA_DIR);
    if (!canAddDbTarget(store)) {
      res.status(400).json({ error: 'Maximum of 25 sync database targets reached. Delete one before adding another.' });
      return;
    }
    const created = normalizeDbSyncTarget({
      ...(req.body || {}),
      id: undefined,
      builtIn: false,
      createdAt: Date.now(),
    });
    if (created.engine !== 'nodejs' && (!created.host || !created.database || !created.user)) {
      res.status(400).json({ error: 'Host, database name, and username are required for MySQL/PostgreSQL targets.' });
      return;
    }
    store.targets.push(created);
    saveDbSyncStore(DATA_DIR, store);
    scheduleExternalDbSync();
    logSystemError('info', 'admin', `Added ${created.engine} sync DB: ${created.label}`, '/api/admin/db-sync/targets');
    res.status(201).json({
      target: toPublicDbSyncTarget(created),
      status: buildDbSyncStatusPayload(store),
    });
  });

  app.put('/api/admin/db-sync/targets/:id', requireAdmin, jsonParser, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const store = loadDbSyncStore(DATA_DIR);
    const idx = store.targets.findIndex((t) => t.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Sync database target not found.' });
      return;
    }
    const existing = store.targets[idx];
    const updated = normalizeDbSyncTarget({ ...(req.body || {}), id: existing.id, engine: existing.engine }, existing);
    if (updated.engine !== 'nodejs' && (!updated.host || !updated.database || !updated.user)) {
      res.status(400).json({ error: 'Host, database name, and username are required.' });
      return;
    }
    store.targets[idx] = updated;
    saveDbSyncStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json({
      target: toPublicDbSyncTarget(updated),
      status: buildDbSyncStatusPayload(store),
    });
  });

  app.delete('/api/admin/db-sync/targets/:id', requireAdmin, (req, res) => {
    const targetId = String(req.params.id || '').trim();
    const store = loadDbSyncStore(DATA_DIR);
    const target = store.targets.find((t) => t.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Sync database target not found.' });
      return;
    }
    if (target.builtIn) {
      res.status(400).json({ error: 'The built-in Primary Node.js Store cannot be deleted (you can pause it instead).' });
      return;
    }
    store.targets = store.targets.filter((t) => t.id !== targetId);
    if (store.schedule.sourceTargetId === targetId) {
      store.schedule.sourceTargetId = 'local';
    }
    saveDbSyncStore(DATA_DIR, store);
    scheduleExternalDbSync();
    logSystemError('info', 'admin', `Deleted ${target.engine} sync DB: ${target.label}`, `/api/admin/db-sync/targets/${targetId}`);
    res.json({ ok: true, status: buildDbSyncStatusPayload(store) });
  });

  app.put('/api/admin/db-sync/schedule', requireAdmin, jsonParser, (req, res) => {
    const store = loadDbSyncStore(DATA_DIR);
    if (req.body?.enabled !== undefined) {
      store.schedule.enabled = Boolean(req.body.enabled);
    }
    if (req.body?.defaultIntervalMinutes !== undefined) {
      store.schedule.defaultIntervalMinutes = Math.max(
        1,
        Math.min(1440, Math.round(Number(req.body.defaultIntervalMinutes) || 15))
      );
    }
    if (req.body?.dailyTimes !== undefined) {
      store.schedule.dailyTimes = sanitizeDailyTimes(req.body.dailyTimes);
    }
    if (typeof req.body?.sourceTargetId === 'string') {
      const cand = req.body.sourceTargetId.trim();
      store.schedule.sourceTargetId =
        cand === 'local' || store.targets.some((t) => t.id === cand) ? cand : 'local';
    }
    saveDbSyncStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json({ status: buildDbSyncStatusPayload(store) });
  });

  app.post('/api/admin/db-sync/test', requireAdmin, jsonParser, async (req, res) => {
    const store = loadDbSyncStore(DATA_DIR);
    const saved =
      typeof req.body?.targetId === 'string'
        ? store.targets.find((t) => t.id === req.body.targetId.trim())
        : undefined;
    const candidate = normalizeDbSyncTarget(req.body || saved || {}, saved);
    const result = await testDbSyncTarget(candidate, DATA_DIR);
    res.json(result);
  });

  app.post('/api/admin/db-sync/run', requireAdmin, jsonParser, async (req, res) => {
    if (dbSyncInFlight) {
      res.status(409).json({ error: 'Another database sync is currently running. Please wait a moment.' });
      return;
    }
    const store = loadDbSyncStore(DATA_DIR);
    const sourceTargetId =
      typeof req.body?.sourceTargetId === 'string' && req.body.sourceTargetId.trim()
        ? req.body.sourceTargetId.trim()
        : store.schedule.sourceTargetId || 'local';
    const targetIds = Array.isArray(req.body?.targetIds)
      ? req.body.targetIds.filter((x: unknown): x is string => typeof x === 'string')
      : undefined;

    dbSyncInFlight = true;
    try {
      // Always create a verified local backup snapshot FIRST before running database sync
      let safetyBackup: ReturnType<typeof createBackupSnapshot> | null = null;
      let backupWarning: string | null = null;
      try {
        safetyBackup = createBackupSnapshot(
          DATA_DIR,
          collectLiveBackupTables(),
          'manual',
          `Pre-Sync Automatic Backup (${new Date().toLocaleString()})`
        );
      } catch (bkErr: any) {
        backupWarning = `Pre-sync backup file skipped (${bkErr?.message || 'permission error'}), continuing to database sync.`;
        console.warn(`[Backup] ${backupWarning}`);
        logSystemError('warn', 'server', backupWarning, '/api/admin/db-sync/run');
      }

      const out = await runMultiTargetSync({
        store,
        ctx: buildExportContext(),
        sourceTargetId,
        targetIds,
        trigger: 'manual',
      });
      scheduleExternalDbSync();
      logSystemError(
        'info',
        'admin',
        `Created pre-sync backup${safetyBackup ? ` (${safetyBackup.id})` : ' (skipped)'} and ran cross-DB sync: ${store.lastSyncSummary}`,
        '/api/admin/db-sync/run'
      );
      res.json({
        ...out,
        safetyBackup,
        backupWarning,
        status: buildDbSyncStatusPayload(store),
      });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Database sync failed.', '/api/admin/db-sync/run');
      res.status(500).json({ error: err?.message || 'Database sync failed.' });
    } finally {
      dbSyncInFlight = false;
    }
  });

  app.delete('/api/admin/db-sync/history', requireAdmin, (_req, res) => {
    const store = loadDbSyncStore(DATA_DIR);
    store.history = [];
    saveDbSyncStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json({ ok: true, status: buildDbSyncStatusPayload(store) });
  });

  app.post('/api/admin/db-sync/restore', requireAdmin, (_req, res) => {
    const backupFile = path.resolve(DATA_DIR, 'backups', 'latest_settings_backup.json');
    if (!fs.existsSync(backupFile)) {
      res.status(404).json({ error: 'No local JSON backup found yet. Run a sync/backup first.' });
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
      if (parsed?.siteConfig && typeof parsed.siteConfig === 'object') {
        siteConfig = mergeAndSanitizeSiteConfig(parsed.siteConfig, siteConfig);
        saveSiteConfig();
      }
      logSystemError('info', 'admin', 'Restored site settings from latest_settings_backup.json', '/api/admin/db-sync/restore');
      res.json({ ok: true, config: siteConfig, restoredAt: Date.now() });
    } catch {
      res.status(500).json({ error: 'Backup file could not be parsed.' });
    }
  });

  // --- 30-Day Rotating Backup Store, Granular Restore & Auto-Failover Recovery Sync ---
  const collectLiveBackupTables = (): Record<BackupTableKey, any> => {
    const eco = loadEcommerceStore(DATA_DIR);
    return {
      siteConfig,
      users: Array.from(usersById.values()),
      cmsItems: Array.from(cmsItems.values()),
      ecommerce_rules: eco.rules,
      ecommerce_plans: eco.plans,
      ecommerce_products: eco.products,
      ecommerce_orders: eco.orders,
      ecommerce_entitlements: Object.values(eco.entitlements),
      ecommerce_currencies: eco.currencies,
      errorLogs: errorLogs.slice(0, 500),
    };
  };

  const applyRestoredTableToLive = (tableKey: BackupTableKey, nextVal: any) => {
    if (tableKey === 'siteConfig') {
      siteConfig = mergeAndSanitizeSiteConfig(nextVal, siteConfig);
      saveSiteConfig();
      return;
    }
    if (tableKey === 'users' && Array.isArray(nextVal)) {
      const prevById = new Map(usersById);
      const prevByEmail = new Map(usersByEmail);
      usersById.clear();
      usersByEmail.clear();
      for (const u of nextVal) {
        if (u && typeof u.id === 'string' && typeof u.email === 'string') {
          const emailKey = u.email.toLowerCase();
          const prev = prevById.get(u.id) || prevByEmail.get(emailKey);
          const mergedUser: StoredUser = {
            ...u,
            email: emailKey,
            passwordSalt: u.passwordSalt || prev?.passwordSalt || '',
            passwordHash: u.passwordHash || prev?.passwordHash || '',
          };
          usersById.set(mergedUser.id, mergedUser);
          usersByEmail.set(emailKey, mergedUser);
        }
      }
      saveUsers();
      return;
    }
    if (tableKey === 'cmsItems' && Array.isArray(nextVal)) {
      cmsItems.clear();
      for (const it of nextVal) {
        if (it && typeof it.id === 'string' && typeof it.slug === 'string') {
          cmsItems.set(it.id, it);
        }
      }
      saveCmsContent();
      return;
    }
    if (tableKey === 'errorLogs' && Array.isArray(nextVal)) {
      errorLogs = nextVal.slice(0, 500);
      saveErrorLogs();
      return;
    }
    const eco = loadEcommerceStore(DATA_DIR);
    if (tableKey === 'ecommerce_rules' && nextVal && typeof nextVal === 'object') {
      eco.rules = sanitizeRules(nextVal, eco.rules);
    } else if (tableKey === 'ecommerce_plans' && Array.isArray(nextVal)) {
      eco.plans = nextVal.map((p: any) => sanitizePlan(p));
    } else if (tableKey === 'ecommerce_products' && Array.isArray(nextVal)) {
      eco.products = nextVal.map((p: any) => sanitizeProduct(p));
    } else if (tableKey === 'ecommerce_orders' && Array.isArray(nextVal)) {
      eco.orders = nextVal.slice(0, 1000);
    } else if (tableKey === 'ecommerce_entitlements' && Array.isArray(nextVal)) {
      const map: Record<string, any> = {};
      for (const ent of nextVal) {
        if (ent && typeof ent.key === 'string') map[ent.key] = ent;
      }
      eco.entitlements = map;
    } else if (tableKey === 'ecommerce_currencies' && Array.isArray(nextVal)) {
      eco.currencies = sanitizeCurrencies(nextVal, eco.rules.currencyCode);
    }
    saveEcommerceStore(DATA_DIR, eco);
  };

  app.get('/api/admin/backups', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const fo = loadFailoverStore(DATA_DIR);
    const liveTables = collectLiveBackupTables();
    const currentCounts: Record<string, number> = {};
    for (const def of BACKUP_TABLES) {
      const v = liveTables[def.key];
      currentCounts[def.key] = def.kind === 'array' ? (Array.isArray(v) ? v.length : 0) : Object.keys(v || {}).length;
    }
    res.json({
      retentionDays: BACKUP_RETENTION_DAYS,
      lastAutoBackupAt: fo.lastAutoBackupAt,
      tables: BACKUP_TABLES.map((t) => ({ ...t, currentCount: currentCounts[t.key] || 0 })),
      backups: listBackupSnapshots(DATA_DIR),
    });
  });

  app.post('/api/admin/backups/create', requireAdmin, jsonParser, (req, res) => {
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : undefined;
    const summary = createBackupSnapshot(DATA_DIR, collectLiveBackupTables(), 'manual', label);
    scheduleExternalDbSync();
    logSystemError('info', 'admin', `Created 30-day backup snapshot ${summary.id}`, '/api/admin/backups/create');
    res.status(201).json({ summary, backups: listBackupSnapshots(DATA_DIR) });
  });

  // --- Database Hub Live Overview & Pre-Upgrade Safe Sync ---
  const buildDbHubOverview = () => {
    const syncStore = loadDbSyncStore(DATA_DIR);
    const fo = loadFailoverStore(DATA_DIR);
    const eco = loadEcommerceStore(DATA_DIR);
    const envCfg = getEnvDbConfig();
    let backups: ReturnType<typeof listBackupSnapshots> = [];
    try {
      backups = listBackupSnapshots(DATA_DIR);
    } catch {
      backups = [];
    }
    let dataFootprint = { bytes: 0, fileCount: 0 };
    let vaultFootprint = { bytes: 0, fileCount: 0 };
    try {
      dataFootprint = computeDirectoryFootprint(DATA_DIR);
    } catch {
      // ignore read permission errors
    }
    try {
      vaultFootprint = computeDirectoryFootprint(VAULT_DIR);
    } catch {
      // ignore read permission errors
    }
    const activeTarget = resolveActiveDbTarget(syncStore, fo);
    const cmsArr = Array.from(cmsItems.values());

    return {
      activeTargetId: activeTarget?.id || 'local',
      activeEngine: activeTarget?.engine || 'nodejs',
      activeTargetLabel: activeTarget?.label || 'Local Node.js Store',
      activeHost: activeTarget?.engine === 'nodejs' ? 'Local Persistent Store' : `${activeTarget?.host || ''}:${activeTarget?.port || ''}`,
      activeDatabase: activeTarget?.database || 'data/',
      localMirrorEnabled: Boolean(syncStore.schedule?.enabled),
      lastMirroredAt: syncStore.lastSyncAt || fo.lastAutoBackupAt || null,
      lastAutoBackupAt: fo.lastAutoBackupAt || null,
      backupCount: backups.length,
      retentionDays: BACKUP_RETENTION_DAYS,
      dbBytes: dataFootprint.bytes,
      vaultBytes: vaultFootprint.bytes,
      totalBytes: dataFootprint.bytes + vaultFootprint.bytes,
      counts: {
        users: usersById.size,
        products: eco.products.length,
        orders: eco.orders.length,
        plans: eco.plans.length,
        currencies: eco.currencies.length,
        pages: cmsArr.filter((c) => c.type === 'page').length,
        posts: cmsArr.filter((c) => c.type === 'post').length,
      },
      externalDataDir: Boolean(process.env.YADVI_DATA_DIR),
      externalVaultDir: Boolean(process.env.YADVI_VAULT_DIR),
      dataDirLabel: dataResolved.fallbackUsed ? DATA_DIR : (process.env.YADVI_DATA_DIR ? process.env.YADVI_DATA_DIR : './data'),
      dataDirWritable,
      vaultDirWritable,
      storageWarning: storagePermissionWarning || null,
      vaultDirLabel: vaultResolved.fallbackUsed ? VAULT_DIR : (process.env.YADVI_VAULT_DIR ? process.env.YADVI_VAULT_DIR : './tmp_vault'),
      vaultFileCount: vaultFootprint.fileCount,
      failoverEnabled: Boolean(fo.enabled),
      enabledExternalTargets: syncStore.targets.filter((t) => t.enabled && !t.builtIn).length,
      envDetected: {
        dbClient: envCfg.dbClient,
        preferredEngine: envCfg.preferredEngine,
        mysqlConfigured: envCfg.mysql.configured,
        mysqlHost: envCfg.mysql.host,
        mysqlPort: envCfg.mysql.port,
        mysqlDatabase: envCfg.mysql.database,
        mysqlUser: envCfg.mysql.user,
        mysqlSsl: envCfg.mysql.ssl,
        mysqlHasPassword: envCfg.mysql.hasPassword,
        postgresConfigured: envCfg.postgres.configured,
        postgresHost: envCfg.postgres.host,
        postgresPort: envCfg.postgres.port,
        postgresDatabase: envCfg.postgres.database,
        postgresUser: envCfg.postgres.user,
        postgresSsl: envCfg.postgres.ssl,
        postgresHasPassword: envCfg.postgres.hasPassword,
      },
      envStartupStatus: envDbStartupStatus,
      dbStatus: buildDbSyncStatusPayload(syncStore),
    };
  };

  app.get('/api/admin/db-hub/overview', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildDbHubOverview());
  });

  app.post('/api/admin/storage/repair', requireAdmin, (_req, res) => {
    const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
    const gid = typeof process.getgid === 'function' ? process.getgid() : uid;

    // Attempt safe permission repair on owned dirs/subdirs
    for (const target of [
      dataResolved.primary,
      path.resolve(dataResolved.primary, 'backups'),
      path.resolve(dataResolved.primary, 'backups', 'archive'),
      vaultResolved.primary,
      DATA_DIR,
      path.resolve(DATA_DIR, 'backups'),
      path.resolve(DATA_DIR, 'backups', 'archive'),
      VAULT_DIR,
    ]) {
      tryChmodWritable(target);
    }

    const primaryDataOk = isDirWritable(dataResolved.primary, ['backups', 'backups/archive']);
    const primaryVaultOk = isDirWritable(vaultResolved.primary);
    const activeDataOk = isDirWritable(DATA_DIR, ['backups', 'backups/archive']);
    const activeVaultOk = isDirWritable(VAULT_DIR);

    // If the primary host folder became writable again after a host chown, clear fallback warning
    // once files are also synced back (never overwrite newer existing files in primary).
    if (primaryDataOk && dataResolved.fallbackUsed) {
      copyJsonTreeSafe(DATA_DIR, dataResolved.primary);
      dataResolved.fallbackUsed = false;
    }
    if (primaryVaultOk && vaultResolved.fallbackUsed) {
      vaultResolved.fallbackUsed = false;
    }

    dataDirWritable = primaryDataOk;
    vaultDirWritable = primaryVaultOk;
    rebuildStoragePermissionWarning();

    const fixed = primaryDataOk && primaryVaultOk;
    res.json({
      ok: fixed,
      primaryDataOk,
      primaryVaultOk,
      activeDataOk,
      activeVaultOk,
      uid,
      gid,
      message: fixed
        ? 'All data and upload folders are writable. Restart the server once to switch active handles directly to the primary mount.'
        : `Host folder still read-only for UID ${uid}:${gid}. Rebuild/restart the container with the updated image or run chown -R ${uid}:${gid} on the host mount.`,
      overview: buildDbHubOverview(),
    });
  });

  app.post('/api/admin/db-hub/safe-upgrade-sync', requireAdmin, async (_req, res) => {
    try {
      let safetyBackup: ReturnType<typeof createBackupSnapshot> | null = null;
      let backupWarning: string | null = null;
      try {
        safetyBackup = createBackupSnapshot(
          DATA_DIR,
          collectLiveBackupTables(),
          'pre_upgrade',
          `Pre-Upgrade Safe Backup (${new Date().toLocaleDateString()})`
        );
      } catch (bkErr: any) {
        backupWarning = `Local backup file skipped (${bkErr?.message || 'permission error'}), continuing directly to database sync.`;
        console.warn(`[Backup] ${backupWarning}`);
        logSystemError('warn', 'server', backupWarning, '/api/admin/db-hub/safe-upgrade-sync');
      }

      const syncStore = loadDbSyncStore(DATA_DIR);
      const targetIds = syncStore.targets.filter((t) => t.enabled).map((t) => t.id);
      const syncOutcome = targetIds.length
        ? await runMultiTargetSync({
            store: syncStore,
            ctx: buildExportContext(),
            sourceTargetId: syncStore.schedule.sourceTargetId || 'local',
            targetIds,
            trigger: 'manual',
          })
        : { sourceLabel: 'local', results: [] };
      const results = syncOutcome.results;
      logSystemError(
        'info',
        'admin',
        `Auto-Backup & Safe Upgrade Sync${safetyBackup ? ` created ${safetyBackup.id}` : ' (local archive skipped)'} and synced ${results.length} target(s).`,
        '/api/admin/db-hub/safe-upgrade-sync'
      );
      let backups: ReturnType<typeof listBackupSnapshots> = [];
      try {
        backups = listBackupSnapshots(DATA_DIR);
      } catch {
        backups = [];
      }
      res.json({
        ok: true,
        safetyBackup,
        backupWarning,
        results,
        overview: buildDbHubOverview(),
        backups,
      });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Safe upgrade sync failed.', '/api/admin/db-hub/safe-upgrade-sync');
      res.status(500).json({ error: err?.message || 'Safe upgrade sync failed.' });
    }
  });

  app.get('/api/admin/backups/export.json', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cleanTables = sanitizeTablesForExport(collectLiveBackupTables());
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const payload = {
      exportedAt: Date.now(),
      format: 'yadvi-whole-store-backup-v1',
      label: `Whole-Store Export (${new Date().toLocaleDateString()})`,
      note: 'User password hashes and secret reset tokens are excluded for security.',
      tables: cleanTables,
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="whole-store-backup-${stamp}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  app.get('/api/admin/backups/export.csv', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const csv = serializeBackupToCsv(collectLiveBackupTables());
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="whole-store-backup-${stamp}.csv"`);
    res.send(csv);
  });

  app.get('/api/admin/backups/:id/download', requireAdmin, (req, res) => {
    const snap = loadBackupSnapshot(DATA_DIR, String(req.params.id || ''));
    if (!snap) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    const safeSnap = {
      ...snap,
      note: 'User password hashes and secret reset tokens are excluded for security.',
      tables: sanitizeTablesForExport(snap.tables),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${snap.id}.json"`);
    res.send(JSON.stringify(safeSnap, null, 2));
  });

  app.get('/api/admin/backups/:id/download-csv', requireAdmin, (req, res) => {
    const snap = loadBackupSnapshot(DATA_DIR, String(req.params.id || ''));
    if (!snap) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    const csv = serializeBackupToCsv(snap.tables);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${snap.id}.csv"`);
    res.send(csv);
  });

  app.delete('/api/admin/backups/:id', requireAdmin, (req, res) => {
    const ok = deleteBackupSnapshot(DATA_DIR, String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    scheduleExternalDbSync();
    res.json({ ok: true, backups: listBackupSnapshots(DATA_DIR) });
  });

  app.post('/api/admin/backups/upload', requireAdmin, jsonParser, (req, res) => {
    const incomingTables = req.body?.tables && typeof req.body.tables === 'object' ? req.body.tables : null;
    if (!incomingTables) {
      res.status(400).json({ error: 'Invalid backup JSON file: missing "tables" object.' });
      return;
    }
    const sanitizedTables = {} as Record<BackupTableKey, any>;
    const current = collectLiveBackupTables();
    for (const def of BACKUP_TABLES) {
      sanitizedTables[def.key] = incomingTables[def.key] !== undefined ? incomingTables[def.key] : current[def.key];
    }
    const label = typeof req.body?.label === 'string' && req.body.label.trim() ? req.body.label.trim() : 'Uploaded Backup File';
    const summary = createBackupSnapshot(DATA_DIR, sanitizedTables, 'uploaded', label);
    scheduleExternalDbSync();
    res.status(201).json({ summary, backups: listBackupSnapshots(DATA_DIR) });
  });

  app.post('/api/admin/backups/upload-csv', requireAdmin, jsonParser, (req, res) => {
    const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
    if (!csvText.trim()) {
      res.status(400).json({ error: 'Uploaded CSV file is empty.' });
      return;
    }
    try {
      const parsed = parseBackupCsv(csvText);
      const current = collectLiveBackupTables();
      const mergedTables = {} as Record<BackupTableKey, any>;
      for (const def of BACKUP_TABLES) {
        mergedTables[def.key] =
          parsed.tables[def.key] !== undefined ? parsed.tables[def.key] : current[def.key];
      }
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim()
          ? req.body.label.trim()
          : `Uploaded CSV (${parsed.rowCount} rows)`;
      const summary = createBackupSnapshot(DATA_DIR, mergedTables, 'uploaded', label);
      scheduleExternalDbSync();
      res.status(201).json({ summary, rowCount: parsed.rowCount, backups: listBackupSnapshots(DATA_DIR) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Could not parse uploaded CSV backup.' });
    }
  });

  app.post('/api/admin/backups/preview', requireAdmin, jsonParser, (req, res) => {
    const backupId = String(req.body?.backupId || '').trim();
    const rawScope = String(req.body?.scope || 'whole');
    const rawMode = String(req.body?.mode || 'merge');
    const mode: RestoreMode =
      rawMode === 'replace' ? 'replace' : rawMode === 'append_new' ? 'append_new' : 'merge';
    if (rawScope !== 'whole' && !isValidBackupTableKey(rawScope)) {
      res.status(400).json({ error: 'Invalid table selected.' });
      return;
    }
    const snap = loadBackupSnapshot(DATA_DIR, backupId);
    if (!snap) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }
    const diff = previewRestoreDiff(collectLiveBackupTables(), snap.tables, rawScope, mode);
    res.json({ backupId: snap.id, backupLabel: snap.label, scope: rawScope, mode, diff });
  });

  app.post('/api/admin/backups/restore', requireAdmin, jsonParser, (req, res) => {
    const backupId = String(req.body?.backupId || '').trim();
    const rawScope = String(req.body?.scope || 'whole');
    const rawMode = String(req.body?.mode || 'merge');
    const rawPos = String(req.body?.insertPosition || 'end');
    const mode: RestoreMode =
      rawMode === 'replace' ? 'replace' : rawMode === 'append_new' ? 'append_new' : 'merge';
    const insertPosition: InsertPosition =
      rawPos === 'start' ? 'start' : rawPos === 'middle' ? 'middle' : 'end';

    if (rawScope !== 'whole' && !isValidBackupTableKey(rawScope)) {
      res.status(400).json({ error: 'Invalid restore table scope.' });
      return;
    }
    const snap = loadBackupSnapshot(DATA_DIR, backupId);
    if (!snap) {
      res.status(404).json({ error: 'Backup snapshot not found.' });
      return;
    }

    // ALWAYS create a Pre-Restore Safety Backup first so nothing can ever be lost
    const currentTables = collectLiveBackupTables();
    const safetyBackup = createBackupSnapshot(
      DATA_DIR,
      currentTables,
      'pre_restore',
      `Safety backup before restoring ${snap.id}`
    );

    const targetKeys: BackupTableKey[] =
      rawScope === 'whole' ? BACKUP_TABLES.map((t) => t.key) : [rawScope as BackupTableKey];

    for (const key of targetKeys) {
      if (snap.tables[key] === undefined) continue;
      const nextVal = applyTableRestore(currentTables[key], snap.tables[key], key, mode, insertPosition);
      applyRestoredTableToLive(key, nextVal);
    }
    scheduleExternalDbSync();

    logSystemError(
      'info',
      'admin',
      `Restored ${rawScope} (${mode}${mode === 'append_new' ? ` @ ${insertPosition}` : ''}) from ${snap.id}. Safety backup: ${safetyBackup.id}`,
      '/api/admin/backups/restore'
    );
    res.json({
      ok: true,
      restoredScope: rawScope,
      mode,
      insertPosition,
      safetyBackupId: safetyBackup.id,
      config: siteConfig,
      backups: listBackupSnapshots(DATA_DIR),
    });
  });

  // --- Automatic Database Failover & Recovery Sync ---
  const buildFailoverPayload = () => {
    const syncStore = loadDbSyncStore(DATA_DIR);
    const fo = loadFailoverStore(DATA_DIR);
    const targetList = syncStore.targets.map(toPublicDbSyncTarget);
    const validIds = new Set(targetList.map((t) => t.id));
    if (!validIds.has(fo.activeTargetId)) fo.activeTargetId = 'local';
    if (!validIds.has(fo.primaryTargetId)) fo.primaryTargetId = 'local';
    const order = fo.standbyOrder.filter((id) => validIds.has(id));
    for (const t of targetList) {
      if (!order.includes(t.id)) order.push(t.id);
    }
    return {
      ...fo,
      standbyOrder: order,
      targets: targetList.map((t) => ({
        ...t,
        health: fo.health[t.id] || {
          targetId: t.id,
          status: t.id === 'local' ? 'healthy' : 'unknown',
          consecutiveFailures: 0,
          lastCheckedAt: null,
          lastLatencyMs: null,
          lastError: '',
          downSince: null,
          needsResync: false,
          lastResyncedAt: null,
        },
      })),
    };
  };

  let failoverCheckInFlight = false;
  const runFailoverHealthPass = async (forceCheck = false) => {
    if (failoverCheckInFlight) return buildFailoverPayload();
    const fo = loadFailoverStore(DATA_DIR);
    if (!forceCheck && !fo.enabled) return buildFailoverPayload();

    failoverCheckInFlight = true;
    try {
      const syncStore = loadDbSyncStore(DATA_DIR);
      const validIds = new Set(syncStore.targets.map((t) => t.id));
      const order = fo.standbyOrder.filter((id) => validIds.has(id));
      for (const t of syncStore.targets) {
        if (!order.includes(t.id)) order.push(t.id);
      }
      fo.standbyOrder = order;

      for (const target of syncStore.targets) {
        const started = Date.now();
        const testRes = await testDbSyncTarget(target, DATA_DIR);
        const latency = Date.now() - started;
        const prev = fo.health[target.id] || {
          targetId: target.id,
          status: 'unknown' as const,
          consecutiveFailures: 0,
          lastCheckedAt: null,
          lastLatencyMs: null,
          lastError: '',
          downSince: null,
          needsResync: false,
          lastResyncedAt: null,
        };

        if (testRes.ok) {
          const wasDownOrDirty = prev.needsResync || prev.status === 'down';
          fo.health[target.id] = {
            ...prev,
            status: 'healthy',
            consecutiveFailures: 0,
            lastCheckedAt: Date.now(),
            lastLatencyMs: latency,
            lastError: '',
            downSince: null,
          };

          // Auto-resync recovered DB from the current healthy active DB
          if (wasDownOrDirty && target.id !== fo.activeTargetId) {
            fo.health[target.id].status = 'syncing';
            saveFailoverStore(DATA_DIR, fo);
            logFailoverEvent(fo, 'info', `Database "${target.label}" is back online — auto-resyncing latest data from active DB.`, fo.activeTargetId, target.id);
            try {
              await runMultiTargetSync({
                store: syncStore,
                ctx: buildExportContext(),
                sourceTargetId: fo.activeTargetId,
                targetIds: [target.id],
                trigger: 'manual',
              });
              fo.health[target.id].status = 'healthy';
              fo.health[target.id].needsResync = false;
              fo.health[target.id].lastResyncedAt = Date.now();
              logFailoverEvent(fo, 'ok', `Recovery resync complete for "${target.label}". Both databases are now synchronized.`, fo.activeTargetId, target.id);

              if (fo.autoFailback && target.id === fo.primaryTargetId) {
                const oldActive = fo.activeTargetId;
                fo.activeTargetId = target.id;
                logFailoverEvent(fo, 'ok', `Auto-failback switched active traffic back to primary "${target.label}".`, oldActive, target.id);
              }
            } catch (err: any) {
              fo.health[target.id].status = 'degraded';
              fo.health[target.id].lastError = String(err?.message || 'Resync failed').slice(0, 180);
              logFailoverEvent(fo, 'warn', `Recovery resync failed for "${target.label}": ${fo.health[target.id].lastError}`);
            }
          }
        } else {
          const fails = (prev.consecutiveFailures || 0) + 1;
          const isDown = fails >= Math.max(1, fo.failureThreshold || 2);
          fo.health[target.id] = {
            ...prev,
            status: isDown ? 'down' : 'degraded',
            consecutiveFailures: fails,
            lastCheckedAt: Date.now(),
            lastLatencyMs: latency,
            lastError: String(testRes.message || 'Connection failed').slice(0, 200),
            downSince: prev.downSince || Date.now(),
            needsResync: isDown ? true : prev.needsResync,
          };

          // Auto-switch active DB if it went down and failover is enabled
          if (fo.enabled && target.id === fo.activeTargetId && isDown) {
            const nextHealthy = fo.standbyOrder.find((candId) => {
              if (candId === target.id) return false;
              return fo.health[candId]?.status === 'healthy';
            }) || (target.id !== 'local' ? 'local' : null);

            if (nextHealthy) {
              const prevActive = fo.activeTargetId;
              fo.activeTargetId = nextHealthy;
              createBackupSnapshot(DATA_DIR, collectLiveBackupTables(), 'failover', `Auto-failover from ${prevActive} to ${nextHealthy}`);
              logFailoverEvent(
                fo,
                'critical',
                `ACTIVE DB "${target.label}" FAILED (${fails} checks). Auto-switched traffic to "${nextHealthy}" to keep website running.`,
                prevActive,
                nextHealthy
              );
              logSystemError('error', 'admin', `Auto-failover triggered: ${prevActive} → ${nextHealthy}`, 'failover');
            }
          }
        }
      }

      saveFailoverStore(DATA_DIR, fo);
    } finally {
      failoverCheckInFlight = false;
    }
    return buildFailoverPayload();
  };

  app.get('/api/admin/failover/status', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildFailoverPayload());
  });

  app.put('/api/admin/failover/config', requireAdmin, jsonParser, (req, res) => {
    const fo = loadFailoverStore(DATA_DIR);
    if (req.body?.enabled !== undefined) fo.enabled = Boolean(req.body.enabled);
    if (req.body?.autoFailback !== undefined) fo.autoFailback = Boolean(req.body.autoFailback);
    if (typeof req.body?.primaryTargetId === 'string' && req.body.primaryTargetId.trim()) {
      fo.primaryTargetId = req.body.primaryTargetId.trim();
    }
    if (Array.isArray(req.body?.standbyOrder)) {
      fo.standbyOrder = req.body.standbyOrder.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0);
    }
    if (req.body?.failureThreshold !== undefined) {
      fo.failureThreshold = Math.max(1, Math.min(10, Math.round(Number(req.body.failureThreshold) || 2)));
    }
    if (req.body?.checkIntervalSeconds !== undefined) {
      fo.checkIntervalSeconds = Math.max(15, Math.min(3600, Math.round(Number(req.body.checkIntervalSeconds) || 60)));
    }
    logFailoverEvent(fo, 'info', `Updated auto-failover policy (Enabled: ${fo.enabled ? 'ON' : 'OFF'}, Threshold: ${fo.failureThreshold}).`);
    saveFailoverStore(DATA_DIR, fo);
    scheduleExternalDbSync();
    res.json(buildFailoverPayload());
  });

  app.post('/api/admin/failover/check-now', requireAdmin, async (_req, res) => {
    const status = await runFailoverHealthPass(true);
    scheduleExternalDbSync();
    res.json(status);
  });

  app.post('/api/admin/failover/switch', requireAdmin, jsonParser, (req, res) => {
    const targetId = String(req.body?.targetId || '').trim();
    const syncStore = loadDbSyncStore(DATA_DIR);
    if (!syncStore.targets.some((t) => t.id === targetId)) {
      res.status(404).json({ error: 'Selected database target not found.' });
      return;
    }
    const fo = loadFailoverStore(DATA_DIR);
    const oldId = fo.activeTargetId;
    if (oldId !== targetId) {
      createBackupSnapshot(DATA_DIR, collectLiveBackupTables(), 'failover', `Manual DB switch ${oldId} -> ${targetId}`);
      fo.activeTargetId = targetId;
      logFailoverEvent(fo, 'warn', `Admin manually switched active database from "${oldId}" to "${targetId}".`, oldId, targetId);
      saveFailoverStore(DATA_DIR, fo);
      scheduleExternalDbSync();
    }
    res.json(buildFailoverPayload());
  });

  app.post('/api/admin/failover/resync/:targetId', requireAdmin, async (req, res) => {
    const targetId = String(req.params.targetId || '').trim();
    const syncStore = loadDbSyncStore(DATA_DIR);
    const target = syncStore.targets.find((t) => t.id === targetId);
    if (!target) {
      res.status(404).json({ error: 'Target database not found.' });
      return;
    }
    const fo = loadFailoverStore(DATA_DIR);
    try {
      await runMultiTargetSync({
        store: syncStore,
        ctx: buildExportContext(),
        sourceTargetId: fo.activeTargetId,
        targetIds: [targetId],
        trigger: 'manual',
      });
      fo.health[targetId] = {
        ...(fo.health[targetId] || {
          targetId,
          consecutiveFailures: 0,
          lastLatencyMs: null,
          lastError: '',
          downSince: null,
        }),
        status: 'healthy',
        needsResync: false,
        lastCheckedAt: Date.now(),
        lastResyncedAt: Date.now(),
        lastError: '',
      };
      logFailoverEvent(fo, 'ok', `Manual recovery resync completed for "${target.label}".`, fo.activeTargetId, targetId);
      saveFailoverStore(DATA_DIR, fo);
      scheduleExternalDbSync();
      res.json({ ok: true, status: buildFailoverPayload() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Resync failed.' });
    }
  });

  // --- Wallet Storage Endpoints (30-day TTL) ---
  app.post(
    '/api/vault/upload',
    requireAuth,
    express.raw({ type: '*/*', limit: `${MAX_UPLOAD_BYTES}b` }),
    (req: AuthenticatedRequest, res) => {
      purgeExpiredFiles();

      const userFiles = Array.from(vaultFiles.values()).filter((f) => f.ownerId === req.user!.id);
      if (userFiles.length >= MAX_FILES_PER_USER) {
        res.status(429).json({
          error: `Vault limit reached (${MAX_FILES_PER_USER} active files). Delete an older file or wait for auto-cleanup.`,
        });
        return;
      }

      const body = req.body as Buffer;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'No file content received.' });
        return;
      }
      if (body.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'File exceeds the 40 MB limit.' });
        return;
      }

      const rawNameHeader = String(req.headers['x-file-name'] || 'document.pdf');
      let decodedName = rawNameHeader;
      try {
        decodedName = decodeURIComponent(rawNameHeader);
      } catch {
        decodedName = rawNameHeader;
      }
      const safeName = sanitizeFilename(decodedName);
      const mimeType = sanitizeMime(String(req.headers['x-file-mime'] || 'application/octet-stream'));
      const tool = String(req.headers['x-file-tool'] || 'studio').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'studio';

      const id = crypto.randomUUID();
      const targetPath = safeVaultPath(id);
      if (!targetPath) {
        res.status(500).json({ error: 'Could not allocate secure file path.' });
        return;
      }

      try {
        fs.writeFileSync(targetPath, body);
      } catch {
        res.status(500).json({ error: 'Failed to store file temporarily on the server.' });
        return;
      }

      const now = Date.now();
      const meta: VaultFileMeta = {
        id,
        ownerId: req.user!.id,
        ownerEmail: req.user!.email,
        originalName: safeName,
        safeDownloadName: safeName,
        mimeType,
        size: body.length,
        tool,
        createdAt: now,
        expiresAt: now + FILE_TTL_MS,
        shareNonce: crypto.randomBytes(12).toString('hex'),
        shareActive: false,
      };
      vaultFiles.set(id, meta);
      saveVaultIndex();
      triggerDbSyncSafe();

      res.status(201).json({
        file: serializeFileMeta(meta),
        retentionMs: FILE_TTL_MS,
      });
    }
  );

  app.get('/api/vault/files', requireAuth, (req: AuthenticatedRequest, res) => {
    purgeExpiredFiles();
    const list = Array.from(vaultFiles.values())
      .filter((f) => f.ownerId === req.user!.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializeFileMeta);
    res.json({ files: list, serverTime: Date.now() });
  });

  app.get('/api/vault/files/:id/download', requireAuth, (req: AuthenticatedRequest, res) => {
    purgeExpiredFiles();
    const meta = vaultFiles.get(String(req.params.id));
    if (!meta || meta.ownerId !== req.user!.id) {
      res.status(404).json({ error: 'File not found or already removed from your Wallet.' });
      return;
    }
    const filePath = safeVaultPath(meta.id);
    if (!filePath || !fs.existsSync(filePath)) {
      deleteVaultFileFromDisk(meta.id);
      res.status(404).json({ error: 'File has already been deleted from the server.' });
      return;
    }

    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${meta.safeDownloadName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  app.post('/api/vault/files/:id/share-link', requireAuth, jsonParser, (req: AuthenticatedRequest, res) => {
    purgeExpiredFiles();
    const meta = vaultFiles.get(String(req.params.id));
    if (!meta || meta.ownerId !== req.user!.id) {
      res.status(404).json({ error: 'File not found or expired.' });
      return;
    }
    meta.shareActive = true;
    saveVaultIndex();
    triggerDbSyncSafe();

    const shareToken = createShareToken(meta);
    const relativePath = `/api/vault/share/${encodeURIComponent(shareToken)}`;
    const origin = getBaseOrigin(req);
    const shareUrl = upgradeUrlIfSsl(
      `${origin}${relativePath}`,
      Boolean(siteConfig.forceSsl && siteConfig.sslUpgradeAssets)
    );

    res.json({
      shareUrl,
      relativePath,
      expiresAt: meta.expiresAt,
      fileName: meta.originalName,
    });
  });

  app.post('/api/vault/files/:id/revoke-share', requireAuth, jsonParser, (req: AuthenticatedRequest, res) => {
    purgeExpiredFiles();
    const meta = vaultFiles.get(String(req.params.id));
    if (!meta || meta.ownerId !== req.user!.id) {
      res.status(404).json({ error: 'File not found or expired.' });
      return;
    }
    meta.shareNonce = crypto.randomBytes(12).toString('hex');
    meta.shareActive = false;
    saveVaultIndex();
    triggerDbSyncSafe();
    res.json({ ok: true });
  });

  // Expiring share download endpoint for external cloud drive apps / remote upload / mobile QR
  app.get('/api/vault/share/:shareToken', (req, res) => {
    purgeExpiredFiles();
    const token = String(req.params.shareToken || '');
    const decoded = verifySignedToken<{ fid: string; nonce: string; exp: number }>(token);
    if (!decoded || Date.now() >= decoded.exp) {
      res.status(410).json({ error: 'This Wallet share link has expired and the file has been deleted.' });
      return;
    }
    const meta = vaultFiles.get(decoded.fid);
    if (!meta || !meta.shareActive || meta.shareNonce !== decoded.nonce || Date.now() >= meta.expiresAt) {
      res.status(410).json({ error: 'This share link was revoked or the file has expired.' });
      return;
    }
    const filePath = safeVaultPath(meta.id);
    if (!filePath || !fs.existsSync(filePath)) {
      deleteVaultFileFromDisk(meta.id);
      res.status(410).json({ error: 'This file has been deleted from the server.' });
      return;
    }

    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${meta.safeDownloadName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-File-Expires-At', String(meta.expiresAt));
    res.sendFile(filePath);
  });

  app.delete('/api/vault/files/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const meta = vaultFiles.get(String(req.params.id));
    if (!meta || meta.ownerId !== req.user!.id) {
      res.status(404).json({ error: 'File not found or already deleted.' });
      return;
    }
    deleteVaultFileFromDisk(meta.id);
    saveVaultIndex();
    triggerDbSyncSafe();
    res.json({ ok: true });
  });

  // --- Visitor & Traffic Click Analytics Endpoints (no raw IP stored) ---
  app.post('/api/analytics/track', jsonParser, async (req, res) => {
    // Always ignore clicks/pageviews from logged-in Admin accounts
    if (isRequestFromAdmin(req)) {
      res.json({ ok: true, skipped: true, reason: 'admin' });
      return;
    }
    const clientIp = extractClientIp(req.headers as Record<string, unknown>, req.ip || '');
    if (!checkRateLimit(`analytics:${clientIp}`, 90, 60_000)) {
      res.status(429).json({ ok: false });
      return;
    }
    const rawPath = String(req.body?.path || '/').split('?')[0].slice(0, 200) || '/';
    // Never pollute visitor analytics with admin or API paths
    const activeAdminSlug = getActiveAdminSlug();
    if (
      rawPath.startsWith('/admin') ||
      rawPath === `/${activeAdminSlug}` ||
      rawPath.startsWith(`/${activeAdminSlug}/`) ||
      rawPath.startsWith('/api/')
    ) {
      res.json({ ok: true, skipped: true });
      return;
    }
    const ua = String(req.headers['user-agent'] || '');
    if (/bot|crawler|spider|headless|lighthouse|uptime/i.test(ua)) {
      res.json({ ok: true, skipped: true });
      return;
    }
    try {
      const timeZone = typeof req.body?.timeZone === 'string' ? req.body.timeZone.slice(0, 80) : '';
      const overrideGeo = await resolveVisitorGeo({
        headers: req.headers as Record<string, unknown>,
        ip: clientIp,
        timeZone,
      });
      const event = buildAnalyticsEvent({
        path: rawPath,
        eventType: req.body?.eventType === 'click' ? 'click' : 'pageview',
        referrer: typeof req.body?.referrer === 'string' ? req.body.referrer : String(req.headers.referer || ''),
        host: String(req.headers['x-forwarded-host'] || req.headers.host || ''),
        pageSearch: typeof req.body?.pageSearch === 'string' ? req.body.pageSearch.slice(0, 600) : '',
        headers: req.headers as Record<string, unknown>,
        ip: clientIp,
        overrideGeo,
      });
      const events = loadAnalyticsEvents(DATA_DIR);
      events.push(event);
      saveAnalyticsEvents(DATA_DIR, events);
      scheduleExternalDbSync();
      res.status(201).json({ ok: true });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.get('/api/admin/analytics/summary', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const days = Math.max(0, Math.min(365, Number(req.query.days) || 0));
    const trafficType = String(req.query.trafficType || 'all').slice(0, 32);
    const search = String(req.query.search || '').slice(0, 120);
    const limit = Math.max(10, Math.min(500, Number(req.query.limit) || 150));
    const events = loadAnalyticsEvents(DATA_DIR);
    res.json(buildAnalyticsSummary(events, { days, trafficType, search, limit }));
  });

  app.get('/api/admin/analytics/export.csv', requireAdmin, (req, res) => {
    const days = Math.max(0, Math.min(365, Number(req.query.days) || 0));
    const trafficType = String(req.query.trafficType || 'all').slice(0, 32);
    const search = String(req.query.search || '').slice(0, 120);
    const events = loadAnalyticsEvents(DATA_DIR);
    const filtered = events.filter((ev) => {
      if (days > 0 && ev.createdAt < Date.now() - days * 86_400_000) return false;
      if (trafficType !== 'all' && ev.trafficType !== trafficType.toLowerCase()) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${ev.path} ${ev.referrerDomain} ${ev.searchEngine} ${ev.searchQuery} ${ev.country} ${ev.city} ${ev.trafficType} ${ev.browser} ${ev.utmCampaign}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const csv = analyticsEventsToCsv(filtered);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="traffic-analytics-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });

  app.delete('/api/admin/analytics/clear', requireAdmin, (_req, res) => {
    replaceAnalyticsEvents(DATA_DIR, []);
    scheduleExternalDbSync();
    logSystemError('info', 'admin', 'Cleared visitor analytics records.', '/api/admin/analytics/clear');
    res.json({ ok: true });
  });

  // SSRF-hardened URL-to-text fetcher for #12 HTML / URL -> PDF
  const isPrivateAddress = (addr: string): boolean => {
    if (net.isIPv4(addr)) {
      const parts = addr.split('.').map(Number);
      if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
      if (parts[0] === 169 && parts[1] === 254) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
      if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
      return false;
    }
    const lower = addr.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateAddress(lower.slice(7));
    }
    return false;
  };

  const AUDIO_FORMAT_SPECS: Record<
    string,
    { ext: string; mime: string; args: (bitrate: string) => string[]; forcedFormat?: string }
  > = {
    mp3: { ext: 'mp3', mime: 'audio/mpeg', args: (br) => ['-c:a', 'libmp3lame', '-b:a', br] },
    wav: { ext: 'wav', mime: 'audio/wav', args: () => ['-c:a', 'pcm_s16le'] },
    ogg: { ext: 'ogg', mime: 'audio/ogg', args: (br) => ['-c:a', 'libvorbis', '-b:a', br] },
    opus: { ext: 'opus', mime: 'audio/ogg', args: (br) => ['-c:a', 'libopus', '-b:a', br] },
    m4a: { ext: 'm4a', mime: 'audio/mp4', args: (br) => ['-c:a', 'aac', '-b:a', br, '-movflags', '+faststart'] },
    m4r: { ext: 'm4r', mime: 'audio/x-m4r', forcedFormat: 'ipod', args: (br) => ['-c:a', 'aac', '-b:a', br] },
    flac: { ext: 'flac', mime: 'audio/flac', args: () => ['-c:a', 'flac'] },
    alac: { ext: 'm4a', mime: 'audio/mp4', args: () => ['-c:a', 'alac', '-movflags', '+faststart'] },
    wma: { ext: 'wma', mime: 'audio/x-ms-wma', args: (br) => ['-c:a', 'wmav2', '-b:a', br] },
    ac3: { ext: 'ac3', mime: 'audio/ac3', args: (br) => ['-c:a', 'ac3', '-b:a', br] },
    aiff: { ext: 'aiff', mime: 'audio/aiff', args: () => ['-c:a', 'pcm_s16le'] },
  };

  const buildAtempoChain = (tempo: number): string[] => {
    const filters: string[] = [];
    let rem = Math.max(0.25, Math.min(3.0, tempo));
    while (rem < 0.5) {
      filters.push('atempo=0.5');
      rem /= 0.5;
    }
    while (rem > 2.0) {
      filters.push('atempo=2.0');
      rem /= 2.0;
    }
    if (Math.abs(rem - 1.0) > 0.005) {
      filters.push(`atempo=${rem.toFixed(4)}`);
    }
    return filters;
  };

  const AUDIO_MAX_BYTES = 60 * 1024 * 1024;
  app.post(
    '/api/audio/process',
    express.raw({ type: '*/*', limit: `${AUDIO_MAX_BYTES}b` }),
    async (req, res) => {
      const ip = req.ip || 'unknown';
      if (!checkRateLimit(`audio:${ip}`, 25, 60_000)) {
        res.status(429).json({ error: 'Too many audio conversion requests. Please wait a minute.' });
        return;
      }

      const rawBuf = req.body;
      if (!Buffer.isBuffer(rawBuf) || rawBuf.length < 16) {
        res.status(400).json({ error: 'Please upload a valid audio or video file.' });
        return;
      }

      let opts: Record<string, any> = {};
      const headerOpts = req.headers['x-audio-options'];
      if (typeof headerOpts === 'string' && headerOpts.trim()) {
        try {
          opts = JSON.parse(decodeURIComponent(headerOpts));
        } catch {
          res.status(400).json({ error: 'Invalid audio options header.' });
          return;
        }
      }

      const formatKey = String(opts.format || 'mp3').toLowerCase().trim();
      const spec = AUDIO_FORMAT_SPECS[formatKey];
      if (!spec) {
        res.status(400).json({ error: `Unsupported output format "${formatKey}".` });
        return;
      }

      const allowedBitrates = new Set(['96k', '128k', '192k', '256k', '320k']);
      const bitrate = allowedBitrates.has(String(opts.bitrate || '192k'))
        ? String(opts.bitrate || '192k')
        : '192k';

      const allowedRates = new Set([22050, 44100, 48000]);
      const rawRate = Number(opts.sampleRate || 44100);
      const sampleRate = allowedRates.has(rawRate) ? rawRate : 44100;
      const channels = Number(opts.channels) === 1 ? 1 : 2;

      const tempoRaw = Number(opts.tempo ?? 1);
      const tempo = Number.isFinite(tempoRaw) ? Math.max(0.25, Math.min(3.0, tempoRaw)) : 1;
      const preservePitch = opts.preservePitch !== false;

      const volRaw = Number(opts.volume ?? 1);
      const volume = Number.isFinite(volRaw) ? Math.max(0.1, Math.min(3.0, volRaw)) : 1;

      const bassRaw = Number(opts.bassDb ?? 0);
      const bassDb = Number.isFinite(bassRaw) ? Math.max(-12, Math.min(12, bassRaw)) : 0;

      const trebleRaw = Number(opts.trebleDb ?? 0);
      const trebleDb = Number.isFinite(trebleRaw) ? Math.max(-12, Math.min(12, trebleRaw)) : 0;

      const normalize = Boolean(opts.normalize);

      const startSec = Number.isFinite(Number(opts.startSec)) && Number(opts.startSec) > 0
        ? Number(opts.startSec)
        : null;
      const endSec = Number.isFinite(Number(opts.endSec)) && Number(opts.endSec) > 0
        ? Number(opts.endSec)
        : null;
      const fadeInSec = Number.isFinite(Number(opts.fadeInSec)) && Number(opts.fadeInSec) > 0
        ? Math.min(30, Number(opts.fadeInSec))
        : 0;
      const fadeOutSec = Number.isFinite(Number(opts.fadeOutSec)) && Number(opts.fadeOutSec) > 0
        ? Math.min(30, Number(opts.fadeOutSec))
        : 0;

      const safeOrigName = String(opts.filename || 'audio').replace(/[^a-zA-Z0-9._-]+/g, '_');
      const inExtMatch = safeOrigName.match(/\.([a-zA-Z0-9]{2,5})$/);
      const inExt = inExtMatch ? inExtMatch[1].toLowerCase() : 'bin';
      const stem = safeOrigName.replace(/\.[^.]+$/, '').slice(0, 60) || 'audio';

      const id = crypto.randomBytes(10).toString('hex');
      const inPath = path.join(os.tmpdir(), `yg-audio-in-${id}.${inExt}`);
      const outPath = path.join(os.tmpdir(), `yg-audio-out-${id}.${spec.ext}`);

      try {
        await fs.promises.writeFile(inPath, rawBuf);

        // Probe duration for accurate fade-out placement when requested
        let sourceDurationSec = 0;
        if (fadeOutSec > 0 || (endSec !== null && startSec !== null && endSec > startSec)) {
          try {
            const { stdout } = await execFileAsync(
              'ffprobe',
              [
                '-v', 'error',
                '-show_entries', 'format=duration',
                '-of', 'default=noprint_wrappers=1:nokey=1',
                inPath,
              ],
              { timeout: 15_000 }
            );
            const d = Number(String(stdout || '').trim());
            if (Number.isFinite(d) && d > 0) sourceDurationSec = d;
          } catch {
            // proceed without duration metadata
          }
        }

        const ffArgs: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
        if (startSec !== null) {
          ffArgs.push('-ss', startSec.toFixed(2));
        }
        ffArgs.push('-i', inPath);
        if (endSec !== null && (startSec === null || endSec > startSec)) {
          const clipLen = startSec !== null ? endSec - startSec : endSec;
          ffArgs.push('-t', clipLen.toFixed(2));
        }

        ffArgs.push('-vn');

        const filters: string[] = [];
        if (Math.abs(tempo - 1.0) > 0.005) {
          if (preservePitch) {
            filters.push(...buildAtempoChain(tempo));
          } else {
            filters.push(`asetrate=${Math.round(sampleRate * tempo)}`);
            filters.push(`aresample=${sampleRate}`);
          }
        }

        if (Math.abs(volume - 1.0) > 0.01) {
          filters.push(`volume=${volume.toFixed(2)}`);
        }
        if (Math.abs(bassDb) > 0.1) {
          filters.push(`bass=g=${bassDb.toFixed(1)}`);
        }
        if (Math.abs(trebleDb) > 0.1) {
          filters.push(`treble=g=${trebleDb.toFixed(1)}`);
        }
        if (normalize) {
          filters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
        }

        const effectiveStart = startSec ?? 0;
        const effectiveEnd =
          endSec !== null && endSec > effectiveStart ? endSec : sourceDurationSec;
        const effectiveOutDuration =
          effectiveEnd > effectiveStart ? (effectiveEnd - effectiveStart) / tempo : 0;

        if (fadeInSec > 0) {
          filters.push(`afade=t=in:st=0:d=${fadeInSec.toFixed(2)}`);
        }
        if (fadeOutSec > 0 && effectiveOutDuration > fadeOutSec + 0.1) {
          const fadeStart = Math.max(0, effectiveOutDuration - fadeOutSec);
          filters.push(`afade=t=out:st=${fadeStart.toFixed(2)}:d=${fadeOutSec.toFixed(2)}`);
        }

        if (filters.length > 0) {
          ffArgs.push('-af', filters.join(','));
        }

        ffArgs.push('-ar', String(sampleRate), '-ac', String(channels));
        if (spec.forcedFormat) {
          ffArgs.push('-f', spec.forcedFormat);
        }
        ffArgs.push(...spec.args(bitrate));
        ffArgs.push(outPath);

        await execFileAsync('ffmpeg', ffArgs, { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });

        const outBuf = await fs.promises.readFile(outPath);
        const tempoTag = Math.abs(tempo - 1.0) > 0.005 ? `-${tempo.toFixed(2)}x` : '';
        const outFilename = `${stem}${tempoTag}.${spec.ext}`;

        res.setHeader('Content-Type', spec.mime);
        res.setHeader('X-Audio-Filename', encodeURIComponent(outFilename));
        res.setHeader('Content-Disposition', `attachment; filename="${outFilename}"`);
        res.setHeader('Content-Length', String(outBuf.length));
        res.status(200).send(outBuf);
      } catch (err: any) {
        const detail = String(err?.stderr || err?.message || 'Audio conversion failed.').slice(0, 260);
        res.status(500).json({ error: `Audio processing error: ${detail}` });
      } finally {
        await Promise.all([
          fs.promises.unlink(inPath).catch(() => undefined),
          fs.promises.unlink(outPath).catch(() => undefined),
        ]);
      }
    }
  );

  // --- Server PDF Unlock Workflow (Upload -> Next -> Ask Password -> Unlock & Download) ---
  interface UnlockPendingSession {
    id: string;
    filePath: string;
    originalName: string;
    unlockedFilename: string;
    size: number;
    pageCount: number | null;
    isEncrypted: boolean;
    requiresPassword: boolean;
    createdAt: number;
    expiresAt: number;
  }

  const UNLOCK_TMP_ROOT = path.resolve(os.tmpdir());
  const UNLOCK_SESSION_TTL_MS = 15 * 60 * 1000;
  const MAX_UNLOCK_SESSIONS = 100;
  const unlockPendingSessions = new Map<string, UnlockPendingSession>();

  const resolveUnlockTempPath = (filename: string): string | null => {
    const resolved = path.resolve(UNLOCK_TMP_ROOT, filename);
    if (!resolved.startsWith(UNLOCK_TMP_ROOT + path.sep)) return null;
    return resolved;
  };

  const destroyUnlockSession = (sessionId: string) => {
    const existing = unlockPendingSessions.get(sessionId);
    if (!existing) return;
    unlockPendingSessions.delete(sessionId);
    fs.promises.unlink(existing.filePath).catch(() => undefined);
  };

  const cleanupExpiredUnlockSessions = () => {
    const now = Date.now();
    for (const [sid, sess] of unlockPendingSessions.entries()) {
      if (sess.expiresAt <= now) {
        destroyUnlockSession(sid);
      }
    }
    while (unlockPendingSessions.size > MAX_UNLOCK_SESSIONS) {
      const oldestKey = unlockPendingSessions.keys().next().value;
      if (!oldestKey) break;
      destroyUnlockSession(oldestKey);
    }
  };

  app.post(
    '/api/pdf/unlock/inspect',
    express.raw({ type: '*/*', limit: `${MAX_UPLOAD_BYTES}b` }),
    async (req, res) => {
      const ip = extractClientIp(req.headers as Record<string, unknown>, req.ip || '');
      if (!checkRateLimit(`pdf-unlock-inspect:${ip}`, 30, 60_000)) {
        res.status(429).json({ error: 'Too many PDF unlock requests. Please wait a minute.' });
        return;
      }

      cleanupExpiredUnlockSessions();

      const rawBuf = req.body as Buffer;
      if (!Buffer.isBuffer(rawBuf) || rawBuf.length < 32) {
        res.status(400).json({ error: 'Please upload a valid PDF file.' });
        return;
      }
      if (rawBuf.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'PDF file exceeds the 40 MB limit.' });
        return;
      }
      if (!rawBuf.subarray(0, 1024).includes('%PDF-')) {
        res.status(400).json({ error: 'Uploaded file does not appear to be a valid PDF document.' });
        return;
      }

      const rawNameHeader = String(req.headers['x-file-name'] || 'document.pdf');
      let decodedName = rawNameHeader;
      try {
        decodedName = decodeURIComponent(rawNameHeader);
      } catch {
        decodedName = rawNameHeader;
      }
      const safeOriginal = sanitizeFilename(decodedName);
      const stem = (safeOriginal.replace(/\.pdf$/i, '') || 'document').slice(0, 64);
      const unlockedFilename = `${stem}_unlocked.pdf`;

      const sessionId = crypto.randomBytes(24).toString('hex');
      const srcPath = resolveUnlockTempPath(`yg-unlock-src-${sessionId}.pdf`);
      if (!srcPath) {
        res.status(500).json({ error: 'Failed to allocate temporary workspace.' });
        return;
      }

      try {
        await fs.promises.writeFile(srcPath, rawBuf);

        const inspected = await inspectPdfLockStatus(rawBuf, srcPath);
        if (!inspected.readable) {
          await fs.promises.unlink(srcPath).catch(() => undefined);
          res.status(400).json({
            error: 'Could not read this PDF file. Please verify the file is not corrupted.',
          });
          return;
        }

        const { pageCount, isEncrypted, requiresPassword } = inspected;

        const now = Date.now();
        const session: UnlockPendingSession = {
          id: sessionId,
          filePath: srcPath,
          originalName: safeOriginal,
          unlockedFilename,
          size: rawBuf.length,
          pageCount,
          isEncrypted,
          requiresPassword,
          createdAt: now,
          expiresAt: now + UNLOCK_SESSION_TTL_MS,
        };
        unlockPendingSessions.set(sessionId, session);

        res.json({
          ok: true,
          sessionId,
          filename: safeOriginal,
          unlockedFilename,
          size: rawBuf.length,
          pageCount,
          isEncrypted,
          requiresPassword,
          message: requiresPassword
            ? 'This PDF is password-protected. Please enter the password to unlock it.'
            : isEncrypted
              ? 'This PDF has owner/editing restrictions. Enter a password if needed or unlock directly.'
              : 'This PDF has no open password. You can still process and download a clean copy.',
        });
      } catch (err: any) {
        await fs.promises.unlink(srcPath).catch(() => undefined);
        res.status(500).json({ error: err?.message || 'Failed to inspect uploaded PDF.' });
      }
    }
  );

  app.post('/api/pdf/unlock/process', jsonParser, async (req, res) => {
    const ip = extractClientIp(req.headers as Record<string, unknown>, req.ip || '');
    if (!checkRateLimit(`pdf-unlock-process:${ip}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many unlock attempts. Please wait a minute and try again.' });
      return;
    }

    cleanupExpiredUnlockSessions();

    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!/^[a-f0-9]{48}$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid or missing PDF session. Please upload your PDF again.' });
      return;
    }

    const session = unlockPendingSessions.get(sessionId);
    if (!session || Date.now() >= session.expiresAt || !fs.existsSync(session.filePath)) {
      destroyUnlockSession(sessionId);
      res.status(404).json({ error: 'PDF upload session expired. Please upload your PDF again.' });
      return;
    }

    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (rawPassword.includes('\0') || rawPassword.length > 256) {
      res.status(400).json({ error: 'Invalid password format.' });
      return;
    }
    if (session.requiresPassword && !rawPassword) {
      res.status(400).json({ error: 'Please enter the PDF password to unlock this file.' });
      return;
    }

    const outId = crypto.randomBytes(16).toString('hex');
    const outPath = resolveUnlockTempPath(`yg-unlock-out-${outId}.pdf`);
    if (!outPath) {
      res.status(500).json({ error: 'Failed to allocate temporary output file.' });
      return;
    }

    try {
      const pdfBytes = await fs.promises.readFile(session.filePath);
      const outcome = await unlockPdfWorkflow(
        session.filePath,
        outPath,
        pdfBytes,
        rawPassword,
        session.requiresPassword
      );

      if (!outcome.ok || !outcome.pdfBuffer) {
        res.status(outcome.status || 401).json({
          error: outcome.error || 'Incorrect PDF password. Please check your password and try again.',
        });
        return;
      }

      const outBuf = outcome.pdfBuffer;
      if (!outBuf.length || !outBuf.subarray(0, 1024).includes('%PDF-')) {
        res.status(500).json({ error: 'Unlocked PDF output was empty or invalid.' });
        return;
      }

      // Unlocked cleanly -> clean up uploaded session file immediately
      destroyUnlockSession(session.id);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${session.unlockedFilename}"`);
      res.setHeader('X-Unlocked-Filename', encodeURIComponent(session.unlockedFilename));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(outBuf.length));
      res.status(200).send(outBuf);
    } catch {
      res.status(500).json({
        error: 'Unexpected error while unlocking this PDF. Please try again.',
      });
    } finally {
      await fs.promises.unlink(outPath).catch(() => undefined);
    }
  });

  app.delete('/api/pdf/unlock/session/:sessionId', (req, res) => {
    const sessionId = String(req.params.sessionId || '').trim();
    if (/^[a-f0-9]{48}$/.test(sessionId)) {
      destroyUnlockSession(sessionId);
    }
    res.json({ ok: true });
  });

  app.post('/api/convert/fetch-url', jsonParser, async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`url:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many URL requests. Please wait a minute.' });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Please enter a valid http:// or https:// URL.' });
      return;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      res.status(400).json({ error: 'Only http:// and https:// URLs are allowed.' });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      res.status(400).json({ error: 'Local or private network URLs are blocked.' });
      return;
    }

    try {
      if (net.isIP(host)) {
        if (isPrivateAddress(host)) {
          res.status(400).json({ error: 'Private IP addresses are blocked.' });
          return;
        }
      } else {
        const records = await dns.lookup(host, { all: true });
        if (records.length === 0 || records.some((r) => isPrivateAddress(r.address))) {
          res.status(400).json({ error: 'This hostname resolves to a blocked private address.' });
          return;
        }
      }
    } catch {
      res.status(400).json({ error: 'Could not resolve hostname.' });
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: { 'User-Agent': 'YadviGalaxy/1.0 (+PDF-Converter)' },
      }).finally(() => clearTimeout(timeout));

      if (!upstream.ok || upstream.status >= 300) {
        res.status(400).json({ error: `Remote server returned status ${upstream.status}.` });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
        res.status(400).json({ error: 'URL must point to an HTML or plain-text page.' });
        return;
      }

      const raw = await upstream.text();
      if (raw.length > 2_000_000) {
        res.status(413).json({ error: 'Remote page exceeds the 2 MB limit.' });
        return;
      }

      const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = (titleMatch?.[1] || parsed.hostname).replace(/\s+/g, ' ').trim().slice(0, 120);
      const text = raw
        .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h1|h2|h3|h4|li|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      res.json({ title, text: text.slice(0, 80_000), sourceUrl: parsed.toString() });
    } catch {
      res.status(400).json({ error: 'Could not fetch this URL (timeout or connection error).' });
    }
  });

  app.post('/api/resume/import-url', jsonParser, async (req, res) => {
    const ip = extractClientIp(req.headers as Record<string, unknown>, req.ip || '');
    if (!checkRateLimit(`resume-import:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many resume import requests. Please wait a minute.' });
      return;
    }

    const validatePublicUrl = async (raw: string): Promise<URL> => {
      const candidate = new URL(raw);
      if (candidate.protocol !== 'http:' && candidate.protocol !== 'https:') {
        throw new Error('Only http:// and https:// URLs are allowed.');
      }
      if (candidate.username || candidate.password) {
        throw new Error('URLs with embedded credentials are not allowed.');
      }
      const hostname = candidate.hostname.toLowerCase();
      if (
        !hostname ||
        hostname === 'localhost' ||
        hostname.endsWith('.local') ||
        hostname.endsWith('.internal')
      ) {
        throw new Error('Local or private network URLs are blocked.');
      }
      if (net.isIP(hostname)) {
        if (isPrivateAddress(hostname)) {
          throw new Error('Private IP addresses are blocked.');
        }
      } else {
        const records = await dns.lookup(hostname, { all: true });
        if (records.length === 0 || records.some((r) => isPrivateAddress(r.address))) {
          throw new Error('This hostname resolves to a blocked private address.');
        }
      }
      return candidate;
    };

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    let currentUrl: URL;
    try {
      currentUrl = await validatePublicUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Please enter a valid public http:// or https:// URL.',
      });
      return;
    }

    const maxBytes = 1_500_000;
    const decodeEntities = (s: string) =>
      s
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");

    try {
      let upstream: globalThis.Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const resp = await fetch(currentUrl.toString(), {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': 'YadviGalaxy/1.0 (+Resume-Importer)',
            Accept: 'application/json, text/html, text/plain;q=0.9, */*;q=0.1',
          },
        }).finally(() => clearTimeout(timeout));

        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc || hop === 2) {
            res.status(400).json({ error: 'Too many redirects while fetching this URL.' });
            return;
          }
          currentUrl = await validatePublicUrl(new URL(loc, currentUrl).toString());
          continue;
        }
        upstream = resp;
        break;
      }

      if (!upstream || !upstream.ok) {
        res.status(400).json({ error: `Remote server returned status ${upstream?.status || 502}.` });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentLength = Number(upstream.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        res.status(413).json({ error: 'Remote page exceeds the 1.5 MB limit.' });
        return;
      }

      const reader = upstream.body?.getReader();
      let raw = '';
      if (reader) {
        const decoder = new TextDecoder('utf-8');
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            res.status(413).json({ error: 'Remote page exceeds the 1.5 MB limit.' });
            return;
          }
          raw += decoder.decode(value, { stream: true });
        }
        raw += decoder.decode();
      } else {
        raw = await upstream.text();
        if (raw.length > maxBytes) {
          res.status(413).json({ error: 'Remote page exceeds the 1.5 MB limit.' });
          return;
        }
      }

      const trimmed = raw.trim();
      if (contentType.includes('application/json') || trimmed.startsWith('{')) {
        try {
          const parsedJson = JSON.parse(trimmed);
          if (parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson)) {
            res.json({ json: parsedJson, sourceUrl: currentUrl.toString() });
            return;
          }
        } catch {
          // fall through to text/html parsing
        }
      }

      if (
        !contentType.includes('text/html') &&
        !contentType.includes('text/plain') &&
        !contentType.includes('application/xhtml') &&
        !contentType.includes('text/markdown')
      ) {
        res.status(400).json({ error: 'URL must point to a public webpage, plain text, or JSON Resume.' });
        return;
      }

      const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = decodeEntities((titleMatch?.[1] || currentUrl.hostname).replace(/\s+/g, ' ').trim()).slice(0, 140);
      const descMatch =
        raw.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
        raw.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i) ||
        raw.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i);
      const description = decodeEntities((descMatch?.[1] || '').replace(/\s+/g, ' ').trim()).slice(0, 600);

      const linkSet = new Set<string>();
      const linkMatches = raw.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>/gi);
      for (const m of linkMatches) {
        if (linkSet.size >= 40) break;
        const rawHref = decodeEntities((m[1] || '').trim());
        if (!rawHref || /^(javascript|data|vbscript|file):/i.test(rawHref)) continue;
        try {
          if (/^mailto:/i.test(rawHref)) {
            linkSet.add(rawHref);
          } else {
            const abs = new URL(rawHref, currentUrl).toString();
            if (/^https?:\/\//i.test(abs)) linkSet.add(abs);
          }
        } catch {
          // skip invalid href
        }
      }

      const text = decodeEntities(
        raw
          .replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|section|article|header|footer)>/gi, '\n')
          .replace(/<[^>]+>/g, ' ')
      )
        .replace(/[ \t]+/g, ' ')
        .replace(/\n[ \t]+/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 40_000);

      const warnings: string[] = [];
      if (text.length < 80) {
        warnings.push('This page returned very little readable text (it may require sign-in or JavaScript). You can paste the text directly instead.');
      }

      res.json({
        title,
        description,
        text,
        links: Array.from(linkSet),
        sourceUrl: currentUrl.toString(),
        warnings,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error && /private|blocked|local|credentials|http/i.test(err.message)
            ? err.message
            : 'Could not import from this URL (timeout, blocked, or connection error).',
      });
    }
  });

  // Error handler for oversized uploads and unexpected /api errors (always return JSON on API routes)
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (err?.type === 'entity.too.large') {
      res.status(413).json({ error: 'File exceeds the 40 MB upload limit.' });
      return;
    }
    if (req.path.startsWith('/api/')) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error.';
      logSystemError('error', 'server', msg, req.path);
      if (!res.headersSent) {
        res.status(Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500).json({
          error: msg || 'Internal server error.',
        });
      }
      return;
    }
    next(err);
  });

  // Ad verification: dynamic /ads.txt for Google AdSense and other ad networks (Adsterra, Media.net, Ezoic, etc.)
  app.get('/ads.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    const custom = (siteConfig.adsTxtContent || '').trim();
    if (custom) {
      res.send(custom + '\n');
      return;
    }
    const pubMatch = /^ca-(pub-\d{10,20})$/.exec(siteConfig.adsenseClientId || '');
    if (pubMatch) {
      res.send(`google.com, ${pubMatch[1]}, DIRECT, f08c47fec0942fa0\n`);
      return;
    }
    res.send('# Configure your ads.txt lines in Admin > Google Ads > ads.txt\n');
  });

  // --- E-Commerce, Subscriptions, Products & Download Quota Endpoints ---
  const DL_VISITOR_COOKIE = 'yg_dl_id';

  const getOrSetVisitorId = (req: Request, res: Response): string => {
    const existing = req.cookies?.[DL_VISITOR_COOKIE];
    if (typeof existing === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const fresh = crypto.randomBytes(16).toString('base64url');
    const secure = isHttpsRequest(req);
    const maxAge = 365 * 24 * 60 * 60;
    const attrs = secure
      ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`
      : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
    res.append('Set-Cookie', `${DL_VISITOR_COOKIE}=${encodeURIComponent(fresh)}; ${attrs}`);
    return fresh;
  };

  const getOptionalUserId = (req: Request): string | null => {
    const found = getRequestSessionToken(req);
    if (!found?.token) return null;
    const now = Date.now();
    const tokenHash = sha256HexServer(found.token);
    const stored = sessionsByHash.get(tokenHash);
    if (stored && !isSessionRevoked(found.token, tokenHash, stored.jti) && stored.expiresAt > now) {
      return stored.uid;
    }
    if (HAS_PERSISTENT_SESSION_SECRET && found.token.startsWith(SIGNED_SESSION_PREFIX)) {
      const payload = verifySignedSessionToken(found.token);
      if (payload && payload.exp > now && !isSessionRevoked(found.token, tokenHash, payload.jti)) {
        return payload.uid;
      }
    }
    return null;
  };

  const buildAdminEcommercePayload = (store: EcommerceStore) => {
    const now = Date.now();
    const paidOrders = store.orders.filter((o) => o.status === 'paid');
    const totalRevenue = Math.round(paidOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0) * 100) / 100;
    const pendingOrders = store.orders.filter((o) => o.status === 'pending').length;
    const entList = Object.values(store.entitlements).sort((a, b) => b.updatedAt - a.updatedAt);
    const activePremiumMembers = entList.filter(
      (e) => e.planId !== 'plan-free' && (e.expiresAt === null || e.expiresAt > now)
    ).length;
    return {
      rules: store.rules,
      plans: store.plans,
      products: store.products,
      orders: store.orders,
      entitlements: entList,
      currencies: store.currencies,
      fxSync: store.fxSync,
      stats: {
        totalRevenue,
        pendingOrders,
        paidOrders: paidOrders.length,
        activePremiumMembers,
      },
    };
  };

  app.get('/api/monetization/catalog', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const store = loadEcommerceStore(DATA_DIR);
    const userId = getOptionalUserId(req);
    const visitorId = getOrSetVisitorId(req, res);
    res.json({
      rules: store.rules,
      plans: store.plans.filter((p) => p.active),
      products: store.products.filter((p) => p.active),
      currencies: store.currencies.filter((c) => c.enabled || c.code === store.rules.currencyCode),
      fxSync: store.fxSync,
      member: computeMemberStatus(store, userId, visitorId),
    });
  });

  app.get('/api/monetization/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const store = loadEcommerceStore(DATA_DIR);
    const userId = getOptionalUserId(req);
    const visitorId = getOrSetVisitorId(req, res);
    res.json({
      rules: store.rules,
      currencies: store.currencies.filter((c) => c.enabled || c.code === store.rules.currencyCode),
      fxSync: store.fxSync,
      member: computeMemberStatus(store, userId, visitorId),
    });
  });

  app.post('/api/monetization/consume-download', jsonParser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const store = loadEcommerceStore(DATA_DIR);
    const userId = getOptionalUserId(req);
    const visitorId = getOrSetVisitorId(req, res);
    const rawTier = String(req.body?.tier || 'free-lite');
    const tier: 'free-lite' | 'full-hd' | 'high-compression' =
      rawTier === 'full-hd'
        ? 'full-hd'
        : rawTier === 'high-compression'
          ? 'high-compression'
          : 'free-lite';
    const result = consumeDownloadQuota(store, { userId, visitorId, tier });
    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    if (!result.allowed) {
      res.status(result.requireLogin ? 401 : tier === 'free-lite' ? 429 : 402).json({
        allowed: false,
        requireLogin: Boolean(result.requireLogin),
        reason: result.reason,
        member: result.status,
      });
      return;
    }
    res.json({
      allowed: true,
      usedCredit: Boolean(result.usedCredit),
      member: result.status,
    });
  });

  // Send any exported file to email (optionally zipped), enforcing guest 3-download -> login -> quota rules
  app.post('/api/downloads/send-email', express.json({ limit: '16mb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const toEmail = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail) || toEmail.length > 160) {
        res.status(400).json({ error: 'Please enter a valid recipient email address.' });
        return;
      }
      const rawName = String(req.body?.filename || 'download.bin').trim();
      const safeName = rawName.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+/, '').slice(0, 120) || 'download.bin';
      const mimeType = String(req.body?.mimeType || 'application/octet-stream').trim().slice(0, 120);
      const base64 = String(req.body?.fileBase64 || '').trim();
      const asZip = Boolean(req.body?.asZip);
      const rawTier = String(req.body?.tier || 'free-lite');
      const tier: 'free-lite' | 'full-hd' | 'high-compression' =
        rawTier === 'full-hd'
          ? 'full-hd'
          : rawTier === 'high-compression'
            ? 'high-compression'
            : 'free-lite';

      if (!base64) {
        res.status(400).json({ error: 'File payload is missing.' });
        return;
      }
      const cleanedB64 = base64.includes(',') ? base64.split(',').pop() || '' : base64;
      const rawBuffer = Buffer.from(cleanedB64, 'base64');
      if (rawBuffer.length === 0) {
        res.status(400).json({ error: 'Empty file cannot be emailed.' });
        return;
      }
      if (rawBuffer.length > 12 * 1024 * 1024) {
        res.status(413).json({ error: 'File is larger than the 12 MB email attachment limit. Please download directly or enable compression.' });
        return;
      }

      // Enforce guest 3-download limit -> login -> logged-in free quota -> paid/credits
      const store = loadEcommerceStore(DATA_DIR);
      const userId = getOptionalUserId(req);
      const visitorId = getOrSetVisitorId(req, res);
      const result = consumeDownloadQuota(store, { userId, visitorId, tier });
      saveEcommerceStore(DATA_DIR, store);
      scheduleExternalDbSync();

      if (!result.allowed) {
        res.status(result.requireLogin ? 401 : tier === 'free-lite' ? 429 : 402).json({
          allowed: false,
          requireLogin: Boolean(result.requireLogin),
          reason: result.reason,
          member: result.status,
        });
        return;
      }

      let attachmentBuffer: Buffer = rawBuffer;
      let attachmentName = safeName;
      let attachmentMime = mimeType;

      if (asZip && !safeName.toLowerCase().endsWith('.zip')) {
        const zip = new JSZip();
        zip.file(safeName, rawBuffer);
        const zipOut = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
        attachmentBuffer = Buffer.from(zipOut);
        const baseNoExt = safeName.replace(/\.[^.]+$/, '') || 'download';
        attachmentName = `${baseNoExt}.zip`;
        attachmentMime = 'application/zip';
      }

      const brandName = siteConfig.brandName || 'Yadvi Galaxy';
      const baseTpl = Object.values(DEFAULT_EMAIL_TEMPLATES)[0];
      const mailTpl = {
        ...baseTpl,
        subject: `Your file from ${brandName}: ${attachmentName}`,
        badgeText: asZip ? 'ZIP Attachment' : 'Direct File Delivery',
        heading: 'Your Requested File is Ready',
        greeting: 'Hello,',
        bodyText: `Attached is "${attachmentName}" (${Math.max(1, Math.round(attachmentBuffer.length / 1024))} KB)${asZip ? ' packaged inside a ZIP archive' : ''}, generated on ${brandName}.`,
        secondaryText: 'Thank you for using our studio tools! Keep this email for your records.',
        ctaLabel: '',
        showCodeBox: false,
        footerNote: `Sent securely from ${brandName}.`,
      };

      const entry = await dispatchEmail({
        provider: emailSettingsConfig.activeProvider,
        settings: emailSettingsConfig,
        template: mailTpl,
        templateId: 'test',
        to: toEmail,
        vars: { name: toEmail.split('@')[0], email: toEmail, brandName },
        attachments: [
          {
            filename: attachmentName,
            content: attachmentBuffer,
            contentType: attachmentMime,
          },
        ],
        onLog: (logEntry) => {
          emailOutbox.unshift(logEntry);
          if (emailOutbox.length > 200) emailOutbox.length = 200;
        },
      });

      res.json({
        ok: true,
        allowed: true,
        emailedAsZip: asZip,
        filename: attachmentName,
        deliveryStatus: entry.status,
        deliveryNote:
          entry.status === 'captured'
            ? 'Email queued in server preview outbox (configure SMTP/Resend/SendGrid in Admin → Email for live inbox delivery).'
            : entry.status === 'sent'
              ? `File emailed to ${toEmail}!`
              : entry.error || 'Email delivery failed.',
        member: result.status,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to email file.' });
    }
  });

  app.post('/api/monetization/checkout', jsonParser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const store = loadEcommerceStore(DATA_DIR);
    const userId = getOptionalUserId(req);
    const visitorId = getOrSetVisitorId(req, res);
    const created = createOrderFromServerCatalog(store, {
      userId,
      visitorId,
      customerName: String(req.body?.customerName || ''),
      customerEmail: String(req.body?.customerEmail || ''),
      customerPhone: String(req.body?.customerPhone || ''),
      notes: String(req.body?.notes || ''),
      paymentMethod: String(req.body?.paymentMethod || 'bank_transfer'),
      requestedItems: Array.isArray(req.body?.items) ? req.body.items : [],
    });
    if (created.error || !created.order) {
      res.status(400).json({ error: created.error || 'Could not create order.' });
      return;
    }
    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    logSystemError(
      'info',
      'admin',
      `Order ${created.order.orderNumber} (${created.order.status}) ${created.order.currencySymbol}${created.order.total.toFixed(2)}`,
      '/api/monetization/checkout'
    );
    res.status(201).json({
      order: created.order,
      autoApproved: created.order.status === 'paid',
      member: computeMemberStatus(store, userId, visitorId),
    });
  });

  app.get('/api/monetization/orders/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const store = loadEcommerceStore(DATA_DIR);
    const uid = req.user!.id;
    const email = req.user!.email.toLowerCase();
    const mine = store.orders.filter((o) => o.userId === uid || o.customerEmail.toLowerCase() === email);
    res.json({ orders: mine });
  });

  // --- Admin E-Commerce Management ---
  app.get('/api/admin/ecommerce', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildAdminEcommercePayload(loadEcommerceStore(DATA_DIR)));
  });

  app.put('/api/admin/ecommerce/rules', requireAdmin, jsonParser, async (req, res) => {
    try {
      const store = loadEcommerceStore(DATA_DIR);
      const nextRules = sanitizeRules(req.body, store.rules);
      const matchedCur = store.currencies.find((c) => c.code === nextRules.currencyCode);
      if (matchedCur) {
        nextRules.currencySymbol = matchedCur.symbol;
        store.currencies = store.currencies.map((c) =>
          c.code === matchedCur.code ? { ...c, enabled: true } : c
        );
      }
      store.rules = nextRules;
      saveEcommerceStore(DATA_DIR, store);
      const dbSync = await flushExternalDbSyncNow();
      res.json({ ...buildAdminEcommercePayload(store), dbSync });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Failed to save store rules.', '/api/admin/ecommerce/rules');
      res.status(500).json({ error: err?.message || 'Failed to save store rules.' });
    }
  });

  app.post('/api/admin/ecommerce/plans', requireAdmin, jsonParser, async (req, res) => {
    const store = loadEcommerceStore(DATA_DIR);
    const existingIdx = req.body?.id ? store.plans.findIndex((p) => p.id === String(req.body.id)) : -1;
    const nextPlan = sanitizePlan(req.body || {}, existingIdx >= 0 ? store.plans[existingIdx] : undefined);
    if (existingIdx >= 0) {
      store.plans[existingIdx] = nextPlan;
    } else {
      store.plans.push(nextPlan);
    }
    store.plans.sort((a, b) => a.sortOrder - b.sortOrder);
    saveEcommerceStore(DATA_DIR, store);
    const dbSync = await flushExternalDbSyncNow();
    res.json({ ...buildAdminEcommercePayload(store), dbSync });
  });

  app.delete('/api/admin/ecommerce/plans/:id', requireAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadEcommerceStore(DATA_DIR);
    if (id === 'plan-free') {
      res.status(400).json({ error: 'The default Free plan cannot be deleted (edit its limits instead).' });
      return;
    }
    store.plans = store.plans.filter((p) => p.id !== id);
    saveEcommerceStore(DATA_DIR, store);
    const dbSync = await flushExternalDbSyncNow();
    res.json({ ...buildAdminEcommercePayload(store), dbSync });
  });

  app.post('/api/admin/ecommerce/products', requireAdmin, jsonParser, async (req, res) => {
    const store = loadEcommerceStore(DATA_DIR);
    const existingIdx = req.body?.id ? store.products.findIndex((p) => p.id === String(req.body.id)) : -1;
    const nextProd = sanitizeProduct(req.body || {}, existingIdx >= 0 ? store.products[existingIdx] : undefined);
    if (existingIdx >= 0) {
      store.products[existingIdx] = nextProd;
    } else {
      store.products.unshift(nextProd);
    }
    saveEcommerceStore(DATA_DIR, store);
    const dbSync = await flushExternalDbSyncNow();
    res.json({ ...buildAdminEcommercePayload(store), dbSync });
  });

  app.delete('/api/admin/ecommerce/products/:id', requireAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadEcommerceStore(DATA_DIR);
    store.products = store.products.filter((p) => p.id !== id);
    saveEcommerceStore(DATA_DIR, store);
    const dbSync = await flushExternalDbSyncNow();
    res.json({ ...buildAdminEcommercePayload(store), dbSync });
  });

  app.put('/api/admin/ecommerce/orders/:id', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '') as OrderStatus;
    if (!['pending', 'paid', 'cancelled', 'refunded'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const store = loadEcommerceStore(DATA_DIR);
    const order = store.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const wasPaid = order.status === 'paid';
    order.status = nextStatus;
    if (nextStatus === 'paid' && !wasPaid) {
      order.paidAt = Date.now();
      order.approvedBy = req.user?.email || 'admin';
      applyPaidOrderEntitlements(store, order, Date.now());
      logSystemError('info', 'admin', `Approved order ${order.orderNumber} (${order.customerEmail})`, '/api/admin/ecommerce/orders');
    }
    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json(buildAdminEcommercePayload(store));
  });

  app.delete('/api/admin/ecommerce/orders/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadEcommerceStore(DATA_DIR);
    store.orders = store.orders.filter((o) => o.id !== id);
    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json(buildAdminEcommercePayload(store));
  });

  app.post('/api/admin/ecommerce/entitlements', requireAdmin, jsonParser, (req, res) => {
    const store = loadEcommerceStore(DATA_DIR);
    const rawKey = String(req.body?.key || '').trim();
    if (!rawKey) {
      res.status(400).json({ error: 'Member key (user ID or email) is required.' });
      return;
    }
    // Allow admin to enter an email directly to look up registered user
    let key = rawKey;
    let userId: string | null = rawKey.startsWith('u:') ? rawKey.slice(2) : null;
    let email = String(req.body?.email || '').trim().toLowerCase();
    let name = String(req.body?.name || '').trim();

    if (rawKey.includes('@') && !store.entitlements[rawKey]) {
      const matchedUser = Array.from(usersById.values()).find((u) => u.email.toLowerCase() === rawKey.toLowerCase());
      if (matchedUser) {
        key = `u:${matchedUser.id}`;
        userId = matchedUser.id;
        email = matchedUser.email;
        name = matchedUser.name;
      } else {
        email = rawKey.toLowerCase();
      }
    }

    if (req.body?.revoke) {
      delete store.entitlements[key];
      saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
      res.json(buildAdminEcommercePayload(store));
      return;
    }

    if (req.body?.resetQuota) {
      delete store.usage[key];
    }

    const now = Date.now();
    const existing = store.entitlements[key];
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : existing?.planId || 'plan-free';
    const plan = store.plans.find((p) => p.id === planId);
    const durationDays =
      req.body?.durationDays === null || req.body?.durationDays === ''
        ? null
        : Math.max(0, Math.min(3650, Math.round(Number(req.body?.durationDays) || 30)));
    const addCredits = Math.round(Number(req.body?.addCredits) || 0);
    const addSingleUnlocks = Math.round(Number(req.body?.addSingleUnlocks) || 0);

    store.entitlements[key] = {
      key,
      userId: userId ?? existing?.userId ?? null,
      email: email || existing?.email || '',
      name: name || existing?.name || email || key,
      planId: plan ? plan.id : existing?.planId || 'plan-free',
      planName: plan ? plan.name : existing?.planName || 'Free Starter',
      expiresAt:
        plan && plan.id !== 'plan-free'
          ? durationDays === null
            ? null
            : now + durationDays * 24 * 60 * 60 * 1000
          : existing?.expiresAt ?? null,
      allowFullQuality: plan ? plan.allowFullQuality : existing?.allowFullQuality ?? false,
      allowHighCompression: plan ? plan.allowHighCompression : existing?.allowHighCompression ?? false,
      downloadsPerPeriod: plan ? plan.downloadsPerPeriod : existing?.downloadsPerPeriod ?? store.rules.freeDownloadsLimit,
      downloadPeriod: plan ? plan.downloadPeriod : existing?.downloadPeriod ?? store.rules.freePeriod,
      credits: Math.max(0, (existing?.credits || 0) + addCredits),
      singleUnlockCredits: Math.max(0, (existing?.singleUnlockCredits || 0) + addSingleUnlocks),
      productSubscriptions: existing?.productSubscriptions,
      updatedAt: now,
    };

    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json(buildAdminEcommercePayload(store));
  });

  // --- Per-Product Subscription Override (overrides main subscription for a single product) ---
  app.put('/api/admin/ecommerce/products/:id/subscription-override', requireAdmin, jsonParser, (req, res) => {
    const id = String(req.params.id || '').trim();
    const store = loadEcommerceStore(DATA_DIR);
    const prod = store.products.find((p) => p.id === id);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (req.body?.clear === true || req.body?.subscriptionOverride === null) {
      prod.subscriptionOverride = null;
    } else {
      prod.subscriptionOverride = sanitizeProductSubscriptionOverride(
        req.body,
        prod.subscriptionOverride || undefined
      );
    }
    saveEcommerceStore(DATA_DIR, store);
    scheduleExternalDbSync();
    res.json(buildAdminEcommercePayload(store));
  });

  // --- World Currencies & Daily Live Exchange Rate Sync ---
  app.put('/api/admin/ecommerce/currencies', requireAdmin, jsonParser, async (req, res) => {
    try {
      const store = loadEcommerceStore(DATA_DIR);
      const prevDefaultCode = String(store.rules?.currencyCode || 'USD').trim().toUpperCase();
      const reqDefault =
        typeof req.body?.defaultCurrencyCode === 'string' && req.body.defaultCurrencyCode.trim()
          ? req.body.defaultCurrencyCode.trim().toUpperCase()
          : prevDefaultCode;

      const incomingCurrencies = Array.isArray(req.body?.currencies) ? req.body.currencies : store.currencies;
      const sanitized = sanitizeCurrencies(incomingCurrencies, reqDefault);
      const matchedDef = sanitized.find((c) => c.code === reqDefault);
      const finalDefaultCode = matchedDef ? matchedDef.code : prevDefaultCode;
      const finalList = matchedDef
        ? sanitized.map((c) => (c.code === finalDefaultCode ? { ...c, enabled: true } : c))
        : sanitizeCurrencies(sanitized, finalDefaultCode);

      store.currencies = finalList;
      let convertedPrices = false;
      let convertedCount = 0;
      if (req.body?.convertPrices === true && finalDefaultCode !== prevDefaultCode) {
        const conv = convertAllCatalogPrices(store, prevDefaultCode, finalDefaultCode);
        convertedPrices = true;
        convertedCount = conv.convertedCount;
        logSystemError(
          'info',
          'admin',
          `Converted ${convertedCount} subscription/product prices from ${prevDefaultCode} to ${finalDefaultCode}`,
          '/api/admin/ecommerce/currencies'
        );
      }

      if (matchedDef) {
        store.rules = {
          ...store.rules,
          currencyCode: matchedDef.code,
          currencySymbol: matchedDef.symbol,
        };
      }

      const currentFx = store.fxSync || { ...DEFAULT_FX_SYNC };
      if (req.body?.autoSyncEnabled !== undefined) {
        store.fxSync = {
          ...currentFx,
          autoSyncEnabled: Boolean(req.body.autoSyncEnabled),
        };
      } else {
        store.fxSync = currentFx;
      }
      if (req.body?.intervalHours !== undefined) {
        const ih = Number(req.body.intervalHours);
        if (Number.isFinite(ih) && ih >= 1 && ih <= 168) {
          store.fxSync = {
            ...store.fxSync,
            intervalHours: Math.round(ih),
            nextSyncAt: store.fxSync.lastSyncedAt
              ? store.fxSync.lastSyncedAt + Math.round(ih) * 60 * 60 * 1000
              : Date.now() + Math.round(ih) * 60 * 60 * 1000,
          };
        }
      }

      saveEcommerceStore(DATA_DIR, store);
      const dbSync = await flushExternalDbSyncNow();
      res.json({
        ...buildAdminEcommercePayload(store),
        dbSync,
        convertedPrices,
        convertedCount,
        previousDefaultCode: prevDefaultCode,
        defaultCurrencyCode: finalDefaultCode,
      });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Failed to update currencies.', '/api/admin/ecommerce/currencies');
      res.status(500).json({ error: err?.message || 'Failed to save currencies.' });
    }
  });

  app.post('/api/admin/ecommerce/currencies/convert-now', requireAdmin, jsonParser, async (req, res) => {
    try {
      const store = loadEcommerceStore(DATA_DIR);
      const fromCode = String(req.body?.fromCurrencyCode || '').trim().toUpperCase();
      const toCode = String(req.body?.toCurrencyCode || store.rules?.currencyCode || 'USD').trim().toUpperCase();
      if (!fromCode || !toCode || fromCode === toCode) {
        res.status(400).json({ error: 'Choose two different currency codes to convert between.' });
        return;
      }
      const targetCur = store.currencies.find((c) => c.code === toCode);
      if (!targetCur) {
        res.status(404).json({ error: `Target currency "${toCode}" not found.` });
        return;
      }
      const conv = convertAllCatalogPrices(store, fromCode, toCode);
      store.currencies = store.currencies.map((c) => (c.code === toCode ? { ...c, enabled: true } : c));
      store.rules = {
        ...store.rules,
        currencyCode: targetCur.code,
        currencySymbol: targetCur.symbol,
      };
      saveEcommerceStore(DATA_DIR, store);
      const dbSync = await flushExternalDbSyncNow();
      logSystemError(
        'info',
        'admin',
        `Converted ${conv.convertedCount} prices from ${fromCode} to ${toCode}`,
        '/api/admin/ecommerce/currencies/convert-now'
      );
      res.json({
        ...buildAdminEcommercePayload(store),
        dbSync,
        convertedPrices: true,
        convertedCount: conv.convertedCount,
        previousDefaultCode: fromCode,
        defaultCurrencyCode: toCode,
      });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Failed to convert currency prices.', '/api/admin/ecommerce/currencies/convert-now');
      res.status(500).json({ error: err?.message || 'Failed to convert currency prices.' });
    }
  });

  app.post('/api/admin/ecommerce/currencies/sync', requireAdmin, async (_req, res) => {
    try {
      const result = await syncLiveCurrencyRates(DATA_DIR);
      if (!result.ok) {
        res.status(502).json({
          error: result.error || 'Could not reach live FX rate feeds.',
          ...buildAdminEcommercePayload(result.store),
        });
        return;
      }
      const dbSync = await flushExternalDbSyncNow();
      res.json({
        syncResult: {
          ok: true,
          source: result.source,
          updatedCount: result.updatedCount,
        },
        dbSync,
        ...buildAdminEcommercePayload(result.store),
      });
    } catch (err: any) {
      logSystemError('error', 'server', err?.message || 'Live exchange rate sync failed.', '/api/admin/ecommerce/currencies/sync');
      res.status(500).json({ error: err?.message || 'Live exchange rate sync failed.' });
    }
  });

  // --- Isolated Admin Customer Order Sandbox (admin-only, never affects live data) ---
  const VALID_SANDBOX_PERSONAS = new Set<SandboxPersonaId>([
    'free_guest',
    'free_member',
    'limit_reached',
    'main_pro',
    'product_override',
  ]);

  const buildSandboxPayload = (liveStore: EcommerceStore, sb: SandboxStore) => {
    const viewStore = buildSandboxViewStore(liveStore, sb);
    const { userId, visitorId } = getSandboxIdentity(sb.persona);
    const member = computeMemberStatus(viewStore, userId, visitorId, Date.now());
    return {
      persona: sb.persona,
      rules: liveStore.rules,
      plans: liveStore.plans,
      products: liveStore.products,
      member,
      orders: sb.orders,
      events: sb.events,
    };
  };

  app.get('/api/admin/sandbox', requireAdmin, (_req, res) => {
    const liveStore = loadEcommerceStore(DATA_DIR);
    const sb = loadSandboxStore(DATA_DIR);
    res.json(buildSandboxPayload(liveStore, sb));
  });

  app.post('/api/admin/sandbox/persona', requireAdmin, jsonParser, (req, res) => {
    const rawPersona = String(req.body?.persona || 'free_member') as SandboxPersonaId;
    if (!VALID_SANDBOX_PERSONAS.has(rawPersona)) {
      res.status(400).json({ error: 'Invalid sandbox persona.' });
      return;
    }
    const liveStore = loadEcommerceStore(DATA_DIR);
    const sb = loadSandboxStore(DATA_DIR);
    applySandboxPersona(liveStore, sb, rawPersona);
    saveSandboxStore(DATA_DIR, sb);
    res.json(buildSandboxPayload(liveStore, sb));
  });

  app.post('/api/admin/sandbox/checkout', requireAdmin, jsonParser, (req, res) => {
    const liveStore = loadEcommerceStore(DATA_DIR);
    const sb = loadSandboxStore(DATA_DIR);
    const requestedItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const result = createSandboxOrder(liveStore, sb, {
      customerName: req.body?.customerName,
      customerEmail: req.body?.customerEmail,
      paymentMethod: req.body?.paymentMethod,
      autoApprove: Boolean(req.body?.autoApprove),
      requestedItems,
    });
    saveSandboxStore(DATA_DIR, sb);
    if (result.error || !result.order) {
      res.status(400).json({ error: result.error || 'Sandbox checkout failed.', sandbox: buildSandboxPayload(liveStore, sb) });
      return;
    }
    res.json({ order: result.order, sandbox: buildSandboxPayload(liveStore, sb) });
  });

  app.put('/api/admin/sandbox/orders/:id', requireAdmin, jsonParser, (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const nextStatus = String(req.body?.status || '') as OrderStatus;
    if (!['pending', 'paid', 'cancelled', 'refunded'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const liveStore = loadEcommerceStore(DATA_DIR);
    const sb = loadSandboxStore(DATA_DIR);
    const order = sb.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'Sandbox order not found.' });
      return;
    }
    const wasPaid = order.status === 'paid';
    order.status = nextStatus;
    if (nextStatus === 'paid' && !wasPaid) {
      order.paidAt = Date.now();
      order.approvedBy = `sandbox:${req.user?.email || 'admin'}`;
      const viewStore = buildSandboxViewStore(liveStore, sb);
      applyPaidOrderEntitlements(viewStore, order, Date.now());
      sb.entitlements = viewStore.entitlements;
      logSandboxEvent(sb, 'order_approve', 'ok', 200, `Sandbox order ${order.orderNumber} approved & entitlements applied.`);
    } else {
      logSandboxEvent(sb, 'order_update', 'ok', 200, `Sandbox order ${order.orderNumber} marked as ${nextStatus}.`);
    }
    saveSandboxStore(DATA_DIR, sb);
    res.json(buildSandboxPayload(liveStore, sb));
  });

  app.post('/api/admin/sandbox/consume-download', requireAdmin, jsonParser, (req, res) => {
    const tier = String(req.body?.tier || 'free-lite');
    if (tier !== 'free-lite' && tier !== 'full-hd' && tier !== 'high-compression') {
      res.status(400).json({ error: 'Invalid download tier.' });
      return;
    }
    const liveStore = loadEcommerceStore(DATA_DIR);
    const sb = loadSandboxStore(DATA_DIR);
    const viewStore = buildSandboxViewStore(liveStore, sb);
    const { userId, visitorId } = getSandboxIdentity(sb.persona);
    const outcome = consumeDownloadQuota(viewStore, {
      userId,
      visitorId,
      tier,
    });
    sb.entitlements = viewStore.entitlements;
    sb.usage = viewStore.usage;
    const httpCode = outcome.allowed ? 200 : tier === 'free-lite' ? 429 : 402;
    logSandboxEvent(
      sb,
      `download:${tier}`,
      outcome.allowed ? 'ok' : 'blocked',
      httpCode,
      outcome.allowed
        ? `Allowed sandbox download (${tier})${outcome.usedCredit ? ' using 1 credit/unlock' : ''}.`
        : outcome.reason || `Blocked sandbox download (${tier}).`
    );
    saveSandboxStore(DATA_DIR, sb);
    res.status(httpCode).json({
      allowed: outcome.allowed,
      reason: outcome.reason,
      usedCredit: outcome.usedCredit,
      member: outcome.status,
      sandbox: buildSandboxPayload(liveStore, sb),
    });
  });

  app.post('/api/admin/sandbox/reset', requireAdmin, (_req, res) => {
    const liveStore = loadEcommerceStore(DATA_DIR);
    const fresh = createDefaultSandboxStore();
    logSandboxEvent(fresh, 'reset', 'ok', 200, 'Sandbox reset cleanly. All simulated orders, entitlements, and usage cleared.');
    saveSandboxStore(DATA_DIR, fresh);
    res.json(buildSandboxPayload(liveStore, fresh));
  });

  // SEO: robots.txt & dynamic sitemap.xml listing all editors, 10 menus & all individual converters
  app.get('/robots.txt', (req, res) => {
    const origin = getBaseOrigin(req);
    res.type('text/plain; charset=utf-8');
    res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = getBaseOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const urls = getAllSeoRoutes(siteConfig.toolOverrides, getPublishedCmsItems())
      .map((r) => {
        const loc = escapeHtmlAttr(`${origin}${r.path}`);
        return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`;
      })
      .join('\n');
    res.type('application/xml; charset=utf-8');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
    );
  });

  const isHtmlRoute = (p: string) =>
    !p.startsWith('/api/') &&
    !p.startsWith('/auth/') &&
    !p.startsWith('/@') &&
    !p.startsWith('/src/') &&
    !p.startsWith('/node_modules/') &&
    !path.extname(p);

  const distDir = path.resolve(ROOT_DIR, 'dist');
  const distIndexPath = path.resolve(distDir, 'index.html');
  const serveProduction =
    isProduction || (process.env.DISABLE_HMR !== 'true' && fs.existsSync(distIndexPath));

  // Dedicated same-origin .js endpoint for pdf.js worker in both dev and production
  let pdfWorkerCache: { path: string; raw: Buffer; gz: Buffer } | null = null;
  app.get('/pdf.worker.min.js', (req, res) => {
    const prodWorkerPath = path.resolve(distDir, 'pdf.worker.min.js');
    const pkgWorkerPath = path.resolve(
      ROOT_DIR,
      'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'
    );
    const targetPath = fs.existsSync(prodWorkerPath) ? prodWorkerPath : pkgWorkerPath;
    if (!fs.existsSync(targetPath)) {
      res.status(404).type('text/plain; charset=utf-8').send('PDF worker not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (acceptEnc.includes('gzip')) {
      if (!pdfWorkerCache || pdfWorkerCache.path !== targetPath) {
        const raw = fs.readFileSync(targetPath);
        pdfWorkerCache = { path: targetPath, raw, gz: zlib.gzipSync(raw, { level: 6 }) };
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(pdfWorkerCache.gz);
      return;
    }
    res.sendFile(targetPath);
  });

  if (!serveProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(async (req, res, next) => {
      if (req.method === 'GET' && isHtmlRoute(req.path) && (req.headers.accept || '').includes('text/html')) {
        try {
          const template = fs.readFileSync(path.resolve(ROOT_DIR, 'index.html'), 'utf8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, template);
          const withSeo = injectRouteSeo(transformed, req.path, getBaseOrigin(req));
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(withSeo);
          return;
        } catch (err) {
          next(err);
          return;
        }
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(distIndexPath)) {
      const distIndex = fs.readFileSync(distIndexPath, 'utf8');
      const gzipAssetCache = new Map<string, { raw: Buffer; gz: Buffer; contentType: string }>();
      const MAX_GZIP_CACHE_ITEMS = 120;

      // Serve gzip-compressed hashed Vite assets with immutable long-term caching.
      app.use('/assets', (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const safeRel = req.path.replace(/^\/+/, '');
        if (!safeRel || safeRel.includes('..') || safeRel.includes('\\')) return next();
        const ext = path.extname(safeRel).toLowerCase();
        if (ext !== '.js' && ext !== '.mjs' && ext !== '.css' && ext !== '.svg') return next();
        const fullPath = path.resolve(distDir, 'assets', safeRel);
        if (!fullPath.startsWith(path.resolve(distDir, 'assets') + path.sep)) return next();
        if (!fs.existsSync(fullPath)) return next();

        const contentType =
          ext === '.css'
            ? 'text/css; charset=utf-8'
            : ext === '.svg'
              ? 'image/svg+xml'
              : 'application/javascript; charset=utf-8';
        let entry = gzipAssetCache.get(fullPath);
        if (!entry) {
          const raw = fs.readFileSync(fullPath);
          const gz = raw.length >= 1024 ? zlib.gzipSync(raw, { level: 6 }) : raw;
          entry = { raw, gz, contentType };
          if (gzipAssetCache.size >= MAX_GZIP_CACHE_ITEMS) {
            const firstKey = gzipAssetCache.keys().next().value;
            if (firstKey) gzipAssetCache.delete(firstKey);
          }
          gzipAssetCache.set(fullPath, entry);
        }

        res.setHeader('Content-Type', entry.contentType);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Vary', 'Accept-Encoding');
        const acceptEnc = String(req.headers['accept-encoding'] || '');
        if (acceptEnc.includes('gzip') && entry.raw.length >= 1024) {
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', String(entry.gz.length));
          if (req.method === 'HEAD') {
            res.status(200).end();
            return;
          }
          res.status(200).end(entry.gz);
          return;
        }
        res.setHeader('Content-Length', String(entry.raw.length));
        if (req.method === 'HEAD') {
          res.status(200).end();
          return;
        }
        res.status(200).end(entry.raw);
      });

      app.use(
        express.static(distDir, {
          index: false,
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.mjs') || filePath.endsWith('.js')) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            }
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=86400');
            }
          },
        })
      );
      app.get('*', (req, res) => {
        const ext = path.extname(req.path).toLowerCase();
        if (
          req.path.startsWith('/assets/') ||
          (ext &&
            [
              '.js',
              '.mjs',
              '.css',
              '.map',
              '.wasm',
              '.png',
              '.jpg',
              '.jpeg',
              '.webp',
              '.gif',
              '.svg',
              '.ico',
              '.woff',
              '.woff2',
              '.ttf',
              '.json',
            ].includes(ext))
        ) {
          res.status(404).type('text/plain; charset=utf-8').send('Asset not found');
          return;
        }
        const withSeo = injectRouteSeo(distIndex, req.path, getBaseOrigin(req));
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Vary', 'Accept-Encoding');
        const acceptEnc = String(req.headers['accept-encoding'] || '');
        if (acceptEnc.includes('gzip')) {
          const gz = zlib.gzipSync(Buffer.from(withSeo, 'utf8'), { level: 5 });
          res.setHeader('Content-Encoding', 'gzip');
          res.status(200).end(gz);
          return;
        }
        res.status(200).send(withSeo);
      });
    } else {
      console.error(
        `Missing production build at ${distIndexPath}. Run "npm run build" before starting in production mode.`
      );
      app.get('*', (_req, res) => {
        res
          .status(503)
          .type('text/html; charset=utf-8')
          .send(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Build Required</title></head>' +
              '<body style="font-family:system-ui,sans-serif;padding:2rem;max-width:640px;margin:0 auto">' +
              '<h1>Production build missing</h1>' +
              '<p>Run <code>npm run build</code> in your hosting panel terminal (or SSH), then restart the Node.js app.</p>' +
              '</body></html>'
          );
      });
    }
  }

  // Daily Live Exchange Rate Auto-Sync (runs non-blocking on startup if stale + checks every 30 min)
  let fxSyncInFlight = false;
  const runScheduledFxSync = async () => {
    if (fxSyncInFlight) return;
    const store = loadEcommerceStore(DATA_DIR);
    if (!store.fxSync?.autoSyncEnabled) return;
    const now = Date.now();
    const intervalMs = Math.max(1, store.fxSync.intervalHours || 24) * 60 * 60 * 1000;
    const due =
      !store.fxSync.lastSyncedAt ||
      (store.fxSync.nextSyncAt ? now >= store.fxSync.nextSyncAt : now - store.fxSync.lastSyncedAt >= intervalMs);
    if (!due) return;
    fxSyncInFlight = true;
    try {
      const result = await syncLiveCurrencyRates(DATA_DIR);
      if (result.ok) {
        console.log(`[FX Sync] Updated ${result.updatedCount} live currency rates from ${result.source}`);
      } else {
        console.warn(`[FX Sync] Live currency rate refresh failed: ${result.error}`);
      }
    } catch (err: any) {
      console.warn(`[FX Sync] Unexpected error: ${err?.message || err}`);
    } finally {
      fxSyncInFlight = false;
    }
  };
  const fxStartupTimer = setTimeout(() => {
    void runScheduledFxSync();
  }, 6000);
  fxStartupTimer.unref?.();
  const fxIntervalTimer = setInterval(() => {
    void runScheduledFxSync();
  }, 30 * 60 * 1000);
  fxIntervalTimer.unref?.();

  // Automatic 24-Hour Backup Archive (30-day rolling cycle) + Auto-Failover Monitor
  const runAutoDailyBackup = () => {
    if (!externalDbBootRestoreDone) return;
    try {
      const fo = loadFailoverStore(DATA_DIR);
      const now = Date.now();
      const due = !fo.lastAutoBackupAt || now - fo.lastAutoBackupAt >= 24 * 60 * 60 * 1000;
      if (!due) return;
      const summary = createBackupSnapshot(DATA_DIR, collectLiveBackupTables(), 'auto_24h');
      fo.lastAutoBackupAt = now;
      saveFailoverStore(DATA_DIR, fo);
      scheduleExternalDbSync();
      console.log(`[Backup] Created daily 30-day rotating backup: ${summary.id}`);
    } catch (err: any) {
      console.warn(`[Backup] Auto daily backup warning: ${err?.message || err}`);
    }
  };
  const backupStartupTimer = setTimeout(() => runAutoDailyBackup(), 9000);
  backupStartupTimer.unref?.();
  const backupIntervalTimer = setInterval(() => runAutoDailyBackup(), 15 * 60 * 1000);
  backupIntervalTimer.unref?.();

  const failoverTimer = setInterval(() => {
    void runFailoverHealthPass(false);
  }, 60 * 1000);
  failoverTimer.unref?.();

  const runEnvDbStartupCheck = async () => {
    const envCfg = getEnvDbConfig();
    if (envCfg.preferredEngine !== 'mysql' && envCfg.preferredEngine !== 'postgresql') {
      externalDbBootRestoreDone = true;
      return;
    }
    const engine = envCfg.preferredEngine;
    const ep = engine === 'mysql' ? envCfg.mysql : envCfg.postgres;
    try {
      const res = await testExternalDbConnection(engine, {
        enabled: true,
        host: ep.host,
        port: ep.port,
        database: ep.database,
        user: ep.user,
        ssl: ep.ssl,
      });
      envDbStartupStatus = {
        checkedAt: Date.now(),
        engine,
        ok: res.ok,
        message: res.message,
        latencyMs: res.latencyMs,
        hints: res.hints,
      };
      if (!res.ok) {
        console.warn(`[DB] Failed to connect to ${engine.toUpperCase()} from .env: ${res.message}`);
        logSystemError('warn', 'server', `Startup ${engine.toUpperCase()} .env connection failed: ${res.message}`, 'startup');
        return;
      }

      console.log(`[DB] Connected to ${engine.toUpperCase()} from .env (${ep.user}@${ep.host}:${ep.port}/${ep.database}) in ${res.latencyMs}ms`);

      // STEP 1: DB-first restore so a fresh GitHub import NEVER wipes saved AdSense, ads.txt, CMS, or store data.
      let dbStateHasData = false;
      try {
        const loaded = await loadExternalDbState(engine, {
          enabled: true,
          host: ep.host,
          port: ep.port,
          database: ep.database,
          user: ep.user,
          ssl: ep.ssl,
        });
        dbStateHasData = loaded.hasAnyData;

        // 1a. Site config + AdSense + ads.txt
        if (loaded.siteConfig || loaded.adsTxtEntry) {
          const dbSite = loaded.siteConfig || {};
          const dbAds = loaded.adsTxtEntry;
          const dbHasAds = Boolean(
            dbAds?.adsenseClientId ||
              dbAds?.adsTxtContent?.trim() ||
              dbSite.adsenseClientId ||
              dbSite.adsTxtContent?.trim()
          );
          const localHasAds = Boolean(siteConfig.adsenseClientId || siteConfig.adsTxtContent?.trim());
          const dbSiteUpdated = Number(dbAds?.updatedAt || dbSite.updatedAt || 0);
          const localSiteUpdated = Number(siteConfig.updatedAt || 0);

          if (!hadSiteConfigAtBoot || (!localHasAds && dbHasAds) || (dbSiteUpdated > localSiteUpdated)) {
            const mergedInput: Record<string, any> = {
              ...siteConfig,
              ...dbSite,
            };
            if (dbAds) {
              mergedInput.adsenseEnabled = dbAds.adsenseEnabled;
              mergedInput.adsenseClientId = dbAds.adsenseClientId || mergedInput.adsenseClientId || '';
              mergedInput.adsTxtContent = dbAds.adsTxtContent || mergedInput.adsTxtContent || '';
              if (Array.isArray(dbAds.adSlots) && dbAds.adSlots.length > 0) {
                mergedInput.adSlots = dbAds.adSlots;
              }
            }
            siteConfig = mergeAndSanitizeSiteConfig(mergedInput, siteConfig);
            if (dbSiteUpdated > 0) siteConfig.updatedAt = dbSiteUpdated;
            saveSiteConfig();
            console.log(`[DB Restore] Restored site config, AdSense & ads.txt from ${engine.toUpperCase()}`);
          } else {
            // Preserve ads.txt and logo/favicon images if local hydrated .env defaults without DB images
            let patched = false;
            if (dbHasAds && localHasAds) {
              if (!siteConfig.adsenseClientId && (dbAds?.adsenseClientId || dbSite.adsenseClientId)) {
                siteConfig.adsenseClientId = String(dbAds?.adsenseClientId || dbSite.adsenseClientId);
                patched = true;
              }
              if (!siteConfig.adsTxtContent?.trim() && (dbAds?.adsTxtContent?.trim() || dbSite.adsTxtContent?.trim())) {
                siteConfig.adsTxtContent = sanitizeAdsTxtContent(dbAds?.adsTxtContent || dbSite.adsTxtContent || '');
                patched = true;
              }
            }
            const logoFields: Array<keyof SiteConfig> = [
              'logoUrl',
              'faviconUrl',
              'logoImageEnabled',
              'logoTextEnabled',
              'logoTextPosition',
              'logoTextFirstColor',
              'logoTextAccentColor',
              'logoFontFamily',
              'logoFontSize',
              'logoFontWeight',
              'logoTaglineEnabled',
              'logoTaglineText',
              'logoTaglineColor',
            ];
            const needLogoBackfill =
              (!siteConfig.logoUrl && Boolean(dbSite.logoUrl)) ||
              (!siteConfig.faviconUrl && Boolean(dbSite.faviconUrl));
            if (needLogoBackfill) {
              const logoPatch: Record<string, any> = {};
              for (const k of logoFields) {
                if (dbSite[k] !== undefined) {
                  logoPatch[k] = dbSite[k];
                }
              }
              siteConfig = mergeAndSanitizeSiteConfig(logoPatch, siteConfig);
              patched = true;
            }
            if (patched) {
              saveSiteConfig();
              console.log(`[DB Restore] Backfilled missing AdSense/logo fields from ${engine.toUpperCase()}`);
            }
          }
        }

        // 1b. Non-secret Email & Auth settings
        let authEmailRestored = false;
        if (loaded.emailSettings) {
          const dbEmailUpdated = Number(loaded.emailSettings.updatedAt || 0);
          if (!hadAuthEmailAtBoot || dbEmailUpdated > Number(emailSettingsConfig.updatedAt || 0)) {
            emailSettingsConfig = sanitizeEmailSettings(loaded.emailSettings, emailSettingsConfig);
            if (dbEmailUpdated > 0) emailSettingsConfig.updatedAt = dbEmailUpdated;
            authEmailRestored = true;
          }
        }
        if (loaded.authMethods) {
          const dbAuthUpdated = Number(loaded.authMethods.updatedAt || 0);
          if (!hadAuthEmailAtBoot || dbAuthUpdated > Number(authMethodsConfig.updatedAt || 0)) {
            authMethodsConfig = sanitizeAuthMethods(loaded.authMethods, authMethodsConfig);
            if (dbAuthUpdated > 0) authMethodsConfig.updatedAt = dbAuthUpdated;
            authEmailRestored = true;
          }
        }
        if (loaded.emailTemplates && (!hadAuthEmailAtBoot || Number(loaded.emailSettings?.updatedAt || 0) >= Number(emailSettingsConfig.updatedAt || 0))) {
          emailTemplatesConfig = sanitizeEmailTemplates(loaded.emailTemplates, emailTemplatesConfig);
          authEmailRestored = true;
        }
        if (authEmailRestored) {
          saveAuthEmailConfig();
          console.log(`[DB Restore] Restored email, templates & auth settings from ${engine.toUpperCase()}`);
        }

        // 1c. CMS pages & posts
        if (Array.isArray(loaded.cmsItems) && loaded.cmsItems.length > 0 && (!hadCmsAtBoot || cmsItems.size === 0)) {
          cmsItems.clear();
          for (const raw of loaded.cmsItems) {
            if (!raw?.id || !raw?.slug || !raw?.title) continue;
            const type: CmsContentType = raw.type === 'page' ? 'page' : 'post';
            const status: CmsContentStatus = raw.status === 'published' ? 'published' : 'draft';
            cmsItems.set(String(raw.id), {
              id: String(raw.id),
              type,
              title: String(raw.title).slice(0, 180),
              slug: String(raw.slug).slice(0, 80),
              excerpt: String(raw.excerpt || '').slice(0, 500),
              contentHtml: String(raw.contentHtml || '').slice(0, 400_000),
              featuredImage: sanitizeSafeUrl(raw.featuredImage, true),
              videoUrl: sanitizeSafeUrl(raw.videoUrl, false),
              category: String(raw.category || (type === 'post' ? 'Guides' : '')).slice(0, 60),
              tags: Array.isArray(raw.tags) ? raw.tags.map((t: any) => String(t || '').trim()).filter(Boolean).slice(0, 15) : [],
              author: String(raw.author || 'Admin').slice(0, 80),
              status,
              seoTitle: String(raw.seoTitle || '').slice(0, 120),
              seoDescription: String(raw.seoDescription || '').slice(0, 220),
              showInFooter: Boolean(raw.showInFooter),
              createdAt: Number(raw.createdAt) || Date.now(),
              updatedAt: Number(raw.updatedAt) || Date.now(),
              publishedAt: raw.publishedAt ? Number(raw.publishedAt) : undefined,
            });
          }
          saveCmsContent();
          console.log(`[DB Restore] Restored ${cmsItems.size} CMS pages/posts from ${engine.toUpperCase()}`);
        }

        // 1d. E-commerce store (rules, default currency, fxSync, plans, products, currencies, orders, entitlements)
        if (loaded.ecommerce) {
          const eco = loadEcommerceStore(DATA_DIR);
          const dbEco = loaded.ecommerce;
          const localDefCode = String(eco.rules?.currencyCode || 'USD').toUpperCase();
          const dbDefCode = String(dbEco.rules?.currencyCode || 'USD').toUpperCase();
          const shouldRestoreEco =
            !hadEcoFileAtBoot ||
            dbEco.maxUpdatedAt >= Number(eco.updatedAt || 0) ||
            (localDefCode === 'USD' && dbDefCode !== 'USD');

          if (shouldRestoreEco) {
            if (dbEco.rules) {
              eco.rules = sanitizeRules(dbEco.rules, eco.rules);
              if (dbEco.rules.fxSync && typeof dbEco.rules.fxSync === 'object') {
                eco.fxSync = sanitizeFxSync(dbEco.rules.fxSync);
              }
            }
            if (Array.isArray(dbEco.plans) && dbEco.plans.length > 0) {
              eco.plans = dbEco.plans.map((p: any) => sanitizePlan(p)).sort((a, b) => a.sortOrder - b.sortOrder);
            }
            if (Array.isArray(dbEco.products) && dbEco.products.length > 0) {
              eco.products = dbEco.products.map((p: any) => sanitizeProduct(p));
            }
            if (Array.isArray(dbEco.currencies) && dbEco.currencies.length > 0) {
              eco.currencies = sanitizeCurrencies(dbEco.currencies, eco.rules.currencyCode);
            }
            if (Array.isArray(dbEco.orders) && dbEco.orders.length > 0) {
              eco.orders = dbEco.orders as any;
            }
            if (dbEco.entitlements && Object.keys(dbEco.entitlements).length > 0) {
              eco.entitlements = dbEco.entitlements as any;
            }
            eco.updatedAt = dbEco.maxUpdatedAt || Date.now();
            saveEcommerceStore(DATA_DIR, eco, { preserveUpdatedAt: true });
            console.log(`[DB Restore] Restored store catalog, currencies & orders from ${engine.toUpperCase()} (default: ${eco.rules.currencyCode})`);
          }
        }

        // 1e. DB Sync schedule, history & non-secret target toggles (preserves local/.env passwords)
        if (loaded.dbSyncSettings) {
          const localSync = loadDbSyncStore(DATA_DIR);
          const dbSync = loaded.dbSyncSettings;
          const localTs = Number(localSync.updatedAt || localSync.lastSyncAt || 0);
          const dbTs = Number(dbSync.updatedAt || 0);
          const localLooksDefault =
            localSync.targets.filter((t) => !t.builtIn && !t.id.endsWith('-env')).length === 0 &&
            !localSync.schedule.enabled &&
            localSync.history.length === 0;
          if (!hadDbSyncAtBoot || dbTs >= localTs || localLooksDefault) {
            localSync.schedule.enabled = Boolean(dbSync.enabled);
            localSync.schedule.defaultIntervalMinutes = Math.max(
              1,
              Math.min(1440, Math.round(Number(dbSync.defaultIntervalMinutes) || 15))
            );
            localSync.schedule.dailyTimes = sanitizeDailyTimes(dbSync.dailyTimes);
            if (dbSync.lastScheduledRunAt !== undefined) {
              localSync.schedule.lastScheduledRunAt = dbSync.lastScheduledRunAt ?? null;
            }
            if (typeof dbSync.lastDailySlotKey === 'string') {
              localSync.schedule.lastDailySlotKey = dbSync.lastDailySlotKey;
            }
            if (Array.isArray(dbSync.targetsMeta)) {
              for (const rawMeta of dbSync.targetsMeta) {
                if (!rawMeta || typeof rawMeta !== 'object' || typeof rawMeta.id !== 'string') continue;
                const safeMeta = {
                  id: rawMeta.id,
                  label: rawMeta.label,
                  engine: rawMeta.engine,
                  enabled: Boolean(rawMeta.enabled),
                  autoSync: Boolean(rawMeta.autoSync),
                  intervalMinutes: rawMeta.intervalMinutes ?? null,
                  host: rawMeta.host || '',
                  port: Number(rawMeta.port) || 0,
                  database: rawMeta.database || '',
                  user: rawMeta.user || '',
                  ssl: Boolean(rawMeta.ssl),
                  localFolder: rawMeta.localFolder,
                  formats: Array.isArray(rawMeta.formats) ? rawMeta.formats : undefined,
                  builtIn: Boolean(rawMeta.builtIn),
                  lastSyncAt: rawMeta.lastSyncAt ?? null,
                  lastSyncOk: rawMeta.lastSyncOk ?? null,
                  lastSyncMessage: typeof rawMeta.lastSyncMessage === 'string' ? rawMeta.lastSyncMessage : '',
                  createdAt: Number(rawMeta.createdAt) || Date.now(),
                };
                const existingIdx = localSync.targets.findIndex((t) => t.id === safeMeta.id);
                if (existingIdx >= 0) {
                  // Preserve server-side / .env password — never overwrite from DB metadata
                  const existing = localSync.targets[existingIdx];
                  localSync.targets[existingIdx] = normalizeDbSyncTarget(
                    { ...safeMeta, engine: existing.engine },
                    existing
                  );
                } else if (localSync.targets.length < 25) {
                  localSync.targets.push(normalizeDbSyncTarget({ ...safeMeta, password: '' }));
                }
              }
            }
            const candSource = String(dbSync.sourceTargetId || 'local').trim();
            localSync.schedule.sourceTargetId =
              candSource === 'local' || localSync.targets.some((t) => t.id === candSource)
                ? candSource
                : 'local';
            if (Array.isArray(dbSync.history) && (localSync.history.length === 0 || dbTs >= localTs)) {
              localSync.history = dbSync.history.slice(0, 60) as any;
            }
            if (dbSync.lastBackupAt !== undefined && (!localSync.lastBackupAt || Number(dbSync.lastBackupAt) > localSync.lastBackupAt)) {
              localSync.lastBackupAt = dbSync.lastBackupAt ?? null;
            }
            if (dbSync.lastSyncAt !== undefined && (!localSync.lastSyncAt || Number(dbSync.lastSyncAt) >= localSync.lastSyncAt)) {
              localSync.lastSyncAt = dbSync.lastSyncAt ?? null;
            }
            if (typeof dbSync.lastSyncSummary === 'string' && dbSync.lastSyncSummary && (!localSync.lastSyncSummary || dbTs >= localTs)) {
              localSync.lastSyncSummary = dbSync.lastSyncSummary;
            }
            localSync.updatedAt = dbTs || Date.now();
            saveDbSyncStore(DATA_DIR, localSync, { preserveUpdatedAt: true });
            console.log(`[DB Restore] Restored DB sync & auto-mirror options from ${engine.toUpperCase()} (autoSync: ${localSync.schedule.enabled ? 'ON' : 'OFF'})`);
          }
        }

        // 1f. Corruption / Downtime Failover Guard settings
        if (loaded.failoverSettings) {
          const localFo = loadFailoverStore(DATA_DIR);
          const dbFo = loaded.failoverSettings;
          const localFoTs = Number(localFo.updatedAt || 0);
          const dbFoTs = Number(dbFo.updatedAt || 0);
          const localFoLooksDefault =
            !localFo.enabled && localFo.events.length === 0 && !localFo.lastAutoBackupAt;
          if (!hadFailoverAtBoot || dbFoTs >= localFoTs || localFoLooksDefault) {
            localFo.enabled = Boolean(dbFo.enabled);
            localFo.primaryTargetId = String(dbFo.primaryTargetId || localFo.primaryTargetId || 'local-nodejs-primary');
            localFo.activeTargetId = String(dbFo.activeTargetId || localFo.activeTargetId || 'local-nodejs-primary');
            if (Array.isArray(dbFo.standbyOrder) && dbFo.standbyOrder.length > 0) {
              localFo.standbyOrder = dbFo.standbyOrder.filter((x) => typeof x === 'string' && x.trim().length > 0);
            }
            localFo.failureThreshold = Math.max(1, Math.min(10, Math.round(Number(dbFo.failureThreshold) || 2)));
            localFo.autoFailback = Boolean(dbFo.autoFailback);
            localFo.checkIntervalSeconds = Math.max(15, Math.min(3600, Math.round(Number(dbFo.checkIntervalSeconds) || 60)));
            if (dbFo.lastAutoBackupAt !== undefined && (!localFo.lastAutoBackupAt || Number(dbFo.lastAutoBackupAt) > localFo.lastAutoBackupAt)) {
              localFo.lastAutoBackupAt = dbFo.lastAutoBackupAt ?? null;
            }
            if (dbFo.health && typeof dbFo.health === 'object' && Object.keys(dbFo.health).length > 0) {
              localFo.health = dbFo.health as any;
            }
            if (Array.isArray(dbFo.events) && dbFo.events.length > 0 && (localFo.events.length === 0 || dbFoTs >= localFoTs)) {
              localFo.events = dbFo.events.slice(0, 80) as any;
            }
            localFo.updatedAt = dbFoTs || Date.now();
            saveFailoverStore(DATA_DIR, localFo, { preserveUpdatedAt: true });
            console.log(`[DB Restore] Restored Failover Guard settings from ${engine.toUpperCase()} (enabled: ${localFo.enabled ? 'ON' : 'OFF'})`);
          }
        }

        // 1g. Analytics events (only restore if local store is currently empty)
        if (
          Array.isArray(loaded.analyticsEvents) &&
          loaded.analyticsEvents.length > 0 &&
          loadAnalyticsEvents(DATA_DIR).length === 0
        ) {
          replaceAnalyticsEvents(DATA_DIR, loaded.analyticsEvents as any);
          console.log(`[DB Restore] Restored ${loaded.analyticsEvents.length} analytics events from ${engine.toUpperCase()}`);
        }

        // 1h. Customer accounts & custom profile details (preserve credentials and custom profile fields across GitHub upgrades)
        if (Array.isArray(loaded.users) && loaded.users.length > 0) {
          let usersRestored = 0;
          for (const dbUser of loaded.users) {
            if (!dbUser || typeof dbUser.id !== 'string' || typeof dbUser.email !== 'string') continue;
            const emailKey = dbUser.email.trim().toLowerCase();
            if (!emailKey) continue;
            const existing = usersById.get(dbUser.id) || usersByEmail.get(emailKey);
            const dbUpdatedAt = Number(dbUser.updatedAt || dbUser.createdAt || 0);
            const localUpdatedAt = Number(existing?.updatedAt || existing?.createdAt || 0);
            if (!existing) {
              const restoredUser: StoredUser = {
                id: dbUser.id,
                name: String(dbUser.name || emailKey.split('@')[0]).slice(0, 80),
                email: emailKey,
                role: dbUser.role === 'admin' ? 'admin' : 'customer',
                phone: dbUser.phone || '',
                company: dbUser.company || '',
                notes: dbUser.notes || '',
                jobTitle: dbUser.jobTitle || '',
                website: dbUser.website || '',
                address: dbUser.address || '',
                city: dbUser.city || '',
                state: dbUser.state || '',
                country: dbUser.country || '',
                postalCode: dbUser.postalCode || '',
                taxId: dbUser.taxId || '',
                bio: dbUser.bio || '',
                avatarUrl: dbUser.avatarUrl || '',
                customFields: sanitizeCustomFieldsMap(dbUser.customFields),
                passwordSalt: dbUser.passwordSalt || '',
                passwordHash: dbUser.passwordHash || '',
                createdAt: Number(dbUser.createdAt) || Date.now(),
                updatedAt: dbUpdatedAt || Date.now(),
              };
              usersById.set(restoredUser.id, restoredUser);
              usersByEmail.set(emailKey, restoredUser);
              usersRestored += 1;
            } else if (dbUpdatedAt > localUpdatedAt || (!existing.passwordHash && dbUser.passwordHash)) {
              existing.name = String(dbUser.name || existing.name).slice(0, 80);
              existing.role = dbUser.role === 'admin' ? 'admin' : 'customer';
              existing.phone = dbUser.phone ?? existing.phone ?? '';
              existing.company = dbUser.company ?? existing.company ?? '';
              existing.notes = dbUser.notes ?? existing.notes ?? '';
              existing.jobTitle = dbUser.jobTitle ?? existing.jobTitle ?? '';
              existing.website = dbUser.website ?? existing.website ?? '';
              existing.address = dbUser.address ?? existing.address ?? '';
              existing.city = dbUser.city ?? existing.city ?? '';
              existing.state = dbUser.state ?? existing.state ?? '';
              existing.country = dbUser.country ?? existing.country ?? '';
              existing.postalCode = dbUser.postalCode ?? existing.postalCode ?? '';
              existing.taxId = dbUser.taxId ?? existing.taxId ?? '';
              existing.bio = dbUser.bio ?? existing.bio ?? '';
              existing.avatarUrl = dbUser.avatarUrl ?? existing.avatarUrl ?? '';
              if (dbUser.customFields && Object.keys(dbUser.customFields).length > 0) {
                existing.customFields = sanitizeCustomFieldsMap(dbUser.customFields);
              }
              if (dbUser.passwordSalt && dbUser.passwordHash) {
                existing.passwordSalt = dbUser.passwordSalt;
                existing.passwordHash = dbUser.passwordHash;
              }
              existing.updatedAt = Math.max(dbUpdatedAt, localUpdatedAt);
              usersRestored += 1;
            }
          }
          if (usersRestored > 0) {
            saveUsers();
            console.log(`[DB Restore] Restored/merged ${usersRestored} customer profile(s) from ${engine.toUpperCase()}`);
          }
        }

        // 1i. Customer Wallet files & binary attachments
        if (Array.isArray(loaded.vaultFiles) && loaded.vaultFiles.length > 0) {
          fs.mkdirSync(VAULT_DIR, { recursive: true });
          const nowMs = Date.now();
          let restoredVaultCount = 0;
          for (const vf of loaded.vaultFiles) {
            if (!vf || typeof vf.id !== 'string' || Number(vf.expiresAt || 0) <= nowMs) continue;
            const targetPath = safeVaultPath(vf.id);
            if (!targetPath || !targetPath.startsWith(VAULT_DIR + path.sep)) continue;
            if (vf.fileBase64 && !fs.existsSync(targetPath)) {
              try {
                fs.writeFileSync(targetPath, Buffer.from(vf.fileBase64, 'base64'));
              } catch {
                continue;
              }
            }
            if (!vaultFiles.has(vf.id) && fs.existsSync(targetPath)) {
              vaultFiles.set(vf.id, {
                id: vf.id,
                ownerId: vf.ownerId,
                ownerEmail: vf.ownerEmail || '',
                originalName: vf.originalName || 'document.bin',
                safeDownloadName: vf.safeDownloadName || vf.originalName || 'document.bin',
                mimeType: vf.mimeType || 'application/octet-stream',
                size: Number(vf.size) || fs.statSync(targetPath).size,
                tool: vf.tool || 'studio',
                createdAt: Number(vf.createdAt) || nowMs,
                expiresAt: Number(vf.expiresAt),
                shareNonce: vf.shareNonce || crypto.randomBytes(12).toString('hex'),
                shareActive: Boolean(vf.shareActive),
              });
              restoredVaultCount += 1;
            }
          }
          if (restoredVaultCount > 0) {
            saveVaultIndex();
            console.log(`[DB Restore] Restored ${restoredVaultCount} customer Wallet file(s) from ${engine.toUpperCase()}`);
          }
        }

        // 1j. Forum tickets, replies, binary attachments & contact submissions
        if (loaded.forumData) {
          const restoredForum = forumService.restoreFromDbSync(loaded.forumData);
          if (restoredForum.restoredTickets > 0 || restoredForum.restoredAttachments > 0 || restoredForum.restoredContacts > 0) {
            console.log(
              `[DB Restore] Restored ${restoredForum.restoredTickets} forum ticket(s), ${restoredForum.restoredAttachments} attachment(s), and ${restoredForum.restoredContacts} contact submission(s) from ${engine.toUpperCase()}`
            );
          }
        }

        // 1k. 30-day rolling database backup snapshots
        if (Array.isArray(loaded.backupSnapshots) && loaded.backupSnapshots.length > 0) {
          let restoredBackups = 0;
          for (const bk of loaded.backupSnapshots) {
            if (!bk?.snapshotJson) continue;
            try {
              const parsedSnap = JSON.parse(bk.snapshotJson);
              if (restoreBackupSnapshotFromDb(DATA_DIR, parsedSnap)) {
                restoredBackups += 1;
              }
            } catch {
              // ignore malformed snapshot JSON
            }
          }
          if (restoredBackups > 0) {
            console.log(
              `[DB Restore] Restored ${restoredBackups} 30-day backup snapshot(s) from ${engine.toUpperCase()}`
            );
          }
        }
      } catch (restoreErr: any) {
        console.warn(`[DB Restore] Non-fatal restore warning: ${restoreErr?.message || restoreErr}`);
      }

      // STEP 2: Seed/mirror schema to external DB ONLY when the database is brand-new / empty.
      // Never overwrite an already-populated database with bundled Git JSON files after import/redeploy.
      try {
        const syncStore = loadDbSyncStore(DATA_DIR);
        const match = syncStore.targets.find((t) => t.engine === engine && t.enabled);
        if (match && !dbStateHasData) {
          await runMultiTargetSync({
            store: syncStore,
            ctx: buildExportContext(),
            sourceTargetId: 'local',
            targetIds: [match.id],
            trigger: 'manual',
          });
        }
      } catch (syncErr: any) {
        console.warn(`[DB] Initial .env snapshot mirror warning: ${syncErr?.message || syncErr}`);
      }
    } finally {
      externalDbBootRestoreDone = true;
    }
  };
  const envDbTimer = setTimeout(() => {
    void runEnvDbStartupCheck();
  }, 1500);
  envDbTimer.unref?.();

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Yadvi Galaxy server running on http://localhost:${PORT} (mode: ${serveProduction ? 'production/dist' : 'dev/vite'}, Wallet auto-delete active)`
    );
  });
  // Keep idle HTTP connections alive longer than typical reverse proxies (60s)
  // to avoid intermittent 502 Bad Gateway errors on PUT/POST admin saves.
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
}

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled promise rejection (caught safely):', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught exception (caught safely):', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
