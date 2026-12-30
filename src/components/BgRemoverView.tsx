import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Share2,
  Trash2,
  Sparkles,
  ArrowRight,
  Loader2,
  Pipette,
  AlertCircle,
  ImagePlus,
} from 'lucide-react';
import {
  applyBackgroundRemoval,
  bundleFilesAsZip,
  dataUrlToBlob,
  loadImageFromSrc,
  safeUuid,
  type BgRemovalOptions,
} from '../lib/imageEngine';
import sampleProductUrl from '../assets/images/sample_studio_product_1798136820771.jpg';

interface BgItem {
  id: string;
  name: string;
  originalUrl: string;
  processedUrl: string;
  removedPercent: number;
  width: number;
  height: number;
}

interface BgRemoverViewProps {
  onAttachToPdf: (dataUrl: string, name: string) => void;
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const INITIAL_OPTIONS: BgRemovalOptions = {
  mode: 'auto-border',
  tolerance: 8,
  feather: 2,
  defringe: true,
  targetHex: '#ebeced',
};

export const BgRemoverView: React.FC<BgRemoverViewProps> = ({
  onAttachToPdf,
  onProtectedExport,
}) => {
  const [items, setItems] = useState<BgItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [options, setOptions] = useState<BgRemovalOptions>(INITIAL_OPTIONS);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<BgRemovalOptions>(INITIAL_OPTIONS);
  const itemsRef = useRef<BgItem[]>([]);
  const debounceRef = useRef<number | null>(null);

  optionsRef.current = options;
  itemsRef.current = items;

  const activeItem = items.find((i) => i.id === activeId) || items[0] || null;

  const processSingleUrl = async (
    url: string,
    name: string,
    opts: BgRemovalOptions,
    existingId?: string
  ): Promise<BgItem> => {
    const img = await loadImageFromSrc(url);
    const out = applyBackgroundRemoval(img, opts, 1600);
    return {
      id: existingId || safeUuid(),
      name,
      originalUrl: url,
      processedUrl: out.dataUrl,
      removedPercent: out.removedPercent,
      width: out.width,
      height: out.height,
    };
  };

  // Load Vite-bundled demo product photo so user can try immediately (including on http://yadvi.com)
  useEffect(() => {
    let alive = true;
    setProcessing(true);
    processSingleUrl(sampleProductUrl, 'studio_pen_sample.png', INITIAL_OPTIONS)
      .then((entry) => {
        if (!alive) return;
        setItems([entry]);
        setActiveId(entry.id);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Could not load the sample image. Upload an image to begin.');
      })
      .finally(() => {
        if (alive) setProcessing(false);
      });
    return () => {
      alive = false;
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const reprocessAll = async (nextOpts: BgRemovalOptions) => {
    const currentItems = itemsRef.current;
    if (currentItems.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const updated = await Promise.all(
        currentItems.map((item) => processSingleUrl(item.originalUrl, item.name, nextOpts, item.id))
      );
      setItems(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Background removal failed. Please try another image.');
    } finally {
      setProcessing(false);
    }
  };

  const scheduleReprocess = (nextOpts: BgRemovalOptions) => {
    optionsRef.current = nextOpts;
    setOptions(nextOpts);
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      debounceRef.current = null;
      void reprocessAll(nextOpts);
    }, 180);
  };

  const commitOptions = (nextOpts: BgRemovalOptions) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    optionsRef.current = nextOpts;
    setOptions(nextOpts);
    void reprocessAll(nextOpts);
  };

  const handleUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name)
    );
    if (files.length === 0) {
      setError('Please select a valid image file (PNG, JPG, WEBP, GIF, BMP, or SVG).');
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      const newEntries: BgItem[] = [];
      for (const file of files) {
        const dataUrl = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(new Error(`Could not read "${file.name}".`));
          r.readAsDataURL(file);
        });
        const cleanName = file.name.replace(/\.[^.]+$/, '') + '_transparent.png';
        newEntries.push(await processSingleUrl(dataUrl, cleanName, optionsRef.current));
      }
      setItems((prev) => [...newEntries, ...prev]);
      setActiveId(newEntries[0].id);
      setCompareOriginal(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process uploaded image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleSamplePixelClick = async (e: React.MouseEvent<HTMLImageElement>) => {
    if (!eyedropperActive || !activeItem) return;
    try {
      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;
      const img = await loadImageFromSrc(activeItem.originalUrl);
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(img, 0, 0);
      const [r, g, b] = ctx.getImageData(
        Math.min(c.width - 1, Math.max(0, Math.round(rx * c.width))),
        Math.min(c.height - 1, Math.max(0, Math.round(ry * c.height))),
        1,
        1
      ).data;
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      const next: BgRemovalOptions = { ...optionsRef.current, mode: 'global-color', targetHex: hex };
      setEyedropperActive(false);
      setCompareOriginal(false);
      commitOptions(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not sample color from image.');
      setEyedropperActive(false);
    }
  };

  const exportOne = async (item: BgItem, mode: 'download' | 'share') => {
    setError(null);
    try {
      const blob = dataUrlToBlob(item.processedUrl);
      await onProtectedExport(blob, item.name, 'image/png', 'bg-remover', mode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not export transparent PNG.');
    }
  };

  const exportAllZip = async (mode: 'download' | 'share') => {
    if (items.length === 0) return;
    setError(null);
    try {
      const entries = items.map((it) => ({
        name: it.name,
        blob: dataUrlToBlob(it.processedUrl),
      }));
      const zip = await bundleFilesAsZip(entries);
      await onProtectedExport(zip, 'transparent_images.zip', 'application/zip', 'bg-remover', mode);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not create ZIP download.');
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  return (
    <div
      className="min-h-[calc(100dvh-116px)] md:min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) void handleUpload(e.dataTransfer.files);
      }}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Transparent background remover
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Batch-process one or multiple images to transparent PNGs, fine-tune tolerance and edge feathering, or attach cutouts straight to your PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Add images
            </button>
            {items.length > 1 && (
              <button
                type="button"
                onClick={() => void exportAllZip('download')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download all ({items.length}) ZIP
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-600 dark:text-rose-300 font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Removal mode</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'auto-border', label: 'Auto Edge' },
                    { id: 'smart-light', label: 'Light BG' },
                    { id: 'global-color', label: 'Color Key' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => commitOptions({ ...optionsRef.current, mode: m.id })}
                    className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                      options.mode === m.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Tolerance</span>
                <span className="font-mono tabular-nums text-slate-500">{options.tolerance}</span>
              </div>
              <input
                type="range"
                min={2}
                max={60}
                value={options.tolerance}
                onChange={(e) => scheduleReprocess({ ...optionsRef.current, tolerance: Number(e.target.value) })}
                onPointerUp={(e) =>
                  commitOptions({ ...optionsRef.current, tolerance: Number((e.target as HTMLInputElement).value) })
                }
                className="w-full accent-rose-600"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Lower preserves light/white objects · Higher clears soft shadows
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Edge feather</span>
                <span className="font-mono tabular-nums text-slate-500">{options.feather}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={options.feather}
                onChange={(e) => scheduleReprocess({ ...optionsRef.current, feather: Number(e.target.value) })}
                onPointerUp={(e) =>
                  commitOptions({ ...optionsRef.current, feather: Number((e.target as HTMLInputElement).value) })
                }
                className="w-full accent-rose-600"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.defringe}
                  onChange={(e) => commitOptions({ ...optionsRef.current, defringe: e.target.checked })}
                  className="accent-rose-600 rounded"
                />
                Soft edge defringe
              </label>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Target background color</span>
                <input
                  type="color"
                  value={options.targetHex}
                  onChange={(e) =>
                    scheduleReprocess({ ...optionsRef.current, mode: 'global-color', targetHex: e.target.value })
                  }
                  className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                />
              </div>
              <button
                type="button"
                disabled={!activeItem}
                onClick={() => {
                  setEyedropperActive((v) => {
                    const next = !v;
                    setCompareOriginal(next);
                    return next;
                  });
                }}
                className={`w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  eyedropperActive
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Pipette className="w-3.5 h-3.5" />
                {eyedropperActive ? 'Click image to pick color...' : 'Pick color from image'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void reprocessAll(optionsRef.current)}
              disabled={processing || items.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Apply to all {items.length} image{items.length === 1 ? '' : 's'}
            </button>
          </div>

          {/* Preview Stage */}
          <div className="lg:col-span-8 space-y-4">
            {activeItem ? (
              <div
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                  dragOver ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeItem.name}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {activeItem.width} &times; {activeItem.height} px · {activeItem.removedPercent}% cleared
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareOriginal((v) => !v)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {compareOriginal ? 'Showing original' : 'Compare original'}
                  </button>
                </div>

                <div className="relative bg-checkerboard flex items-center justify-center p-6 min-h-[380px] max-h-[520px]">
                  <img
                    src={compareOriginal ? activeItem.originalUrl : activeItem.processedUrl}
                    alt={activeItem.name}
                    onClick={handleSamplePixelClick}
                    className={`max-h-[460px] w-auto object-contain rounded ${
                      eyedropperActive ? 'cursor-crosshair' : ''
                    }`}
                  />
                  {processing && (
                    <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-[1px] flex items-center justify-center">
                      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-sm">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                        Removing background...
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onAttachToPdf(activeItem.processedUrl, activeItem.name)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Attach to PDF Editor
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void exportOne(activeItem, 'share')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Save to Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => void exportOne(activeItem, 'download')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PNG
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed bg-white dark:bg-slate-900 p-12 text-center cursor-pointer transition-colors min-h-[380px] flex flex-col items-center justify-center ${
                  dragOver
                    ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-950/20'
                    : 'border-slate-300 dark:border-slate-700 hover:border-rose-400'
                }`}
              >
                {processing ? (
                  <>
                    <Loader2 className="w-8 h-8 text-rose-600 animate-spin mb-3" />
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Preparing preview...
                    </div>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-10 h-10 text-slate-400 mb-3" />
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Drop images here or click to upload
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Supports PNG, JPG, WEBP, GIF, and BMP · Runs privately in your browser
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Batch Queue */}
            {items.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setActiveId(item.id)}
                    className={`relative group rounded-xl border p-2 cursor-pointer transition-colors ${
                      activeItem?.id === item.id
                        ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="bg-checkerboard aspect-[4/3] rounded-lg overflow-hidden flex items-center justify-center">
                      <img src={item.processedUrl} alt={item.name} className="w-full h-full object-contain" />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                      <span className="truncate">{item.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveItem(item.id);
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
