import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  ExternalLink,
  FileText,
  FileEdit,
  Eraser,
  Maximize2,
  Images,
  Layers,
  Clock,
  Crown,
  ShoppingBag,
  UserCheck,
  ShieldCheck,
  Receipt,
  Unlock,
  User,
} from 'lucide-react';
import { CONVERTER_CATEGORIES, type ConverterCategoryId } from '../data/converterCatalog';
import {
  CORE_TOOL_ROUTES,
  getRecommendedConverters,
  getTabHref,
} from '../data/routes';
import { getEffectiveToolMeta } from '../data/defaultHeaderMenu';
import type { AppTab, ToolOverride } from '../types';

interface RelatedToolsFooterProps {
  currentTab: AppTab;
  currentCategoryId?: ConverterCategoryId;
  currentToolId?: string | null;
  toolOverrides?: Record<string, ToolOverride>;
  onNavigate: (tab: AppTab, categoryId?: ConverterCategoryId, toolId?: string | null) => void;
}

const CORE_ICONS: Record<AppTab, React.ComponentType<{ className?: string }>> = {
  home: Layers,
  'pdf-editor': FileText,
  'unlock-pdf': Unlock,
  'word-studio': FileEdit,
  'resume-maker': UserCheck,
  'ats-checker': ShieldCheck,
  invoice: Receipt,
  'bg-remover': Eraser,
  resizer: Maximize2,
  'bulk-resizer': Images,
  converter: Layers,
  vault: Clock,
  blog: FileText,
  post: FileText,
  page: FileText,
  pricing: Crown,
  store: ShoppingBag,
  'privacy-policy': FileText,
  'terms-and-conditions': FileText,
  'refund-policy': FileText,
  contact: FileText,
  forum: ShieldCheck,
  account: User,
  admin: Layers,
  auth: Layers,
};

function handleAnchorClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  fn: () => void
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
    return;
  }
  e.preventDefault();
  fn();
}

export const RelatedToolsFooter: React.FC<RelatedToolsFooterProps> = ({
  currentTab,
  currentCategoryId,
  currentToolId,
  toolOverrides,
  onNavigate,
}) => {
  const [directoryExpanded, setDirectoryExpanded] = useState(true);
  const [copiedPath, setCopiedPath] = useState(false);

  const recommended = getRecommendedConverters(currentTab, currentCategoryId, currentToolId, toolOverrides);
  const currentPath = getTabHref(currentTab, currentCategoryId, currentToolId, toolOverrides);

  const handleCopyLink = async () => {
    try {
      const fullUrl = `${window.location.origin}${currentPath}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="Other editors and converters"
      className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-6 py-10 space-y-10">
        {/* Top Row: Direct Link Bar + Jump to Other Editors */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Continue in another editor or converter
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Every tool has its own direct shareable link for bookmarks and Google Search.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 max-w-[260px] truncate">
              {currentPath}
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {copiedPath ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedPath ? 'Link copied' : 'Copy page link'}
            </button>
          </div>
        </div>

        {/* Core Editors Strip */}
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Editors &amp; studio workspaces
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {CORE_TOOL_ROUTES.map((core) => {
              const Icon = CORE_ICONS[core.tab];
              const isCurrent = currentTab === core.tab && !currentToolId;
              const eff = getEffectiveToolMeta(
                core.id,
                { title: core.label, slug: core.defaultSlug, description: core.shortDesc },
                toolOverrides
              );
              return (
                <a
                  key={core.path}
                  href={`/${eff.slug}`}
                  onClick={(e) => handleAnchorClick(e, () => onNavigate(core.tab))}
                  className={`group flex items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    isCurrent
                      ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 group-hover:text-rose-600 shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {eff.title}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-600 shrink-0" />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                      {eff.description}
                    </p>
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* Contextual Recommended Converters */}
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recommended converters
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {recommended.map((rec) => (
              <a
                key={rec.href}
                href={rec.href}
                onClick={(e) =>
                  handleAnchorClick(e, () => onNavigate('converter', rec.categoryId, rec.toolId))
                }
                className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-rose-400 dark:hover:border-rose-500 px-3.5 py-3 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {rec.label}
                  </span>
                  <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-rose-600 shrink-0" />
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {rec.subtitle}
                </div>
              </a>
            ))}
          </div>
        </div>

        {/* Full Crawl-Friendly Index of All 10 Converter Menus & Every Tool */}
        <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Complete converter directory (#1–#72 across 10 menus)
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
              >
                sitemap.xml
              </a>
              <button
                type="button"
                onClick={() => setDirectoryExpanded((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                {directoryExpanded ? 'Collapse' : 'Expand all'}
                {directoryExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {directoryExpanded && (
            <nav
              aria-label="All converters directory"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 text-xs"
            >
              {CONVERTER_CATEGORIES.map((cat) => (
                <div key={cat.id} className="space-y-2">
                  <a
                    href={`/converters/${cat.id}`}
                    onClick={(e) =>
                      handleAnchorClick(e, () => onNavigate('converter', cat.id, cat.items[0]?.id))
                    }
                    className="block font-semibold text-slate-900 dark:text-slate-100 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <span className="font-mono text-[11px] text-slate-400 mr-1">{cat.number}.</span>
                    {cat.shortLabel}
                  </a>
                  <ul className="space-y-1">
                    {cat.items.map((item) => {
                      const active = currentTab === 'converter' && currentToolId === item.id;
                      const eff = getEffectiveToolMeta(
                        item.id,
                        { title: item.title, slug: item.id, description: item.description },
                        toolOverrides
                      );
                      return (
                        <li key={item.id}>
                          <a
                            href={`/convert/${eff.slug}`}
                            onClick={(e) =>
                              handleAnchorClick(e, () => onNavigate('converter', cat.id, item.id))
                            }
                            className={`block py-0.5 transition-colors leading-snug ${
                              active
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                          >
                            <span className="font-mono text-[10px] opacity-60 mr-1 tabular-nums">
                              #{item.serial}
                            </span>
                            {eff.title}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
};
