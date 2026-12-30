import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  GitMerge,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  apiAdminCreateDbTarget,
  apiAdminDownloadBundleZip,
  apiAdminDownloadConfigManualPdf,
  apiAdminFetchPhpBundle,
  apiAdminGetDbSyncStatus,
  apiAdminRunDbSync,
  apiAdminSaveDbSchedule,
  apiAdminTestDbConnection,
  apiAdminUpdateDbTarget,
  type DbSyncStatusResponse,
  type DbTestConnectionResult,
  type PhpBundleFile,
  type PublicDbSyncTarget,
} from '../lib/adminApi';
import { AdminDbSyncManager } from './AdminDbSyncManager';
import type { SiteConfig } from '../types';

interface AdminPhpExportPanelProps {
  token: string;
  brandName: string;
  onConfigRestored: (next: SiteConfig) => void;
  onOpenBackupsTab?: () => void;
  onNotify: (text: string, type?: 'ok' | 'err') => void;
}

type BackupReason = 'auto_24h' | 'manual' | 'pre_restore' | 'pre_upgrade' | 'failover' | 'uploaded';
type RestoreMode = 'replace' | 'merge' | 'append_new';
type InsertPosition = 'start' | 'middle' | 'end';

interface BackupTableDef {
  key: string;
  label: string;
  kind: 'object' | 'array';
  currentCount: number;
}

interface BackupSummary {
  id: string;
  label: string;
  reason: BackupReason;
  createdAt: number;
  expiresAt: number;
  sizeBytes: number;
  totalRecords: number;
  tableCounts: Record<string, number>;
}

