import React, { useState } from 'react';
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
  Upload,
  CheckCircle2,
  Globe,
  ShieldCheck,
  Receipt,
  Images,
  Unlock,
} from 'lucide-react';
import { CONVERTER_CATEGORIES, type ConverterCategoryId } from '../data/converterCatalog';
import { getTabHref } from '../data/routes';
import { FREE_CLOUD_DRIVES } from '../data/cloudDrives';
import { GOOGLE_FONTS } from '../data/googleFonts';
import { RESUME_FORMATS } from '../data/resumeFormats';
import {
  JOB_PLATFORMS,
  JOB_PLATFORM_REGIONS,
  type JobPlatformRegion,
} from '../data/jobPlatforms';
import { AdUnitSlot } from './AdUnitSlot';
import type { ThemeMode } from './ThemeModeSwitcher';
import { resolveSslUrl } from '../lib/ssl';
import { getEffectiveToolMeta } from '../data/defaultHeaderMenu';
import type { AppTab, SiteConfig } from '../types';

interface HomeHubViewProps {
  themeMode: ThemeMode;
  siteConfig: SiteConfig;
  onChangeTheme: (mode: ThemeMode) => void;
  onNavigate: (tab: AppTab, category?: ConverterCategoryId, toolId?: string | null) => void;
  onOpenResume?: (mode: 'create' | 'import' | 'ats') => void;
}

function handleNavLink(e: React.MouseEvent<HTMLAnchorElement>, fn: () => void) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  fn();
}

import atsHeroUrl from '../assets/images/ats_resume_hero_1798730324282.jpg';
import atsFlatlayUrl from '../assets/images/ats_career_flatlay_1798730325066.jpg';

