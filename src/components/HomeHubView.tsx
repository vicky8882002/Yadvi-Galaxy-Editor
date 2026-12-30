import React from 'react';
import {
  FileText,
  FileEdit,
  Layers,
  Eraser,
  Maximize2,
  Clock,
  ArrowRight,
  ChevronRight,
  UserCheck,
} from 'lucide-react';
import { CONVERTER_CATEGORIES, type ConverterCategoryId } from '../data/converterCatalog';
import { getTabHref } from '../data/routes';
import { FREE_CLOUD_DRIVES } from '../data/cloudDrives';
import { GOOGLE_FONTS } from '../data/googleFonts';
import { AdUnitSlot } from './AdUnitSlot';
import { ThemeModeSwitcher, type ThemeMode } from './ThemeModeSwitcher';
import { resolveSslUrl } from '../lib/ssl';
import { getEffectiveToolMeta } from '../data/defaultHeaderMenu';
import type { AppTab, SiteConfig } from '../types';

interface HomeHubViewProps {
  themeMode: ThemeMode;
  siteConfig: SiteConfig;
  onChangeTheme: (mode: ThemeMode) => void;
  onNavigate: (tab: AppTab, category?: ConverterCategoryId, toolId?: string | null) => void;
  onOpenResume?: (mode: 'create' | 'import') => void;
}

function handleNavLink(e: React.MouseEvent<HTMLAnchorElement>, fn: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  fn();
}

import heroDeskUrl from '../assets/images/studio_hero_desk_1798136822958.jpg';

const HERO_IMAGE = heroDeskUrl;

const PRIMARY_TOOLS = [
  {
    tab: 'pdf-editor' as AppTab,
    icon: FileText,
    title: 'PDF Editor',
    kicker: '1,000+ fonts · Auto font match',
    description: 'Open any PDF, edit text with auto-matched Google Fonts, attach transparent images, draw signatures, add shapes, and rotate or manage pages.',
  },
  {
    tab: 'word-studio' as AppTab,
    icon: FileEdit,
    title: 'Word Studio',
    kicker: 'Edit .docx · Export PDF & PNG',
    description: 'Import Word documents with automatic font detection, edit headings and paragraphs, embed images, and convert to PDF, images, HTML, or TXT.',
  },
  {
    tab: 'resume-maker' as AppTab,
    icon: UserCheck,
    title: 'Resume Maker',
    kicker: 'Unique layouts · Previews · Colors',
    description: 'Import from PDF, Word, JSON, or websites, browse live previews of unique layouts, customize any color, add clickable links and portrait photos, and export PDF or DOCX.',
  },
  {
    tab: 'bg-remover' as AppTab,
    icon: Eraser,
    title: 'Background Remover',
    kicker: 'Batch transparent PNG',
    description: 'Remove backgrounds across one or many images with edge-connected flood fill, color eyedropper, feathering, and one-click PDF attachment.',
  },
  {
    tab: 'resizer' as AppTab,
    icon: Maximize2,
    title: 'Image Resizer',
    kicker: 'px · cm · in · mm · %',
    description: 'Resize photos precisely in pixels, centimeters, inches, or millimeters at custom DPI—with passport, A4, Letter, and social presets.',
  },
  {
    tab: 'converter' as AppTab,
    icon: Layers,
    title: 'All Converters',
    kicker: '10 dedicated menus',
    description: 'Convert PDF, Word, Excel, PowerPoint, HTML, Markdown, CSV, JSON, YAML, XML, SQL, images, EPUB, audio, video frames, and PDF utilities.',
  },
  {
    tab: 'vault' as AppTab,
    icon: Clock,
    title: 'Wallet',
    kicker: 'Auto-delete · Free drives',
    description: 'Access your temporarily stored exports, generate expiring QR links, share with Google Drive, OneDrive, Dropbox, or MEGA, and auto-purge from your Wallet after 30 days.',
  },
];

