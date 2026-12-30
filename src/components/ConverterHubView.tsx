import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Share2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  ArrowRight,
  ChevronRight,
  Info,
  Server,
  Globe,
  Link2,
  Check,
} from 'lucide-react';
import {
  CONVERTER_CATEGORIES,
  type ConverterCategoryId,
  type ConverterItem,
} from '../data/converterCatalog';
import {
  addPageNumbersToPdf,
  compressPdfFile,
  decryptFileWithPassword,
  encryptFileWithPassword,
  mergePdfFiles,
  rotatePdfFile,
  runUniversalConversion,
  splitPdfFile,
  watermarkPdfFile,
  type ConversionResult,
} from '../lib/universalConverter';
import { plainTextToPdf } from '../lib/pdfEngine';
import { formatBytes } from '../lib/api';
import { FontPicker } from './FontPicker';
import { SelfHostedStackModal } from './SelfHostedStackModal';
import { AdUnitSlot } from './AdUnitSlot';
import { getEffectiveToolMeta } from '../data/defaultHeaderMenu';
import type { SiteConfig } from '../types';

interface ConverterHubViewProps {
  initialCategory?: ConverterCategoryId;
  initialToolId?: string | null;
  siteConfig?: SiteConfig;
  onSelectRoute?: (categoryId: ConverterCategoryId, toolId: string | null) => void;
  onGoHome?: () => void;
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const MULTI_OUTPUT_CHOICES: Record<string, Array<{ value: string; label: string }>> = {
  'pdf-to-docx': [
    { value: 'layout', label: 'Editable Layout (Borders & Colors)' },
    { value: 'visual', label: 'Exact Visual Pages' },
  ],
  'pdf-to-json': [
    { value: 'json', label: 'JSON' },
    { value: 'xml', label: 'XML' },
  ],
  'pdf-to-odt': [
    { value: 'odt', label: 'ODT (Text)' },
    { value: 'ods', label: 'ODS (Sheet)' },
    { value: 'odp', label: 'ODP (Slides)' },
  ],
  'tex-to-pdf': [
    { value: 'pdf', label: 'PDF' },
    { value: 'docx', label: 'DOCX' },
    { value: 'html', label: 'HTML' },
  ],
  'xlsx-to-html': [
    { value: 'html', label: 'HTML (from XLSX)' },
    { value: 'csv', label: 'CSV (from SQL)' },
    { value: 'json', label: 'JSON (from SQL)' },
  ],
  'pptx-to-png': [
    { value: 'png', label: 'PNG Slides' },
    { value: 'jpg', label: 'JPG Slides' },
  ],
  'svg-to-png': [
    { value: 'png', label: 'PNG' },
    { value: 'jpg', label: 'JPG' },
    { value: 'svg', label: 'SVG (Vector Wrap)' },
  ],
  'audio-to-mp3': [
    { value: 'mp3', label: 'MP3 (128 kbps)' },
    { value: 'wav', label: 'WAV (16-bit PCM)' },
  ],
  'm4a-to-mp3': [
    { value: 'mp3', label: 'MP3' },
    { value: 'wav', label: 'WAV' },
  ],
  'flac-to-mp3': [
    { value: 'mp3', label: 'MP3' },
    { value: 'wav', label: 'WAV' },
  ],
  'ogg-to-mp3': [
    { value: 'mp3', label: 'MP3' },
    { value: 'wav', label: 'WAV' },
  ],
  'video-to-mp3': [
    { value: 'mp3', label: 'MP3 Audio' },
    { value: 'wav', label: 'WAV Audio' },
  ],
  'zip-targz': [
    { value: 'zip', label: 'ZIP Archive' },
    { value: 'tar.gz', label: 'TAR.GZ Archive' },
  ],
  'ocr-searchable': [
    { value: 'pdf', label: 'Searchable PDF' },
    { value: 'txt', label: 'Plain Text (.txt)' },
  ],
};

export const ConverterHubView: React.FC<ConverterHubViewProps> = ({
  initialCategory = 'pdf-office',
  initialToolId = null,
  siteConfig,
  onSelectRoute,
  onGoHome,
  onProtectedExport,
}) => {
  const resolveInitialTool = (catId: ConverterCategoryId, toolId: string | null): ConverterItem | null => {
    const cat = CONVERTER_CATEGORIES.find((c) => c.id === catId);
    if (toolId) {
      const exact = cat?.items.find((it) => it.id === toolId);
      if (exact) return exact;
      for (const c of CONVERTER_CATEGORIES) {
        const hit = c.items.find((it) => it.id === toolId);
        if (hit) return hit;
      }
    }
    return cat?.items[0] || CONVERTER_CATEGORIES[0].items[0] || null;
  };

  const [activeCatId, setActiveCatId] = useState<ConverterCategoryId>(initialCategory);
  const [search, setSearch] = useState('');
  const [selectedTool, setSelectedTool] = useState<ConverterItem | null>(() =>
    resolveInitialTool(initialCategory, initialToolId)
  );
  const [files, setFiles] = useState<File[]>([]);
  const [targetExt, setTargetExt] = useState<string>(() => {
    const initial = resolveInitialTool(initialCategory, initialToolId);
    return initial ? MULTI_OUTPUT_CHOICES[initial.id]?.[0]?.value || initial.outputExt : '';
  });
  const [urlInput, setUrlInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Sync when URL changes externally (browser back/forward or footer links)
  useEffect(() => {
    const nextTool = resolveInitialTool(initialCategory, initialToolId);
    setActiveCatId(initialCategory);
    setSelectedTool(nextTool);
    setSearch('');
    setFiles([]);
    setResult(null);
    setError(null);
    setProgressMsg(null);
    setUrlInput('');
    setTargetExt(nextTool ? MULTI_OUTPUT_CHOICES[nextTool.id]?.[0]?.value || nextTool.outputExt : '');
  }, [initialCategory, initialToolId]);

  // PDF Utility options
  const [splitRange, setSplitRange] = useState('');
  const [compressQuality, setCompressQuality] = useState(65);
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [lockPassword, setLockPassword] = useState('');
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkFont, setWatermarkFont] = useState('Plus Jakarta Sans');
  const [watermarkColor, setWatermarkColor] = useState('#e11d48');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.24);
  const [watermarkAngle, setWatermarkAngle] = useState(-35);
  const [pageNumFont, setPageNumFont] = useState('IBM Plex Mono');
  const [pageNumPos, setPageNumPos] = useState<'bottom-center' | 'bottom-right' | 'top-right'>('bottom-center');
  const [ocrMode, setOcrMode] = useState<'auto' | 'force-ocr'>('auto');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeCategory = CONVERTER_CATEGORIES.find((c) => c.id === activeCatId) || CONVERTER_CATEGORIES[0];

