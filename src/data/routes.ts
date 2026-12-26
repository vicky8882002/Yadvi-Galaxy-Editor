import {
  CONVERTER_CATEGORIES,
  type ConverterCategory,
  type ConverterCategoryId,
  type ConverterItem,
} from './converterCatalog.ts';
import type { AppTab } from '../types.ts';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface ResolvedRoute {
  tab: AppTab;
  categoryId: ConverterCategoryId;
  toolId: string | null;
  canonicalPath: string;
  title: string;
  description: string;
  keywords: string;
  heading: string;
  breadcrumbs: BreadcrumbItem[];
  category?: ConverterCategory;
  tool?: ConverterItem;
}

export interface SeoRouteEntry {
  path: string;
  priority: string;
  changefreq: string;
  title: string;
  description: string;
}

export const CORE_TOOL_ROUTES: Array<{
  tab: AppTab;
  path: string;
  label: string;
  shortDesc: string;
  title: string;
  description: string;
}> = [
  {
    tab: 'pdf-editor',
    path: '/pdf-editor',
    label: 'PDF Editor',
    shortDesc: 'Edit text with 1,000+ fonts, attach images, draw signatures & export PDF.',
    title: 'Free Online PDF Editor (1,000+ Fonts) | Yadvi Galaxy',
    description:
      'Edit PDF text online with 1,000+ auto-matched Google Fonts, attach transparent images, draw signatures, manage pages, and share to free cloud drives.',
  },
  {
    tab: 'word-studio',
    path: '/word-studio',
    label: 'Word Studio',
    shortDesc: 'Edit .docx files with auto font matching and export to PDF or images.',
    title: 'Online Word Editor (.docx to PDF & PNG) | Yadvi Galaxy',
    description:
      'Upload and edit Word (.docx) documents online with automatic font detection, 1,000+ Google Fonts, image insertion, and export to PDF, PNG, HTML, or TXT.',
  },
  {
    tab: 'bg-remover',
    path: '/background-remover',
    label: 'Background Remover',
    shortDesc: 'Batch transparent PNG cutouts with eyedropper & PDF attach.',
    title: 'Transparent Background Remover (Batch PNG) | Yadvi Galaxy',
    description:
      'Make image backgrounds transparent online in batches with auto flood-fill, color eyedropper, edge feathering, ZIP export, and direct PDF attachment.',
  },
  {
    tab: 'resizer',
    path: '/image-resizer',
    label: 'Image Resizer',
    shortDesc: 'Resize images by px, cm, inch, mm, or % with custom DPI.',
    title: 'Resize Image by px, cm, Inch, mm & DPI | Yadvi Galaxy',
    description:
      'Resize JPG, PNG, and WEBP images by pixels, centimeters, inches, millimeters, or percentage with custom DPI, passport/A4 presets, and batch ZIP download.',
  },
  {
    tab: 'converter',
    path: '/converters',
    label: 'All Converters',
    shortDesc: 'Serial #1–72 converters across 10 menus: docs, media, OCR & utilities.',
    title: 'All 72 File Converters & PDF Utilities | Yadvi Galaxy',
    description:
      'Convert PDF, Word, Excel, PowerPoint, images, HTML, Markdown, CSV, JSON, YAML, EPUB, MP3, WAV, GIF, TAR.GZ, and OCR searchable PDFs in 10 menus.',
  },
  {
    tab: 'vault',
    path: '/vault',
    label: '7-Day Cloud Vault',
    shortDesc: 'Share expiring 7-day links & QR codes to 10 free cloud drives.',
    title: '7-Day Cloud Vault & Free Drive Sharing | Yadvi Galaxy',
    description:
      'Manage your temporarily saved exports, generate expiring 7-day QR share links, and send files to Google Drive, OneDrive, Dropbox, MEGA, and more.',
  },
];

const HOME_TITLE = 'Yadvi Galaxy — Free PDF Editor, Word Studio & 72 File Converters';
const HOME_DESCRIPTION =
  'Edit PDFs with 1,000+ auto-matched fonts, edit Word files, remove backgrounds, resize images in px/cm/inch, convert 72 formats, and share to free cloud drives.';

// Quick lookup maps
const categoryById = new Map<ConverterCategoryId, ConverterCategory>();
const toolById = new Map<string, { item: ConverterItem; category: ConverterCategory }>();

for (const cat of CONVERTER_CATEGORIES) {
  categoryById.set(cat.id, cat);
  for (const item of cat.items) {
    toolById.set(item.id, { item, category: cat });
  }
}

