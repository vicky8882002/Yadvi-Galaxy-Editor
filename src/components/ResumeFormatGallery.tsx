import React, { useMemo, useState } from 'react';
import { Search, Check, Camera } from 'lucide-react';
import {
  RESUME_FORMATS,
  RESUME_FORMAT_CATEGORIES,
} from '../data/resumeFormats';
import type { ResumeFormatCategory, ResumeFormatSpec } from '../types/resume';

interface ResumeFormatGalleryProps {
  activeFormatId: string;
  onSelectFormat: (format: ResumeFormatSpec) => void;
}

const FormatThumbnail: React.FC<{ fmt: ResumeFormatSpec }> = ({ fmt }) => {
  const isBanner = fmt.headerStyle === 'banner' || fmt.headerStyle === 'dark-header';
  const isLeft = fmt.layoutType === 'sidebar-left';
  const isRight = fmt.layoutType === 'sidebar-right';
  const isDarkRail = (() => {
    const clean = fmt.sidebarBg.replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 145;
  })();

  const photoDotRadius =
    fmt.recommendedPhotoShape === 'circle' || fmt.recommendedPhotoShape === 'oval'
      ? '9999px'
      : fmt.recommendedPhotoShape === 'arch'
        ? '9999px 9999px 2px 2px'
        : fmt.recommendedPhotoShape === 'rounded'
          ? '4px'
          : '1px';

  const MiniPhoto = ({ dark = false }: { dark?: boolean }) =>
    fmt.defaultShowPhoto ? (
      <div
        className="shrink-0"
        style={{
          width: fmt.recommendedPhotoShape === 'portrait' || fmt.recommendedPhotoShape === 'oval' ? '14px' : '16px',
          height: fmt.recommendedPhotoShape === 'portrait' || fmt.recommendedPhotoShape === 'oval' ? '18px' : '16px',
          borderRadius: photoDotRadius,
          clipPath:
            fmt.recommendedPhotoShape === 'hexagon'
              ? 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)'
              : undefined,
          backgroundColor: dark ? 'rgba(255,255,255,0.45)' : fmt.primaryColor,
          opacity: dark ? 0.9 : 0.35,
          border: dark ? '1px solid rgba(255,255,255,0.6)' : `1px solid ${fmt.primaryColor}`,
        }}
      />
    ) : null;

  const MiniLines = ({ dark = false, count = 3 }: { dark?: boolean; count?: number }) => (
    <div className="space-y-1">
      <div
        className="h-[3px] w-10 rounded-full"
        style={{ backgroundColor: dark ? '#FFFFFF' : fmt.primaryColor, opacity: dark ? 0.9 : 0.85 }}
      />
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-[2px] rounded-full"
          style={{
            width: i === count - 1 ? '65%' : '95%',
            backgroundColor: dark ? 'rgba(255,255,255,0.45)' : '#CBD5E1',
          }}
        />
      ))}
    </div>
  );

  return (
    <div className="aspect-[210/297] w-full bg-white rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 flex flex-col">
      {isBanner && (
        <div
          className="h-[20%] px-2 flex items-center gap-1.5 shrink-0"
          style={{ backgroundColor: fmt.headerBg }}
        >
          {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition === 'header-left' && (
            <MiniPhoto dark />
          )}
          <div className="flex-1 min-w-0">
            <div className="h-[4px] w-12 rounded-full bg-white/95" />
            <div className="h-[2px] w-8 rounded-full bg-white/60 mt-1" />
          </div>
          {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition === 'header-right' && (
            <MiniPhoto dark />
          )}
        </div>
      )}
      {!isBanner && fmt.headerStyle === 'accent-top' && (
        <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: fmt.primaryColor }} />
      )}

      {isLeft || isRight ? (
        <div className="flex-1 flex min-h-0">
          {isLeft && (
            <div
              className="p-1.5 space-y-2 shrink-0 flex flex-col"
              style={{ width: `${fmt.sidebarWidthPct}%`, backgroundColor: fmt.sidebarBg }}
            >
              {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition === 'sidebar-top' && (
                <div className="flex justify-center pb-0.5">
                  <MiniPhoto dark={isDarkRail} />
                </div>
              )}
              <MiniLines dark={isDarkRail} count={2} />
              <MiniLines dark={isDarkRail} count={3} />
              <MiniLines dark={isDarkRail} count={2} />
            </div>
          )}
          <div className="flex-1 p-2 space-y-2">
            {!isBanner && (
              <div
                className="pb-1 border-b flex items-center justify-between gap-1"
                style={{ borderColor: fmt.borderColor }}
              >
                <div className="min-w-0">
                  <div className="h-[4px] w-12 rounded-full" style={{ backgroundColor: fmt.primaryColor }} />
                  <div className="h-[2px] w-8 rounded-full bg-slate-300 mt-1" />
                </div>
                {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition !== 'sidebar-top' && (
                  <MiniPhoto />
                )}
              </div>
            )}
            <MiniLines count={3} />
            <MiniLines count={4} />
            <MiniLines count={2} />
          </div>
          {isRight && (
            <div
              className="p-1.5 space-y-2 shrink-0 flex flex-col"
              style={{ width: `${fmt.sidebarWidthPct}%`, backgroundColor: fmt.sidebarBg }}
            >
              {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition === 'sidebar-top' && (
                <div className="flex justify-center pb-0.5">
                  <MiniPhoto dark={isDarkRail} />
                </div>
              )}
              <MiniLines dark={isDarkRail} count={2} />
              <MiniLines dark={isDarkRail} count={3} />
              <MiniLines dark={isDarkRail} count={2} />
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 p-2 space-y-2">
          {!isBanner && (
            <div
              className={`pb-1.5 border-b flex items-center gap-1.5 ${
                fmt.headerStyle === 'center' ? 'flex-col items-center' : 'justify-between'
              }`}
              style={{
                borderColor: fmt.headerStyle === 'minimal-rule' ? '#E2E8F0' : fmt.primaryColor,
                borderWidth: fmt.headerStyle === 'framed' ? '1px' : undefined,
                padding: fmt.headerStyle === 'framed' ? '4px' : undefined,
              }}
            >
              {fmt.defaultShowPhoto &&
                (fmt.recommendedPhotoPosition === 'header-left' ||
                  fmt.recommendedPhotoPosition === 'center') && <MiniPhoto />}
              <div className={fmt.headerStyle === 'center' ? 'flex flex-col items-center' : 'flex-1'}>
                <div className="h-[4px] w-14 rounded-full" style={{ backgroundColor: fmt.primaryColor }} />
                <div className="h-[2px] w-10 rounded-full bg-slate-300 mt-1" />
              </div>
              {fmt.defaultShowPhoto && fmt.recommendedPhotoPosition === 'header-right' && (
                <MiniPhoto />
              )}
            </div>
          )}
          <MiniLines count={2} />
          <MiniLines count={4} />
          <MiniLines count={3} />
          <MiniLines count={2} />
        </div>
      )}
    </div>
  );
};

