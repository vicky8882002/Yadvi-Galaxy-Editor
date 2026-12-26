import React, { useEffect, useRef, useState } from 'react';
import {
  Baseline,
  ChevronDown,
  Highlighter,
  X,
} from 'lucide-react';

export const FONT_SIZE_PRESETS = [
  8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 64, 72, 96,
] as const;

export type FontWeightValue = '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';

export const FONT_WEIGHT_PRESETS: ReadonlyArray<{ value: FontWeightValue; label: string }> = [
  { value: '100', label: '100 · Thin' },
  { value: '200', label: '200 · Extra Light' },
  { value: '300', label: '300 · Light' },
  { value: '400', label: '400 · Regular' },
  { value: '500', label: '500 · Medium' },
  { value: '600', label: '600 · Semi Bold' },
  { value: '700', label: '700 · Bold' },
  { value: '800', label: '800 · Extra Bold' },
  { value: '900', label: '900 · Black' },
] as const;

export const LINE_SPACING_PRESETS = [
  { value: 1.0, label: '1.0' },
  { value: 1.15, label: '1.15' },
  { value: 1.25, label: '1.25' },
  { value: 1.5, label: '1.5' },
  { value: 2.0, label: '2.0' },
  { value: 2.5, label: '2.5' },
] as const;

export const LETTER_SPACING_PRESETS = [
  { value: -0.04, label: 'Tight' },
  { value: 0, label: 'Normal' },
  { value: 0.05, label: 'Wide' },
  { value: 0.12, label: 'Wider' },
  { value: 0.2, label: 'Widest' },
] as const;

export const TEXT_COLOR_SWATCHES = [
  '#0f172a',
  '#334155',
  '#64748b',
  '#dc2626',
  '#e11d48',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#0284c7',
  '#2563eb',
  '#7c3aed',
  '#9333ea',
  '#be185d',
  '#78350f',
  '#ffffff',
] as const;

export const HIGHLIGHT_SWATCHES = [
  '#fef08a',
  '#fde047',
  '#bbf7d0',
  '#a7f3d0',
  '#bfdbfe',
  '#c7d2fe',
  '#e9d5ff',
  '#fbcfe8',
  '#fed7aa',
  '#f1f5f9',
] as const;

export type TextCaseMode = 'none' | 'uppercase' | 'lowercase' | 'capitalize';

export interface QuickTextStylePreset {
  id: string;
  label: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  color: string;
  lineHeight: number;
  letterSpacing: number;
  blockType?: 'p' | 'h1' | 'h2' | 'h3' | 'quote';
}

export const QUICK_STYLE_PRESETS: QuickTextStylePreset[] = [
  {
    id: 'normal',
    label: 'Normal',
    fontSize: 14,
    bold: false,
    italic: false,
    color: '#0f172a',
    lineHeight: 1.5,
    letterSpacing: 0,
    blockType: 'p',
  },
  {
    id: 'title',
    label: 'Title',
    fontSize: 32,
    bold: true,
    italic: false,
    color: '#0f172a',
    lineHeight: 1.15,
    letterSpacing: -0.04,
    blockType: 'h1',
  },
  {
    id: 'subtitle',
    label: 'Subtitle',
    fontSize: 18,
    bold: false,
    italic: true,
    color: '#475569',
    lineHeight: 1.25,
    letterSpacing: 0,
    blockType: 'h3',
  },
  {
    id: 'h1',
    label: 'Heading 1',
    fontSize: 26,
    bold: true,
    italic: false,
    color: '#0f172a',
    lineHeight: 1.2,
    letterSpacing: -0.04,
    blockType: 'h1',
  },
  {
    id: 'h2',
    label: 'Heading 2',
    fontSize: 20,
    bold: true,
    italic: false,
    color: '#1e293b',
    lineHeight: 1.25,
    letterSpacing: 0,
    blockType: 'h2',
  },
  {
    id: 'accent',
    label: 'Accent Note',
    fontSize: 14,
    bold: false,
    italic: true,
    color: '#be123c',
    lineHeight: 1.5,
    letterSpacing: 0,
    blockType: 'quote',
  },
];

export function stepFontSize(current: number, dir: -1 | 1): number {
  const presets = [...FONT_SIZE_PRESETS];
  if (dir === 1) {
    const next = presets.find((s) => s > current);
    return next ?? Math.min(96, current + 4);
  }
  const prev = [...presets].reverse().find((s) => s < current);
  return prev ?? Math.max(8, current - 2);
}

