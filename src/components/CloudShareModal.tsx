import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
  Share2,
  Clock,
  ShieldOff,
  Loader2,
  QrCode,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { FREE_CLOUD_DRIVES } from '../data/cloudDrives';
import {
  apiCreateShareLink,
  apiDownloadVaultFile,
  apiRevokeShareLink,
  formatBytes,
  formatCountdown,
  triggerBlobDownload,
} from '../lib/api';
import type { VaultFile } from '../types';

interface CloudShareModalProps {
  open: boolean;
  onClose: () => void;
  token: string;
  file: VaultFile | null;
  localBlob?: Blob | null;
  onVaultUpdated: () => void;
}

export const CloudShareModal: React.FC<CloudShareModalProps> = ({
  open,
  onClose,
  token,
  file,
  localBlob,
  onVaultUpdated,
}) => {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [loadingLink, setLoadingLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const supportsNativeFileShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open || !file) {
      setShareUrl(null);
      setCopied(false);
      setShowQr(false);
      setNotice(null);
      setError(null);
      return;
    }

    const timer = window.setInterval(() => setNow(Date.now()), 1000);

    let cancelled = false;
    setLoadingLink(true);
    setError(null);
    apiCreateShareLink(token, file.id)
      .then((res) => {
        if (!cancelled) {
          setShareUrl(res.shareUrl);
          onVaultUpdated();
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Could not generate Wallet share link.');
      })
      .finally(() => {
        if (!cancelled) setLoadingLink(false);
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, file, token]);

  if (!open || !file) return null;

  const remainingMs = Math.max(0, file.expiresAt - now);

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setNotice('Wallet share link copied. Paste it into remote upload tools or send to any device.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Could not copy automatically. Select and copy the link manually.');
    }
  };

  const handleRevoke = async () => {
    try {
      await apiRevokeShareLink(token, file.id);
      setShareUrl(null);
      setNotice('Share link revoked. Only your signed-in account can download this file now.');
      onVaultUpdated();
    } catch (err: any) {
      setError(err?.message || 'Failed to revoke link.');
    }
  };

  const handleDownloadFirst = async () => {
    setError(null);
    try {
      if (localBlob) {
        triggerBlobDownload(localBlob, file.name);
      } else {
        await apiDownloadVaultFile(token, file.id, file.name);
      }
      setNotice(`Downloaded "${file.name}". Drop it directly into any open drive below.`);
    } catch (err: any) {
      setError(err?.message || 'Download failed.');
    }
  };

  const handleNativeShare = async () => {
    setError(null);
    try {
      let blobToShare = localBlob || null;
      if (!blobToShare) {
        const res = await fetch(`/api/vault/files/${encodeURIComponent(file.id)}/download`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Could not load file for sharing.');
        blobToShare = await res.blob();
      }
      const shareFile = new File([blobToShare], file.name, { type: file.mimeType || 'application/octet-stream' });
      if (navigator.canShare && navigator.canShare({ files: [shareFile] })) {
        await navigator.share({
          title: file.name,
          text: `Shared via Yadvi Galaxy (expires in ${formatCountdown(remainingMs)})`,
          files: [shareFile],
        });
        setNotice('File sent to your device share menu.');
      } else if (shareUrl) {
        await navigator.share({
          title: file.name,
          text: `Download "${file.name}" before the Wallet link expires:`,
          url: shareUrl,
        });
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setError('Device sharing is not available in this browser window. Use Download or Copy Link instead.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-share-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <h2 id="cloud-share-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
              Share with free cloud drives
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[260px]">
                {file.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatBytes(file.size)}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                  remainingMs < 3_600_000
                    ? 'text-rose-600 dark:text-rose-400'
                    : remainingMs < 86_400_000
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <Clock className="w-3 h-3" />
                Auto-deletes in {formatCountdown(remainingMs)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Quick Actions: Download, Device Share, QR */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadFirst}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download file
            </button>

            {supportsNativeFileShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Send to Drive app (Device Share)
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowQr((s) => !s)}
              disabled={!shareUrl}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-900 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              {showQr ? 'Hide QR' : 'Mobile QR code'}
            </button>
          </div>

          {/* Wallet Expiring Share URL */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Wallet expiring direct link (for remote upload &amp; sharing)
              </div>
              {shareUrl && (
                <button
                  type="button"
                  onClick={handleRevoke}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                >
                  <ShieldOff className="w-3 h-3" />
                  Revoke link
                </button>
              )}
            </div>

            {loadingLink ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating signed Wallet link...
              </div>
            ) : shareUrl ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setLoadingLink(true);
                  try {
                    const res = await apiCreateShareLink(token, file.id);
                    setShareUrl(res.shareUrl);
                    onVaultUpdated();
                  } catch (err: any) {
                    setError(err?.message || 'Could not regenerate link.');
                  } finally {
                    setLoadingLink(false);
                  }
                }}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Create new Wallet share link
              </button>
            )}

            {showQr && shareUrl && (
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-4 border-t border-slate-200 dark:border-slate-800">
                <div className="p-3 bg-white rounded-xl border border-slate-200 shrink-0">
                  <QRCodeSVG value={shareUrl} size={116} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Scan this QR code with your phone to save directly into iCloud Drive, Google Drive, OneDrive, Dropbox, or MEGA before the Wallet link expires.
                </p>
              </div>
            )}
          </div>

          {notice && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Free Cloud Drive Providers Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Free cloud drive apps
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {FREE_CLOUD_DRIVES.length} providers supported
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FREE_CLOUD_DRIVES.map((drive) => (
                <div
                  key={drive.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: drive.accent }}
                    >
                      {drive.badgeText}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {drive.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {drive.freeStorage}
                        {drive.supportsRemoteUrl ? ' · Remote URL ready' : ''}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {drive.note}
                  </p>
                  <div className="flex items-center gap-2">
                    <a
                      href={drive.uploadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (drive.supportsRemoteUrl && shareUrl) {
                          navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      <span>Open {drive.name}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
