import React, { useMemo, useState } from 'react';
import {
  Eye,
  Search,
  Sparkles,
  Check,
  RotateCcw,
  Megaphone,
  LayoutTemplate,
  Globe,
  Coins,
  ShoppingCart,
} from 'lucide-react';
import { POPUP_CATEGORIES, POPUP_DESIGNS, getPopupDesignById } from '../data/popupDesigns';
import type { PopupBoxConfig, PopupDesignCategory, TopBarConfig } from '../types';
import { PopupBoxModal } from './PopupBoxModal';

interface AdminPopupPanelProps {
  topBarConfig: TopBarConfig;
  popupConfig: PopupBoxConfig;
  onChangeTopBar: (next: TopBarConfig) => void;
  onChangePopup: (next: PopupBoxConfig) => void;
}

const PAGE_SIZE = 40;

export const AdminPopupPanel: React.FC<AdminPopupPanelProps> = ({
  topBarConfig,
  popupConfig,
  onChangeTopBar,
  onChangePopup,
}) => {
  const [subTab, setSubTab] = useState<'popup' | 'topbar'>('popup');
  const [category, setCategory] = useState<PopupDesignCategory | 'All'>('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);

  const selectedDesign = getPopupDesignById(popupConfig.designId);

  const filteredDesigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return POPUP_DESIGNS.filter((d) => {
      if (category !== 'All' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.layout.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const totalPages = Math.max(1, Math.ceil(filteredDesigns.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filteredDesigns.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const patchPopup = (patch: Partial<PopupBoxConfig>) => {
    onChangePopup({ ...popupConfig, ...patch });
  };

  const patchTopBar = (patch: Partial<TopBarConfig>) => {
    onChangeTopBar({ ...topBarConfig, ...patch });
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('popup')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
              subTab === 'popup'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Popup Box (200 Styles)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('topbar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
              subTab === 'topbar'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            Top Bar &amp; Welcome Note
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Remember to click <strong>Save Changes</strong> in the header after editing.
        </p>
      </div>

      {subTab === 'topbar' ? (
        <div className="space-y-5">
          {/* Live mini preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
            <div className="px-4 py-2 text-[11px] font-semibold text-slate-500 border-b border-slate-100 dark:border-slate-800">
              Live Top Bar Preview
            </div>
            <div
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                backgroundColor: topBarConfig.bgColor || '#0f172a',
                color: topBarConfig.textColor || '#ffffff',
                opacity: topBarConfig.enabled ? 1 : 0.45,
              }}
            >
              <span className="inline-flex items-center gap-1.5 font-medium truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {topBarConfig.welcomeText || 'Welcome note preview...'}
              </span>
              <div className="flex items-center gap-2 text-[11px] opacity-90">
                {topBarConfig.showTranslator && (
                  <span className="inline-flex items-center gap-1 rounded border border-white/25 px-1.5 py-0.5">
                    <Globe className="w-3 h-3" /> Translate
                  </span>
                )}
                {topBarConfig.showCurrencySwitcher && (
                  <span className="inline-flex items-center gap-1 rounded border border-white/25 px-1.5 py-0.5">
                    <Coins className="w-3 h-3" /> USD ($)
                  </span>
                )}
                {topBarConfig.showCartButton && (
                  <span className="inline-flex items-center gap-1 rounded border border-white/25 px-1.5 py-0.5">
                    <ShoppingCart className="w-3 h-3" /> Cart
                  </span>
                )}
                <span className="inline-flex items-center rounded bg-white/15 px-2 py-0.5 font-semibold">
                  Sign In
                </span>
              </div>
            </div>
          </div>

          {/* Top Bar Editor */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <label className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">Show Top Utility Bar</div>
                <div className="text-xs text-slate-500">
                  Appears above the main header with welcome note, Google Translate, currency switcher, cart &amp; sign in.
                </div>
              </div>
              <input
                type="checkbox"
                checked={topBarConfig.enabled}
                onChange={(e) => patchTopBar({ enabled: e.target.checked })}
                className="w-4 h-4 accent-rose-600"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Welcome / Offer / Notification Text
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={topBarConfig.welcomeText}
                  onChange={(e) => patchTopBar({ welcomeText: e.target.value })}
                  placeholder="e.g. Flash Sale: Get 40% off Pro Plans today with code PRO40!"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Optional Click Link URL
                </label>
                <input
                  type="text"
                  value={topBarConfig.linkUrl}
                  onChange={(e) => patchTopBar({ linkUrl: e.target.value })}
                  placeholder="/pricing or https://..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Background Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={topBarConfig.bgColor || '#0f172a'}
                      onChange={(e) => patchTopBar({ bgColor: e.target.value })}
                      className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={topBarConfig.bgColor}
                      onChange={(e) => patchTopBar({ bgColor: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Text Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={topBarConfig.textColor || '#ffffff'}
                      onChange={(e) => patchTopBar({ textColor: e.target.value })}
                      className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={topBarConfig.textColor}
                      onChange={(e) => patchTopBar({ textColor: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 cursor-pointer">
                <span className="font-medium">Google Translate</span>
                <input
                  type="checkbox"
                  checked={topBarConfig.showTranslator}
                  onChange={(e) => patchTopBar({ showTranslator: e.target.checked })}
                  className="w-4 h-4 accent-rose-600"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 cursor-pointer">
                <span className="font-medium">Currency Switcher</span>
                <input
                  type="checkbox"
                  checked={topBarConfig.showCurrencySwitcher}
                  onChange={(e) => patchTopBar({ showCurrencySwitcher: e.target.checked })}
                  className="w-4 h-4 accent-rose-600"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 cursor-pointer">
                <span className="font-medium">Cart Button</span>
                <input
                  type="checkbox"
                  checked={topBarConfig.showCartButton}
                  onChange={(e) => patchTopBar({ showCartButton: e.target.checked })}
                  className="w-4 h-4 accent-rose-600"
                />
              </label>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Enable + Preview Header */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={popupConfig.enabled}
                onChange={(e) => patchPopup({ enabled: e.target.checked })}
                className="w-4 h-4 accent-rose-600"
              />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Enable Site Popup Box
                </div>
                <div className="text-xs text-slate-500">
                  Active style: <span className="font-mono font-semibold">{selectedDesign.id}</span> ·{' '}
                  {selectedDesign.name} ({selectedDesign.category} / {selectedDesign.layout})
                </div>
              </div>
            </label>

            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Live Popup
            </button>
          </div>

          {/* Content & Rules Editor */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Popup Content &amp; Display Rules
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Badge Label</label>
                <input
                  type="text"
                  maxLength={48}
                  value={popupConfig.badgeText}
                  onChange={(e) => patchPopup({ badgeText: e.target.value })}
                  placeholder="Special Offer"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Coupon Code (optional)</label>
                <input
                  type="text"
                  maxLength={40}
                  value={popupConfig.couponCode}
                  onChange={(e) => patchPopup({ couponCode: e.target.value.toUpperCase() })}
                  placeholder="e.g. SAVE25"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Headline Title</label>
                <input
                  type="text"
                  maxLength={120}
                  value={popupConfig.title}
                  onChange={(e) => patchPopup({ title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Message Body</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={popupConfig.body}
                  onChange={(e) => patchPopup({ body: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Image URL (optional)</label>
                <input
                  type="url"
                  value={popupConfig.imageUrl}
                  onChange={(e) => patchPopup({ imageUrl: e.target.value })}
                  placeholder="https://example.com/banner.jpg"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Primary Button Label</label>
                <input
                  type="text"
                  maxLength={48}
                  value={popupConfig.primaryCtaLabel}
                  onChange={(e) => patchPopup({ primaryCtaLabel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Primary Button URL</label>
                <input
                  type="text"
                  value={popupConfig.primaryCtaUrl}
                  onChange={(e) => patchPopup({ primaryCtaUrl: e.target.value })}
                  placeholder="/pricing or https://..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Dismiss Button Text</label>
                <input
                  type="text"
                  maxLength={40}
                  value={popupConfig.dismissLabel}
                  onChange={(e) => patchPopup({ dismissLabel: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Trigger</label>
                <select
                  value={popupConfig.trigger}
                  onChange={(e) => patchPopup({ trigger: e.target.value as PopupBoxConfig['trigger'] })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="on_load">Immediately on load</option>
                  <option value="delay">After time delay</option>
                  <option value="scroll">On scroll (45% down)</option>
                  <option value="exit_intent">Exit intent (cursor leaves top)</option>
                </select>
              </div>

              {popupConfig.trigger === 'delay' && (
                <div className="space-y-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">Delay (seconds)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={popupConfig.delaySeconds}
                    onChange={(e) => patchPopup({ delaySeconds: Math.max(0, Math.min(120, Number(e.target.value) || 0)) })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Show Frequency</label>
                <select
                  value={popupConfig.frequency}
                  onChange={(e) => patchPopup({ frequency: e.target.value as PopupBoxConfig['frequency'] })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="once_per_session">Once per session</option>
                  <option value="once_per_day">Once per day</option>
                  <option value="always">Every page load</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">Target Pages</label>
                <select
                  value={popupConfig.targetPages}
                  onChange={(e) => patchPopup({ targetPages: e.target.value as PopupBoxConfig['targetPages'] })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="all">All public pages</option>
                  <option value="home_only">Home page only</option>
                  <option value="store_only">Pricing &amp; Store only</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2.5 cursor-pointer self-end">
                <span className="font-medium">Show Dim Backdrop</span>
                <input
                  type="checkbox"
                  checked={popupConfig.showBackdrop}
                  onChange={(e) => patchPopup({ showBackdrop: e.target.checked })}
                  className="w-4 h-4 accent-rose-600"
                />
              </label>
            </div>

            {/* Custom Color Overrides */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Custom Color Overrides:</span>
              <label className="inline-flex items-center gap-2">
                <span>Accent</span>
                <input
                  type="color"
                  value={popupConfig.customPrimaryColor || selectedDesign.primaryColor}
                  onChange={(e) => patchPopup({ customPrimaryColor: e.target.value })}
                  className="w-7 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <span>Card BG</span>
                <input
                  type="color"
                  value={
                    popupConfig.customBgColor ||
                    (selectedDesign.cardBg.startsWith('#') ? selectedDesign.cardBg : '#ffffff')
                  }
                  onChange={(e) => patchPopup({ customBgColor: e.target.value })}
                  className="w-7 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </label>
              <label className="inline-flex items-center gap-2">
                <span>Text</span>
                <input
                  type="color"
                  value={popupConfig.customTextColor || selectedDesign.textColor}
                  onChange={(e) => patchPopup({ customTextColor: e.target.value })}
                  className="w-7 h-7 rounded border border-slate-300 cursor-pointer"
                />
              </label>
              {(popupConfig.customPrimaryColor || popupConfig.customBgColor || popupConfig.customTextColor) && (
                <button
                  type="button"
                  onClick={() =>
                    patchPopup({
                      customPrimaryColor: undefined,
                      customBgColor: undefined,
                      customTextColor: undefined,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset Colors
                </button>
              )}
            </div>
          </div>

          {/* 200-Style Gallery */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Choose Popup Style ({POPUP_DESIGNS.length} Presets)
                </h3>
                <p className="text-xs text-slate-500">
                  Showing {pageItems.length} of {filteredDesigns.length} matching designs.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search style, layout, #id..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
            </div>

            {/* Category filter chips */}
            <div className="flex flex-wrap gap-1.5">
              {(['All', ...POPUP_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setPage(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors ${
                    category === cat
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Design Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {pageItems.map((d) => {
                const selected = popupConfig.designId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => patchPopup({ designId: d.id })}
                    className={`group text-left rounded-xl border p-2.5 transition-all cursor-pointer ${
                      selected
                        ? 'border-rose-600 ring-2 ring-rose-500/30 bg-rose-50/40 dark:bg-rose-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    {/* Mini visual preview swatch */}
                    <div
                      className="h-16 mb-2 overflow-hidden flex flex-col justify-between p-2 relative"
                      style={{
                        backgroundColor: d.cardBg,
                        borderColor: d.borderColor,
                        borderWidth: '1px',
                        borderStyle: d.dashedBorder ? 'dashed' : 'solid',
                        borderRadius: `${Math.min(10, d.radius)}px`,
                      }}
                    >
                      {d.hasAccentStripe && (
                        <div
                          className="absolute top-0 left-0 right-0 h-1"
                          style={{ background: `linear-gradient(90deg, ${d.primaryColor}, ${d.secondaryColor})` }}
                        />
                      )}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="text-[9px] font-mono px-1 rounded"
                          style={{ backgroundColor: `${d.primaryColor}22`, color: d.primaryColor }}
                        >
                          #{String(d.index).padStart(3, '0')}
                        </span>
                        {selected && (
                          <span className="w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        <div className="h-1.5 w-3/4 rounded-full" style={{ backgroundColor: d.textColor, opacity: 0.85 }} />
                        <div className="h-1 w-1/2 rounded-full" style={{ backgroundColor: d.mutedColor, opacity: 0.6 }} />
                      </div>
                      <div
                        className="h-2.5 w-10 rounded"
                        style={{ backgroundColor: d.primaryColor }}
                      />
                    </div>

                    <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {d.name}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {d.category} · {d.layout}
                    </div>
                  </button>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-slate-500">
                  Page {safePage + 1} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {previewOpen && (
        <PopupBoxModal
          config={popupConfig}
          previewMode
          onClosePreview={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
};
