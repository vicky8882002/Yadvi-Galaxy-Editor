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
    name: 'Petrol Dark Sidebar',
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
  'Compact',
  'Photo-First',
  'Two-Tone',
  'Bold Banner',
  'Editorial',
  'Infographic',
  'Student',
  'Healthcare',
  'Finance',
  'Sales',
  'Design',
];

const BASE_CATEGORIES = [
  'Classic',
  'Modern',
  'Executive',
  'Technical',
  'Left Sidebar',
  'Right Sidebar',
  'Minimal',
  'Creative',
  'Academic',
  'Compact',
] as const satisfies readonly ResumeFormatCategory[];

const CATEGORY_META: Record<
  (typeof BASE_CATEGORIES)[number],
  {
    names: string[];
    layoutType: ResumeLayoutType;
    headerStyles: ResumeHeaderStyle[];
    sectionStyles: ResumeSectionTitleStyle[];
    bulletStyles: ResumeBulletStyle[];
    skillStyles: ResumeSkillStyle[];
    fonts: ResumeFontKey[];
    density: 'compact' | 'normal' | 'airy';
    paletteIds: string[];
    sidebarWidths: number[];
    descPrefix: string;
  }
> = {
  Classic: {
    names: [
      'Harvard ATS Standard',
      'Wall Street Classic',
      'Merit Single Column',
      'Oxford Chronological',
      'Geneva Traditional',
      'Sterling Heritage',
      'Civic Standard',
      'Beacon Formal',
      'Pinnacle Straight',
      'Keystone Ledger',
    ],
    layoutType: 'single',
    headerStyles: ['center', 'left', 'minimal-rule', 'center', 'left', 'framed', 'minimal-rule', 'center', 'left', 'center'],
    sectionStyles: ['underline', 'caps-rule', 'double-rule', 'underline', 'caps-rule', 'double-rule', 'underline', 'caps-rule', 'underline', 'caps-rule'],
    bulletStyles: ['disc', 'disc', 'dash', 'disc', 'square', 'disc', 'disc', 'dash', 'disc', 'disc'],
    skillStyles: ['comma', 'columns', 'plain', 'comma', 'columns', 'comma', 'plain', 'columns', 'comma', 'plain'],
    fonts: ['georgia', 'helvetica', 'source-serif', 'merriweather', 'georgia', 'lora', 'helvetica', 'georgia', 'source-serif', 'helvetica'],
    density: 'normal',
    paletteIds: ['graphite-pure', 'obsidian-ink', 'burgundy-legal', 'royal-navy', 'obsidian-ink', 'bronze-gold', 'graphite-pure', 'royal-navy', 'charcoal-dark', 'obsidian-ink'],
    sidebarWidths: [32],
    descPrefix: 'Clean single-column chronological format built for strict ATS parsers.',
  },
  Modern: {
    names: [
      'Linear Clean',
      'Horizon Accent',
      'Studio Grid',
      'Pulse Crisp',
      'Arc Balanced',
      'Clarity Pro',
      'Nova Editorial',
      'Prism Minimal',
      'Verve Single',
      'Vertex Modern',
    ],
    layoutType: 'single',
    headerStyles: ['split', 'accent-top', 'left', 'banner', 'split', 'accent-top', 'left', 'split', 'banner', 'accent-top'],
    sectionStyles: ['accent-title', 'underline', 'filled-bar', 'caps-rule', 'accent-title', 'boxed-label', 'underline', 'filled-bar', 'accent-title', 'caps-rule'],
    bulletStyles: ['disc', 'chevron', 'disc', 'dash', 'square', 'disc', 'chevron', 'disc', 'dash', 'disc'],
    skillStyles: ['tags', 'columns', 'comma', 'tags', 'bars', 'columns', 'tags', 'plain', 'comma', 'tags'],
    fonts: ['plus-jakarta', 'dm-sans', 'manrope', 'plus-jakarta', 'dm-sans', 'manrope', 'helvetica', 'plus-jakarta', 'dm-sans', 'manrope'],
    density: 'normal',
    paletteIds: ['cobalt-tech', 'crimson-editorial', 'slate-teal', 'royal-navy', 'indigo-slate', 'forest-emerald', 'nordic-blue', 'plum-creative', 'obsidian-ink', 'terracotta-warm'],
    sidebarWidths: [32],
    descPrefix: 'Crisp single-column layout with modern hierarchy and selectable vector text.',
  },
  Executive: {
    names: [
      'Boardroom Director',
      'VP Strategy',
      'C-Suite Ledger',
      'Summit Leadership',
      'Monarch Senior',
      'Advisory Brief',
      'Capital Partner',
      'Sovereign Suite',
      'Apex Principal',
      'Crown Executive',
    ],
    layoutType: 'single',
    headerStyles: ['dark-header', 'center', 'framed', 'dark-header', 'split', 'minimal-rule', 'banner', 'center', 'dark-header', 'framed'],
    sectionStyles: ['double-rule', 'caps-rule', 'underline', 'caps-rule', 'double-rule', 'underline', 'accent-title', 'double-rule', 'caps-rule', 'underline'],
    bulletStyles: ['square', 'disc', 'dash', 'square', 'disc', 'disc', 'square', 'dash', 'disc', 'disc'],
    skillStyles: ['columns', 'comma', 'columns', 'plain', 'columns', 'comma', 'columns', 'plain', 'columns', 'comma'],
    fonts: ['playfair', 'georgia', 'lora', 'source-serif', 'merriweather', 'georgia', 'plus-jakarta', 'playfair', 'lora', 'source-serif'],
    density: 'airy',
    paletteIds: ['charcoal-dark', 'royal-navy', 'bronze-gold', 'obsidian-ink', 'burgundy-legal', 'graphite-pure', 'nordic-blue', 'charcoal-dark', 'forest-emerald', 'indigo-slate'],
    sidebarWidths: [32],
    descPrefix: 'High-authority executive format highlighting leadership impact and metrics.',
  },
  Technical: {
    names: [
      'Staff Engineer ATS',
      'Systems Architect',
      'Full-Stack Compact',
      'DevOps Terminal',
      'ML Research Sheet',
      'Backend Precision',
      'Product Engineer',
      'Cloud Infra Brief',
      'Security Analyst',
      'Data Science Grid',
    ],
    layoutType: 'single',
    headerStyles: ['left', 'split', 'accent-top', 'dark-header', 'minimal-rule', 'left', 'split', 'banner', 'left', 'accent-top'],
    sectionStyles: ['caps-rule', 'filled-bar', 'underline', 'boxed-label', 'caps-rule', 'accent-title', 'underline', 'filled-bar', 'caps-rule', 'boxed-label'],
    bulletStyles: ['dash', 'chevron', 'disc', 'dash', 'square', 'dash', 'disc', 'chevron', 'square', 'dash'],
    skillStyles: ['columns', 'tags', 'comma', 'plain', 'columns', 'tags', 'comma', 'columns', 'tags', 'plain'],
    fonts: ['ibm-mono', 'manrope', 'plus-jakarta', 'ibm-mono', 'dm-sans', 'manrope', 'helvetica', 'ibm-mono', 'plus-jakarta', 'dm-sans'],
    density: 'compact',
    paletteIds: ['cobalt-tech', 'charcoal-dark', 'slate-teal', 'obsidian-ink', 'indigo-slate', 'nordic-blue', 'forest-emerald', 'petrol-dark', 'graphite-pure', 'royal-navy'],
    sidebarWidths: [32],
    descPrefix: 'Built for engineering, cloud, and data roles with clean technical skill grouping.',
  },
  'Left Sidebar': {
    names: [
      'Left Rail Classic',
      'Left Rail Dark Slate',
      'Left Rail Navy',
      'Left Rail Petrol',
      'Left Rail Emerald',
      'Left Rail Crimson',
      'Left Rail Nordic',
      'Left Rail Plum',
      'Left Rail Bronze',
      'Left Rail Compact',
    ],
    layoutType: 'sidebar-left',
    headerStyles: ['left', 'split', 'accent-top', 'left', 'banner', 'minimal-rule', 'left', 'accent-top', 'split', 'left'],
    sectionStyles: ['caps-rule', 'underline', 'accent-title', 'filled-bar', 'caps-rule', 'underline', 'boxed-label', 'accent-title', 'double-rule', 'underline'],
    bulletStyles: ['disc', 'dash', 'disc', 'chevron', 'disc', 'square', 'disc', 'dash', 'disc', 'disc'],
    skillStyles: ['bars', 'dots', 'tags', 'bars', 'plain', 'dots', 'tags', 'bars', 'columns', 'comma'],
    fonts: ['plus-jakarta', 'manrope', 'dm-sans', 'plus-jakarta', 'helvetica', 'lora', 'dm-sans', 'manrope', 'georgia', 'plus-jakarta'],
    density: 'normal',
    paletteIds: ['obsidian-ink', 'charcoal-dark', 'royal-navy', 'petrol-dark', 'forest-emerald', 'crimson-editorial', 'nordic-blue', 'plum-creative', 'bronze-gold', 'cobalt-tech'],
    sidebarWidths: [31, 33, 32, 34, 32, 30, 33, 32, 34, 30],
    descPrefix: 'Two-column format with draggable Left Sidebar and Main Experience area.',
  },
  'Right Sidebar': {
    names: [
      'Right Rail Modern',
      'Right Rail Executive',
      'Right Rail Teal',
      'Right Rail Indigo',
      'Right Rail Burgundy',
      'Right Rail Forest',
      'Right Rail Charcoal',
      'Right Rail Sienna',
      'Right Rail Steel',
      'Right Rail Minimal',
    ],
    layoutType: 'sidebar-right',
    headerStyles: ['left', 'split', 'banner', 'accent-top', 'minimal-rule', 'left', 'dark-header', 'split', 'left', 'minimal-rule'],
    sectionStyles: ['underline', 'caps-rule', 'accent-title', 'filled-bar', 'double-rule', 'underline', 'caps-rule', 'accent-title', 'boxed-label', 'underline'],
    bulletStyles: ['disc', 'square', 'disc', 'dash', 'disc', 'chevron', 'disc', 'dash', 'square', 'disc'],
    skillStyles: ['tags', 'bars', 'dots', 'columns', 'plain', 'bars', 'tags', 'dots', 'comma', 'plain'],
    fonts: ['dm-sans', 'plus-jakarta', 'manrope', 'helvetica', 'georgia', 'plus-jakarta', 'manrope', 'lora', 'dm-sans', 'source-serif'],
    density: 'normal',
    paletteIds: ['cobalt-tech', 'royal-navy', 'slate-teal', 'indigo-slate', 'burgundy-legal', 'forest-emerald', 'charcoal-dark', 'terracotta-warm', 'nordic-blue', 'graphite-pure'],
    sidebarWidths: [31, 33, 32, 34, 30, 32, 34, 32, 33, 30],
    descPrefix: 'Two-column layout reading Main Content first with draggable Right Sidebar.',
  },
  Minimal: {
    names: [
      'Whitespace Pure',
      'Swiss Baseline',
      'Quiet Airy',
      'Typographic Hairline',
      'Monochrome Sheet',
      'Gallery Clean',
      'Nordic Light',
      'Feather Note',
      'Paper First',
      'Zero Clutter',
    ],
    layoutType: 'single',
    headerStyles: ['minimal-rule', 'left', 'center', 'minimal-rule', 'left', 'split', 'minimal-rule', 'center', 'left', 'minimal-rule'],
    sectionStyles: ['clean-space', 'underline', 'clean-space', 'caps-rule', 'clean-space', 'underline', 'clean-space', 'accent-title', 'clean-space', 'underline'],
    bulletStyles: ['dash', 'disc', 'dash', 'disc', 'dash', 'disc', 'dash', 'disc', 'dash', 'disc'],
    skillStyles: ['comma', 'plain', 'comma', 'columns', 'plain', 'comma', 'plain', 'comma', 'columns', 'plain'],
    fonts: ['dm-sans', 'helvetica', 'lora', 'manrope', 'plus-jakarta', 'source-serif', 'dm-sans', 'georgia', 'helvetica', 'manrope'],
    density: 'airy',
    paletteIds: ['graphite-pure', 'obsidian-ink', 'charcoal-dark', 'olive-earth', 'graphite-pure', 'slate-teal', 'nordic-blue', 'obsidian-ink', 'bronze-gold', 'graphite-pure'],
    sidebarWidths: [31],
    descPrefix: 'Ultra-clean typographic format with generous breathing room and zero distractions.',
  },
  Creative: {
    names: [
      'Coral Banner Studio',
      'Editorial Magazine',
      'Midnight Split',
      'Plum Portfolio',
      'Teal Contrast',
      'Sienna Craft',
      'Indigo Poster',
      'Emerald Feature',
      'Bronze Atelier',
      'Crimson Showcase',
    ],
    layoutType: 'sidebar-left',
    headerStyles: ['banner', 'dark-header', 'banner', 'split', 'dark-header', 'banner', 'dark-header', 'banner', 'accent-top', 'banner'],
    sectionStyles: ['filled-bar', 'accent-title', 'boxed-label', 'underline', 'filled-bar', 'accent-title', 'boxed-label', 'filled-bar', 'accent-title', 'boxed-label'],
    bulletStyles: ['chevron', 'disc', 'square', 'chevron', 'disc', 'square', 'chevron', 'disc', 'square', 'chevron'],
    skillStyles: ['bars', 'tags', 'dots', 'bars', 'tags', 'dots', 'bars', 'tags', 'dots', 'bars'],
    fonts: ['playfair', 'plus-jakarta', 'dm-sans', 'manrope', 'plus-jakarta', 'lora', 'manrope', 'dm-sans', 'playfair', 'plus-jakarta'],
    density: 'normal',
    paletteIds: ['crimson-editorial', 'obsidian-ink', 'charcoal-dark', 'plum-creative', 'petrol-dark', 'terracotta-warm', 'indigo-slate', 'forest-emerald', 'bronze-gold', 'crimson-editorial'],
    sidebarWidths: [33, 32, 34, 31, 33, 32, 34, 31, 33, 32],
    descPrefix: 'Distinctive editorial color header and draggable sidebar with full ATS text layer.',
  },
  Academic: {
    names: [
      'University CV Full',
      'Research Fellow',
      'Medical Residency',
      'Law Clerk Formal',
      'Faculty Tenure',
      'PhD Dissertation',
      'Policy Analyst',
      'Clinical Specialist',
      'Journal Editor',
      'Grant Investigator',
    ],
    layoutType: 'single',
    headerStyles: ['center', 'left', 'minimal-rule', 'center', 'left', 'minimal-rule', 'center', 'left', 'framed', 'center'],
    sectionStyles: ['double-rule', 'underline', 'caps-rule', 'double-rule', 'underline', 'caps-rule', 'double-rule', 'underline', 'caps-rule', 'double-rule'],
    bulletStyles: ['disc', 'disc', 'dash', 'disc', 'disc', 'dash', 'disc', 'disc', 'dash', 'disc'],
    skillStyles: ['plain', 'comma', 'columns', 'plain', 'comma', 'plain', 'columns', 'comma', 'plain', 'comma'],
    fonts: ['source-serif', 'georgia', 'merriweather', 'source-serif', 'lora', 'georgia', 'merriweather', 'source-serif', 'georgia', 'lora'],
    density: 'normal',
    paletteIds: ['obsidian-ink', 'burgundy-legal', 'nordic-blue', 'graphite-pure', 'forest-emerald', 'royal-navy', 'olive-earth', 'slate-teal', 'burgundy-legal', 'charcoal-dark'],
    sidebarWidths: [31],
    descPrefix: 'Formal multi-section curriculum vitae format ideal for academia, medicine, and law.',
  },
  Compact: {
    names: [
      'One-Page Graduate',
      'Fast Scan Entry',
      'Dense Metrics Pro',
      'Startup Sprint',
      'Operations Tight',
      'Internship Starter',
      'Sales Quota Sheet',
      'Support Lead Brief',
      'Analyst One-Pager',
      'Universal Rapid',
    ],
    layoutType: 'single',
    headerStyles: ['split', 'left', 'accent-top', 'split', 'banner', 'left', 'dark-header', 'split', 'minimal-rule', 'left'],
    sectionStyles: ['caps-rule', 'underline', 'filled-bar', 'accent-title', 'caps-rule', 'underline', 'filled-bar', 'caps-rule', 'underline', 'accent-title'],
    bulletStyles: ['disc', 'dash', 'disc', 'chevron', 'disc', 'dash', 'square', 'disc', 'dash', 'disc'],
    skillStyles: ['comma', 'columns', 'tags', 'comma', 'columns', 'tags', 'comma', 'columns', 'plain', 'comma'],
    fonts: ['helvetica', 'plus-jakarta', 'dm-sans', 'manrope', 'helvetica', 'plus-jakarta', 'dm-sans', 'helvetica', 'manrope', 'plus-jakarta'],
    density: 'compact',
    paletteIds: ['royal-navy', 'cobalt-tech', 'obsidian-ink', 'crimson-editorial', 'forest-emerald', 'slate-teal', 'charcoal-dark', 'indigo-slate', 'nordic-blue', 'graphite-pure'],
    sidebarWidths: [30],
    descPrefix: 'Space-efficient single-page resume designed to pack maximum impact on one sheet.',
  },
};

