import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Check,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  Palette,
  RotateCcw,
} from 'lucide-react';
import samplePortraitUrl from '../assets/images/resume_sample_portrait_1798653082183.jpg';
import {
  DEFAULT_RESUME_DATA,
  RESUME_COLOR_PALETTES,
  RESUME_FORMATS,
  RESUME_FORMAT_CATEGORIES,
  applyCustomAccentToStyle,
  applyPaletteToStyle,
  buildDefaultLayoutForType,
  buildStyleFromFormat,
  isSingleColumnLayout,
} from '../data/resumeFormats';
import { ResumeCanvas } from './ResumeCanvas';
import type {
  ResumeColorPalette,
  ResumeData,
  ResumeFormatCategory,
  ResumeFormatSpec,
  ResumeStyleOptions,
} from '../types/resume';

interface ResumeFormatGalleryProps {
  activeFormatId: string;
  userData?: ResumeData;
  photoEnabled?: boolean;
  activeColor?: string;
  onSelectFormat: (
    format: ResumeFormatSpec,
    overridePalette?: ResumeColorPalette | null,
    overrideCustomHex?: string | null
  ) => void;
  onQuickColorChange?: (palette: ResumeColorPalette | null, customHex?: string | null) => void;
}

const SAMPLE_PREVIEW_DATA: ResumeData = {
  ...DEFAULT_RESUME_DATA,
  basics: {
    ...DEFAULT_RESUME_DATA.basics,
    photoDataUrl: samplePortraitUrl,
  },
};

type LayoutGroupFilter =
  | 'all'
  | 'photo'
  | 'single'
  | 'sidebar'
  | 'bento'
  | 'creative'
  | 'editorial'
  | 'timeline';

