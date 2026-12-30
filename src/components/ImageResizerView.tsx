import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Lock,
  Unlock,
  Download,
  Share2,
  ArrowRight,
  Loader2,
  AlertCircle,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import {
  bundleFilesAsZip,
  loadImageFromSrc,
  pixelsToUnit,
  resizeImageToBlob,
  safeUuid,
  unitToPixels,
  type ResizeUnit,
} from '../lib/imageEngine';
import { formatBytes } from '../lib/api';
import sampleProductUrl from '../assets/images/sample_studio_product_1798136820771.jpg';

interface ResizerItem {
  id: string;
  name: string;
  src: string;
  naturalW: number;
  naturalH: number;
}

interface ImageResizerViewProps {
  onAttachToPdf: (dataUrl: string, name: string) => void;
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const PRESETS: Array<{ label: string; w: number; h: number; unit: ResizeUnit; dpi: number }> = [
  { label: 'Passport (3.5×4.5 cm)', w: 3.5, h: 4.5, unit: 'cm', dpi: 300 },
  { label: 'A4 Print (21×29.7 cm)', w: 21, h: 29.7, unit: 'cm', dpi: 300 },
  { label: 'US Letter (8.5×11 in)', w: 8.5, h: 11, unit: 'in', dpi: 150 },
  { label: 'Instagram (1080×1080 px)', w: 1080, h: 1080, unit: 'px', dpi: 72 },
  { label: 'YouTube (1280×720 px)', w: 1280, h: 720, unit: 'px', dpi: 72 },
  { label: '4K UHD (3840×2160 px)', w: 3840, h: 2160, unit: 'px', dpi: 96 },
];

export const ImageResizerView: React.FC<ImageResizerViewProps> = ({
  onAttachToPdf,
  onProtectedExport,
}) => {
  const [items, setItems] = useState<ResizerItem[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [unit, setUnit] = useState<ResizeUnit>('cm');
  const [dpi, setDpi] = useState(300);
  const [widthVal, setWidthVal] = useState(10);
  const [heightVal, setHeightVal] = useState(7.5);
  const [widthDraft, setWidthDraft] = useState('10');
  const [heightDraft, setHeightDraft] = useState('7.5');
  const [keepRatio, setKeepRatio] = useState(true);
  const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [quality, setQuality] = useState(0.92);
  const [busy, setBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState(true);
  const [previewMode, setPreviewMode] = useState<'resized' | 'original'>('resized');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBytes, setPreviewBytes] = useState<number | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeItem = items.find((i) => i.id === activeId) || items[0] || null;

  const setDims = (w: number, h: number) => {
    setWidthVal(w);
    setHeightVal(h);
    setWidthDraft(String(w));
    setHeightDraft(String(h));
  };

  useEffect(() => {
    let alive = true;
    setLoadingSample(true);
    loadImageFromSrc(sampleProductUrl)
      .then((img) => {
        if (!alive) return;
        const entry: ResizerItem = {
          id: 'sample-resize',
          name: 'studio_sample.jpg',
          src: sampleProductUrl,
          naturalW: img.naturalWidth,
          naturalH: img.naturalHeight,
        };
        setItems([entry]);
        setActiveId(entry.id);
        setDims(
          pixelsToUnit(img.naturalWidth, 'cm', 300, img.naturalWidth),
          pixelsToUnit(img.naturalHeight, 'cm', 300, img.naturalHeight)
        );
        setError(null);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Could not load the sample image. Upload an image to preview.');
      })
      .finally(() => {
        if (alive) setLoadingSample(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const targetPxW = activeItem ? unitToPixels(widthVal, unit, dpi, activeItem.naturalW) : 0;
  const targetPxH = activeItem ? unitToPixels(heightVal, unit, dpi, activeItem.naturalH) : 0;

  // Generate live resized preview matching exact target aspect ratio, format & quality
  useEffect(() => {
    if (!activeItem || targetPxW <= 0 || targetPxH <= 0) {
      setPreviewUrl(null);
      setPreviewBytes(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewBusy(true);
      try {
        const img = await loadImageFromSrc(activeItem.src);
        if (cancelled) return;
        // Scale preview canvas to at most 960px on its longest side so previews stay instant even for 4K/print sizes
        const maxPreviewSide = 960;
        const scale = Math.min(1, maxPreviewSide / Math.max(targetPxW, targetPxH));
        const pw = Math.max(1, Math.round(targetPxW * scale));
        const ph = Math.max(1, Math.round(targetPxH * scale));
        const out = await resizeImageToBlob(img, pw, ph, format, quality);
        if (cancelled) return;
        setPreviewUrl(out.dataUrl);
        // Scale byte estimate to full target pixel area when preview was downscaled
        const areaRatio = scale < 1 ? (targetPxW * targetPxH) / Math.max(1, pw * ph) : 1;
        setPreviewBytes(Math.max(1024, Math.round(out.blob.size * areaRatio)));
      } catch {
        if (!cancelled) {
          setPreviewUrl(activeItem.src);
          setPreviewBytes(null);
        }
      } finally {
        if (!cancelled) setPreviewBusy(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeItem, targetPxW, targetPxH, format, quality]);

  const switchUnit = (nextUnit: ResizeUnit) => {
    if (!activeItem) {
      setUnit(nextUnit);
      return;
    }
    setDims(
      pixelsToUnit(targetPxW, nextUnit, dpi, activeItem.naturalW),
      pixelsToUnit(targetPxH, nextUnit, dpi, activeItem.naturalH)
    );
    setUnit(nextUnit);
  };

  const handleWidthInput = (raw: string) => {
    setWidthDraft(raw);
    const parsed = Number(raw);
    if (!raw.trim() || !Number.isFinite(parsed) || parsed <= 0) return;
    setWidthVal(parsed);
    if (keepRatio && activeItem) {
      const pxW = unitToPixels(parsed, unit, dpi, activeItem.naturalW);
      const pxH = Math.max(1, Math.round(pxW * (activeItem.naturalH / Math.max(1, activeItem.naturalW))));
      const nextH = pixelsToUnit(pxH, unit, dpi, activeItem.naturalH);
      setHeightVal(nextH);
      setHeightDraft(String(nextH));
    }
  };

  const handleHeightInput = (raw: string) => {
    setHeightDraft(raw);
    const parsed = Number(raw);
    if (!raw.trim() || !Number.isFinite(parsed) || parsed <= 0) return;
    setHeightVal(parsed);
    if (keepRatio && activeItem) {
      const pxH = unitToPixels(parsed, unit, dpi, activeItem.naturalH);
      const pxW = Math.max(1, Math.round(pxH * (activeItem.naturalW / Math.max(1, activeItem.naturalH))));
      const nextW = pixelsToUnit(pxW, unit, dpi, activeItem.naturalW);
      setWidthVal(nextW);
      setWidthDraft(String(nextW));
    }
  };

  const handleUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name)
    );
    if (files.length === 0) {
      setError('Please select a valid image file (PNG, JPG, WEBP, GIF, BMP, or SVG).');
      return;
    }
    setError(null);
    try {
      const loaded: ResizerItem[] = [];
      for (const f of files) {
        const src = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result));
          r.onerror = () => rej(new Error(`Could not read "${f.name}".`));
          r.readAsDataURL(f);
        });
        const img = await loadImageFromSrc(src);
        loaded.push({
          id: safeUuid(),
          name: f.name,
          src,
          naturalW: img.naturalWidth,
          naturalH: img.naturalHeight,
        });
      }
      setItems((prev) => [...loaded, ...prev]);
      setActiveId(loaded[0].id);
      setDims(
        pixelsToUnit(loaded[0].naturalW, unit, dpi, loaded[0].naturalW),
        pixelsToUnit(loaded[0].naturalH, unit, dpi, loaded[0].naturalH)
      );
      setPreviewMode('resized');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load uploaded image.');
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      if (activeId === id) {
        const fallback = next[0];
        setActiveId(fallback?.id ?? '');
        if (fallback) {
          setDims(
            pixelsToUnit(fallback.naturalW, unit, dpi, fallback.naturalW),
            pixelsToUnit(fallback.naturalH, unit, dpi, fallback.naturalH)
          );
        }
      }
      return next;
    });
  };

  const runExport = async (mode: 'download' | 'share', attachOnly = false) => {
    if (!activeItem) return;
    setBusy(true);
    setError(null);
    try {
      const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
      if (attachOnly) {
        const img = await loadImageFromSrc(activeItem.src);
        const out = await resizeImageToBlob(img, targetPxW, targetPxH, format, quality);
        onAttachToPdf(out.dataUrl, `${activeItem.name.replace(/\.[^.]+$/, '')}_${targetPxW}x${targetPxH}.${ext}`);
        return;
      }

      if (items.length === 1 || mode === 'share') {
        const img = await loadImageFromSrc(activeItem.src);
        const out = await resizeImageToBlob(img, targetPxW, targetPxH, format, quality);
        const name = `${activeItem.name.replace(/\.[^.]+$/, '')}_${targetPxW}x${targetPxH}px.${ext}`;
        await onProtectedExport(out.blob, name, format, 'image-resizer', mode);
      } else {
        const entries = await Promise.all(
          items.map(async (it) => {
            const img = await loadImageFromSrc(it.src);
            const w = unitToPixels(widthVal, unit, dpi, it.naturalW);
            const h = keepRatio
              ? Math.max(1, Math.round(w * (it.naturalH / Math.max(1, it.naturalW))))
              : unitToPixels(heightVal, unit, dpi, it.naturalH);
            const out = await resizeImageToBlob(img, w, h, format, quality);
            return { name: `${it.name.replace(/\.[^.]+$/, '')}_${w}x${h}px.${ext}`, blob: out.blob };
          })
        );
        const zip = await bundleFilesAsZip(entries);
        await onProtectedExport(zip, 'resized_images.zip', 'application/zip', 'image-resizer', 'download');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Resize export failed. Please try smaller dimensions.');
    } finally {
      setBusy(false);
    }
  };

  const extLabel = format === 'image/jpeg' ? 'JPG' : format === 'image/webp' ? 'WEBP' : 'PNG';
  const shownSrc = previewMode === 'original' ? activeItem?.src : previewUrl || activeItem?.src;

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
              Precision image resizer
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Resize images accurately by pixels, centimeters, inches, millimeters, or percentage with custom print DPI and live preview.
            </p>
          </div>
          <div>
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
              Upload images
            </button>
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
          {/* Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Measurement unit</div>
              <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['px', 'cm', 'in', 'mm', '%'] as ResizeUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => switchUnit(u)}
                    className={`py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                      unit === u
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-3 items-end">
              <label className="col-span-5 space-y-1">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Width ({unit})
                </span>
                <input
                  type="number"
                  step={unit === 'px' ? 1 : 0.1}
                  min={0.1}
                  value={widthDraft}
                  onChange={(e) => handleWidthInput(e.target.value)}
                  onBlur={() => setWidthDraft(String(widthVal))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <div className="col-span-2 flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => setKeepRatio((k) => !k)}
                  className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                    keepRatio
                      ? 'border-rose-300 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                  title={keepRatio ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                >
                  {keepRatio ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                </button>
              </div>

              <label className="col-span-5 space-y-1">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Height ({unit})
                </span>
                <input
                  type="number"
                  step={unit === 'px' ? 1 : 0.1}
                  min={0.1}
                  value={heightDraft}
                  onChange={(e) => handleHeightInput(e.target.value)}
                  onBlur={() => setHeightDraft(String(heightVal))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-medium text-slate-700 dark:text-slate-300">Resolution (DPI)</span>
                <select
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                >
                  <option value={72}>72 DPI (Screen)</option>
                  <option value={96}>96 DPI (Web)</option>
                  <option value={150}>150 DPI (Draft print)</option>
                  <option value={300}>300 DPI (High print)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="block font-medium text-slate-700 dark:text-slate-300">Output format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as 'image/png' | 'image/jpeg' | 'image/webp')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="image/png">PNG (Lossless)</option>
                  <option value="image/jpeg">JPG (Compact)</option>
                  <option value="image/webp">WEBP (Modern)</option>
                </select>
              </label>
            </div>

            {format !== 'image/png' && (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Quality</span>
                  <span className="font-mono tabular-nums text-slate-500">{Math.round(quality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.02}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </div>
            )}

            {/* Quick Physical & Pixel Presets */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Quick presets</div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setKeepRatio(false);
                      setUnit(p.unit);
                      setDpi(p.dpi);
                      setDims(p.w, p.h);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer truncate"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Math Readout */}
            {activeItem && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1 font-mono tabular-nums">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Original</span>
                  <span>
                    {activeItem.naturalW} &times; {activeItem.naturalH} px
                  </span>
                </div>
                <div className="flex justify-between text-slate-900 dark:text-slate-100 font-semibold">
                  <span>Target pixels</span>
                  <span>
                    {targetPxW} &times; {targetPxH} px ({extLabel})
                  </span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Print size @ {dpi} DPI</span>
                  <span>
                    {pixelsToUnit(targetPxW, 'cm', dpi, activeItem.naturalW)} &times;{' '}
                    {pixelsToUnit(targetPxH, 'cm', dpi, activeItem.naturalH)} cm ·{' '}
                    {pixelsToUnit(targetPxW, 'in', dpi, activeItem.naturalW)} &times;{' '}
                    {pixelsToUnit(targetPxH, 'in', dpi, activeItem.naturalH)} in
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Live Resized Preview */}
          <div className="lg:col-span-7 space-y-4">
            {activeItem ? (
              <div
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                  dragOver ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeItem.name}
                    </div>
                    <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {previewMode === 'original'
                        ? `Original · ${activeItem.naturalW} × ${activeItem.naturalH} px`
                        : `Preview · ${targetPxW} × ${targetPxH} px · ${extLabel}${
                            previewBytes ? ` · ~${formatBytes(previewBytes)}` : ''
                          }`}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('resized')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'resized'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Resized preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('original')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        previewMode === 'original'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Original
                    </button>
                  </div>
                </div>

                <div className="relative p-6 flex items-center justify-center bg-checkerboard min-h-[380px] max-h-[500px]">
                  {shownSrc && (
                    <img
                      src={shownSrc}
                      alt={`${activeItem.name} ${previewMode} preview`}
                      className="max-h-[420px] max-w-full object-contain rounded shadow-sm border border-slate-200/70 dark:border-slate-700/70"
                    />
                  )}
                  {previewBusy && previewMode === 'resized' && (
                    <div className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 shadow-xs">
                      <Loader2 className="w-3 h-3 animate-spin text-rose-600" />
                      Updating preview
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void runExport('download', true)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Attach to PDF Editor
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void runExport('share')}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Save to Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => void runExport('download')}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      {items.length > 1 ? `Download ZIP (${items.length})` : 'Download resized'}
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
                {loadingSample ? (
                  <>
                    <Loader2 className="w-8 h-8 text-rose-600 animate-spin mb-3" />
                    <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Loading preview...
                    </div>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-10 h-10 text-slate-400 mb-3" />
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Drop images here or click to upload
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Supports PNG, JPG, WEBP, GIF, and BMP · Live resized preview updates automatically
                    </p>
                  </>
                )}
              </div>
            )}

            {items.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {items.map((it) => (
                  <div
                    key={it.id}
                    onClick={() => setActiveId(it.id)}
                    className={`shrink-0 w-28 rounded-lg border p-1.5 cursor-pointer ${
                      activeItem?.id === it.id
                        ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <img src={it.src} alt={it.name} className="w-full h-16 object-cover rounded" />
                    <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-600 dark:text-slate-400">
                      <span className="truncate">{it.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveItem(it.id);
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label={`Remove ${it.name}`}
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
