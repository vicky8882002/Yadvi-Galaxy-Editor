import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import mysql from 'mysql2/promise';
import pg from 'pg';
import type { SiteConfig } from '../src/types.ts';
import {
  loadFullStateFromMysql,
  loadFullStateFromPostgres,
  syncFullSchemaToMysql,
  syncFullSchemaToPostgres,
  type FullDbSyncDataset,
  type LoadedFullDbState,
} from './fullDbSync.ts';

export type DbEngineId = 'sqlite' | 'mysql' | 'postgresql' | 'json' | 'csv';
export type DbTargetEngine = 'mysql' | 'postgresql' | 'nodejs';
export type DbSyncTrigger = 'manual' | 'interval' | 'daily-time' | 'target-interval';

export interface DbTargetConfig {
  enabled: boolean;
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
  password?: string; // stored server-side only; NEVER returned to client
}

export interface DbSyncTarget {
  id: string;
  label: string;
  engine: DbTargetEngine;
  enabled: boolean;
  autoSync: boolean;
  intervalMinutes: number | null; // null = follow global schedule interval
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
  password?: string; // server-side only; NEVER returned to client
  // Node.js local DB options
  localFolder?: string; // safe subfolder inside data/backups/
  formats?: Array<'json' | 'csv' | 'sql'>;
  builtIn?: boolean;
  lastSyncAt: number | null;
  lastSyncOk: boolean | null;
  lastSyncMessage: string;
  createdAt: number;
}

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

export interface DbSyncScheduleConfig {
  enabled: boolean;
  defaultIntervalMinutes: number; // default 15 min
  dailyTimes: string[]; // HH:MM (24h, server local time)
  sourceTargetId: string; // 'local' or a saved mysql/postgresql target id
  lastScheduledRunAt: number | null;
  lastDailySlotKey: string;
}

export interface DbSyncHistoryEntry {
  id: string;
  timestamp: number;
  trigger: DbSyncTrigger;
  sourceLabel: string;
  targetId: string;
  targetLabel: string;
  engine: DbTargetEngine;
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface DbSyncStore {
  targets: DbSyncTarget[];
  schedule: DbSyncScheduleConfig;
  history: DbSyncHistoryEntry[];
  lastBackupAt: number | null;
  lastSyncAt: number | null;
  lastSyncSummary: string;
  updatedAt?: number;
}

export interface PublicDbTargetInfo {
  enabled: boolean;
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
  hasPassword: boolean;
}

export interface BundleFileEntry {
  filename: string;
  description: string;
  content: string;
}

export interface HostingExportContext {
  rootDir: string;
  dataDir: string;
  siteConfig: SiteConfig;
  customers: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    phone?: string;
    company?: string;
    notes?: string;
    createdAt: number;
  }>;
  authEmailSummary: {
    activeEmailProvider: string;
    emailPasswordEnabled: boolean;
    registrationEnabled: boolean;
    forgotPasswordEnabled: boolean;
    magicLinkOtpEnabled: boolean;
    loginDesignId: string;
    oauthConfiguredCount: number;
  };
  configuredSecretNames: string[];
  fullDbData?: FullDbSyncDataset;
}

const FILE_DESCRIPTIONS: Record<string, string> = {
  '.env.example': 'Environment template for MySQL, SMTP, payment & shipping secrets (copy to .env)',
  '.htaccess': 'Apache/LiteSpeed rules blocking .env/SQL/backup access & enabling clean URLs',
  'schema.sql': 'Complete MySQL InnoDB / utf8mb4 schema (8 tables)',
  'config.php': 'PDO MySQL connection, .env loader, CSRF, session & formatting helpers',
  'index.php': 'Storefront homepage loading live CMS & featured items',
  'category.php': 'Catalog archive with search, category filter & sorting',
  'product.php': 'Item detail page with gallery, variants, PIN check & stock alerts',
  'cart.php': 'Shopping cart & checkout with prepaid & COD options',
  'track.php': 'Order tracking lookup by Order ID + Email/Phone',
  'about.php': 'About / Story CMS page',
  'contact.php': 'Contact form saving inquiries to MySQL + email alert',
  'policies.php': 'Privacy Policy, Terms, Shipping & Return policy pages',
  'account.php': 'Customer login, registration & Forgot Password portal',
  'admin.php': 'Self-hosted PHP admin dashboard for catalog, orders, shipping & settings',
  'style.css': 'Responsive stylesheet matching Yadvi Galaxy theme & typography',
  'README.md': 'Deployment checklist for cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Docker & XAMPP',
  'compose.yml': 'Auto-picked Docker Compose file for PHP 8.2 + Apache + MariaDB',
  'CONFIGURATION_GUIDE.html': 'Illustrated self-contained HTML setup manual generated from live settings',
  'database-dump.sql': 'Live idempotent MySQL dump generated from current site state',
  'backups/latest_settings_backup.json': 'Restore-ready JSON backup of settings, CMS, theme & catalog',
  'backups/latest_settings_backup.csv': 'Spreadsheet CSV backup of settings & catalog items',
  '.github/workflows/sync-to-directadmin.yml': 'GitHub Actions FTP sync workflow for DirectAdmin / shared hosting',
};

const MAX_DB_TARGETS = 25;
const MAX_SYNC_HISTORY = 40;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{2,64}$/;
const SAFE_FOLDER_RE = /^[a-zA-Z0-9_-]{1,48}$/;
const DAILY_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function createDefaultNodeTarget(): DbSyncTarget {
  return {
    id: 'local-nodejs-primary',
    label: 'Primary Node.js Store (JSON / CSV / SQL)',
    engine: 'nodejs',
    enabled: true,
    autoSync: true,
    intervalMinutes: null,
    host: 'local',
    port: 0,
    database: 'data/backups',
    user: '',
    ssl: false,
    localFolder: 'primary',
    formats: ['json', 'csv', 'sql'],
    builtIn: true,
    lastSyncAt: null,
    lastSyncOk: null,
    lastSyncMessage: 'Ready.',
    createdAt: Date.now(),
  };
}

function createDefaultDbSync(): DbSyncStore {
  return {
    targets: [createDefaultNodeTarget()],
    schedule: {
      enabled: false,
      defaultIntervalMinutes: 15,
      dailyTimes: [],
      sourceTargetId: 'local',
      lastScheduledRunAt: null,
      lastDailySlotKey: '',
    },
    history: [],
    lastBackupAt: null,
    lastSyncAt: null,
    lastSyncSummary: 'No sync executed yet.',
  };
}

function dbSyncFile(dataDir: string): string {
  return path.resolve(dataDir, 'db_sync_config.json');
}

export function sanitizeLocalFolder(raw: unknown, fallback = 'primary'): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return SAFE_FOLDER_RE.test(cleaned) ? cleaned : fallback;
}

export function sanitizeDailyTimes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const val = String(item || '').trim();
    if (DAILY_TIME_RE.test(val) && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
    if (out.length >= 24) break;
  }
  return out.sort();
}

export function sanitizeTargetHost(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[\x00-\x20\x7F/\\]/g, '')
    .slice(0, 160);
}

export function sanitizeDbFormats(raw: unknown): Array<'json' | 'csv' | 'sql'> {
  if (!Array.isArray(raw)) return ['json', 'csv', 'sql'];
  const allowed = new Set<'json' | 'csv' | 'sql'>(['json', 'csv', 'sql']);
  const out: Array<'json' | 'csv' | 'sql'> = [];
  for (const f of raw) {
    if (typeof f === 'string' && allowed.has(f as 'json' | 'csv' | 'sql') && !out.includes(f as 'json' | 'csv' | 'sql')) {
      out.push(f as 'json' | 'csv' | 'sql');
    }
  }
  return out.length > 0 ? out : ['json', 'csv', 'sql'];
}