function matchesGroup(fmt: ResumeFormatSpec, group: LayoutGroupFilter): boolean {
  if (group === 'all') return true;
  if (group === 'photo') return Boolean(fmt.defaultShowPhoto);
  if (group === 'single') return isSingleColumnLayout(fmt.layoutType);
  if (group === 'sidebar') {
    return (
      fmt.layoutType === 'sidebar-left' ||
      fmt.layoutType === 'sidebar-right' ||
      fmt.layoutType === 'double-sidebar' ||
      fmt.layoutType === 'split-header' ||
      fmt.layoutType === 'minimal-two-col' ||
      fmt.layoutType === 'sidebar-card-left' ||
      fmt.layoutType === 'sidebar-stripe-edge' ||
      fmt.layoutType === 'overlap-name-rail' ||
      fmt.layoutType === 'right-accent-card' ||
      fmt.layoutType === 'corner-triangle' ||
      fmt.layoutType === 'hero-name-left-rail' ||
      fmt.layoutType === 'split-summary-ribbon' ||
      fmt.layoutType === 'navy-rail-split-band' ||
      fmt.layoutType === 'circled-badge-timeline' ||
      fmt.layoutType === 'timeline-dot-rail' ||
      fmt.layoutType === 'hatched-dark-sidebar' ||
      fmt.layoutType === 'navy-timeline-sidebar' ||
      fmt.layoutType === 'yellow-star-sidebar' ||
      fmt.layoutType === 'sky-ring-right-rail' ||
      fmt.layoutType === 'amber-corner-charcoal' ||
      fmt.layoutType === 'emerald-pixel-sidebar' ||
      fmt.layoutType === 'emerald-pill-sidebar' ||
      fmt.layoutType === 'pastel-blob-clean' ||
      fmt.layoutType === 'diamond-star-clean' ||
      fmt.layoutType === 'navy-diagonal-edge'
    );
  }
  if (group === 'bento') {
    return (
      fmt.layoutType === 'bento' ||
      fmt.layoutType === 'cards' ||
      fmt.layoutType === 'floating-header-card' ||
      fmt.layoutType === 'dark-pill-hero'
    );
  }
  if (group === 'creative') {
    return (
      fmt.layoutType === 'diagonal-left' ||
      fmt.layoutType === 'diagonal-header' ||
      fmt.layoutType === 'vertical-name' ||
      fmt.layoutType === 'ribbon-banner' ||
      fmt.layoutType === 'polaroid-frame' ||
      fmt.layoutType === 'infographic' ||
      fmt.layoutType === 'two-band' ||
      fmt.layoutType === 'color-block-top' ||
      fmt.layoutType === 'arch-header' ||
      fmt.layoutType === 'corner-triangle' ||
      fmt.layoutType === 'pill-header-strip' ||
      fmt.layoutType === 'overlap-name-rail' ||
      fmt.layoutType === 'hatched-dark-sidebar' ||
      fmt.layoutType === 'yellow-star-sidebar' ||
      fmt.layoutType === 'sky-ring-right-rail' ||
      fmt.layoutType === 'amber-corner-charcoal' ||
      fmt.layoutType === 'orange-radial-skills' ||
      fmt.layoutType === 'emerald-pixel-sidebar' ||
      fmt.layoutType === 'wave-starburst-header' ||
      fmt.layoutType === 'pastel-blob-clean' ||
      fmt.layoutType === 'navy-diagonal-edge'
    );
  }
  if (group === 'editorial') {
    return (
      fmt.layoutType === 'magazine' ||
      fmt.layoutType === 'monogram' ||
      fmt.layoutType === 'bracket-header' ||
      fmt.layoutType === 'swiss-grid' ||
      fmt.layoutType === 'date-left-column' ||
      fmt.layoutType === 'centered-split-bar' ||
      fmt.layoutType === 'boxed-grid' ||
      fmt.layoutType === 'numbered-editorial' ||
      fmt.layoutType === 'newspaper-two-col' ||
      fmt.layoutType === 'classic-academic' ||
      fmt.layoutType === 'top-photo-table' ||
      fmt.layoutType === 'swiss-label-pills' ||
      fmt.layoutType === 'diamond-star-clean'
    );
  }
  if (group === 'timeline') {
    return (
      fmt.layoutType === 'timeline' ||
      fmt.layoutType === 'stepped-blocks' ||
      fmt.layoutType === 'date-left-column' ||
      fmt.layoutType === 'numbered-editorial' ||
      fmt.layoutType === 'classic-academic' ||
      fmt.layoutType === 'circled-badge-timeline' ||
      fmt.layoutType === 'timeline-dot-rail' ||
      fmt.layoutType === 'navy-timeline-sidebar'
    );
  }
  return true;
}

function resolvePreviewStyle(
  fmt: ResumeFormatSpec,
  overridePalette: ResumeColorPalette | null,
  overrideCustomHex: string | null
): ResumeStyleOptions {
  let st = buildStyleFromFormat(fmt);
  if (overridePalette) {
    st = applyPaletteToStyle(st, overridePalette);
  } else if (overrideCustomHex) {
    st = applyCustomAccentToStyle(st, overrideCustomHex);
  }
  return st;
}

interface MiniResumePreviewProps {
  fmt: ResumeFormatSpec;
  previewData: ResumeData;
  forceShowPhoto?: boolean;
  overridePalette: ResumeColorPalette | null;
  overrideCustomHex: string | null;
  cardWidth: number;
}

const MiniResumePreview: React.FC<MiniResumePreviewProps> = React.memo(
  ({ fmt, previewData, forceShowPhoto, overridePalette, overrideCustomHex, cardWidth }) => {
    const style = useMemo(() => {
      const base = resolvePreviewStyle(fmt, overridePalette, overrideCustomHex);
      return forceShowPhoto === undefined ? base : { ...base, showPhoto: forceShowPhoto };
    }, [fmt, forceShowPhoto, overridePalette, overrideCustomHex]);
    const layout = useMemo(() => buildDefaultLayoutForType(fmt.layoutType), [fmt.layoutType]);
    const zoom = Math.max(0.12, Math.min(0.45, cardWidth / 794));

    return (
      <div
        className="aspect-[210/297] w-full bg-white rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 relative"
        style={{ contain: 'layout style paint' }}
      >
        <ResumeCanvas
          data={previewData}
          layout={layout}
          style={style}
          zoom={zoom}
          previewOnly
        />
      </div>
    );
  }
);
MiniResumePreview.displayName = 'MiniResumePreview';

