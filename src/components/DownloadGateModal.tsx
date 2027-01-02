import React, { useState } from 'react';
import {
  X,
  Crown,
  Lock,
  Download,
  Zap,
  Sparkles,
  Mail,
  Archive,
  LogIn,
  Package,
  CheckCircle2,
} from 'lucide-react';
import { apiConsumeDownload, apiSendDownloadByEmail } from '../lib/monetizationApi';
import type { DownloadTier } from '../lib/downloadOptimizer';
import {
  formatPassDurationText,
  formatRemainingPassTime,
} from '../lib/passDuration';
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
  onBuySingleUnlock: (
    kind:
      | 'single_unlock'
      | 'single_unlimited_pass'
      | 'multi_file_pack'
      | 'high_compression_unlock'
      | 'hc_unlimited_pass'
  ) => void;
  onRequireLogin?: () => void;
  onMemberUpdated?: (nextMember: EffectiveMemberStatus) => void;
  consumeFn?: (
    token: string | null | undefined,
    tier: DownloadTier
  ) => Promise<{
    allowed: boolean;
    requireLogin?: boolean;
    reason?: string;
    usedCredit?: boolean;
    member: EffectiveMemberStatus;
  }>;
}

function formatKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read file for email attachment.'));
    reader.readAsDataURL(blob);
  });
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
  onRequireLogin,
  onMemberUpdated,
  consumeFn,
}) => {
  const [busyTier, setBusyTier] = useState<DownloadTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requireLoginHit, setRequireLoginHit] = useState(false);

  // Send via Email state
  const [emailTo, setEmailTo] = useState('');
  const [sendAsZip, setSendAsZip] = useState(false);
  const [emailTier, setEmailTier] = useState<DownloadTier>('free-lite');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);

  if (!open) return null;

  const currency = rules.currencySymbol || '$';
  const guestLimit = Math.max(0, rules.guestFreeDownloadsLimit ?? 3);
  const isGuest = !member.authenticated;
  const guestNeedsLogin =
    isGuest &&
    rules.loginRequiredAfterGuest !== false &&
    guestLimit > 0 &&
    (requireLoginHit || member.used >= guestLimit);

  const freeExhausted = !isGuest && member.limit > 0 && member.remaining <= 0;
  const resetDate = new Date(member.periodResetAt).toLocaleDateString();

  const canUseFullHd =
    member.allowFullQuality ||
    !rules.requirePaidForFullQuality ||
    member.singleUnlockCredits > 0 ||
    Boolean(member.fullHdUnlimitedUntil && member.fullHdUnlimitedUntil > Date.now());
  const canUseHighComp =
    member.allowHighCompression ||
    !rules.requirePaidForHighCompression ||
    member.singleUnlockCredits > 0 ||
    Boolean(member.fullHdUnlimitedUntil && member.fullHdUnlimitedUntil > Date.now()) ||
    Boolean(
      member.highCompressionUnlimitedUntil && member.highCompressionUnlimitedUntil > Date.now()
    );

  const multiPackPrice = rules.multiFilePackPrice ?? 5.99;
  const multiPackCount = rules.multiFilePackCount ?? 10;

  const singleUnlimEnabled = rules.singleUnlimitedEnabled !== false;
  const singleUnlimPrice = rules.singleUnlimitedPrice ?? 4.99;
  const singleUnlimText = formatPassDurationText(
    rules.singleUnlimitedHours ?? 24,
    rules.singleUnlimitedMinutes ?? 0
  );
  const hcUnlimEnabled = rules.hcUnlimitedEnabled !== false;
  const hcUnlimPrice = rules.hcUnlimitedPrice ?? 3.49;
  const hcUnlimText = formatPassDurationText(
    rules.hcUnlimitedHours ?? 24,
    rules.hcUnlimitedMinutes ?? 0
  );
  const fullHdPassLeft = formatRemainingPassTime(member.fullHdUnlimitedUntil);
  const hcPassLeft = formatRemainingPassTime(member.highCompressionUnlimitedUntil);

  const handleSelect = async (tier: DownloadTier) => {
    setError(null);
    setEmailSuccess(null);
    setBusyTier(tier);
    try {
      const fn = consumeFn || apiConsumeDownload;
      const res = await fn(token, tier);
      if (!res.allowed) {
        if (res.requireLogin) setRequireLoginHit(true);
        if (res.member && onMemberUpdated) onMemberUpdated(res.member);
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

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailSuccess(null);
    const trimmed = emailTo.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }
    setEmailBusy(true);
    try {
      const fileBase64 = await blobToBase64(blob);
      const res = await apiSendDownloadByEmail(token, {
        email: trimmed,
        filename,
        mimeType: blob.type || 'application/octet-stream',
        fileBase64,
        asZip: sendAsZip,
        tier: emailTier,
      });
      if (res.member && onMemberUpdated) onMemberUpdated(res.member);
      if (!res.allowed) {
        if (res.requireLogin) setRequireLoginHit(true);
        setError(res.reason || 'Download/email quota reached.');
        return;
      }
      setEmailSuccess(
        res.deliveryNote ||
          `Sent ${res.filename || filename}${sendAsZip ? ' (ZIP)' : ''} to ${trimmed}!`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not send file by email.');
    } finally {
      setEmailBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-4 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Download or Send to Email
            </h2>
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

        {/* Quota status banner */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {isGuest ? 'Guest Preview' : member.planName}
            </span>
            <span className="text-slate-500 ml-2">
              {isGuest && guestLimit > 0
                ? `${Math.max(0, guestLimit - member.used)} of ${guestLimit} free guest download${guestLimit === 1 ? '' : 's'} left before login`
                : member.limit > 0
                  ? `${member.remaining} of ${member.limit} free download${member.limit === 1 ? '' : 's'} left this ${member.period}`
                  : 'Unlimited downloads'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {member.limit > 0 ? `Resets ${resetDate}` : ''}
            {member.singleUnlockCredits > 0 ? ` · ${member.singleUnlockCredits} unlock credit` : ''}
            {member.credits > 0 ? ` · ${member.credits} cr` : ''}
            {fullHdPassLeft ? ` · HD Unlimited (${fullHdPassLeft})` : ''}
            {!fullHdPassLeft && hcPassLeft ? ` · Compressed Unlimited (${hcPassLeft})` : ''}
          </div>
        </div>

        {/* Mandatory Login Gate after 3 Guest Downloads */}
        {guestNeedsLogin && (
          <div className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-sm text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <LogIn className="w-4 h-4" />
                Sign in for 3 more free downloads &amp; subscription offers
              </div>
              <p className="text-[11px] text-indigo-700 dark:text-indigo-300 leading-relaxed">
                You used your first {guestLimit} free guest downloads. Sign in or create a free account to instantly unlock 3 more free downloads plus access to Pro subscription plans and high-compression features.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onRequireLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireLogin();
                  }}
                  className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In for 3 Free Downloads
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStore('pricing');
                }}
                className="px-3 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                View Pro Plans
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-rose-700 dark:text-rose-300 font-medium">
            {error}
          </div>
        )}

        {emailSuccess && (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-emerald-800 dark:text-emerald-300 font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{emailSuccess}</span>
          </div>
        )}

        {/* Download Tiers Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* 1. Free Standard / Lite */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">Free Lite</span>
              <Download className="w-4 h-4 text-slate-400" />
            </div>
            <p className="text-slate-500 leading-relaxed">
              {rules.allowFreeLowQuality
                ? `Standard download (~${rules.freeMaxKb} KB, ${rules.freeQualityPercent}% quality for images).`
                : 'Standard download option.'}
            </p>
            <div className="text-[11px] text-slate-500 mt-auto">
              Uses 1 free {isGuest ? 'guest' : `${member.period}ly`} download
            </div>
            {guestNeedsLogin ? (
              <div className="space-y-1.5 mt-auto">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireLogin?.();
                  }}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer flex items-center justify-center gap-1 text-[11px]"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In for 3 More Free Downloads
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStore('pricing');
                  }}
                  className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer flex items-center justify-center gap-1 text-[11px]"
                >
                  <Crown className="w-3.5 h-3.5" />
                  View Subscription Offers
                </button>
              </div>
            ) : freeExhausted ? (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => onOpenStore('pricing')}
                  className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                >
                  Upgrade Plan
                </button>
                <button
                  type="button"
                  onClick={() => onBuySingleUnlock('single_unlock')}
                  className="w-full py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                >
                  Single File {currency}
                  {rules.oneTimeUnlockPrice.toFixed(2)}
                </button>
              </div>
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
              canUseFullHd && !guestNeedsLogin
                ? 'border-emerald-400 dark:border-emerald-700'
                : 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/15'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                Full Original HD
              </span>
              {canUseFullHd && !guestNeedsLogin ? (
                <Sparkles className="w-4 h-4 text-emerald-600" />
              ) : (
                <Lock className="w-4 h-4 text-rose-600" />
              )}
            </div>
            <p className="text-slate-500 leading-relaxed">
              Untouched original resolution and full document fidelity ({formatKb(blob.size)}).
            </p>
            {guestNeedsLogin ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin?.();
                }}
                className="mt-auto w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer"
              >
                Sign In First
              </button>
            ) : canUseFullHd ? (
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
                  1 File: {currency}
                  {rules.oneTimeUnlockPrice.toFixed(2)}
                </button>
                <button
                  type="button"
                  onClick={() => onBuySingleUnlock('multi_file_pack')}
                  className="w-full py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-semibold cursor-pointer hover:bg-indigo-50 dark:hover:bg-indigo-950/30 flex items-center justify-center gap-1"
                >
                  <Package className="w-3 h-3" />
                  {multiPackCount} Files: {currency}
                  {multiPackPrice.toFixed(2)}
                </button>
                {singleUnlimEnabled && (
                  <button
                    type="button"
                    onClick={() => onBuySingleUnlock('single_unlimited_pass')}
                    className="w-full py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-bold cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-[11px]"
                  >
                    {singleUnlimText} Unlimited: {currency}
                    {singleUnlimPrice.toFixed(2)}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3. High Compression */}
          <div
            className={`rounded-xl border p-4 flex flex-col gap-3 ${
              canUseHighComp && !guestNeedsLogin
                ? 'border-emerald-400 dark:border-emerald-700'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                High Compression
              </span>
              {canUseHighComp && !guestNeedsLogin ? (
                <Zap className="w-4 h-4 text-amber-500" />
              ) : (
                <Lock className="w-4 h-4 text-slate-400" />
              )}
            </div>
            <p className="text-slate-500 leading-relaxed">
              Ultra-small KB optimization designed for crisp web uploads and strict portals.
            </p>
            {guestNeedsLogin ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin?.();
                }}
                className="mt-auto w-full py-2 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
              >
                Sign In First
              </button>
            ) : canUseHighComp ? (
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
                {hcUnlimEnabled && (
                  <button
                    type="button"
                    onClick={() => onBuySingleUnlock('hc_unlimited_pass')}
                    className="w-full py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-bold cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-950/50 text-[11px]"
                  >
                    {hcUnlimText} Unlimited: {currency}
                    {hcUnlimPrice.toFixed(2)}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Send Download via Email (with or without ZIP) — available on EVERY tool/page! */}
        <form
          onSubmit={handleSendEmail}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-rose-600" />
              Send This File to Email
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={sendAsZip}
                onChange={(e) => setSendAsZip(e.target.checked)}
                className="accent-rose-600"
              />
              <Archive className="w-3.5 h-3.5" />
              Send as .ZIP archive
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              placeholder="recipient@email.com"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <select
              value={emailTier}
              onChange={(e) => setEmailTier(e.target.value as DownloadTier)}
              className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="free-lite">Standard Quota</option>
              <option value="full-hd">Full HD</option>
              <option value="high-compression">Compressed</option>
            </select>
            <button
              type="submit"
              disabled={emailBusy}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              {emailBusy ? 'Sending…' : sendAsZip ? 'Email ZIP' : 'Email File'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Supports all Indian &amp; international checkout gateways when upgrading or purchasing single/multi-file credits.
          </p>
        </form>
      </div>
    </div>
  );
};