export function normalizeDbSyncTarget(raw: any, existing?: DbSyncTarget): DbSyncTarget {
  const engine: DbTargetEngine =
    raw?.engine === 'postgresql'
      ? 'postgresql'
      : raw?.engine === 'nodejs'
        ? 'nodejs'
        : raw?.engine === 'mysql'
          ? 'mysql'
          : existing?.engine || 'mysql';

  const defaultPort = engine === 'postgresql' ? 5432 : engine === 'mysql' ? 3306 : 0;
  const rawId = typeof raw?.id === 'string' ? raw.id.trim() : existing?.id || '';
  const id = SAFE_ID_RE.test(rawId)
    ? rawId
    : `${engine}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const labelFallback =
    engine === 'postgresql' ? 'PostgreSQL Target' : engine === 'nodejs' ? 'Node.js Backup Store' : 'MySQL Target';

  const rawInterval = raw?.intervalMinutes;
  let intervalMinutes: number | null = existing?.intervalMinutes ?? null;
  if (rawInterval === null || rawInterval === '' || rawInterval === 0 || rawInterval === 'global') {
    intervalMinutes = null;
  } else if (rawInterval !== undefined) {
    const n = Number(rawInterval);
    if (Number.isFinite(n) && n >= 1) {
      intervalMinutes = Math.max(1, Math.min(1440, Math.round(n)));
    }
  }

  let password = existing?.password;
  if (raw?.clearPassword === true) {
    password = undefined;
  } else if (typeof raw?.password === 'string' && raw.password.length > 0 && raw.password !== '********') {
    password = raw.password;
  }

  const localFolder =
    engine === 'nodejs'
      ? sanitizeLocalFolder(raw?.localFolder ?? existing?.localFolder, existing?.builtIn ? 'primary' : id.slice(0, 32))
      : undefined;

  return {
    id,
    label: String(raw?.label ?? existing?.label ?? labelFallback)
      .replace(/[\x00-\x1F\x7F]/g, ' ')
      .trim()
      .slice(0, 80) || labelFallback,
    engine,
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : existing?.enabled ?? true,
    autoSync: raw?.autoSync !== undefined ? Boolean(raw.autoSync) : existing?.autoSync ?? true,
    intervalMinutes,
    host: engine === 'nodejs' ? 'local' : sanitizeTargetHost(raw?.host ?? existing?.host ?? '127.0.0.1'),
    port:
      engine === 'nodejs'
        ? 0
        : Math.max(1, Math.min(65535, Number(raw?.port ?? existing?.port) || defaultPort)),
    database:
      engine === 'nodejs'
        ? `data/backups/${localFolder}`
        : String(raw?.database ?? existing?.database ?? 'yadvi_galaxy')
            .replace(/[\x00-\x1F\x7F]/g, '')
            .trim()
            .slice(0, 100),
    user:
      engine === 'nodejs'
        ? ''
        : String(raw?.user ?? existing?.user ?? '')
            .replace(/[\x00-\x1F\x7F]/g, '')
            .trim()
            .slice(0, 100),
    ssl: engine === 'nodejs' ? false : raw?.ssl !== undefined ? Boolean(raw.ssl) : existing?.ssl ?? false,
    password: engine === 'nodejs' ? undefined : password,
    localFolder,
    formats: engine === 'nodejs' ? sanitizeDbFormats(raw?.formats ?? existing?.formats) : undefined,
    builtIn: Boolean(existing?.builtIn || raw?.builtIn),
    lastSyncAt: existing?.lastSyncAt ?? (typeof raw?.lastSyncAt === 'number' ? raw.lastSyncAt : null),
    lastSyncOk: existing?.lastSyncOk ?? (typeof raw?.lastSyncOk === 'boolean' ? raw.lastSyncOk : null),
    lastSyncMessage: existing?.lastSyncMessage ?? String(raw?.lastSyncMessage || 'Not synced yet.').slice(0, 220),
    createdAt: existing?.createdAt ?? (typeof raw?.createdAt === 'number' ? raw.createdAt : Date.now()),
  };
}

export interface EnvDbEndpointConfig {
  configured: boolean;
  host: string;
  port: number;
  database: string;
  user: string;
  ssl: boolean;
  hasPassword: boolean;
}

export interface EnvDbConfig {
  dbClient: string;
  preferredEngine: 'mysql' | 'postgresql' | 'nodejs';
  mysql: EnvDbEndpointConfig;
  postgres: EnvDbEndpointConfig;
}

function parseEnvBool(raw: string | undefined): boolean {
  const v = (raw || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on' || v === 'require' || v === 'required';
}

export function getEnvDbConfig(): EnvDbConfig {
  const dbClient = (process.env.DB_CLIENT || '').trim().toLowerCase();
  const mysqlHost = (process.env.DB_HOST || '').trim();
  const mysqlPort = Number(process.env.DB_PORT) || 3306;
  const mysqlDb = (process.env.DB_NAME || process.env.DB_DATABASE || '').trim();
  const mysqlUser = (process.env.DB_USER || '').trim();
  const mysqlPass = (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim();
  const mysqlSsl = parseEnvBool(process.env.DB_SSL);
  const mysqlConfigured = Boolean(mysqlHost && mysqlDb && mysqlUser);

  const pgHost = (process.env.PG_HOST || '').trim();
  const pgPort = Number(process.env.PG_PORT) || 5432;
  const pgDb = (process.env.PG_DATABASE || process.env.PG_NAME || '').trim();
  const pgUser = (process.env.PG_USER || '').trim();
  const pgPass = (process.env.PG_PASSWORD || process.env.PG_PASS || '').trim();
  const pgSsl = parseEnvBool(process.env.PG_SSL);
  const pgConfigured = Boolean(pgHost && pgDb && pgUser);

  let preferredEngine: 'mysql' | 'postgresql' | 'nodejs' = 'nodejs';
  if ((dbClient === 'mysql' || dbClient === 'mariadb') && mysqlConfigured) {
    preferredEngine = 'mysql';
  } else if ((dbClient === 'postgres' || dbClient === 'postgresql') && pgConfigured) {
    preferredEngine = 'postgresql';
  } else if (dbClient === 'sqlite' || dbClient === 'json' || dbClient === 'nodejs') {
    preferredEngine = 'nodejs';
  } else if (mysqlConfigured) {
    preferredEngine = 'mysql';
  } else if (pgConfigured) {
    preferredEngine = 'postgresql';
  }

  return {
    dbClient,
    preferredEngine,
    mysql: {
      configured: mysqlConfigured,
      host: mysqlHost,
      port: mysqlPort,
      database: mysqlDb,
      user: mysqlUser,
      ssl: mysqlSsl,
      hasPassword: Boolean(mysqlPass),
    },
    postgres: {
      configured: pgConfigured,
      host: pgHost,
      port: pgPort,
      database: pgDb,
      user: pgUser,
      ssl: pgSsl,
      hasPassword: Boolean(pgPass),
    },
  };
}

function applyEnvDbTargets(targets: DbSyncTarget[]): DbSyncTarget[] {
  const envCfg = getEnvDbConfig();
  const next = [...targets];

  if (envCfg.mysql.configured && envCfg.dbClient !== 'sqlite' && envCfg.dbClient !== 'json') {
    const existingIdx = next.findIndex((t) => t.engine === 'mysql');
    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      if (!existing.host || !existing.database || !existing.user) {
        next[existingIdx] = {
          ...existing,
          host: existing.host || envCfg.mysql.host,
          port: existing.port || envCfg.mysql.port,
          database: existing.database || envCfg.mysql.database,
          user: existing.user || envCfg.mysql.user,
          ssl: existing.ssl || envCfg.mysql.ssl,
          enabled: existing.enabled || true,
          autoSync: existing.autoSync || true,
        };
      }
    } else {
      next.push(
        normalizeDbSyncTarget({
          id: 'mysql-env',
          label: 'MySQL / MariaDB (.env)',
          engine: 'mysql',
          enabled: true,
          autoSync: true,
          host: envCfg.mysql.host,
          port: envCfg.mysql.port,
          database: envCfg.mysql.database,
          user: envCfg.mysql.user,
          ssl: envCfg.mysql.ssl,
          lastSyncMessage: 'Configured from server .env variables.',
        })
      );
    }
  }

  if (envCfg.postgres.configured && envCfg.dbClient !== 'sqlite' && envCfg.dbClient !== 'json') {
    const existingIdx = next.findIndex((t) => t.engine === 'postgresql');
    if (existingIdx >= 0) {
      const existing = next[existingIdx];
      if (!existing.host || !existing.database || !existing.user) {
        next[existingIdx] = {
          ...existing,
          host: existing.host || envCfg.postgres.host,
          port: existing.port || envCfg.postgres.port,
          database: existing.database || envCfg.postgres.database,
          user: existing.user || envCfg.postgres.user,
          ssl: existing.ssl || envCfg.postgres.ssl,
          enabled: existing.enabled || true,
          autoSync: existing.autoSync || true,
        };
      }
    } else {
      next.push(
        normalizeDbSyncTarget({
          id: 'postgresql-env',
          label: 'PostgreSQL (.env)',
          engine: 'postgresql',
          enabled: true,
          autoSync: true,
          host: envCfg.postgres.host,
          port: envCfg.postgres.port,
          database: envCfg.postgres.database,
          user: envCfg.postgres.user,
          ssl: envCfg.postgres.ssl,
          lastSyncMessage: 'Configured from server .env variables.',
        })
      );
    }
  }

  return next;
}

export function loadDbSyncStore(dataDir: string): DbSyncStore {
  try {
    const f = dbSyncFile(dataDir);
    if (!fs.existsSync(f)) {
      const def = createDefaultDbSync();
      return { ...def, targets: applyEnvDbTargets(def.targets) };
    }
    const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
    let targets: DbSyncTarget[] = [];

    if (Array.isArray(raw?.targets)) {
      for (const item of raw.targets.slice(0, MAX_DB_TARGETS)) {
        if (item && typeof item === 'object') {
          targets.push(normalizeDbSyncTarget(item));
        }
      }
    } else {
      // Seamless migration from legacy single mysql / postgresql object format
      targets.push(createDefaultNodeTarget());
      if (raw?.mysql && (raw.mysql.user || raw.mysql.enabled || raw.mysql.password)) {
        targets.push(
          normalizeDbSyncTarget({
            id: 'mysql-primary',
            label: 'Primary MySQL / MariaDB',
            engine: 'mysql',
            ...raw.mysql,
            enabled: Boolean(raw.mysql.enabled || raw.mysql.user),
          })
        );
      }
      if (raw?.postgresql && (raw.postgresql.user || raw.postgresql.enabled || raw.postgresql.password)) {
        targets.push(
          normalizeDbSyncTarget({
            id: 'postgresql-primary',
            label: 'Primary PostgreSQL',
            engine: 'postgresql',
            ...raw.postgresql,
            enabled: Boolean(raw.postgresql.enabled || raw.postgresql.user),
          })
        );
      }
    }

    if (!targets.some((t) => t.id === 'local-nodejs-primary')) {
      targets.unshift(createDefaultNodeTarget());
    }
    targets = applyEnvDbTargets(targets);

    const schedRaw = raw?.schedule || {};
    const schedule: DbSyncScheduleConfig = {
      enabled: Boolean(schedRaw.enabled),
      defaultIntervalMinutes: Math.max(1, Math.min(1440, Math.round(Number(schedRaw.defaultIntervalMinutes) || 15))),
      dailyTimes: sanitizeDailyTimes(schedRaw.dailyTimes),
      sourceTargetId:
        typeof schedRaw.sourceTargetId === 'string' &&
        (schedRaw.sourceTargetId === 'local' || targets.some((t) => t.id === schedRaw.sourceTargetId))
          ? schedRaw.sourceTargetId
          : 'local',
      lastScheduledRunAt:
        typeof schedRaw.lastScheduledRunAt === 'number' ? schedRaw.lastScheduledRunAt : null,
      lastDailySlotKey: typeof schedRaw.lastDailySlotKey === 'string' ? schedRaw.lastDailySlotKey : '',
    };

    const history: DbSyncHistoryEntry[] = Array.isArray(raw?.history)
      ? raw.history.slice(0, MAX_SYNC_HISTORY)
      : [];

    return {
      targets,
      schedule,
      history,
      lastBackupAt: typeof raw?.lastBackupAt === 'number' ? raw.lastBackupAt : null,
      lastSyncAt: typeof raw?.lastSyncAt === 'number' ? raw.lastSyncAt : null,
      lastSyncSummary: String(raw?.lastSyncSummary || 'Ready.'),
      updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : undefined,
    };
  } catch {
    const def = createDefaultDbSync();
    return { ...def, targets: applyEnvDbTargets(def.targets) };
  }
}

export function saveDbSyncStore(
  dataDir: string,
  store: DbSyncStore,
  opts?: { preserveUpdatedAt?: boolean }
): void {
  if (!opts?.preserveUpdatedAt) {
    store.updatedAt = Date.now();
  }
  const f = dbSyncFile(dataDir);
  const payload = JSON.stringify(store, null, 2);
  const tmp = `${f}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, f);
    } catch {
      fs.writeFileSync(f, payload, 'utf8');
    }
  } catch (err) {
    console.warn(`[db-sync] Could not persist db_sync.json (${err instanceof Error ? err.message : err})`);
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}

