import React, { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock, User, Tag, ArrowRight, Info, Sparkles, AlertTriangle, Search } from 'lucide-react';
import { AdUnitSlot } from './AdUnitSlot';
import {
  normalizeVideoEmbed,
  sanitizeCmsHtml,
  sanitizeSafeUrlForCms,
  tokenizeShortcodes,
} from '../lib/cmsSanitizer';
import { resolveSslUrl } from '../lib/ssl';
import { CONVERTER_CATEGORIES, type ConverterCategoryId } from '../data/converterCatalog';
import { CORE_TOOL_ROUTES } from '../data/routes';
import { getEffectiveToolMeta } from '../data/defaultHeaderMenu';
import type { AdPlacementId, AppTab, CmsContentItem, SiteConfig } from '../types';

const VALID_AD_SLOTS = new Set<AdPlacementId>([
  'header_below',
  'home_mid',
  'converter_top',
  'editor_below',
  'sidebar_slot',
  'footer_above',
]);

const BTN_COLORS: Record<string, string> = {
  rose: 'bg-rose-600 hover:bg-rose-700 text-white',
  indigo: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  amber: 'bg-amber-600 hover:bg-amber-700 text-white',
  slate: 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white',
};

const VideoPlayer: React.FC<{ url: string; title?: string; siteConfig?: SiteConfig }> = ({
  url,
  title = 'Embedded video',
  siteConfig,
}) => {
  const resolved = resolveSslUrl(url, siteConfig);
  const embed = normalizeVideoEmbed(resolved);
  if (embed.kind === 'none' || !embed.src) return null;
  if (embed.kind === 'iframe') {
    return (
      <div className="my-6 aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-black shadow-sm">
        <iframe
          src={embed.src}
          title={title}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />
      </div>
    );
  }
  return (
    <div className="my-6 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-black shadow-sm">
      <video src={embed.src} controls playsInline preload="metadata" className="w-full max-h-[540px]">
        Your browser does not support video playback.
      </video>
    </div>
  );
};

export interface CmsRichBodyProps {
  html: string;
  siteConfig: SiteConfig;
  cmsItems?: CmsContentItem[];
  onNavigate?: (tab: AppTab, category?: ConverterCategoryId, toolId?: string | null, cmsSlug?: string | null) => void;
}

/**
 * Renders sanitized WordPress-style HTML together with live expanded shortcodes.
 * Safely reusable inside both public pages/posts and the Admin live preview.
 */
