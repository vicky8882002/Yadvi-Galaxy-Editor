import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Save,
  Trash2,
  Edit3,
  Eye,
  Code2,
  FileText,
  ExternalLink,
  ArrowLeft,
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Link2,
  Image as ImageIcon,
  Video,
  Upload,
  Search,
  Sparkles,
  Copy,
  Check,
  Navigation,
} from 'lucide-react';
import { CmsRichBody } from './CmsContentView';
import {
  apiAdminCreateCms,
  apiAdminDeleteCms,
  apiAdminUpdateCms,
} from '../lib/adminApi';
import { SHORTCODE_REFERENCE } from '../lib/cmsSanitizer';
import { slugifyText } from '../data/defaultHeaderMenu';
import type { CmsContentItem, CmsContentStatus, CmsContentType, SiteConfig } from '../types';

interface AdminCmsPanelProps {
  type: CmsContentType;
  token: string;
  items: CmsContentItem[];
  siteConfig: SiteConfig;
  authorName: string;
  onItemsChanged: (next: CmsContentItem[]) => void;
  onAddToMenu: (label: string, url: string) => void;
  onFlash: (msg: string, kind?: 'ok' | 'err') => void;
}

interface EditorState {
  id: string | null;
  title: string;
  slug: string;
  slugManual: boolean;
  excerpt: string;
  contentHtml: string;
  featuredImage: string;
  videoUrl: string;
  category: string;
  tagsText: string;
  author: string;
  status: CmsContentStatus;
  seoTitle: string;
  seoDescription: string;
  showInFooter: boolean;
}

function emptyEditor(type: CmsContentType, authorName: string): EditorState {
  return {
    id: null,
    title: '',
    slug: '',
    slugManual: false,
    excerpt: '',
    contentHtml: '',
    featuredImage: '',
    videoUrl: '',
    category: type === 'post' ? 'Guides' : '',
    tagsText: '',
    author: authorName || 'Admin',
    status: 'published',
    seoTitle: '',
    seoDescription: '',
    showInFooter: false,
  };
}