export const ResumeFormatGallery: React.FC<ResumeFormatGalleryProps> = ({
  activeFormatId,
  userData,
  photoEnabled,
  onSelectFormat,
  onQuickColorChange,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ResumeFormatCategory>('All');
  const [layoutFilter, setLayoutFilter] = useState<LayoutGroupFilter>('all');
  const [useMyData, setUseMyData] = useState(false);

  const [selectedPaletteId, setSelectedPaletteId] = useState<string | null>(null);
  const [customHex, setCustomHex] = useState<string | null>(null);
  const [previewFormat, setPreviewFormat] = useState<ResumeFormatSpec | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);
  const [cardWidth, setCardWidth] = useState<number>(170);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const firstCard = el.querySelector<HTMLElement>('[data-resume-preview-slot]');
      if (firstCard && firstCard.clientWidth > 20) {
        setCardWidth(firstCard.clientWidth);
      } else if (el.clientWidth > 40) {
        const cols = window.innerWidth >= 1024 ? 2 : window.innerWidth >= 640 ? 3 : 2;
        setCardWidth(Math.floor((el.clientWidth - (cols - 1) * 10 - cols * 16) / cols));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activePalette = useMemo(
    () =>
      selectedPaletteId
        ? RESUME_COLOR_PALETTES.find((p) => p.id === selectedPaletteId) || null
        : null,
    [selectedPaletteId]
  );

  const previewData = useMemo<ResumeData>(() => {
    if (!useMyData || !userData) return SAMPLE_PREVIEW_DATA;
    // Honest preview: never inject stock headshot when user has not uploaded one.
    return userData;
  }, [useMyData, userData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESUME_FORMATS.filter((fmt) => {
      if (category !== 'All' && fmt.category !== category) return false;
      if (!matchesGroup(fmt, layoutFilter)) return false;
      if (!q) return true;
      return (
        fmt.name.toLowerCase().includes(q) ||
        String(fmt.archetypeTag || '').toLowerCase().includes(q) ||
        fmt.category.toLowerCase().includes(q) ||
        fmt.description.toLowerCase().includes(q) ||
        String(fmt.recommendedPhotoShape || '').toLowerCase().includes(q) ||
        String(fmt.index).includes(q)
      );
    });
  }, [query, category, layoutFilter]);

  useEffect(() => {
    if (!previewFormat) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewFormat(null);
      if (e.key === 'ArrowRight') {
        const idx = filtered.findIndex((f) => f.id === previewFormat.id);
        if (idx >= 0 && idx < filtered.length - 1) setPreviewFormat(filtered[idx + 1]);
      }
      if (e.key === 'ArrowLeft') {
        const idx = filtered.findIndex((f) => f.id === previewFormat.id);
        if (idx > 0) setPreviewFormat(filtered[idx - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewFormat, filtered]);

  const handlePalettePick = (pal: ResumeColorPalette | null) => {
    setSelectedPaletteId(pal ? pal.id : null);
    setCustomHex(null);
    onQuickColorChange?.(pal, null);
  };

  const handleCustomHexPick = (hex: string) => {
    setSelectedPaletteId(null);
    setCustomHex(hex);
    onQuickColorChange?.(null, hex);
  };

  const previewIndex = previewFormat
    ? filtered.findIndex((f) => f.id === previewFormat.id)
    : -1;

  return (
    <div className="space-y-3">
      {/* Live Color Switcher for EVERY Unique Layout */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 dark:text-slate-100">
            <Palette className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span>Color Theme (All Layouts)</span>
          </div>
          {(selectedPaletteId || customHex) && (
            <button
              type="button"
              onClick={() => handlePalettePick(null)}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="Reset each preview to its original color"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              Original
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {RESUME_COLOR_PALETTES.slice(0, 12).map((pal) => {
            const active = selectedPaletteId === pal.id;
            return (
              <button
                key={pal.id}
                type="button"
                onClick={() => handlePalettePick(pal)}
                title={`Preview & apply ${pal.name}`}
                aria-label={`Apply ${pal.name} color`}
                className={`w-6 h-6 rounded-full shrink-0 border-2 transition-transform cursor-pointer ${
                  active
                    ? 'scale-110 border-rose-500 ring-2 ring-rose-500/25'
                    : 'border-white dark:border-slate-700 hover:scale-105'
                }`}
                style={{ backgroundColor: pal.primaryColor }}
              />
            );
          })}
          <label
            className="w-6 h-6 rounded-full shrink-0 border border-dashed border-slate-400 dark:border-slate-500 flex items-center justify-center cursor-pointer text-[9px] font-bold text-slate-600 dark:text-slate-300 overflow-hidden relative"
            title="Pick any custom hex color"
          >
            <input
              type="color"
              value={customHex || activePalette?.primaryColor || '#1E3A8A'}
              onChange={(e) => handleCustomHexPick(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            +
          </label>
        </div>
      </div>

      {/* Search + Sample / My Data Toggle */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${RESUME_FORMATS.length} unique layouts`}
            className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
        </div>
        {userData && (
          <div className="flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setUseMyData(false)}
              className={`px-2 py-1.5 text-[10px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                !useMyData
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sample
            </button>
            <button
              type="button"
              onClick={() => setUseMyData(true)}
              className={`px-2 py-1.5 text-[10px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                useMyData
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              My Info
            </button>
          </div>
        )}
      </div>

      {/* Structural Layout Group Filter */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'bento', label: 'Bento & Cards' },
            { id: 'creative', label: 'Diagonal & Creative' },
            { id: 'timeline', label: 'Timeline' },
            { id: 'editorial', label: 'Editorial' },
            { id: 'sidebar', label: 'Sidebars' },
            { id: 'single', label: 'Single ATS' },
            { id: 'photo', label: 'Photo' },
          ] as const
        ).map((lf) => (
          <button
            key={lf.id}
            type="button"
            onClick={() => setLayoutFilter(lf.id)}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              layoutFilter === lf.id
                ? 'bg-rose-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {lf.label}
          </button>
        ))}
      </div>

      {/* Category Filter */}
      <div className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCategory('All')}
          className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
            category === 'All'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          All ({RESUME_FORMATS.length})
        </button>
        {RESUME_FORMAT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
        {filtered.length} unique layout{filtered.length === 1 ? '' : 's'} ·{' '}
        {useMyData
          ? photoEnabled === false || !userData?.basics.photoDataUrl
            ? 'Profile photo disabled — hidden cleanly'
            : 'Showing your active resume photo'
          : 'Demo headshot shown · Replace or untick anytime'}
      </div>

      {/* Live Preview Image Grid */}
      <div ref={gridRef} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5 pb-6">
        {filtered.map((fmt) => {
          const active = fmt.id === activeFormatId;
          return (
            <div
              key={fmt.id}
              className={`group rounded-xl border p-2 transition-colors flex flex-col ${
                active
                  ? 'border-rose-600 bg-rose-50/50 dark:bg-rose-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div
                data-resume-preview-slot
                onClick={() => onSelectFormat(fmt, activePalette, customHex)}
                className="relative cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectFormat(fmt, activePalette, customHex);
                  }
                }}
              >
                <MiniResumePreview
                  fmt={fmt}
                  previewData={previewData}
                  forceShowPhoto={useMyData ? Boolean(photoEnabled !== false && userData?.basics.photoDataUrl) : undefined}
                  overridePalette={activePalette}
                  overrideCustomHex={customHex}
                  cardWidth={cardWidth}
                />

                {/* Preview Expand Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewFormat(fmt);
                  }}
                  className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/85 hover:bg-slate-900 text-white text-[10px] font-semibold shadow-sm transition-opacity opacity-95 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100 cursor-pointer"
                  aria-label={`Preview ${fmt.name}`}
                  title="Open full-size resume preview"
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview</span>
                </button>

                {active && (
                  <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm">
                    <Check className="w-3 h-3" />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectFormat(fmt, activePalette, customHex)}
                className="mt-2 px-0.5 text-left cursor-pointer"
              >
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {fmt.name}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                  {fmt.archetypeTag || fmt.category} · {fmt.atsScore}% ATS
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Full-Size Live Resume Preview Modal */}
      {previewFormat && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
          onClick={() => setPreviewFormat(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewFormat.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                  {previewFormat.archetypeTag || previewFormat.category} · {previewFormat.category} · {previewFormat.atsScore}% ATS
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={previewIndex <= 0}
                  onClick={() => previewIndex > 0 && setPreviewFormat(filtered[previewIndex - 1])}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  aria-label="Previous layout"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={previewIndex < 0 || previewIndex >= filtered.length - 1}
                  onClick={() =>
                    previewIndex >= 0 &&
                    previewIndex < filtered.length - 1 &&
                    setPreviewFormat(filtered[previewIndex + 1])
                  }
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                  aria-label="Next layout"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewFormat(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>
            </div>

            {/* Live Color Switcher inside Modal */}
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mr-1">
                  Color:
                </span>
                {RESUME_COLOR_PALETTES.slice(0, 12).map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => handlePalettePick(pal)}
                    title={pal.name}
                    className={`w-5 h-5 rounded-full border-2 shrink-0 cursor-pointer ${
                      selectedPaletteId === pal.id
                        ? 'scale-110 border-rose-500 ring-2 ring-rose-500/25'
                        : 'border-white dark:border-slate-700'
                    }`}
                    style={{ backgroundColor: pal.primaryColor }}
                  />
                ))}
                <label
                  className="w-5 h-5 rounded-full shrink-0 border border-dashed border-slate-400 flex items-center justify-center text-[9px] font-bold cursor-pointer relative overflow-hidden"
                  title="Custom hex color"
                >
                  <input
                    type="color"
                    value={customHex || activePalette?.primaryColor || previewFormat.primaryColor}
                    onChange={(e) => handleCustomHexPick(e.target.value)}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  +
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectFormat(previewFormat, activePalette, customHex);
                  setPreviewFormat(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Use This Layout
              </button>
            </div>

            {/* Full-Size Sheet Scroll Area */}
            <div className="flex-1 overflow-auto p-3 sm:p-6 flex justify-center bg-slate-200/80 dark:bg-slate-950">
              <div
                className="shadow-xl rounded-sm overflow-hidden bg-white shrink-0"
                style={{
                  width: typeof window !== 'undefined' && window.innerWidth < 680 ? '340px' : '640px',
                  height:
                    typeof window !== 'undefined' && window.innerWidth < 680
                      ? `${Math.round(340 * (1123 / 794))}px`
                      : `${Math.round(640 * (1123 / 794))}px`,
                }}
              >
                <ResumeCanvas
                  data={previewData}
                  layout={buildDefaultLayoutForType(previewFormat.layoutType)}
                  style={
                    useMyData
                      ? {
                          ...resolvePreviewStyle(previewFormat, activePalette, customHex),
                          showPhoto: Boolean(photoEnabled !== false && userData?.basics.photoDataUrl),
                        }
                      : resolvePreviewStyle(previewFormat, activePalette, customHex)
                  }
                  zoom={typeof window !== 'undefined' && window.innerWidth < 680 ? 340 / 794 : 640 / 794}
                  previewOnly
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