export function toPublicDbSyncTarget(t: DbSyncTarget): PublicDbSyncTarget {
  const hasEnvPass =
    t.engine === 'postgresql'
      ? Boolean((process.env.PG_PASSWORD || process.env.PG_PASS || '').trim())
      : t.engine === 'mysql'
        ? Boolean((process.env.DB_PASS || process.env.DB_PASSWORD || '').trim())
        : false;
  return {
    id: t.id,
    label: t.label,
    engine: t.engine,
    enabled: t.enabled,
    autoSync: t.autoSync,
    intervalMinutes: t.intervalMinutes,
    host: t.host,
    port: t.port,
    database: t.database,
    user: t.user,
    ssl: t.ssl,
    hasPassword: t.engine === 'nodejs' ? false : Boolean(t.password || hasEnvPass),
    localFolder: t.localFolder,
    formats: t.formats,
    builtIn: t.builtIn,
    lastSyncAt: t.lastSyncAt,
    lastSyncOk: t.lastSyncOk,
    lastSyncMessage: t.lastSyncMessage,
    createdAt: t.createdAt,
  };
}

export function toPublicDbTarget(t: DbTargetConfig, envPassName: string): PublicDbTargetInfo {
  return {
    enabled: t.enabled,
    host: t.host,
    port: t.port,
    database: t.database,
    user: t.user,
    ssl: t.ssl,
    hasPassword: Boolean(t.password || (process.env[envPassName] || '').trim()),
  };
}

export function canAddDbTarget(store: DbSyncStore): boolean {
  return store.targets.length < MAX_DB_TARGETS;
}

export function resolveSafeNodejsBackupDir(dataDir: string, target: DbSyncTarget): string {
  const backupsRoot = path.resolve(dataDir, 'backups');
  const ensureDir = (dir: string) => {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o775 });
    } catch {
      try {
        if (fs.existsSync(path.dirname(dir))) fs.chmodSync(path.dirname(dir), 0o775);
      } catch {
        // ignore
      }
      fs.mkdirSync(dir, { recursive: true, mode: 0o775 });
    }
  };
  if (target.builtIn || target.localFolder === 'primary') {
    ensureDir(backupsRoot);
    return backupsRoot;
  }
  const safeFolder = sanitizeLocalFolder(target.localFolder, 'custom');
  const resolved = path.resolve(backupsRoot, safeFolder);
  if (!resolved.startsWith(backupsRoot + path.sep)) {
    throw new Error('Invalid local backup folder path.');
  }
  ensureDir(resolved);
  return resolved;
}

function escapeSql(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  const str = String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\x00/g, '');
  return `'${str}'`;
}

