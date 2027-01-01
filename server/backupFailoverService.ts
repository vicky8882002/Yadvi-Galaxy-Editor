import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const BACKUP_RETENTION_DAYS = 30;
export const BACKUP_RETENTION_MS = BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type BackupReason = 'auto_24h' | 'manual' | 'pre_restore' | 'pre_upgrade' | 'failover' | 'uploaded';
export type RestoreMode = 'replace' | 'merge' | 'append_new';
export type InsertPosition = 'start' | 'middle' | 'end';

export const BACKUP_TABLES = [
  { key: 'siteConfig', label: 'Site Settings, Branding, Menu & ads.txt', kind: 'object' as const },
  { key: 'users', label: 'Users & Customer Accounts', kind: 'array' as const },
  { key: 'cmsItems', label: 'Blog Posts & Pages', kind: 'array' as const },
  { key: 'ecommerce_rules', label: 'Download Rules & Quotas', kind: 'object' as const },
  { key: 'ecommerce_plans', label: 'Subscription Plans', kind: 'array' as const },
  { key: 'ecommerce_products', label: 'Shop Products & Overrides', kind: 'array' as const },
  { key: 'ecommerce_orders', label: 'Orders & Payments', kind: 'array' as const },
  { key: 'ecommerce_entitlements', label: 'Member Entitlements', kind: 'array' as const },
  { key: 'ecommerce_currencies', label: 'World Currencies & FX Rates', kind: 'array' as const },
  { key: 'errorLogs', label: 'System & Error Logs', kind: 'array' as const },
] as const;

export type BackupTableKey = (typeof BACKUP_TABLES)[number]['key'];

const VALID_TABLE_KEYS = new Set<string>(BACKUP_TABLES.map((t) => t.key));

export interface BackupSnapshotFile {
  id: string;
  label: string;
  reason: BackupReason;
  createdAt: number;
  expiresAt: number;
  tableCounts: Record<string, number>;
  tables: Record<BackupTableKey, any>;
}

export interface BackupSummary {
  id: string;
  label: string;
  reason: BackupReason;
  createdAt: number;
  expiresAt: number;
  sizeBytes: number;
  totalRecords: number;
  tableCounts: Record<string, number>;
}

export interface TableDiffPreview {
  table: BackupTableKey;
  label: string;
  kind: 'object' | 'array';
  currentCount: number;
  backupCount: number;
  addedCount: number;
  updatedCount: number;
  removedCount: number;
  sampleAdded: string[];
  sampleUpdated: string[];
}

export interface FailoverTargetHealth {
  targetId: string;
  status: 'healthy' | 'degraded' | 'down' | 'syncing' | 'unknown';
  consecutiveFailures: number;
  lastCheckedAt: number | null;
  lastLatencyMs: number | null;
  lastError: string;
  downSince: number | null;
  needsResync: boolean;
  lastResyncedAt: number | null;
}

export interface FailoverEventLog {
  id: string;
  timestamp: number;
  severity: 'info' | 'warn' | 'critical' | 'ok';
  message: string;
  fromTargetId?: string;
  toTargetId?: string;
}

export interface FailoverConfigStore {
  enabled: boolean;
  primaryTargetId: string;
  activeTargetId: string;
  standbyOrder: string[];
  failureThreshold: number;
  autoFailback: boolean;
  checkIntervalSeconds: number;
  lastAutoBackupAt: number | null;
  health: Record<string, FailoverTargetHealth>;
  events: FailoverEventLog[];
  updatedAt: number;
}

function archiveDir(dataDir: string): string {
  const dir = path.resolve(dataDir, 'backups', 'archive');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function failoverFile(dataDir: string): string {
  return path.resolve(dataDir, 'db_failover.json');
}

function safeBackupId(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 80) return '';
  return cleaned;
}

function getRowIdentity(row: any): string {
  if (!row || typeof row !== 'object') return '';
  if (typeof row.id === 'string' && row.id) return row.id;
  if (typeof row.key === 'string' && row.key) return row.key;
  if (typeof row.code === 'string' && row.code) return row.code;
  if (typeof row.email === 'string' && row.email) return row.email.toLowerCase();
  if (typeof row.slug === 'string' && row.slug) return row.slug;
  return '';
}

