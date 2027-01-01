import React from 'react';
import type { SiteConfig } from '../types.ts';

export type LogoTextPosition = 'left' | 'right' | 'top' | 'bottom';

export interface BrandLogoProps {
  logoUrl?: string;
  brandName: string;
  brandFirst: string;
  brandAccent: string;
  accentColor?: SiteConfig['accentColor'];
  logoTextEnabled?: boolean;
  logoTextPosition?: LogoTextPosition;
  logoTextFirstColor?: string;
  logoTextAccentColor?: string;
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
  brandName,
  brandFirst,
  brandAccent,
  accentColor = 'rose',
  logoTextEnabled = true,
  logoTextPosition = 'right',
  logoTextFirstColor = '',
  logoTextAccentColor = '',
  variant = 'header',
  forceLightText = false,
}) => {
  const hasLogo = Boolean(logoUrl && logoUrl.trim());
  const hasTextContent = Boolean((brandFirst || brandAccent || brandName).trim());
  // Keep text visible if no logo image is uploaded so the brand slot is never blank
  const showText = hasTextContent && (logoTextEnabled !== false || !hasLogo);
  const pos: LogoTextPosition =
    logoTextPosition === 'left' ||
    logoTextPosition === 'top' ||
    logoTextPosition === 'bottom'
      ? logoTextPosition
      : 'right';

  const isVertical = pos === 'top' || pos === 'bottom';
  const isReversed = pos === 'left' || pos === 'top';

  const containerClass = [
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
      ? isVertical
        ? 'h-5 w-auto max-w-[96px] object-contain rounded'
        : 'h-6 w-auto max-w-[96px] object-contain rounded'
      : variant === 'preview'
      ? isVertical
        ? 'h-10 w-auto max-w-[160px] object-contain rounded'
        : 'h-9 w-auto max-w-[150px] object-contain rounded'
      : isVertical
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

  return (
    <span className={containerClass}>
      {hasLogo && (
        <img
          src={logoUrl}
          alt={brandName || `${brandFirst} ${brandAccent}`.trim() || 'Logo'}
          className={imgClass}
        />
      )}
      {showText && (
        <span className={textClass}>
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
  );
};
