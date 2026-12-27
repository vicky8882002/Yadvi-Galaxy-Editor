import React, { useEffect, useState } from 'react';
import { X, Copy, Check, ArrowRight, Sparkles } from 'lucide-react';
import { getPopupDesignById } from '../data/popupDesigns';
import type { AppTab, PopupBoxConfig } from '../types';

interface PopupBoxModalProps {
  config: PopupBoxConfig;
  currentTab?: AppTab;
  previewMode?: boolean;
  onClosePreview?: () => void;
  onNavigateUrl?: (url: string) => void;
}

const SESSION_KEY = 'yadvi-popup-seen-session';
const DAILY_KEY = 'yadvi-popup-seen-day';

function hasAlreadySeen(freq: PopupBoxConfig['frequency']): boolean {
  if (freq === 'always') return false;
  try {
    if (freq === 'once_per_session') {
      return sessionStorage.getItem(SESSION_KEY) === '1';
    }
    if (freq === 'once_per_day') {
      const today = new Date().toISOString().slice(0, 10);
      return localStorage.getItem(DAILY_KEY) === today;
    }
  } catch {
    return false;
  }
  return false;
}

function markSeen(freq: PopupBoxConfig['frequency']): void {
  try {
    if (freq === 'once_per_session') {
      sessionStorage.setItem(SESSION_KEY, '1');
    } else if (freq === 'once_per_day') {
      localStorage.setItem(DAILY_KEY, new Date().toISOString().slice(0, 10));
    }
  } catch {
    // ignore storage errors
  }
}