interface TableDiffPreview {
  table: string;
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

interface DbHubOverview {
  activeTargetId: string;
  activeEngine: 'mysql' | 'postgresql' | 'nodejs';
  activeTargetLabel: string;
  activeHost: string;
  activeDatabase: string;
  localMirrorEnabled: boolean;
  lastMirroredAt: number | null;
  lastAutoBackupAt: number | null;
  backupCount: number;
  retentionDays: number;
  dbBytes: number;
  vaultBytes: number;
  totalBytes: number;
  counts: {
    users: number;
    products: number;
    orders: number;
    plans: number;
    currencies: number;
    pages: number;
    posts: number;
  };
  externalDataDir: boolean;
  externalVaultDir: boolean;
  dataDirLabel: string;
  dataDirWritable?: boolean;
  vaultDirWritable?: boolean;
  storageWarning?: string | null;
  vaultDirLabel: string;
  vaultFileCount: number;
  failoverEnabled: boolean;
  enabledExternalTargets: number;
  envDetected?: {
    dbClient: string;
    preferredEngine: 'mysql' | 'postgresql' | 'nodejs';
    mysqlConfigured: boolean;
    mysqlHost: string;
    mysqlPort: number;
    mysqlDatabase: string;
    mysqlUser: string;
    mysqlSsl: boolean;
    mysqlHasPassword: boolean;
    postgresConfigured: boolean;
    postgresHost: string;
    postgresPort: number;
    postgresDatabase: string;
    postgresUser: string;
    postgresSsl: boolean;
    postgresHasPassword: boolean;
  };
  envStartupStatus?: {
    checkedAt: number;
    engine: 'mysql' | 'postgresql';
    ok: boolean;
    message: string;
    latencyMs: number;
    hints?: string[];
  } | null;
  dbStatus: DbSyncStatusResponse;
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function reasonPill(reason: BackupReason): string {
  switch (reason) {
    case 'auto_24h':
      return 'LATEST-AUTO';
    case 'pre_upgrade':
      return 'PRE-UPGRADE';
    case 'pre_restore':
      return 'PRE-RESTORE';
    case 'failover':
      return 'FAILOVER';
    case 'uploaded':
      return 'UPLOADED';
    default:
      return 'MANUAL';
  }
}

interface HostingTabGuide {
  id: string;
  label: string;
  title: string;
  compat: string;
  steps: string[];
  envTitle: string;
  envSnippet: string;
  extraYaml?: string;
}

const FTP_WORKFLOW_SNIPPET = `name: Sync to DirectAdmin
on:
  push:
    branches:
      - main

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout latest code
        uses: actions/checkout@v6
      - name: Sync changed files via FTP
        uses: SamKirkland/FTP-Deploy-Action@v4.4.0
        with:
          server: \${{ secrets.FTP_SERVER }}
          username: \${{ secrets.FTP_USERNAME }}
          password: \${{ secrets.FTP_PASSWORD }}
          server-dir: /
          exclude: |
            **/.git*
            **/.github/**
            **/node_modules/**
            **/.env
            **/tmp_vault/**
            **/data/**`;

const HOSTING_TABS: HostingTabGuide[] = [
  {
    id: 'cpanel',
    label: 'cPanel (Node.js Selector)',
    title: 'cPanel (Shared Hosting / Node.js Selector)',
    compat: 'MySQL 8 / MariaDB 10.4+, Persistent External Data Folder',
    steps: [
      'Create a database and user in cPanel → MySQL Database Wizard with ALL PRIVILEGES.',
      'Open Setup Node.js App (Node 20/22) or extract the PHP bundle into public_html/ and import database-dump.sql in phpMyAdmin.',
      'Set YADVI_DATA_DIR outside your Git clone path (e.g. /home/USER/yadvi_data) so Git pulls never lose data.',
      'Enter your MySQL details in the MySQL Target card above, click Test MySQL, and save.',
      'Set Build Command to npm install && npm run build and Start Command to npm start.',
    ],
    envTitle: 'cPanel .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
DB_CLIENT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=USER_yadvi_db
DB_USER=USER_yadvi_admin
DB_PASS=your_secure_password`,
  },
  {
    id: 'directadmin',
    label: 'DirectAdmin',
    title: 'DirectAdmin (PHP Bundle or GitHub FTP Auto-Sync)',
    compat: 'MySQL 5.7 / 8.0 / MariaDB 10.4+, GitHub FTP Sync Safe',
    steps: [
      'Open MySQL Management in DirectAdmin and create your database and user.',
      'Import database-dump.sql via phpMyAdmin inside DirectAdmin.',
      'Extract the PHP ZIP into domains/yourdomain.com/public_html/ (or push to GitHub main with the workflow below).',
      'Copy .env.example to .env and configure DB credentials and secret keys server-side.',
      'Keep **/data/** and **/tmp_vault/** excluded from FTP sync so deployments never overwrite live data.',
    ],
    envTitle: 'DirectAdmin .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
DB_CLIENT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_NAME=USER_yadvi_prod
DB_USER=USER_yadvi_user
DB_PASS=your_secure_password`,
    extraYaml: FTP_WORKFLOW_SNIPPET,
  },
  {
    id: 'cwp7',
    label: 'CWP7 (CentOS Web Panel)',
    title: 'CWP7 (CentOS / AlmaLinux Web Panel)',
    compat: 'MySQL / MariaDB 10+, PostgreSQL 14+, PHP 8.1+',
    steps: [
      'Open SQL Services → MySQL Manager in CWP7 and create a database + user.',
      'Import database-dump.sql via phpMyAdmin or MySQL CLI.',
      'Extract the bundle into /home/USER/public_html/ and set PHP 8.1+ with pdo_mysql enabled.',
      'Copy .env.example to .env and fill DB credentials server-side.',
      'Run Test Active DB above to verify connectivity.',
    ],
    envTitle: 'CWP7 .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
DB_CLIENT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=yadvi_cwp
DB_USER=yadvi_user
DB_PASS=your_secure_password`,
  },
  {
    id: 'aapanel',
    label: 'aaPanel (Node Project)',
    title: 'aaPanel (Node Project / PHP Site + Nginx Reverse Proxy)',
    compat: 'MySQL 8.0 / MariaDB, PostgreSQL 12–17+, PM2 / Node 22',
    steps: [
      'Add a Website (Node Project or PHP 8.1+) and a MySQL/PostgreSQL database in aaPanel.',
      'Enable SSL via Let’s Encrypt and map Nginx proxy to port 3000.',
      'Set YADVI_DATA_DIR=/www/yadvi_data outside /www/wwwroot/ so updates never reset files.',
      'Enter your credentials in the target card above and enable Auto-Mirror.',
    ],
    envTitle: 'aaPanel .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/www/yadvi_data
YADVI_VAULT_DIR=/www/yadvi_vault
DB_CLIENT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=yadvi_aapanel
DB_USER=yadvi_user
DB_PASS=your_secure_password`,
  },
  {
    id: 'docker',
    label: 'Docker & Compose',
    title: 'Docker & Docker Compose (Named Volumes + External SQL)',
    compat: 'MySQL 8.0/8.4, MariaDB, PostgreSQL 15/16+, Persistent Volumes',
    steps: [
      'Mount persistent named volumes at /app/data and /app/tmp_vault so rebuilds keep every record and file.',
      'Provide DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASS via Compose environment or .env.',
      'For a MySQL container in the same Compose network, use hostname "mysql" instead of 127.0.0.1.',
      'Click Auto-Backup & Safe Upgrade / Sync DB before deploying a new image.',
    ],
    envTitle: 'Docker Compose .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/app/data
YADVI_VAULT_DIR=/app/tmp_vault
DB_CLIENT=mysql
DB_HOST=mysql
DB_PORT=3306
DB_NAME=yadvi_prod
DB_USER=yadvi_user
DB_PASS=your_secure_password`,
  },
  {
    id: 'plesk',
    label: 'Plesk / CyberPanel / VPS',
    title: 'Plesk, CyberPanel & Linux VPS (PM2 / Systemd)',
    compat: 'MySQL 8.0+, MariaDB, PostgreSQL 14–17+, Reverse Proxy TLS',
    steps: [
      'Provision your MySQL/MariaDB or PostgreSQL database in Plesk, CyberPanel, or directly on VPS.',
      'Set persistent paths (/var/lib/yadvi/data and /var/lib/yadvi/vault) outside your Git clone directory.',
      'Run npm run build && npm start behind Nginx/OpenLiteSpeed with HTTPS.',
      'Turn on Corruption / Downtime Failover Guard above for uninterrupted uptime.',
    ],
    envTitle: 'VPS / Plesk .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/var/lib/yadvi/data
YADVI_VAULT_DIR=/var/lib/yadvi/vault
DB_CLIENT=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=yadvi_vps
DB_USER=yadvi_admin
DB_PASS=your_secure_password`,
  },
  {
    id: 'paas',
    label: 'Railway / Render / Coolify',
    title: 'Modern Git PaaS (Coolify, Railway, Render, Fly.io, CloudPanel)',
    compat: 'Managed PostgreSQL (TLS), Managed MySQL (TLS), Persistent Volume SQLite',
    steps: [
      'Connect your GitHub repository in Coolify / Railway / Render.',
      'Attach a Persistent Disk / Volume mounted at /data and set YADVI_DATA_DIR=/data so new Git deployments never lose uploads or local backups.',
      'Provision a managed PostgreSQL or MySQL add-on (or connect external host) and copy DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS into service Environment Variables.',
      'For cloud-hosted MySQL/PostgreSQL requiring TLS certificates, set DB_SSL=true.',
      'Set Build Command to npm install && npm run build and Start Command to npm start (Port 3000).',
    ],
    envTitle: 'Cloud PaaS / Managed DB .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/data
DB_CLIENT=postgres
DB_HOST=your-managed-db-host.example.com
DB_PORT=5432
DB_NAME=yadvi_prod
DB_USER=yadvi_admin
DB_PASS=your_managed_password
DB_SSL=true`,
  },
];

const STORAGE_TABLE = [
  { stage: 'Base Schema, CMS & Seed Store', size: '3 - 6 MB', quota: '100 MB min' },
  { stage: 'Small Store (100-500 Products + Orders)', size: '8 - 25 MB', quota: '250 MB DB' },
  { stage: 'Medium Store (500-2,000 Products + Logs)', size: '25 - 80 MB', quota: '500 MB - 1 GB DB' },
  { stage: 'Uploads + Rolling Backups (Disk)', size: '100 - 500 MB', quota: '1 GB - 2 GB Disk' },
];

export function AdminPhpExportPanel({
  token,
  brandName,
  onConfigRestored,
  onOpenBackupsTab,
  onNotify,
}: AdminPhpExportPanelProps) {
  const onNotifyRef = useRef(onNotify);
  const onConfigRestoredRef = useRef(onConfigRestored);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);
  useEffect(() => {
    onConfigRestoredRef.current = onConfigRestored;
  }, [onConfigRestored]);

  // Files & bundle state
  const [files, setFiles] = useState<PhpBundleFile[]>([]);
  const [selectedFilename, setSelectedFilename] = useState<string>('README.md');
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [zipBusy, setZipBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [activeHostTab, setActiveHostTab] = useState('paas');
  const [showAdvancedScheduler, setShowAdvancedScheduler] = useState(false);

  // Hub & DB sync state
  const [hub, setHub] = useState<DbHubOverview | null>(null);
  const [dbStatus, setDbStatus] = useState<DbSyncStatusResponse | null>(null);
  const [testingActive, setTestingActive] = useState(false);
  const [upgradeSyncBusy, setUpgradeSyncBusy] = useState(false);
  const [savingMultiDb, setSavingMultiDb] = useState(false);

  // Top 3 toggle checkboxes (screenshot 2)
  const [autoSyncLocal, setAutoSyncLocal] = useState(true);
  const [crossEngineMirror, setCrossEngineMirror] = useState(true);
  const [failoverGuard, setFailoverGuard] = useState(true);

  const [storageRepairBusy, setStorageRepairBusy] = useState(false);

  // Inline MySQL target card state
  const [mysqlTargetId, setMysqlTargetId] = useState<string | null>(null);
  const [mysqlAutoMirror, setMysqlAutoMirror] = useState(true);
  const [mysqlHost, setMysqlHost] = useState('127.0.0.1');
  const [mysqlPort, setMysqlPort] = useState(3306);
  const [mysqlDb, setMysqlDb] = useState('');
  const [mysqlUser, setMysqlUser] = useState('');
  const [mysqlPass, setMysqlPass] = useState('');
  const [mysqlHasSavedPass, setMysqlHasSavedPass] = useState(false);
  const [mysqlSsl, setMysqlSsl] = useState(false);
  const [mysqlTestBusy, setMysqlTestBusy] = useState(false);
  const [mysqlTestResult, setMysqlTestResult] = useState<DbTestConnectionResult | null>(null);

  // Inline PostgreSQL target card state
  const [pgTargetId, setPgTargetId] = useState<string | null>(null);
  const [pgAutoMirror, setPgAutoMirror] = useState(false);
  const [pgHost, setPgHost] = useState('127.0.0.1');
  const [pgPort, setPgPort] = useState(5432);
  const [pgDb, setPgDb] = useState('');
  const [pgUser, setPgUser] = useState('');
  const [pgPass, setPgPass] = useState('');
  const [pgHasSavedPass, setPgHasSavedPass] = useState(false);
  const [pgSsl, setPgSsl] = useState(false);
  const [pgTestBusy, setPgTestBusy] = useState(false);
  const [pgTestResult, setPgTestResult] = useState<DbTestConnectionResult | null>(null);

  // Cross-Engine Sync & Recovery bar state (screenshot 3)
  const [sourceDbId, setSourceDbId] = useState('local');
  const [selectedRecoveryTargets, setSelectedRecoveryTargets] = useState<string[]>(['local']);
  const [recoverySyncBusy, setRecoverySyncBusy] = useState(false);

  // Whole-Store Backup & Selective Restore state (screenshot 4)
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [tables, setTables] = useState<BackupTableDef[]>([]);
  const [exportBusy, setExportBusy] = useState<'json' | 'csv' | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Compare & Restore Modal state
  const [restoreTarget, setRestoreTarget] = useState<BackupSummary | null>(null);
  const [restoreScope, setRestoreScope] = useState<string>('whole');
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [insertPosition, setInsertPosition] = useState<InsertPosition>('end');
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffPreview, setDiffPreview] = useState<TableDiffPreview[] | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers, credentials: 'include', cache: 'no-store' });
    },
    [token]
  );

  const hydrateTargetCards = (status: DbSyncStatusResponse) => {
    const my =
      status.targets.find((t: PublicDbSyncTarget) => t.engine === 'mysql' && t.enabled && t.host) ||
      status.targets.find((t: PublicDbSyncTarget) => t.engine === 'mysql');
    if (my) {
      setMysqlTargetId(my.id);
      setMysqlAutoMirror(Boolean(my.autoSync && my.enabled));
      setMysqlHost(my.host || '127.0.0.1');
      setMysqlPort(my.port || 3306);
      setMysqlDb(my.database || '');
      setMysqlUser(my.user || '');
      setMysqlHasSavedPass(Boolean(my.hasPassword));
      setMysqlPass(my.hasPassword ? '********' : '');
      setMysqlSsl(Boolean(my.ssl));
    }
    const pg =
      status.targets.find((t: PublicDbSyncTarget) => t.engine === 'postgresql' && t.enabled && t.host) ||
      status.targets.find((t: PublicDbSyncTarget) => t.engine === 'postgresql');
    if (pg) {
      setPgTargetId(pg.id);
      setPgAutoMirror(Boolean(pg.autoSync && pg.enabled));
      setPgHost(pg.host || '127.0.0.1');
      setPgPort(pg.port || 5432);
      setPgDb(pg.database || '');
      setPgUser(pg.user || '');
      setPgHasSavedPass(Boolean(pg.hasPassword));
      setPgPass(pg.hasPassword ? '********' : '');
      setPgSsl(Boolean(pg.ssl));
    }
    setAutoSyncLocal(Boolean(status.schedule?.enabled));
    const externalTargets = status.targets.filter((t: PublicDbSyncTarget) => t.engine !== 'nodejs');
    if (externalTargets.length > 0) {
      setCrossEngineMirror(externalTargets.some((t: PublicDbSyncTarget) => Boolean(t.enabled && t.autoSync)));
    }
    setSourceDbId(status.schedule?.sourceTargetId || 'local');
  };

  const loadAll = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const [bundleRes, statusRes, hubRes, bkRes, foRes] = await Promise.all([
        apiAdminFetchPhpBundle(token),
        apiAdminGetDbSyncStatus(token),
        authFetch('/api/admin/db-hub/overview'),
        authFetch('/api/admin/backups'),
        authFetch('/api/admin/failover/status'),
      ]);
      setFiles(bundleRes.files);
      if (bundleRes.files.length > 0) {
        setSelectedFilename((prev) =>
          bundleRes.files.some((f) => f.filename === prev)
            ? prev
            : bundleRes.files.find((f) => f.filename.toLowerCase() === 'readme.md')?.filename || bundleRes.files[0].filename
        );
      }
      setDbStatus(statusRes);
      hydrateTargetCards(statusRes);
      if (hubRes.ok) {
        setHub((await hubRes.json()) as DbHubOverview);
      }
      if (bkRes.ok) {
        const bkData = await bkRes.json();
        setBackups(Array.isArray(bkData?.backups) ? bkData.backups : []);
        setTables(Array.isArray(bkData?.tables) ? bkData.tables : []);
      }
      if (foRes.ok) {
        const foData = await foRes.json();
        setFailoverGuard(Boolean(foData?.enabled));
      }
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Failed to load database hub.', 'err');
    } finally {
      setLoadingFiles(false);
    }
  }, [token, authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setDiffPreview(null);
  }, [restoreScope, restoreMode, restoreTarget?.id]);

  const handleCopy = (content: string, key: string, label: string) => {
    navigator.clipboard?.writeText(content).catch(() => undefined);
    setCopiedId(key);
    onNotifyRef.current(`Copied ${label}.`);
    window.setTimeout(() => setCopiedId(''), 1800);
  };

  const handleTestActiveDb = async () => {
    setTestingActive(true);
    try {
      const res = await apiAdminTestDbConnection(token, { targetId: hub?.activeTargetId || 'local' });
      onNotifyRef.current(
        `${hub?.activeTargetLabel || 'Active DB'}: ${res.message} (${res.latencyMs}ms)`,
        res.ok ? 'ok' : 'err'
      );
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Connection test failed.', 'err');
    } finally {
      setTestingActive(false);
    }
  };

  const handleSafeUpgradeSync = async () => {
    setUpgradeSyncBusy(true);
    try {
      const res = await authFetch('/api/admin/db-hub/safe-upgrade-sync', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Safe upgrade sync failed.');
      if (data?.overview) {
        setHub(data.overview as DbHubOverview);
        if (data.overview.dbStatus) {
          setDbStatus(data.overview.dbStatus);
          hydrateTargetCards(data.overview.dbStatus);
        }
      }
      if (Array.isArray(data?.backups)) setBackups(data.backups);
      const okCount = Array.isArray(data?.results) ? data.results.filter((r: any) => r.ok).length : 0;
      const failCount = Array.isArray(data?.results) ? data.results.filter((r: any) => !r.ok).length : 0;
      const firstResultMsg = Array.isArray(data?.results) && data.results[0]?.message ? ` — ${data.results[0].message}` : '';
      const prefix = data?.safetyBackup?.id
        ? `Saved Pre-Upgrade Backup (${data.safetyBackup.id})`
        : data?.backupWarning
          ? 'Local backup skipped (folder permission)'
          : 'Pre-Upgrade check complete';
      onNotifyRef.current(
        `${prefix} and synced ${okCount} target(s)${failCount ? `, ${failCount} failed` : ''}${firstResultMsg}`,
        failCount > 0 ? 'err' : 'ok'
      );
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Safe upgrade sync failed.', 'err');
    } finally {
      setUpgradeSyncBusy(false);
    }
  };

  const handleRepairStoragePermissions = async () => {
    setStorageRepairBusy(true);
    try {
      const res = await authFetch('/api/admin/storage/repair', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not re-check folder permissions.');
      if (data?.overview) {
        setHub(data.overview as DbHubOverview);
      }
      onNotifyRef.current(
        data?.message || (data?.ok ? 'Storage permissions verified.' : 'Host folder still needs chown.'),
        data?.ok ? 'ok' : 'err'
      );
    } catch (err) {
      onNotifyRef.current(
        err instanceof Error ? err.message : 'Could not re-check folder permissions.',
        'err'
      );
    } finally {
      setStorageRepairBusy(false);
    }
  };

  const handleSaveMultiDbSettings = async () => {
    setSavingMultiDb(true);
    try {
      let latestStatus = dbStatus;

      // Save or create MySQL target if fields filled
      if (mysqlHost.trim() && mysqlDb.trim() && mysqlUser.trim()) {
        const payload = {
          label: 'Primary MySQL / MariaDB Target',
          engine: 'mysql' as const,
          enabled: mysqlAutoMirror || Boolean(mysqlTargetId),
          autoSync: mysqlAutoMirror && crossEngineMirror,
          intervalMinutes: null,
          host: mysqlHost.trim(),
          port: Number(mysqlPort) || 3306,
          database: mysqlDb.trim(),
          user: mysqlUser.trim(),
          password: mysqlPass,
          ssl: mysqlSsl,
          formats: ['json', 'csv', 'sql'] as Array<'json' | 'csv' | 'sql'>,
        };
        const res = mysqlTargetId
          ? await apiAdminUpdateDbTarget(token, mysqlTargetId, payload)
          : await apiAdminCreateDbTarget(token, payload);
        setMysqlTargetId(res.target.id);
        setMysqlHasSavedPass(Boolean(res.target.hasPassword));
        if (res.target.hasPassword) setMysqlPass('********');
        latestStatus = res.status;
      }

      // Save or create PostgreSQL target if fields filled
      if (pgHost.trim() && pgDb.trim() && pgUser.trim()) {
        const payload = {
          label: 'Primary PostgreSQL Target',
          engine: 'postgresql' as const,
          enabled: pgAutoMirror || Boolean(pgTargetId),
          autoSync: pgAutoMirror && crossEngineMirror,
          intervalMinutes: null,
          host: pgHost.trim(),
          port: Number(pgPort) || 5432,
          database: pgDb.trim(),
          user: pgUser.trim(),
          password: pgPass,
          ssl: pgSsl,
          formats: ['json', 'csv', 'sql'] as Array<'json' | 'csv' | 'sql'>,
        };
        const res = pgTargetId
          ? await apiAdminUpdateDbTarget(token, pgTargetId, payload)
          : await apiAdminCreateDbTarget(token, payload);
        setPgTargetId(res.target.id);
        setPgHasSavedPass(Boolean(res.target.hasPassword));
        if (res.target.hasPassword) setPgPass('********');
        latestStatus = res.status;
      }

      // Update schedule & failover guard
      const schedRes = await apiAdminSaveDbSchedule(token, {
        enabled: autoSyncLocal,
        defaultIntervalMinutes: latestStatus?.schedule?.defaultIntervalMinutes || 15,
        dailyTimes: latestStatus?.schedule?.dailyTimes || [],
        sourceTargetId: sourceDbId || 'local',
      });
      setDbStatus(schedRes.status);

      await authFetch('/api/admin/failover/config', {
        method: 'PUT',
        body: JSON.stringify({ enabled: failoverGuard }),
      });

      const hubRes = await authFetch('/api/admin/db-hub/overview');
      if (hubRes.ok) setHub((await hubRes.json()) as DbHubOverview);

      onNotifyRef.current('Multi-DB Sync & Failover Guard settings saved.');
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Failed to save Multi-DB settings.', 'err');
    } finally {
      setSavingMultiDb(false);
    }
  };

  const handleTestMysql = async () => {
    setMysqlTestBusy(true);
    setMysqlTestResult(null);
    try {
      const res = await apiAdminTestDbConnection(token, {
        targetId: mysqlTargetId || undefined,
        engine: 'mysql',
        host: mysqlHost.trim(),
        port: Number(mysqlPort) || 3306,
        database: mysqlDb.trim(),
        user: mysqlUser.trim(),
        password: mysqlPass,
        ssl: mysqlSsl,
      });
      setMysqlTestResult(res);
      onNotifyRef.current(`MySQL: ${res.message}`, res.ok ? 'ok' : 'err');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MySQL test failed.';
      setMysqlTestResult({ ok: false, latencyMs: 0, message: msg });
      onNotifyRef.current(msg, 'err');
    } finally {
      setMysqlTestBusy(false);
    }
  };

  const handleTestPostgres = async () => {
    setPgTestBusy(true);
    setPgTestResult(null);
    try {
      const res = await apiAdminTestDbConnection(token, {
        targetId: pgTargetId || undefined,
        engine: 'postgresql',
        host: pgHost.trim(),
        port: Number(pgPort) || 5432,
        database: pgDb.trim(),
        user: pgUser.trim(),
        password: pgPass,
        ssl: pgSsl,
      });
      setPgTestResult(res);
      onNotifyRef.current(`PostgreSQL: ${res.message}`, res.ok ? 'ok' : 'err');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PostgreSQL test failed.';
      setPgTestResult({ ok: false, latencyMs: 0, message: msg });
      onNotifyRef.current(msg, 'err');
    } finally {
      setPgTestBusy(false);
    }
  };

  const toggleRecoveryTarget = (key: string) => {
    setSelectedRecoveryTargets((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const resolveRecoveryTargetIds = (keys: string[]): string[] => {
    const out: string[] = [];
    for (const k of keys) {
      if (k === 'local' || k === 'json-csv') {
        if (!out.includes('local')) out.push('local');
      } else if (k === 'mysql' && mysqlTargetId) {
        out.push(mysqlTargetId);
      } else if (k === 'postgresql' && pgTargetId) {
        out.push(pgTargetId);
      }
    }
    return out;
  };

  const handleRunRecoverySync = async (overrideKeys?: string[], overrideSource?: string) => {
    const keys = overrideKeys || selectedRecoveryTargets;
    const ids = resolveRecoveryTargetIds(keys);
    if (ids.length === 0) {
      onNotifyRef.current('Save or select at least one configured target database first.', 'err');
      return;
    }
    setRecoverySyncBusy(true);
    try {
      const res = await apiAdminRunDbSync(token, {
        sourceTargetId: overrideSource || sourceDbId || 'local',
        targetIds: ids,
      });
      setDbStatus(res.status);
      const anyErr = res.results.some((r) => !r.ok);
      const bkNote = res.safetyBackup
        ? `Backup saved (${res.safetyBackup.id}) → `
        : res.backupWarning
          ? 'Backup skipped (disk warning) → '
          : '';
      onNotifyRef.current(`${bkNote}Synced ${res.results.length} target(s): ${res.status.lastSyncSummary}`, anyErr ? 'err' : 'ok');
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Sync failed.', 'err');
    } finally {
      setRecoverySyncBusy(false);
    }
  };

  const downloadAuthenticated = async (url: string, fallbackName: string) => {
    const res = await authFetch(url);
    if (!res.ok) throw new Error('Could not download backup file.');
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || fallbackName;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
    return filename;
  };

  const handleDownloadWholeStore = async (format: 'json' | 'csv') => {
    setExportBusy(format);
    try {
      const fn = await downloadAuthenticated(`/api/admin/backups/export.${format}`, `whole-store-backup.${format}`);
      onNotifyRef.current(`Downloaded ${fn} (passwords excluded).`);
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Export failed.', 'err');
    } finally {
      setExportBusy(null);
    }
  };

  const handleDownloadSnapshot = async (bk: BackupSummary, format: 'json' | 'csv' = 'json') => {
    try {
      const url =
        format === 'csv'
          ? `/api/admin/backups/${encodeURIComponent(bk.id)}/download-csv`
          : `/api/admin/backups/${encodeURIComponent(bk.id)}/download`;
      const fn = await downloadAuthenticated(url, `${bk.id}.${format}`);
      onNotifyRef.current(`Downloaded ${fn}.`);
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Download failed.', 'err');
    }
  };

  const handleUploadBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadBusy(true);
    try {
      const text = await file.text();
      const isCsv =
        file.name.toLowerCase().endsWith('.csv') ||
        (file.type.includes('csv') && !text.trimStart().startsWith('{'));
      let res: Response;
      if (isCsv) {
        res = await authFetch('/api/admin/backups/upload-csv', {
          method: 'POST',
          body: JSON.stringify({ label: `Uploaded CSV: ${file.name}`, csv: text }),
        });
      } else {
        const parsed = JSON.parse(text);
        const tablesPayload =
          parsed && typeof parsed === 'object' && parsed.tables && typeof parsed.tables === 'object'
            ? parsed.tables
            : parsed && typeof parsed === 'object'
              ? parsed
              : null;
        if (!tablesPayload) throw new Error('Invalid JSON backup file.');
        res = await authFetch('/api/admin/backups/upload', {
          method: 'POST',
          body: JSON.stringify({ label: parsed?.label || `Uploaded: ${file.name}`, tables: tablesPayload }),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Upload failed.');
      if (Array.isArray(data?.backups)) setBackups(data.backups);
      if (data?.summary) {
        setRestoreTarget(data.summary as BackupSummary);
        setRestoreScope('whole');
        setRestoreMode('merge');
        setInsertPosition('end');
        setDiffPreview(null);
      }
      onNotifyRef.current(`Loaded "${data?.summary?.label}" — choose Whole Store or a specific table to restore.`);
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Invalid JSON or CSV backup file.', 'err');
    } finally {
      setUploadBusy(false);
    }
  };

  const handlePreviewDiff = async () => {
    if (!restoreTarget) return;
    setDiffLoading(true);
    try {
      const res = await authFetch('/api/admin/backups/preview', {
        method: 'POST',
        body: JSON.stringify({
          backupId: restoreTarget.id,
          scope: restoreScope,
          mode: restoreMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not compute diff preview.');
      setDiffPreview(Array.isArray(data?.diff) ? data.diff : []);
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Diff preview failed.', 'err');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoreBusy(true);
    try {
      const res = await authFetch('/api/admin/backups/restore', {
        method: 'POST',
        body: JSON.stringify({
          backupId: restoreTarget.id,
          scope: restoreScope,
          mode: restoreMode,
          insertPosition,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Restore failed.');
      if (Array.isArray(data?.backups)) setBackups(data.backups);
      if (data?.config) onConfigRestoredRef.current(data.config);
      onNotifyRef.current(`Restore complete! Auto safety backup saved: ${data.safetyBackupId}`);
      setRestoreTarget(null);
      void loadAll();
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'Restore failed.', 'err');
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleDownloadSingleFile = (file: PhpBundleFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename.split('/').pop() || file.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadZip = async () => {
    setZipBusy(true);
    try {
      await apiAdminDownloadBundleZip(token);
      onNotifyRef.current('Downloaded php-website-with-db.zip.');
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'ZIP download failed.', 'err');
    } finally {
      setZipBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      await apiAdminDownloadConfigManualPdf(token);
      onNotifyRef.current('Downloaded Configuration-Manual.pdf.');
    } catch (err) {
      onNotifyRef.current(err instanceof Error ? err.message : 'PDF download failed.', 'err');
    } finally {
      setPdfBusy(false);
    }
  };

  const activeFile = files.find((f) => f.filename === selectedFilename) || files[0];
  const currentHostGuide = HOSTING_TABS.find((t) => t.id === activeHostTab) || HOSTING_TABS[0];
  const engineLabel =
    hub?.activeEngine === 'mysql'
      ? 'MYSQL / MARIADB'
      : hub?.activeEngine === 'postgresql'
        ? 'POSTGRESQL'
        : 'LOCAL NODE STORE';

  return (
    <div className="space-y-6 text-[#2c211b] dark:text-slate-100">
      {/* ==================== PAGE HEADER (Screenshot 1) ==================== */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-serif text-[26px] font-medium leading-tight tracking-tight text-[#1e1510] dark:text-slate-100">
            Download PHP Website + MySQL Database
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-[#6d5c52] dark:text-slate-400">
            Download the full PHP + MySQL bundle for <strong>{brandName}</strong> (plans, orders, products, invoices, illustrated HTML &amp; PDF manuals).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={pdfBusy}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#d6cbc0] bg-white px-4 py-2.5 text-xs font-semibold text-[#3a2c24] shadow-2xs hover:bg-[#faf5ef] disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-[#6e1f18]" />}
            Download Illustrated Manual PDF
          </button>
          <button
            type="button"
            disabled={zipBusy}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6e1f18] px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#571812] disabled:opacity-60 cursor-pointer"
          >
            {zipBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {zipBusy ? 'Building ZIP...' : 'Download Complete ZIP (PHP + SQL + Images)'}
          </button>
        </div>
      </div>

      {/* ==================== CARD 1: DATABASE CONNECTION & 4 STATUS CARDS (Screenshot 1) ==================== */}
      <section className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-medium text-[#1e1510] dark:text-slate-100">
              <Database className="h-4 w-4 text-[#6e1f18]" />
              Database Connection, Auto-Backup &amp; Safe GitHub Upgrade Sync
            </h3>
            <p className="mt-0.5 max-w-2xl text-xs text-[#6d5c52] dark:text-slate-400">
              Compatible with <strong>cPanel, DirectAdmin, CWP7, aaPanel, Docker, Plesk, CyberPanel &amp; VPS</strong> — zero cloud billing required. Automatically creates a readable backup before schema upgrades or GitHub sync.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingActive}
              onClick={() => void handleTestActiveDb()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cbc0] bg-white px-3.5 py-2 text-xs font-semibold text-[#3a2c24] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Database className={`h-3.5 w-3.5 ${testingActive ? 'animate-pulse' : ''}`} />
              {testingActive ? 'Testing...' : 'Test Active DB'}
            </button>
            <button
              type="button"
              disabled={upgradeSyncBusy}
              onClick={() => void handleSafeUpgradeSync()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#216e39] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1a582e] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${upgradeSyncBusy ? 'animate-spin' : ''}`} />
              {upgradeSyncBusy ? 'Backing up & Syncing...' : 'Auto-Backup & Safe Upgrade / Sync DB'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5f] dark:text-slate-400">
              Active Node.js Engine
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e1510] dark:text-slate-100">{engineLabel}</div>
            <div className="mt-0.5 truncate text-[11px] text-[#6d5c52] dark:text-slate-400">
              {hub ? `${hub.activeHost} · ${hub.activeDatabase}` : 'Loading...'}
            </div>
          </div>

          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5f] dark:text-slate-400">
              Local Mirror &amp; Archive
            </div>
            <div className="mt-1 text-sm font-bold text-[#216e39] dark:text-emerald-400">
              {hub?.localMirrorEnabled ? 'Auto-Sync ON' : 'Auto-Backup 24h ON'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#6d5c52] dark:text-slate-400 tabular-nums">
              {hub?.lastMirroredAt
                ? `Mirrored ${new Date(hub.lastMirroredAt).toLocaleString()}`
                : `${hub?.backupCount || 0} snapshots (${hub?.retentionDays || 30}d)`}
            </div>
          </div>

          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5f] dark:text-slate-400">
              Live Database Footprint
            </div>
            <div className="mt-1 text-sm font-bold text-[#1e1510] dark:text-slate-100 tabular-nums">
              {hub ? `${formatSize(hub.dbBytes)} (DB) · ${formatSize(hub.totalBytes)} (Total)` : 'Calculating...'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#6d5c52] dark:text-slate-400 tabular-nums">
              {hub
                ? `${hub.counts.products} products · ${hub.counts.orders} orders · ${hub.counts.pages} pages`
                : 'Counting records...'}
            </div>
          </div>

          <div className="rounded-lg border border-[#9fd3ae] bg-[#edf9f0] p-3.5 dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#216e39] dark:text-emerald-300">
              GitHub Pull Protection
            </div>
            <div className="mt-1 text-xs font-bold text-[#163822] dark:text-emerald-100">
              {hub?.externalDataDir
                ? 'Protected (External SQL + Volume)'
                : 'Protected (External SQL + Archive)'}
            </div>
            <div className="mt-0.5 truncate text-[10.5px] text-[#285a38] dark:text-emerald-300">
              {hub ? `Data: ${hub.dataDirLabel}` : 'Checking...'}
            </div>
            <div className="truncate text-[10.5px] text-[#285a38] dark:text-emerald-300">
              {hub ? `Uploads: ${hub.vaultDirLabel} (${hub.vaultFileCount} files)` : ''}
            </div>
          </div>
        </div>

        {hub?.storageWarning && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[11.5px] text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 flex flex-wrap items-start justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <div className="font-semibold">Local folder permission fallback active</div>
                <div className="mt-0.5 text-[11px] opacity-90">{hub.storageWarning}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRepairStoragePermissions()}
              disabled={storageRepairBusy}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100 dark:hover:bg-amber-900/80 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${storageRepairBusy ? 'animate-spin' : ''}`} />
              {storageRepairBusy ? 'Checking...' : 'Re-check & Repair'}
            </button>
          </div>
        )}

        {(hub?.envDetected?.mysqlConfigured || hub?.envDetected?.postgresConfigured) && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-[11.5px] flex flex-wrap items-center justify-between gap-2 ${
              hub.envStartupStatus?.ok === false
                ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-[#9fd3ae] bg-[#edf9f0] text-[#163822] dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {hub.envStartupStatus?.ok === false ? (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#216e39] dark:text-emerald-400" />
              )}
              <div>
                <div className="font-semibold">
                  {hub.envDetected.mysqlConfigured
                    ? `Server .env MySQL detected (${hub.envDetected.mysqlHost}:${hub.envDetected.mysqlPort} / ${hub.envDetected.mysqlDatabase})`
                    : `Server .env PostgreSQL detected (${hub.envDetected.postgresHost}:${hub.envDetected.postgresPort} / ${hub.envDetected.postgresDatabase})`}
                  {hub.envStartupStatus?.ok === true && ` · Connected (${hub.envStartupStatus.latencyMs}ms)`}
                  {hub.envStartupStatus?.ok === false && ' · Connection failed (falling back to local JSON store)'}
                </div>
                <div className="opacity-85">
                  {hub.envStartupStatus?.ok === false
                    ? hub.envStartupStatus.message
                    : 'Your .env database target is automatically loaded and synced; local JSON files remain active as a fast cache and failover mirror.'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ==================== CARD 2: MULTI-ENGINE AUTO-SYNC & DISASTER RESTORE (Screenshots 2 & 3) ==================== */}
      <section className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-medium text-[#1e1510] dark:text-slate-100">
              <Database className="h-4 w-4 text-[#6e1f18]" />
              Multi-Engine Auto-Sync (MySQL ↔ PostgreSQL ↔ Local Mirror) &amp; Disaster Restore
            </h3>
            <p className="mt-0.5 max-w-2xl text-xs text-[#6d5c52] dark:text-slate-400">
              Automatically mirrors live writes from MySQL or PostgreSQL into your built-in local mirror so your site survives database corruption or downtime. Supports <strong>MySQL 5.7 / 8.0 / 8.4 / 9.x</strong>, <strong>MariaDB 10+</strong>, and <strong>PostgreSQL 12–17+</strong>.
            </p>
          </div>
          <button
            type="button"
            disabled={savingMultiDb}
            onClick={() => void handleSaveMultiDbSettings()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#6e1f18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#571812] disabled:opacity-60 cursor-pointer"
          >
            {savingMultiDb ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Save Multi-DB Sync Settings
          </button>
        </div>

        {/* 3 Toggle Cards */}
        <div className="grid gap-3 md:grid-cols-3">
          <label className="flex items-start gap-2.5 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 cursor-pointer dark:border-slate-800 dark:bg-slate-950">
            <input
              type="checkbox"
              checked={autoSyncLocal}
              onChange={(e) => setAutoSyncLocal(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#6e1f18]"
            />
            <div>
              <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
                Auto-Sync Main DB → Local Mirror
              </div>
              <div className="mt-0.5 text-[11px] text-[#6d5c52] dark:text-slate-400">
                Every scheduled sync saves a verified local backup snapshot inside your 30-day archive.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 cursor-pointer dark:border-slate-800 dark:bg-slate-950">
            <input
              type="checkbox"
              checked={crossEngineMirror}
              onChange={(e) => setCrossEngineMirror(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#6e1f18]"
            />
            <div>
              <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
                Live Cross-Engine Mirroring (MySQL ↔ PG)
              </div>
              <div className="mt-0.5 text-[11px] text-[#6d5c52] dark:text-slate-400">
                Automatically pushes updates to both MySQL and PostgreSQL when Auto-Mirror is checked below.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3.5 cursor-pointer dark:border-slate-800 dark:bg-slate-950">
            <input
              type="checkbox"
              checked={failoverGuard}
              onChange={(e) => setFailoverGuard(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#6e1f18]"
            />
            <div>
              <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
                Corruption / Downtime Failover Guard
              </div>
              <div className="mt-0.5 text-[11px] text-[#6d5c52] dark:text-slate-400">
                Keeps the website serving from the healthy standby mirror if external SQL crashes.
              </div>
            </div>
          </label>
        </div>

        {/* Side-by-side MySQL & PostgreSQL Inline Target Cards (Screenshot 2) */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* MySQL Card */}
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
                  MySQL 5.7 – 9.x / MariaDB Target
                </div>
                <div className="text-[10.5px] font-medium text-[#216e39] dark:text-emerald-400">
                  allowPublicKeyRetrieval + TLS auto-fallback enabled
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={mysqlAutoMirror}
                  onChange={(e) => setMysqlAutoMirror(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6e1f18]"
                />
                Auto-Mirror
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-[11px]">
              <label className="col-span-2 space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Host</span>
                <input
                  value={mysqlHost}
                  onChange={(e) => setMysqlHost(e.target.value)}
                  placeholder="127.0.0.1"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Port</span>
                <input
                  type="number"
                  value={mysqlPort}
                  onChange={(e) => setMysqlPort(Number(e.target.value) || 3306)}
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Database Name</span>
                <input
                  value={mysqlDb}
                  onChange={(e) => setMysqlDb(e.target.value)}
                  placeholder="securedatabase"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Username</span>
                <input
                  value={mysqlUser}
                  onChange={(e) => setMysqlUser(e.target.value)}
                  placeholder="mysql"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 text-[11px]">
              <label className="flex-1 min-w-[160px] space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">
                  Password {mysqlHasSavedPass ? '(Saved on server)' : ''}
                </span>
                <input
                  type="password"
                  value={mysqlPass}
                  onChange={(e) => setMysqlPass(e.target.value)}
                  placeholder="Enter MySQL password"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 pb-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={mysqlSsl}
                  onChange={(e) => setMysqlSsl(e.target.checked)}
                  className="accent-[#6e1f18]"
                />
                Require TLS/SSL
              </label>
              <button
                type="button"
                disabled={mysqlTestBusy}
                onClick={() => void handleTestMysql()}
                className="rounded-md border border-[#d6cbc0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {mysqlTestBusy ? 'Testing...' : 'Test MySQL'}
              </button>
            </div>

            {mysqlTestResult && (
              <div
                className={`rounded-md border px-3 py-2 text-[11px] flex items-start gap-2 ${
                  mysqlTestResult.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                }`}
              >
                {mysqlTestResult.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                <span>{mysqlTestResult.message} ({mysqlTestResult.latencyMs}ms)</span>
              </div>
            )}
          </div>

          {/* PostgreSQL Card */}
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
                  PostgreSQL 12 – 17+ Target
                </div>
                <div className="text-[10.5px] font-medium text-[#216e39] dark:text-emerald-400">
                  ACID mirror &amp; automatic pg_hba TLS retry
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={pgAutoMirror}
                  onChange={(e) => setPgAutoMirror(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#6e1f18]"
                />
                Auto-Mirror
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-[11px]">
              <label className="col-span-2 space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Host</span>
                <input
                  value={pgHost}
                  onChange={(e) => setPgHost(e.target.value)}
                  placeholder="127.0.0.1"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Port</span>
                <input
                  type="number"
                  value={pgPort}
                  onChange={(e) => setPgPort(Number(e.target.value) || 5432)}
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Database Name</span>
                <input
                  value={pgDb}
                  onChange={(e) => setPgDb(e.target.value)}
                  placeholder="yadvi_postgres"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">Username</span>
                <input
                  value={pgUser}
                  onChange={(e) => setPgUser(e.target.value)}
                  placeholder="postgres / pg_user"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 text-[11px]">
              <label className="flex-1 min-w-[160px] space-y-1">
                <span className="font-semibold uppercase text-[10px] text-[#7c6a5f]">
                  Password {pgHasSavedPass ? '(Saved on server)' : ''}
                </span>
                <input
                  type="password"
                  value={pgPass}
                  onChange={(e) => setPgPass(e.target.value)}
                  placeholder="Enter PostgreSQL password"
                  className="w-full rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 pb-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={pgSsl}
                  onChange={(e) => setPgSsl(e.target.checked)}
                  className="accent-[#6e1f18]"
                />
                Require TLS/SSL
              </label>
              <button
                type="button"
                disabled={pgTestBusy}
                onClick={() => void handleTestPostgres()}
                className="rounded-md border border-[#d6cbc0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {pgTestBusy ? 'Testing...' : 'Test Postgres'}
              </button>
            </div>

            {pgTestResult && (
              <div
                className={`rounded-md border px-3 py-2 text-[11px] flex items-start gap-2 ${
                  pgTestResult.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                }`}
              >
                {pgTestResult.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" /> : <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                <span>{pgTestResult.message} ({pgTestResult.latencyMs}ms)</span>
              </div>
            )}
          </div>
        </div>

        {/* Sub-card: Cross-Engine Sync & Single / All Database Recovery (Screenshot 3) */}
        <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/60 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950">
          <div>
            <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
              Cross-Engine Sync &amp; Single / All Database Recovery
            </div>
            <div className="text-[11px] text-[#6d5c52] dark:text-slate-400">
              Choose a clean source database (e.g. MySQL, PostgreSQL, or Local Mirror) and restore a single DB or all databases together.
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={recoverySyncBusy}
              onClick={() => void handleRunRecoverySync(['local', 'mysql', 'postgresql'])}
              className="rounded-lg bg-[#216e39] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1a582e] disabled:opacity-50 cursor-pointer"
            >
              Sync All Together (Local + MySQL + PG)
            </button>
            <button
              type="button"
              disabled={recoverySyncBusy}
              onClick={() => void handleRunRecoverySync(['mysql', 'postgresql'], 'local')}
              className="rounded-lg border border-[#d6cbc0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              Restore All from Local Mirror
            </button>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-end gap-4">
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#7c6a5f]">
                  1. Source Database (Read Clean Copy From)
                </span>
                <select
                  value={sourceDbId}
                  onChange={(e) => setSourceDbId(e.target.value)}
                  className="min-w-[230px] rounded-md border border-[#d6cbc0] bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="local">Live Active Node Store</option>
                  {mysqlTargetId && <option value={mysqlTargetId}>MySQL / MariaDB ({mysqlDb || mysqlHost})</option>}
                  {pgTargetId && <option value={pgTargetId}>PostgreSQL ({pgDb || pgHost})</option>}
                </select>
              </label>

              <div className="space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#7c6a5f]">
                  2. Target Database(s) to Restore / Sync (Pick One or All)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: 'local', label: 'Local Mirror' },
                    { key: 'json-csv', label: 'Node JSON + CSV' },
                    { key: 'mysql', label: 'MySQL' },
                    { key: 'postgresql', label: 'PostgreSQL' },
                  ].map((opt) => {
                    const checked = selectedRecoveryTargets.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          checked
                            ? 'border-[#6e1f18] bg-[#6e1f18] text-white'
                            : 'border-[#d6cbc0] bg-white text-[#3a2c24] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRecoveryTarget(opt.key)}
                          className="accent-white"
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={recoverySyncBusy || selectedRecoveryTargets.length === 0}
              onClick={() => void handleRunRecoverySync()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6e1f18] px-4 py-2 text-xs font-semibold text-white hover:bg-[#571812] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${recoverySyncBusy ? 'animate-spin' : ''}`} />
              Restore / Sync ({selectedRecoveryTargets.length})
            </button>
          </div>
        </div>