  const filteredTools = search.trim()
    ? CONVERTER_CATEGORIES.flatMap((cat) =>
        cat.items
          .filter((it) => {
            const q = search.toLowerCase();
            return (
              `#${it.serial}`.includes(q) ||
              it.title.toLowerCase().includes(q) ||
              it.from.toLowerCase().includes(q) ||
              it.to.toLowerCase().includes(q) ||
              it.description.toLowerCase().includes(q)
            );
          })
          .map((it) => ({ ...it, categoryLabel: cat.shortLabel }))
      )
    : activeCategory.items.map((it) => ({ ...it, categoryLabel: activeCategory.shortLabel }));

  const pickTool = (tool: ConverterItem, nextCatId?: ConverterCategoryId) => {
    const resolvedCat =
      nextCatId ||
      CONVERTER_CATEGORIES.find((c) => c.items.some((it) => it.id === tool.id))?.id ||
      activeCatId;
    setActiveCatId(resolvedCat);
    setSelectedTool(tool);
    setFiles([]);
    setResult(null);
    setError(null);
    setProgressMsg(null);
    setUrlInput('');
    const choices = MULTI_OUTPUT_CHOICES[tool.id];
    setTargetExt(choices?.[0]?.value || tool.outputExt);
    onSelectRoute?.(resolvedCat, tool.id);
  };

