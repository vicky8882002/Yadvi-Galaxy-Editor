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
        <div className={`w-full ${className}`}>
          <a
            href={resolvedHouseUrl}
            target={resolvedHouseUrl.startsWith('http') ? '_blank' : undefined}
            rel={resolvedHouseUrl.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
            className="block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 px-4 py-2.5 text-center text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-rose-400 transition-colors"
          >
            <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-2">Sponsored</span>
            {slot.houseTitle}
          </a>
        </div>
      );
    }
    return null;
  }

  return (
    <div
      className={`w-full overflow-hidden text-center ${className}`}
      data-ad-placement={placement}
      aria-label="Advertisement"
    >
      <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
        Advertisement
      </div>
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={siteConfig.adsenseClientId}
        data-ad-slot={slot.slotId}
        data-ad-format={slot.format}
        data-full-width-responsive={slot.fullWidthResponsive ? 'true' : 'false'}
      />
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
