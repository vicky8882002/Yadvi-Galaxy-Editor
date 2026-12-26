import React, { useMemo, useState } from 'react';
import { Save, RotateCcw, Search, ExternalLink } from 'lucide-react';
import { CONVERTER_CATEGORIES } from '../data/converterCatalog';
import { CORE_TOOL_ROUTES } from '../data/routes';
import { slugifyText } from '../data/defaultHeaderMenu';
import type { SiteConfig, ToolOverride } from '../types';

interface AdminToolSlugsPanelProps {
  draft: SiteConfig;
  setDraft: React.Dispatch<React.SetStateAction<SiteConfig>>;
  busy: boolean;
  onSave: (patch?: Partial<SiteConfig>) => Promise<void>;
}

interface EditableToolRow {
  id: string;
  group: string;
  prefix: string;
  defaultTitle: string;
  defaultSlug: string;
  defaultDescription: string;
  badge: string;
}

export const AdminToolSlugsPanel: React.FC<AdminToolSlugsPanelProps> = ({
  draft,
  setDraft,
  busy,
  onSave,
}) => {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');

  const allTools = useMemo<EditableToolRow[]>(() => {
    const coreRows: EditableToolRow[] = CORE_TOOL_ROUTES.map((c) => ({
      id: c.id,
      group: 'Core Studio Tools',
      prefix: '/',
      defaultTitle: c.label,
      defaultSlug: c.defaultSlug,
      defaultDescription: c.shortDesc,
      badge: 'Core',
    }));
    const convRows: EditableToolRow[] = CONVERTER_CATEGORIES.flatMap((cat) =>
      cat.items.map((it) => ({
        id: it.id,
        group: `${cat.number}. ${cat.shortLabel}`,
        prefix: '/convert/',
        defaultTitle: it.title,
        defaultSlug: it.id,
        defaultDescription: it.description,
        badge: `#${it.serial} · ${it.from}→${it.to}`,
      }))
    );
    return [...coreRows, ...convRows];
  }, []);

  const groups = useMemo(() => {
    return ['all', ...Array.from(new Set(allTools.map((t) => t.group)))];
  }, [allTools]);

  const overrides: Record<string, ToolOverride> = draft.toolOverrides || {};

  const filtered = allTools.filter((t) => {
    if (groupFilter === 'modified') {
      if (!overrides[t.id]) return false;
    } else if (groupFilter !== 'all' && t.group !== groupFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const ov = overrides[t.id];
    return (
      t.id.toLowerCase().includes(q) ||
      t.defaultTitle.toLowerCase().includes(q) ||
      t.defaultSlug.toLowerCase().includes(q) ||
      (ov?.title || '').toLowerCase().includes(q) ||
      (ov?.slug || '').toLowerCase().includes(q)
    );
  });

  const patchOverride = (id: string, patch: Partial<ToolOverride>) => {
    setDraft((d) => {
      const nextMap: Record<string, ToolOverride> = { ...(d.toolOverrides || {}) };
      const merged: ToolOverride = { ...(nextMap[id] || {}), ...patch };
      // Clean empty keys
      (Object.keys(merged) as Array<keyof ToolOverride>).forEach((k) => {
        if (!merged[k] || !String(merged[k]).trim()) delete merged[k];
      });
      if (Object.keys(merged).length === 0) {
        delete nextMap[id];
      } else {
        nextMap[id] = merged;
      }
      return { ...d, toolOverrides: nextMap };
    });
  };

  const resetOne = (id: string) => {
    setDraft((d) => {
      const nextMap = { ...(d.toolOverrides || {}) };
      delete nextMap[id];
      return { ...d, toolOverrides: nextMap };
    });
  };

  const modifiedCount = Object.keys(overrides).length;

  return (
    <div className="space-y-5 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Tool Headers &amp; Custom URL Slugs</h2>
          <p className="text-slate-500 mt-0.5">
            Rename the header title, description, SEO metadata, and URL slug for PDF Editor, Word Studio, Background Remover, Image Resizer, and all 72 PDF/file converters. Original URLs continue working automatically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {modifiedCount > 0 && (
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, toolOverrides: {} }))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All ({modifiedCount})
            </button>
          )}
          <button
            type="button"
            onClick={() => onSave({ toolOverrides: overrides })}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Headers &amp; Slugs
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PDF to Word, merge, resizer..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Tools ({allTools.length})</option>
          <option value="modified">Customized Only ({modifiedCount})</option>
          {groups.slice(1).map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {filtered.map((tool) => {
          const ov = overrides[tool.id] || {};
          const effSlug = ov.slug || tool.defaultSlug;
          const liveHref = `${tool.prefix}${effSlug}`;
          const isModified = Boolean(overrides[tool.id]);
          return (
            <div
              key={tool.id}
              className={`rounded-xl border p-4 space-y-3 bg-white dark:bg-slate-900 ${
                isModified ? 'border-rose-400 dark:border-rose-600' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {tool.badge}
                  </span>
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {ov.title || tool.defaultTitle}
                  </span>
                  <span className="text-[11px] text-slate-400">({tool.group})</span>
                  {isModified && (
                    <span className="text-[10px] font-bold text-rose-600 uppercase">Customized</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={liveHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-rose-600 hover:underline"
                  >
                    {liveHref}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {isModified && (
                    <button
                      type="button"
                      onClick={() => resetOne(tool.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Custom Header / Title</span>
                  <input
                    type="text"
                    value={ov.title || ''}
                    placeholder={tool.defaultTitle}
                    onChange={(e) => patchOverride(tool.id, { title: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Custom URL Slug</span>
                  <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                    <span className="px-2 text-slate-400 font-mono text-[11px] border-r border-slate-200 dark:border-slate-700 shrink-0">
                      {tool.prefix}
                    </span>
                    <input
                      type="text"
                      value={ov.slug || ''}
                      placeholder={tool.defaultSlug}
                      onChange={(e) =>
                        patchOverride(tool.id, {
                          slug: e.target.value ? slugifyText(e.target.value) : '',
                        })
                      }
                      className="flex-1 min-w-0 px-2 py-1.5 bg-transparent font-mono"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Custom SEO Title (optional)</span>
                  <input
                    type="text"
                    value={ov.seoTitle || ''}
                    placeholder={`${ov.title || tool.defaultTitle} | ${draft.brandName}`}
                    onChange={(e) => patchOverride(tool.id, { seoTitle: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>

                <label className="space-y-1 md:col-span-2 lg:col-span-2">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Custom Subtitle / Description</span>
                  <input
                    type="text"
                    value={ov.description || ''}
                    placeholder={tool.defaultDescription}
                    onChange={(e) => patchOverride(tool.id, { description: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-600 dark:text-slate-300">Custom SEO Description</span>
                  <input
                    type="text"
                    value={ov.seoDescription || ''}
                    placeholder="Optional meta description"
                    onChange={(e) => patchOverride(tool.id, { seoDescription: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