  const handleCopyToolLink = async () => {
    if (!selectedTool) return;
    try {
      const eff = getEffectiveToolMeta(
        selectedTool.id,
        { title: selectedTool.title, slug: selectedTool.id, description: selectedTool.description },
        siteConfig?.toolOverrides
      );
      await navigator.clipboard.writeText(`${window.location.origin}/convert/${eff.slug}`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, fn: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    fn();
  };

  const handleConvert = async () => {
    if (!selectedTool) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setProgressMsg(null);
    try {
      // Handle #12 URL -> PDF directly via safe SSRF-guarded server fetch
      if (selectedTool.id === 'html-to-pdf' && urlInput.trim() && files.length === 0) {
        setProgressMsg('Fetching web page safely...');
        const res = await fetch('/api/convert/fetch-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: urlInput.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not convert that URL.');
        const bytes = await plainTextToPdf(data.title || 'Web_Page', data.text || '');
        const safeStem = (data.title || 'webpage').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60);
        setResult({
          blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
          filename: `${safeStem}.pdf`,
          mimeType: 'application/pdf',
          summary: `Converted ${data.sourceUrl} to PDF.`,
        });
        return;
      }

      if (files.length === 0) throw new Error('Please upload a file first.');

      let out: ConversionResult;
      if (selectedTool.id === 'util-merge') {
        if (files.length < 2) throw new Error('Select at least 2 PDF files to merge.');
        out = await mergePdfFiles(files);
      } else if (selectedTool.id === 'util-split') {
        out = await splitPdfFile(files[0], splitRange);
      } else if (selectedTool.id === 'util-compress') {
        out = await compressPdfFile(files[0], compressQuality);
      } else if (selectedTool.id === 'util-rotate') {
        out = await rotatePdfFile(files[0], rotateAngle);
      } else if (selectedTool.id === 'util-protect') {
        out = await encryptFileWithPassword(files[0], lockPassword);
      } else if (selectedTool.id === 'util-unlock') {
        out = await decryptFileWithPassword(files[0], lockPassword);
      } else if (selectedTool.id === 'util-watermark') {
        out = await watermarkPdfFile(
          files[0],
          watermarkText,
          watermarkFont,
          watermarkOpacity,
          watermarkColor,
          watermarkAngle
        );
      } else if (selectedTool.id === 'util-pagenums') {
        out = await addPageNumbersToPdf(files[0], pageNumFont, pageNumPos);
      } else {
        out = await runUniversalConversion(selectedTool.id, files, {
          targetExt: targetExt || selectedTool.outputExt,
          forceOcr: selectedTool.id === 'ocr-searchable' && ocrMode === 'force-ocr',
          onProgress: (m) => setProgressMsg(m),
        });
      }
      setResult(out);
    } catch (err: any) {
      setError(err?.message || 'Conversion failed.');
    } finally {
      setBusy(false);
      setProgressMsg(null);
    }
  };

  const outputChoices = selectedTool ? MULTI_OUTPUT_CHOICES[selectedTool.id] : undefined;

  return (
    <div className="min-h-[calc(100dvh-116px)] md:min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row">
      {/* Dedicated 10-Category Menu Sidebar */}
      <aside className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 space-y-3 sm:space-y-4">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search #1–72 converters..."
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          />
        </div>

        <nav className="flex lg:flex-col gap-1.5 lg:gap-1 overflow-x-auto no-scrollbar lg:overflow-x-visible pb-0.5 lg:pb-0" aria-label="Converter categories">
          {CONVERTER_CATEGORIES.map((cat) => {
            const active = !search.trim() && cat.id === activeCatId;
            return (
              <a
                key={cat.id}
                href={`/converters/${cat.id}`}
                onClick={(e) =>
                  handleLinkClick(e, () => {
                    setSearch('');
                    setActiveCatId(cat.id);
                    const first = cat.items[0];
                    if (first) {
                      setSelectedTool(first);
                      setFiles([]);
                      setResult(null);
                      setError(null);
                      setProgressMsg(null);
                      setUrlInput('');
                      setTargetExt(MULTI_OUTPUT_CHOICES[first.id]?.[0]?.value || first.outputExt);
                    }
                    onSelectRoute?.(cat.id, null);
                  })
                }
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] opacity-60 tabular-nums">{cat.number}</span>
                  <span className="text-xs truncate">{cat.shortLabel}</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums opacity-50 hidden lg:inline">
                  {cat.items.length}
                </span>
              </a>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={() => setStackOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <Server className="w-3.5 h-3.5" />
            Self-hosted engine stack
          </button>
          {siteConfig && (
            <div className="w-full overflow-hidden shrink-0">
              <AdUnitSlot siteConfig={siteConfig} placement="sidebar_slot" />
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {search.trim()
                ? `Search results (${filteredTools.length})`
                : `${activeCategory.number}. ${activeCategory.label}`}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {search.trim()
                ? 'Showing matching tools across serial #1–72.'
                : activeCategory.summary}
            </p>
          </div>
        </div>

        {/* Breadcrumb for SEO & navigation clarity */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <a
            href="/"
            onClick={(e) => {
              if (onGoHome) handleLinkClick(e, onGoHome);
            }}
            className="hover:text-slate-900 dark:hover:text-slate-100"
          >
            Home
          </a>
          <span>/</span>
          <a
            href="/converters"
            onClick={(e) => handleLinkClick(e, () => onSelectRoute?.('pdf-office', null))}
            className="hover:text-slate-900 dark:hover:text-slate-100"
          >
            Converters
          </a>
          <span>/</span>
          <a
            href={`/converters/${activeCategory.id}`}
            onClick={(e) => handleLinkClick(e, () => onSelectRoute?.(activeCategory.id, null))}
            className="hover:text-slate-900 dark:hover:text-slate-100"
          >
            {activeCategory.shortLabel}
          </a>
          {selectedTool && (() => {
            const effSel = getEffectiveToolMeta(
              selectedTool.id,
              { title: selectedTool.title, slug: selectedTool.id, description: selectedTool.description },
              siteConfig?.toolOverrides
            );
            return (
            <>
              <span>/</span>
              <span className="text-slate-900 dark:text-slate-100 font-medium">{effSel.title}</span>
            </>
            );
          })()}
        </nav>

        {siteConfig && (
          <div className="w-full max-w-full overflow-hidden shrink-0">
            <AdUnitSlot siteConfig={siteConfig} placement="converter_top" />
          </div>
        )}

        {/* Active Converter Workspace */}
        {selectedTool && (() => {
          const effSel = getEffectiveToolMeta(
            selectedTool.id,
            { title: selectedTool.title, slug: selectedTool.id, description: selectedTool.description },
            siteConfig?.toolOverrides
          );
          return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  #{selectedTool.serial}
                  {selectedTool.selfHostedEngine ? ` · Self-hosted match: ${selectedTool.selfHostedEngine}` : ''}
                </div>
                <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {effSel.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{selectedTool.from}</span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="font-mono text-rose-600 dark:text-rose-400">{selectedTool.to}</span>
                  <span aria-hidden="true">·</span>
                  <span>{effSel.description}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyToolLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                title={`/convert/${effSel.slug}`}
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied link' : 'Copy tool link'}
              </button>
            </div>

            {selectedTool.mode === 'codec-info' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex items-start gap-3">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="font-medium">
                      Runs via self-hosted {selectedTool.selfHostedEngine || 'native'} engine
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {selectedTool.description} Click &ldquo;View Docker stack&rdquo; to deploy {selectedTool.selfHostedEngine} privately on your own server.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStackOpen(true)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Docker stack
                </button>
              </div>
            ) : (
              <>
                {selectedTool.supportsUrl && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      Convert a public URL directly to PDF (optional)
                    </label>
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/article"
                      className="w-full px-3.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                    />
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept={selectedTool.accept}
                  multiple={selectedTool.multiple}
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    if (picked.length > 0) {
                      setFiles(picked);
                      setResult(null);
                      setError(null);
                    }
                    e.target.value = '';
                  }}
                />

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = Array.from(e.dataTransfer.files || []);
                    if (dropped.length > 0) {
                      setFiles(selectedTool.multiple ? dropped : [dropped[0]]);
                      setResult(null);
                      setError(null);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-500 bg-slate-50/70 dark:bg-slate-950/50 p-8 text-center transition-colors cursor-pointer"
                >
                  <Upload className="w-7 h-7 mx-auto text-slate-400 mb-2.5" />
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {files.length === 0
                      ? `Drop ${selectedTool.multiple ? 'files' : 'a file'} here or click to browse`
                      : `${files.length} file${files.length === 1 ? '' : 's'} selected`}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {files.length === 0
                      ? `Accepted: ${selectedTool.accept}`
                      : files.map((f) => `${f.name} (${formatBytes(f.size)})`).join(' · ')}
                  </div>
                </div>

                {/* Output Format Selector when tool supports multiple targets */}
                {outputChoices && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Output format:</span>
                    {outputChoices.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTargetExt(opt.value)}
                        className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                          targetExt === opt.value
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {selectedTool.id === 'ocr-searchable' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Recognition mode:</span>
                    <button
                      type="button"
                      onClick={() => setOcrMode('auto')}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                        ocrMode === 'auto'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Auto (Native PDF Text + OCR)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOcrMode('force-ocr')}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                        ocrMode === 'force-ocr'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      Force OCR (Scanned Only)
                    </button>
                  </div>
                )}

                {/* Contextual PDF Utility Parameters */}
                {selectedTool.id === 'util-split' && (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="font-medium text-slate-700 dark:text-slate-300">
                      Page range (empty = every page as ZIP):
                    </label>
                    <input
                      type="text"
                      value={splitRange}
                      onChange={(e) => setSplitRange(e.target.value)}
                      placeholder="e.g. 1-3, 5"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono w-44"
                    />
                  </div>
                )}

                {selectedTool.id === 'util-compress' && (
                  <div className="flex items-center gap-4 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Quality level</span>
                    <input
                      type="range"
                      min={30}
                      max={92}
                      value={compressQuality}
                      onChange={(e) => setCompressQuality(Number(e.target.value))}
                      className="w-48 accent-rose-600"
                    />
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {compressQuality}%
                    </span>
                  </div>
                )}

                {selectedTool.id === 'util-rotate' && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Rotation:</span>
                    {([90, 180, 270] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setRotateAngle(deg)}
                        className={`px-3 py-1.5 rounded-lg font-mono cursor-pointer ${
                          rotateAngle === deg
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {deg}&deg;
                      </button>
                    ))}
                  </div>
                )}

                {(selectedTool.id === 'util-protect' || selectedTool.id === 'util-unlock') && (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="font-medium text-slate-700 dark:text-slate-300">
                      {selectedTool.id === 'util-protect' ? 'Encryption password:' : 'File password:'}
                    </label>
                    <input
                      type="password"
                      value={lockPassword}
                      onChange={(e) => setLockPassword(e.target.value)}
                      placeholder="Minimum 4 characters"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-56"
                    />
                  </div>
                )}

                {selectedTool.id === 'util-watermark' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Watermark text</span>
                      <input
                        type="text"
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Font (1,000+)</span>
                      <FontPicker value={watermarkFont} onChange={setWatermarkFont} />
                    </div>
                    <div className="flex items-end gap-3">
                      <label className="space-y-1">
                        <span className="block font-medium text-slate-700 dark:text-slate-300">Color</span>
                        <input
                          type="color"
                          value={watermarkColor}
                          onChange={(e) => setWatermarkColor(e.target.value)}
                          className="w-9 h-9 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                        />
                      </label>
                      <label className="space-y-1 flex-1">
                        <span className="block font-medium text-slate-700 dark:text-slate-300">
                          Opacity ({Math.round(watermarkOpacity * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.08}
                          max={0.75}
                          step={0.02}
                          value={watermarkOpacity}
                          onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                          className="w-full accent-rose-600"
                        />
                      </label>
                      <label className="space-y-1 w-16">
                        <span className="block font-medium text-slate-700 dark:text-slate-300">Angle</span>
                        <input
                          type="number"
                          value={watermarkAngle}
                          onChange={(e) => setWatermarkAngle(Number(e.target.value))}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {selectedTool.id === 'util-pagenums' && (
                  <div className="flex flex-wrap items-end gap-4 text-xs">
                    <div className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Font (1,000+)</span>
                      <FontPicker value={pageNumFont} onChange={setPageNumFont} />
                    </div>
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Position</span>
                      <select
                        value={pageNumPos}
                        onChange={(e) => setPageNumPos(e.target.value as any)}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="bottom-center">Bottom center</option>
                        <option value="bottom-right">Bottom right</option>
                        <option value="top-right">Top right</option>
                      </select>
                    </label>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={(files.length === 0 && !(selectedTool.supportsUrl && urlInput.trim())) || busy}
                    onClick={handleConvert}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {busy ? progressMsg || 'Processing...' : `Run #${selectedTool.serial} ${selectedTool.title}`}
                  </button>
                  {(files.length > 0 || urlInput) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFiles([]);
                        setUrlInput('');
                        setResult(null);
                        setError(null);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {result && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {result.filename}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {result.summary} · {formatBytes(result.blob.size)}
                          {result.detectedFonts?.length
                            ? ` · Fonts: ${result.detectedFonts.slice(0, 3).join(', ')}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onProtectedExport(result.blob, result.filename, result.mimeType, selectedTool.id, 'share')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Save to Drive
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onProtectedExport(result.blob, result.filename, result.mimeType, selectedTool.id, 'download')
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          );
        })()}

        {/* Serial-Numbered Tool Grid with Individual SEO Links */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredTools.map((tool) => {
            const active = selectedTool?.id === tool.id;
            const eff = getEffectiveToolMeta(
              tool.id,
              { title: tool.title, slug: tool.id, description: tool.description },
              siteConfig?.toolOverrides
            );
            return (
              <a
                key={`${tool.serial}-${tool.id}`}
                href={`/convert/${eff.slug}`}
                onClick={(e) => handleLinkClick(e, () => pickTool(tool))}
                className={`block text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400 mr-1.5">
                      {tool.serial}.
                    </span>
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {eff.title}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0 text-slate-400" />
                </div>
                <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {tool.from} &rarr; {tool.to}
                  {search.trim() ? ` · ${tool.categoryLabel}` : ''}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {eff.description}
                </p>
              </a>
            );
          })}
        </div>
      </div>

      <SelfHostedStackModal open={stackOpen} onClose={() => setStackOpen(false)} />
    </div>
  );
};