export const PopupBoxModal: React.FC<PopupBoxModalProps> = ({
  config,
  currentTab = 'home',
  previewMode = false,
  onClosePreview,
  onNavigateUrl,
}) => {
  const [visible, setVisible] = useState(previewMode);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (previewMode) {
      setVisible(true);
      return;
    }
    if (!config.enabled) {
      setVisible(false);
      return;
    }
    if (currentTab === 'admin' || currentTab === 'auth') {
      setVisible(false);
      return;
    }
    if (config.targetPages === 'home_only' && currentTab !== 'home') {
      setVisible(false);
      return;
    }
    if (config.targetPages === 'store_only' && currentTab !== 'store' && currentTab !== 'pricing') {
      setVisible(false);
      return;
    }
    if (hasAlreadySeen(config.frequency)) {
      return;
    }

    const reveal = () => {
      markSeen(config.frequency);
      setVisible(true);
    };

    if (config.trigger === 'on_load') {
      reveal();
      return;
    }

    if (config.trigger === 'delay') {
      const ms = Math.max(0, config.delaySeconds || 0) * 1000;
      const t = window.setTimeout(reveal, ms);
      return () => window.clearTimeout(t);
    }

    if (config.trigger === 'exit_intent') {
      const onMouseLeave = (e: MouseEvent) => {
        if (e.clientY <= 10) {
          reveal();
          document.removeEventListener('mouseleave', onMouseLeave);
        }
      };
      document.addEventListener('mouseleave', onMouseLeave);
      return () => document.removeEventListener('mouseleave', onMouseLeave);
    }

    if (config.trigger === 'scroll') {
      const onScroll = () => {
        const doc = document.documentElement;
        const pct = (doc.scrollTop + window.innerHeight) / Math.max(1, doc.scrollHeight);
        if (pct >= 0.45) {
          reveal();
          window.removeEventListener('scroll', onScroll);
        }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => window.removeEventListener('scroll', onScroll);
    }
  }, [
    previewMode,
    config.enabled,
    config.trigger,
    config.delaySeconds,
    config.frequency,
    config.targetPages,
    currentTab,
  ]);

  if (!visible) return null;

  const design = getPopupDesignById(config.designId);
  const primary = config.customPrimaryColor || design.primaryColor;
  const cardBg = config.customBgColor || design.cardBg;
  const textColor = config.customTextColor || design.textColor;
  const mutedColor = design.mutedColor;
  const borderColor = design.borderColor;
  const fontClass =
    design.fontStyle === 'serif'
      ? 'font-serif'
      : design.fontStyle === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const shadowClass =
    design.shadow === 'bold'
      ? 'shadow-2xl'
      : design.shadow === 'glow'
        ? 'shadow-[0_20px_60px_-15px_rgba(99,102,241,0.45)]'
        : design.shadow === 'flat'
          ? 'shadow-none'
          : 'shadow-xl';

  const handleClose = () => {
    setVisible(false);
    onClosePreview?.();
  };

  const handleCopyCoupon = async () => {
    if (!config.couponCode) return;
    try {
      await navigator.clipboard.writeText(config.couponCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCtaClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!config.primaryCtaUrl) return;
    if (previewMode) {
      e.preventDefault();
      handleClose();
      return;
    }
    if (config.primaryCtaUrl.startsWith('/') && onNavigateUrl) {
      e.preventDefault();
      onNavigateUrl(config.primaryCtaUrl);
      handleClose();
    } else {
      handleClose();
    }
  };

  const isTopBanner = design.layout === 'top-banner';
  const isCorner =
    design.layout === 'bottom-right' ||
    design.layout === 'bottom-left' ||
    design.layout === 'compact-toast';
  const isSplit = design.layout === 'split-left' || design.layout === 'split-right';
  const isRibbon = design.layout === 'ribbon-modal';

  const wrapperClass = isTopBanner
    ? 'fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[min(94vw,860px)]'
    : design.layout === 'bottom-left'
      ? 'fixed bottom-5 left-5 z-[120] w-[min(92vw,390px)]'
      : design.layout === 'bottom-right' || design.layout === 'compact-toast'
        ? 'fixed bottom-5 right-5 z-[120] w-[min(92vw,390px)]'
        : 'fixed inset-0 z-[120] flex items-center justify-center p-4';

  const showBackdropOverlay = !isCorner && !isTopBanner && config.showBackdrop;

  const cardStyle: React.CSSProperties = {
    backgroundColor: cardBg,
    color: textColor,
    borderColor,
    borderWidth: `${design.borderWidth}px`,
    borderStyle: design.dashedBorder ? 'dashed' : 'solid',
    borderRadius: `${design.radius}px`,
  };

  const contentInner = (
    <div className={isTopBanner ? 'flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5' : 'p-6 sm:p-7 space-y-4'}>
      <div className={isTopBanner ? 'flex items-center gap-3 min-w-0' : 'space-y-2.5'}>
        {config.badgeText && (
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0"
            style={{ backgroundColor: `${primary}20`, color: primary }}
          >
            <Sparkles className="w-3 h-3" />
            {config.badgeText}
          </span>
        )}
        <div className="min-w-0">
          <h3 className={isTopBanner ? 'text-sm font-bold leading-snug' : 'text-xl font-bold tracking-tight leading-snug'}>
            {config.title}
          </h3>
          {config.body && (
            <p
              className={isTopBanner ? 'text-xs mt-0.5 line-clamp-2' : 'text-sm leading-relaxed mt-1.5'}
              style={{ color: mutedColor }}
            >
              {config.body}
            </p>
          )}
        </div>
      </div>

      {config.couponCode && !isTopBanner && (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border border-dashed px-3.5 py-2.5"
          style={{ borderColor: primary, backgroundColor: design.accentBg }}
        >
          <span className="font-mono text-sm font-bold tracking-wider">{config.couponCode}</span>
          <button
            type="button"
            onClick={handleCopyCoupon}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: primary, color: design.buttonText }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}

      <div className={isTopBanner ? 'flex items-center gap-2 shrink-0' : 'flex flex-wrap items-center gap-2.5 pt-1'}>
        {config.primaryCtaLabel && (
          <a
            href={config.primaryCtaUrl || '#'}
            onClick={handleCtaClick}
            target={config.primaryCtaUrl?.startsWith('http') ? '_blank' : undefined}
            rel={config.primaryCtaUrl?.startsWith('http') ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-transform hover:scale-[1.02]"
            style={{ backgroundColor: primary, color: design.buttonText }}
          >
            <span>{config.primaryCtaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        )}
        {config.dismissLabel && (
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium opacity-75 hover:opacity-100 cursor-pointer"
            style={{ color: mutedColor }}
          >
            {config.dismissLabel}
          </button>
        )}
      </div>
    </div>
  );

  const cardNode = (
    <div
      role="dialog"
      aria-modal={!isCorner && !isTopBanner}
      aria-label={config.title}
      className={`relative overflow-hidden backdrop-blur-md ${fontClass} ${shadowClass} ${
        isTopBanner
          ? 'w-full'
          : isSplit
            ? 'w-full max-w-2xl grid grid-cols-1 md:grid-cols-2'
            : isCorner
              ? 'w-full'
              : 'w-full max-w-md'
      }`}
      style={cardStyle}
    >
      {design.hasAccentStripe && !isRibbon && (
        <div
          className="h-1.5 w-full"
          style={{ background: `linear-gradient(90deg, ${primary}, ${design.secondaryColor})` }}
        />
      )}
      {isRibbon && (
        <div
          className="px-5 py-2 text-[11px] font-bold uppercase tracking-widest flex items-center justify-between"
          style={{ background: `linear-gradient(90deg, ${primary}, ${design.secondaryColor})`, color: design.buttonText }}
        >
          <span>{config.badgeText || design.category}</span>
          <span className="opacity-80">{design.name}</span>
        </div>
      )}

      <button
        type="button"
        onClick={handleClose}
        aria-label="Close popup"
        className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full flex items-center justify-center bg-black/10 hover:bg-black/20 transition-colors cursor-pointer"
        style={{ color: textColor }}
      >
        <X className="w-4 h-4" />
      </button>

      {isSplit ? (
        <>
          <div
            className={`min-h-[170px] flex items-center justify-center p-6 ${
              design.layout === 'split-right' ? 'md:order-2' : ''
            }`}
            style={{
              background: config.imageUrl
                ? undefined
                : `linear-gradient(135deg, ${primary}, ${design.secondaryColor})`,
            }}
          >
            {config.imageUrl ? (
              <img
                src={config.imageUrl}
                alt={config.title}
                className="w-full h-full object-cover rounded-lg max-h-64"
              />
            ) : (
              <div className="text-center space-y-2" style={{ color: design.buttonText }}>
                <Sparkles className="w-10 h-10 mx-auto opacity-90" />
                <div className="text-lg font-bold tracking-tight">{config.badgeText || design.category}</div>
                {config.couponCode && (
                  <div className="font-mono text-xs bg-white/20 px-3 py-1 rounded-full inline-block">
                    {config.couponCode}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className={design.layout === 'split-right' ? 'md:order-1' : ''}>{contentInner}</div>
        </>
      ) : (
        <>
          {config.imageUrl && !isTopBanner && (
            <div className="w-full h-40 overflow-hidden bg-slate-100">
              <img src={config.imageUrl} alt={config.title} className="w-full h-full object-cover" />
            </div>
          )}
          {contentInner}
        </>
      )}
    </div>
  );

  return (
    <div className={wrapperClass}>
      {showBackdropOverlay && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={handleClose}
          aria-hidden="true"
        />
      )}
      <div className="relative z-10 w-full flex justify-center">{cardNode}</div>
    </div>
  );
};
