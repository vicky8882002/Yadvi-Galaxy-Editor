import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Database,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  FolderGit2,
  HardDrive,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  apiAdminDownloadBundleZip,
  apiAdminDownloadConfigManualPdf,
  apiAdminFetchPhpBundle,
  apiAdminGetDbSyncStatus,
  apiAdminTestDbConnection,
  type DbSyncStatusResponse,
  type PhpBundleFile,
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
  vaultDirLabel: string;
  vaultFileCount: number;
  failoverEnabled: boolean;
  enabledExternalTargets: number;
  dbStatus: DbSyncStatusResponse;
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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

      - name: Validate & sanitize FTP server secret
        id: ftp_cfg
        env:
          RAW_SERVER: \${{ secrets.FTP_SERVER }}
          RAW_USER: \${{ secrets.FTP_USERNAME }}
          RAW_PASS: \${{ secrets.FTP_PASSWORD }}
        run: |
          if [ -z "$RAW_SERVER" ] || [ -z "$RAW_USER" ] || [ -z "$RAW_PASS" ]; then
            echo "::error::Missing FTP_SERVER, FTP_USERNAME, or FTP_PASSWORD in GitHub repository Secrets."
            exit 1
          fi
          CLEAN_SERVER="$(printf '%s' "$RAW_SERVER" | tr -d '[:space:]' | sed -E 's#^[a-zA-Z]+://##; s#/.*$##; s#:[0-9]+$##')"
          if [ -z "$CLEAN_SERVER" ] || ! getent hosts "$CLEAN_SERVER" >/dev/null 2>&1; then
            echo "::error::DNS could not resolve FTP_SERVER. Use a bare hostname (no ftp://) or your server IP."
            exit 1
          fi
          echo "server=$CLEAN_SERVER" >> "$GITHUB_OUTPUT"

      - name: Sync changed files via FTP
        uses: SamKirkland/FTP-Deploy-Action@v4.4.0
        with:
          server: \${{ steps.ftp_cfg.outputs.server }}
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