export const HomeHubView: React.FC<HomeHubViewProps> = ({
  themeMode,
  siteConfig,
  onChangeTheme,
  onNavigate,
  onOpenResume,
}) => {
  const heroImg =
    siteConfig.heroImageUrl && !siteConfig.heroImageUrl.startsWith('/src/assets/')
      ? resolveSslUrl(siteConfig.heroImageUrl, siteConfig)
      : HERO_IMAGE;
  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top 1x2 Resume Quick-Start Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          <a
            href="/resume-maker"
            onClick={(e) =>
              handleNavLink(e, () =>
                onOpenResume ? onOpenResume('create') : onNavigate('resume-maker')
              )
            }
            className="group rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-gradient-to-br from-rose-600 to-rose-700 p-4 sm:p-5 text-white shadow-sm hover:from-rose-700 hover:to-rose-800 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-rose-100">
                Unique ATS Layouts · Live Previews · Custom Colors
              </div>
              <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight">
                Create Free ATS Resume
              </h2>
              <p className="mt-0.5 text-xs text-rose-100/95">
                Start fresh with clickable links, framed portrait photos, and live ATS preview.
              </p>
            </div>
            <div className="shrink-0 w-10 h-10 rounded-xl bg-white/15 group-hover:bg-white/25 flex items-center justify-center transition-colors">
              <UserCheck className="w-5 h-5 text-white" />
            </div>
          </a>

          <a
            href="/resume-maker?mode=import"
            onClick={(e) =>
              handleNavLink(e, () =>
                onOpenResume ? onOpenResume('import') : onNavigate('resume-maker')
              )
            }
            className="group rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 text-slate-900 dark:text-slate-100 shadow-sm hover:border-rose-400 dark:hover:border-rose-500 active:scale-[0.99] transition-all flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                Import PDF · DOCX · HTML · JSON · Website URL
              </div>
              <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight">
                Resume Editor
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Upload or import an existing resume to edit sections, switch layouts, and re-export.
              </p>
            </div>
            <div className="shrink-0 w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-rose-50 dark:group-hover:bg-rose-500/15 flex items-center justify-center text-slate-700 dark:text-slate-200 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
              <FileEdit className="w-5 h-5" />
            </div>
          </a>
        </div>
      </section>

      {/* Balanced 2-Column Editorial Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-8 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {siteConfig.heroBadge}
              </div>
              <h1
                className="mt-4 text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                {siteConfig.heroTitle}
              </h1>
              <p className="mt-5 text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
                {siteConfig.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="/pdf-editor"
                  onClick={(e) => handleNavLink(e, () => onNavigate('pdf-editor'))}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {siteConfig.heroPrimaryCta}
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/converters/pdf-office"
                  onClick={(e) => handleNavLink(e, () => onNavigate('converter', 'pdf-office', null))}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {siteConfig.heroSecondaryCta}
                </a>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>Account required only when downloading or sharing</span>
              <ThemeModeSwitcher mode={themeMode} onChange={onChangeTheme} size="xs" />
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-900 dark:to-slate-800">
              <img
                src={heroImg}
                alt="Editorial documents, ruler, and laptop workspace"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <div className="text-xs opacity-80">Supported free cloud destinations</div>
                <div className="mt-1 text-sm font-medium leading-snug">
                  {FREE_CLOUD_DRIVES.slice(0, 6).map((d) => d.name).join(' · ')} &amp; more
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Metric Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-slate-200 dark:border-slate-800 py-6">
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {GOOGLE_FONTS.length.toLocaleString()}+
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Google Fonts with auto-detection
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              10 Menus
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Dedicated converter categories
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {FREE_CLOUD_DRIVES.length} Drives
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Free cloud sharing &amp; QR handoff
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              30 Days
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Wallet auto-delete retention
            </div>
          </div>
        </div>
      </section>

      {/* Core Editors & Image Studio */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Editors &amp; creative tools
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Open directly in your browser—every text editor includes 1,000+ fonts and automatic font matching.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {PRIMARY_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const coreId = tool.tab === 'converter' ? 'converters' : tool.tab;
            const eff = getEffectiveToolMeta(
              coreId,
              { title: tool.title, slug: '', description: tool.description },
              siteConfig.toolOverrides
            );
            return (
              <a
                key={tool.tab}
                href={getTabHref(tool.tab, undefined, null, siteConfig.toolOverrides)}
                onClick={(e) => handleNavLink(e, () => onNavigate(tool.tab))}
                className="group text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 hover:border-rose-400 dark:hover:border-rose-500 active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:bg-rose-50 dark:group-hover:bg-rose-500/15 flex items-center justify-center text-slate-700 dark:text-slate-200 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600 transition-colors" />
                  </div>
                  <div className="mt-3.5 sm:mt-5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {tool.kicker}
                  </div>
                  <h3 className="mt-1 text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {eff.title}
                  </h3>
                  <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {eff.description}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Admin-managed mid-page Google AdSense slot */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 overflow-hidden">
        <AdUnitSlot siteConfig={siteConfig} placement="home_mid" className="my-2" />
      </div>

      {/* All 10 Converter Categories Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-8 sm:pt-10">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              All 10 converter menus
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Select any category below to jump straight into its dedicated tool menu.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {CONVERTER_CATEGORIES.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-400 dark:hover:border-slate-600 transition-colors flex flex-col justify-between"
            >
              <div>
                <a
                  href={`/converters/${cat.id}`}
                  onClick={(e) => handleNavLink(e, () => onNavigate('converter', cat.id, null))}
                  className="block group"
                >
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span>{cat.number}</span>
                    <span>{cat.items.length} tools</span>
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-400">
                    {cat.shortLabel}
                  </div>
                </a>
                <ul className="mt-2.5 space-y-1 text-xs">
                  {cat.items.map((item) => (
                    <li key={item.id}>
                      <a
                        href={`/convert/${item.id}`}
                        onClick={(e) => handleNavLink(e, () => onNavigate('converter', cat.id, item.id))}
                        className="text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 leading-snug block truncate"
                        title={item.title}
                      >
                        <span className="font-mono text-[10px] opacity-60 mr-1 tabular-nums">#{item.serial}</span>
                        {item.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
