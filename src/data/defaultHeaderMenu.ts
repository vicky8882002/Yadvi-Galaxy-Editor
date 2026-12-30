import type { HeaderMenuItem, ToolOverride } from '../types.ts';

export const DEFAULT_HEADER_MENU: HeaderMenuItem[] = [
  {
    id: 'nav-pdf-editor',
    label: 'PDF Editor',
    url: '/pdf-editor',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-word-studio',
    label: 'Word Studio',
    url: '/word-studio',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-resume-maker',
    label: 'Resume Maker',
    url: '/resume-maker',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-converters',
    label: 'Converters',
    url: '/converters',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-image-tools',
    label: 'Image Tools',
    url: '/background-remover',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [
      {
        id: 'nav-bg-remover',
        label: 'Background Remover',
        url: '/background-remover',
        icon: 'Eraser',
        description: 'Batch transparent PNG cutouts',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-image-resizer',
        label: 'Image Resizer',
        url: '/image-resizer',
        icon: 'Maximize2',
        description: 'Resize via px, cm, inch, mm, %',
        visible: true,
        openInNewTab: false,
      },
    ],
  },
  {
    id: 'nav-blog',
    label: 'Blog',
    url: '/blog',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-vault',
    label: 'Wallet',
    url: '/vault',
    icon: '',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
  {
    id: 'nav-admin',
    label: 'Admin',
    url: '/admin',
    icon: 'ShieldCheck',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [],
  },
];

export const MENU_ICON_OPTIONS = [
  '',
  'Home',
  'FileText',
  'FileEdit',
  'Layers',
  'Eraser',
  'Maximize2',
  'Image',
  'Video',
  'BookOpen',
  'Newspaper',
  'Clock',
  'ShieldCheck',
  'Wrench',
  'Folder',
  'Globe',
  'Link2',
  'Star',
  'Sparkles',
  'Zap',
  'Download',
  'Upload',
  'Tag',
  'Mail',
  'Phone',
  'HelpCircle',
  'Info',
  'Lock',
  'LayoutGrid',
  'Settings',
] as const;

export const MENU_FONT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: 'Theme Default', value: '' },
  { label: 'Inter', value: 'Inter' },
  { label: 'Poppins', value: 'Poppins' },
  { label: 'Roboto', value: 'Roboto' },
  { label: 'Open Sans', value: 'Open Sans' },
  { label: 'Montserrat', value: 'Montserrat' },
  { label: 'Lato', value: 'Lato' },
  { label: 'Plus Jakarta Sans', value: 'Plus Jakarta Sans' },
  { label: 'DM Sans', value: 'DM Sans' },
  { label: 'Space Grotesk', value: 'Space Grotesk' },
  { label: 'Playfair Display', value: 'Playfair Display' },
  { label: 'Merriweather', value: 'Merriweather' },
  { label: 'Georgia (Serif)', value: 'Georgia' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono' },
];

export const FONT_WEIGHT_OPTIONS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function slugifyText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function isValidSlug(raw: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw) && raw.length >= 1 && raw.length <= 80;
}

export function isSafeHexColor(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const v = raw.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(v) || /^#[0-9a-fA-F]{6}$/.test(v)) return v;
  return '';
}

export function getEffectiveToolMeta(
  toolId: string,
  defaults: { title: string; slug: string; description: string },
  overrides?: Record<string, ToolOverride> | null
) {
  const ov = overrides?.[toolId];
  const title = ov?.title?.trim() || defaults.title;
  const slug = ov?.slug && isValidSlug(ov.slug) ? ov.slug : defaults.slug;
  const description = ov?.description?.trim() || defaults.description;
  const seoTitle = ov?.seoTitle?.trim() || '';
  const seoDescription = ov?.seoDescription?.trim() || '';
  return { title, slug, description, seoTitle, seoDescription, isOverridden: Boolean(ov) };
}
