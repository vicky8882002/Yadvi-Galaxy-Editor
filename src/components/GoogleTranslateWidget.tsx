import React, { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement?: new (
          options: {
            pageLanguage: string;
            layout?: number;
            autoDisplay?: boolean;
          },
          elementId: string
        ) => unknown;
      };
    };
  }
}

interface GoogleTranslateWidgetProps {
  compact?: boolean;
  textColor?: string;
}

const SCRIPT_ID = 'google-translate-script';

export const GoogleTranslateWidget: React.FC<GoogleTranslateWidgetProps> = ({
  compact = true,
  textColor,
}) => {
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  useEffect(() => {
    let cancelled = false;

    const initWidget = () => {
      if (cancelled) return;
      const el = document.getElementById('google_translate_element');
      if (!el) return;
      const TE = window.google?.translate?.TranslateElement;
      if (typeof TE !== 'function') {
        setStatus('fallback');
        return;
      }
      if (!el.hasChildNodes()) {
        try {
          new TE(
            {
              pageLanguage: 'en',
              autoDisplay: false,
            },
            'google_translate_element'
          );
          setStatus('ready');
        } catch {
          setStatus('fallback');
        }
      } else {
        setStatus('ready');
      }
    };

    if (window.google?.translate?.TranslateElement) {
      initWidget();
      return;
    }

    window.googleTranslateElementInit = () => {
      initWidget();
    };

    let fallbackTimer: number | undefined;
    let idleId: number | undefined;
    let deferTimer: number | undefined;

    const loadTranslateScript = () => {
      if (cancelled) return;
      const existing = document.getElementById(SCRIPT_ID);
      if (!existing) {
        const script = document.createElement('script');
        script.id = SCRIPT_ID;
        script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        script.onerror = () => {
          if (!cancelled) setStatus('fallback');
        };
        document.head.appendChild(script);
      }

      fallbackTimer = window.setTimeout(() => {
        if (!cancelled) {
          const el = document.getElementById('google_translate_element');
          if (!el || !el.querySelector('select')) {
            setStatus('fallback');
          } else {
            setStatus('ready');
          }
        }
      }, 3500);
    };

    const winWithIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof winWithIdle.requestIdleCallback === 'function') {
      idleId = winWithIdle.requestIdleCallback(loadTranslateScript, { timeout: 2500 });
    } else {
      deferTimer = window.setTimeout(loadTranslateScript, 1500);
    }

    return () => {
      cancelled = true;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (deferTimer !== undefined) window.clearTimeout(deferTimer);
      if (idleId !== undefined && typeof winWithIdle.cancelIdleCallback === 'function') {
        winWithIdle.cancelIdleCallback(idleId);
      }
    };
  }, []);

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'}`}
      style={textColor ? { color: textColor } : undefined}
      title="Translate page with Google Translate"
    >
      <Globe className="w-3.5 h-3.5 shrink-0 opacity-85" />
      <div
        id="google_translate_element"
        className="google-translate-slot [&_select]:bg-white/10 [&_select]:text-current [&_select]:border [&_select]:border-white/25 [&_select]:rounded-md [&_select]:px-1.5 [&_select]:py-0.5 [&_select]:text-[11px] [&_select]:outline-none [&_select]:cursor-pointer [&_.goog-te-gadget]:!text-[0px] [&_.goog-te-gadget]:!leading-none [&_.goog-te-gadget_span]:!hidden [&_.goog-logo-link]:!hidden [&_option]:bg-slate-900 [&_option]:text-white"
      />
      {status === 'fallback' && (
        <a
          href={`https://translate.google.com/translate?sl=auto&tl=en&u=${encodeURIComponent(
            typeof window !== 'undefined' ? window.location.href : 'https://example.com'
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] underline decoration-dotted hover:opacity-80 whitespace-nowrap"
        >
          Translate
        </a>
      )}
    </div>
  );
};
