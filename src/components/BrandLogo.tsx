import React, { useEffect } from 'react';
import { loadGoogleFont } from '../data/googleFonts';
import type { SiteConfig } from '../types.ts';

export type LogoTextPosition = 'left' | 'right' | 'top' | 'bottom';

export interface BrandLogoProps {
  logoUrl?: string;
  logoImageEnabled?: boolean;
  brandName: string;
  brandFirst: string;
  brandAccent: string;
  accentColor?: SiteConfig['accentColor'];
  logoTextEnabled?: boolean;
  logoTextPosition?: LogoTextPosition;
  logoTextFirstColor?: string;
  logoTextAccentColor?: string;
  logoFontFamily?: string;
  logoFontSize?: number;
  logoFontWeight?: '500' | '600' | '700' | '800' | '900';
  logoTaglineEnabled?: boolean;
  logoTaglineText?: string;
  logoTaglineColor?: string;
  variant?: 'header' | 'mobile' | 'preview';
  forceLightText?: boolean;
}

const ACCENT_CLASS: Record<SiteConfig['accentColor'], string> = {
  indigo: 'text-indigo-600 dark:text-indigo-400',
  emerald: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  slate: 'text-slate-600 dark:text-slate-400',
  rose: 'text-rose-600 dark:text-rose-400',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  logoImageEnabled = true,
  brandName,
  brandFirst,
  brandAccent,
  accentColor = 'rose',
  logoTextEnabled = true,
  logoTextPosition = 'right',
  logoTextFirstColor = '',
  logoTextAccentColor = '',
  logoFontFamily = '',
  logoFontSize = 0,
  logoFontWeight = '700',
  logoTaglineEnabled = false,
  logoTaglineText = '',
  logoTaglineColor = '',
  variant = 'header',
  forceLightText = false,
}) => {
  const cleanFont = logoFontFamily?.trim() || '';

  useEffect(() => {
    if (cleanFont) {
      loadGoogleFont(cleanFont, Number(logoFontWeight || 700));
    }
  }, [cleanFont, logoFontWeight]);

  const hasLogo = Boolean(logoUrl && logoUrl.trim());
  const hasTextContent = Boolean((brandFirst || brandAccent || brandName).trim());
  const cleanTagline = logoTaglineText?.trim() || '';

  const showImage = hasLogo && logoImageEnabled !== false;
  const requestedShowText = hasTextContent && logoTextEnabled !== false;
  const showTagline = Boolean(logoTaglineEnabled && cleanTagline);
  // Guarantee at least one visible brand item so the header link never turns invisible
  const showText = requestedShowText || (!showImage && !showTagline && hasTextContent);

  const pos: LogoTextPosition =
    logoTextPosition === 'left' ||
    logoTextPosition === 'top' ||
    logoTextPosition === 'bottom'
      ? logoTextPosition
      : 'right';

  const isVertical = pos === 'top' || pos === 'bottom';
  const isReversed = pos === 'left' || pos === 'top';

  const rowClass = [
    'inline-flex items-center justify-center min-w-0',
    isVertical
      ? isReversed
        ? 'flex-col-reverse gap-0.5 leading-none'
        : 'flex-col gap-0.5 leading-none'
      : isReversed
      ? 'flex-row-reverse gap-2'
      : 'flex-row gap-2',
  ].join(' ');

  const imgClass =
    variant === 'mobile'
      ? isVertical || showTagline
        ? 'h-5 w-auto max-w-[96px] object-contain rounded'
        : 'h-6 w-auto max-w-[96px] object-contain rounded'
      : variant === 'preview'
      ? isVertical
        ? 'h-10 w-auto max-w-[160px] object-contain rounded'
        : 'h-9 w-auto max-w-[150px] object-contain rounded'
      : isVertical || showTagline
      ? 'h-6 w-auto max-w-[120px] object-contain rounded'
      : 'h-7 w-auto max-w-[130px] object-contain rounded';

  const textClass =
    variant === 'mobile'
      ? isVertical
        ? 'text-[11px] font-bold tracking-tight truncate max-w-[160px]'
        : 'text-base font-bold tracking-tight truncate'
      : variant === 'preview'
      ? isVertical
        ? 'text-sm font-bold tracking-tight whitespace-nowrap'
        : 'text-xl font-bold tracking-tight whitespace-nowrap'
      : isVertical
      ? 'text-[11px] font-bold tracking-tight whitespace-nowrap'
      : 'text-lg sm:text-xl font-bold tracking-tight whitespace-nowrap';

  const defaultFirstClass = forceLightText
    ? 'text-white'
    : 'text-slate-900 dark:text-slate-50';

  const accentClass = ACCENT_CLASS[accentColor] || ACCENT_CLASS.rose;

  const customTextStyle: React.CSSProperties = {};
  if (cleanFont) {
    customTextStyle.fontFamily = `"${cleanFont}", sans-serif`;
  }
  if (logoFontWeight) {
    customTextStyle.fontWeight = Number(logoFontWeight);
  }
  if (logoFontSize && logoFontSize > 0) {
    const px =
      variant === 'mobile'
        ? Math.max(12, Math.round(logoFontSize * 0.85))
        : logoFontSize;
    customTextStyle.fontSize = `${px}px`;
    customTextStyle.lineHeight = 1.1;
  }

  const taglineStyle: React.CSSProperties = {};
  if (cleanFont) {
    taglineStyle.fontFamily = `"${cleanFont}", sans-serif`;
  }
  if (logoTaglineColor) {
    taglineStyle.color = logoTaglineColor;
  }

  const defaultTaglineClass = forceLightText
    ? 'text-slate-300'
    : 'text-slate-500 dark:text-slate-400';

  return (
    <span
      className={`inline-flex flex-col min-w-0 ${
        isVertical || !showImage || !showText ? 'items-center text-center' : 'items-start'
      }`}
    >
      {(showImage || showText) && (
        <span className={rowClass}>
          {showImage && (
            <img
              src={logoUrl}
              alt={brandName || `${brandFirst} ${brandAccent}`.trim() || 'Logo'}
              className={imgClass}
            />
          )}
          {showText && (
            <span className={textClass} style={customTextStyle}>
              <span
                className={logoTextFirstColor ? undefined : defaultFirstClass}
                style={logoTextFirstColor ? { color: logoTextFirstColor } : undefined}
              >
                {brandFirst}
              </span>
              {brandFirst && brandAccent ? ' ' : ''}
              {brandAccent && (
                <span
                  className={logoTextAccentColor ? undefined : accentClass}
                  style={logoTextAccentColor ? { color: logoTextAccentColor } : undefined}
                >
                  {brandAccent}
                </span>
              )}
            </span>
          )}
        </span>
      )}
      {showTagline && (
        <span
          className={`mt-0.5 text-[10px] sm:text-[11px] font-medium tracking-wide leading-tight truncate max-w-[220px] ${
            logoTaglineColor ? '' : defaultTaglineClass
          }`}
          style={taglineStyle}
        >
          {cleanTagline}
        </span>
      )}
    </span>
  );
};