export const CmsRichBody: React.FC<CmsRichBodyProps> = ({
  html,
  siteConfig,
  cmsItems = [],
  onNavigate,
}) => {
  const tokens = useMemo(() => tokenizeShortcodes(html || ''), [html]);

  const handleInternalLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate || !href.startsWith('/') || href.startsWith('//')) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState({}, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="space-y-4 text-[15px] leading-7 text-slate-700 dark:text-slate-300 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-slate-900 dark:[&_h1]:text-slate-50 [&_h1]:mt-8 [&_h1]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-slate-900 dark:[&_h2]:text-slate-50 [&_h2]:mt-8 [&_h2]:mb-3 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-slate-900 dark:[&_h3]:text-slate-100 [&_h3]:mt-6 [&_h3]:mb-2 [&_p]:mb-4 [&_a]:text-rose-600 dark:[&_a]:text-rose-400 [&_a]:underline [&_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1.5 [&_ol]:mb-4 [&_blockquote]:border-l-4 [&_blockquote]:border-rose-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-400 [&_blockquote]:my-5 [&_pre]:bg-slate-950 [&_pre]:text-slate-100 [&_pre]:rounded-xl [&_pre]:p-4 [&_pre]:overflow-x-auto [&_pre]:text-xs [&_pre]:font-mono [&_code]:font-mono [&_code]:text-[0.9em] [&_img]:rounded-2xl [&_img]:max-w-full [&_img]:h-auto [&_img]:my-5 [&_table]:w-full [&_table]:border-collapse [&_table]:my-5 [&_th]:border [&_th]:border-slate-200 dark:[&_th]:border-slate-700 [&_th]:bg-slate-100 dark:[&_th]:bg-slate-800 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_td]:border [&_td]:border-slate-200 dark:[&_td]:border-slate-700 [&_td]:px-3 [&_td]:py-2 [&_hr]:my-8 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-800 [&_iframe]:w-full [&_iframe]:rounded-2xl [&_iframe]:aspect-video [&_video]:w-full [&_video]:rounded-2xl">
      {tokens.map((tok, idx) => {
        if (tok.type === 'html') {
          const clean = sanitizeCmsHtml(tok.html);
          if (!clean.trim()) return null;
          return <div key={idx} dangerouslySetInnerHTML={{ __html: clean }} />;
        }

        const { name, attrs, body } = tok;

        if (name === 'yadvi_year') {
          return <span key={idx}>{new Date().getFullYear()}</span>;
        }
        if (name === 'yadvi_brand') {
          return <span key={idx}>{siteConfig.brandName}</span>;
        }
        if (name === 'yadvi_email') {
          return <span key={idx}>{siteConfig.contactEmail || 'support@yadvi.com'}</span>;
        }
        if (name === 'yadvi_ad') {
          const slotId = attrs.slot as AdPlacementId;
          if (!VALID_AD_SLOTS.has(slotId)) return null;
          return (
            <div key={idx} className="my-6 clear-both w-full max-w-full overflow-hidden">
              <AdUnitSlot siteConfig={siteConfig} placement={slotId} />
            </div>
          );
        }
        if (name === 'yadvi_video') {
          return <VideoPlayer key={idx} url={attrs.url || ''} title={attrs.title || 'Video'} siteConfig={siteConfig} />;
        }
        if (name === 'yadvi_image') {
          const imgSrc = resolveSslUrl(sanitizeSafeUrlForCms(attrs.url, true), siteConfig);
          if (!imgSrc) return null;
          const width = attrs.width && /^(\d+(px|%|rem)|auto)$/.test(attrs.width) ? attrs.width : '100%';
          return (
            <figure key={idx} className="my-6 flex flex-col items-center">
              <img
                src={imgSrc}
                alt={attrs.alt || ''}
                style={{ width }}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm object-cover"
                loading="lazy"
              />
              {attrs.caption && (
                <figcaption className="mt-2 text-xs text-slate-500 dark:text-slate-400 text-center">
                  {attrs.caption}
                </figcaption>
              )}
            </figure>
          );
        }
        if (name === 'yadvi_gallery') {
          const urls = (attrs.urls || '')
            .split(',')
            .map((u) => resolveSslUrl(sanitizeSafeUrlForCms(u.trim(), true), siteConfig))
            .filter(Boolean);
          if (!urls.length) return null;
          const cols = Math.min(4, Math.max(1, Number(attrs.cols) || 2));
          const gridClass =
            cols === 1
              ? 'grid-cols-1'
              : cols === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : cols === 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2';
          return (
            <div key={idx} className={`my-6 grid ${gridClass} gap-3`}>
              {urls.map((u, i) => (
                <img
                  key={i}
                  src={u}
                  alt={`Gallery item ${i + 1}`}
                  loading="lazy"
                  className="w-full h-56 object-cover rounded-xl border border-slate-200 dark:border-slate-800 !my-0"
                />
              ))}
            </div>
          );
        }
        if (name === 'yadvi_button') {
          const href = resolveSslUrl(sanitizeSafeUrlForCms(attrs.url || '/', false), siteConfig) || '/';
          const colorCls = BTN_COLORS[attrs.color || 'rose'] || BTN_COLORS.rose;
          const openNew = attrs.newtab === 'true' || attrs.newtab === '1' || /^https?:\/\//i.test(href);
          return (
            <div key={idx} className="my-5">
              <a
                href={href}
                target={openNew ? '_blank' : undefined}
                rel={openNew ? 'noopener noreferrer' : undefined}
                onClick={(e) => handleInternalLink(e, href)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold !no-underline transition-colors ${colorCls}`}
              >
                {attrs.label || 'Open Link'}
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          );
        }
        if (name === 'yadvi_callout') {
          const kind = attrs.type === 'warning' ? 'warning' : attrs.type === 'tip' ? 'tip' : 'info';
          const cls =
            kind === 'warning'
              ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              : kind === 'tip'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200';
          const Icon = kind === 'warning' ? AlertTriangle : kind === 'tip' ? Sparkles : Info;
          return (
            <div key={idx} className={`my-6 rounded-xl border p-4 flex items-start gap-3 ${cls}`}>
              <Icon className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                {attrs.title && <div className="font-semibold">{attrs.title}</div>}
                <div
                  dangerouslySetInnerHTML={{
                    __html: sanitizeCmsHtml(body || attrs.text || ''),
                  }}
                />
              </div>
            </div>
          );
        }
        if (name === 'yadvi_tool') {
          const toolId = (attrs.id || '').trim();
          const core = CORE_TOOL_ROUTES.find((c) => c.id === toolId);
          if (core) {
            const eff = getEffectiveToolMeta(
              core.id,
              { title: core.label, slug: core.defaultSlug, description: core.shortDesc },
              siteConfig.toolOverrides
            );
            const href = `/${eff.slug}`;
            return (
              <a
                key={idx}
                href={href}
                onClick={(e) => handleInternalLink(e, href)}
                className="my-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-rose-400 !no-underline transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{eff.title}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{eff.description}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-rose-600 shrink-0" />
              </a>
            );
          }
          for (const cat of CONVERTER_CATEGORIES) {
            const item = cat.items.find((it) => it.id === toolId);
            if (item) {
              const eff = getEffectiveToolMeta(
                item.id,
                { title: item.title, slug: item.id, description: item.description },
                siteConfig.toolOverrides
              );
              const href = `/convert/${eff.slug}`;
              return (
                <a
                  key={idx}
                  href={href}
                  onClick={(e) => handleInternalLink(e, href)}
                  className="my-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-rose-400 !no-underline transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                      #{item.serial} · {item.from} → {item.to}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{eff.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{eff.description}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-rose-600 shrink-0" />
                </a>
              );
            }
          }
          return null;
        }
        if (name === 'yadvi_posts') {
          const count = Math.min(12, Math.max(1, Number(attrs.count) || 3));
          const catFilter = (attrs.category || '').trim().toLowerCase();
          const posts = cmsItems
            .filter(
              (it) =>
                it.type === 'post' &&
                it.status === 'published' &&
                (!catFilter || it.category.toLowerCase() === catFilter)
            )
            .slice(0, count);
          if (!posts.length) return null;
          return (
            <div key={idx} className="my-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {posts.map((p) => {
                const href = `/blog/${p.slug}`;
                return (
                  <a
                    key={p.id}
                    href={href}
                    onClick={(e) => handleInternalLink(e, href)}
                    className="group block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-rose-400 !no-underline transition-colors"
                  >
                    {p.featuredImage && (
                      <img
                        src={resolveSslUrl(p.featuredImage, siteConfig)}
                        alt={p.title}
                        className="w-full h-36 object-cover !my-0 !rounded-none"
                      />
                    )}
                    <div className="p-4 space-y-1.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-rose-600">
                        {p.title}
                      </div>
                      {p.excerpt && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {p.excerpt}
                        </div>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>
          );
        }
        if (name === 'yadvi_pages') {
          const pages = cmsItems.filter((it) => it.type === 'page' && it.status === 'published');
          if (!pages.length) return null;
          return (
            <div key={idx} className="my-5 flex flex-wrap gap-2">
              {pages.map((p) => {
                const href = `/${p.slug}`;
                return (
                  <a
                    key={p.id}
                    href={href}
                    onClick={(e) => handleInternalLink(e, href)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-rose-400 !no-underline"
                  >
                    {p.title}
                  </a>
                );
              })}
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};

interface CmsContentViewProps {
  mode: 'blog' | 'post' | 'page';
  slug?: string | null;
  items: CmsContentItem[];
  siteConfig: SiteConfig;
  onNavigate: (tab: AppTab, category?: ConverterCategoryId, toolId?: string | null, cmsSlug?: string | null) => void;
}

export const CmsContentView: React.FC<CmsContentViewProps> = ({
  mode,
  slug,
  items,
  siteConfig,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');

  const publishedPosts = useMemo(
    () =>
      items
        .filter((it) => it.type === 'post' && it.status === 'published')
        .sort((a, b) => (b.publishedAt || b.updatedAt) - (a.publishedAt || a.updatedAt)),
    [items]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of publishedPosts) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [publishedPosts]);

  // --- BLOG INDEX (/blog) ---
  if (mode === 'blog') {
    const filtered = publishedPosts.filter((p) => {
      if (selectedCat !== 'All' && p.category !== selectedCat) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return (
      <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {siteConfig.brandName} Journal
            </div>
            <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Blog &amp; Tutorials
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-xl">
              Step-by-step guides, video walkthroughs, and tips for editing PDFs, Word documents, and images.
            </p>
          </div>
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search articles..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>
        </div>

        {categories.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  selectedCat === cat
                    ? 'bg-rose-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
            <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
              No blog posts published yet
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add posts with text, images, videos, HTML, and shortcodes from Admin &rarr; Posts.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((post) => {
              const dateStr = new Date(post.publishedAt || post.updatedAt).toLocaleDateString(undefined, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              });
              return (
                <a
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    onNavigate('post', undefined, null, post.slug);
                  }}
                  className="group flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-rose-400 hover:shadow-md transition-all"
                >
                  {post.featuredImage ? (
                    <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={resolveSslUrl(post.featuredImage, siteConfig)}
                        alt={post.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[16/10] w-full bg-gradient-to-br from-rose-500/15 via-slate-100 to-indigo-500/15 dark:from-rose-950/50 dark:via-slate-900 dark:to-indigo-950/40 flex items-center justify-center text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {post.category || 'Article'}
                    </div>
                  )}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {post.category && (
                          <span className="font-semibold text-rose-600 dark:text-rose-400">{post.category}</span>
                        )}
                        <span>&middot;</span>
                        <span>{dateStr}</span>
                      </div>
                      <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-rose-600 dark:group-hover:text-rose-400 line-clamp-2">
                        {post.title}
                      </h2>
                      {post.excerpt && (
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                          {post.excerpt}
                        </p>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      Read article
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- SINGLE POST (/blog/:slug) OR PAGE (/:slug) ---
  const item = items.find((it) => it.type === mode && it.slug === slug && it.status === 'published');
  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          {mode === 'post' ? 'Post not found' : 'Page not found'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This {mode} may be unpublished or moved to a different URL slug.
        </p>
        <button
          type="button"
          onClick={() => onNavigate(mode === 'post' ? 'blog' : 'home')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {mode === 'post' ? 'Back to Blog' : 'Go Home'}
        </button>
      </div>
    );
  }

  const wordCount = item.contentHtml.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(1, Math.round(wordCount / 200));
  const dateStr = new Date(item.publishedAt || item.updatedAt).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const related = mode === 'post' ? publishedPosts.filter((p) => p.id !== item.id).slice(0, 3) : [];

  return (
    <article className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      <div className="space-y-4">
        {mode === 'post' && (
          <a
            href="/blog"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onNavigate('blog');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All blog posts
          </a>
        )}
        <div className="space-y-3">
          {mode === 'post' && item.category && (
            <div className="text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {item.category}
            </div>
          )}
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
            {item.title}
          </h1>
          {item.excerpt && (
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {item.excerpt}
            </p>
          )}
          {mode === 'post' && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                {item.author || 'Admin'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {dateStr}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {readMins} min read
              </span>
            </div>
          )}
        </div>
      </div>

      {item.featuredImage && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <img
            src={resolveSslUrl(item.featuredImage, siteConfig)}
            alt={item.title}
            className="w-full max-h-[480px] object-cover"
          />
        </div>
      )}

      {item.videoUrl && <VideoPlayer url={item.videoUrl} title={item.title} siteConfig={siteConfig} />}

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
        <CmsRichBody html={item.contentHtml} siteConfig={siteConfig} cmsItems={items} onNavigate={onNavigate} />
      </div>

      {item.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Tag className="w-3.5 h-3.5 text-slate-400" />
          {item.tags.map((t) => (
            <span
              key={t}
              className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              #{t}
            </span>
          ))}
        </div>
      )}

      {related.length > 0 && (
        <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">More from the Blog</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {related.map((p) => (
              <a
                key={p.id}
                href={`/blog/${p.slug}`}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onNavigate('post', undefined, null, p.slug);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-rose-400 space-y-1 transition-colors"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                  {p.title}
                </div>
                {p.excerpt && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {p.excerpt}
                  </div>
                )}
              </a>
            ))}
          </div>
        </section>
      )}
    </article>
  );
};