function getRowLabel(row: any): string {
  if (!row || typeof row !== 'object') return String(row).slice(0, 48);
  return String(row.name || row.title || row.orderNumber || row.email || row.code || row.id || row.key || 'row').slice(0, 60);
}

function computeTableCounts(tables: Record<string, any>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const def of BACKUP_TABLES) {
    const val = tables[def.key];
    if (def.kind === 'array') {
      counts[def.key] = Array.isArray(val) ? val.length : 0;
    } else {
      counts[def.key] = val && typeof val === 'object' ? Object.keys(val).length : 0;
    }
  }
  return counts;
}

export function purgeExpiredBackups(dataDir: string, nowMs = Date.now()): number {
  let dir: string;
  try {
    dir = archiveDir(dataDir);
  } catch {
    return 0;
  }
  let removed = 0;
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    const fp = path.join(dir, entry);
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const createdAt = Number(parsed?.createdAt) || 0;
      const expiresAt = Number(parsed?.expiresAt) || createdAt + BACKUP_RETENTION_MS;
      if (expiresAt <= nowMs) {
        fs.unlinkSync(fp);
        removed += 1;
      }
    } catch {
      // Remove unreadable corrupt file older than 30d by mtime
      try {
        const st = fs.statSync(fp);
        if (nowMs - st.mtimeMs >= BACKUP_RETENTION_MS) {
          fs.unlinkSync(fp);
          removed += 1;
        }
      } catch {
        // ignore
      }
    }
  }
  return removed;
}

