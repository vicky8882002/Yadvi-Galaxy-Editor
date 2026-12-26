import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  FolderGit2,
  Loader2,
} from 'lucide-react';
import {
  apiAdminDownloadBundleZip,
  apiAdminDownloadConfigManualPdf,
  apiAdminFetchPhpBundle,
  apiAdminGetDbSyncStatus,
  type DbSyncStatusResponse,
  type PhpBundleFile,
} from '../lib/adminApi';
import { AdminDbSyncManager } from './AdminDbSyncManager';
import type { SiteConfig } from '../types';

interface AdminPhpExportPanelProps {
  token: string;
  brandName: string;
  onConfigRestored: (next: SiteConfig) => void;
  onNotify: (text: string, type?: 'ok' | 'err') => void;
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
            **/tmp_vault/**`;

const PANEL_GUIDES: Array<{ name: string; root: string; steps: string }> = [
  {
    name: 'cPanel',
    root: 'public_html/',
    steps: 'Create DB in MySQL Database Wizard → import database-dump.sql in phpMyAdmin → extract ZIP in public_html/ → copy .env.example to .env → open index.php & admin.php.',
  },
  {
    name: 'DirectAdmin',
    root: 'domains/yourdomain.com/public_html/',
    steps: 'Create DB in MySQL Management → import database-dump.sql → extract ZIP in public_html/ or push to GitHub main to auto-sync via FTP workflow → configure .env.',
  },
  {
    name: 'CWP7 (CentOS Web Panel)',
    root: '/home/<user>/public_html/',
    steps: 'Add DB in SQL Services → MySQL Manager → import database-dump.sql via phpMyAdmin → extract ZIP into public_html/ → set PHP 8+ and fill .env.',
  },
  {
    name: 'CloudPanel',
    root: '/home/<site>/htdocs/yourdomain.com/',
    steps: 'Create PHP 8+ site → import database-dump.sql → extract ZIP into htdocs/ → add Nginx deny rules for /.env and /backups/ → configure .env.',
  },
  {
    name: 'aaPanel',
    root: '/www/wwwroot/yourdomain.com/',
    steps: 'Add Website (PHP 8.1+) + MySQL DB → import database-dump.sql → extract ZIP into site root → copy .env.example to .env → visit index.php & admin.php.',
  },
  {
    name: 'Docker & XAMPP',
    root: '/var/www/html or C:\\xampp\\htdocs\\',
    steps: 'Mount bundle into php:8.2-apache (with pdo_mysql) or XAMPP htdocs/ → import database-dump.sql at localhost/phpmyadmin → rename .env.example to .env.',
  },
];

export function AdminPhpExportPanel({
  token,
  brandName,
  onConfigRestored,
  onNotify,
}: AdminPhpExportPanelProps) {
  const [files, setFiles] = useState<PhpBundleFile[]>([]);
  const [selectedFilename, setSelectedFilename] = useState<string>('index.php');
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [zipBusy, setZipBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Database Sync & Backup
  const [dbStatus, setDbStatus] = useState<DbSyncStatusResponse | null>(null);

  const loadAll = async () => {
    setLoadingFiles(true);
    try {
      const [bundleRes, statusRes] = await Promise.all([
        apiAdminFetchPhpBundle(token),
        apiAdminGetDbSyncStatus(token),
      ]);
      setFiles(bundleRes.files);
      if (bundleRes.files.length > 0 && !bundleRes.files.some((f) => f.filename === selectedFilename)) {
        setSelectedFilename(bundleRes.files[0].filename);
      }
      setDbStatus(statusRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load PHP bundle & DB status.', 'err');
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCopy = (content: string, key: string, label: string) => {
    navigator.clipboard?.writeText(content).catch(() => undefined);
    setCopiedId(key);
    onNotify(`Copied ${label}.`);
    window.setTimeout(() => setCopiedId(''), 1800);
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
              Export a clean, PDO-based PHP 8+ &amp; MySQL package for <strong>{brandName}</strong> ready for cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Docker, XAMPP, and GitHub Actions FTP auto-sync.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4 text-rose-600" />}
              Download Illustrated Manual PDF
            </button>
            <button
              type="button"
              disabled={zipBusy}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {zipBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
              {zipBusy ? 'Building ZIP...' : 'Download Complete ZIP (PHP + SQL + Images)'}
            </button>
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

      {/* 3 Illustrated Setup Summary Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'Products, Attributes & Variants',
            desc: 'Create items, pricing, gallery images, and variant swatches inside admin.php with PDO prepared statements.',
            svg: (
              <svg viewBox="0 0 64 40" className="h-10 w-16 shrink-0" aria-hidden="true">
                <rect x="2" y="4" width="60" height="32" rx="6" fill="#fff1f2" stroke="#fda4af" />
                <rect x="8" y="10" width="16" height="16" rx="3" fill="#e11d48" />
                <rect x="29" y="11" width="24" height="4" rx="2" fill="#0f172a" />
                <circle cx="32" cy="24" r="3" fill="#e11d48" />
                <circle cx="41" cy="24" r="3" fill="#4f46e5" />
                <circle cx="50" cy="24" r="3" fill="#0f766e" />
              </svg>
            ),
          },
          {
            title: 'Shipping & Courier API Secrets',
            desc: 'Configure Shiprocket, Shippo, or EasyPost tokens strictly inside server-side .env — never inside SQL dumps.',
            svg: (
              <svg viewBox="0 0 64 40" className="h-10 w-16 shrink-0" aria-hidden="true">
                <rect x="2" y="4" width="60" height="32" rx="6" fill="#eef2ff" stroke="#a5b4fc" />
                <rect x="8" y="12" width="28" height="15" rx="2" fill="#4f46e5" />
                <path d="M36 16h11l6 6v5H36V16z" fill="#818cf8" />
                <circle cx="17" cy="29" r="3.5" fill="#0f172a" />
                <circle cx="46" cy="29" r="3.5" fill="#0f172a" />
              </svg>
            ),
          },
          {
            title: 'Order IDs, Couriers & Invoices',
            desc: 'Customize YG- invoice prefixes/suffixes, swap couriers, and update tracking numbers directly in admin.php.',
            svg: (
              <svg viewBox="0 0 64 40" className="h-10 w-16 shrink-0" aria-hidden="true">
                <rect x="2" y="4" width="60" height="32" rx="6" fill="#ecfdf5" stroke="#6ee7b7" />
                <rect x="14" y="9" width="36" height="22" rx="3" fill="#ffffff" stroke="#059669" />
                <rect x="20" y="14" width="16" height="3" rx="1.5" fill="#059669" />
                <rect x="20" y="20" width="24" height="2.5" rx="1.2" fill="#94a3b8" />
                <rect x="20" y="25" width="18" height="2.5" rx="1.2" fill="#94a3b8" />
              </svg>
            ),
          },
        ].map((card) => (
          <div
            key={card.title}
            className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            {card.svg}
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{card.title}</h4>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {card.desc}
              </p>
            </div>
          </div>
        ))}
      </section>

      {/* Deployment Guide + DirectAdmin FTP Workflow */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <FolderGit2 className="h-4 w-4 text-rose-600" />
            Shared Hosting Deployment Guide &amp; DirectAdmin GitHub FTP Sync
          </h3>
          <button
            type="button"
            onClick={() => handleCopy(FTP_WORKFLOW_SNIPPET, 'ftp-wf', 'FTP workflow YAML')}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700"
          >
            {copiedId === 'ftp-wf' ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            {copiedId === 'ftp-wf' ? 'Copied' : 'Copy FTP Workflow'}
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {PANEL_GUIDES.map((g) => (
            <div key={g.name} className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{g.name}</div>
              <div className="mt-0.5 font-mono text-[10px] text-rose-600 dark:text-rose-400">{g.root}</div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {g.steps}
              </p>
            </div>
          ))}
        </div>

        <pre className="mt-4 max-h-56 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
          {FTP_WORKFLOW_SNIPPET}
        </pre>
      </section>

      {/* Interactive File Explorer */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <FileCode2 className="h-4 w-4 text-rose-600" />
            Interactive Bundle File Explorer ({files.length} files)
          </div>
          {activeFile && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(activeFile.content, activeFile.filename, activeFile.filename)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700"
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
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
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
                    className={`w-full px-4 py-3 text-left transition ${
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