const HOSTING_TABS: HostingTabGuide[] = [
  {
    id: 'cpanel',
    label: 'cPanel (Node.js Selector)',
    title: 'cPanel (Shared Hosting / Node.js Selector or PHP 8+)',
    compat: 'MySQL 8 / MariaDB 10.4+, Persistent External Data Folder',
    steps: [
      'Create a database and user in cPanel → MySQL Database Wizard with ALL PRIVILEGES.',
      'For the PHP bundle: extract the ZIP into public_html/ and import database-dump.sql via phpMyAdmin.',
      'For the Node.js app: open Setup Node.js App (Node 20/22), set Startup file to server.ts (or compiled server.js).',
      'Point YADVI_DATA_DIR and YADVI_VAULT_DIR outside your Git clone path (e.g. /home/<user>/yadvi_data) so Git pulls never erase data.',
      'Add your MySQL target in Multi-Database Sync above and click Auto-Backup & Safe Upgrade / Sync DB.',
    ],
    envTitle: 'cPanel .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=USER_yadvi_db
DB_USER=USER_yadvi_admin
DB_PASS=your_secure_password`,
  },
  {
    id: 'directadmin',
    label: 'DirectAdmin',
    title: 'DirectAdmin (PHP Bundle or GitHub Actions FTP Auto-Sync)',
    compat: 'MySQL 5.7 / 8.0 / MariaDB 10.4+, GitHub FTP Sync Safe',
    steps: [
      'Open MySQL Management in DirectAdmin and create your database and user.',
      'Import database-dump.sql using phpMyAdmin inside DirectAdmin.',
      'Extract the PHP ZIP into domains/yourdomain.com/public_html/ (or push to GitHub main with the FTP workflow below).',
      'Copy .env.example to .env and fill your DB credentials and secret keys server-side.',
      'Keep **/data/** and **/tmp_vault/** excluded from FTP sync so deployments never overwrite live customer data.',
    ],
    envTitle: 'DirectAdmin .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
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
      'In CWP7 open SQL Services → MySQL Manager and create a new database + user.',
      'Import database-dump.sql via phpMyAdmin or MySQL CLI.',
      'Upload and extract the bundle inside /home/<user>/public_html/.',
      'Set PHP Selector to PHP 8.1+ with pdo_mysql enabled (or run Node.js via PM2 with reverse proxy).',
      'Verify /ads.txt returns HTTP 200 and run Test Active DB from the hub above.',
    ],
    envTitle: 'CWP7 .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/home/USER/yadvi_data
YADVI_VAULT_DIR=/home/USER/yadvi_vault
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
      'Enable SSL via Let’s Encrypt and map Nginx proxy to port 3000 for Node.js deployments.',
      'Set YADVI_DATA_DIR=/www/yadvi_data outside /www/wwwroot/ so updates never reset files.',
      'In Multi-Database Sync above, add your DB credentials and turn on Automatic Cross-DB Sync.',
    ],
    envTitle: 'aaPanel .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/www/yadvi_data
YADVI_VAULT_DIR=/www/yadvi_vault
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
      'Attach named volumes to /app/data and /app/tmp_vault so rebuilds and Git pulls keep every record & file.',
      'Add DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASS via Docker Compose environment or .env file.',
      'For a MySQL container in the same Compose network, use hostname "mysql" (not 127.0.0.1).',
      'Click Auto-Backup & Safe Upgrade / Sync DB before pulling a new image tag.',
    ],
    envTitle: 'Docker Compose .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/app/data
YADVI_VAULT_DIR=/app/tmp_vault
DB_HOST=mysql
DB_PORT=3306
DB_NAME=yadvi_prod
DB_USER=yadvi_user
DB_PASS=your_secure_password`,
  },
  {
    id: 'plesk',
    label: 'Plesk / CyberPanel / VPS',
    title: 'Plesk, CyberPanel & Ubuntu/Debian VPS (PM2 / Systemd)',
    compat: 'MySQL 8.0+, MariaDB, PostgreSQL 14–17+, Reverse Proxy TLS',
    steps: [
      'Provision your MySQL/MariaDB or PostgreSQL database inside Plesk, CyberPanel, or directly on VPS.',
      'Set persistent paths (/var/lib/yadvi/data and /var/lib/yadvi/vault) with write permissions for the app user.',
      'Run the Node.js server with npm run build && npm start behind Nginx/OpenLiteSpeed with HTTPS.',
      'Enable Auto-Failover & Recovery Sync in Backups (30d) & Failover for zero-downtime resilience.',
    ],
    envTitle: 'VPS / Plesk .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/var/lib/yadvi/data
YADVI_VAULT_DIR=/var/lib/yadvi/vault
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
    compat: 'Managed PostgreSQL (TLS), Managed MySQL (TLS), Persistent Volume',
    steps: [
      'Connect your GitHub repository in Coolify / Railway / Render.',
      'Attach a Persistent Disk / Volume mounted at /data and set YADVI_DATA_DIR=/data so new Git deployments never lose uploads or local backups.',
      'Provision a managed PostgreSQL or MySQL add-on (or connect external host) and copy DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS into Environment Variables.',
      'For cloud-hosted MySQL/PostgreSQL requiring TLS certificates, enable Require SSL/TLS in the target card.',
      'Set Build Command to npm install && npm run build and Start Command to npm start (Port 3000).',
    ],
    envTitle: 'Cloud PaaS / Managed DB .env',
    envSnippet: `PORT=3000
NODE_ENV=production
YADVI_DATA_DIR=/data
YADVI_VAULT_DIR=/data/vault
DB_HOST=your-managed-db-host.example.com
DB_PORT=5432
DB_NAME=yadvi_prod
DB_USER=yadvi_admin
DB_PASS=your_managed_password
DB_SSL=true`,
  },
];

const STORAGE_TABLE = [
  { stage: 'Base Schema, CMS & Config', size: '3 – 6 MB', quota: '100 MB min' },
  { stage: 'Small Store (100–500 Orders)', size: '8 – 25 MB', quota: '250 MB DB' },
  { stage: 'Medium Store (500–2,000 Logs)', size: '25 – 80 MB', quota: '500 MB – 1 GB DB' },
  { stage: 'Uploads + 30d Backups (Disk)', size: '100 – 500 MB', quota: '1 GB – 2 GB Disk' },
];