export function createBackupSnapshot(
  dataDir: string,
  tables: Record<BackupTableKey, any>,
  reason: BackupReason,
  customLabel?: string
): BackupSummary {
  purgeExpiredBackups(dataDir);
  const now = Date.now();
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const id = `bk-${stamp}-${crypto.randomBytes(3).toString('hex')}`;
  const label =
    (customLabel && customLabel.trim().slice(0, 90)) ||
    (reason === 'auto_24h'
      ? `Auto Daily Backup (${new Date(now).toLocaleDateString()})`
      : reason === 'pre_restore'
        ? `Pre-Restore Safety Backup`
        : reason === 'pre_upgrade'
          ? `Pre-Upgrade Safe Backup`
          : reason === 'failover'
            ? `Failover Event Safety Backup`
            : reason === 'uploaded'
              ? `Uploaded Backup Snapshot`
              : `Manual Backup`);

  const tableCounts = computeTableCounts(tables);
  const snapshot: BackupSnapshotFile = {
    id,
    label,
    reason,
    createdAt: now,
    expiresAt: now + BACKUP_RETENTION_MS,
    tableCounts,
    tables,
  };

  const fp = path.join(archiveDir(dataDir), `${id}.json`);
  const payload = JSON.stringify(snapshot, null, 2);
  const tmp = `${fp}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, fp);
    } catch {
      fs.writeFileSync(fp, payload, 'utf8');
    }
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }

  // Also keep latest_settings_backup.json synced for legacy restore button
  try {
    const latestFile = path.resolve(dataDir, 'backups', 'latest_settings_backup.json');
    fs.writeFileSync(
      latestFile,
      JSON.stringify({ siteConfig: tables.siteConfig, savedAt: now, backupId: id }, null, 2),
      'utf8'
    );
  } catch {
    // non-fatal
  }

  return {
    id,
    label,
    reason,
    createdAt: now,
    expiresAt: snapshot.expiresAt,
    sizeBytes: Buffer.byteLength(payload, 'utf8'),
    totalRecords: Object.values(tableCounts).reduce((a, b) => a + b, 0),
    tableCounts,
  };
}

export function listBackupSnapshots(dataDir: string): BackupSummary[] {
  purgeExpiredBackups(dataDir);
  let dir: string;
  let entries: string[];
  try {
    dir = archiveDir(dataDir);
    entries = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const items: BackupSummary[] = [];
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    const fp = path.join(dir, entry);
    try {
      const st = fs.statSync(fp);
      const raw = JSON.parse(fs.readFileSync(fp, 'utf8')) as BackupSnapshotFile;
      if (!raw?.id || !raw?.tables) continue;
      const tableCounts = raw.tableCounts || computeTableCounts(raw.tables);
      items.push({
        id: raw.id,
        label: raw.label || raw.id,
        reason: raw.reason || 'manual',
        createdAt: Number(raw.createdAt) || st.mtimeMs,
        expiresAt: Number(raw.expiresAt) || (Number(raw.createdAt) || st.mtimeMs) + BACKUP_RETENTION_MS,
        sizeBytes: st.size,
        totalRecords: Object.values(tableCounts).reduce((a, b) => a + (Number(b) || 0), 0),
        tableCounts,
      });
    } catch {
      // skip invalid file
    }
  }
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export function loadBackupSnapshot(dataDir: string, rawId: string): BackupSnapshotFile | null {
  const id = safeBackupId(rawId);
  if (!id) return null;
  const fp = path.join(archiveDir(dataDir), `${id}.json`);
  if (!fs.existsSync(fp)) return null;
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8')) as BackupSnapshotFile;
  } catch {
    return null;
  }
}

export function restoreBackupSnapshotFromDb(
  dataDir: string,
  rawSnap: Partial<BackupSnapshotFile>
): boolean {
  const id = safeBackupId(String(rawSnap?.id || ''));
  if (!id || !rawSnap?.tables || typeof rawSnap.tables !== 'object') return false;
  const createdAt = Number(rawSnap.createdAt) || Date.now();
  const expiresAt = Number(rawSnap.expiresAt) || createdAt + BACKUP_RETENTION_MS;
  if (expiresAt <= Date.now()) return false;

  const dir = archiveDir(dataDir);
  const fp = path.join(dir, `${id}.json`);
  if (fs.existsSync(fp)) return false;

  const snapshot: BackupSnapshotFile = {
    id,
    label: String(rawSnap.label || id).slice(0, 120),
    reason: (rawSnap.reason as BackupReason) || 'manual',
    createdAt,
    expiresAt,
    tableCounts: rawSnap.tableCounts || computeTableCounts(rawSnap.tables),
    tables: rawSnap.tables as Record<BackupTableKey, any>,
  };

  const payload = JSON.stringify(snapshot, null, 2);
  const tmp = `${fp}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, fp);
    } catch {
      fs.writeFileSync(fp, payload, 'utf8');
    }
  } catch {
    return false;
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }

  try {
    const latestFile = path.resolve(dataDir, 'backups', 'latest_settings_backup.json');
    let shouldUpdateLatest = !fs.existsSync(latestFile);
    if (!shouldUpdateLatest) {
      try {
        const cur = JSON.parse(fs.readFileSync(latestFile, 'utf8'));
        if (Number(cur?.savedAt || 0) < createdAt) {
          shouldUpdateLatest = true;
        }
      } catch {
        shouldUpdateLatest = true;
      }
    }
    if (shouldUpdateLatest && snapshot.tables.siteConfig) {
      fs.writeFileSync(
        latestFile,
        JSON.stringify({ siteConfig: snapshot.tables.siteConfig, savedAt: createdAt, backupId: id }, null, 2),
        'utf8'
      );
    }
  } catch {
    // non-fatal
  }
  return true;
}

export function deleteBackupSnapshot(dataDir: string, rawId: string): boolean {
  const id = safeBackupId(rawId);
  if (!id) return false;
  const fp = path.join(archiveDir(dataDir), `${id}.json`);
  if (!fs.existsSync(fp)) return false;
  fs.unlinkSync(fp);
  return true;
}