export function getTabHref(
  tab: AppTab,
  categoryId?: ConverterCategoryId,
  toolId?: string | null
): string {
  if (tab === 'home') return '/';
  if (tab === 'pdf-editor') return '/pdf-editor';
  if (tab === 'word-studio') return '/word-studio';
  if (tab === 'bg-remover') return '/background-remover';
  if (tab === 'resizer') return '/image-resizer';
  if (tab === 'vault') return '/vault';
  if (tab === 'admin') return '/admin';
  if (tab === 'auth') return '/login';
  if (tab === 'converter') {
    if (toolId && toolById.has(toolId)) return `/convert/${toolId}`;
    if (categoryId && categoryById.has(categoryId)) return `/converters/${categoryId}`;
    return '/converters';
  }
  return '/';
}

export function findConverterById(toolId: string): { item: ConverterItem; category: ConverterCategory } | null {
  return toolById.get(toolId) || null;
}

function trimToLen(str: string, max: number): string {
  const clean = str.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const sliced = clean.slice(0, max - 1);
  const lastPeriod = sliced.lastIndexOf('. ');
  if (lastPeriod >= 85) return sliced.slice(0, lastPeriod + 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).replace(/[,:;\-–]+$/, '');
  return cut.endsWith('.') ? cut : `${cut}.`;
}

export function resolveRoute(rawPathname: string): ResolvedRoute {
  const clean = (rawPathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

  // Core studio tools
  if (clean === '/') {
    return {
      tab: 'home',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/',
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      keywords: 'pdf editor, word editor, file converter, transparent background remover, resize image cm inch px, free cloud drive share',
      heading: 'Yadvi Galaxy Studio',
      breadcrumbs: [{ name: 'Home', path: '/' }],
    };
  }

  if (clean === '/admin') {
    return {
      tab: 'admin',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/admin',
      title: 'Admin Dashboard | Yadvi Galaxy',
      description: 'Site administration, branding, Google Ads placements, customer profiles, 7-day vault files, and error logs.',
      keywords: 'admin',
      heading: 'Admin Dashboard',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Admin', path: '/admin' },
      ],
    };
  }

  if (
    clean === '/login' ||
    clean === '/signup' ||
    clean === '/forgot-password' ||
    clean === '/reset-password'
  ) {
    const labelMap: Record<string, string> = {
      '/login': 'Sign In',
      '/signup': 'Create Account',
      '/forgot-password': 'Forgot Password',
      '/reset-password': 'Reset Password',
    };
    return {
      tab: 'auth',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: clean,
      title: `${labelMap[clean]} | Yadvi Galaxy`,
      description: 'Secure sign-in, account creation, and password recovery for Yadvi Galaxy.',
      keywords: 'login, sign in, account, yadvi galaxy',
      heading: labelMap[clean],
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: labelMap[clean], path: clean },
      ],
    };
  }

  for (const core of CORE_TOOL_ROUTES) {
    if (clean === core.path) {
      return {
        tab: core.tab,
        categoryId: 'pdf-office',
        toolId: null,
        canonicalPath: core.path,
        title: core.title,
        description: core.description,
        keywords: `${core.label.toLowerCase()}, online ${core.label.toLowerCase()}, yadvi galaxy`,
        heading: core.label,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: core.label, path: core.path },
        ],
      };
    }
  }

  // Category menu routes: /converters/:categoryId
  if (clean.startsWith('/converters/')) {
    const slug = clean.slice('/converters/'.length) as ConverterCategoryId;
    const cat = categoryById.get(slug);
    if (cat) {
      return {
        tab: 'converter',
        categoryId: cat.id,
        toolId: cat.items[0]?.id || null,
        canonicalPath: `/converters/${cat.id}`,
        title: `${cat.shortLabel} Converters | Yadvi Galaxy`,
        description: trimToLen(
          `${cat.summary} Fast online tools with 7-day auto-delete and free cloud drive sharing on Yadvi Galaxy.`,
          160
        ),
        keywords: `${cat.shortLabel.toLowerCase()}, ${cat.label.toLowerCase()}, online converter`,
        heading: cat.label,
        category: cat,
        tool: cat.items[0],
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Converters', path: '/converters' },
          { name: cat.shortLabel, path: `/converters/${cat.id}` },
        ],
      };
    }
  }

  // Individual converter/utility routes: /convert/:toolId
  if (clean.startsWith('/convert/')) {
    const toolId = clean.slice('/convert/'.length);
    const match = toolById.get(toolId);
    if (match) {
      const { item, category } = match;
      const baseTitle = `${item.title} Online (${item.from} → ${item.to})`;
      const title = baseTitle.length <= 46 ? `${baseTitle} | Yadvi Galaxy` : `${item.title} Converter | Yadvi Galaxy`;
      const description = trimToLen(
        `Convert ${item.title} (${item.from} to ${item.to}) online. ${item.description} Files auto-delete after 7 days with free cloud drive sharing.`,
        160
      );
      return {
        tab: 'converter',
        categoryId: category.id,
        toolId: item.id,
        canonicalPath: `/convert/${item.id}`,
        title,
        description,
        keywords: `${item.title.toLowerCase()}, ${item.from}, ${item.to}, ${category.shortLabel.toLowerCase()}, free online converter`,
        heading: item.title,
        category,
        tool: item,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Converters', path: '/converters' },
          { name: category.shortLabel, path: `/converters/${category.id}` },
          { name: item.title, path: `/convert/${item.id}` },
        ],
      };
    }
  }

  // Fallback to Home
  return {
    tab: 'home',
    categoryId: 'pdf-office',
    toolId: null,
    canonicalPath: '/',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    keywords: 'pdf editor, word editor, file converter, image tools',
    heading: 'Yadvi Galaxy Studio',
    breadcrumbs: [{ name: 'Home', path: '/' }],
  };
}

