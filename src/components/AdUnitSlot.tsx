import React, { useEffect, useRef } from 'react';
import { resolveSslUrl } from '../lib/ssl';
import type { AdPlacementId, SiteConfig } from '../types';

const AD_CLIENT_RE = /^ca-pub-\d{10,20}$/;
const AD_SLOT_RE = /^\d{6,20}$/;

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let adsScriptLoadedFor: string | null = null;
function ensureAdSenseScript(clientId: string) {
  if (typeof document === 'undefined') return;
  if (!AD_CLIENT_RE.test(clientId)) return;
  if (adsScriptLoadedFor === clientId) return;
  const existing = document.querySelector('script[data-yadvi-adsense="true"]');
  if (existing) {
    adsScriptLoadedFor = clientId;
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  script.setAttribute('data-yadvi-adsense', 'true');
  document.head.appendChild(script);
  adsScriptLoadedFor = clientId;
}

interface AdUnitSlotProps {
  siteConfig: SiteConfig;
  placement: AdPlacementId;
  className?: string;
}

function getSlotBounds(format: string, placement: AdPlacementId): {
  wrapperClass: string;
  maxHeightPx: number;
} {
  if (format === 'rectangle' || placement === 'sidebar_slot') {
    return {
      wrapperClass: 'w-full max-w-[300px] mx-auto h-[250px]',
      maxHeightPx: 250,
    };
  }
  if (format === 'horizontal' || placement === 'header_below' || placement === 'converter_top' || placement === 'footer_above') {
    return {
      wrapperClass: 'w-full max-w-5xl mx-auto h-[60px] sm:h-[90px]',
      maxHeightPx: 90,
    };
  }
  return {
    wrapperClass: 'w-full max-w-5xl mx-auto min-h-[90px] max-h-[250px]',
    maxHeightPx: 250,
  };
}

export const AdUnitSlot: React.FC<AdUnitSlotProps> = ({
  siteConfig,
  placement,
  className = '',
}) => {
  const insRef = useRef<HTMLModElement>(null);
  const slot = siteConfig.adSlots.find((s) => s.id === placement);

  const hasValidAdSense =
    siteConfig.adsenseEnabled &&
    Boolean(slot?.enabled) &&
    AD_CLIENT_RE.test(siteConfig.adsenseClientId || '') &&
    AD_SLOT_RE.test(slot?.slotId || '');

  useEffect(() => {
    if (!hasValidAdSense) return;
    ensureAdSenseScript(siteConfig.adsenseClientId);
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      w.adsbygoogle = w.adsbygoogle || [];
      w.adsbygoogle.push({});
    } catch {
      // Ignore ad blocker or double-push errors gracefully
    }
  }, [hasValidAdSense, siteConfig.adsenseClientId, slot?.slotId]);

  if (!slot || !slot.enabled) return null;

  // Safe promo / house banner fallback if configured without AdSense slot ID
  if (!hasValidAdSense) {
    if (slot.houseTitle && isSafeHttpUrl(slot.houseUrl)) {
      const resolvedHouseUrl = resolveSslUrl(slot.houseUrl, siteConfig);
      return (
        <div
          className={`w-full max-w-full min-w-0 shrink-0 clear-both overflow-hidden ${className}`}
          style={{ contain: 'layout style' }}
        >
          <a
            href={resolvedHouseUrl}
            target={resolvedHouseUrl.startsWith('http') ? '_blank' : undefined}
            rel={resolvedHouseUrl.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
            className="flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 px-4 py-2 text-center text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-rose-400 transition-colors truncate"
          >
            <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-2 shrink-0">Sponsored</span>
            <span className="truncate">{slot.houseTitle}</span>
          </a>
        </div>
      );
    }
    return null;
  }

  const bounds = getSlotBounds(slot.format, placement);

  return (
    <div
      className={`w-full max-w-full min-w-0 shrink-0 clear-both overflow-hidden text-center rounded-xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/70 dark:bg-slate-900/40 px-2 py-1.5 ${className}`}
      style={{ contain: 'layout style' }}
      data-ad-placement={placement}
      aria-label="Advertisement"
    >
      <div className="text-[9px] uppercase tracking-wider text-slate-400 mb-1 leading-none">
        Advertisement
      </div>
      <div className={`${bounds.wrapperClass} overflow-hidden flex items-center justify-center`}>
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{
            display: 'block',
            width: '100%',
            maxWidth: '100%',
            maxHeight: `${bounds.maxHeightPx}px`,
            overflow: 'hidden',
          }}
          data-ad-client={siteConfig.adsenseClientId}
          data-ad-slot={slot.slotId}
          data-ad-format={slot.format}
          data-full-width-responsive="false"
        />
      </div>
    </div>
  );
};

/**
 * Safely parses a pasted Google AdSense <ins>/<script> snippet to extract
 * only validated data-ad-client and data-ad-slot values (never executes or injects raw HTML).
 */
export function parseAdSenseSnippet(raw: string): { clientId?: string; slotId?: string } {
  const clientMatch = raw.match(/ca-pub-(\d{10,20})/i);
  const slotMatch = raw.match(/data-ad-slot\s*=\s*["']?(\d{6,20})["']?/i);
  return {
    clientId: clientMatch ? `ca-pub-${clientMatch[1]}` : undefined,
    slotId: slotMatch ? slotMatch[1] : undefined,
  };
}
