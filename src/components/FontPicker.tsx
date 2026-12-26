import React, { useMemo, useState, useEffect, useRef } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { GOOGLE_FONTS, loadGoogleFont, type FontCategory } from '../data/googleFonts';

interface FontPickerProps {
  value: string;
  onChange: (family: string) => void;
  compact?: boolean;
}

const CATEGORIES: Array<{ id: FontCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'sans-serif', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'display', label: 'Display' },
  { id: 'handwriting', label: 'Script' },
  { id: 'monospace', label: 'Mono' },
];

export const FontPicker: React.FC<FontPickerProps> = ({ value, onChange, compact = false }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FontCategory>('all');
  const [visibleCount, setVisibleCount] = useState(60);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadGoogleFont(value);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GOOGLE_FONTS.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (q && !f.family.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, category]);

  const visibleFonts = filtered.slice(0, visibleCount);

  // Warm-load top 16 visible fonts in dropdown so user immediately sees real previews
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      visibleFonts.slice(0, 16).forEach((f) => {
        loadGoogleFont(f.family);
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open, category, query, visibleFonts]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-600 transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs min-w-[148px] max-w-[190px]' : 'w-full px-3 py-2 text-sm'
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate" style={{ fontFamily: `"${value}", sans-serif` }}>
          {value}
        </span>
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(60);
                }}
                placeholder={`Search ${GOOGLE_FONTS.length.toLocaleString()} fonts...`}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setVisibleCount(60);
                  }}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    category === cat.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums px-0.5">
              <span>{filtered.length.toLocaleString()} fonts matching</span>
              <span>Click to load</span>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1" role="listbox">
            {visibleFonts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No fonts found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              visibleFonts.map((f) => {
                const selected = f.family.toLowerCase() === value.toLowerCase();
                return (
                  <button
                    key={f.family}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => loadGoogleFont(f.family)}
                    onClick={() => {
                      loadGoogleFont(f.family);
                      onChange(f.family);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className="text-sm truncate leading-snug"
                        style={{ fontFamily: `"${f.family}", sans-serif` }}
                      >
                        {f.family}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">
                        {f.category.replace('-', ' ')}
                      </div>
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />}
                  </button>
                );
              })
            )}

            {filtered.length > visibleCount && (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 80)}
                className="w-full py-2 mt-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Show more ({(filtered.length - visibleCount).toLocaleString()} left)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