const PRIMARY_TOOLS = [
  {
    tab: 'pdf-editor' as AppTab,
    icon: FileText,
    title: 'PDF Editor',
    kicker: '1,000+ fonts · Auto font match',
    description: 'Open any PDF, edit text with auto-matched Google Fonts, attach transparent images, draw signatures, add shapes, and rotate or manage pages.',
  },
  {
    tab: 'unlock-pdf' as AppTab,
    icon: Unlock,
    title: 'Unlock PDF',
    kicker: 'Password prompt · Instant clean download',
    description: 'Upload a protected PDF, enter its password when prompted by the server, and download a decrypted PDF that opens without a password.',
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
    kicker: 'All job sites · Live ATS checker · Colors',
    description: 'One unified ATS resume editor built for Naukri.com, Foundit, Shine.com, Workday, LinkedIn, Indeed, Greenhouse, Lever, Taleo, and global portals—with keyword matching, autofill preview, and clean PDF/DOCX exports.',
  },
  {
    tab: 'invoice' as AppTab,
    icon: Receipt,
    title: 'Invoice Generator',
    kicker: 'Live preview · Terms library · PSD/PDF/DOCX',
    description: 'Create GST & international invoices with logo sizing, color themes, dynamic tax table, worldwide Terms & Conditions library, signature upload/draw, and export to PDF, Word, PNG, JPG, WEBP, PSD, ZIP or Email.',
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
    tab: 'bulk-resizer' as AppTab,
    icon: Images,
    title: 'Bulk Resize & Rename',
    kicker: 'Up to 100 images · Pattern rename',
    description: 'Batch resize up to 100 photos together or individually, rename files inline or by pattern, and export directly with new filenames.',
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

const ATS_STEPS = [
  {
    number: '01.',
    title: 'Start fresh or reupload any resume',
    description: 'Bring an existing PDF, Word (.docx), HTML, TXT, Markdown, JSON Resume, or portfolio URL—reupload anytime without losing your layout preferences.',
  },
  {
    number: '02.',
    title: 'Preview ATS-ready layouts in real time',
    description: 'Compare structured single- and two-column templates side by side, swap colors and Google Fonts, and frame a portrait photo with zero clutter.',
  },
  {
    number: '03.',
    title: 'Run the ATS check and export anywhere',
    description: 'Verify headings, contact fields, and readable sections before downloading clean PDF, editable DOCX, plain text, or JSON backups with clickable links.',
  },
];

export const HomeHubView: React.FC<HomeHubViewProps> = ({
  siteConfig,
  onNavigate,
  onOpenResume,
}) => {
  const heroImg =
    siteConfig.heroImageUrl && !siteConfig.heroImageUrl.startsWith('/src/assets/')
      ? resolveSslUrl(siteConfig.heroImageUrl, siteConfig)
      : atsHeroUrl;

  const [siteRegionFilter, setSiteRegionFilter] = useState<'all' | JobPlatformRegion>('all');
  const visibleJobPlatforms =
    siteRegionFilter === 'all'
      ? JOB_PLATFORMS
      : JOB_PLATFORMS.filter((p) => p.region === siteRegionFilter);

  const openResumeCreate = () =>
    onOpenResume ? onOpenResume('create') : onNavigate('resume-maker');
  const openResumeImport = () =>
    onOpenResume ? onOpenResume('import') : onNavigate('resume-maker');
  const openResumeAts = () =>
    onOpenResume ? onOpenResume('ats') : onNavigate('resume-maker');

  const isLegacyDefaultHero =
    !siteConfig.heroTitle ||
    siteConfig.heroTitle.toLowerCase().startsWith('edit pdfs, convert every format');
  const heroBadgeText = isLegacyDefaultHero
    ? 'ATS Resume Studio · PDF & Word Editor · 72 File Converters'
    : siteConfig.heroBadge;
  const heroTitleText = isLegacyDefaultHero
    ? 'Build resumes that pass ATS screens and stand out to recruiters.'
    : siteConfig.heroTitle;
  const heroSubtitleText = isLegacyDefaultHero
    ? 'Create or reupload your resume from PDF, Word, JSON, or any portfolio URL. Switch live ATS-ready layouts, customize colors and Google Fonts, and export with clickable links—plus full PDF, Word, and image tools in one studio.'
    : siteConfig.heroSubtitle;
  const heroPrimaryLabel =
    isLegacyDefaultHero || siteConfig.heroPrimaryCta === 'Open PDF Editor'
      ? 'Create Free ATS Resume'
      : siteConfig.heroPrimaryCta;
  const heroSecondaryLabel =
    isLegacyDefaultHero || siteConfig.heroSecondaryCta === 'Explore 10 Converter Menus'
      ? 'Upload / Reupload Resume'
      : siteConfig.heroSecondaryCta;

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Balanced 2-Column Editorial Hero Focused on ATS Resumes */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-8 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {heroBadgeText}
              </div>
              <h1
                className="mt-4 text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.08]"
                style={{ textWrap: 'balance' }}
              >
                {heroTitleText}
              </h1>
              <p className="mt-5 text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
                {heroSubtitleText}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span>Parser-friendly structure</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>Preserves PDF &amp; Word hyperlinks</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>One-click resume reupload</span>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="/resume-maker"
                  onClick={(e) => handleNavLink(e, openResumeCreate)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {heroPrimaryLabel}
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="/resume-maker?mode=import"
                  onClick={(e) => handleNavLink(e, openResumeImport)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-rose-600" />
                  {heroSecondaryLabel}
                </a>
                <a
                  href="/ats-checker"
                  onClick={(e) => handleNavLink(e, () => onNavigate('ats-checker'))}
                  className="ats-shiny-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
                >
                  <ShieldCheck className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">Check Free ATS</span>
                </a>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <span>Free to build &amp; preview · Sign in only when downloading or sharing</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-900 dark:to-slate-800">
              <img
                src={heroImg}
                alt="Professional reviewing a clean ATS-friendly printed resume beside a laptop on a bright oak desk"
                referrerPolicy="no-referrer"
                decoding="async"
                fetchPriority="high"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <div className="text-xs font-medium text-white/80">
                  Built for modern hiring &amp; applicant tracking systems
                </div>
                <div className="mt-1 text-sm font-semibold leading-snug">
                  Clean headings · Selectable text · Clickable portfolio &amp; LinkedIn links · PDF &amp; Word export
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Metric Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-slate-200 dark:border-slate-800 py-6">
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {RESUME_FORMATS.length} Layouts
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Live ATS-ready resume previews
            </div>
          </div>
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
              {JOB_PLATFORMS.length} Portals
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Global job sites &amp; ATS supported
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {FREE_CLOUD_DRIVES.length} Drives
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Free cloud sharing &amp; 30-day Wallet
            </div>
          </div>
        </div>
      </section>

      {/* Compatible Global Job Sites & ATS Advertisement Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 sm:pb-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>Compatible with {JOB_PLATFORMS.length} job portals &amp; enterprise ATS worldwide</span>
              </div>
              <h2
                className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Build once. Apply everywhere across India &amp; global job sites.
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Our single ATS Resume Editor checks parser rules, previews autofill fields, matches job description keywords, and exports table-free PDF, DOCX, and TXT files accepted by every major hiring platform.
              </p>
            </div>
            <a
              href="/resume-maker?mode=ats"
              onClick={(e) => handleNavLink(e, openResumeAts)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open ATS Resume Editor
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          {/* Interactive Region Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {JOB_PLATFORM_REGIONS.map((reg) => {
                const active = siteRegionFilter === reg.id;
                const count =
                  reg.id === 'all'
                    ? JOB_PLATFORMS.length
                    : JOB_PLATFORMS.filter((p) => p.region === reg.id).length;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    onClick={() => setSiteRegionFilter(reg.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {reg.label}{' '}
                    <span className="font-mono tabular-nums opacity-65 font-normal">({count})</span>
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Single-column layout · Standard headings · Zero tables · Clean text layer
            </div>
          </div>

          {/* Crisp Hairline Compatible Sites Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
            {visibleJobPlatforms.map((site) => (
              <a
                key={site.id}
                href="/resume-maker?mode=ats"
                onClick={(e) => handleNavLink(e, openResumeAts)}
                className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-emerald-500/70 dark:hover:border-emerald-500/70 hover:bg-white dark:hover:bg-slate-900 p-3 transition-colors cursor-pointer flex flex-col justify-between min-h-[78px]"
                title={`${site.name} (${site.domain}) — ${site.tip}`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 leading-tight truncate">
                    {site.name}
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                </div>
                <div className="mt-2 space-y-0.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {site.domain}
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                    {site.formerly ? `ex-${site.formerly}` : site.regionLabel}
                  </div>
                </div>
              </a>
            ))}
          </div>

          {/* Bottom Compatibility Promise Line */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Everything runs in one unified ATS Resume Editor—no separate tools needed for Naukri, Foundit, Shine, Workday, LinkedIn, or Indeed.
            </span>
            <a
              href="/ats-checker"
              onClick={(e) => handleNavLink(e, () => onNavigate('ats-checker'))}
              className="ats-shiny-btn inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
            >
              <ShieldCheck className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Run Free ATS Check Now</span>
              <ArrowRight className="w-3.5 h-3.5 relative z-10" />
            </a>
          </div>
        </div>
      </section>

      {/* Editorial ATS Resume Showcase with Flat-Lay Visual */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-900 dark:to-slate-800">
              <img
                src={atsFlatlayUrl}
                alt="Overhead view of two printed minimalist ATS-ready resume layouts with clean typography on a stone desk"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <div className="text-xs text-white/80">Recruiter-tested clarity</div>
                <div className="mt-1 text-sm font-medium leading-snug">
                  Switch between executive, modern, compact, and creative formats in one click
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Why job seekers use our ATS resume studio
              </div>
              <h2
                className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight"
                style={{ textWrap: 'balance' }}
              >
                From old PDF to interview-ready resume in minutes.
              </h2>

              <div className="mt-6 divide-y divide-slate-200 dark:divide-slate-800">
                {ATS_STEPS.map((step) => (
                  <div key={step.number} className="py-4 first:pt-0 last:pb-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 mr-2">
                        {step.number}
                      </span>
                      {step.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <a
                href="/resume-maker?mode=formats"
                onClick={(e) =>
                  handleNavLink(e, () => {
                    window.history.pushState({}, '', '/resume-maker?mode=formats');
                    onNavigate('resume-maker');
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Browse {RESUME_FORMATS.length} Resume Layouts
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/resume-maker?mode=import"
                onClick={(e) => handleNavLink(e, openResumeImport)}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Already have a resume? Reupload it here
              </a>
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