export function previewRestoreDiff(
  currentTables: Record<BackupTableKey, any>,
  backupTables: Record<string, any>,
  scope: 'whole' | BackupTableKey,
  mode: RestoreMode
): TableDiffPreview[] {
  const defs = scope === 'whole' ? BACKUP_TABLES : BACKUP_TABLES.filter((t) => t.key === scope);
  return defs.map((def) => {
    const curVal = currentTables[def.key];
    const bakVal = backupTables[def.key];

    if (def.kind === 'object') {
      const curObj = curVal && typeof curVal === 'object' ? curVal : {};
      const bakObj = bakVal && typeof bakVal === 'object' ? bakVal : {};
      const curKeys = Object.keys(curObj);
      const bakKeys = Object.keys(bakObj);
      const added = bakKeys.filter((k) => !(k in curObj));
      const updated = bakKeys.filter(
        (k) => k in curObj && JSON.stringify(curObj[k]) !== JSON.stringify(bakObj[k])
      );
      const removed = mode === 'replace' ? curKeys.filter((k) => !(k in bakObj)) : [];
      return {
        table: def.key,
        label: def.label,
        kind: 'object',
        currentCount: curKeys.length,
        backupCount: bakKeys.length,
        addedCount: added.length,
        updatedCount: updated.length,
        removedCount: removed.length,
        sampleAdded: added.slice(0, 5),
        sampleUpdated: updated.slice(0, 5),
      };
    }

    const curArr = Array.isArray(curVal) ? curVal : [];
    const bakArr = Array.isArray(bakVal) ? bakVal : [];

    if (mode === 'append_new') {
      return {
        table: def.key,
        label: def.label,
        kind: 'array',
        currentCount: curArr.length,
        backupCount: bakArr.length,
        addedCount: bakArr.length,
        updatedCount: 0,
        removedCount: 0,
        sampleAdded: bakArr.slice(0, 5).map(getRowLabel),
        sampleUpdated: [],
      };
    }

    const curMap = new Map<string, any>();
    for (const row of curArr) {
      const id = getRowIdentity(row);
      if (id) curMap.set(id, row);
    }
    const bakIds = new Set<string>();
    const added: string[] = [];
    const updated: string[] = [];
    for (const row of bakArr) {
      const id = getRowIdentity(row);
      if (id) bakIds.add(id);
      if (!id || !curMap.has(id)) {
        added.push(getRowLabel(row));
      } else if (JSON.stringify(curMap.get(id)) !== JSON.stringify(row)) {
        updated.push(getRowLabel(row));
      }
    }
    const removedCount =
      mode === 'replace' ? curArr.filter((r) => !bakIds.has(getRowIdentity(r))).length : 0;

    return {
      table: def.key,
      label: def.label,
      kind: 'array',
      currentCount: curArr.length,
      backupCount: bakArr.length,
      addedCount: added.length,
      updatedCount: updated.length,
      removedCount,
      sampleAdded: added.slice(0, 5),
      sampleUpdated: updated.slice(0, 5),
    };
  });
}

function cloneWithFreshId(row: any, idx: number, tableKey: BackupTableKey): any {
  if (!row || typeof row !== 'object') return row;
  const suffix = `${Date.now().toString(36)}-${idx}-${crypto.randomBytes(2).toString('hex')}`;
  const cloned = { ...row };
  if (tableKey === 'ecommerce_currencies') {
    // Currency codes must stay unique; keep row untouched or mark suffix in name
    return cloned;
  }
  if (typeof cloned.id === 'string') {
    cloned.id = `${cloned.id.slice(0, 32)}-imp-${suffix}`;
  }
  if (typeof cloned.key === 'string') {
    cloned.key = `${cloned.key.slice(0, 32)}-imp-${suffix}`;
  }
  if (typeof cloned.slug === 'string') {
    cloned.slug = `${cloned.slug.slice(0, 48)}-${suffix.slice(-5)}`;
  }
  if (typeof cloned.orderNumber === 'string') {
    cloned.orderNumber = `${cloned.orderNumber}-IMP-${idx + 1}`;
  }
  if (typeof cloned.email === 'string' && tableKey === 'users') {
    const parts = cloned.email.split('@');
    if (parts.length === 2) {
      cloned.email = `${parts[0]}+imp${suffix.slice(-4)}@${parts[1]}`;
    }
  }
  return cloned;
}