export function getAllSeoRoutes(): SeoRouteEntry[] {
  const routes: SeoRouteEntry[] = [
    {
      path: '/',
      priority: '1.0',
      changefreq: 'weekly',
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
    },
  ];

  for (const core of CORE_TOOL_ROUTES) {
    routes.push({
      path: core.path,
      priority: core.tab === 'vault' ? '0.6' : '0.9',
      changefreq: 'weekly',
      title: core.title,
      description: core.description,
    });
  }

  for (const cat of CONVERTER_CATEGORIES) {
    routes.push({
      path: `/converters/${cat.id}`,
      priority: '0.85',
      changefreq: 'weekly',
      title: `${cat.shortLabel} Converters | Yadvi Galaxy`,
      description: cat.summary,
    });
    for (const item of cat.items) {
      routes.push({
        path: `/convert/${item.id}`,
        priority: '0.8',
        changefreq: 'monthly',
        title: `${item.title} | Yadvi Galaxy`,
        description: item.description,
      });
    }
  }

  return routes;
}

export interface RecommendedToolLink {
  label: string;
  subtitle: string;
  href: string;
  tab: AppTab;
  categoryId?: ConverterCategoryId;
  toolId?: string;
}

const RECOMMENDED_IDS_BY_TAB: Record<AppTab, string[]> = {
  home: ['pdf-to-docx', 'docx-to-pdf', 'pdf-to-jpg', 'util-merge', 'util-compress', 'ocr-searchable'],
  'pdf-editor': ['pdf-to-docx', 'util-merge', 'util-split', 'util-compress', 'util-watermark', 'util-protect', 'pdf-to-jpg', 'ocr-searchable'],
  'word-studio': ['docx-to-pdf', 'pdf-to-docx', 'docx-to-html', 'docx-to-md', 'docx-to-odt', 'docx-to-epub', 'docx-to-rtf', 'docx-to-txt'],
  'bg-remover': ['png-to-pdf', 'jpg-to-png', 'img-to-webp', 'img-to-ico', 'svg-to-png', 'images-to-pptx'],
  resizer: ['jpg-to-pdf', 'jpg-to-png', 'img-to-webp', 'img-to-avif', 'heic-to-jpg', 'img-to-ico'],
  converter: ['pdf-to-docx', 'docx-to-pdf', 'util-merge', 'ocr-searchable', 'audio-to-mp3', 'video-to-gif', 'zip-targz', 'html-to-pdf'],
  vault: ['pdf-to-docx', 'util-compress', 'util-protect', 'util-merge', 'pdf-to-jpg', 'docx-to-pdf'],
  admin: [],
  auth: [],
};

export function getRecommendedConverters(
  tab: AppTab,
  categoryId?: ConverterCategoryId,
  activeToolId?: string | null
): RecommendedToolLink[] {
  const result: RecommendedToolLink[] = [];
  const seen = new Set<string>();
  if (activeToolId) seen.add(activeToolId);

  const pushItem = (id: string) => {
    if (seen.has(id)) return;
    const found = toolById.get(id);
    if (!found) return;
    seen.add(id);
    result.push({
      label: found.item.title,
      subtitle: `#${found.item.serial} · ${found.item.from} → ${found.item.to}`,
      href: `/convert/${found.item.id}`,
      tab: 'converter',
      categoryId: found.category.id,
      toolId: found.item.id,
    });
  };

  // For converter pages, prioritize siblings inside the same category first
  if (tab === 'converter' && categoryId) {
    const cat = categoryById.get(categoryId);
    if (cat) {
      for (const item of cat.items) {
        if (result.length >= 6) break;
        pushItem(item.id);
      }
    }
  }

  for (const id of RECOMMENDED_IDS_BY_TAB[tab] || RECOMMENDED_IDS_BY_TAB.home) {
    if (result.length >= 8) break;
    pushItem(id);
  }

  return result;
}
