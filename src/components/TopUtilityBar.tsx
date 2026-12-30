import React from 'react';
import { ShoppingCart, Coins, Sparkles, Sun, Sunset, Moon } from 'lucide-react';
import type { CurrencyEntry, TopBarConfig } from '../types';
import type { ThemeMode } from './ThemeModeSwitcher';
import { GoogleTranslateWidget } from './GoogleTranslateWidget';

interface TopUtilityBarProps {
  config: TopBarConfig;
  currencies: CurrencyEntry[];
  activeCurrencyCode: string;
  onCurrencyChange: (code: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onNavigateUrl: (url: string) => void;
}

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'light', label: 'Light', title: 'Light mode', icon: Sun },
  { id: 'dim', label: 'Dim', title: 'Dim light mode', icon: Sunset },
  { id: 'dark', label: 'Dark', title: 'Dark mode', icon: Moon },
];

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  config,
  currencies,
  activeCurrencyCode,
  onCurrencyChange,
  cartCount,
  onOpenCart,
  themeMode,
  onChangeTheme,
  onNavigateUrl,
}) => {
  if (!config.enabled) return null;

  const enabledCurrencies = currencies.filter((c) => c.enabled || c.code === activeCurrencyCode);
  const bg = config.bgColor || '#0f172a';
  const fg = config.textColor || '#ffffff';

  const handleBannerClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!config.linkUrl) return;
    if (config.linkUrl.startsWith('/')) {
      e.preventDefault();
      onNavigateUrl(config.linkUrl);
    }
  };

  return (
    <div
      className="w-full border-b border-white/10 text-[11px] sm:text-xs print:hidden"
      style={{ backgroundColor: bg, color: fg }}
    >
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 min-h-9 py-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        {/* Left: Editable Welcome / Offer / Notification note */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
          {config.linkUrl ? (
            <a
              href={config.linkUrl}
              onClick={handleBannerClick}
              target={config.linkUrl.startsWith('http') ? '_blank' : undefined}
              rel={config.linkUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="truncate font-medium hover:underline underline-offset-2"
            >
              {config.welcomeText}
            </a>
          ) : (
            <span className="truncate font-medium">{config.welcomeText}</span>
          )}
        </div>

        {/* Right: Google Translate, Currency Switcher, Cart, Light / Dim / Dark Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {config.showTranslator && (
            <div className="hidden md:flex items-center">
              <GoogleTranslateWidget compact textColor={fg} />
            </div>
          )}

          {config.showCurrencySwitcher && enabledCurrencies.length > 0 && (
            <label className="inline-flex items-center gap-1 cursor-pointer" title="Switch display currency">
              <Coins className="w-3.5 h-3.5 shrink-0 opacity-85 hidden sm:inline" />
              <select
                value={activeCurrencyCode}
                onChange={(e) => onCurrencyChange(e.target.value)}
                aria-label="Select currency"
                className="bg-white/10 border border-white/25 rounded-md px-1 sm:px-1.5 py-0.5 text-[10px] sm:text-[11px] font-medium outline-none cursor-pointer focus:ring-1 focus:ring-white/50"
                style={{ color: fg }}
              >
                {enabledCurrencies.map((c) => (
                  <option key={c.code} value={c.code} className="bg-slate-900 text-white">
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </label>
          )}

          {config.showCartButton && (
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/20 font-medium transition-colors cursor-pointer"
              aria-label={`Open shopping cart (${cartCount} items)`}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="ml-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center leading-none">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </button>
          )}

          <div
            role="group"
            aria-label="Display theme"
            className="inline-flex items-center rounded-md border border-white/25 bg-white/10 p-0.5 gap-0.5 shrink-0"
          >
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTheme(opt.id)}
                  title={opt.title}
                  aria-label={opt.title}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 rounded px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold leading-tight transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? opt.id === 'dim'
                        ? 'bg-amber-300 text-slate-950 shadow-xs'
                        : 'bg-white text-slate-950 shadow-xs'
                      : 'text-white/80 hover:text-white hover:bg-white/15'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
