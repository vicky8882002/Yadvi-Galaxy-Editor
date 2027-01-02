import type { HeaderMenuItem, ToolOverride } from '../types.ts';
import { CONVERTER_CATEGORIES } from './converterCatalog.ts';

function categoryIconName(catId: string): string {
  switch (catId) {
    case 'pdf-office':
      return 'FileText';
    case 'pdf-image':
      return 'Image';
    case 'doc-doc':
      return 'FileEdit';
    case 'spreadsheet-data':
      return 'LayoutGrid';
    case 'presentation':
      return 'Sparkles';
    case 'image-image':
      return 'Image';
    case 'ebook':
      return 'BookOpen';
    case 'audio':
      return 'Zap';
    case 'video':
      return 'Video';
    case 'archive-utility':
      return 'Wrench';
    default:
      return 'Layers';
  }
}

export const CONVERTER_CATEGORY_MENU_ITEMS: HeaderMenuItem[] = CONVERTER_CATEGORIES.map((cat) => ({
  id: `nav-conv-cat-${cat.id}`,
  label: cat.shortLabel,
  url: `/converters/${cat.id}`,
  icon: categoryIconName(cat.id),
  description: `${cat.items.length} tools · ${cat.label}`,
  visible: true,
  openInNewTab: false,
  children: cat.items.map((tool) => ({
    id: `nav-conv-tool-${tool.id}`,
    label: tool.title,
    url: `/convert/${tool.id}`,
    icon: 'Link2',
    description: `${tool.from} → ${tool.to}`,
    visible: true,
    openInNewTab: false,
  })),
}));

export const DEFAULT_HEADER_MENU: HeaderMenuItem[] = [
  {
    id: 'nav-home',
    label: 'Home',
    url: '/',
    icon: 'Home',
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
    id: 'nav-documents',
    label: 'Documents',
    url: '/pdf-editor',
    icon: 'FileText',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [
      {
        id: 'nav-pdf-editor',
        label: 'PDF Editor',
        url: '/pdf-editor',
        icon: 'FileEdit',
        description: 'Edit text, images, signatures & export PDF',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-unlock-pdf',
        label: 'Unlock PDF',
        url: '/unlock-pdf',
        icon: 'Unlock',
        description: 'Remove password protection & download unlocked PDF',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-word-studio',
        label: 'Word Studio',
        url: '/word-studio',
        icon: 'FileText',
        description: 'Edit .docx files with auto font matching',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-invoice',
        label: 'Invoice Generator',
        url: '/invoice',
        icon: 'Receipt',
        description: 'Create, import & export PDF, DOCX, PSD invoices',
        visible: true,
        openInNewTab: false,
      },
    ],
  },
  {
    id: 'nav-converters',
    label: 'Converters',
    url: '/converters',
    icon: 'Layers',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [
      {
        id: 'nav-converters-all',
        label: 'All 78 Converters Directory',
        url: '/converters',
        icon: 'LayoutGrid',
        description: 'Browse every converter in one view',
        visible: true,
        openInNewTab: false,
      },
      ...CONVERTER_CATEGORY_MENU_ITEMS,
    ],
  },
  {
    id: 'nav-resume-group',
    label: 'Resume & ATS',
    url: '/resume-maker',
    icon: 'Sparkles',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [
      {
        id: 'nav-resume-maker',
        label: 'Resume Maker',
        url: '/resume-maker',
        icon: 'FileEdit',
        description: 'Build ATS-ready resumes with live preview',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-ats-checker',
        label: 'ATS Resume Checker',
        url: '/ats-checker',
        icon: 'ShieldCheck',
        description: 'Check score across 36 job portals & boost',
        visible: true,
        openInNewTab: false,
      },
    ],
  },
  {
    id: 'nav-image-tools',
    label: 'Image Tools',
    url: '/background-remover',
    icon: 'Image',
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
        description: 'Resize by px, cm, inch, mm, % & KB',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-bulk-resizer',
        label: 'Bulk Resize & Rename (100)',
        url: '/bulk-image-resizer',
        icon: 'Images',
        description: 'Resize & rename up to 100 images',
        visible: true,
        openInNewTab: false,
      },
    ],
  },
  {
    id: 'nav-pricing',
    label: 'Pricing',
    url: '/pricing',
    icon: 'Tag',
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
    id: 'nav-more',
    label: 'More',
    url: '/blog',
    icon: 'LayoutGrid',
    color: '',
    activeColor: '',
    fontFamily: '',
    fontSize: 14,
    fontWeight: 500,
    openInNewTab: false,
    visible: true,
    children: [
      {
        id: 'nav-vault',
        label: 'Wallet & Files',
        url: '/vault',
        icon: 'Clock',
        description: 'Saved exports, QR links & cloud drives',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-blog',
        label: 'Blog & Tutorials',
        url: '/blog',
        icon: 'Newspaper',
        description: 'Guides, updates & document tips',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-store',
        label: 'Store & Credit Packs',
        url: '/store',
        icon: 'Zap',
        description: 'Buy credit packs & single-file unlocks',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-forum',
        label: 'Forum & Support Tickets',
        url: '/forum',
        icon: 'MessageSquare',
        description: 'Raise tickets, report issues & suggest updates',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-contact',
        label: 'Contact Us',
        url: '/contact',
        icon: 'Mail',
        description: 'Email, phone, WhatsApp & inquiry form',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-privacy-policy',
        label: 'Privacy Policy',
        url: '/privacy-policy',
        icon: 'Lock',
        description: 'DPDP Act & GDPR data protection',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-terms',
        label: 'Terms & Conditions',
        url: '/terms-and-conditions',
        icon: 'BookOpen',
        description: 'Usage rules & file retention policy',
        visible: true,
        openInNewTab: false,
      },
      {
        id: 'nav-refund-policy',
        label: 'Refund Policy',
        url: '/refund-policy',
        icon: 'Info',
        description: 'Billing & no-refund terms',
        visible: true,
        openInNewTab: false,
      },
    ],
  },
];

export const MENU_ICON_OPTIONS = [
  '',
  'Home',
  'FileText',
  'FileEdit',
  'Receipt',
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
  'MessageSquare',
  'HelpCircle',
  'Info',
  'Lock',
  'Unlock',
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