export function applyTableRestore(
  currentVal: any,
  backupVal: any,
  tableKey: BackupTableKey,
  mode: RestoreMode,
  insertPosition: InsertPosition
): any {
  const def = BACKUP_TABLES.find((t) => t.key === tableKey);
  if (!def) return currentVal;

  if (def.kind === 'object') {
    const curObj = currentVal && typeof currentVal === 'object' ? currentVal : {};
    const bakObj = backupVal && typeof backupVal === 'object' ? backupVal : {};
    if (mode === 'replace') return structuredClone(bakObj);
    if (mode === 'merge') return { ...structuredClone(curObj), ...structuredClone(bakObj) };
    // append_new for object: keep existing keys, add only missing keys from backup
    const merged = structuredClone(curObj);
    for (const [k, v] of Object.entries(bakObj)) {
      if (!(k in merged)) merged[k] = structuredClone(v);
    }
    return merged;
  }

  const curArr = Array.isArray(currentVal) ? structuredClone(currentVal) : [];
  const bakArr = Array.isArray(backupVal) ? structuredClone(backupVal) : [];

  if (mode === 'replace') {
    return bakArr;
  }

  if (mode === 'merge') {
    const map = new Map<string, any>();
    const order: string[] = [];
    const anonymous: any[] = [];
    for (const row of curArr) {
      const id = getRowIdentity(row);
      if (id) {
        map.set(id, row);
        order.push(id);
      } else {
        anonymous.push(row);
      }
    }
    for (const row of bakArr) {
      const id = getRowIdentity(row);
      if (id) {
        if (map.has(id)) {
          map.set(id, { ...map.get(id), ...row });
        } else {
          map.set(id, row);
          order.push(id);
        }
      } else {
        anonymous.push(row);
      }
    }
    return [...order.map((k) => map.get(k)), ...anonymous];
  }

  // mode === 'append_new': insert backup records as new entries at start / middle / end
  const freshRows = bakArr.map((row, idx) => cloneWithFreshId(row, idx, tableKey));
  if (insertPosition === 'start') {
    return [...freshRows, ...curArr];
  }
  if (insertPosition === 'middle') {
    const mid = Math.floor(curArr.length / 2);
    return [...curArr.slice(0, mid), ...freshRows, ...curArr.slice(mid)];
  }
  return [...curArr, ...freshRows];
}

export function isValidBackupTableKey(val: unknown): val is BackupTableKey {
  return typeof val === 'string' && VALID_TABLE_KEYS.has(val);
}

// ==================== AUTO FAILOVER & RECOVERY SYNC ====================

export function createDefaultFailoverStore(): FailoverConfigStore {
  return {
    enabled: false,
    primaryTargetId: 'local',
    activeTargetId: 'local',
    standbyOrder: ['local'],
    failureThreshold: 2,
    autoFailback: false,
    checkIntervalSeconds: 60,
    lastAutoBackupAt: null,
    health: {
      local: {
        targetId: 'local',
        status: 'healthy',
        consecutiveFailures: 0,
        lastCheckedAt: null,
        lastLatencyMs: 1,
        lastError: '',
        downSince: null,
        needsResync: false,
        lastResyncedAt: null,
      },
    },
    events: [],
    updatedAt: Date.now(),
  };
}

export function loadFailoverStore(dataDir: string): FailoverConfigStore {
  const fp = failoverFile(dataDir);
  try {
    if (!fs.existsSync(fp)) {
      const def = createDefaultFailoverStore();
      saveFailoverStore(dataDir, def);
      return def;
    }
    const raw = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return {
      ...createDefaultFailoverStore(),
      ...raw,
      standbyOrder: Array.isArray(raw?.standbyOrder) ? raw.standbyOrder.filter((x: any) => typeof x === 'string') : ['local'],
      health: raw?.health && typeof raw.health === 'object' ? raw.health : {},
      events: Array.isArray(raw?.events) ? raw.events.slice(0, 100) : [],
    };
  } catch {
    return createDefaultFailoverStore();
  }
}

export function saveFailoverStore(
  dataDir: string,
  fo: FailoverConfigStore,
  opts?: { preserveUpdatedAt?: boolean }
): void {
  if (!opts?.preserveUpdatedAt) {
    fo.updatedAt = Date.now();
  }
  const payload = JSON.stringify(fo, null, 2);
  const tryWrite = (dir: string): boolean => {
    const fp = failoverFile(dir);
    const tmp = `${fp}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(tmp, payload, 'utf8');
      try {
        fs.renameSync(tmp, fp);
      } catch {
        fs.writeFileSync(fp, payload, 'utf8');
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

  if (tryWrite(dataDir)) return;
  const fallbackDir = path.resolve(os.tmpdir(), 'yadvi-galaxy-data');
  if (path.resolve(dataDir) !== fallbackDir && tryWrite(fallbackDir)) {
    return;
  }
  console.warn(`[failover] Could not persist failover config to "${dataDir}" or fallback folder.`);
}

export function logFailoverEvent(
  fo: FailoverConfigStore,
  severity: FailoverEventLog['severity'],
  message: string,
  fromTargetId?: string,
  toTargetId?: string
): void {
  fo.events.unshift({
    id: `fo-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: Date.now(),
    severity,
    message: message.slice(0, 240),
    fromTargetId,
    toTargetId,
  });
  if (fo.events.length > 100) fo.events.length = 100;
}