export function AdminPhpExportPanel({
  token,
  brandName,
  onConfigRestored,
  onOpenBackupsTab,
  onNotify,
}: AdminPhpExportPanelProps) {
  const [files, setFiles] = useState<PhpBundleFile[]>([]);
  const [selectedFilename, setSelectedFilename] = useState<string>('index.php');
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [zipBusy, setZipBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [activeHostTab, setActiveHostTab] = useState('paas');

  // Database Sync & Hub Overview
  const [dbStatus, setDbStatus] = useState<DbSyncStatusResponse | null>(null);
  const [hub, setHub] = useState<DbHubOverview | null>(null);
  const [testingActive, setTestingActive] = useState(false);
  const [upgradeSyncBusy, setUpgradeSyncBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState<'json' | 'csv' | null>(null);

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

  const loadAll = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const [bundleRes, statusRes, hubRes] = await Promise.all([
        apiAdminFetchPhpBundle(token),
        apiAdminGetDbSyncStatus(token),
        authFetch('/api/admin/db-hub/overview'),
      ]);
      setFiles(bundleRes.files);
      if (bundleRes.files.length > 0 && !bundleRes.files.some((f) => f.filename === selectedFilename)) {
        setSelectedFilename(bundleRes.files[0].filename);
      }
      setDbStatus(statusRes);
      if (hubRes.ok) {
        const hubData = (await hubRes.json()) as DbHubOverview;
        setHub(hubData);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load PHP bundle & DB status.', 'err');
    } finally {
      setLoadingFiles(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, authFetch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCopy = (content: string, key: string, label: string) => {
    navigator.clipboard?.writeText(content).catch(() => undefined);
    setCopiedId(key);
    onNotify(`Copied ${label}.`);
    window.setTimeout(() => setCopiedId(''), 1800);
  };

  const handleTestActiveDb = async () => {
    setTestingActive(true);
    try {
      const res = await apiAdminTestDbConnection(token, {
        targetId: hub?.activeTargetId || 'local',
      });
      onNotify(
        `${hub?.activeTargetLabel || 'Active DB'}: ${res.message} (${res.latencyMs}ms)`,
        res.ok ? 'ok' : 'err'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Connection test failed.', 'err');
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
        if (data.overview.dbStatus) setDbStatus(data.overview.dbStatus);
      }
      const okCount = Array.isArray(data?.results) ? data.results.filter((r: any) => r.ok).length : 0;
      const failCount = Array.isArray(data?.results) ? data.results.filter((r: any) => !r.ok).length : 0;
      onNotify(
        `Saved Pre-Upgrade Backup (${data?.safetyBackup?.id || 'OK'}) and synced ${okCount} target(s)${failCount ? `, ${failCount} failed` : ''}.`,
        failCount > 0 ? 'err' : 'ok'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Safe upgrade sync failed.', 'err');
    } finally {
      setUpgradeSyncBusy(false);
    }
  };

  const handleDownloadWholeStore = async (format: 'json' | 'csv') => {
    setExportBusy(format);
    try {
      const res = await authFetch(`/api/admin/backups/export.${format}`);
      if (!res.ok) throw new Error(`Could not export .${format} backup.`);
      const disp = res.headers.get('content-disposition') || '';
      const match = disp.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || `whole-store-backup.${format}`;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Downloaded ${filename} (passwords excluded).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Export failed.', 'err');
    } finally {
      setExportBusy(null);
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
      onNotify('Downloaded php-website-with-db.zip.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ZIP download failed.', 'err');
    } finally {
      setZipBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      await apiAdminDownloadConfigManualPdf(token);
      onNotify('Downloaded Configuration-Manual.pdf.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF download failed.', 'err');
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
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Download PHP Website + MySQL Database
            </h2>
            <p className="mt-1 max-w-2xl text-xs text-slate-500 dark:text-slate-400">
              Export a clean, PDO-based PHP 8+ &amp; MySQL package for <strong>{brandName}</strong> ready for cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Docker, Plesk, Railway/Coolify, and GitHub Actions FTP auto-sync.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-rose-600" />}
              Download Illustrated Manual PDF
            </button>
            <button
              type="button"
              disabled={zipBusy}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
            >
              {zipBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
              {zipBusy ? 'Building ZIP...' : 'Download Complete ZIP (PHP + SQL + Images)'}
            </button>
          </div>
        </div>
      </section>

      {/* Database Connection, Auto-Backup & Safe GitHub Upgrade Sync (4-Card Live Overview) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Database className="h-4 w-4 text-rose-600" />
              Database Connection, Auto-Backup &amp; Safe GitHub Upgrade Sync
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Compatible with <strong>cPanel, DirectAdmin, CWP7, aaPanel, Docker, Plesk, CyberPanel &amp; VPS</strong> — zero cloud billing required. Automatically creates a readable backup before schema upgrades or GitHub sync.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={testingActive}
              onClick={() => void handleTestActiveDb()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Server className={`h-3.5 w-3.5 ${testingActive ? 'animate-pulse' : ''}`} />
              {testingActive ? 'Testing...' : 'Test Active DB'}
            </button>
            <button
              type="button"
              disabled={upgradeSyncBusy}
              onClick={() => void handleSafeUpgradeSync()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${upgradeSyncBusy ? 'animate-spin' : ''}`} />
              {upgradeSyncBusy ? 'Backing up & Syncing...' : 'Auto-Backup & Safe Upgrade / Sync DB'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          {/* Card 1: Active Engine */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Active Node.js Engine
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
              {engineLabel}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {hub ? `${hub.activeHost} · ${hub.activeDatabase}` : 'Loading...'}
            </div>
          </div>

          {/* Card 2: Mirror & 30d Archive */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Auto-Sync &amp; 30d Archive
            </div>
            <div
              className={`mt-1 text-sm font-bold ${
                hub?.localMirrorEnabled || hub?.failoverEnabled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {hub?.localMirrorEnabled ? 'Auto-Sync ON' : 'Manual / 24h Auto-Backup'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {hub
                ? `${hub.backupCount} snapshot${hub.backupCount === 1 ? '' : 's'} (${hub.retentionDays}d) · ${
                    hub.lastMirroredAt ? new Date(hub.lastMirroredAt).toLocaleDateString() : 'Active'
                  }`
                : 'Loading...'}
            </div>
          </div>

          {/* Card 3: Live Database Footprint */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Live Database Footprint
            </div>
            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {hub ? `${formatSize(hub.dbBytes)} (DB) · ${formatSize(hub.totalBytes)} (Total)` : 'Calculating...'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {hub
                ? `${hub.counts.products} products · ${hub.counts.orders} orders · ${hub.counts.users} users`
                : 'Counting records...'}
            </div>
          </div>

          {/* Card 4: GitHub Pull Protection */}
          <div
            className={`rounded-xl border p-4 ${
              hub?.externalDataDir
                ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30'
                : 'border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
            }`}
          >
            <div
              className={`text-[10px] font-semibold uppercase tracking-wide flex items-center gap-1 ${
                hub?.externalDataDir ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              GitHub Pull Protection
            </div>
            <div className="mt-1 text-xs font-bold text-slate-900 dark:text-slate-100">
              {hub?.externalDataDir
                ? 'Protected (External Volume)'
                : 'Protected (30d Archive + SQL)'}
            </div>
            <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600 dark:text-slate-300">
              {hub ? `Data: ${hub.dataDirLabel} · Files: ${hub.vaultFileCount}` : 'Checking paths...'}
            </div>
          </div>
        </div>

        {/* Whole-Store JSON/CSV Export & Quick Jump to 30-Day Archive */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950">
          <div className="text-slate-600 dark:text-slate-300">
            <strong>Whole-Store Backup (JSON &amp; CSV):</strong> Excludes passwords &amp; secret tokens. Upload either format inside the 30-Day Archive to compare differences and selectively restore.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() => void handleDownloadWholeStore('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-rose-600" />
              {exportBusy === 'json' ? 'Exporting...' : 'Download Whole Store (.JSON)'}
            </button>
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() => void handleDownloadWholeStore('csv')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              {exportBusy === 'csv' ? 'Exporting...' : 'Download Whole Store (.CSV)'}
            </button>
            {onOpenBackupsTab && (
              <button
                type="button"
                onClick={onOpenBackupsTab}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:opacity-90 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <Archive className="h-3.5 w-3.5" />
                Open 30-Day Backup &amp; Restore Store
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Multi-Database Sync, Cross-Sync & Auto-Scheduler */}
      <AdminDbSyncManager
        token={token}
        dbStatus={dbStatus}
        onStatusChange={setDbStatus}
        onConfigRestored={onConfigRestored}
        onNotify={onNotify}
      />

      {/* All Hosting Setup Procedures, Database Compatibility & Storage (MB) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
          <FolderGit2 className="h-4 w-4 text-rose-600" />
          All Hosting Setup Procedures (cPanel, DirectAdmin, CWP7, aaPanel, Docker), Database Compatibility &amp; Storage (MB)
        </h3>

        {/* Hosting tabs */}
        <div className="flex flex-wrap gap-1.5">
          {HOSTING_TABS.map((t) => {
            const active = t.id === activeHostTab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveHostTab(t.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-rose-700 bg-rose-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: numbered steps + .env snippet */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950 text-xs">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {currentHostGuide.title}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Database Compatibility: {currentHostGuide.compat}
              </div>
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
              {currentHostGuide.steps.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ol>
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {currentHostGuide.envTitle}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(currentHostGuide.envSnippet, `env-${currentHostGuide.id}`, currentHostGuide.envTitle)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                >
                  {copiedId === `env-${currentHostGuide.id}` ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedId === `env-${currentHostGuide.id}` ? 'Copied' : 'Copy Config'}
                </button>
              </div>
              <pre className="overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
                {currentHostGuide.envSnippet}
              </pre>
            </div>
            {currentHostGuide.extraYaml && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    GitHub Actions DirectAdmin FTP Workflow
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(currentHostGuide.extraYaml!, 'ftp-wf', 'FTP workflow YAML')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                  >
                    {copiedId === 'ftp-wf' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    {copiedId === 'ftp-wf' ? 'Copied' : 'Copy Workflow'}
                  </button>
                </div>
                <pre className="max-h-48 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100">
                  {currentHostGuide.extraYaml}
                </pre>
              </div>
            )}
          </div>

          {/* Right: Storage table + Callouts */}
          <div className="lg:col-span-5 space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Database Storage &amp; Hosting Space Required (MB)
              </div>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-1.5 font-semibold">Store Stage</th>
                    <th className="py-1.5 font-semibold">DB Size</th>
                    <th className="py-1.5 font-semibold">Recommended Quota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {STORAGE_TABLE.map((row) => (
                    <tr key={row.stage}>
                      <td className="py-2 text-slate-700 dark:text-slate-300">{row.stage}</td>
                      <td className="py-2 font-mono text-slate-900 dark:text-slate-100">{row.size}</td>
                      <td className="py-2 font-mono text-slate-600 dark:text-slate-400">{row.quota}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 text-[11px] leading-relaxed text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <strong>Zero Cloud SQL Billing:</strong> Google Cloud SQL is not required. Deploy on any cPanel, DirectAdmin, CWP7, aaPanel, Docker, Plesk, or VPS server using your included <strong>MySQL 8 / MariaDB 10.4+</strong>, <strong>PostgreSQL 14–16+</strong>, or built-in persistent local store with zero hourly cloud DB fees.
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>GitHub Pull Safety Rule:</strong> Always store <code className="font-mono">YADVI_DATA_DIR</code> outside your Git clone path (or use Docker named volumes / MySQL / PostgreSQL), and click <strong>Auto-Backup &amp; Safe Upgrade / Sync DB</strong> after pulling updates.
            </div>
          </div>
        </div>

        {/* 3 DB Engine Compatibility Cards */}
        <div className="grid gap-3 md:grid-cols-3 text-xs pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-emerald-600" />
              Local Node Store + 30d Archive
            </div>
            <div className="mt-1 font-mono text-[10px] text-rose-700 dark:text-rose-400">
              Built-in · Zero external setup
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              Persists live JSON stores, rolling 30-day snapshots, CSV/JSON exports, and acts as an automatic failover safety net if external SQL goes down.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-sky-600" />
              MySQL 5.7 / 8.0 / 8.4 / MariaDB 10.4+
            </div>
            <div className="mt-1 font-mono text-[10px] text-rose-700 dark:text-rose-400">
              DB_PORT=3306 · cPanel / DirectAdmin / Docker
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              Supports <code className="font-mono">caching_sha2_password</code> and optional TLS/SSL with live connection testing, multi-target mirroring, and automatic schema sync.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-indigo-600" />
              PostgreSQL 12 – 17+
            </div>
            <div className="mt-1 font-mono text-[10px] text-rose-700 dark:text-rose-400">
              DB_PORT=5432 · Cloud &amp; Self-Hosted
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
              Full ACID relational mirror via pg driver with SSL/TLS retry, cross-engine sync with MySQL, and recovery resync after downtime.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive File Explorer */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <FileCode2 className="h-4 w-4 text-rose-600" />
            Included Files ({files.length})
          </div>
          {activeFile && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(activeFile.content, activeFile.filename, activeFile.filename)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 cursor-pointer dark:border-slate-700"
              >
                {copiedId === activeFile.filename ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSingleFile(activeFile)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-slate-900"
              >
                <Download className="h-3.5 w-3.5" /> Download File
              </button>
            </div>
          )}
        </div>

        {loadingFiles ? (
          <div className="flex items-center justify-center py-16 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-rose-600" />
            Loading bundle files...
          </div>
        ) : (
          <div className="grid lg:grid-cols-12">
            <div className="max-h-[480px] divide-y divide-slate-100 overflow-y-auto border-b border-slate-200 lg:col-span-4 lg:border-b-0 lg:border-r dark:divide-slate-800 dark:border-slate-800">
              {files.map((f) => {
                const active = f.filename === activeFile?.filename;
                return (
                  <button
                    key={f.filename}
                    type="button"
                    onClick={() => setSelectedFilename(f.filename)}
                    className={`w-full px-4 py-3 text-left transition cursor-pointer ${
                      active
                        ? 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="truncate font-mono text-xs font-semibold">{f.filename}</div>
                    <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {f.description}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="lg:col-span-8">
              <pre className="h-[480px] overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                {activeFile?.content || '// Select a file to preview'}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
