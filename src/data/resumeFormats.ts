import type {
  ResumeBulletStyle,
  ResumeColorPalette,
  ResumeCoreSectionId,
  ResumeData,
  ResumeFontKey,
  ResumeFormatCategory,
  ResumeFormatSpec,
  ResumeHeaderStyle,
  ResumeLayoutState,
  ResumeLayoutType,
  ResumePhotoPosition,
  ResumePhotoShape,
  ResumeSectionTitleStyle,
  ResumeSkillStyle,
  ResumeStyleOptions,
} from '../types/resume';

export const RESUME_PHOTO_SHAPES: Array<{ value: ResumePhotoShape; label: string }> = [
  { value: 'circle', label: 'Circle' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'square', label: 'Square' },
  { value: 'portrait', label: 'Portrait 3:4' },
  { value: 'oval', label: 'Oval' },
  { value: 'arch', label: 'Arch Top' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'framed', label: 'Framed' },
];

export const RESUME_PHOTO_POSITIONS: Array<{ value: ResumePhotoPosition; label: string }> = [
  { value: 'header-left', label: 'Header Left' },
  { value: 'header-right', label: 'Header Right' },
  { value: 'sidebar-top', label: 'Sidebar Top' },
  { value: 'center', label: 'Center Top' },
];

export const RESUME_FONT_OPTIONS: Array<{
  key: ResumeFontKey;
  label: string;
  cssFamily: string;
  pdfFamily: 'helvetica' | 'times' | 'courier';
  googleFamily?: string;
  note: string;
}> = [
  {
    key: 'helvetica',
    label: 'Helvetica / Arial (ATS Classic)',
    cssFamily: '"Helvetica Neue", Arial, Helvetica, sans-serif',
    pdfFamily: 'helvetica',
    note: 'Clean universal ATS sans-serif',
  },
  {
    key: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    cssFamily: '"Plus Jakarta Sans", Arial, sans-serif',
    pdfFamily: 'helvetica',
    googleFamily: 'Plus Jakarta Sans',
    note: 'Crisp contemporary sans',
  },
  {
    key: 'dm-sans',
    label: 'DM Sans',
    cssFamily: '"DM Sans", Arial, sans-serif',
    pdfFamily: 'helvetica',
    googleFamily: 'DM Sans',
    note: 'Balanced modern geometric',
  },
  {
    key: 'manrope',
    label: 'Manrope',
    cssFamily: '"Manrope", Arial, sans-serif',
    pdfFamily: 'helvetica',
    googleFamily: 'Manrope',
    note: 'Refined tech & product sans',
  },
  {
    key: 'georgia',
    label: 'Georgia / Times (Executive Serif)',
    cssFamily: 'Georgia, "Times New Roman", serif',
    pdfFamily: 'times',
    note: 'Timeless executive serif',
  },
  {
    key: 'lora',
    label: 'Lora',
    cssFamily: '"Lora", Georgia, serif',
    pdfFamily: 'times',
    googleFamily: 'Lora',
    note: 'Warm editorial serif',
  },
  {
    key: 'source-serif',
    label: 'Source Serif 4',
    cssFamily: '"Source Serif 4", Georgia, serif',
    pdfFamily: 'times',
    googleFamily: 'Source Serif 4',
    note: 'Academic & legal clarity',
  },
  {
    key: 'merriweather',
    label: 'Merriweather',
    cssFamily: '"Merriweather", Georgia, serif',
    pdfFamily: 'times',
    googleFamily: 'Merriweather',
    note: 'High-readability print serif',
  },
  {
    key: 'playfair',
    label: 'Playfair Display + Sans',
    cssFamily: '"Playfair Display", Georgia, serif',
    pdfFamily: 'times',
    googleFamily: 'Playfair Display',
    note: 'Editorial display headings',
  },
  {
    key: 'ibm-mono',
    label: 'IBM Plex Mono',
    cssFamily: '"IBM Plex Mono", ui-monospace, monospace',
    pdfFamily: 'courier',
    googleFamily: 'IBM Plex Mono',
    note: 'Technical & engineering mono',
  },
];

