import React, { useMemo, useState } from 'react';
import { Search, Check } from 'lucide-react';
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
          className="h-[20%] px-2 flex flex-col justify-center shrink-0"
          style={{ backgroundColor: fmt.headerBg }}
        >
          <div className="h-[4px] w-12 rounded-full bg-white/95" />
          <div className="h-[2px] w-8 rounded-full bg-white/60 mt-1" />
        </div>
      )}
      {!isBanner && fmt.headerStyle === 'accent-top' && (
        <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: fmt.primaryColor }} />
      )}

      {isLeft || isRight ? (
        <div className="flex-1 flex min-h-0">
          {isLeft && (
            <div
              className="p-1.5 space-y-2 shrink-0"
              style={{ width: `${fmt.sidebarWidthPct}%`, backgroundColor: fmt.sidebarBg }}
            >
              <MiniLines dark={isDarkRail} count={2} />
              <MiniLines dark={isDarkRail} count={3} />
              <MiniLines dark={isDarkRail} count={2} />
            </div>
          )}
          <div className="flex-1 p-2 space-y-2">
            {!isBanner && (
              <div
                className="pb-1 border-b"
                style={{ borderColor: fmt.borderColor }}
              >
                <div className="h-[4px] w-14 rounded-full" style={{ backgroundColor: fmt.primaryColor }} />
                <div className="h-[2px] w-10 rounded-full bg-slate-300 mt-1" />
              </div>
            )}
            <MiniLines count={3} />
            <MiniLines count={4} />
            <MiniLines count={2} />
          </div>
          {isRight && (
            <div
              className="p-1.5 space-y-2 shrink-0"
              style={{ width: `${fmt.sidebarWidthPct}%`, backgroundColor: fmt.sidebarBg }}
            >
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
              className={`pb-1.5 border-b ${fmt.headerStyle === 'center' ? 'flex flex-col items-center' : ''}`}
              style={{
                borderColor: fmt.headerStyle === 'minimal-rule' ? '#E2E8F0' : fmt.primaryColor,
                borderWidth: fmt.headerStyle === 'framed' ? '1px' : undefined,
                padding: fmt.headerStyle === 'framed' ? '4px' : undefined,
              }}
            >
              <div className="h-[4px] w-16 rounded-full" style={{ backgroundColor: fmt.primaryColor }} />
              <div className="h-[2px] w-12 rounded-full bg-slate-300 mt-1" />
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESUME_FORMATS.filter((fmt) => {
      if (category !== 'All' && fmt.category !== category) return false;
      if (!q) return true;
      return (
        fmt.name.toLowerCase().includes(q) ||
        fmt.category.toLowerCase().includes(q) ||
        fmt.description.toLowerCase().includes(q) ||
        String(fmt.index).includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 100 formats (e.g. Sidebar, Harvard, Dark)"
          className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setCategory('All')}
          className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            category === 'All'
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          All (100)
        </button>
        {RESUME_FORMAT_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
        Showing {filtered.length} of {RESUME_FORMATS.length} formats · All export 100% ATS selectable PDF text
      </div>

      <div className="grid grid-cols-2 gap-2.5 pb-4">
        {filtered.map((fmt) => {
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
                {active && (
                  <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm">
                    <Check className="w-3 h-3" />
                  </div>
                )}
              </div>
              <div className="mt-2 px-0.5">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {String(fmt.index).padStart(2, '0')}. {fmt.name}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {fmt.category} · {fmt.atsScore}% ATS
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