export function combineTextDecoration(underline?: boolean, strikethrough?: boolean): string {
  const parts: string[] = [];
  if (underline) parts.push('underline');
  if (strikethrough) parts.push('line-through');
  return parts.length ? parts.join(' ') : 'none';
}

export function hasUnderline(decoration?: string): boolean {
  return Boolean(decoration && decoration.includes('underline'));
}

export function applyTextCase(text: string, mode?: TextCaseMode): string {
  if (!mode || mode === 'none') return text;
  if (mode === 'uppercase') return text.toUpperCase();
  if (mode === 'lowercase') return text.toLowerCase();
  return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

interface RibbonGroupProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

export const RibbonGroup: React.FC<RibbonGroupProps> = ({ label, children, className = '' }) => (
  <div
    className={`flex flex-col justify-between gap-1 px-2.5 first:pl-0 last:pr-0 border-r last:border-r-0 border-slate-200 dark:border-slate-700/80 shrink-0 ${className}`}
  >
    <div className="flex items-center gap-1 min-h-[30px]">{children}</div>
    <span className="text-[10px] leading-none tracking-wide uppercase font-medium text-slate-400 dark:text-slate-500 text-center select-none">
      {label}
    </span>
  </div>
);

interface ColorSwatchPopoverProps {
  mode: 'text' | 'highlight';
  value: string;
  onChange: (color: string) => void;
  disabled?: boolean;
  title?: string;
}

export const ColorSwatchPopover: React.FC<ColorSwatchPopoverProps> = ({
  mode,
  value,
  onChange,
  disabled = false,
  title,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  const swatches = mode === 'text' ? TEXT_COLOR_SWATCHES : HIGHLIGHT_SWATCHES;
  const barColor =
    mode === 'highlight' && (!value || value === 'transparent')
      ? 'transparent'
      : value || (mode === 'text' ? '#0f172a' : '#fef08a');

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        title={title || (mode === 'text' ? 'Text color' : 'Highlight color')}
        className="inline-flex items-center gap-0.5 h-7 px-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
      >
        <span className="flex flex-col items-center justify-center leading-none">
          {mode === 'text' ? (
            <Baseline className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
          ) : (
            <Highlighter className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
          )}
          <span
            className="w-3.5 h-1 rounded-xs -mt-0.5 border border-slate-300/70 dark:border-slate-600"
            style={{ backgroundColor: barColor }}
          />
        </span>
        <ChevronDown className="w-3 h-3 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>{mode === 'text' ? 'Font Color' : 'Highlight Color'}</span>
            {mode === 'highlight' && (
              <button
                type="button"
                onClick={() => {
                  onChange('transparent');
                  setOpen(false);
                }}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <X className="w-3 h-3" />
                No Color
              </button>
            )}
          </div>

          <div className="grid grid-cols-8 gap-1">
            {swatches.map((hex) => {
              const selected = value?.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => {
                    onChange(hex);
                    setOpen(false);
                  }}
                  className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform hover:scale-110 ${
                    selected
                      ? 'border-rose-500 ring-1 ring-rose-500'
                      : 'border-slate-300/80 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>

          <label className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
            <span>More colors…</span>
            <input
              type="color"
              value={value && value !== 'transparent' ? value : mode === 'text' ? '#0f172a' : '#fef08a'}
              onChange={(e) => onChange(e.target.value)}
              className="w-6 h-5 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
            />
          </label>
        </div>
      )}
    </div>
  );
};

interface CaseMenuButtonProps {
  value: TextCaseMode;
  onChange: (mode: TextCaseMode) => void;
  disabled?: boolean;
}

export const CaseMenuButton: React.FC<CaseMenuButtonProps> = ({ value, onChange, disabled = false }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  const options: Array<{ mode: TextCaseMode; label: string; sample: string }> = [
    { mode: 'none', label: 'Normal case', sample: 'Abc' },
    { mode: 'uppercase', label: 'UPPERCASE', sample: 'ABC' },
    { mode: 'lowercase', label: 'lowercase', sample: 'abc' },
    { mode: 'capitalize', label: 'Capitalize Each Word', sample: 'Abc Def' },
  ];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        title="Change Case"
        className={`inline-flex items-center gap-0.5 h-7 px-1.5 rounded-md border text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
          value !== 'none'
            ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <span>Aa</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 z-50 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1">
          {options.map((opt) => (
            <button
              key={opt.mode}
              type="button"
              onClick={() => {
                onChange(opt.mode);
                setOpen(false);
              }}
              className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                value === opt.mode
                  ? 'font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/60 dark:bg-rose-500/10'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              <span>{opt.label}</span>
              <span className="text-[10px] font-mono text-slate-400">{opt.sample}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