// ==================== CSV / JSON EXPORT & FOOTPRINT HELPERS ====================

const SENSITIVE_USER_FIELDS = new Set([
  'passwordHash',
  'passwordSalt',
  'password',
  'resetToken',
  'resetTokenExpires',
  'verificationToken',
  'otpCode',
]);

export function sanitizeTablesForExport(
  tables: Record<BackupTableKey, any>
): Record<BackupTableKey, any> {
  const out = {} as Record<BackupTableKey, any>;
  for (const def of BACKUP_TABLES) {
    const val = tables[def.key];
    if (def.key === 'users' && Array.isArray(val)) {
      out[def.key] = val.map((u) => {
        if (!u || typeof u !== 'object') return u;
        const clean: Record<string, any> = {};
        for (const [k, v] of Object.entries(u)) {
          if (!SENSITIVE_USER_FIELDS.has(k)) clean[k] = v;
        }
        return clean;
      });
    } else {
      out[def.key] = val !== undefined ? structuredClone(val) : def.kind === 'array' ? [] : {};
    }
  }
  return out;
}

function csvEscape(raw: string): string {
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function serializeBackupToCsv(tables: Record<BackupTableKey, any>): string {
  const clean = sanitizeTablesForExport(tables);
  const lines: string[] = ['table,record_id,payload_json'];
  for (const def of BACKUP_TABLES) {
    const val = clean[def.key];
    if (def.kind === 'object') {
      lines.push(
        [csvEscape(def.key), csvEscape('__singleton__'), csvEscape(JSON.stringify(val || {}))].join(',')
      );
    } else if (Array.isArray(val)) {
      val.forEach((row, idx) => {
        const rid = getRowIdentity(row) || `row_${idx}`;
        lines.push([csvEscape(def.key), csvEscape(rid), csvEscape(JSON.stringify(row))].join(','));
      });
    }
  }
  return lines.join('\r\n');
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((cell) => cell.length > 0)) rows.push(row);
  return rows;
}

export function parseBackupCsv(
  csvText: string
): { tables: Partial<Record<BackupTableKey, any>>; rowCount: number } {
  const rows = parseCsvRows(String(csvText || '').replace(/^\uFEFF/, ''));
  if (rows.length < 2) {
    throw new Error('CSV backup file is empty or missing data rows.');
  }
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const tableIdx = header.indexOf('table');
  const idIdx = header.indexOf('record_id');
  const payloadIdx = header.indexOf('payload_json');
  if (tableIdx === -1 || payloadIdx === -1) {
    throw new Error('Invalid CSV backup format. Expected columns: table,record_id,payload_json');
  }

  const out: Partial<Record<BackupTableKey, any>> = {};
  let parsedRows = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const tableName = (r[tableIdx] || '').trim();
    if (!isValidBackupTableKey(tableName)) continue;
    const rawPayload = r[payloadIdx];
    if (typeof rawPayload !== 'string' || !rawPayload.trim()) continue;
    let payload: any;
    try {
      payload = JSON.parse(rawPayload);
    } catch {
      continue;
    }
    const def = BACKUP_TABLES.find((t) => t.key === tableName);
    if (!def) continue;
    const rid = idIdx >= 0 ? (r[idIdx] || '').trim() : '';
    if (def.kind === 'object' || rid === '__singleton__') {
      out[tableName] = payload;
    } else {
      if (!Array.isArray(out[tableName])) out[tableName] = [];
      (out[tableName] as any[]).push(payload);
    }
    parsedRows += 1;
  }

  if (parsedRows === 0) {
    throw new Error('No valid database records were found inside the uploaded CSV file.');
  }
  return { tables: out, rowCount: parsedRows };
}

export function computeDirectoryFootprint(dirPath: string): { bytes: number; fileCount: number } {
  let bytes = 0;
  let fileCount = 0;
  const walk = (current: string, depth: number) => {
    if (depth > 5) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        try {
          const st = fs.statSync(full);
          bytes += st.size;
          fileCount += 1;
        } catch {
          // ignore unreadable file
        }
      }
    }
  };
  walk(dirPath, 0);
  return { bytes, fileCount };
}

