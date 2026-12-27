import React, { useState } from 'react';
import { X, Crown, Lock, Download, Zap, Sparkles } from 'lucide-react';
import { apiConsumeDownload } from '../lib/monetizationApi';
import type { DownloadTier } from '../lib/downloadOptimizer';
import type { DownloadGateRules, EffectiveMemberStatus } from '../types';

interface DownloadGateModalProps {
  open: boolean;
  filename: string;
  blob: Blob;
  rules: DownloadGateRules;
  member: EffectiveMemberStatus;
  token: string | null;
  onClose: () => void;
  onProceed: (tier: DownloadTier, nextMember: EffectiveMemberStatus) => Promise<void>;
  onOpenStore: (tab: 'pricing' | 'store') => void;
  onBuySingleUnlock: (kind: 'single_unlock' | 'high_compression_unlock') => void;
  consumeFn?: (
    token: string | null | undefined,
    tier: DownloadTier
  ) => Promise<{ allowed: boolean; reason?: string; usedCredit?: boolean; member: EffectiveMemberStatus }>;
}

function formatKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const DownloadGateModal: React.FC<DownloadGateModalProps> = ({
  open,
  filename,
  blob,
  rules,
  member,
  token,
  onClose,
  onProceed,
  onOpenStore,
  onBuySingleUnlock,
  consumeFn,
}) => {
  const [busyTier, setBusyTier] = useState<DownloadTier | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const currency = rules.currencySymbol || '$';
  const freeExhausted = member.limit > 0 && member.remaining <= 0;
  const resetDate = new Date(member.periodResetAt).toLocaleDateString();

  const canUseFullHd = member.allowFullQuality || !rules.requirePaidForFullQuality || member.singleUnlockCredits > 0;
  const canUseHighComp =
    member.allowHighCompression || !rules.requirePaidForHighCompression || member.singleUnlockCredits > 0;

  const handleSelect = async (tier: DownloadTier) => {
    setError(null);
    setBusyTier(tier);
    try {
      const fn = consumeFn || apiConsumeDownload;
      const res = await fn(token, tier);
      if (!res.allowed) {
        setError(res.reason || 'Upgrade required for this download option.');
        setBusyTier(null);
        return;
      }
      await onProceed(tier, res.member);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not verify download permission.');
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Choose Download Quality</h2>
            <p className="text-slate-500 mt-0.5 truncate max-w-md">
              {filename} · Original size {formatKb(blob.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quota status */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{member.planName}</span>
            <span className="text-slate-500 ml-2">
              {member.limit > 0
                ? `${member.remaining} of ${member.limit} free download${member.limit === 1 ? '' : 's'} left this ${member.period}`
                : 'Unlimited downloads'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {member.limit > 0 ? `Resets ${resetDate}` : ''}
            {member.singleUnlockCredits > 0 ? ` · ${member.singleUnlockCredits} unlock credit` : ''}
            {member.credits > 0 ? ` · ${member.credits} cr` : ''}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-rose-700 dark:text-rose-300 font-medium">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 1. Free Standard / Lite */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">Free Lite</span>
              <Download className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-slate-500 leading-relaxed">
              {rules.allowFreeLowQuality
                ? `Smaller low-KB version (~${rules.freeMaxKb} KB, ${rules.freeQualityPercent}% quality for images).`
                : 'Standard download option.'}
            </p>
            <div className="text-[11px] text-slate-500 mt-auto">
              Uses 1 {member.period}ly free download
            </div>
            {freeExhausted ? (
              <button
                type="button"
                onClick={() => onOpenStore('pricing')}
                className="w-full py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
              >
                Limit Reached · Upgrade
              </button>
            ) : (
              <button
                type="button"
                disabled={busyTier !== null}
                onClick={() => handleSelect('free-lite')}
                className="w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyTier === 'free-lite' ? 'Preparing…' : 'Download Free Lite'}
              </button>
            )}
          </div>

          {/* 2. Full Original / HD */}
          <div
            className={`rounded-xl border p-4 flex flex-col gap-3 ${
              canUseFullHd
                ? 'border-emerald-400 dark:border-emerald-700'
                : 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/15'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">Full Original HD</span>
              {canUseFullHd ? <Sparkles className="w-4 h-4 text-emerald-600" /> : <Lock className="w-4 h-4 text-rose-600" />}
            </div>
            <p className="text-slate-500 leading-relaxed">
              Untouched original resolution and full document fidelity ({formatKb(blob.size)}).
            </p>
            {canUseFullHd ? (
              <button
                type="button"
                disabled={busyTier !== null}
                onClick={() => handleSelect('full-hd')}
                className="mt-auto w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyTier === 'full-hd' ? 'Downloading…' : 'Download Full HD'}
              </button>
            ) : (
              <div className="mt-auto space-y-1.5">
                <button
                  type="button"
                  onClick={() => onOpenStore('pricing')}
                  className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer flex items-center justify-center gap-1"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Subscribe Pro
                </button>
                <button
                  type="button"
                  onClick={() => onBuySingleUnlock('single_unlock')}
                  className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  One-Time {currency}
                  {rules.oneTimeUnlockPrice.toFixed(2)}
                </button>
              </div>
            )}
          </div>

          {/* 3. High Compression */}
          <div
            className={`rounded-xl border p-4 flex flex-col gap-3 ${
              canUseHighComp
                ? 'border-emerald-400 dark:border-emerald-700'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">High Compression</span>
              {canUseHighComp ? <Zap className="w-4 h-4 text-amber-500" /> : <Lock className="w-4 h-4 text-slate-400" />}
            </div>
            <p className="text-slate-500 leading-relaxed">
              Ultra-small KB optimization designed for crisp web uploads and strict portals.
            </p>
            {canUseHighComp ? (
              <button
                type="button"
                disabled={busyTier !== null}
                onClick={() => handleSelect('high-compression')}
                className="mt-auto w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyTier === 'high-compression' ? 'Compressing…' : 'Download Compressed'}
              </button>
            ) : (
              <div className="mt-auto space-y-1.5">
                <button
                  type="button"
                  onClick={() => onOpenStore('pricing')}
                  className="w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer flex items-center justify-center gap-1"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Upgrade Pro
                </button>
                <button
                  type="button"
                  onClick={() => onBuySingleUnlock('high_compression_unlock')}
                  className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  One-Time {currency}
                  {rules.highCompressionPrice.toFixed(2)}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