function normalizeLocalAssetUrls(raw: string): string {
  return raw
    .replace(/\/src\/assets\/images\/([A-Za-z0-9_.-]+)/g, 'uploads/$1')
    .replace(/\/uploads\/([A-Za-z0-9_.-]+)/g, 'uploads/$1');
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeCsvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export function getSeededProducts(ctx: HostingExportContext) {
  const brand = ctx.siteConfig.brandName || 'Yadvi Galaxy';
  return [
    {
      id: 'yg-prod-pdf-suite',
      slug: 'pdf-editor-pro-pack',
      title: `${brand} PDF Studio Pack`,
      category: 'PDF Tools',
      description: 'Editable PDF workflow templates with 1,000+ Google Fonts, watermarks, stamps, and OCR presets.',
      price: 0.0,
      image_url: normalizeLocalAssetUrls(ctx.siteConfig.heroImageUrl || ''),
      variants: [{ label: 'Standard' }, { label: 'Print Ready' }],
    },
    {
      id: 'yg-prod-word-templates',
      slug: 'word-document-templates',
      title: 'Word Studio Document Kit',
      category: 'Office Templates',
      description: 'Clean invoices, resumes, and business proposal layouts ready to export to PDF and PNG.',
      price: 0.0,
      image_url: '',
      variants: [{ label: 'DOCX' }, { label: 'PDF' }],
    },
    {
      id: 'yg-prod-converter-guide',
      slug: '72-format-converter-workflow',
      title: '72-Format Converter Workflow Pack',
      category: 'Utilities',
      description: 'Pre-configured presets covering PDF, Office, Images, Audio, Video, eBooks, and Archives.',
      price: 0.0,
      image_url: '',
      variants: [{ label: 'Digital Download' }],
    },
  ];
}

export function generateSqlDump(ctx: HostingExportContext): string {
  const schemaPath = path.resolve(ctx.rootDir, 'php-website', 'schema.sql');
  const schemaSql = fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, 'utf8') : '';
  const nowIso = new Date().toISOString();

  const lines: string[] = [
    `-- =========================================================================`,
    `-- ${ctx.siteConfig.brandName} — Live MySQL Database Export`,
    `-- Exported at: ${nowIso}`,
    `-- Note: Real API keys, SMTP passwords & secrets are NEVER exported.`,
    `-- Configured secrets are marked as '***CONFIGURED***'.`,
    `-- =========================================================================`,
    '',
    schemaSql.trim(),
    '',
    '-- ---- Seeded / Live Products ----',
  ];

  for (const p of getSeededProducts(ctx)) {
    lines.push(
      `INSERT INTO \`products\` (\`id\`, \`slug\`, \`title\`, \`category\`, \`description\`, \`price\`, \`image_url\`, \`variants_json\`, \`is_featured\`, \`is_active\`) VALUES (${escapeSql(p.id)}, ${escapeSql(p.slug)}, ${escapeSql(p.title)}, ${escapeSql(p.category)}, ${escapeSql(p.description)}, ${p.price.toFixed(2)}, ${escapeSql(p.image_url)}, ${escapeSql(JSON.stringify(p.variants))}, 1, 1) ON DUPLICATE KEY UPDATE \`title\`=VALUES(\`title\`), \`description\`=VALUES(\`description\`), \`price\`=VALUES(\`price\`), \`image_url\`=VALUES(\`image_url\`);`
    );
  }

  lines.push('', '-- ---- Sample Order Snapshot ----');
  lines.push(
    `INSERT IGNORE INTO \`orders\` (\`id\`, \`order_number\`, \`customer_name\`, \`customer_email\`, \`shipping_address\`, \`items_json\`, \`subtotal\`, \`shipping_cost\`, \`total\`, \`payment_method\`, \`payment_status\`, \`order_status\`, \`courier_name\`) VALUES ('yg-order-sample-01', 'YG-00001', 'Sample Customer', 'demo@example.com', 'Digital Delivery', '[]', 0.00, 0.00, 0.00, 'cod', 'completed', 'delivered', 'Digital');`
  );

  lines.push('', '-- ---- Homepage CMS Snapshot ----');
  const heroPayload = normalizeLocalAssetUrls(
    JSON.stringify({
      badge: ctx.siteConfig.heroBadge,
      title: ctx.siteConfig.heroTitle,
      subtitle: ctx.siteConfig.heroSubtitle,
      primary_cta: ctx.siteConfig.heroPrimaryCta,
      secondary_cta: ctx.siteConfig.heroSecondaryCta,
      hero_image: ctx.siteConfig.heroImageUrl,
      footer_links: ctx.siteConfig.footerLinks,
      announcement: ctx.siteConfig.announcementEnabled ? ctx.siteConfig.announcementText : '',
    })
  );
  lines.push(
    `INSERT INTO \`homepage_cms\` (\`id\`, \`section_key\`, \`title\`, \`subtitle\`, \`content_json\`, \`is_active\`, \`sort_order\`) VALUES ('cms-hero', 'hero', ${escapeSql(ctx.siteConfig.heroTitle)}, ${escapeSql(ctx.siteConfig.heroSubtitle)}, ${escapeSql(heroPayload)}, 1, 1) ON DUPLICATE KEY UPDATE \`title\`=VALUES(\`title\`), \`subtitle\`=VALUES(\`subtitle\`), \`content_json\`=VALUES(\`content_json\`);`
  );

  lines.push('', '-- ---- Shipping Methods ----');
  lines.push(
    `INSERT IGNORE INTO \`shipping_methods\` (\`id\`, \`name\`, \`carrier\`, \`rate\`, \`free_over\`, \`estimated_days\`, \`cod_allowed\`, \`is_active\`) VALUES ('ship-standard', 'Standard Delivery', 'Standard Courier', 0.00, 0.00, '3-5 business days', 1, 1);`,
    `INSERT IGNORE INTO \`shipping_methods\` (\`id\`, \`name\`, \`carrier\`, \`rate\`, \`free_over\`, \`estimated_days\`, \`cod_allowed\`, \`is_active\`) VALUES ('ship-express', 'Express Air', 'Express Priority', 12.00, 100.00, '1-2 business days', 1, 1);`
  );

  lines.push('', '-- ---- Admin Settings (secrets masked) ----');
  const sanitizedCouriers = [
    { name: 'Standard Courier', apiConfigured: Boolean(process.env.SHIPROCKET_EMAIL) ? '***CONFIGURED***' : '' },
    { name: 'Express Priority', apiConfigured: Boolean(process.env.SHIPPO_API_TOKEN) ? '***CONFIGURED***' : '' },
  ];
  const settingsRows: Array<[string, string]> = [
    ['brand_name', ctx.siteConfig.brandName],
    ['footer_tagline', ctx.siteConfig.footerTagline],
    ['footer_copyright', ctx.siteConfig.footerCopyright],
    ['contact_email', ctx.siteConfig.contactEmail],
    ['invoice_prefix', 'YG-'],
    ['invoice_suffix', ''],
    ['currency_symbol', '$'],
    ['courier_partners_json', JSON.stringify(sanitizedCouriers)],
    ['active_email_provider', ctx.authEmailSummary.activeEmailProvider],
    ['login_design_id', ctx.authEmailSummary.loginDesignId],
    ['secrets_status', ctx.configuredSecretNames.length > 0 ? '***CONFIGURED***' : 'NONE'],
  ];
  for (const [k, v] of settingsRows) {
    lines.push(
      `INSERT INTO \`admin_settings\` (\`setting_key\`, \`setting_value\`) VALUES (${escapeSql(k)}, ${escapeSql(v)}) ON DUPLICATE KEY UPDATE \`setting_value\`=VALUES(\`setting_value\`);`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function generateSettingsBackupJson(ctx: HostingExportContext): string {
  const maskedSecrets: Record<string, string> = {};
  for (const name of ctx.configuredSecretNames) {
    maskedSecrets[name] = '***CONFIGURED***';
  }
  const payload = {
    exportedAt: new Date().toISOString(),
    brandName: ctx.siteConfig.brandName,
    siteConfig: ctx.siteConfig,
    authEmailSummary: ctx.authEmailSummary,
    secretsMask: maskedSecrets,
    products: getSeededProducts(ctx),
    customersCount: ctx.customers.length,
  };
  return JSON.stringify(payload, null, 2);
}

export function generateSettingsBackupCsv(ctx: HostingExportContext): string {
  const rows: string[] = [
    ['Section', 'Key', 'Value', 'Category', 'Notes'].map(safeCsvCell).join(','),
    ['settings', 'brand_name', ctx.siteConfig.brandName, 'Branding', ''].map(safeCsvCell).join(','),
    ['settings', 'contact_email', ctx.siteConfig.contactEmail, 'Contact', ''].map(safeCsvCell).join(','),
    ['settings', 'hero_title', ctx.siteConfig.heroTitle, 'Homepage', ''].map(safeCsvCell).join(','),
    ['settings', 'footer_tagline', ctx.siteConfig.footerTagline, 'Footer', ''].map(safeCsvCell).join(','),
    ['settings', 'active_email_provider', ctx.authEmailSummary.activeEmailProvider, 'Email', 'Secrets excluded'].map(safeCsvCell).join(','),
    ['settings', 'login_design_id', ctx.authEmailSummary.loginDesignId, 'Auth', ''].map(safeCsvCell).join(','),
  ];
  for (const p of getSeededProducts(ctx)) {
    rows.push(['product', p.slug, p.title, p.category, `Price: ${p.price.toFixed(2)}`].map(safeCsvCell).join(','));
  }
  return rows.join('\n');
}

export function generateConfigurationGuideHtml(ctx: HostingExportContext): string {
  const brand = escapeHtml(ctx.siteConfig.brandName || 'Yadvi Galaxy');
  const exportDate = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  const secretBadges = ctx.configuredSecretNames.length
    ? ctx.configuredSecretNames
        .map((n) => `<span style="display:inline-block;background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:6px;font-family:monospace;font-size:11px;margin:2px;">${escapeHtml(n)}: ***CONFIGURED***</span>`)
        .join('')
    : '<span style="color:#64748b;font-size:12px;">No external secrets configured yet.</span>';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${brand} — Configuration &amp; Deployment Guide</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#f8fafc; color:#0f172a; line-height:1.6; }
  .wrap { max-width:900px; margin:0 auto; padding:32px 20px; }
  .hero { background:linear-gradient(135deg,#0f172a,#e11d48); color:#fff; border-radius:20px; padding:32px; margin-bottom:24px; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:22px; margin-bottom:18px; }
  h1,h2,h3 { margin-top:0; }
  pre { background:#0f172a; color:#f8fafc; padding:14px; border-radius:10px; overflow-x:auto; font-size:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:14px; }
  .tag { display:inline-block; background:#ffe4e6; color:#be123c; padding:3px 9px; border-radius:999px; font-size:11px; font-weight:700; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div style="font-size:12px;opacity:0.85;text-transform:uppercase;letter-spacing:0.1em;">Self-Hosted Bundle Manual</div>
      <h1 style="margin:6px 0 8px;">${brand} — PHP 8+ &amp; MySQL Guide</h1>
      <p style="margin:0;opacity:0.9;">Generated ${escapeHtml(exportDate)} · Compatible with cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Docker &amp; XAMPP.</p>
    </div>

    <div class="grid">
      <div class="card"><span class="tag">1 · Catalog</span><h3 style="margin-top:8px;">Products &amp; Variants</h3><p style="font-size:13px;color:#475569;margin:0;">Manage categories, pricing, variant options, and gallery images from <code>admin.php</code>.</p></div>
      <div class="card"><span class="tag">2 · Shipping</span><h3 style="margin-top:8px;">Courier &amp; API Secrets</h3><p style="font-size:13px;color:#475569;margin:0;">Keep real courier/SMTP/payment keys strictly inside your server-side <code>.env</code> file.</p></div>
      <div class="card"><span class="tag">3 · Orders</span><h3 style="margin-top:8px;">Invoice Prefix &amp; Tracking</h3><p style="font-size:13px;color:#475569;margin:0;">Customize <code>YG-</code> invoice prefixes, courier names, and tracking numbers per order.</p></div>
    </div>

    <div class="card">
      <h2>Deployment Checklist</h2>
      <ol style="font-size:14px;color:#334155;">
        <li>Create a MySQL / MariaDB database and user in cPanel, DirectAdmin, CWP7, CloudPanel, or aaPanel.</li>
        <li>Import <code>database-dump.sql</code> via phpMyAdmin (or Adminer).</li>
        <li>Extract this ZIP into <code>public_html/</code> (cPanel / DirectAdmin / CWP7) or <code>htdocs/</code> (CloudPanel / XAMPP).</li>
        <li>Copy <code>.env.example</code> to <code>.env</code> and enter your real database credentials and API keys.</li>
        <li>Visit <code>index.php</code> for the site and <code>admin.php</code> to create/sign into your admin dashboard.</li>
      </ol>
    </div>

    <div class="card">
      <h2>Server Secret Status (Masked)</h2>
      <p style="font-size:13px;color:#475569;">No real passwords or API keys are included in this guide:</p>
      <div>${secretBadges}</div>
    </div>

    <div class="card">
      <h2>DirectAdmin / Shared Hosting FTP Auto-Sync</h2>
      <pre>name: Sync to DirectAdmin
on:
  push:
    branches: [ main ]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: SamKirkland/FTP-Deploy-Action@v4.4.0
        with:
          server: \${{ secrets.FTP_SERVER }}
          username: \${{ secrets.FTP_USERNAME }}
          password: \${{ secrets.FTP_PASSWORD }}
          server-dir: /
          exclude: |
            **/.git*
            **/.github/**
            **/node_modules/**</pre>
    </div>
  </div>
</body>
</html>`;
}

export async function generateConfigurationManualPdf(ctx: HostingExportContext): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page1 = doc.addPage([595, 842]);
  const { width, height } = page1.getSize();

  page1.drawRectangle({ x: 0, y: height - 130, width, height: 130, color: rgb(0.06, 0.09, 0.16) });
  page1.drawRectangle({ x: 0, y: height - 136, width, height: 6, color: rgb(0.88, 0.11, 0.28) });
  page1.drawText(`${ctx.siteConfig.brandName} — Deployment Manual`, {
    x: 44,
    y: height - 68,
    size: 22,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page1.drawText('Shared Hosting PHP 8+ & MySQL Package · cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel', {
    x: 44,
    y: height - 96,
    size: 10.5,
    font,
    color: rgb(0.85, 0.89, 0.94),
  });

  let y = height - 175;
  const drawHeading = (txt: string) => {
    page1.drawText(txt, { x: 44, y, size: 13.5, font: bold, color: rgb(0.88, 0.11, 0.28) });
    y -= 20;
  };
  const drawLine = (txt: string) => {
    page1.drawText(txt, { x: 48, y, size: 10.5, font, color: rgb(0.15, 0.2, 0.28) });
    y -= 17;
  };

  drawHeading('1. Universal Shared-Hosting Quick Setup');
  drawLine('- Step 1: Create a MySQL database & user inside your hosting control panel.');
  drawLine('- Step 2: Import database-dump.sql via phpMyAdmin (InnoDB / utf8mb4).');
  drawLine('- Step 3: Extract php-website-with-db.zip into public_html/ or htdocs/.');
  drawLine('- Step 4: Copy .env.example to .env and enter real DB & SMTP/API credentials.');
  drawLine('- Step 5: Open index.php (frontend) and admin.php (admin dashboard).');
  y -= 12;

  drawHeading('2. Supported Hosting Panels');
  drawLine('- cPanel & Hostinger: MySQL Database Wizard -> phpMyAdmin -> File Manager (public_html/).');
  drawLine('- DirectAdmin: MySQL Management -> phpMyAdmin -> domains/yourdomain.com/public_html/.');
  drawLine('- CWP7 (CentOS Web Panel): SQL Services -> MySQL Manager -> /home/user/public_html/.');
  drawLine('- CloudPanel: PHP 8+ site -> Nginx deny /.env & /backups/ -> htdocs/yourdomain.com/.');
  drawLine('- aaPanel: Website -> PHP 8.1+ -> /www/wwwroot/yourdomain.com/.');
  drawLine('- Docker / XAMPP: Mount into /var/www/html or C:\\xampp\\htdocs\\yadvi-galaxy\\.');
  y -= 12;

  drawHeading('3. Security Safeguards');
  drawLine('- Zero real secrets, API keys, or SMTP passwords are included in SQL dumps or guides.');
  drawLine('- Configured keys are exported as ***CONFIGURED*** markers only.');
  drawLine('- .htaccess denies public HTTP access to .env, *.sql, backups/, and *.json.');
  drawLine('- All PHP forms use CSRF tokens, prepared PDO statements, and password_hash().');
  y -= 12;

  drawHeading('4. Live Bundle Summary');
  drawLine(`- Brand: ${ctx.siteConfig.brandName}`);
  drawLine(`- Export Timestamp: ${new Date().toISOString()}`);
  drawLine(`- Active Email Provider: ${ctx.authEmailSummary.activeEmailProvider}`);
  drawLine(`- Active Login Design: ${ctx.authEmailSummary.loginDesignId}`);
  drawLine(`- Registered Customers (count only): ${ctx.customers.length}`);
  drawLine(`- Configured Server Secrets: ${ctx.configuredSecretNames.length} (values masked)`);

  page1.drawText('GitHub Actions DirectAdmin FTP workflow included at .github/workflows/sync-to-directadmin.yml', {
    x: 44,
    y: 44,
    size: 9,
    font,
    color: rgb(0.4, 0.45, 0.55),
  });

  return doc.save();
}

export function buildPhpBundleFiles(ctx: HostingExportContext): BundleFileEntry[] {
  const phpDir = path.resolve(ctx.rootDir, 'php-website');
  const entries: BundleFileEntry[] = [];

  if (fs.existsSync(phpDir)) {
    const names = fs.readdirSync(phpDir).sort();
    for (const name of names) {
      if (name === '.env') continue; // never expose a real .env
      const resolved = path.resolve(phpDir, name);
      if (!resolved.startsWith(phpDir + path.sep)) continue;
      if (!fs.statSync(resolved).isFile()) continue;
      // Skip dotfiles except .env.example and .htaccess
      if (name.startsWith('.') && name !== '.env.example' && name !== '.htaccess') continue;
      const content = fs.readFileSync(resolved, 'utf8');
      entries.push({
        filename: name,
        description: FILE_DESCRIPTIONS[name] || 'Standalone PHP bundle file',
        content,
      });
    }
  }

  entries.push({
    filename: 'CONFIGURATION_GUIDE.html',
    description: FILE_DESCRIPTIONS['CONFIGURATION_GUIDE.html'],
    content: generateConfigurationGuideHtml(ctx),
  });
  entries.push({
    filename: 'database-dump.sql',
    description: FILE_DESCRIPTIONS['database-dump.sql'],
    content: generateSqlDump(ctx),
  });
  entries.push({
    filename: 'backups/latest_settings_backup.json',
    description: FILE_DESCRIPTIONS['backups/latest_settings_backup.json'],
    content: generateSettingsBackupJson(ctx),
  });
  entries.push({
    filename: 'backups/latest_settings_backup.csv',
    description: FILE_DESCRIPTIONS['backups/latest_settings_backup.csv'],
    content: generateSettingsBackupCsv(ctx),
  });

  const wfPath = path.resolve(ctx.rootDir, '.github', 'workflows', 'sync-to-directadmin.yml');
  if (fs.existsSync(wfPath)) {
    entries.push({
      filename: '.github/workflows/sync-to-directadmin.yml',
      description: FILE_DESCRIPTIONS['.github/workflows/sync-to-directadmin.yml'],
      content: fs.readFileSync(wfPath, 'utf8'),
    });
  }

  return entries;
}

export async function buildCompleteZipBuffer(ctx: HostingExportContext): Promise<Buffer> {
  const zip = new JSZip();
  const root = zip.folder('yadvi-galaxy-php-website')!;

  const files = buildPhpBundleFiles(ctx);
  for (const f of files) {
    root.file(f.filename, f.content);
  }

  const pdfBytes = await generateConfigurationManualPdf(ctx);
  root.file('Configuration-Manual.pdf', Buffer.from(pdfBytes));

  const dataBackup = {
    exportedAt: new Date().toISOString(),
    brandName: ctx.siteConfig.brandName,
    products: getSeededProducts(ctx),
    orders: [],
    settings: {
      brandName: ctx.siteConfig.brandName,
      footerTagline: ctx.siteConfig.footerTagline,
      contactEmail: ctx.siteConfig.contactEmail,
      authEmailSummary: ctx.authEmailSummary,
    },
    subscribers: [],
    inquiries: [],
  };
  root.file('data-backup.json', JSON.stringify(dataBackup, null, 2));

  // Populate uploads/ safely with any image assets found locally (deduplicated)
  const uploadsFolder = root.folder('uploads')!;
  const addedNames = new Set<string>();
  const assetDirs = [
    path.resolve(ctx.rootDir, 'src', 'assets', 'images'),
    path.resolve(ctx.rootDir, 'uploads'),
  ];
  const imgExt = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
  for (const dir of assetDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const safeName = path.basename(name);
      if (addedNames.has(safeName)) continue;
      if (!imgExt.has(path.extname(safeName).toLowerCase())) continue;
      const full = path.resolve(dir, safeName);
      if (!full.startsWith(dir + path.sep)) continue;
      if (fs.statSync(full).isFile()) {
        uploadsFolder.file(safeName, fs.readFileSync(full));
        addedNames.add(safeName);
      }
    }
  }
  if (addedNames.size === 0) {
    uploadsFolder.file('.gitkeep', '');
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export interface DbConnectionTestResult {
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

function isLocalhostValue(host: string): boolean {
  const h = host.trim().toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

function extractRawDbErrorDetails(err: unknown): { code: string; message: string } {
  if (!err || typeof err !== 'object') {
    return { code: 'UNKNOWN', message: String(err || 'Database connection failed.') };
  }
  const e = err as {
    code?: unknown;
    errno?: unknown;
    sqlState?: unknown;
    message?: unknown;
    syscall?: unknown;
    address?: unknown;
    port?: unknown;
    errors?: unknown[];
  };
  const code = typeof e.code === 'string' && e.code.trim() ? e.code.trim() : '';
  const directMsg = typeof e.message === 'string' ? e.message.trim() : '';

  // Node 22 net.connect to `localhost` often throws AggregateError with empty .message
  if (Array.isArray(e.errors) && e.errors.length > 0) {
    const parts: string[] = [];
    let firstCode = code;
    for (const sub of e.errors.slice(0, 4)) {
      if (sub && typeof sub === 'object') {
        const s = sub as { code?: unknown; message?: unknown; address?: unknown; port?: unknown };
        const sCode = typeof s.code === 'string' ? s.code.trim() : '';
        if (!firstCode && sCode) firstCode = sCode;
        const sMsg = typeof s.message === 'string' ? s.message.trim() : '';
        if (sMsg) {
          parts.push(sMsg);
        } else if (sCode) {
          const addr = s.address ? ` ${String(s.address)}${s.port ? `:${String(s.port)}` : ''}` : '';
          parts.push(`${sCode}${addr}`);
        }
      }
    }
    const joined = parts.join('; ');
    return {
      code: firstCode || 'CONNECTION_FAILED',
      message: directMsg || joined || `Connection failed (${firstCode || 'AggregateError'}).`,
    };
  }

  if (directMsg) {
    return { code: code || (e.sqlState ? `SQLSTATE_${String(e.sqlState)}` : 'ERROR'), message: directMsg };
  }

  const addr = e.address ? ` ${String(e.address)}${e.port ? `:${String(e.port)}` : ''}` : '';
  const syscall = typeof e.syscall === 'string' ? ` (${e.syscall})` : '';
  return {
    code: code || 'CONNECTION_FAILED',
    message: code ? `${code}${syscall}${addr}`.trim() : 'Database connection failed without a server message.',
  };
}

function formatDbError(
  err: unknown,
  engine: 'mysql' | 'postgresql',
  target: DbTargetConfig,
  authMode: 'saved-or-input' | 'env-fallback' | 'empty'
): { message: string; errorCode: string; hints: string[] } {
  const { code, message: rawMessage } = extractRawDbErrorDetails(err);
  const label = engine === 'mysql' ? 'MySQL' : 'PostgreSQL';
  const defaultPort = engine === 'mysql' ? 3306 : 5432;
  const port = Number(target.port) || defaultPort;
  const host = target.host || 'localhost';
  const isLocal = isLocalhostValue(host);
  const serviceName = engine === 'mysql' ? 'mysql' : 'postgres';
  const upperCode = code.toUpperCase();
  const upperMsg = rawMessage.toUpperCase();
  const hints: string[] = [];

  if (upperCode === 'ECONNREFUSED' || upperMsg.includes('ECONNREFUSED')) {
    if (isLocal) {
      hints.push(
        `You used "${host}:${port}", which points inside the app container itself — not your host computer or another container.`
      );
      hints.push(
        `If using Docker Compose with "--profile ${serviceName}", set Host to "${serviceName}" (Port ${defaultPort}).`
      );
      hints.push(
        `If ${label} is installed directly on your Docker host machine, set Host to "host.docker.internal" (Port ${port}) and ensure ${label} listens on 0.0.0.0.`
      );
      hints.push(
        `If running in a cloud preview sandbox, it cannot reach a ${label} server running on your personal PC's localhost.`
      );
    } else {
      hints.push(
        `Connection was refused at ${host}:${port}. Confirm ${label} is running and listening on TCP port ${port}.`
      );
      hints.push(
        `Check that your server firewall / cloud security group allows inbound TCP port ${port} and bind-address permits remote connections.`
      );
    }
  } else if (upperCode === 'ENOTFOUND' || upperCode === 'EAI_AGAIN') {
    hints.push(
      `Hostname "${host}" could not be resolved by DNS. Check spelling, or use an IP address or Docker service name ("${serviceName}").`
    );
  } else if (upperCode === 'ETIMEDOUT' || upperMsg.includes('TIMEOUT') || upperMsg.includes('TIMED OUT')) {
    hints.push(
      `Timed out reaching ${host}:${port}. Check firewall rules, Remote ${label} IP allowlist (e.g. cPanel/DirectAdmin), and port ${port}.`
    );
    if (isLocal) {
      hints.push(
        `Inside Docker, use "${serviceName}" (Compose DB) or "host.docker.internal" (host DB) instead of "${host}".`
      );
    }
  } else if (upperCode === 'ER_ACCESS_DENIED_ERROR' || upperCode === '28P01' || upperMsg.includes('ACCESS DENIED')) {
    hints.push(
      `Invalid credentials for user "${target.user}" on database "${target.database}". Double-check username and password.`
    );
    if (engine === 'mysql') {
      hints.push(
        `Ensure your MySQL user is allowed from this host (e.g. GRANT ALL PRIVILEGES ON \`${target.database}\`.* TO '${target.user}'@'%'; FLUSH PRIVILEGES;).`
      );
    }
    if (authMode === 'env-fallback') {
      hints.push(
        `Password field was blank so the server used ${engine === 'mysql' ? 'DB_PASS' : 'PG_PASSWORD'} from .env — enter the exact password for this target if it differs.`
      );
    } else if (authMode === 'empty') {
      hints.push(`No password was provided and ${engine === 'mysql' ? 'DB_PASS' : 'PG_PASSWORD'} is not set in .env.`);
    }
  } else if (upperCode === 'ER_BAD_DB_ERROR' || upperCode === '3D000' || upperMsg.includes('UNKNOWN DATABASE')) {
    hints.push(
      `Database "${target.database}" does not exist on ${host}:${port}. Create it first (e.g. CREATE DATABASE \`${target.database}\` CHARACTER SET utf8mb4;) or import php-website/schema.sql.`
    );
  } else if (upperCode === 'ER_NO_SUCH_TABLE' || upperCode === '42P01') {
    hints.push(
      `The "admin_settings" table is missing in "${target.database}". Sync TO this database once first or import php-website/schema.sql.`
    );
  } else if (upperCode === 'PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED' || upperMsg.includes('PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED') || upperMsg.includes('RSA PUBLIC KEY')) {
    hints.push(
      `MySQL requested sha256_password / caching_sha2_password RSA public key authentication. Enable "Require TLS/SSL" for encrypted auth (recommended), or retry after saving to use automatic TLS / allowPublicKeyRetrieval fallback.`
    );
  } else if (upperCode === 'ER_NOT_SUPPORTED_AUTH_MODE') {
    hints.push(
      `MySQL authentication plugin is incompatible. Update the user password plugin or use MariaDB 11 / mysql_native_password.`
    );
  } else if (upperCode.includes('SSL') || upperMsg.includes('SSL') || upperMsg.includes('TLS')) {
    hints.push(
      `TLS/SSL negotiation failed. Toggle "Require SSL/TLS" ${target.ssl ? 'OFF for local/Docker databases without TLS' : 'ON if your remote database enforces SSL'}.`
    );
  } else {
    hints.push(
      `Verify Host (${host}), Port (${port}), Database (${target.database}), Username (${target.user}), Password, and SSL (${target.ssl ? 'ON' : 'OFF'}).`
    );
  }

  const message =
    upperCode && !rawMessage.toUpperCase().includes(upperCode)
      ? `[${code}] ${rawMessage}`
      : rawMessage;

  return { message: message.slice(0, 320), errorCode: code, hints };
}

function isMysqlTlsFallbackError(err: unknown): boolean {
  const { code, message } = extractRawDbErrorDetails(err);
  const upperCode = code.toUpperCase();
  const upperMsg = message.toUpperCase();
  // Never fall back to plaintext for real auth, missing database, or network-unreachable errors.
  if (
    upperCode === 'ER_ACCESS_DENIED_ERROR' ||
    upperCode === 'ER_BAD_DB_ERROR' ||
    upperCode === 'ECONNREFUSED' ||
    upperCode === 'ENOTFOUND' ||
    upperCode === 'EAI_AGAIN' ||
    upperCode === 'ETIMEDOUT' ||
    upperMsg.includes('ACCESS DENIED')
  ) {
    return false;
  }
  return (
    upperCode === 'HANDSHAKE_NO_SSL_SUPPORT' ||
    upperCode === 'SERVER_DOES_NOT_SUPPORT_SSL' ||
    upperCode === 'HANDSHAKE_SSL_ERROR' ||
    upperCode === 'PROTOCOL_CONNECTION_LOST' ||
    upperCode === 'ECONNRESET' ||
    upperMsg.includes('DOES NOT SUPPORT SSL') ||
    upperMsg.includes('NO_SSL_SUPPORT') ||
    upperMsg.includes('SSL CONNECTION ERROR') ||
    upperMsg.includes('WRONG VERSION NUMBER') ||
    upperMsg.includes('SSL') ||
    upperMsg.includes('TLS')
  );
}

async function openMysqlConnection(options: {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: boolean;
  connectTimeout?: number;
}): Promise<{ conn: mysql.Connection; mode: 'tls' | 'tls-auto' | 'plain-public-key' }> {
  const base: mysql.ConnectionOptions = {
    host: options.host,
    port: options.port,
    user: options.user,
    password: options.password,
    database: options.database,
    connectTimeout: options.connectTimeout ?? 6000,
  };

  if (options.ssl) {
    const conn = await mysql.createConnection({
      ...base,
      ssl: { rejectUnauthorized: false },
    });
    return { conn, mode: 'tls' };
  }

  // First try opportunistic TLS (encrypted & natively satisfies sha256_password / caching_sha2_password).
  try {
    const conn = await mysql.createConnection({
      ...base,
      ssl: { rejectUnauthorized: false },
    });
    return { conn, mode: 'tls-auto' };
  } catch (tlsErr) {
    if (!isMysqlTlsFallbackError(tlsErr)) {
      throw tlsErr;
    }
  }

  // Fallback for non-TLS MySQL 8+/9+ servers using sha256_password / caching_sha2_password.
  const conn = await mysql.createConnection({
    ...base,
    ssl: undefined,
    allowPublicKeyRetrieval: true,
  });
  return { conn, mode: 'plain-public-key' };
}

export async function loadExternalDbState(
  engine: 'mysql' | 'postgresql',
  target: DbTargetConfig
): Promise<LoadedFullDbState> {
  const defaultPort = engine === 'mysql' ? 3306 : 5432;
  const host = (target.host || '').trim();
  const port = Number(target.port) || defaultPort;
  const database = (target.database || '').trim();
  const user = (target.user || '').trim();
  const ssl = Boolean(target.ssl);

  if (!host || !database || !user) {
    return { hasAnyData: false };
  }

  if (engine === 'mysql') {
    const password =
      typeof target.password === 'string' && target.password.length > 0
        ? target.password
        : (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim();
    let conn: mysql.Connection | null = null;
    try {
      const opened = await openMysqlConnection({
        host,
        port,
        user,
        password,
        database,
        ssl,
        connectTimeout: 6000,
      });
      conn = opened.conn;
      return await loadFullStateFromMysql(conn);
    } finally {
      await conn?.end().catch(() => undefined);
    }
  }

  const password =
    typeof target.password === 'string' && target.password.length > 0
      ? target.password
      : (process.env.PG_PASSWORD || process.env.PG_PASS || '').trim();
  const client = new pg.Client({
    host,
    port,
    user,
    password,
    database,
    connectionTimeoutMillis: 6000,
    ssl: ssl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await client.connect();
    return await loadFullStateFromPostgres(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function testExternalDbConnection(
  engine: 'mysql' | 'postgresql',
  target: DbTargetConfig
): Promise<DbConnectionTestResult> {
  const start = Date.now();
  const defaultPort = engine === 'mysql' ? 3306 : 5432;
  const host = (target.host || '').trim();
  const port = Number(target.port) || defaultPort;
  const database = (target.database || '').trim();
  const user = (target.user || '').trim();
  const ssl = Boolean(target.ssl);

  if (!host || !database || !user) {
    const missing: string[] = [];
    if (!host) missing.push('Host');
    if (!database) missing.push('Database Name');
    if (!user) missing.push('Username');
    return {
      ok: false,
      latencyMs: 0,
      errorCode: 'MISSING_FIELDS',
      message: `Missing required field(s): ${missing.join(', ')}.`,
      target: { engine, host, port, database, user, ssl, authMode: 'empty' },
      hints: [
        `Fill in Host (e.g. "mysql" in Docker Compose, "host.docker.internal" for host DB, or your remote DB host), Port (${defaultPort}), Database Name, Username, and Password.`,
      ],
    };
  }

  if (engine === 'mysql') {
    const envPass = (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim();
    const hasExplicitPass = typeof target.password === 'string' && target.password.length > 0;
    const password = hasExplicitPass ? target.password! : envPass;
    const authMode: 'saved-or-input' | 'env-fallback' | 'empty' = hasExplicitPass
      ? 'saved-or-input'
      : envPass
        ? 'env-fallback'
        : 'empty';
    let conn: mysql.Connection | null = null;
    try {
      const opened = await openMysqlConnection({
        host,
        port,
        user,
        password,
        database,
        ssl,
        connectTimeout: 6000,
      });
      conn = opened.conn;
      await conn.ping();
      const hints: string[] = [];
      if (authMode === 'env-fallback') {
        hints.push('Connected using DB_PASS from server .env because the target password field is empty.');
      }
      if (opened.mode === 'tls-auto') {
        hints.push('Automatically negotiated TLS encryption (recommended for sha256_password / caching_sha2_password).');
      } else if (opened.mode === 'plain-public-key') {
        hints.push('Server did not support TLS, so connected using allowPublicKeyRetrieval=true. Enable TLS on the MySQL server for stronger security.');
      }
      return {
        ok: true,
        latencyMs: Date.now() - start,
        message: `MySQL connection succeeded (${user}@${host}:${port}/${database})${opened.mode === 'tls-auto' ? ' via auto-TLS' : opened.mode === 'plain-public-key' ? ' via public-key retrieval' : ''}.`,
        target: { engine, host, port, database, user, ssl: ssl || opened.mode === 'tls-auto', authMode },
        hints: hints.length > 0 ? hints : undefined,
      };
    } catch (err) {
      const formatted = formatDbError(err, 'mysql', { ...target, host, port, database, user, ssl }, authMode);
      return {
        ok: false,
        latencyMs: Date.now() - start,
        errorCode: formatted.errorCode,
        message: formatted.message,
        target: { engine, host, port, database, user, ssl, authMode },
        hints: formatted.hints,
      };
    } finally {
      await conn?.end().catch(() => undefined);
    }
  }

  const envPass = (process.env.PG_PASSWORD || '').trim();
  const hasExplicitPass = typeof target.password === 'string' && target.password.length > 0;
  const password = hasExplicitPass ? target.password! : envPass;
  const authMode: 'saved-or-input' | 'env-fallback' | 'empty' = hasExplicitPass
    ? 'saved-or-input'
    : envPass
      ? 'env-fallback'
      : 'empty';
  const client = new pg.Client({
    host,
    port,
    user,
    password,
    database,
    connectionTimeoutMillis: 6000,
    ssl: ssl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return {
      ok: true,
      latencyMs: Date.now() - start,
      message: `PostgreSQL connection succeeded (${user}@${host}:${port}/${database}).`,
      target: { engine, host, port, database, user, ssl, authMode },
      hints:
        authMode === 'env-fallback'
          ? ['Connected using PG_PASSWORD from server .env because the target password field is empty.']
          : undefined,
    };
  } catch (err) {
    const formatted = formatDbError(err, 'postgresql', { ...target, host, port, database, user, ssl }, authMode);
    return {
      ok: false,
      latencyMs: Date.now() - start,
      errorCode: formatted.errorCode,
      message: formatted.message,
      target: { engine, host, port, database, user, ssl, authMode },
      hints: formatted.hints,
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function testDbSyncTarget(
  target: DbSyncTarget,
  dataDir: string
): Promise<DbConnectionTestResult> {
  const start = Date.now();
  if (target.engine === 'nodejs') {
    try {
      const dir = resolveSafeNodejsBackupDir(dataDir, target);
      const probe = path.resolve(dir, '.write_check');
      fs.writeFileSync(probe, 'ok', 'utf8');
      fs.unlinkSync(probe);
      return {
        ok: true,
        latencyMs: Date.now() - start,
        message: `Node.js backup folder is writable (${target.database}).`,
        target: {
          engine: 'nodejs',
          host: 'local',
          port: 0,
          database: target.database,
          user: '',
          ssl: false,
          authMode: 'local',
        },
      };
    } catch (err) {
      const { code, message } = extractRawDbErrorDetails(err);
      return {
        ok: false,
        latencyMs: Date.now() - start,
        errorCode: code,
        message: message.slice(0, 220) || 'Node.js backup folder check failed.',
        target: {
          engine: 'nodejs',
          host: 'local',
          port: 0,
          database: target.database,
          user: '',
          ssl: false,
          authMode: 'local',
        },
        hints: [
          `Ensure the server user has read/write permissions for "${target.database}" (inside Docker, check host bind mount permissions on ./data).`,
        ],
      };
    }
  }
  return testExternalDbConnection(target.engine, target);
}

export function writeLocalBackups(
  ctx: HostingExportContext,
  targetDir?: string,
  formats: Array<'json' | 'csv' | 'sql'> = ['json', 'csv', 'sql']
): { jsonPath?: string; csvPath?: string; sqlPath?: string; written: string[] } {
  const backupsDir = targetDir || path.resolve(ctx.dataDir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const written: string[] = [];
  let jsonPath: string | undefined;
  let csvPath: string | undefined;
  let sqlPath: string | undefined;
  if (formats.includes('json')) {
    jsonPath = path.resolve(backupsDir, 'latest_settings_backup.json');
    fs.writeFileSync(jsonPath, generateSettingsBackupJson(ctx), 'utf8');
    written.push('latest_settings_backup.json');
  }
  if (formats.includes('csv')) {
    csvPath = path.resolve(backupsDir, 'latest_settings_backup.csv');
    fs.writeFileSync(csvPath, generateSettingsBackupCsv(ctx), 'utf8');
    written.push('latest_settings_backup.csv');
  }
  if (formats.includes('sql')) {
    sqlPath = path.resolve(backupsDir, 'database-dump.sql');
    fs.writeFileSync(sqlPath, generateSqlDump(ctx), 'utf8');
    written.push('database-dump.sql');
  }
  return { jsonPath, csvPath, sqlPath, written };
}

interface SnapshotBundle {
  sourceLabel: string;
  jsonText: string;
  csvText: string;
  sqlText: string;
  brandName: string;
  footerTagline: string;
  footerCopyright: string;
  contactEmail: string;
  activeEmailProvider: string;
  loginDesignId: string;
}

function buildSnapshotFromContext(ctx: HostingExportContext, sourceLabel: string): SnapshotBundle {
  return {
    sourceLabel,
    jsonText: generateSettingsBackupJson(ctx),
    csvText: generateSettingsBackupCsv(ctx),
    sqlText: generateSqlDump(ctx),
    brandName: ctx.siteConfig.brandName,
    footerTagline: ctx.siteConfig.footerTagline,
    footerCopyright: ctx.siteConfig.footerCopyright,
    contactEmail: ctx.siteConfig.contactEmail,
    activeEmailProvider: ctx.authEmailSummary.activeEmailProvider,
    loginDesignId: ctx.authEmailSummary.loginDesignId,
  };
}

function parseSnapshotOverride(
  rawJson: string,
  baseCtx: HostingExportContext,
  sourceLabel: string
): SnapshotBundle | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') return null;
    const mergedSite: SiteConfig =
      parsed.siteConfig && typeof parsed.siteConfig === 'object'
        ? { ...baseCtx.siteConfig, ...parsed.siteConfig }
        : baseCtx.siteConfig;
    const tempCtx: HostingExportContext = {
      ...baseCtx,
      siteConfig: mergedSite,
      authEmailSummary:
        parsed.authEmailSummary && typeof parsed.authEmailSummary === 'object'
          ? { ...baseCtx.authEmailSummary, ...parsed.authEmailSummary }
          : baseCtx.authEmailSummary,
    };
    return buildSnapshotFromContext(tempCtx, sourceLabel);
  } catch {
    return null;
  }
}

async function readSnapshotFromSource(
  sourceTargetId: string,
  store: DbSyncStore,
  ctx: HostingExportContext
): Promise<SnapshotBundle> {
  if (!sourceTargetId || sourceTargetId === 'local') {
    return buildSnapshotFromContext(ctx, 'Primary Node.js Store');
  }
  const source = store.targets.find((t) => t.id === sourceTargetId);
  if (!source || source.engine === 'nodejs') {
    if (source?.engine === 'nodejs') {
      try {
        const dir = resolveSafeNodejsBackupDir(ctx.dataDir, source);
        const jf = path.resolve(dir, 'latest_settings_backup.json');
        if (fs.existsSync(jf)) {
          const parsed = parseSnapshotOverride(fs.readFileSync(jf, 'utf8'), ctx, source.label);
          if (parsed) return parsed;
        }
      } catch {
        // Fallback to live context
      }
      return buildSnapshotFromContext(ctx, source.label);
    }
    return buildSnapshotFromContext(ctx, 'Primary Node.js Store');
  }

  if (source.engine === 'mysql') {
    const envPass = (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim();
    const hasExplicitPass = typeof source.password === 'string' && source.password.length > 0;
    const authMode = hasExplicitPass ? 'saved-or-input' : envPass ? 'env-fallback' : 'empty';
    let conn: mysql.Connection | null = null;
    try {
      const opened = await openMysqlConnection({
        host: source.host,
        port: source.port || 3306,
        user: source.user,
        password: hasExplicitPass ? source.password! : envPass,
        database: source.database,
        ssl: Boolean(source.ssl),
        connectTimeout: 6000,
      });
      conn = opened.conn;
      const [rows] = await conn.execute(
        'SELECT setting_value FROM admin_settings WHERE setting_key = ? LIMIT 1',
        ['yadvi_galaxy_backup_json']
      );
      const list = Array.isArray(rows) ? rows : [];
      const first = list[0] as { setting_value?: string } | undefined;
      if (first?.setting_value) {
        const parsed = parseSnapshotOverride(first.setting_value, ctx, source.label);
        if (parsed) return parsed;
      }
      throw new Error(
        `No snapshot found in MySQL source "${source.label}". Sync TO it once first or switch Source Database to "Primary Node.js Store (Live)".`
      );
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('No snapshot found in MySQL source')) {
        throw err;
      }
      const formatted = formatDbError(err, 'mysql', source, authMode);
      throw new Error(formatted.message);
    } finally {
      await conn?.end().catch(() => undefined);
    }
  }

  const envPass = (process.env.PG_PASSWORD || '').trim();
  const hasExplicitPass = typeof source.password === 'string' && source.password.length > 0;
  const authMode = hasExplicitPass ? 'saved-or-input' : envPass ? 'env-fallback' : 'empty';
  const client = new pg.Client({
    host: source.host,
    port: source.port || 5432,
    user: source.user,
    password: hasExplicitPass ? source.password! : envPass,
    database: source.database,
    connectionTimeoutMillis: 6000,
    ssl: source.ssl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await client.connect();
    const res = await client.query(
      'SELECT setting_value FROM admin_settings WHERE setting_key = $1 LIMIT 1',
      ['yadvi_galaxy_backup_json']
    );
    const val = res.rows[0]?.setting_value;
    if (typeof val === 'string' && val.length > 0) {
      const parsed = parseSnapshotOverride(val, ctx, source.label);
      if (parsed) return parsed;
    }
    throw new Error(
      `No snapshot found in PostgreSQL source "${source.label}". Sync TO it once first or switch Source Database to "Primary Node.js Store (Live)".`
    );
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('No snapshot found in PostgreSQL source')) {
      throw err;
    }
    const formatted = formatDbError(err, 'postgresql', source, authMode);
    throw new Error(formatted.message);
  } finally {
    await client.end().catch(() => undefined);
  }
}

function appendHistory(store: DbSyncStore, entry: DbSyncHistoryEntry): void {
  store.history.unshift(entry);
  if (store.history.length > MAX_SYNC_HISTORY) {
    store.history.length = MAX_SYNC_HISTORY;
  }
}

export async function runMultiTargetSync(params: {
  store: DbSyncStore;
  ctx: HostingExportContext;
  sourceTargetId?: string;
  targetIds?: string[];
  trigger: DbSyncTrigger;
}): Promise<{
  sourceLabel: string;
  results: Array<{
    targetId: string;
    label: string;
    engine: DbTargetEngine;
    ok: boolean;
    latencyMs: number;
    message: string;
  }>;
}> {
  const { store, ctx, trigger } = params;
  const sourceId = params.sourceTargetId || store.schedule.sourceTargetId || 'local';

  let selectedTargets: DbSyncTarget[];
  if (Array.isArray(params.targetIds) && params.targetIds.length > 0) {
    const idSet = new Set(params.targetIds);
    selectedTargets = store.targets.filter((t) => idSet.has(t.id));
  } else {
    selectedTargets = store.targets.filter((t) => t.enabled);
  }

  // Prevent syncing a source straight back onto itself when other targets are selected
  if (sourceId !== 'local' && selectedTargets.length > 1) {
    selectedTargets = selectedTargets.filter((t) => t.id !== sourceId);
  }

  const results: Array<{
    targetId: string;
    label: string;
    engine: DbTargetEngine;
    ok: boolean;
    latencyMs: number;
    message: string;
  }> = [];

  if (sourceId !== 'local' && selectedTargets.length === 1 && selectedTargets[0].id === sourceId) {
    const self = selectedTargets[0];
    const msg = `Cannot sync "${self.label}" onto itself. Set Source Database to "Primary Node.js Store (Live)" or pick a different target.`;
    return {
      sourceLabel: self.label,
      results: [
        {
          targetId: self.id,
          label: self.label,
          engine: self.engine,
          ok: false,
          latencyMs: 0,
          message: msg,
        },
      ],
    };
  }

  if (selectedTargets.length === 0) {
    return { sourceLabel: 'Primary Node.js Store', results };
  }

  let snapshot: SnapshotBundle;
  try {
    snapshot = await readSnapshotFromSource(sourceId, store, ctx);
  } catch (err) {
    const { message: msg } = extractRawDbErrorDetails(err);
    const safeMsg = msg.slice(0, 260) || 'Failed to read source DB snapshot.';
    for (const target of selectedTargets) {
      results.push({
        targetId: target.id,
        label: target.label,
        engine: target.engine,
        ok: false,
        latencyMs: 0,
        message: safeMsg,
      });
      appendHistory(store, {
        id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        trigger,
        sourceLabel: sourceId,
        targetId: target.id,
        targetLabel: target.label,
        engine: target.engine,
        ok: false,
        latencyMs: 0,
        message: msg,
      });
    }
    store.lastSyncAt = Date.now();
    store.lastSyncSummary = `Source read failed: ${msg}`;
    saveDbSyncStore(ctx.dataDir, store);
    return { sourceLabel: sourceId, results };
  }

  for (const target of selectedTargets) {
    const start = Date.now();
    let ok = false;
    let message = '';

    try {
      if (target.engine === 'nodejs') {
        const dir = resolveSafeNodejsBackupDir(ctx.dataDir, target);
        const formats = target.formats && target.formats.length > 0 ? target.formats : ['json', 'csv', 'sql'];
        const written: string[] = [];
        if (formats.includes('json')) {
          fs.writeFileSync(path.resolve(dir, 'latest_settings_backup.json'), snapshot.jsonText, 'utf8');
          written.push('json');
        }
        if (formats.includes('csv')) {
          fs.writeFileSync(path.resolve(dir, 'latest_settings_backup.csv'), snapshot.csvText, 'utf8');
          written.push('csv');
        }
        if (formats.includes('sql')) {
          fs.writeFileSync(path.resolve(dir, 'database-dump.sql'), snapshot.sqlText, 'utf8');
          written.push('sql');
        }
        store.lastBackupAt = Date.now();
        ok = true;
        message = `Saved ${written.join(', ').toUpperCase()} to ${target.database}.`;
      } else if (target.engine === 'mysql') {
        const password = target.password || (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim();
        if (!target.host || !target.database || !target.user) {
          throw new Error('Host, database name, and username are required.');
        }
        let conn: mysql.Connection | null = null;
        try {
          const opened = await openMysqlConnection({
            host: target.host,
            port: target.port || 3306,
            user: target.user,
            password,
            database: target.database,
            ssl: Boolean(target.ssl),
            connectTimeout: 6000,
          });
          conn = opened.conn;
          await conn.execute(
            `CREATE TABLE IF NOT EXISTS admin_settings (
              setting_key VARCHAR(120) NOT NULL PRIMARY KEY,
              setting_value LONGTEXT NULL,
              updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`
          );
          const kvPairs: Array<[string, string]> = [
            ['brand_name', snapshot.brandName],
            ['footer_tagline', snapshot.footerTagline],
            ['footer_copyright', snapshot.footerCopyright],
            ['contact_email', snapshot.contactEmail],
            ['active_email_provider', snapshot.activeEmailProvider],
            ['login_design_id', snapshot.loginDesignId],
            ['yadvi_galaxy_backup_json', snapshot.jsonText],
          ];
          for (const [k, v] of kvPairs) {
            await conn.execute(
              `INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?)
               ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);`,
              [k, v]
            );
          }
          if (ctx.fullDbData) {
            const fullRes = await syncFullSchemaToMysql(conn, ctx.fullDbData);
            message = `Synced ${fullRes.tablesSynced + 1} tables to MySQL (${target.database}): ${fullRes.summary}.`;
          } else {
            message = `Synced snapshot to MySQL (${target.database}).`;
          }
          ok = true;
        } finally {
          await conn?.end().catch(() => undefined);
        }
      } else {
        const password = target.password || (process.env.PG_PASSWORD || process.env.PG_PASS || '').trim();
        if (!target.host || !target.database || !target.user) {
          throw new Error('Host, database name, and username are required.');
        }
        const client = new pg.Client({
          host: target.host,
          port: target.port || 5432,
          user: target.user,
          password,
          database: target.database,
          connectionTimeoutMillis: 6000,
          ssl: target.ssl ? { rejectUnauthorized: false } : undefined,
        });
        try {
          await client.connect();
          await client.query(`
            CREATE TABLE IF NOT EXISTS admin_settings (
              setting_key TEXT PRIMARY KEY,
              setting_value TEXT,
              updated_at TIMESTAMPTZ DEFAULT NOW()
            );
          `);
          const kvPairs: Array<[string, string]> = [
            ['brand_name', snapshot.brandName],
            ['footer_tagline', snapshot.footerTagline],
            ['footer_copyright', snapshot.footerCopyright],
            ['contact_email', snapshot.contactEmail],
            ['active_email_provider', snapshot.activeEmailProvider],
            ['login_design_id', snapshot.loginDesignId],
            ['yadvi_galaxy_backup_json', snapshot.jsonText],
          ];
          for (const [k, v] of kvPairs) {
            await client.query(
              `INSERT INTO admin_settings (setting_key, setting_value) VALUES ($1, $2)
               ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW();`,
              [k, v]
            );
          }
          if (ctx.fullDbData) {
            const fullRes = await syncFullSchemaToPostgres(client, ctx.fullDbData);
            message = `Synced ${fullRes.tablesSynced + 1} tables to PostgreSQL (${target.database}): ${fullRes.summary}.`;
          } else {
            message = `Synced snapshot to PostgreSQL (${target.database}).`;
          }
          ok = true;
        } finally {
          await client.end().catch(() => undefined);
        }
      }
    } catch (err) {
      ok = false;
      if (target.engine === 'mysql' || target.engine === 'postgresql') {
        const envPass =
          target.engine === 'mysql'
            ? (process.env.DB_PASS || process.env.DB_PASSWORD || '').trim()
            : (process.env.PG_PASSWORD || process.env.PG_PASS || '').trim();
        const hasExplicitPass = typeof target.password === 'string' && target.password.length > 0;
        const authMode = hasExplicitPass ? 'saved-or-input' : envPass ? 'env-fallback' : 'empty';
        message = formatDbError(err, target.engine, target, authMode).message.slice(0, 260);
      } else {
        const { message: raw } = extractRawDbErrorDetails(err);
        message = raw.slice(0, 220) || `${target.engine} sync failed.`;
      }
    }

    const latencyMs = Date.now() - start;
    target.lastSyncAt = Date.now();
    target.lastSyncOk = ok;
    target.lastSyncMessage = message;

    results.push({
      targetId: target.id,
      label: target.label,
      engine: target.engine,
      ok,
      latencyMs,
      message,
    });
    appendHistory(store, {
      id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      trigger,
      sourceLabel: snapshot.sourceLabel,
      targetId: target.id,
      targetLabel: target.label,
      engine: target.engine,
      ok,
      latencyMs,
      message,
    });
  }

  const okCount = results.filter((r) => r.ok).length;
  store.lastSyncAt = Date.now();
  store.lastSyncSummary = `${okCount}/${results.length} succeeded (${trigger})`;
  saveDbSyncStore(ctx.dataDir, store);
  return { sourceLabel: snapshot.sourceLabel, results };
}

export function getServerClockLabel(now = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getDailySlotKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d} ${getServerClockLabel(now)}`;
}

export function computeNextScheduledRunAt(store: DbSyncStore, nowMs = Date.now()): number | null {
  if (!store.schedule.enabled) return null;
  const candidates: number[] = [];
  const intervalMs = Math.max(1, store.schedule.defaultIntervalMinutes) * 60_000;
  const base = store.schedule.lastScheduledRunAt || nowMs;
  const nextInterval = base + intervalMs <= nowMs ? nowMs + 30_000 : base + intervalMs;
  candidates.push(nextInterval);

  if (store.schedule.dailyTimes.length > 0) {
    const now = new Date(nowMs);
    for (const t of store.schedule.dailyTimes) {
      const [h, m] = t.split(':').map(Number);
      const next = new Date(now);
      next.setHours(h, m, 0, 0);
      if (next.getTime() <= nowMs) {
        next.setDate(next.getDate() + 1);
      }
      candidates.push(next.getTime());
    }
  }

  return candidates.length > 0 ? Math.min(...candidates) : null;
}

export function evaluateDueScheduledSync(
  store: DbSyncStore,
  now = new Date()
): { trigger: DbSyncTrigger; targetIds: string[]; slotKey?: string } | null {
  if (!store.schedule.enabled) return null;
  const activeAuto = store.targets.filter((t) => t.enabled && t.autoSync);
  if (activeAuto.length === 0) return null;

  const hhmm = getServerClockLabel(now);
  const slotKey = getDailySlotKey(now);
  if (store.schedule.dailyTimes.includes(hhmm) && store.schedule.lastDailySlotKey !== slotKey) {
    return {
      trigger: 'daily-time',
      targetIds: activeAuto.map((t) => t.id),
      slotKey,
    };
  }

  const nowMs = now.getTime();
  const customDue = activeAuto.filter((t) => {
    if (!t.intervalMinutes) return false;
    const dueMs = t.intervalMinutes * 60_000;
    return !t.lastSyncAt || nowMs - t.lastSyncAt >= dueMs;
  });
  if (customDue.length > 0) {
    return {
      trigger: 'target-interval',
      targetIds: customDue.map((t) => t.id),
    };
  }

  const globalTargets = activeAuto.filter((t) => !t.intervalMinutes);
  if (globalTargets.length > 0) {
    const globalDueMs = Math.max(1, store.schedule.defaultIntervalMinutes) * 60_000;
    const lastRun = store.schedule.lastScheduledRunAt || 0;
    if (nowMs - lastRun >= globalDueMs) {
      return {
        trigger: 'interval',
        targetIds: globalTargets.map((t) => t.id),
      };
    }
  }

  return null;
}
