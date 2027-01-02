import React, { useState } from 'react';
import {
  GripVertical,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { MenuIcon } from './MenuIcon';
import {
  DEFAULT_HEADER_MENU,
  FONT_WEIGHT_OPTIONS,
  MENU_FONT_OPTIONS,
  MENU_ICON_OPTIONS,
} from '../data/defaultHeaderMenu';
import type { CmsContentItem, HeaderMenuItem, SiteConfig } from '../types';

interface AdminMenuBuilderPanelProps {
  draft: SiteConfig;
  setDraft: React.Dispatch<React.SetStateAction<SiteConfig>>;
  cmsItems: CmsContentItem[];
  busy: boolean;
  onSave: (patch?: Partial<SiteConfig>) => Promise<void>;
}

function cloneItems(items: HeaderMenuItem[]): HeaderMenuItem[] {
  return items.map((it) => ({
    ...it,
    children: it.children ? it.children.map((c) => ({ ...c })) : [],
  }));
}

export const AdminMenuBuilderPanel: React.FC<AdminMenuBuilderPanelProps> = ({
  draft,
  setDraft,
  cmsItems,
  busy,
  onSave,
}) => {
  const menu: HeaderMenuItem[] = Array.isArray(draft.headerMenu) && draft.headerMenu.length > 0
    ? draft.headerMenu
    : DEFAULT_HEADER_MENU;

  const [expandedId, setExpandedId] = useState<string | null>(menu[0]?.id || null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [childDrag, setChildDrag] = useState<{ parentId: string; idx: number } | null>(null);

  // Quick-add custom link form
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('/');
  const [newIcon, setNewIcon] = useState('');
  const [newTab, setNewTab] = useState(false);

  const updateMenu = (next: HeaderMenuItem[]) => {
    setDraft((d) => ({ ...d, headerMenu: next }));
  };

  const patchItem = (id: string, patch: Partial<HeaderMenuItem>) => {
    updateMenu(menu.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= menu.length || from === to) return;
    const next = cloneItems(menu);
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    updateMenu(next);
  };

  const moveChild = (parentId: string, from: number, to: number) => {
    const next = cloneItems(menu);
    const parent = next.find((p) => p.id === parentId);
    if (!parent || !parent.children) return;
    if (to < 0 || to >= parent.children.length || from === to) return;
    const [moved] = parent.children.splice(from, 1);
    parent.children.splice(to, 0, moved);
    updateMenu(next);
  };

  const addMenuItem = (label: string, url: string, icon = '', openInNewTab = false) => {
    const cleanLabel = label.trim();
    const cleanUrl = url.trim() || '/';
    if (!cleanLabel) return;
    const item: HeaderMenuItem = {
      id: `nav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: cleanLabel,
      url: cleanUrl,
      icon,
      color: '',
      activeColor: '',
      fontFamily: '',
      fontSize: 14,
      fontWeight: 500,
      openInNewTab,
      visible: true,
      children: [],
    };
    updateMenu([...menu, item]);
    setExpandedId(item.id);
    setNewLabel('');
    setNewUrl('/');
    setNewIcon('');
    setNewTab(false);
  };

  const addChild = (parentId: string) => {
    const next = cloneItems(menu);
    const parent = next.find((p) => p.id === parentId);
    if (!parent) return;
    parent.children = parent.children || [];
    parent.children.push({
      id: `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: 'New Sub-Item',
      url: '/',
      icon: 'Link2',
      description: '',
      visible: true,
      openInNewTab: false,
    });
    updateMenu(next);
  };

  const patchChild = (parentId: string, childId: string, patch: Partial<HeaderMenuItem>) => {
    updateMenu(
      menu.map((p) =>
        p.id === parentId
          ? {
              ...p,
              children: (p.children || []).map((c) => (c.id === childId ? { ...c, ...patch } : c)),
            }
          : p
      )
    );
  };

  const removeChild = (parentId: string, childId: string) => {
    updateMenu(
      menu.map((p) =>
        p.id === parentId
          ? { ...p, children: (p.children || []).filter((c) => c.id !== childId) }
          : p
      )
    );
  };

  const publishedPages = cmsItems.filter((it) => it.type === 'page' && it.status === 'published');
  const publishedPosts = cmsItems.filter((it) => it.type === 'post' && it.status === 'published');

  return (
    <div className="space-y-6 text-xs">
      {/* Live Header Preview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Live Header Menu Preview</h2>
            <p className="text-slate-500 mt-0.5">
              Drag and drop rows below to reorder. Customize icons, text colors, active colors, fonts, weights (100–900), custom links, and dropdown sub-items.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateMenu(cloneItems(DEFAULT_HEADER_MENU))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              onClick={() => onSave({ headerMenu: menu })}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Menu
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 h-16 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="font-bold text-base whitespace-nowrap shrink-0 text-slate-900 dark:text-slate-50">
            {draft.brandFirst} <span className="text-rose-600">{draft.brandAccent}</span>
          </div>
          <div className="flex items-center gap-5 shrink-0">
            {menu.filter((it) => it.visible !== false).map((it) => (
              <span
                key={it.id}
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
                style={{
                  color: it.color || undefined,
                  fontFamily: it.fontFamily ? `"${it.fontFamily}", sans-serif` : undefined,
                  fontSize: it.fontSize ? `${it.fontSize}px` : '14px',
                  fontWeight: it.fontWeight || 500,
                }}
              >
                {it.icon && <MenuIcon name={it.icon} className="w-3.5 h-3.5 shrink-0" />}
                {it.label}
                {it.children && it.children.filter((c) => c.visible !== false).length > 0 && (
                  <ChevronDown className="w-3 h-3 opacity-70" />
                )}
              </span>
            ))}
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold whitespace-nowrap shrink-0">
            Sign in
          </span>
        </div>
      </div>

      {/* Main 2-Column Layout: Add Panel + Drag-Drop Tree */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Add Custom Link / Quick Add from Pages & Posts */}
        <div className="xl:col-span-4 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Add Custom Link</h3>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">Label</span>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Tutorials"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">URL or Internal Path</span>
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="/about-us or https://example.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">Icon (optional)</span>
              <select
                value={newIcon}
                onChange={(e) => setNewIcon(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {MENU_ICON_OPTIONS.map((ic) => (
                  <option key={ic || 'none'} value={ic}>
                    {ic || 'No Icon'}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newTab}
                onChange={(e) => setNewTab(e.target.checked)}
                className="accent-rose-600"
              />
              Open link in new tab
            </label>
            <button
              type="button"
              onClick={() => addMenuItem(newLabel, newUrl, newIcon, newTab)}
              disabled={!newLabel.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add to Menu
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold">Quick Add Built-In &amp; Content</h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Home', url: '/', icon: 'Home' },
                { label: 'Blog', url: '/blog', icon: 'Newspaper' },
                { label: 'PDF Editor', url: '/pdf-editor', icon: 'FileText' },
                { label: 'Unlock PDF', url: '/unlock-pdf', icon: 'Unlock' },
                { label: 'Word Studio', url: '/word-studio', icon: 'FileEdit' },
                { label: 'Converters', url: '/converters', icon: 'Layers' },
                { label: 'BG Remover', url: '/background-remover', icon: 'Eraser' },
                { label: 'Image Resizer', url: '/image-resizer', icon: 'Maximize2' },
                { label: 'Bulk Resize & Rename', url: '/bulk-image-resizer', icon: 'Images' },
              ].map((q) => (
                <button
                  key={q.url}
                  type="button"
                  onClick={() => addMenuItem(q.label, q.url, q.icon)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-400 font-medium cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  {q.label}
                </button>
              ))}
            </div>

            {publishedPages.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Published Pages</div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {publishedPages.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addMenuItem(p.title, `/${p.slug}`, 'FileText')}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <span className="truncate">{p.title}</span>
                      <Plus className="w-3 h-3 text-rose-600 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {publishedPosts.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Published Blog Posts</div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {publishedPosts.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addMenuItem(p.title, `/blog/${p.slug}`, 'BookOpen')}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left cursor-pointer"
                    >
                      <span className="truncate">{p.title}</span>
                      <Plus className="w-3 h-3 text-rose-600 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Drag & Drop Menu Structure */}
        <div className="xl:col-span-8 space-y-2.5">
          {menu.map((item, idx) => {
            const expanded = expandedId === item.id;
            const isDragOver = dragOverIdx === idx && dragIdx !== idx;
            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => {
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIdx(idx);
                }}
                onDragLeave={() => setDragOverIdx((v) => (v === idx ? null : v))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null) moveItem(dragIdx, idx);
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setDragOverIdx(null);
                }}
                className={`rounded-xl border bg-white dark:bg-slate-900 transition-all ${
                  isDragOver
                    ? 'border-rose-500 ring-2 ring-rose-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                } ${item.visible === false ? 'opacity-60' : ''}`}
              >
                {/* Row Header */}
                <div className="flex items-center gap-2 px-3 py-3">
                  <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : item.id)}
                    className="flex-1 flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    {item.icon && (
                      <MenuIcon
                        name={item.icon}
                        className="w-4 h-4 shrink-0"
                        style={{ color: item.color || undefined }}
                      />
                    )}
                    <span
                      className="font-semibold text-sm truncate"
                      style={{
                        color: item.color || undefined,
                        fontFamily: item.fontFamily ? `"${item.fontFamily}", sans-serif` : undefined,
                        fontWeight: item.fontWeight || 600,
                      }}
                    >
                      {item.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 truncate hidden sm:inline">
                      {item.url}
                    </span>
                    {item.children && item.children.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                        {item.children.length} sub
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, idx - 1)}
                      disabled={idx === 0}
                      title="Move up"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, idx + 1)}
                      disabled={idx === menu.length - 1}
                      title="Move down"
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => patchItem(item.id, { visible: item.visible === false })}
                      title={item.visible === false ? 'Show in header' : 'Hide from header'}
                      className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {item.visible === false ? (
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateMenu(menu.filter((m) => m.id !== item.id))}
                      title="Delete menu item"
                      className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded Editor */}
                {expanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800 p-4 space-y-4 bg-slate-50/60 dark:bg-slate-950/40 rounded-b-xl">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Menu Label</span>
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) => patchItem(item.id, { label: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Custom Link / Path</span>
                        <input
                          type="text"
                          value={item.url}
                          onChange={(e) => patchItem(item.id, { url: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Icon</span>
                        <select
                          value={item.icon || ''}
                          onChange={(e) => patchItem(item.id, { icon: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {MENU_ICON_OPTIONS.map((ic) => (
                            <option key={ic || 'none'} value={ic}>
                              {ic || 'No Icon'}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Text Color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={item.color || '#334155'}
                            onChange={(e) => patchItem(item.id, { color: e.target.value })}
                            className="h-8 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={item.color || ''}
                            placeholder="Default"
                            onChange={(e) => patchItem(item.id, { color: e.target.value })}
                            className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Active / Border Color</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={item.activeColor || '#e11d48'}
                            onChange={(e) => patchItem(item.id, { activeColor: e.target.value })}
                            className="h-8 w-10 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={item.activeColor || ''}
                            placeholder="Theme"
                            onChange={(e) => patchItem(item.id, { activeColor: e.target.value })}
                            className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                          />
                        </div>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Font Family</span>
                        <select
                          value={item.fontFamily || ''}
                          onChange={(e) => patchItem(item.id, { fontFamily: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          {MENU_FONT_OPTIONS.map((f) => (
                            <option key={f.label} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Font Size (px)</span>
                        <input
                          type="number"
                          min={11}
                          max={22}
                          value={item.fontSize || 14}
                          onChange={(e) => patchItem(item.id, { fontSize: Number(e.target.value) || 14 })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-600 dark:text-slate-300">Font Weight (Thickness)</span>
                        <select
                          value={item.fontWeight || 500}
                          onChange={(e) => patchItem(item.id, { fontWeight: Number(e.target.value) || 500 })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        >
                          {FONT_WEIGHT_OPTIONS.map((w) => (
                            <option key={w} value={w}>
                              {w} {w === 400 ? '(Normal)' : w === 500 ? '(Medium)' : w === 700 ? '(Bold)' : ''}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="flex items-end gap-3 pb-1">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(item.openInNewTab)}
                            onChange={(e) => patchItem(item.id, { openInNewTab: e.target.checked })}
                            className="accent-rose-600"
                          />
                          <ExternalLink className="w-3 h-3" />
                          New tab
                        </label>
                      </div>
                    </div>

                    {/* Dropdown Sub-Items */}
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Dropdown Sub-Items (optional)
                        </span>
                        <button
                          type="button"
                          onClick={() => addChild(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          Add Sub-Item
                        </button>
                      </div>

                      {(item.children || []).map((child, cIdx) => (
                        <div
                          key={child.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setChildDrag({ parentId: item.id, idx: cIdx });
                          }}
                          onDragOver={(e) => {
                            if (childDrag?.parentId === item.id) e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (childDrag?.parentId === item.id) {
                              moveChild(item.id, childDrag.idx, cIdx);
                            }
                            setChildDrag(null);
                          }}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2"
                        >
                          <div className="sm:col-span-3 flex items-center gap-1.5">
                            <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                            <input
                              type="text"
                              value={child.label}
                              onChange={(e) => patchChild(item.id, child.id, { label: e.target.value })}
                              placeholder="Sub-label"
                              className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                            />
                          </div>
                          <input
                            type="text"
                            value={child.url}
                            onChange={(e) => patchChild(item.id, child.id, { url: e.target.value })}
                            placeholder="/path"
                            className="sm:col-span-3 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                          />
                          <input
                            type="text"
                            value={child.description || ''}
                            onChange={(e) => patchChild(item.id, child.id, { description: e.target.value })}
                            placeholder="Short description"
                            className="sm:col-span-3 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          />
                          <select
                            value={child.icon || ''}
                            onChange={(e) => patchChild(item.id, child.id, { icon: e.target.value })}
                            className="sm:col-span-2 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          >
                            {MENU_ICON_OPTIONS.map((ic) => (
                              <option key={ic || 'none'} value={ic}>
                                {ic || 'None'}
                              </option>
                            ))}
                          </select>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeChild(item.id, child.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="Remove sub-item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