export const ResumeFormatGallery: React.FC<ResumeFormatGalleryProps> = ({
  activeFormatId,
  onSelectFormat,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ResumeFormatCategory>('All');
  const [layoutFilter, setLayoutFilter] = useState<'all' | 'photo' | 'single' | 'sidebar-left' | 'sidebar-right'>('all');
  const [visibleCount, setVisibleCount] = useState(40);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESUME_FORMATS.filter((fmt) => {
      if (category !== 'All' && fmt.category !== category) return false;
      if (layoutFilter === 'photo' && !fmt.defaultShowPhoto) return false;
      if (
        (layoutFilter === 'single' || layoutFilter === 'sidebar-left' || layoutFilter === 'sidebar-right') &&
        fmt.layoutType !== layoutFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        fmt.name.toLowerCase().includes(q) ||
        fmt.category.toLowerCase().includes(q) ||
        fmt.description.toLowerCase().includes(q) ||
        String(fmt.recommendedPhotoShape || '').toLowerCase().includes(q) ||
        String(fmt.index).includes(q)
      );
    });
  }, [query, category, layoutFilter]);

  const shown = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - shown.length);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(40);
          }}
          placeholder={`Search ${RESUME_FORMATS.length} formats (e.g. Photo, Sidebar, Finance, Arch)`}
          className="w-full pl-8 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
        />
      </div>

      {/* Quick Layout Filter */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'All Layouts' },
            { id: 'photo', label: 'Photo Ready' },
            { id: 'single', label: 'Single Col' },
            { id: 'sidebar-left', label: 'Left Rail' },
            { id: 'sidebar-right', label: 'Right Rail' },
          ] as const
        ).map((lf) => (
          <button
            key={lf.id}
            type="button"
            onClick={() => {
              setLayoutFilter(lf.id);
              setVisibleCount(40);
            }}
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

      {/* Scrollable Category Strip on Mobile, Wrapped on Desktop */}
      <div className="flex lg:flex-wrap gap-1 overflow-x-auto lg:overflow-visible no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => {
            setCategory('All');
            setVisibleCount(40);
          }}
          className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            category === 'All'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          All ({RESUME_FORMATS.length})
        </button>
        {RESUME_FORMAT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              setCategory(cat);
              setVisibleCount(40);
            }}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
        Showing {shown.length} of {filtered.length} matching ({RESUME_FORMATS.length} total) · Clickable links &amp; selectable PDF text
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5 pb-4">
        {shown.map((fmt) => {
          const active = fmt.id === activeFormatId;
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => onSelectFormat(fmt)}
              className={`group text-left rounded-xl border p-2 transition-colors cursor-pointer ${
                active
                  ? 'border-rose-600 bg-rose-50/50 dark:bg-rose-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div className="relative">
                <FormatThumbnail fmt={fmt} />
                {fmt.defaultShowPhoto && (
                  <span
                    className="absolute bottom-1.5 left-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900/75 text-white"
                    title={`Photo format: ${fmt.recommendedPhotoShape || 'circle'}`}
                  >
                    <Camera className="w-2.5 h-2.5" />
                  </span>
                )}
                {active && (
                  <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm">
                    <Check className="w-3 h-3" />
                  </div>
                )}
              </div>
              <div className="mt-2 px-0.5">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {String(fmt.index).padStart(3, '0')}. {fmt.name}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {fmt.category} · {fmt.atsScore}% ATS
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setVisibleCount((n) => n + 60)}
          className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Load {Math.min(60, remaining)} more formats ({remaining} left)
        </button>
      )}
    </div>
  );
};
