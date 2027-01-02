import {
  CONVERTER_CATEGORIES,
  type ConverterCategory,
  type ConverterCategoryId,
  type ConverterItem,
} from './converterCatalog.ts';
import type { AppTab, CmsContentItem, ToolOverride } from '../types.ts';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface ResolvedRoute {
  tab: AppTab;
  categoryId: ConverterCategoryId;
  toolId: string | null;
  cmsSlug?: string;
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

export interface CoreToolRoute {
  id: string;
  tab: AppTab;
  defaultSlug: string;
  path: string;
  label: string;
  shortDesc: string;
  title: string;
  description: string;
}

export const CORE_TOOL_ROUTES: CoreToolRoute[] = [
  {
    id: 'pdf-editor',
    tab: 'pdf-editor',
    defaultSlug: 'pdf-editor',
    path: '/pdf-editor',
    label: 'PDF Editor',
    shortDesc: 'Edit text with 1,000+ fonts, attach images, draw signatures & export PDF.',
    title: 'Free Online PDF Editor (1,000+ Fonts) | Yadvi Galaxy',
    description:
      'Edit PDF text online with 1,000+ auto-matched Google Fonts, attach transparent images, draw signatures, manage pages, and share to free cloud drives.',
  },
  {
    id: 'unlock-pdf',
    tab: 'unlock-pdf',
    defaultSlug: 'unlock-pdf',
    path: '/unlock-pdf',
    label: 'Unlock PDF',
    shortDesc: 'Upload a locked PDF, enter its password when prompted, and download unlocked.',
    title: 'Unlock Password-Protected PDF Online | Yadvi Galaxy',
    description:
      'Upload a password-protected PDF, enter its password on the server, and download an unlocked copy without any password.',
  },
  {
    id: 'word-studio',
    tab: 'word-studio',
    defaultSlug: 'word-studio',
    path: '/word-studio',
    label: 'Word Studio',
    shortDesc: 'Edit .docx files with auto font matching and export to PDF or images.',
    title: 'Online Word Editor (.docx to PDF & PNG) | Yadvi Galaxy',
    description:
      'Upload and edit Word (.docx) documents online with automatic font detection, 1,000+ Google Fonts, image insertion, and export to PDF, PNG, HTML, or TXT.',
  },
  {
    id: 'resume-maker',
    tab: 'resume-maker',
    defaultSlug: 'resume-maker',
    path: '/resume-maker',
    label: 'Resume Maker',
    shortDesc: 'ATS-ready resume editor for Naukri, Foundit, Shine, Workday, LinkedIn, Indeed & global portals.',
    title: 'Free ATS Resume Maker for All Job Sites | Yadvi Galaxy',
    description:
      'Build ATS-ready resumes for Naukri.com, Foundit, Shine.com, Workday, LinkedIn, Indeed, Greenhouse, Lever, Taleo, and global job sites with live previews, keyword matching, and clean PDF/DOCX exports.',
  },
  {
    id: 'ats-checker',
    tab: 'ats-checker',
    defaultSlug: 'ats-checker',
    path: '/ats-checker',
    label: 'ATS Checker',
    shortDesc: 'Upload any PDF or DOCX to check ATS rank, boost score, and edit.',
    title: 'Free ATS Resume Checker & Rank Booster | Yadvi Galaxy',
    description:
      'Upload your resume PDF or Word file to check ATS rank across 36 job sites including Naukri.com, Foundit, Shine.com, Workday, LinkedIn, and Indeed, increase your score, and edit instantly.',
  },
  {
    id: 'invoice',
    tab: 'invoice',
    defaultSlug: 'invoice',
    path: '/invoice',
    label: 'Invoice Generator',
    shortDesc: 'Create live GST/VAT invoices with logo, terms library, signature & PSD/PDF/DOCX exports.',
    title: 'Free Invoice Generator (PDF, Word, PSD, Image) | Yadvi Galaxy',
    description:
      'Build customized business invoices with logo upload & sizing, colors, GST/VAT tax table, worldwide Terms & Conditions library, signature upload/draw, and export to PDF, Word (.docx), PNG, JPG, WEBP, PSD, CSV & ZIP.',
  },
  {
    id: 'bg-remover',
    tab: 'bg-remover',
    defaultSlug: 'background-remover',
    path: '/background-remover',
    label: 'Background Remover',
    shortDesc: 'Batch transparent PNG cutouts with eyedropper & PDF attach.',
    title: 'Transparent Background Remover (Batch PNG) | Yadvi Galaxy',
    description:
      'Make image backgrounds transparent online in batches with auto flood-fill, color eyedropper, edge feathering, ZIP export, and direct PDF attachment.',
  },
  {
    id: 'resizer',
    tab: 'resizer',
    defaultSlug: 'image-resizer',
    path: '/image-resizer',
    label: 'Image Resizer',
    shortDesc: 'Resize images by px, cm, inch, mm, or % with custom DPI.',
    title: 'Resize Image by px, cm, Inch, mm & DPI | Yadvi Galaxy',
    description:
      'Resize JPG, PNG, and WEBP images by pixels, centimeters, inches, millimeters, or percentage with custom DPI, passport/A4 presets, and batch ZIP download.',
  },
  {
    id: 'bulk-resizer',
    tab: 'bulk-resizer',
    defaultSlug: 'bulk-image-resizer',
    path: '/bulk-image-resizer',
    label: 'Bulk Resize & Rename',
    shortDesc: 'Resize & rename up to 100 photos and export as renamed files or ZIP.',
    title: 'Bulk Image Resizer & Renamer (Up to 100 Pics) | Yadvi Galaxy',
    description:
      'Resize and rename up to 100 pictures at once by pixels, cm, inches, percentage, or KB, customize individual or pattern filenames, and export with new names.',
  },
  {
    id: 'converters',
    tab: 'converter',
    defaultSlug: 'converters',
    path: '/converters',
    label: 'All Converters',
    shortDesc: 'Serial #1–78 converters across 10 menus: docs, Sound & Music Studio, OCR & utilities.',
    title: 'All 78 File Converters, Audio Tempo & PDF Utilities | Yadvi Galaxy',
    description:
      'Convert PDF, Word, Excel, PowerPoint, images, HTML, Markdown, CSV, JSON, YAML, EPUB, MP3, WAV, OGG, M4A, FLAC, OPUS, ALAC, WMA, AC3, AIFF, M4R with tempo & pitch control, GIF, TAR.GZ, and OCR searchable PDFs in 10 menus.',
  },
  {
    id: 'vault',
    tab: 'vault',
    defaultSlug: 'vault',
    path: '/vault',
    label: 'Wallet',
    shortDesc: 'Share expiring Wallet links & QR codes to 10 free cloud drives.',
    title: 'Wallet & Free Drive Sharing | Yadvi Galaxy',
    description:
      'Manage your temporarily saved exports, generate expiring Wallet QR share links, and send files to Google Drive, OneDrive, Dropbox, MEGA, and more.',
  },
];

const HOME_TITLE = 'Yadvi Galaxy — Free ATS Resume Creator, Resume Editor, PDF Studio & 78 Converters';
const HOME_DESCRIPTION =
  'Create free ATS-ready resumes across unique layouts with live previews and custom colors, import existing resumes, edit PDFs & Word docs, convert sound & music formats with tempo control, remove backgrounds, resize images, and convert 78 formats.';

// Quick lookup maps
const categoryById = new Map<ConverterCategoryId, ConverterCategory>();
const toolById = new Map<string, { item: ConverterItem; category: ConverterCategory }>();

for (const cat of CONVERTER_CATEGORIES) {
  categoryById.set(cat.id, cat);
  for (const item of cat.items) {
    toolById.set(item.id, { item, category: cat });
  }
}

function normalizeSlugPart(raw: string | undefined, fallback: string): string {
  const clean = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || fallback;
}

export function getTabHref(
  tab: AppTab,
  categoryId?: ConverterCategoryId,
  toolId?: string | null,
  toolOverrides?: Record<string, ToolOverride>,
  cmsSlug?: string | null
): string {
  if (tab === 'home') return '/';
  if (tab === 'admin') return '/admin';
  if (tab === 'auth') return '/login';
  if (tab === 'blog') return '/blog';
  if (tab === 'post') return cmsSlug ? `/blog/${normalizeSlugPart(cmsSlug, 'post')}` : '/blog';
  if (tab === 'page') return cmsSlug ? `/${normalizeSlugPart(cmsSlug, 'page')}` : '/';
  if (tab === 'pricing') return '/pricing';
  if (tab === 'store') return '/store';
  if (tab === 'privacy-policy') return '/privacy-policy';
  if (tab === 'terms-and-conditions') return '/terms-and-conditions';
  if (tab === 'refund-policy') return '/refund-policy';
  if (tab === 'contact') return '/contact';
  if (tab === 'forum') return '/forum';
  if (tab === 'account') return '/account';

  const core = CORE_TOOL_ROUTES.find((c) => c.tab === tab);
  if (tab === 'converter') {
    if (toolId && toolById.has(toolId)) {
      const ov = toolOverrides?.[toolId];
      const slug = normalizeSlugPart(ov?.slug, toolId);
      return `/convert/${slug}`;
    }
    if (categoryId && categoryById.has(categoryId)) {
      const baseSlug = normalizeSlugPart(toolOverrides?.converters?.slug, 'converters');
      return `/${baseSlug}/${categoryId}`;
    }
    const baseSlug = normalizeSlugPart(toolOverrides?.converters?.slug, 'converters');
    return `/${baseSlug}`;
  }

  if (core) {
    const slug = normalizeSlugPart(toolOverrides?.[core.id]?.slug, core.defaultSlug);
    return `/${slug}`;
  }
  return '/';
}

export function findConverterById(toolId: string): { item: ConverterItem; category: ConverterCategory } | null {
  return toolById.get(toolId) || null;
}

function findConverterBySlugOrId(
  slug: string,
  toolOverrides?: Record<string, ToolOverride>
): { item: ConverterItem; category: ConverterCategory } | null {
  const clean = normalizeSlugPart(slug, '');
  if (!clean) return null;
  if (toolOverrides) {
    for (const [id, ov] of Object.entries(toolOverrides)) {
      if (ov?.slug && normalizeSlugPart(ov.slug, '') === clean) {
        const hit = toolById.get(id);
        if (hit) return hit;
      }
    }
  }
  return toolById.get(clean) || null;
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

export function resolveRoute(
  rawPathname: string,
  toolOverrides?: Record<string, ToolOverride>,
  cmsItems?: CmsContentItem[]
): ResolvedRoute {
  const clean = (rawPathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

  // Home
  if (clean === '/') {
    return {
      tab: 'home',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/',
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      keywords:
        'free ats resume creator, resume editor, resume maker, resume importer, unique resume layouts, resume preview images, custom color resume, pdf editor, word editor, file converter, transparent background remover, resize image cm inch px',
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
      description:
        'Site administration, branding, Google Ads placements, customer profiles, Wallet files, and error logs.',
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

  if (clean === '/pricing' || clean === '/store') {
    const isStore = clean === '/store';
    return {
      tab: isStore ? 'store' : 'pricing',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: clean,
      title: isStore ? 'Store & Credit Packs | Yadvi Galaxy' : 'Plans & Pricing | Yadvi Galaxy',
      description: isStore
        ? 'Buy download credit packs, one-time HD file unlocks, and digital products on Yadvi Galaxy.'
        : 'Compare free and premium subscription plans for unlimited Full HD downloads and high-compression tools.',
      keywords: isStore
        ? 'store, credit packs, hd download unlock, yadvi galaxy'
        : 'pricing, plans, subscription, premium, yadvi galaxy',
      heading: isStore ? 'Store & Credit Packs' : 'Plans & Pricing',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: isStore ? 'Store' : 'Pricing', path: clean },
      ],
    };
  }

  if (
    clean === '/privacy-policy' ||
    clean === '/terms-and-conditions' ||
    clean === '/refund-policy'
  ) {
    const meta: Record<
      string,
      { tab: AppTab; title: string; description: string; keywords: string; heading: string }
    > = {
      '/privacy-policy': {
        tab: 'privacy-policy',
        title: 'Privacy Policy (India DPDP & GDPR) | Yadvi Galaxy',
        description:
          'How Yadvi Galaxy collects, protects, and deletes personal data under India DPDP Act 2023 and EU/UK GDPR.',
        keywords: 'privacy policy, india dpdp act 2023, gdpr, data protection, yadvi galaxy',
        heading: 'Privacy Policy',
      },
      '/terms-and-conditions': {
        tab: 'terms-and-conditions',
        title: 'Terms & Conditions | Yadvi Galaxy',
        description:
          'Terms of service including Wallet automatic file deletion with no recovery and copyright/piracy takedown rules.',
        keywords: 'terms and conditions, 30 day auto deletion, copyright policy, yadvi galaxy',
        heading: 'Terms & Conditions',
      },
      '/refund-policy': {
        tab: 'refund-policy',
        title: 'Refund Policy (No Refunds) | Yadvi Galaxy',
        description:
          'All purchases, subscriptions, credit packs, and digital unlocks on Yadvi Galaxy are final with no refunds.',
        keywords: 'refund policy, no refund, cancellation, yadvi galaxy',
        heading: 'Refund Policy',
      },
    };
    const info = meta[clean];
    return {
      tab: info.tab,
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: clean,
      title: info.title,
      description: info.description,
      keywords: info.keywords,
      heading: info.heading,
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: info.heading, path: clean },
      ],
    };
  }

  // Contact Us
  if (clean === '/contact' || clean === '/contact-us') {
    return {
      tab: 'contact',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/contact',
      title: 'Contact Us | Yadvi Galaxy',
      description: 'Reach the Yadvi Galaxy team by email, phone, WhatsApp, or contact form.',
      keywords: 'contact, support, email, whatsapp, yadvi galaxy',
      heading: 'Contact Us',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Contact', path: '/contact' },
      ],
    };
  }

  // Community Forum & Support Tickets
  if (clean === '/forum' || clean === '/tickets' || clean === '/support') {
    return {
      tab: 'forum',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/forum',
      title: 'Community Forum & Support Tickets | Yadvi Galaxy',
      description:
        'Raise a ticket, report an issue, suggest changes, share scanned attachments, and discuss platform updates with everyone.',
      keywords: 'forum, support tickets, feature request, bug report, community, yadvi galaxy',
      heading: 'Forum & Tickets',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Forum', path: '/forum' },
      ],
    };
  }

  // Customer My Account page
  if (clean === '/account' || clean === '/my-account' || clean === '/profile') {
    return {
      tab: 'account',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/account',
      title: 'My Account | Yadvi Galaxy',
      description: 'Manage your profile, subscription plan, download quota, order history, and 30-day saved files.',
      keywords: 'my account, profile, subscription, orders, wallet, yadvi galaxy',
      heading: 'My Account',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'My Account', path: '/account' },
      ],
    };
  }

  // Blog index
  if (clean === '/blog') {
    return {
      tab: 'blog',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/blog',
      title: 'Blog & Tutorials | Yadvi Galaxy',
      description: 'Guides, tutorials, updates, and tips for PDF editing, Word docs, images, and file conversion.',
      keywords: 'blog, guides, tutorials, pdf tips, image editing',
      heading: 'Blog & Tutorials',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Blog', path: '/blog' },
      ],
    };
  }

  // Blog post route: /blog/:slug
  if (clean.startsWith('/blog/')) {
    const postSlug = normalizeSlugPart(clean.slice('/blog/'.length), '');
    const post = (cmsItems || []).find(
      (it) => it.type === 'post' && it.status === 'published' && normalizeSlugPart(it.slug, '') === postSlug
    );
    return {
      tab: 'post',
      categoryId: 'pdf-office',
      toolId: null,
      cmsSlug: postSlug,
      canonicalPath: `/blog/${postSlug}`,
      title: post ? `${post.seoTitle || post.title} | Yadvi Galaxy` : 'Article | Yadvi Galaxy',
      description: post ? trimToLen(post.seoDescription || post.excerpt || post.title, 160) : 'Blog article.',
      keywords: post ? [post.category, ...(post.tags || [])].filter(Boolean).join(', ') : 'blog',
      heading: post?.title || 'Article',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Blog', path: '/blog' },
        { name: post?.title || postSlug, path: `/blog/${postSlug}` },
      ],
    };
  }

  // Direct alias for /ats-resume-checker
  if (clean === '/ats-resume-checker') {
    return {
      tab: 'ats-checker',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/ats-checker',
      title: 'Free ATS Resume Checker & Rank Booster | Yadvi Galaxy',
      description:
        'Upload your resume PDF or Word file to check ATS rank across 36 job sites including Naukri.com, Foundit, Shine.com, Workday, LinkedIn, and Indeed, increase your score, and edit instantly.',
      keywords: 'free ats resume checker, ats rank checker, naukri resume checker, workday ats checker',
      heading: 'Free ATS Resume Checker',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'ATS Checker', path: '/ats-checker' },
      ],
    };
  }

  // Direct aliases for Invoice Generator
  if (clean === '/invoice-maker' || clean === '/invoice-generator' || clean === '/billing') {
    return {
      tab: 'invoice',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/invoice',
      title: 'Free Invoice Generator (PDF, Word, PSD, Image) | Yadvi Galaxy',
      description:
        'Build customized business invoices with logo upload & sizing, colors, GST/VAT tax table, worldwide Terms & Conditions library, signature upload/draw, and export to PDF, Word (.docx), PNG, JPG, WEBP, PSD, CSV & ZIP.',
      keywords: 'invoice generator, gst invoice maker, free invoice builder, invoice pdf docx psd',
      heading: 'Invoice Generator',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Invoice Generator', path: '/invoice' },
      ],
    };
  }

  // Direct alias for /pdf-unlock
  if (clean === '/pdf-unlock') {
    return {
      tab: 'unlock-pdf',
      categoryId: 'pdf-office',
      toolId: null,
      canonicalPath: '/unlock-pdf',
      title: 'Unlock Password-Protected PDF Online | Yadvi Galaxy',
      description:
        'Upload a password-protected PDF, enter its password on the server, and download an unlocked copy without any password.',
      keywords: 'unlock pdf, remove pdf password, decrypt pdf online, pdf unlock tool',
      heading: 'Unlock PDF',
      breadcrumbs: [
        { name: 'Home', path: '/' },
        { name: 'Unlock PDF', path: '/unlock-pdf' },
      ],
    };
  }

  // Core studio tools (matching either defaultSlug or custom override slug)
  for (const core of CORE_TOOL_ROUTES) {
    const ov = toolOverrides?.[core.id];
    const customSlug = normalizeSlugPart(ov?.slug, core.defaultSlug);
    if (clean === core.path || clean === `/${customSlug}`) {
      const label = ov?.title?.trim() || core.label;
      return {
        tab: core.tab,
        categoryId: 'pdf-office',
        toolId: null,
        canonicalPath: `/${customSlug}`,
        title: ov?.seoTitle?.trim() || core.title,
        description: ov?.seoDescription?.trim() || ov?.description?.trim() || core.description,
        keywords: `${label.toLowerCase()}, online ${label.toLowerCase()}, yadvi galaxy`,
        heading: label,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: label, path: `/${customSlug}` },
        ],
      };
    }
  }

  // Category menu routes: /converters/:categoryId (or overridden converters base slug)
  const convBase = normalizeSlugPart(toolOverrides?.converters?.slug, 'converters');
  const catPrefix = clean.startsWith('/converters/')
    ? '/converters/'
    : clean.startsWith(`/${convBase}/`)
      ? `/${convBase}/`
      : null;
  if (catPrefix) {
    const slug = clean.slice(catPrefix.length) as ConverterCategoryId;
    const cat = categoryById.get(slug);
    if (cat) {
      return {
        tab: 'converter',
        categoryId: cat.id,
        toolId: cat.items[0]?.id || null,
        canonicalPath: `/${convBase}/${cat.id}`,
        title: `${cat.shortLabel} Converters | Yadvi Galaxy`,
        description: trimToLen(
          `${cat.summary} Fast online tools with private Wallet auto-delete and free cloud drive sharing on Yadvi Galaxy.`,
          160
        ),
        keywords: `${cat.shortLabel.toLowerCase()}, ${cat.label.toLowerCase()}, online converter`,
        heading: cat.label,
        category: cat,
        tool: cat.items[0],
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Converters', path: `/${convBase}` },
          { name: cat.shortLabel, path: `/${convBase}/${cat.id}` },
        ],
      };
    }
  }

  // Individual converter/utility routes: /convert/:toolIdOrSlug
  if (clean.startsWith('/convert/')) {
    const toolSlug = clean.slice('/convert/'.length);
    const match = findConverterBySlugOrId(toolSlug, toolOverrides);
    if (match) {
      const { item, category } = match;
      const ov = toolOverrides?.[item.id];
      const effTitle = ov?.title?.trim() || item.title;
      const effSlug = normalizeSlugPart(ov?.slug, item.id);
      const effDesc = ov?.description?.trim() || item.description;
      const baseTitle = `${effTitle} Online (${item.from} → ${item.to})`;
      const title =
        ov?.seoTitle?.trim() ||
        (baseTitle.length <= 46 ? `${baseTitle} | Yadvi Galaxy` : `${effTitle} Converter | Yadvi Galaxy`);
      const description =
        ov?.seoDescription?.trim() ||
        trimToLen(
          `Convert ${effTitle} (${item.from} to ${item.to}) online. ${effDesc} Saved in your Wallet with free cloud drive sharing.`,
          160
        );
      return {
        tab: 'converter',
        categoryId: category.id,
        toolId: item.id,
        canonicalPath: `/convert/${effSlug}`,
        title,
        description,
        keywords: `${effTitle.toLowerCase()}, ${item.from}, ${item.to}, ${category.shortLabel.toLowerCase()}, free online converter`,
        heading: effTitle,
        category,
        tool: item,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: 'Converters', path: `/${convBase}` },
          { name: category.shortLabel, path: `/${convBase}/${category.id}` },
          { name: effTitle, path: `/convert/${effSlug}` },
        ],
      };
    }
  }

  // CMS Pages: /:slug
  const maybeSlug = normalizeSlugPart(clean.slice(1), '');
  if (maybeSlug && !clean.slice(1).includes('/') && cmsItems?.length) {
    const page = cmsItems.find(
      (it) => it.type === 'page' && it.status === 'published' && normalizeSlugPart(it.slug, '') === maybeSlug
    );
    if (page) {
      return {
        tab: 'page',
        categoryId: 'pdf-office',
        toolId: null,
        cmsSlug: maybeSlug,
        canonicalPath: `/${maybeSlug}`,
        title: `${page.seoTitle || page.title} | Yadvi Galaxy`,
        description: trimToLen(page.seoDescription || page.excerpt || page.title, 160),
        keywords: page.category || 'page',
        heading: page.title,
        breadcrumbs: [
          { name: 'Home', path: '/' },
          { name: page.title, path: `/${maybeSlug}` },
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

export function getAllSeoRoutes(
  toolOverrides?: Record<string, ToolOverride>,
  cmsItems?: CmsContentItem[]
): SeoRouteEntry[] {
  const routes: SeoRouteEntry[] = [
    {
      path: '/',
      priority: '1.0',
      changefreq: 'weekly',
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
    },
    {
      path: '/blog',
      priority: '0.8',
      changefreq: 'daily',
      title: 'Blog & Tutorials | Yadvi Galaxy',
      description: 'Guides, tutorials, and updates.',
    },
    {
      path: '/pricing',
      priority: '0.8',
      changefreq: 'weekly',
      title: 'Plans & Pricing | Yadvi Galaxy',
      description: 'Compare free and premium subscription plans for Yadvi Galaxy.',
    },
    {
      path: '/store',
      priority: '0.8',
      changefreq: 'weekly',
      title: 'Store & Credit Packs | Yadvi Galaxy',
      description: 'Buy credit packs, one-time HD file unlocks, and digital products.',
    },
    {
      path: '/privacy-policy',
      priority: '0.4',
      changefreq: 'monthly',
      title: 'Privacy Policy (India DPDP & GDPR) | Yadvi Galaxy',
      description: 'Privacy Policy compliant with India DPDP Act 2023 and EU/UK GDPR.',
    },
    {
      path: '/terms-and-conditions',
      priority: '0.4',
      changefreq: 'monthly',
      title: 'Terms & Conditions | Yadvi Galaxy',
      description: 'Terms of service, Wallet automatic file deletion, and copyright takedown rules.',
    },
    {
      path: '/refund-policy',
      priority: '0.4',
      changefreq: 'monthly',
      title: 'Refund Policy (No Refunds) | Yadvi Galaxy',
      description: 'Strict no-refund policy for subscriptions, credits, unlocks, and digital products.',
    },
    {
      path: '/contact',
      priority: '0.7',
      changefreq: 'monthly',
      title: 'Contact Us | Yadvi Galaxy',
      description: 'Contact the Yadvi Galaxy team by email, phone, WhatsApp, or direct form.',
    },
    {
      path: '/forum',
      priority: '0.75',
      changefreq: 'daily',
      title: 'Community Forum & Support Tickets | Yadvi Galaxy',
      description: 'Raise support tickets, suggest changes, and report issues on Yadvi Galaxy.',
    },
  ];

  for (const core of CORE_TOOL_ROUTES) {
    const ov = toolOverrides?.[core.id];
    const slug = normalizeSlugPart(ov?.slug, core.defaultSlug);
    routes.push({
      path: `/${slug}`,
      priority: core.tab === 'vault' ? '0.6' : '0.9',
      changefreq: 'weekly',
      title: ov?.seoTitle?.trim() || core.title,
      description: ov?.seoDescription?.trim() || ov?.description?.trim() || core.description,
    });
  }

  const convBase = normalizeSlugPart(toolOverrides?.converters?.slug, 'converters');
  for (const cat of CONVERTER_CATEGORIES) {
    routes.push({
      path: `/${convBase}/${cat.id}`,
      priority: '0.85',
      changefreq: 'weekly',
      title: `${cat.shortLabel} Converters | Yadvi Galaxy`,
      description: cat.summary,
    });
    for (const item of cat.items) {
      const ov = toolOverrides?.[item.id];
      const slug = normalizeSlugPart(ov?.slug, item.id);
      routes.push({
        path: `/convert/${slug}`,
        priority: '0.8',
        changefreq: 'monthly',
        title: `${ov?.seoTitle?.trim() || ov?.title?.trim() || item.title} | Yadvi Galaxy`,
        description: ov?.seoDescription?.trim() || ov?.description?.trim() || item.description,
      });
    }
  }

  for (const item of cmsItems || []) {
    if (item.status !== 'published') continue;
    const slug = normalizeSlugPart(item.slug, '');
    if (!slug) continue;
    routes.push({
      path: item.type === 'post' ? `/blog/${slug}` : `/${slug}`,
      priority: item.type === 'post' ? '0.75' : '0.7',
      changefreq: item.type === 'post' ? 'weekly' : 'monthly',
      title: `${item.seoTitle || item.title} | Yadvi Galaxy`,
      description: trimToLen(item.seoDescription || item.excerpt || item.title, 160),
    });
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
  'unlock-pdf': ['util-protect', 'util-compress', 'util-merge', 'util-split', 'pdf-to-docx', 'pdf-to-jpg', 'ocr-searchable'],
  'word-studio': ['docx-to-pdf', 'pdf-to-docx', 'docx-to-html', 'docx-to-md', 'docx-to-odt', 'docx-to-epub', 'docx-to-rtf', 'docx-to-txt'],
  'resume-maker': ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-merge', 'ocr-searchable', 'jpg-to-pdf'],
  'ats-checker': ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'ocr-searchable', 'util-merge', 'jpg-to-pdf'],
  invoice: ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-protect', 'pdf-to-jpg', 'xlsx-to-pdf'],
  'bg-remover': ['png-to-pdf', 'jpg-to-png', 'img-to-webp', 'img-to-ico', 'svg-to-png', 'images-to-pptx'],
  resizer: ['jpg-to-pdf', 'jpg-to-png', 'img-to-webp', 'img-to-avif', 'heic-to-jpg', 'img-to-ico'],
  'bulk-resizer': ['jpg-to-pdf', 'jpg-to-png', 'img-to-webp', 'img-to-avif', 'heic-to-jpg', 'img-to-ico'],
  converter: ['pdf-to-docx', 'docx-to-pdf', 'util-merge', 'ocr-searchable', 'audio-to-mp3', 'video-to-gif', 'zip-targz', 'html-to-pdf'],
  vault: ['pdf-to-docx', 'util-compress', 'util-protect', 'util-merge', 'pdf-to-jpg', 'docx-to-pdf'],
  blog: ['pdf-to-docx', 'docx-to-pdf', 'util-merge', 'util-compress', 'pdf-to-jpg', 'ocr-searchable'],
  post: ['pdf-to-docx', 'docx-to-pdf', 'util-merge', 'util-compress', 'pdf-to-jpg', 'ocr-searchable'],
  page: ['pdf-to-docx', 'docx-to-pdf', 'util-merge', 'util-compress', 'pdf-to-jpg', 'ocr-searchable'],
  pricing: ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-merge', 'ocr-searchable'],
  store: ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-merge', 'ocr-searchable'],
  'privacy-policy': [],
  'terms-and-conditions': [],
  'refund-policy': [],
  contact: ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-merge'],
  forum: ['pdf-to-docx', 'docx-to-pdf', 'util-compress', 'util-merge'],
  account: [],
  admin: [],
  auth: [],
};

export function getRecommendedConverters(
  tab: AppTab,
  categoryId?: ConverterCategoryId,
  activeToolId?: string | null,
  toolOverrides?: Record<string, ToolOverride>
): RecommendedToolLink[] {
  const result: RecommendedToolLink[] = [];
  const seen = new Set<string>();
  if (activeToolId) seen.add(activeToolId);

  const pushItem = (id: string) => {
    if (seen.has(id)) return;
    const found = toolById.get(id);
    if (!found) return;
    seen.add(id);
    const ov = toolOverrides?.[found.item.id];
    const effSlug = normalizeSlugPart(ov?.slug, found.item.id);
    result.push({
      label: ov?.title?.trim() || found.item.title,
      subtitle: `#${found.item.serial} · ${found.item.from} → ${found.item.to}`,
      href: `/convert/${effSlug}`,
      tab: 'converter',
      categoryId: found.category.id,
      toolId: found.item.id,
    });
  };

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