const paletteMap = new Map<string, ResumeColorPalette>(
  RESUME_COLOR_PALETTES.map((p) => [p.id, p])
);

export const RESUME_FORMATS: ResumeFormatSpec[] = (() => {
  const list: ResumeFormatSpec[] = [];
  let idx = 1;
  // Original 100 formats (fmt-001 to fmt-100) preserved intact
  for (const category of BASE_CATEGORIES) {
    const meta = CATEGORY_META[category];
    for (let i = 0; i < 10; i++) {
      const palette = paletteMap.get(meta.paletteIds[i]) || RESUME_COLOR_PALETTES[0];
      const headerStyle = meta.headerStyles[i];
      const isDarkHeader = headerStyle === 'banner' || headerStyle === 'dark-header';
      const isTwoCol = meta.layoutType !== 'single';
      const headerBg = isDarkHeader
        ? palette.headerBg === '#FFFFFF'
          ? palette.primaryColor
          : palette.headerBg
        : '#FFFFFF';
      const headerText = isDarkHeader ? '#FFFFFF' : palette.textColor;

      const isDarkRail = isTwoCol && (i % 3 === 1 || (category === 'Creative' && i % 2 === 1));
      const sidebarBg = isTwoCol
        ? isDarkRail
          ? palette.primaryColor
          : palette.sidebarBg
        : '#FFFFFF';
      const sidebarText = isTwoCol
        ? isDarkRail
          ? '#FFFFFF'
          : palette.sidebarText
        : palette.textColor;

      list.push({
        id: `fmt-${String(idx).padStart(3, '0')}`,
        index: idx,
        name: meta.names[i],
        category,
        description: meta.descPrefix,
        layoutType: meta.layoutType,
        sidebarWidthPct: meta.sidebarWidths[i % meta.sidebarWidths.length],
        headerStyle,
        sectionStyle: meta.sectionStyles[i],
        bulletStyle: meta.bulletStyles[i],
        skillStyle: meta.skillStyles[i],
        fontKey: meta.fonts[i],
        density: meta.density,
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
        atsScore: 100,
        defaultShowPhoto: false,
        recommendedPhotoShape: i % 2 === 0 ? 'circle' : 'rounded',
        recommendedPhotoPosition: isTwoCol ? 'sidebar-top' : headerStyle === 'center' ? 'center' : 'header-left',
      });
      idx++;
    }
  }

  // Additional 200 formats (fmt-101 to fmt-300) across 10 specialized categories (20 each)
  const EXTRA_CATS: Array<{
    category: ResumeFormatCategory;
    baseNames: string[];
    layouts: ResumeLayoutType[];
    headerStyles: ResumeHeaderStyle[];
    sectionStyles: ResumeSectionTitleStyle[];
    bulletStyles: ResumeBulletStyle[];
    skillStyles: ResumeSkillStyle[];
    fonts: ResumeFontKey[];
    densities: Array<'compact' | 'normal' | 'airy'>;
    photoShapes: ResumePhotoShape[];
    photoPositions: ResumePhotoPosition[];
    defaultShowPhoto: boolean;
    desc: string;
    darkRailEvery: number;
  }> = [
    {
      category: 'Photo-First',
      baseNames: [
        'Portrait Left', 'Circle Spotlight', 'Arch Editorial', 'Hexagon Studio', 'Oval Classic',
        'Framed Headshot', 'Executive Portrait', 'Rounded Rail', 'Gallery Face', 'Signature Profile',
      ],
      layouts: ['sidebar-left', 'sidebar-right', 'single'],
      headerStyles: ['split', 'left', 'banner', 'center', 'dark-header'],
      sectionStyles: ['underline', 'accent-title', 'filled-bar', 'caps-rule'],
      bulletStyles: ['disc', 'chevron', 'dash', 'square'],
      skillStyles: ['bars', 'tags', 'dots', 'columns'],
      fonts: ['plus-jakarta', 'dm-sans', 'manrope', 'lora', 'playfair'],
      densities: ['normal', 'airy', 'normal'],
      photoShapes: ['circle', 'rounded', 'portrait', 'oval', 'arch', 'hexagon', 'framed', 'square'],
      photoPositions: ['sidebar-top', 'header-left', 'header-right', 'center'],
      defaultShowPhoto: true,
      desc: 'Designed to showcase a crisp headshot with balanced typography and selectable ATS text.',
      darkRailEvery: 2,
    },
    {
      category: 'Two-Tone',
      baseNames: [
        'Split Contrast', 'Dual Shade', 'Bicolor Edge', 'Inverted Rail', 'Midnight Split',
        'Harbor Panel', 'Slate Horizon', 'Emerald Column', 'Crimson Contrast', 'Bronze Duplex',
      ],
      layouts: ['sidebar-left', 'sidebar-right'],
      headerStyles: ['dark-header', 'banner', 'left', 'accent-top', 'split'],
      sectionStyles: ['filled-bar', 'caps-rule', 'underline', 'boxed-label'],
      bulletStyles: ['square', 'chevron', 'disc', 'dash'],
      skillStyles: ['bars', 'dots', 'tags', 'plain'],
      fonts: ['manrope', 'plus-jakarta', 'dm-sans', 'helvetica', 'source-serif'],
      densities: ['normal', 'compact'],
      photoShapes: ['rounded', 'circle', 'square', 'framed'],
      photoPositions: ['sidebar-top', 'header-right', 'header-left'],
      defaultShowPhoto: true,
      desc: 'High-contrast two-tone composition pairing a structured sidebar with clean body text.',
      darkRailEvery: 1,
    },
    {
      category: 'Bold Banner',
      baseNames: [
        'Hero Masthead', 'Summit Stripe', 'Command Header', 'Headline Block', 'Apex Crown',
        'Vista Band', 'Prime Crest', 'Flagship Bar', 'Vanguard Top', 'Signal Banner',
      ],
      layouts: ['single', 'sidebar-left', 'sidebar-right'],
      headerStyles: ['banner', 'dark-header'],
      sectionStyles: ['accent-title', 'underline', 'filled-bar', 'double-rule'],
      bulletStyles: ['disc', 'chevron', 'square', 'dash'],
      skillStyles: ['tags', 'columns', 'bars', 'comma'],
      fonts: ['playfair', 'plus-jakarta', 'manrope', 'dm-sans', 'merriweather'],
      densities: ['normal', 'airy'],
      photoShapes: ['circle', 'rounded', 'framed', 'oval'],
      photoPositions: ['header-left', 'header-right', 'center'],
      defaultShowPhoto: false,
      desc: 'Commanding full-width header banner that anchors your name, title, and clickable links.',
      darkRailEvery: 3,
    },
    {
      category: 'Editorial',
      baseNames: [
        'Broadsheet', 'Journal Folio', 'Monocle Print', 'Review Serif', 'Gazette Sheet',
        'Chronicle', 'Press Proof', 'Edition Column', 'Anthology', 'Almanac',
      ],
      layouts: ['single', 'sidebar-right'],
      headerStyles: ['minimal-rule', 'center', 'framed', 'left'],
      sectionStyles: ['double-rule', 'clean-space', 'underline', 'accent-title'],
      bulletStyles: ['dash', 'disc', 'square'],
      skillStyles: ['plain', 'comma', 'columns'],
      fonts: ['lora', 'source-serif', 'merriweather', 'playfair', 'georgia'],
      densities: ['airy', 'normal'],
      photoShapes: ['portrait', 'oval', 'arch', 'framed'],
      photoPositions: ['header-right', 'center', 'header-left'],
      defaultShowPhoto: false,
      desc: 'Magazine-inspired serif hierarchy ideal for writers, leaders, strategists, and editors.',
      darkRailEvery: 4,
    },
    {
      category: 'Infographic',
      baseNames: [
        'Metric Meter', 'Skill Matrix', 'Progress Rail', 'Signal Grid', 'Data Profile',
        'Rating Bar', 'Score Sheet', 'Visual Index', 'Charted CV', 'Vector Stat',
      ],
      layouts: ['sidebar-left', 'sidebar-right'],
      headerStyles: ['accent-top', 'banner', 'split', 'dark-header'],
      sectionStyles: ['filled-bar', 'boxed-label', 'caps-rule'],
      bulletStyles: ['chevron', 'square', 'disc'],
      skillStyles: ['bars', 'dots', 'tags'],
      fonts: ['dm-sans', 'plus-jakarta', 'manrope', 'ibm-mono'],
      densities: ['compact', 'normal'],
      photoShapes: ['hexagon', 'circle', 'rounded', 'square'],
      photoPositions: ['sidebar-top', 'header-left'],
      defaultShowPhoto: true,
      desc: 'Visual skill bars, dot ratings, and structured chips paired with clean ATS PDF output.',
      darkRailEvery: 2,
    },
    {
      category: 'Student',
      baseNames: [
        'Campus Ready', 'Fresh Grad', 'Internship Hub', 'Scholarship CV', 'Junior Dev',
        'Honors Track', 'Capstone One', 'Fellowship', 'First Role', 'Career Launch',
      ],
      layouts: ['single', 'sidebar-left'],
      headerStyles: ['left', 'center', 'accent-top', 'split'],
      sectionStyles: ['underline', 'filled-bar', 'caps-rule', 'accent-title'],
      bulletStyles: ['disc', 'dash', 'chevron'],
      skillStyles: ['tags', 'comma', 'columns', 'dots'],
      fonts: ['plus-jakarta', 'dm-sans', 'helvetica', 'manrope'],
      densities: ['compact', 'normal'],
      photoShapes: ['circle', 'rounded', 'square'],
      photoPositions: ['header-left', 'header-right', 'sidebar-top'],
      defaultShowPhoto: false,
      desc: 'Balanced single-page layout emphasizing education, projects, certifications, and links.',
      darkRailEvery: 3,
    },
    {
      category: 'Healthcare',
      baseNames: [
        'Clinical Care', 'Hospital Staff', 'Nurse Lead', 'Physician CV', 'Medical Brief',
        'Therapy Pro', 'Lab Scientist', 'Dental Studio', 'Public Health', 'Care Director',
      ],
      layouts: ['single', 'sidebar-left', 'sidebar-right'],
      headerStyles: ['left', 'accent-top', 'minimal-rule', 'center', 'banner'],
      sectionStyles: ['underline', 'caps-rule', 'double-rule', 'filled-bar'],
      bulletStyles: ['disc', 'square', 'dash'],
      skillStyles: ['comma', 'columns', 'plain'],
      fonts: ['source-serif', 'helvetica', 'georgia', 'dm-sans', 'lora'],
      densities: ['normal', 'compact'],
      photoShapes: ['rounded', 'circle', 'portrait', 'framed'],
      photoPositions: ['header-right', 'header-left', 'sidebar-top'],
      defaultShowPhoto: true,
      desc: 'Clean, reassuring format for medical, nursing, clinical, and allied health professionals.',
      darkRailEvery: 4,
    },
    {
      category: 'Finance',
      baseNames: [
        'Audit Partner', 'Equity Analyst', 'Banking Core', 'Treasury Lead', 'Advisory Line',
        'Actuary Sheet', 'CPA Formal', 'Wealth Advisor', 'Risk Officer', 'Portfolio VP',
      ],
      layouts: ['single', 'sidebar-right'],
      headerStyles: ['center', 'framed', 'minimal-rule', 'left', 'dark-header'],
      sectionStyles: ['double-rule', 'caps-rule', 'underline'],
      bulletStyles: ['disc', 'square', 'dash'],
      skillStyles: ['columns', 'comma', 'plain'],
      fonts: ['georgia', 'source-serif', 'merriweather', 'helvetica', 'lora'],
      densities: ['compact', 'normal'],
      photoShapes: ['framed', 'square', 'portrait', 'rounded'],
      photoPositions: ['header-right', 'header-left'],
      defaultShowPhoto: false,
      desc: 'Conservative, metric-focused layout built for banking, accounting, consulting, and law.',
      darkRailEvery: 5,
    },
    {
      category: 'Sales',
      baseNames: [
        'Quota Closer', 'Revenue Lead', 'Account Exec', 'Growth SDR', 'Channel Pro',
        'BD Director', 'Pipeline Star', 'Client Success', 'Territory VP', 'Enterprise AE',
      ],
      layouts: ['sidebar-left', 'single', 'sidebar-right'],
      headerStyles: ['banner', 'split', 'accent-top', 'dark-header'],
      sectionStyles: ['filled-bar', 'accent-title', 'caps-rule', 'boxed-label'],
      bulletStyles: ['chevron', 'disc', 'square'],
      skillStyles: ['tags', 'bars', 'columns', 'comma'],
      fonts: ['plus-jakarta', 'manrope', 'dm-sans', 'helvetica'],
      densities: ['compact', 'normal'],
      photoShapes: ['circle', 'rounded', 'oval', 'hexagon'],
      photoPositions: ['header-left', 'sidebar-top', 'header-right'],
      defaultShowPhoto: true,
      desc: 'Impact-driven layout that puts revenue targets, awards, and LinkedIn links up front.',
      darkRailEvery: 2,
    },
    {
      category: 'Design',
      baseNames: [
        'Atelier Grid', 'Art Director', 'UX Showcase', 'Brand Studio', 'Motion Craft',
        'Type Foundry', 'Visual Lead', 'Product Craft', 'Gallery Folio', 'Poster Layout',
      ],
      layouts: ['sidebar-left', 'sidebar-right', 'single'],
      headerStyles: ['split', 'banner', 'minimal-rule', 'dark-header', 'accent-top'],
      sectionStyles: ['clean-space', 'accent-title', 'boxed-label', 'filled-bar'],
      bulletStyles: ['dash', 'chevron', 'disc'],
      skillStyles: ['tags', 'dots', 'bars', 'plain'],
      fonts: ['playfair', 'dm-sans', 'manrope', 'plus-jakarta', 'ibm-mono'],
      densities: ['airy', 'normal'],
      photoShapes: ['arch', 'oval', 'hexagon', 'portrait', 'circle', 'rounded'],
      photoPositions: ['sidebar-top', 'header-right', 'center', 'header-left'],
      defaultShowPhoto: true,
      desc: 'Expressive portfolio-ready resume with clickable showcase links and styled portrait frames.',
      darkRailEvery: 2,
    },
  ];

  const EDITION_SUFFIXES = ['I', 'II'];
  const allPalettes = RESUME_COLOR_PALETTES;

  for (let cIdx = 0; cIdx < EXTRA_CATS.length; cIdx++) {
    const cfg = EXTRA_CATS[cIdx];
    for (let i = 0; i < 20; i++) {
      const baseName = cfg.baseNames[i % cfg.baseNames.length];
      const suffix = i < 10 ? EDITION_SUFFIXES[0] : EDITION_SUFFIXES[1];
      const palette = allPalettes[(cIdx * 5 + i * 3) % allPalettes.length];
      const layoutType = cfg.layouts[i % cfg.layouts.length];
      const headerStyle = cfg.headerStyles[(i + cIdx) % cfg.headerStyles.length];
      const sectionStyle = cfg.sectionStyles[(i * 2 + cIdx) % cfg.sectionStyles.length];
      const bulletStyle = cfg.bulletStyles[i % cfg.bulletStyles.length];
      const skillStyle = cfg.skillStyles[(i + 1) % cfg.skillStyles.length];
      const fontKey = cfg.fonts[(i + cIdx) % cfg.fonts.length];
      const density = cfg.densities[i % cfg.densities.length];
      const photoShape = cfg.photoShapes[(i + cIdx) % cfg.photoShapes.length];
      const photoPosition = cfg.photoPositions[(i + (layoutType !== 'single' ? 0 : 1)) % cfg.photoPositions.length];

      const isDarkHeader = headerStyle === 'banner' || headerStyle === 'dark-header';
      const isTwoCol = layoutType !== 'single';
      const headerBg = isDarkHeader
        ? palette.headerBg === '#FFFFFF'
          ? palette.primaryColor
          : palette.headerBg
        : '#FFFFFF';
      const headerText = isDarkHeader ? '#FFFFFF' : palette.textColor;

      const isDarkRail = isTwoCol && (i % cfg.darkRailEvery === 0);
      const sidebarBg = isTwoCol
        ? isDarkRail
          ? palette.primaryColor
          : palette.sidebarBg
        : '#FFFFFF';
      const sidebarText = isTwoCol
        ? isDarkRail
          ? '#FFFFFF'
          : palette.sidebarText
        : palette.textColor;

      list.push({
        id: `fmt-${String(idx).padStart(3, '0')}`,
        index: idx,
        name: `${baseName} ${suffix}`,
        category: cfg.category,
        description: cfg.desc,
        layoutType,
        sidebarWidthPct: isTwoCol ? 30 + (i % 5) : 32,
        headerStyle,
        sectionStyle,
        bulletStyle,
        skillStyle,
        fontKey,
        density,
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
        atsScore: 100,
        defaultShowPhoto: cfg.defaultShowPhoto || i % 3 === 0,
        recommendedPhotoShape: photoShape,
        recommendedPhotoPosition:
          layoutType === 'single' && photoPosition === 'sidebar-top'
            ? headerStyle === 'center'
              ? 'center'
              : 'header-right'
            : photoPosition,
      });
      idx++;
    }
  }

  return list;
})();

export function getResumeFormatById(id: string): ResumeFormatSpec {
  return RESUME_FORMATS.find((f) => f.id === id) || RESUME_FORMATS[0];
}

export function buildStyleFromFormat(
  format: ResumeFormatSpec,
  prev?: Partial<ResumeStyleOptions>
): ResumeStyleOptions {
  const fontSizePt = format.density === 'compact' ? 9.2 : format.density === 'airy' ? 10 : 9.6;
  const lineHeight = format.density === 'compact' ? 1.32 : format.density === 'airy' ? 1.52 : 1.4;
  const marginMm = format.density === 'compact' ? 11 : format.density === 'airy' ? 16 : 13;
  const sectionGapPx = format.density === 'compact' ? 12 : format.density === 'airy' ? 20 : 15;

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
    photoFocusY: prev?.photoFocusY ?? 25,
    showIcons: prev?.showIcons ?? true,
    showDividers: prev?.showDividers ?? true,
    underlineLinks: prev?.underlineLinks ?? true,
  };
}

export function buildDefaultLayoutForType(
  layoutType: ResumeLayoutType,
  customSectionIds: Array<`custom_${string}`> = []
): ResumeLayoutState {
  if (layoutType === 'single') {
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