export const RESUME_COLOR_PALETTES: ResumeColorPalette[] = [
  {
    id: 'obsidian-ink',
    name: 'Obsidian Ink',
    primaryColor: '#0F172A',
    secondaryColor: '#334155',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    sidebarBg: '#F8FAFC',
    sidebarText: '#0F172A',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#CBD5E1',
    accentTint: '#F1F5F9',
  },
  {
    id: 'royal-navy',
    name: 'Executive Navy',
    primaryColor: '#1E3A8A',
    secondaryColor: '#1D4ED8',
    headerBg: '#1E3A8A',
    headerText: '#FFFFFF',
    sidebarBg: '#EFF6FF',
    sidebarText: '#1E293B',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#BFDBFE',
    accentTint: '#EFF6FF',
  },
  {
    id: 'crimson-editorial',
    name: 'Crimson Editorial',
    primaryColor: '#BE123C',
    secondaryColor: '#E11D48',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    sidebarBg: '#FFF1F2',
    sidebarText: '#1E293B',
    textColor: '#1F2937',
    mutedColor: '#52525B',
    borderColor: '#FECDD3',
    accentTint: '#FFF1F2',
  },
  {
    id: 'forest-emerald',
    name: 'Forest Emerald',
    primaryColor: '#065F46',
    secondaryColor: '#059669',
    headerBg: '#064E3B',
    headerText: '#FFFFFF',
    sidebarBg: '#ECFDF5',
    sidebarText: '#064E3B',
    textColor: '#1F2937',
    mutedColor: '#475569',
    borderColor: '#A7F3D0',
    accentTint: '#ECFDF5',
  },
  {
    id: 'slate-teal',
    name: 'Ocean Teal',
    primaryColor: '#0F766E',
    secondaryColor: '#14B8A6',
    headerBg: '#0F172A',
    headerText: '#FFFFFF',
    sidebarBg: '#0F766E',
    sidebarText: '#FFFFFF',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#99F6E4',
    accentTint: '#F0FDFA',
  },
  {
    id: 'cobalt-tech',
    name: 'Cobalt Tech',
    primaryColor: '#2563EB',
    secondaryColor: '#0EA5E9',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    sidebarBg: '#F1F5F9',
    sidebarText: '#0F172A',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#CBD5E1',
    accentTint: '#EFF6FF',
  },
  {
    id: 'charcoal-dark',
    name: 'Charcoal Banner',
    primaryColor: '#18181B',
    secondaryColor: '#3F3F46',
    headerBg: '#18181B',
    headerText: '#FFFFFF',
    sidebarBg: '#18181B',
    sidebarText: '#F4F4F5',
    textColor: '#18181B',
    mutedColor: '#52525B',
    borderColor: '#D4D4D8',
    accentTint: '#F4F4F5',
  },
  {
    id: 'burgundy-legal',
    name: 'Burgundy Legal',
    primaryColor: '#7F1D1D',
    secondaryColor: '#991B1B',
    headerBg: '#FFFFFF',
    headerText: '#1C1917',
    sidebarBg: '#FAF5F5',
    sidebarText: '#1C1917',
    textColor: '#1C1917',
    mutedColor: '#57534E',
    borderColor: '#E7D5D5',
    accentTint: '#FEF2F2',
  },
  {
    id: 'bronze-gold',
    name: 'Warm Bronze',
    primaryColor: '#92400E',
    secondaryColor: '#B45309',
    headerBg: '#1C1917',
    headerText: '#FEF3C7',
    sidebarBg: '#FFFBEB',
    sidebarText: '#1C1917',
    textColor: '#1C1917',
    mutedColor: '#57534E',
    borderColor: '#FDE68A',
    accentTint: '#FFFBEB',
  },
  {
    id: 'plum-creative',
    name: 'Deep Plum',
    primaryColor: '#6B21A8',
    secondaryColor: '#7E22CE',
    headerBg: '#581C87',
    headerText: '#FFFFFF',
    sidebarBg: '#FAF5FF',
    sidebarText: '#1E1B4B',
    textColor: '#1F2937',
    mutedColor: '#4B5563',
    borderColor: '#E9D5FF',
    accentTint: '#FAF5FF',
  },
  {
    id: 'indigo-slate',
    name: 'Indigo Slate',
    primaryColor: '#3730A3',
    secondaryColor: '#4F46E5',
    headerBg: '#312E81',
    headerText: '#FFFFFF',
    sidebarBg: '#EEF2FF',
    sidebarText: '#1E1B4B',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#C7D2FE',
    accentTint: '#EEF2FF',
  },
  {
    id: 'nordic-blue',
    name: 'Nordic Steel',
    primaryColor: '#0369A1',
    secondaryColor: '#0284C7',
    headerBg: '#0C4A6E',
    headerText: '#FFFFFF',
    sidebarBg: '#0C4A6E',
    sidebarText: '#F0F9FF',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#BAE6FD',
    accentTint: '#F0F9FF',
  },
  {
    id: 'olive-earth',
    name: 'Olive Earth',
    primaryColor: '#3F6212',
    secondaryColor: '#4D7C0F',
    headerBg: '#FFFFFF',
    headerText: '#1A2E05',
    sidebarBg: '#F7FEE7',
    sidebarText: '#1A2E05',
    textColor: '#1F2937',
    mutedColor: '#4B5563',
    borderColor: '#D9F99D',
    accentTint: '#F7FEE7',
  },
  {
    id: 'terracotta-warm',
    name: 'Sienna Print',
    primaryColor: '#9A3412',
    secondaryColor: '#C2410C',
    headerBg: '#FFFFFF',
    headerText: '#1C1917',
    sidebarBg: '#FFF7ED',
    sidebarText: '#1C1917',
    textColor: '#1C1917',
    mutedColor: '#57534E',
    borderColor: '#FED7AA',
    accentTint: '#FFF7ED',
  },
  {
    id: 'graphite-pure',
    name: 'Pure Monochrome',
    primaryColor: '#000000',
    secondaryColor: '#262626',
    headerBg: '#FFFFFF',
    headerText: '#000000',
    sidebarBg: '#F5F5F5',
    sidebarText: '#000000',
    textColor: '#171717',
    mutedColor: '#525252',
    borderColor: '#D4D4D4',
    accentTint: '#F5F5F5',
  },
  {
    id: 'petrol-dark',
    name: 'Petrol Slate',
    primaryColor: '#155E75',
    secondaryColor: '#0E7490',
    headerBg: '#FFFFFF',
    headerText: '#0F172A',
    sidebarBg: '#164E63',
    sidebarText: '#ECFEFF',
    textColor: '#1E293B',
    mutedColor: '#475569',
    borderColor: '#A5F3FC',
    accentTint: '#ECFEFF',
  },
];

export const RESUME_LAYOUT_LABELS: Record<ResumeLayoutType, string> = {
  single: 'Single Column',
  'sidebar-left': 'Left Sidebar',
  'sidebar-right': 'Right Sidebar',
  'split-header': 'Split Header',
  timeline: 'Timeline Rail',
  bento: 'Bento Grid',
  'diagonal-left': 'Diagonal Wedge',
  'diagonal-header': 'Diagonal Banner',
  magazine: 'Editorial Magazine',
  cards: 'Floating Cards',
  monogram: 'Monogram Badge',
  'vertical-name': 'Vertical Name',
  'ribbon-banner': 'Ribbon Banner',
  'swiss-grid': 'Swiss Grid',
  infographic: 'Infographic Bars',
  'two-band': 'Top & Bottom Band',
  'polaroid-frame': 'Polaroid Frame',
  'double-sidebar': 'Triple Column',
  'bracket-header': 'Corner Brackets',
  'stepped-blocks': 'Stepped 01·02·03',
};

export function isSingleColumnLayout(layoutType: ResumeLayoutType): boolean {
  return (
    layoutType === 'single' ||
    layoutType === 'bracket-header' ||
    layoutType === 'timeline' ||
    layoutType === 'swiss-grid' ||
    layoutType === 'stepped-blocks'
  );
}