export const AdminCmsPanel: React.FC<AdminCmsPanelProps> = ({
  type,
  token,
  items,
  siteConfig,
  authorName,
  onItemsChanged,
  onAddToMenu,
  onFlash,
}) => {
  const isPost = type === 'post';
  const labelSingular = isPost ? 'Post' : 'Page';
  const labelPlural = isPost ? 'Posts' : 'Pages';
  const prefix = isPost ? '/blog/' : '/';

  const [editing, setEditing] = useState<EditorState | null>(null);
  const [editorMode, setEditorMode] = useState<'visual' | 'html' | 'preview'>('visual');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [shortcodeDrawer, setShortcodeDrawer] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [mediaModal, setMediaModal] = useState<'image' | 'video' | 'link' | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaAlt, setMediaAlt] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaWidth, setMediaWidth] = useState('100%');

  const htmlAreaRef = useRef<HTMLTextAreaElement>(null);
  const featuredInputRef = useRef<HTMLInputElement>(null);
  const inlineImgInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    return items
      .filter((it) => it.type === type)
      .filter((it) => statusFilter === 'all' || it.status === statusFilter)
      .filter((it) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          it.title.toLowerCase().includes(q) ||
          it.slug.toLowerCase().includes(q) ||
          it.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [items, type, statusFilter, search]);

  const startCreate = () => {
    setEditing(emptyEditor(type, authorName));
    setEditorMode('visual');
  };

  const startEdit = (item: CmsContentItem) => {
    setEditing({
      id: item.id,
      title: item.title,
      slug: item.slug,
      slugManual: true,
      excerpt: item.excerpt,
      contentHtml: item.contentHtml,
      featuredImage: item.featuredImage,
      videoUrl: item.videoUrl,
      category: item.category,
      tagsText: item.tags.join(', '),
      author: item.author,
      status: item.status,
      seoTitle: item.seoTitle,
      seoDescription: item.seoDescription,
      showInFooter: Boolean(item.showInFooter),
    });
    setEditorMode('visual');
  };

  const insertSnippet = (snippet: string) => {
    if (!editing) return;
    const el = htmlAreaRef.current;
    if (el) {
      const start = el.selectionStart ?? editing.contentHtml.length;
      const end = el.selectionEnd ?? start;
      const next = editing.contentHtml.slice(0, start) + snippet + editing.contentHtml.slice(end);
      setEditing((s) => (s ? { ...s, contentHtml: next } : s));
      window.setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + snippet.length, start + snippet.length);
      }, 20);
    } else {
      setEditing((s) =>
        s
          ? {
              ...s,
              contentHtml: s.contentHtml ? `${s.contentHtml}\n${snippet}` : snippet,
            }
          : s
      );
    }
  };

  const wrapSelection = (openTag: string, closeTag: string, fallback = 'Text') => {
    if (!editing) return;
    const el = htmlAreaRef.current;
    if (el) {
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const selected = editing.contentHtml.slice(start, end) || fallback;
      const next =
        editing.contentHtml.slice(0, start) +
        `${openTag}${selected}${closeTag}` +
        editing.contentHtml.slice(end);
      setEditing((s) => (s ? { ...s, contentHtml: next } : s));
      window.setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + openTag.length, start + openTag.length + selected.length);
      }, 20);
    } else {
      insertSnippet(`${openTag}${fallback}${closeTag}`);
    }
  };

  const handleFileToDataUrl = (file: File, onLoaded: (url: string) => void) => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      onFlash('Please select a PNG, JPG, WEBP, or GIF image.', 'err');
      return;
    }
    if (file.size > 450 * 1024) {
      onFlash('Image must be under 450 KB. Resize it first in Image Resizer.', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const confirmMediaInsert = () => {
    const url = mediaUrl.trim();
    if (!url) return;
    const escAttr = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escText = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (mediaModal === 'image') {
      insertSnippet(
        `\n[yadvi_image url="${escAttr(url)}" alt="${escAttr(mediaAlt)}" caption="${escAttr(mediaCaption)}" width="${escAttr(mediaWidth || '100%')}"]\n`
      );
    } else if (mediaModal === 'video') {
      insertSnippet(
        `\n[yadvi_video url="${escAttr(url)}" title="${escAttr(mediaAlt || 'Video')}"]\n`
      );
    } else if (mediaModal === 'link') {
      const label = mediaAlt.trim() || url;
      insertSnippet(`<a href="${escAttr(url)}" target="_blank" rel="noopener noreferrer">${escText(label)}</a>`);
    }
    setMediaModal(null);
    setMediaUrl('');
    setMediaAlt('');
    setMediaCaption('');
  };

  const handleSave = async (overrideStatus?: CmsContentStatus) => {
    if (!editing) return;
    const title = editing.title.trim();
    if (!title) {
      onFlash(`Please enter a ${labelSingular.toLowerCase()} title.`, 'err');
      return;
    }
    const slug = slugifyText(editing.slug || title);
    if (!slug) {
      onFlash('Please enter a valid custom URL slug.', 'err');
      return;
    }
    const payload = {
      type,
      title,
      slug,
      excerpt: editing.excerpt.trim(),
      contentHtml: editing.contentHtml,
      featuredImage: editing.featuredImage.trim(),
      videoUrl: editing.videoUrl.trim(),
      category: editing.category.trim(),
      tags: editing.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      author: editing.author.trim() || authorName || 'Admin',
      status: overrideStatus ?? editing.status,
      seoTitle: editing.seoTitle.trim(),
      seoDescription: editing.seoDescription.trim(),
      showInFooter: editing.showInFooter,
    };

    setBusy(true);
    try {
      let saved: CmsContentItem;
      if (editing.id) {
        saved = await apiAdminUpdateCms(token, editing.id, payload);
        onItemsChanged(items.map((it) => (it.id === saved.id ? saved : it)));
        onFlash(`${labelSingular} updated and saved.`);
      } else {
        saved = await apiAdminCreateCms(token, payload);
        onItemsChanged([saved, ...items]);
        onFlash(`${labelSingular} created successfully.`);
      }
      setEditing({
        ...editing,
        id: saved.id,
        slug: saved.slug,
        slugManual: true,
        status: saved.status,
      });
    } catch (err: any) {
      onFlash(err?.message || `Could not save ${labelSingular.toLowerCase()}.`, 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (item: CmsContentItem) => {
    setBusy(true);
    try {
      await apiAdminDeleteCms(token, item.id);
      onItemsChanged(items.filter((it) => it.id !== item.id));
      if (editing?.id === item.id) setEditing(null);
      onFlash(`${labelSingular} deleted.`);
    } catch (err: any) {
      onFlash(err?.message || `Could not delete ${labelSingular.toLowerCase()}.`, 'err');
    } finally {
      setBusy(false);
    }
  };

  // --- EDITOR VIEW ---
  if (editing) {
    const liveUrl = `${prefix}${editing.slug || slugifyText(editing.title) || 'your-slug'}`;
    return (
      <div className="space-y-5 text-xs">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All {labelPlural}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {editing.id && editing.status === 'published' && (
              <a
                href={liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Live
              </a>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSave('draft')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSave('published')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {busy ? 'Saving...' : editing.id ? 'Update & Publish' : `Publish ${labelSingular}`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Main Content Column */}
          <div className="xl:col-span-8 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <input
                type="text"
                value={editing.title}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditing((s) =>
                    s
                      ? {
                          ...s,
                          title: val,
                          slug: s.slugManual ? s.slug : slugifyText(val),
                        }
                      : s
                  );
                }}
                placeholder={`${labelSingular} title...`}
                className="w-full text-xl font-bold px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />

              {/* Custom URL Slug */}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                <span className="font-semibold text-slate-500 shrink-0">Permalink Slug:</span>
                <span className="font-mono text-slate-400">{prefix}</span>
                <input
                  type="text"
                  value={editing.slug}
                  onChange={(e) =>
                    setEditing((s) =>
                      s ? { ...s, slug: slugifyText(e.target.value), slugManual: true } : s
                    )
                  }
                  placeholder="custom-url-slug"
                  className="flex-1 min-w-[140px] bg-transparent font-mono font-semibold text-rose-600 dark:text-rose-400 focus:outline-none"
                />
              </div>

              {/* Editor Mode Switcher + Toolbar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800 px-3 py-2 border-b border-slate-200 dark:border-slate-700">
                  <div className="flex flex-wrap items-center gap-1">
                    {editorMode !== 'preview' && (
                      <>
                        <button type="button" onClick={() => wrapSelection('<h2>', '</h2>', 'Section Heading')} title="Heading 2" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Heading2 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => wrapSelection('<h3>', '</h3>', 'Subheading')} title="Heading 3" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Heading3 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => wrapSelection('<strong>', '</strong>', 'Bold text')} title="Bold" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Bold className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => wrapSelection('<em>', '</em>', 'Italic text')} title="Italic" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Italic className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => wrapSelection('<u>', '</u>', 'Underlined')} title="Underline" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Underline className="w-3.5 h-3.5" /></button>
                        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-600" />
                        <button type="button" onClick={() => insertSnippet('\n<ul>\n  <li>Item one</li>\n  <li>Item two</li>\n</ul>\n')} title="Bullet list" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><List className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => insertSnippet('\n<ol>\n  <li>Step one</li>\n  <li>Step two</li>\n</ol>\n')} title="Numbered list" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><ListOrdered className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => wrapSelection('<blockquote>', '</blockquote>', 'Quoted text')} title="Quote" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Quote className="w-3.5 h-3.5" /></button>
                        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-600" />
                        <button type="button" onClick={() => setMediaModal('link')} title="Insert link" className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"><Link2 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => setMediaModal('image')} title="Insert image URL or upload" className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white dark:hover:bg-slate-700 font-medium cursor-pointer"><ImageIcon className="w-3.5 h-3.5" /> Image</button>
                        <button type="button" onClick={() => setMediaModal('video')} title="Embed YouTube / Vimeo / MP4 video" className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white dark:hover:bg-slate-700 font-medium cursor-pointer"><Video className="w-3.5 h-3.5" /> Video</button>
                        <button type="button" onClick={() => setShortcodeDrawer((v) => !v)} title="Insert WordPress-style shortcode" className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600/10 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-600/20 cursor-pointer"><Sparkles className="w-3.5 h-3.5" /> Shortcodes</button>
                      </>
                    )}
                  </div>

                  <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 overflow-hidden shrink-0">
                    {([
                      ['visual', 'Editor', FileText],
                      ['html', 'HTML Code', Code2],
                      ['preview', 'Preview', Eye],
                    ] as const).map(([m, lbl, Icon]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setEditorMode(m)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          editorMode === m ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Shortcodes Quick Inserter Drawer */}
                {shortcodeDrawer && editorMode !== 'preview' && (
                  <div className="border-b border-slate-200 dark:border-slate-700 bg-rose-50/40 dark:bg-rose-950/20 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SHORTCODE_REFERENCE.map((sc) => (
                      <div key={sc.label} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[11px]">{sc.label}</div>
                          <div className="text-[10px] text-slate-500 truncate">{sc.desc}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(sc.code).then(() => {
                                setCopiedCode(sc.label);
                                window.setTimeout(() => setCopiedCode(null), 1500);
                              }).catch(() => undefined);
                            }}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Copy shortcode"
                          >
                            {copiedCode === sc.label ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => insertSnippet(`\n${sc.code}\n`)}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Insert
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {editorMode === 'preview' ? (
                  <div className="p-6 bg-white dark:bg-slate-900 min-h-[360px]">
                    {editing.contentHtml.trim() ? (
                      <CmsRichBody
                        html={editing.contentHtml}
                        siteConfig={siteConfig}
                        cmsItems={items}
                      />
                    ) : (
                      <p className="text-slate-400 italic">Nothing to preview yet. Add text, images, videos, HTML, or shortcodes.</p>
                    )}
                  </div>
                ) : (
                  <textarea
                    ref={htmlAreaRef}
                    rows={18}
                    value={editing.contentHtml}
                    onChange={(e) => setEditing((s) => (s ? { ...s, contentHtml: e.target.value } : s))}
                    placeholder={
                      editorMode === 'html'
                        ? '<div class="p-6 rounded-xl bg-slate-50">\n  <h2>Custom HTML Block</h2>\n  <p>Supports full HTML + [yadvi_ad slot="home_mid"] + [yadvi_video url="..."]</p>\n</div>'
                        : 'Write your content here... Use the toolbar to insert headings, images, videos, links, HTML blocks, or WordPress-style shortcodes like [yadvi_ad slot="home_mid"] and [yadvi_tool id="pdf-to-docx"].'
                    }
                    className={`w-full p-4 bg-white dark:bg-slate-950 focus:outline-none leading-relaxed ${
                      editorMode === 'html' ? 'font-mono text-xs' : 'text-sm'
                    }`}
                  />
                )}
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Excerpt / Short Summary</span>
                <textarea
                  rows={2}
                  value={editing.excerpt}
                  onChange={(e) => setEditing((s) => (s ? { ...s, excerpt: e.target.value } : s))}
                  placeholder="Shown on the Blog cards and search previews..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>

            {/* SEO Box */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Search Engine (SEO) Settings</h3>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Meta Title</span>
                <input
                  type="text"
                  value={editing.seoTitle}
                  onChange={(e) => setEditing((s) => (s ? { ...s, seoTitle: e.target.value } : s))}
                  placeholder={editing.title ? `${editing.title} | ${siteConfig.brandName}` : 'Optional custom SEO title'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Meta Description</span>
                <textarea
                  rows={2}
                  value={editing.seoDescription}
                  onChange={(e) => setEditing((s) => (s ? { ...s, seoDescription: e.target.value } : s))}
                  placeholder="Recommended 120–160 characters for Google search results"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>
          </div>

          {/* Right Sidebar Settings */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Publish Settings</h3>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Status</span>
                <select
                  value={editing.status}
                  onChange={(e) =>
                    setEditing((s) => (s ? { ...s, status: e.target.value as CmsContentStatus } : s))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="published">Published (Live)</option>
                  <option value="draft">Draft (Hidden)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">Author</span>
                <input
                  type="text"
                  value={editing.author}
                  onChange={(e) => setEditing((s) => (s ? { ...s, author: e.target.value } : s))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              {isPost && (
                <>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Category</span>
                    <input
                      type="text"
                      value={editing.category}
                      onChange={(e) => setEditing((s) => (s ? { ...s, category: e.target.value } : s))}
                      placeholder="e.g. Tutorials, News, PDF Tips"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Tags (comma separated)</span>
                    <input
                      type="text"
                      value={editing.tagsText}
                      onChange={(e) => setEditing((s) => (s ? { ...s, tagsText: e.target.value } : s))}
                      placeholder="pdf, word, converter"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  const slug = editing.slug || slugifyText(editing.title);
                  if (!slug) {
                    onFlash('Save with a title/slug first.', 'err');
                    return;
                  }
                  onAddToMenu(editing.title || slug, `${prefix}${slug}`);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-rose-600" />
                Add to Header Menu
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold">Featured Image</h3>
              {editing.featuredImage && (
                <img
                  src={editing.featuredImage}
                  alt="Featured preview"
                  className="w-full h-36 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                />
              )}
              <input
                type="text"
                value={editing.featuredImage.startsWith('data:') ? '' : editing.featuredImage}
                onChange={(e) => setEditing((s) => (s ? { ...s, featuredImage: e.target.value } : s))}
                placeholder="https://... or upload below"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
              <div className="flex items-center gap-2">
                <input
                  ref={featuredInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileToDataUrl(f, (url) => setEditing((s) => (s ? { ...s, featuredImage: url } : s)));
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => featuredInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 cursor-pointer font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Image
                </button>
                {editing.featuredImage && (
                  <button
                    type="button"
                    onClick={() => setEditing((s) => (s ? { ...s, featuredImage: '' } : s))}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <h3 className="text-sm font-semibold">Featured Video (Optional)</h3>
              <p className="text-[11px] text-slate-500">
                Paste a YouTube, Vimeo, Dailymotion, or direct `.mp4` link to display at the top of the {labelSingular.toLowerCase()}.
              </p>
              <input
                type="text"
                value={editing.videoUrl}
                onChange={(e) => setEditing((s) => (s ? { ...s, videoUrl: e.target.value } : s))}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Media / Link Insert Modal */}
        {mediaModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl">
              <h3 className="text-sm font-bold">
                {mediaModal === 'image' ? 'Insert Image' : mediaModal === 'video' ? 'Embed Video' : 'Insert Link'}
              </h3>
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {mediaModal === 'video' ? 'YouTube, Vimeo, or MP4 URL' : 'URL'}
                </span>
                <input
                  type="text"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={mediaModal === 'video' ? 'https://www.youtube.com/watch?v=...' : 'https://...'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              {mediaModal === 'image' && (
                <div>
                  <input
                    ref={inlineImgInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileToDataUrl(f, (url) => setMediaUrl(url));
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => inlineImgInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Or upload image file
                  </button>
                </div>
              )}
              <label className="block space-y-1">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {mediaModal === 'link' ? 'Link Text' : mediaModal === 'video' ? 'Video Title' : 'Alt Text'}
                </span>
                <input
                  type="text"
                  value={mediaAlt}
                  onChange={(e) => setMediaAlt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              {mediaModal === 'image' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Caption</span>
                    <input
                      type="text"
                      value={mediaCaption}
                      onChange={(e) => setMediaCaption(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-slate-600 dark:text-slate-300">Width</span>
                    <input
                      type="text"
                      value={mediaWidth}
                      onChange={(e) => setMediaWidth(e.target.value)}
                      placeholder="100% or 600px"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                  </label>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMediaModal(null)}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmMediaInsert}
                  disabled={!mediaUrl.trim()}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Insert
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- LIST VIEW ---
  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            {isPost ? 'Blog Posts' : 'Custom Pages'} ({filtered.length})
          </h2>
          <p className="text-slate-500 mt-0.5">
            {isPost
              ? 'Publish blog articles with text, images, video embeds, full HTML, shortcodes, and custom /blog/slug URLs.'
              : 'Create standalone pages (About, Privacy, Guides, Landing Pages) with custom root URL slugs like /about-us.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isPost && (
            <a
              href="/blog"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open /blog
            </a>
          )}
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New {labelSingular}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${labelPlural.toLowerCase()}...`}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            No {labelPlural.toLowerCase()} yet
          </div>
          <p className="text-slate-500">
            Click &ldquo;New {labelSingular}&rdquo; to create your first {labelSingular.toLowerCase()} with images, video, HTML, and shortcodes.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-semibold">Title</th>
                <th className="px-4 py-3 font-semibold">URL Slug</th>
                {isPost && <th className="px-4 py-3 font-semibold">Category</th>}
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item) => {
                const liveUrl = `${prefix}${item.slug}`;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="hover:text-rose-600 text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">{liveUrl}</td>
                    {isPost && <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.category || '—'}</td>}
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                          item.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {item.status === 'published' && (
                          <a
                            href={liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View live"
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onAddToMenu(item.title, liveUrl)}
                          title="Add to Header Menu"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          title="Edit"
                          className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          disabled={busy}
                          title="Delete"
                          className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