        {/* Collapsible Extra Multi-Replica Scheduler */}
        <div className="border-t border-[#e6ddd0] pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowAdvancedScheduler((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6e1f18] hover:underline cursor-pointer dark:text-rose-400"
          >
            {showAdvancedScheduler ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showAdvancedScheduler ? 'Hide' : 'Show'} Extra Replicas, Daily Clock Times &amp; Sync History
          </button>
          {showAdvancedScheduler && (
            <div className="mt-3">
              <AdminDbSyncManager
                token={token}
                dbStatus={dbStatus}
                onStatusChange={setDbStatus}
                onConfigRestored={onConfigRestored}
                onNotify={onNotify}
              />
            </div>
          )}
        </div>
      </section>

      {/* ==================== CARD 3: COMPLETE WHOLE-STORE BACKUP & SELECTIVE RESTORE (Screenshot 4) ==================== */}
      <section className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg font-medium text-[#1e1510] dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-[#6e1f18]" />
              Complete Whole-Store Backup &amp; Selective Restore (JSON &amp; CSV)
            </h3>
            <p className="mt-0.5 max-w-2xl text-xs text-[#6d5c52] dark:text-slate-400">
              Download your <strong>entire store as a single JSON or CSV file</strong> (Settings, CMS, Menus, Plans, Products, Orders, Currencies &amp; Logs — excluding passwords). Uploading asks <strong>which exact parts</strong> you want to restore or restores everything together.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() => void handleDownloadWholeStore('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cbc0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#6e1f18]" />
              {exportBusy === 'json' ? 'Exporting...' : 'Download Whole Store (.JSON)'}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() => void handleDownloadWholeStore('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cbc0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#216e39]" />
              {exportBusy === 'csv' ? 'Exporting...' : 'Download Whole Store (.CSV)'}
            </button>
          </div>
        </div>

        {/* Upload Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] px-4 py-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div>
            <div className="text-xs font-semibold text-[#1e1510] dark:text-slate-100">
              Import JSON or CSV Backup &amp; Choose What to Restore
            </div>
            <div className="text-[11px] text-[#6d5c52] dark:text-slate-400">
              Step 1: Upload your <code className="font-mono">.json</code> or <code className="font-mono">.csv</code> file. Step 2: Pick only Settings, Products, Pages, or Whole Store together (Replace, Merge, or Add as New Query).
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={(e) => void handleUploadBackupFile(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadBusy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1e1510] px-4 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploadBusy ? 'Inspecting...' : 'Upload .JSON / .CSV to Inspect & Restore'}
          </button>
        </div>

        {/* Saved Auto-Backups List (Screenshot 4) */}
        <div className="rounded-lg border border-[#e6ddd0] bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center justify-between border-b border-[#e6ddd0] bg-[#f7f1e8]/70 px-4 py-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
            <span className="font-semibold text-[#3a2c24] dark:text-slate-200">
              Saved Auto-Backups ({backups.length})
            </span>
            <span className="font-mono text-[#7c6a5f] dark:text-slate-400">
              {hub?.dataDirLabel || './data'}/backups/archive
            </span>
          </div>
          {backups.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#6d5c52] dark:text-slate-400">
              No saved snapshots yet. Click <strong>Auto-Backup &amp; Safe Upgrade / Sync DB</strong> above to create your first snapshot.
            </div>
          ) : (
            <div className="divide-y divide-[#eee6db] dark:divide-slate-800">
              {backups.slice(0, 10).map((bk) => (
                <div
                  key={bk.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-[#fdfaf5] dark:hover:bg-slate-900/50"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1e1510] dark:text-slate-100">{bk.id}.json</span>
                      <span className="rounded bg-[#efe9df] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-[#5a4a40] dark:bg-slate-800 dark:text-slate-300">
                        {reasonPill(bk.reason)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#7c6a5f] dark:text-slate-400 tabular-nums">
                      {formatSize(bk.sizeBytes)} · {new Date(bk.createdAt).toLocaleString()} · {bk.label}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreTarget(bk);
                        setRestoreScope('whole');
                        setRestoreMode('merge');
                        setInsertPosition('end');
                        setDiffPreview(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#d6cbc0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Compare &amp; Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadSnapshot(bk, 'json')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1e1510] hover:bg-[#faf5ef] cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <Download className="h-3 w-3" />
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadSnapshot(bk, 'csv')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#216e39] hover:bg-[#edf9f0] cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400"
                    >
                      <Download className="h-3 w-3" />
                      CSV
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {onOpenBackupsTab && backups.length > 0 && (
            <div className="border-t border-[#e6ddd0] bg-[#f7f1e8]/50 px-4 py-2 text-right dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={onOpenBackupsTab}
                className="text-[11px] font-semibold text-[#6e1f18] hover:underline cursor-pointer dark:text-rose-400"
              >
                Open Full 30-Day Archive &amp; Auto-Failover Console &rarr;
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ==================== CARD 4: ALL HOSTING SETUP PROCEDURES & STORAGE (Screenshots 5 & 6) ==================== */}
      <section className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <h3 className="flex items-center gap-2 font-serif text-lg font-medium text-[#1e1510] dark:text-slate-100">
          <Database className="h-4 w-4 text-[#6e1f18]" />
          All Hosting Setup Procedures (cPanel, DirectAdmin, CWP7, aaPanel, Docker), Database Compatibility &amp; Storage (MB)
        </h3>

        <div className="flex flex-wrap gap-1.5">
          {HOSTING_TABS.map((t) => {
            const active = t.id === activeHostTab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveHostTab(t.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-[#6e1f18] bg-[#6e1f18] text-white'
                    : 'border-[#d6cbc0] bg-white text-[#3a2c24] hover:bg-[#faf5ef] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950 text-xs">
            <div>
              <div className="font-semibold text-[#1e1510] dark:text-slate-100">{currentHostGuide.title}</div>
              <div className="mt-0.5 text-[11px] font-medium text-[#216e39] dark:text-emerald-400">
                Database Compatibility: {currentHostGuide.compat}
              </div>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-[#3a2c24] dark:text-slate-300 leading-relaxed">
              {currentHostGuide.steps.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ol>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1e1510] dark:text-slate-200">{currentHostGuide.envTitle}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(currentHostGuide.envSnippet, `env-${currentHostGuide.id}`, currentHostGuide.envTitle)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-[#faf5ef] cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                >
                  {copiedId === `env-${currentHostGuide.id}` ? <Check className="h-3 w-3 text-[#216e39]" /> : <Copy className="h-3 w-3" />}
                  {copiedId === `env-${currentHostGuide.id}` ? 'Copied' : 'Copy Config'}
                </button>
              </div>
              <pre className="overflow-auto rounded-lg bg-[#140e0b] p-3.5 font-mono text-[11px] leading-relaxed text-[#f7f1e8]">
                {currentHostGuide.envSnippet}
              </pre>
            </div>
            {currentHostGuide.extraYaml && (
              <div className="space-y-1.5 pt-2 border-t border-[#e6ddd0] dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">GitHub Actions DirectAdmin FTP Workflow</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(currentHostGuide.extraYaml!, 'ftp-wf', 'FTP workflow YAML')}
                    className="inline-flex items-center gap-1 rounded-md border border-[#d6cbc0] bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-[#faf5ef] cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                  >
                    {copiedId === 'ftp-wf' ? <Check className="h-3 w-3 text-[#216e39]" /> : <Copy className="h-3 w-3" />}
                    {copiedId === 'ftp-wf' ? 'Copied' : 'Copy Workflow'}
                  </button>
                </div>
                <pre className="max-h-48 overflow-auto rounded-lg bg-[#140e0b] p-3.5 font-mono text-[11px] leading-relaxed text-[#f7f1e8]">
                  {currentHostGuide.extraYaml}
                </pre>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-3 text-xs">
            <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="font-semibold text-[#1e1510] dark:text-slate-100 mb-2">
                Database Storage &amp; Hosting Space Required (MB)
              </div>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[#e6ddd0] text-[#7c6a5f] dark:border-slate-800">
                    <th className="py-1.5 font-semibold">Store Stage</th>
                    <th className="py-1.5 font-semibold">DB Size</th>
                    <th className="py-1.5 font-semibold">Recommended Quota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ece3d6] dark:divide-slate-800">
                  {STORAGE_TABLE.map((row) => (
                    <tr key={row.stage}>
                      <td className="py-2 text-[#3a2c24] dark:text-slate-300">{row.stage}</td>
                      <td className="py-2 font-mono text-[#1e1510] dark:text-slate-100">{row.size}</td>
                      <td className="py-2 font-mono text-[#6d5c52] dark:text-slate-400">{row.quota}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-lg border border-[#9fd3ae] bg-[#edf9f0] p-4 text-[11px] leading-relaxed text-[#1a4328] dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <strong>Zero Cloud SQL Billing:</strong> Google Cloud SQL is <strong>not</strong> required. Deploy on any cPanel, DirectAdmin, CWP7, aaPanel, Docker, Plesk, or VPS server using your included <strong>MySQL 8 / MariaDB 10.4+</strong>, <strong>PostgreSQL 14–16+</strong>, or built-in local store with zero hourly cloud DB fees.
            </div>

            <div className="rounded-lg border border-[#ecd299] bg-[#fdf6e4] p-4 text-[11px] leading-relaxed text-[#5c4314] dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>GitHub Pull Safety Rule:</strong> Always store <code className="font-mono">YADVI_DATA_DIR</code> outside your Git clone path (or use Docker named volumes / MySQL / PostgreSQL), and click <strong>Auto-Backup &amp; Safe Upgrade / Sync DB</strong> after pulling updates.
            </div>
          </div>
        </div>

        {/* 3 DB Engine Compatibility Cards (Screenshot 6) */}
        <div className="grid gap-3 md:grid-cols-3 text-xs pt-1">
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-[#1e1510] dark:text-slate-100 flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-[#216e39]" />
              Local Node Mirror &amp; 30d Archive
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#6e1f18] dark:text-rose-400">
              Built-in · Zero external setup
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#6d5c52] dark:text-slate-400">
              Automatically mirrors your data and keeps rolling 30-day backups so your site keeps running even if main SQL fails.
            </p>
          </div>
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-[#1e1510] dark:text-slate-100 flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-sky-700" />
              MySQL 5.7 / 8.0 / 8.4 / MariaDB 10.4+
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#6e1f18] dark:text-rose-400">
              DB_CLIENT=mysql · Port: 3306
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#6d5c52] dark:text-slate-400">
              Includes allowPublicKeyRetrieval &amp; automatic TLS fallback for caching_sha2_password on old and new versions.
            </p>
          </div>
          <div className="rounded-lg border border-[#e6ddd0] bg-[#f7f1e8]/70 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-[#1e1510] dark:text-slate-100 flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-indigo-700" />
              PostgreSQL 12 – 17+
            </div>
            <div className="mt-1 font-mono text-[10px] text-[#6e1f18] dark:text-rose-400">
              DB_CLIENT=postgres · Port: 5432
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#6d5c52] dark:text-slate-400">
              Full ACID relational support via pg driver with auto table creation, SSL retry, and MySQL cross-sync.
            </p>
          </div>
        </div>
      </section>

      {/* ==================== 3 ILLUSTRATED SETUP CARDS (Screenshot 6) ==================== */}
      <section className="grid gap-4 md:grid-cols-3 text-xs">
        {[
          {
            title: '1. PLANS, PRODUCTS & OVERRIDES',
            desc: 'Create subscription plans, one-time products, per-product subscription overrides, and currency rates inside admin.php.',
          },
          {
            title: '2. PAYMENTS & EMAIL APIS',
            desc: 'Store Razorpay, Stripe, SMTP, and courier secrets strictly inside server-side .env — never inside SQL dumps.',
          },
          {
            title: '3. INVOICES, QUOTAS & ADS.TXT',
            desc: 'Customize YG- invoice prefixes, free/pro download limits, and live /ads.txt verification directly from the Admin Panel.',
          },
        ].map((c) => (
          <div
            key={c.title}
            className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#6e1f18] dark:text-rose-400">
              {c.title}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[#6d5c52] dark:text-slate-400">{c.desc}</p>
          </div>
        ))}
      </section>

      {/* ==================== DEPLOY STEPS CARD (Screenshot 7) ==================== */}
      <section className="rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] p-5 text-xs dark:border-slate-800 dark:bg-slate-900">
        <h3 className="font-serif text-lg font-medium text-[#1e1510] dark:text-slate-100">
          How to Deploy PHP Website on cPanel / DirectAdmin / CWP7 / aaPanel / Docker / XAMPP
        </h3>
        <ol className="mt-2.5 list-decimal list-inside space-y-1.5 text-[#3a2c24] dark:text-slate-300 leading-relaxed">
          <li>
            Click <strong>Download Complete ZIP</strong> above to save <code className="font-mono">php-website-with-db.zip</code> (includes <code className="font-mono">CONFIGURATION_GUIDE.html</code>, backups, and <code className="font-mono">Configuration-Manual.pdf</code>).
          </li>
          <li>
            In cPanel, DirectAdmin, CWP7, aaPanel, or phpMyAdmin, create a database and import <code className="font-mono">database-dump.sql</code> (schema + plans, products, orders &amp; config).
          </li>
          <li>
            Extract the ZIP contents into <code className="font-mono">public_html/</code> (or <code className="font-mono">/www/wwwroot/</code> in aaPanel), copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env</code>, and fill database and email secrets server-side.
          </li>
          <li>
            Visit <code className="font-mono">index.php</code> for the site, <code className="font-mono">admin.php</code> for management, and <code className="font-mono">CONFIGURATION_GUIDE.html</code> for visual walkthroughs.
          </li>
        </ol>
      </section>

      {/* ==================== SPLIT INCLUDED FILES EXPLORER (Screenshots 7, 8 & 9) ==================== */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4 rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-[#e6ddd0] px-4 py-3 text-xs font-semibold text-[#1e1510] dark:border-slate-800 dark:text-slate-100">
            Included Files ({files.length})
          </div>
          {loadingFiles ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#6d5c52]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6e1f18]" /> Loading...
            </div>
          ) : (
            <div className="max-h-[540px] divide-y divide-[#eee6db] overflow-y-auto dark:divide-slate-800">
              {files.map((f) => {
                const active = f.filename === activeFile?.filename;
                return (
                  <button
                    key={f.filename}
                    type="button"
                    onClick={() => setSelectedFilename(f.filename)}
                    className={`w-full px-4 py-3 text-left transition cursor-pointer ${
                      active
                        ? 'bg-[#f4ece0] dark:bg-rose-950/30'
                        : 'hover:bg-[#faf5ef] dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div
                      className={`truncate font-mono text-xs font-semibold ${
                        active ? 'text-[#6e1f18] dark:text-rose-300' : 'text-[#1e1510] dark:text-slate-100'
                      }`}
                    >
                      {f.filename}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-[#6d5c52] dark:text-slate-400">
                      {f.description}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 rounded-xl border border-[#e6ddd0] bg-[#fdfaf5] overflow-hidden dark:border-slate-800 dark:bg-slate-900">
          {activeFile && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e6ddd0] px-4 py-3 dark:border-slate-800">
              <div className="min-w-0">
                <div className="truncate font-mono text-sm font-bold text-[#1e1510] dark:text-slate-100">
                  {activeFile.filename}
                </div>
                <div className="truncate text-[11px] text-[#6d5c52] dark:text-slate-400">
                  {activeFile.description}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(activeFile.content, activeFile.filename, activeFile.filename)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#d6cbc0] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#faf5ef] cursor-pointer dark:border-slate-700 dark:bg-slate-800"
                >
                  {copiedId === activeFile.filename ? <Check className="h-3.5 w-3.5 text-[#216e39]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === activeFile.filename ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadSingleFile(activeFile)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#1e1510] px-3 py-1.5 text-xs font-semibold text-white hover:bg-black cursor-pointer dark:bg-slate-100 dark:text-slate-900"
                >
                  <Download className="h-3.5 w-3.5" /> Download File
                </button>
              </div>
            </div>
          )}
          <pre className="h-[520px] overflow-auto bg-[#140e0b] p-4 font-mono text-[11px] leading-relaxed text-[#f7f1e8]">
            {activeFile?.content || '// Select a file to preview'}
          </pre>
        </div>
      </section>

      {/* ==================== SELECTIVE COMPARE & RESTORE MODAL ==================== */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#e6ddd0] bg-[#fdfaf5] p-6 shadow-2xl space-y-5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-[#1e1510] dark:text-slate-100">
                  <GitMerge className="h-4 w-4 text-[#6e1f18]" />
                  Compare &amp; Selective Restore
                </h3>
                <p className="text-[#6d5c52] dark:text-slate-400 mt-0.5">
                  <strong>{restoreTarget.label}</strong> · <span className="font-mono text-[11px]">{restoreTarget.id}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="p-1.5 rounded-lg hover:bg-[#efe9df] dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#ecd299] bg-[#fdf6e4] px-3.5 py-2.5 text-[#5c4314] flex items-center gap-2 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                An automatic <strong>Pre-Restore Safety Backup</strong> will be created before applying any changes.
              </span>
            </div>

            <div className="space-y-2">
              <div className="font-semibold">1. What do you want to restore?</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className={`rounded-lg border p-3 cursor-pointer flex items-start gap-2 ${restoreScope === 'whole' ? 'border-[#6e1f18] bg-[#f4ece0]' : 'border-[#d6cbc0] bg-white'} dark:bg-slate-950 dark:border-slate-700`}>
                  <input type="radio" name="hubRestoreScope" checked={restoreScope === 'whole'} onChange={() => setRestoreScope('whole')} className="accent-[#6e1f18] mt-0.5" />
                  <div>
                    <div className="font-semibold">Whole Database</div>
                    <div className="text-[11px] text-[#6d5c52] dark:text-slate-400">All {tables.length} tables together</div>
                  </div>
                </label>
                <label className={`rounded-lg border p-3 cursor-pointer flex items-start gap-2 ${restoreScope !== 'whole' ? 'border-[#6e1f18] bg-[#f4ece0]' : 'border-[#d6cbc0] bg-white'} dark:bg-slate-950 dark:border-slate-700`}>
                  <input type="radio" name="hubRestoreScope" checked={restoreScope !== 'whole'} onChange={() => setRestoreScope(tables[0]?.key || 'siteConfig')} className="accent-[#6e1f18] mt-0.5" />
                  <div>
                    <div className="font-semibold">Single Selected Table</div>
                    <div className="text-[11px] text-[#6d5c52] dark:text-slate-400">Choose one exact table</div>
                  </div>
                </label>
              </div>
              {restoreScope !== 'whole' && (
                <select
                  value={restoreScope}
                  onChange={(e) => setRestoreScope(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#d6cbc0] bg-white dark:border-slate-700 dark:bg-slate-950"
                >
                  {tables.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label} (Live: {t.currentCount} · Backup: {restoreTarget.tableCounts[t.key] ?? 0})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold">2. How should the backup data be applied?</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  { id: 'replace', title: 'Replace', desc: 'Overwrite selected data with backup.' },
                  { id: 'merge', title: 'Merge', desc: 'Update matching IDs & keep other live rows.' },
                  { id: 'append_new', title: 'Add as New Query', desc: 'Keep all live rows & insert backup as new.' },
                ] as const).map((m) => (
                  <label
                    key={m.id}
                    className={`rounded-lg border p-3 cursor-pointer space-y-1 ${restoreMode === m.id ? 'border-[#6e1f18] bg-[#f4ece0]' : 'border-[#d6cbc0] bg-white'} dark:bg-slate-950 dark:border-slate-700`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <input type="radio" name="hubRestoreMode" checked={restoreMode === m.id} onChange={() => setRestoreMode(m.id)} className="accent-[#6e1f18]" />
                      {m.title}
                    </div>
                    <div className="text-[10px] text-[#6d5c52] dark:text-slate-400">{m.desc}</div>
                  </label>
                ))}
              </div>
            </div>

            {restoreMode === 'append_new' && (
              <div className="space-y-2 rounded-lg border border-[#e6ddd0] bg-[#f7f1e8] p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="font-semibold">3. Insert position</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['start', 'middle', 'end'] as InsertPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setInsertPosition(pos)}
                      className={`py-2 rounded-lg border font-semibold capitalize cursor-pointer ${
                        insertPosition === pos
                          ? 'bg-[#6e1f18] border-[#6e1f18] text-white'
                          : 'bg-white border-[#d6cbc0] text-[#3a2c24] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Compare Differences (Live vs Backup)</span>
                <button
                  type="button"
                  onClick={() => void handlePreviewDiff()}
                  disabled={diffLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6cbc0] bg-white font-semibold hover:bg-[#faf5ef] cursor-pointer disabled:opacity-50 dark:bg-slate-900 dark:border-slate-700"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {diffLoading ? 'Comparing...' : 'Preview Differences'}
                </button>
              </div>
              {diffPreview && (
                <div className="border border-[#e6ddd0] rounded-lg overflow-x-auto max-h-56 overflow-y-auto bg-white dark:border-slate-800 dark:bg-slate-950">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[#f7f1e8] border-b border-[#e6ddd0] dark:bg-slate-900 dark:border-slate-800">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Table</th>
                        <th className="px-3 py-2 font-semibold">Live</th>
                        <th className="px-3 py-2 font-semibold">Backup</th>
                        <th className="px-3 py-2 font-semibold text-[#216e39]">+ Add</th>
                        <th className="px-3 py-2 font-semibold text-amber-700">~ Update</th>
                        <th className="px-3 py-2 font-semibold text-rose-700">- Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eee6db] dark:divide-slate-800">
                      {diffPreview.map((d) => (
                        <tr key={d.table}>
                          <td className="px-3 py-2 font-semibold">{d.label}</td>
                          <td className="px-3 py-2 tabular-nums">{d.currentCount}</td>
                          <td className="px-3 py-2 tabular-nums">{d.backupCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-[#216e39]">{d.addedCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-amber-700">{d.updatedCount}</td>
                          <td className="px-3 py-2 tabular-nums font-semibold text-rose-700">{d.removedCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#e6ddd0] dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                disabled={restoreBusy}
                className="px-4 py-2 rounded-lg border border-[#d6cbc0] bg-white font-semibold cursor-pointer dark:bg-slate-900 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRestore()}
                disabled={restoreBusy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6e1f18] hover:bg-[#571812] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {restoreBusy ? 'Creating Safety Backup & Restoring...' : 'Confirm & Restore (Auto Safety Backup)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