/** Maps any structural layout type to its clean vector PDF / Word column mode. */
export function getExportColumnMode(
  layoutType: ResumeLayoutType
): 'single' | 'sidebar-left' | 'sidebar-right' {
  if (isSingleColumnLayout(layoutType)) return 'single';
  if (
    layoutType === 'sidebar-right' ||
    layoutType === 'two-band' ||
    layoutType === 'magazine'
  ) {
    return 'sidebar-right';
  }
  return 'sidebar-left';
}

function hexLuminance(hex: string): number {
  const clean = (hex || '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 255;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

function mixHexWithWhite(hex: string, whiteRatio: number): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#F1F5F9';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const mr = Math.round(r * (1 - whiteRatio) + 255 * whiteRatio);
  const mg = Math.round(g * (1 - whiteRatio) + 255 * whiteRatio);
  const mb = Math.round(b * (1 - whiteRatio) + 255 * whiteRatio);
  return `#${[mr, mg, mb].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function layoutUsesColoredHeader(style: Pick<ResumeStyleOptions, 'headerStyle' | 'layoutType'>): boolean {
  return (
    style.headerStyle === 'banner' ||
    style.headerStyle === 'dark-header' ||
    style.layoutType === 'diagonal-header' ||
    style.layoutType === 'ribbon-banner' ||
    style.layoutType === 'two-band' ||
    style.layoutType === 'split-header' ||
    style.layoutType === 'infographic'
  );
}

export function applyPaletteToStyle(
  style: ResumeStyleOptions,
  palette: ResumeColorPalette
): ResumeStyleOptions {
  const usesColoredHeader = layoutUsesColoredHeader(style);
  const wasDarkSidebar = hexLuminance(style.sidebarBg) < 145;
  const keepDarkRail =
    wasDarkSidebar ||
    style.layoutType === 'diagonal-left' ||
    style.layoutType === 'vertical-name';
  const nextSidebarBg = isSingleColumnLayout(style.layoutType)
    ? '#FFFFFF'
    : keepDarkRail
      ? palette.primaryColor
      : palette.sidebarBg;
  const nextSidebarText = hexLuminance(nextSidebarBg) < 145 ? '#FFFFFF' : palette.sidebarText;
  const nextHeaderBg = usesColoredHeader
    ? palette.headerBg === '#FFFFFF'
      ? palette.primaryColor
      : palette.headerBg
    : '#FFFFFF';
  const nextHeaderText =
    hexLuminance(nextHeaderBg) < 145 ? '#FFFFFF' : palette.textColor;

  return {
    ...style,
    primaryColor: palette.primaryColor,
    secondaryColor: palette.secondaryColor,
    headerBg: nextHeaderBg,
    headerText: nextHeaderText,
    sidebarBg: nextSidebarBg,
    sidebarText: nextSidebarText,
    textColor: palette.textColor,
    mutedColor: palette.mutedColor,
    borderColor: palette.borderColor,
    accentTint: palette.accentTint,
  };
}

export function applyCustomAccentToStyle(
  style: ResumeStyleOptions,
  primaryHex: string
): ResumeStyleOptions {
  const clean = /^#[0-9a-fA-F]{6}$/.test(primaryHex) ? primaryHex : style.primaryColor;
  const tint = mixHexWithWhite(clean, 0.92);
  const border = mixHexWithWhite(clean, 0.72);
  const usesColoredHeader = layoutUsesColoredHeader(style);
  const wasDarkSidebar = hexLuminance(style.sidebarBg) < 145;
  const nextSidebarBg = isSingleColumnLayout(style.layoutType)
    ? '#FFFFFF'
    : wasDarkSidebar || style.layoutType === 'diagonal-left' || style.layoutType === 'vertical-name'
      ? clean
      : tint;
  const nextSidebarText = hexLuminance(nextSidebarBg) < 145 ? '#FFFFFF' : '#1E293B';
  return {
    ...style,
    primaryColor: clean,
    secondaryColor: mixHexWithWhite(clean, 0.2),
    headerBg: usesColoredHeader ? clean : '#FFFFFF',
    headerText: usesColoredHeader ? (hexLuminance(clean) < 145 ? '#FFFFFF' : '#0F172A') : '#0F172A',
    sidebarBg: nextSidebarBg,
    sidebarText: nextSidebarText,
    borderColor: border,
    accentTint: tint,
  };
}

export const RESUME_FORMAT_CATEGORIES: ResumeFormatCategory[] = [
  'Classic',
  'Modern',
  'Executive',
  'Technical',
  'Left Sidebar',
  'Right Sidebar',
  'Minimal',
  'Creative',
  'Academic',
  'Photo-First',
  'Two-Tone',
  'Bold Banner',
  'Editorial',
  'Infographic',
  'Design',
];

type UniqueFormatSeed = {
  name: string;
  archetypeTag: string;
  category: ResumeFormatCategory;
  description: string;
  layoutType: ResumeLayoutType;
  sidebarWidthPct?: number;
  headerStyle: ResumeHeaderStyle;
  sectionStyle: ResumeSectionTitleStyle;
  bulletStyle: ResumeBulletStyle;
  skillStyle: ResumeSkillStyle;
  fontKey: ResumeFontKey;
  density: 'compact' | 'normal' | 'airy';
  paletteId: string;
  darkRail?: boolean;
  defaultShowPhoto?: boolean;
  recommendedPhotoShape?: ResumePhotoShape;
  recommendedPhotoPosition?: ResumePhotoPosition;
  atsScore?: number;
};

const UNIQUE_FORMAT_SEEDS: UniqueFormatSeed[] = [
  {
    name: 'Bento Modular Grid',
    archetypeTag: 'Bento Grid',
    category: 'Modern',
    description: 'Modular rounded tile blocks with hero profile tile, contact tile, and crisp content cards.',
    layoutType: 'bento',
    sidebarWidthPct: 33,
    headerStyle: 'banner',
    sectionStyle: 'pill-badge',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'indigo-slate',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-right',
    atsScore: 95,
  },
  {
    name: 'Diagonal Wedge Creative',
    archetypeTag: 'Diagonal Wedge',
    category: 'Creative',
    description: 'Bold angled SVG color wedge across the top-left corner with floating portrait overlap.',
    layoutType: 'diagonal-left',
    sidebarWidthPct: 34,
    headerStyle: 'left',
    sectionStyle: 'accent-title',
    bulletStyle: 'disc',
    skillStyle: 'dots',
    fontKey: 'dm-sans',
    density: 'normal',
    paletteId: 'slate-teal',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 93,
  },
  {
    name: 'Swiss Typographic Grid',
    archetypeTag: 'Swiss Grid',
    category: 'Minimal',
    description: 'Strict International Style: left uppercase section labels paired with crisp right content rules.',
    layoutType: 'swiss-grid',
    headerStyle: 'minimal-rule',
    sectionStyle: 'clean-space',
    bulletStyle: 'dash',
    skillStyle: 'columns',
    fontKey: 'helvetica',
    density: 'airy',
    paletteId: 'obsidian-ink',
    defaultShowPhoto: false,
    atsScore: 100,
  },
  {
    name: 'Career Milestone Timeline',
    archetypeTag: 'Timeline Rail',
    category: 'Modern',
    description: 'Vertical milestone spine with circular node dots guiding recruiters cleanly through your career.',
    layoutType: 'timeline',
    headerStyle: 'left',
    sectionStyle: 'timeline-dot',
    bulletStyle: 'disc',
    skillStyle: 'tags',
    fontKey: 'manrope',
    density: 'normal',
    paletteId: 'royal-navy',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-right',
    atsScore: 98,
  },
  {
    name: 'Editorial Magazine Feature',
    archetypeTag: 'Magazine',
    category: 'Editorial',
    description: 'Display serif masthead, shaded pull-quote summary, and refined balanced two-column print flow.',
    layoutType: 'magazine',
    sidebarWidthPct: 33,
    headerStyle: 'center',
    sectionStyle: 'caps-rule',
    bulletStyle: 'dash',
    skillStyle: 'columns',
    fontKey: 'playfair',
    density: 'airy',
    paletteId: 'crimson-editorial',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'arch',
    recommendedPhotoPosition: 'header-right',
    atsScore: 96,
  },
  {
    name: 'Diagonal Sweep Banner',
    archetypeTag: 'Diagonal Banner',
    category: 'Bold Banner',
    description: 'Full-width slanted geometric header sweep with floating headshot and crisp dual-column body.',
    layoutType: 'diagonal-header',
    sidebarWidthPct: 32,
    headerStyle: 'banner',
    sectionStyle: 'underline',
    bulletStyle: 'dash',
    skillStyle: 'bars',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'nordic-blue',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-right',
    atsScore: 95,
  },
  {
    name: 'Asymmetrical Split Header',
    archetypeTag: 'Split Header',
    category: 'Two-Tone',
    description: 'Two-block split masthead pairing colored identity panel beside a tinted contact & links card.',
    layoutType: 'split-header',
    sidebarWidthPct: 33,
    headerStyle: 'split',
    sectionStyle: 'filled-bar',
    bulletStyle: 'disc',
    skillStyle: 'tags',
    fontKey: 'manrope',
    density: 'normal',
    paletteId: 'forest-emerald',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-left',
    atsScore: 97,
  },
  {
    name: 'Vertical Name Margin',
    archetypeTag: 'Vertical Name',
    category: 'Design',
    description: 'Signature rotated full-name margin rail running vertically along the left edge.',
    layoutType: 'vertical-name',
    sidebarWidthPct: 26,
    headerStyle: 'left',
    sectionStyle: 'caps-rule',
    bulletStyle: 'square',
    skillStyle: 'bars',
    fontKey: 'dm-sans',
    density: 'normal',
    paletteId: 'charcoal-dark',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'portrait',
    recommendedPhotoPosition: 'header-right',
    atsScore: 91,
  },
  {
    name: 'Architectural Monogram',
    archetypeTag: 'Monogram',
    category: 'Executive',
    description: 'Oversized stylized initials badge integrated into a timeless editorial executive header.',
    layoutType: 'monogram',
    sidebarWidthPct: 32,
    headerStyle: 'minimal-rule',
    sectionStyle: 'underline',
    bulletStyle: 'dash',
    skillStyle: 'columns',
    fontKey: 'source-serif',
    density: 'airy',
    paletteId: 'burgundy-legal',
    defaultShowPhoto: false,
    atsScore: 99,
  },
  {
    name: 'Floating Cards Canvas',
    archetypeTag: 'Floating Cards',
    category: 'Modern',
    description: 'Soft tinted backdrop carrying elevated crisp white section cards for scannable hierarchy.',
    layoutType: 'cards',
    sidebarWidthPct: 34,
    headerStyle: 'banner',
    sectionStyle: 'clean-space',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'cobalt-tech',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-left',
    atsScore: 96,
  },
  {
    name: 'Polaroid Studio Card',
    archetypeTag: 'Polaroid Card',
    category: 'Photo-First',
    description: 'Creative framed Polaroid headshot block anchored over a warm textured studio sidebar.',
    layoutType: 'polaroid-frame',
    sidebarWidthPct: 34,
    headerStyle: 'left',
    sectionStyle: 'clean-space',
    bulletStyle: 'dash',
    skillStyle: 'tags',
    fontKey: 'lora',
    density: 'normal',
    paletteId: 'terracotta-warm',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'framed',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 94,
  },
  {
    name: 'Notched Ribbon Banner',
    archetypeTag: 'Ribbon Banner',
    category: 'Bold Banner',
    description: 'Centered angled ribbon section banners paired with a bold full-width header and 2-column grid.',
    layoutType: 'ribbon-banner',
    sidebarWidthPct: 33,
    headerStyle: 'banner',
    sectionStyle: 'ribbon',
    bulletStyle: 'disc',
    skillStyle: 'tags',
    fontKey: 'dm-sans',
    density: 'normal',
    paletteId: 'plum-creative',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-left',
    atsScore: 95,
  },
  {
    name: 'Metrics & Bar Infographic',
    archetypeTag: 'Infographic',
    category: 'Infographic',
    description: 'Top KPI snapshot strip displaying roles, skills, and achievements alongside visual skill bars.',
    layoutType: 'infographic',
    sidebarWidthPct: 34,
    headerStyle: 'dark-header',
    sectionStyle: 'pill-badge',
    bulletStyle: 'chevron',
    skillStyle: 'bars',
    fontKey: 'ibm-mono',
    density: 'normal',
    paletteId: 'petrol-dark',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'hexagon',
    recommendedPhotoPosition: 'header-left',
    atsScore: 92,
  },
  {
    name: 'Top & Bottom Band Frame',
    archetypeTag: 'Two-Band',
    category: 'Two-Tone',
    description: 'Colored header band and tinted bottom skills/education band sandwiching crisp white experience.',
    layoutType: 'two-band',
    sidebarWidthPct: 33,
    headerStyle: 'banner',
    sectionStyle: 'accent-title',
    bulletStyle: 'disc',
    skillStyle: 'dots',
    fontKey: 'manrope',
    density: 'normal',
    paletteId: 'bronze-gold',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-right',
    atsScore: 97,
  },
  {
    name: 'Triple-Column Executive',
    archetypeTag: 'Triple Column',
    category: 'Executive',
    description: 'Narrow left contact/skills rail, wide central experience column, and right education strip.',
    layoutType: 'double-sidebar',
    sidebarWidthPct: 24,
    headerStyle: 'split',
    sectionStyle: 'caps-rule',
    bulletStyle: 'square',
    skillStyle: 'bars',
    fontKey: 'plus-jakarta',
    density: 'compact',
    paletteId: 'royal-navy',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 93,
  },
  {
    name: 'Corner Bracket Architectural',
    archetypeTag: 'Corner Brackets',
    category: 'Classic',
    description: 'Crisp L-shaped corner brackets framing both the nameplate and each centered section heading.',
    layoutType: 'bracket-header',
    headerStyle: 'center',
    sectionStyle: 'corner-brackets',
    bulletStyle: 'dash',
    skillStyle: 'columns',
    fontKey: 'georgia',
    density: 'airy',
    paletteId: 'graphite-pure',
    defaultShowPhoto: false,
    atsScore: 100,
  },
  {
    name: 'Stepped 01·02·03 Modern',
    archetypeTag: 'Stepped 01·02',
    category: 'Technical',
    description: 'Indexed editorial numbering (01, 02, 03) beside bold section dividers and sharp top accent bar.',
    layoutType: 'stepped-blocks',
    headerStyle: 'accent-top',
    sectionStyle: 'numbered',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'ibm-mono',
    density: 'normal',
    paletteId: 'olive-earth',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'arch',
    recommendedPhotoPosition: 'header-right',
    atsScore: 99,
  },
  {
    name: 'Classic Harvard ATS',
    archetypeTag: 'Classic ATS',
    category: 'Classic',
    description: 'Single-column centered serif hierarchy trusted by law, finance, consulting, and enterprise ATS.',
    layoutType: 'single',
    headerStyle: 'center',
    sectionStyle: 'double-rule',
    bulletStyle: 'disc',
    skillStyle: 'comma',
    fontKey: 'georgia',
    density: 'normal',
    paletteId: 'obsidian-ink',
    defaultShowPhoto: false,
    atsScore: 100,
  },
  {
    name: 'Executive Rule Minimal',
    archetypeTag: 'Minimal ATS',
    category: 'Minimal',
    description: 'Ultra-clean hairline rules with generous breathing room and effortless top-to-bottom readability.',
    layoutType: 'single',
    headerStyle: 'minimal-rule',
    sectionStyle: 'underline',
    bulletStyle: 'dash',
    skillStyle: 'columns',
    fontKey: 'helvetica',
    density: 'airy',
    paletteId: 'graphite-pure',
    defaultShowPhoto: false,
    atsScore: 100,
  },
  {
    name: 'Framed Legal Dossier',
    archetypeTag: 'Framed Header',
    category: 'Academic',
    description: 'Structured bordered masthead with boxed section labels suited for academic and legal CVs.',
    layoutType: 'single',
    headerStyle: 'framed',
    sectionStyle: 'boxed-label',
    bulletStyle: 'square',
    skillStyle: 'plain',
    fontKey: 'merriweather',
    density: 'normal',
    paletteId: 'burgundy-legal',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'square',
    recommendedPhotoPosition: 'header-right',
    atsScore: 99,
  },
  {
    name: 'Clean Accent Top Single',
    archetypeTag: 'Top Stripe',
    category: 'Modern',
    description: 'Single-column ATS layout crowned with a thick accent stripe and scannable skill pills.',
    layoutType: 'single',
    headerStyle: 'accent-top',
    sectionStyle: 'caps-rule',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'cobalt-tech',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-left',
    atsScore: 100,
  },
  {
    name: 'Dark Left Rail Studio',
    archetypeTag: 'Dark Left Rail',
    category: 'Left Sidebar',
    description: 'High-contrast solid left navigation rail for portrait, skill bars, and languages.',
    layoutType: 'sidebar-left',
    sidebarWidthPct: 33,
    headerStyle: 'banner',
    sectionStyle: 'underline',
    bulletStyle: 'disc',
    skillStyle: 'bars',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'royal-navy',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 96,
  },
  {
    name: 'Soft Tint Left Column',
    archetypeTag: 'Light Left Rail',
    category: 'Left Sidebar',
    description: 'Gentle tinted sidebar column with arch-top portrait and dot-matrix skill ratings.',
    layoutType: 'sidebar-left',
    sidebarWidthPct: 34,
    headerStyle: 'left',
    sectionStyle: 'filled-bar',
    bulletStyle: 'dash',
    skillStyle: 'dots',
    fontKey: 'lora',
    density: 'normal',
    paletteId: 'forest-emerald',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'arch',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 97,
  },
  {
    name: 'Clean Hairline Sidebar',
    archetypeTag: 'Airy Left Rail',
    category: 'Photo-First',
    description: 'Minimalist clean vertical column separating portrait sidebar from spacious work history.',
    layoutType: 'sidebar-left',
    sidebarWidthPct: 31,
    headerStyle: 'minimal-rule',
    sectionStyle: 'caps-rule',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'manrope',
    density: 'airy',
    paletteId: 'crimson-editorial',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'portrait',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 98,
  },
  {
    name: 'Modern Right Rail Banner',
    archetypeTag: 'Right Rail',
    category: 'Right Sidebar',
    description: 'Dark masthead paired with main experience on the left and quick-scan skill bars on the right.',
    layoutType: 'sidebar-right',
    sidebarWidthPct: 32,
    headerStyle: 'dark-header',
    sectionStyle: 'underline',
    bulletStyle: 'disc',
    skillStyle: 'bars',
    fontKey: 'dm-sans',
    density: 'normal',
    paletteId: 'charcoal-dark',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-right',
    atsScore: 96,
  },
  {
    name: 'Executive Right Column',
    archetypeTag: 'Executive Right',
    category: 'Right Sidebar',
    description: 'Split header, double-rule section titles, and structured right rail for degrees and metrics.',
    layoutType: 'sidebar-right',
    sidebarWidthPct: 34,
    headerStyle: 'split',
    sectionStyle: 'double-rule',
    bulletStyle: 'square',
    skillStyle: 'dots',
    fontKey: 'source-serif',
    density: 'normal',
    paletteId: 'nordic-blue',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 97,
  },
  {
    name: 'Oval Portrait Right Rail',
    archetypeTag: 'Oval Right Rail',
    category: 'Photo-First',
    description: 'Editorial oval portrait nestled atop a soft right rail with boxed label headers.',
    layoutType: 'sidebar-right',
    sidebarWidthPct: 33,
    headerStyle: 'left',
    sectionStyle: 'boxed-label',
    bulletStyle: 'dash',
    skillStyle: 'tags',
    fontKey: 'merriweather',
    density: 'normal',
    paletteId: 'terracotta-warm',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'oval',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 96,
  },
  {
    name: 'Dark Split Card Header',
    archetypeTag: 'Dark Split',
    category: 'Technical',
    description: 'High-contrast dark split header with numbered sections and hexagonal portrait frame.',
    layoutType: 'split-header',
    sidebarWidthPct: 34,
    headerStyle: 'dark-header',
    sectionStyle: 'numbered',
    bulletStyle: 'chevron',
    skillStyle: 'bars',
    fontKey: 'ibm-mono',
    density: 'compact',
    paletteId: 'indigo-slate',
    darkRail: true,
    defaultShowPhoto: true,
    recommendedPhotoShape: 'hexagon',
    recommendedPhotoPosition: 'header-left',
    atsScore: 95,
  },
  {
    name: 'Timeline Banner Executive',
    archetypeTag: 'Banner Timeline',
    category: 'Bold Banner',
    description: 'Full-width bold banner leading directly into a dot-connected chronological career timeline.',
    layoutType: 'timeline',
    headerStyle: 'banner',
    sectionStyle: 'timeline-dot',
    bulletStyle: 'dash',
    skillStyle: 'dots',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'petrol-dark',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'rounded',
    recommendedPhotoPosition: 'header-left',
    atsScore: 97,
  },
  {
    name: 'Bento Dark Hero Tiles',
    archetypeTag: 'Dark Bento',
    category: 'Design',
    description: 'High-contrast dark Bento hero block balanced beside modular light content and skill tiles.',
    layoutType: 'bento',
    sidebarWidthPct: 35,
    headerStyle: 'dark-header',
    sectionStyle: 'filled-bar',
    bulletStyle: 'square',
    skillStyle: 'bars',
    fontKey: 'manrope',
    density: 'normal',
    paletteId: 'charcoal-dark',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-left',
    atsScore: 94,
  },
  {
    name: 'Angled Studio Wedge',
    archetypeTag: 'Angled Studio',
    category: 'Creative',
    description: 'Crisp split contact header meeting a slanted diagonal sidebar accent and hexagon headshot.',
    layoutType: 'diagonal-left',
    sidebarWidthPct: 32,
    headerStyle: 'split',
    sectionStyle: 'pill-badge',
    bulletStyle: 'chevron',
    skillStyle: 'tags',
    fontKey: 'plus-jakarta',
    density: 'normal',
    paletteId: 'plum-creative',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'hexagon',
    recommendedPhotoPosition: 'sidebar-top',
    atsScore: 93,
  },
  {
    name: 'Angled Executive Sweep',
    archetypeTag: 'Executive Sweep',
    category: 'Executive',
    description: 'Refined slanted dark masthead paired with serif double rules and structured skill columns.',
    layoutType: 'diagonal-header',
    sidebarWidthPct: 34,
    headerStyle: 'dark-header',
    sectionStyle: 'double-rule',
    bulletStyle: 'square',
    skillStyle: 'columns',
    fontKey: 'lora',
    density: 'airy',
    paletteId: 'bronze-gold',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'portrait',
    recommendedPhotoPosition: 'header-left',
    atsScore: 95,
  },
  {
    name: 'Literary Pull-Quote CV',
    archetypeTag: 'Pull-Quote CV',
    category: 'Editorial',
    description: 'Framed serif cover masthead featuring an italicized editorial summary and classic flow.',
    layoutType: 'magazine',
    sidebarWidthPct: 31,
    headerStyle: 'framed',
    sectionStyle: 'accent-title',
    bulletStyle: 'disc',
    skillStyle: 'comma',
    fontKey: 'source-serif',
    density: 'airy',
    paletteId: 'olive-earth',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'framed',
    recommendedPhotoPosition: 'header-left',
    atsScore: 97,
  },
  {
    name: 'Soft Surface Bento Cards',
    archetypeTag: 'Split Cards',
    category: 'Two-Tone',
    description: 'Split contact header resting above floating elevated white cards on a subtle tinted canvas.',
    layoutType: 'cards',
    sidebarWidthPct: 32,
    headerStyle: 'split',
    sectionStyle: 'filled-bar',
    bulletStyle: 'square',
    skillStyle: 'dots',
    fontKey: 'dm-sans',
    density: 'normal',
    paletteId: 'slate-teal',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'circle',
    recommendedPhotoPosition: 'header-right',
    atsScore: 96,
  },
  {
    name: 'Serif Monogram Portrait',
    archetypeTag: 'Monogram Photo',
    category: 'Photo-First',
    description: 'Framed initials monogram paired with an oval executive headshot and crisp tag skills.',
    layoutType: 'monogram',
    sidebarWidthPct: 33,
    headerStyle: 'framed',
    sectionStyle: 'double-rule',
    bulletStyle: 'disc',
    skillStyle: 'tags',
    fontKey: 'playfair',
    density: 'normal',
    paletteId: 'crimson-editorial',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'oval',
    recommendedPhotoPosition: 'header-right',
    atsScore: 97,
  },
  {
    name: 'Swiss Photo Index',
    archetypeTag: 'Swiss Photo',
    category: 'Minimal',
    description: 'Strict Swiss left-label column grid upgraded with a sharp square studio portrait and dot skills.',
    layoutType: 'swiss-grid',
    headerStyle: 'left',
    sectionStyle: 'underline',
    bulletStyle: 'square',
    skillStyle: 'dots',
    fontKey: 'helvetica',
    density: 'normal',
    paletteId: 'royal-navy',
    defaultShowPhoto: true,
    recommendedPhotoShape: 'square',
    recommendedPhotoPosition: 'header-right',
    atsScore: 99,
  },
];

export const RESUME_FORMATS: ResumeFormatSpec[] = UNIQUE_FORMAT_SEEDS.map((seed, idx) => {
  const palette =
    RESUME_COLOR_PALETTES.find((p) => p.id === seed.paletteId) || RESUME_COLOR_PALETTES[0];
  const single = isSingleColumnLayout(seed.layoutType);
  const usesColoredHeader = layoutUsesColoredHeader({
    headerStyle: seed.headerStyle,
    layoutType: seed.layoutType,
  });

  const headerBg = usesColoredHeader
    ? palette.headerBg === '#FFFFFF'
      ? palette.primaryColor
      : palette.headerBg
    : '#FFFFFF';
  const headerText = hexLuminance(headerBg) < 145 ? '#FFFFFF' : palette.textColor;

  const sidebarBg = single
    ? '#FFFFFF'
    : seed.darkRail
      ? palette.primaryColor
      : palette.sidebarBg;
  const sidebarText = single
    ? palette.textColor
    : hexLuminance(sidebarBg) < 145
      ? '#FFFFFF'
      : palette.sidebarText;

  return {
    id: `fmt-${String(idx + 1).padStart(3, '0')}`,
    index: idx + 1,
    name: seed.name,
    archetypeTag: seed.archetypeTag,
    category: seed.category,
    description: seed.description,
    layoutType: seed.layoutType,
    sidebarWidthPct: seed.sidebarWidthPct ?? 33,
    headerStyle: seed.headerStyle,
    sectionStyle: seed.sectionStyle,
    bulletStyle: seed.bulletStyle,
    skillStyle: seed.skillStyle,
    fontKey: seed.fontKey,
    density: seed.density,
    primaryColor: palette.primaryColor,
    secondaryColor: palette.secondaryColor,
    headerBg,
    headerText,
    sidebarBg,
    sidebarText,
    pageBg: '#FFFFFF',
    textColor: palette.textColor,
    mutedColor: palette.mutedColor,
    borderColor: palette.borderColor,
    accentTint: palette.accentTint,
    atsScore: seed.atsScore ?? 96,
    defaultShowPhoto: Boolean(seed.defaultShowPhoto),
    recommendedPhotoShape: seed.recommendedPhotoShape || 'circle',
    recommendedPhotoPosition: seed.recommendedPhotoPosition || 'header-right',
  };
});

export function getResumeFormatById(id: string): ResumeFormatSpec {
  return RESUME_FORMATS.find((f) => f.id === id) || RESUME_FORMATS[0];
}

export function buildStyleFromFormat(
  format: ResumeFormatSpec,
  prev?: Partial<ResumeStyleOptions>
): ResumeStyleOptions {
  const fontSizePt = format.density === 'compact' ? 9.1 : format.density === 'airy' ? 9.8 : 9.4;
  const lineHeight = format.density === 'compact' ? 1.32 : format.density === 'airy' ? 1.5 : 1.4;
  const marginMm = format.density === 'compact' ? 10 : format.density === 'airy' ? 15 : 12;
  const sectionGapPx = format.density === 'compact' ? 12 : format.density === 'airy' ? 18 : 14;

  return {
    primaryColor: format.primaryColor,
    secondaryColor: format.secondaryColor,
    headerBg: format.headerBg,
    headerText: format.headerText,
    sidebarBg: format.sidebarBg,
    sidebarText: format.sidebarText,
    textColor: format.textColor,
    mutedColor: format.mutedColor,
    borderColor: format.borderColor,
    accentTint: format.accentTint,
    fontKey: format.fontKey,
    paperSize: prev?.paperSize || 'a4',
    fontSizePt,
    lineHeight,
    marginMm,
    sectionGapPx,
    headerStyle: format.headerStyle,
    sectionStyle: format.sectionStyle,
    bulletStyle: format.bulletStyle,
    skillStyle: format.skillStyle,
    layoutType: format.layoutType,
    sidebarWidthPct: format.sidebarWidthPct,
    showPhoto: prev?.showPhoto ?? Boolean(format.defaultShowPhoto),
    photoShape: format.recommendedPhotoShape || prev?.photoShape || 'circle',
    photoPosition: format.recommendedPhotoPosition || prev?.photoPosition || 'header-left',
    photoSizePx: prev?.photoSizePx ?? 78,
    photoFocusY: prev?.photoFocusY ?? 22,
    showIcons: prev?.showIcons ?? true,
    showDividers: prev?.showDividers ?? true,
    underlineLinks: prev?.underlineLinks ?? true,
  };
}

export function buildDefaultLayoutForType(
  layoutType: ResumeLayoutType,
  customSectionIds: Array<`custom_${string}`> = []
): ResumeLayoutState {
  if (isSingleColumnLayout(layoutType)) {
    return {
      mainOrder: [
        'summary',
        'experience',
        'skills',
        'projects',
        'education',
        'certifications',
        'languages',
        'awards',
        ...customSectionIds,
      ],
      sidebarOrder: [],
      hiddenSections: ['awards'],
    };
  }
  return {
    mainOrder: ['summary', 'experience', 'projects', ...customSectionIds],
    sidebarOrder: ['skills', 'education', 'certifications', 'languages', 'awards'],
    hiddenSections: ['awards'],
  };
}

export const DEFAULT_SECTION_TITLES: Record<ResumeCoreSectionId, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  education: 'Education',
  skills: 'Skills',
  projects: 'Key Projects',
  certifications: 'Certifications',
  languages: 'Languages',
  awards: 'Honors & Awards',
};

export const DEFAULT_RESUME_DATA: ResumeData = {
  basics: {
    fullName: 'Aarav Mehta',
    jobTitle: 'Senior Full-Stack Software Engineer',
    email: 'aarav.mehta@example.com',
    phone: '+1 (415) 555-0194',
    location: 'San Francisco, CA',
    website: 'https://aaravmehta.dev',
    linkedin: 'https://linkedin.com/in/aaravmehta',
    github: 'https://github.com/aaravmehta',
    links: [
      { id: 'lnk-1', label: 'Portfolio', url: 'https://aaravmehta.dev/work' },
    ],
    summary:
      'Product-focused Full-Stack Software Engineer with 7+ years of experience building scalable cloud platforms, high-traffic React/TypeScript interfaces, and reliable Node.js/PostgreSQL APIs. Led cross-functional teams to reduce latency by 48%, lift checkout conversion by 22%, and mentor 12 engineers.',
    photoDataUrl: '',
  },
  sectionTitles: { ...DEFAULT_SECTION_TITLES },
  experience: [
    {
      id: 'exp-1',
      role: 'Senior Software Engineer',
      company: 'Northstar Cloud Systems',
      location: 'San Francisco, CA',
      startDate: 'Mar 2022',
      endDate: 'Present',
      current: true,
      bullets: [
        'Architected a multi-tenant React and Node.js billing engine serving 420,000+ active accounts with 99.98% uptime.',
        'Reduced API p95 response time by 48% by introducing PostgreSQL composite indexes and Redis query caching.',
        'Led migration from legacy monolith to modular TypeScript services, cutting weekly deployment time from 45 min to 6 min.',
      ],
    },
    {
      id: 'exp-2',
      role: 'Software Engineer',
      company: 'BrightPath Analytics',
      location: 'Austin, TX',
      startDate: 'Jul 2019',
      endDate: 'Feb 2022',
      current: false,
      bullets: [
        'Built interactive dashboard and CSV/PDF export workflows used daily by 18,000+ enterprise analysts.',
        'Increased customer activation by 22% after redesigning the onboarding wizard and automating email verification.',
        'Mentored 6 junior engineers through structured code reviews, design docs, and automated Playwright test coverage.',
      ],
    },
  ],
  education: [
    {
      id: 'edu-1',
      degree: 'B.S. in Computer Science',
      school: 'University of Texas at Austin',
      location: 'Austin, TX',
      startDate: '2015',
      endDate: '2019',
      gpa: '3.8 / 4.0',
      details: 'Dean’s List · Distributed Systems & Human-Computer Interaction',
    },
  ],
  skills: [
    {
      id: 'sk-1',
      category: 'Languages & Web',
      items: ['TypeScript', 'JavaScript', 'React', 'Next.js', 'HTML5', 'Tailwind CSS'],
      level: 5,
    },
    {
      id: 'sk-2',
      category: 'Backend & Data',
      items: ['Node.js', 'Express', 'PostgreSQL', 'MySQL', 'Redis', 'REST APIs'],
      level: 5,
    },
    {
      id: 'sk-3',
      category: 'Cloud & Delivery',
      items: ['AWS', 'Docker', 'CI/CD', 'GitHub Actions', 'Monitoring', 'Automated Testing'],
      level: 4,
    },
  ],
  projects: [
    {
      id: 'prj-1',
      name: 'PulsePay Ledger',
      role: 'Creator & Lead Developer',
      link: 'github.com/aaravmehta/pulsepay',
      dates: '2024',
      description: 'Open-source double-entry billing engine with webhook retries and audit exports.',
      bullets: [
        'Grew to 1,800+ GitHub stars and adopted by 40+ indie SaaS teams for multi-currency invoicing.',
      ],
    },
  ],
  certifications: [
    {
      id: 'cert-1',
      name: 'AWS Certified Solutions Architect – Associate',
      issuer: 'Amazon Web Services',
      date: '2023',
      credentialId: 'AWS-SA-88412',
    },
  ],
  languages: [
    { id: 'lang-1', name: 'English', proficiency: 'Native / Bilingual', level: 5 },
    { id: 'lang-2', name: 'Hindi', proficiency: 'Native / Bilingual', level: 5 },
  ],
  awards: [
    {
      id: 'awd-1',
      title: 'Engineering Excellence Award',
      issuer: 'Northstar Cloud Systems',
      date: '2024',
      description: 'Recognized for zero-downtime billing platform launch ahead of Q4 peak.',
    },
  ],
  customSections: [],
};
