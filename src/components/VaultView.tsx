import React, { useEffect, useState } from 'react';
import { Clock, Download, Trash2, Share2, Lock, RefreshCw, FolderOpen } from 'lucide-react';
import { apiDeleteVaultFile, apiDownloadVaultFile, formatBytes, formatCountdown } from '../lib/api';
import type { AuthUser, VaultFile } from '../types';

interface VaultViewProps {
  user: AuthUser | null;
  token: string | null;
  files: VaultFile[];
  loading: boolean;
  onRefresh: () => void;
  onRequireLogin: () => void;
  onShareFile: (file: VaultFile) => void;
  onGoToTool: (tool: 'pdf-editor' | 'word-studio' | 'converter') => void;
}

export const VaultView: React.FC<VaultViewProps> = ({
  user,
  token,
  files,
  loading,
  onRefresh,
  onRequireLogin,
  onShareFile,
  onGoToTool,
}) => {
  const [now, setNow] = useState(Date.now());
  const [confirmDelete, setConfirmDelete] = useState<VaultFile | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!user || !token) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-4 text-slate-600 dark:text-slate-300">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Your 30-day cloud vault
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
          Sign in to temporarily store edited PDFs, Word documents, and images on the server for up to 30 days. Share directly with free cloud drives, then every file is permanently deleted automatically.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          Sign in or create account
        </button>
      </div>
    );
  }

  const activeFiles = files.filter((f) => f.expiresAt > now);

  const handleDownload = async (file: VaultFile) => {
    setBusyId(file.id);
    setError(null);
    try {
      await apiDownloadVaultFile(token, file.id, file.name);
    } catch (err: any) {
      setError(err?.message || 'File is no longer available.');
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    setError(null);
    try {
      await apiDeleteVaultFile(token, confirmDelete.id);
      setConfirmDelete(null);
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not delete file.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            30-day file vault
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Signed in as <span className="font-medium text-slate-800 dark:text-slate-200">{user.email}</span> · Server automatically purges every file 30 days after upload.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {activeFiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-12 text-center">
          <FolderOpen className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No active files in your vault
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Edit a PDF, create a Word document, convert a file, or export resized images and choose &ldquo;Share to Free Drives&rdquo; to keep a temporary 30-day copy here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onGoToTool('pdf-editor')}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              Open PDF Editor
            </button>
            <button
              type="button"
              onClick={() => onGoToTool('converter')}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Convert Files
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">File</th>
                <th className="py-3 px-4">Source tool</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4 text-right">Time left</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {activeFiles.map((file) => {
                const rem = Math.max(0, file.expiresAt - now);
                const urgent = rem < 3_600_000;
                const warn = rem < 86_400_000 && !urgent;
                return (
                  <tr
                    key={file.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[300px]">
                        {file.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {file.shareActive ? 'Share link active' : 'Private to your account'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 capitalize">
                      {file.tool.replace('-', ' ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatBytes(file.size)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums ${
                          urgent
                            ? 'text-rose-600 dark:text-rose-400'
                            : warn
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {formatCountdown(rem)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onShareFile(file)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 whitespace-nowrap cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          disabled={busyId === file.id}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title="Download file"
                          aria-label={`Download ${file.name}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(file)}
                          disabled={busyId === file.id}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          title="Delete immediately"
                          aria-label={`Delete ${file.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Delete file permanently?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              &ldquo;{confirmDelete.name}&rdquo; will be removed from the server right away and any active share links will stop working.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                disabled={busyId === confirmDelete.id}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                {busyId === confirmDelete.id ? 'Deleting...' : 'Delete now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
