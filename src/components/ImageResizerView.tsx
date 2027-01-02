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
  CheckCircle2,
  Info,
  FileArchive,
  FileText,
} from 'lucide-react';
import {
  bundleFilesAsZip,
  compressImageToTargetKb,
  getImageFormatMeta,
  IMAGE_OUTPUT_FORMATS,
  loadImageFromSrc,
  pixelsToUnit,
  resizeImageToBlob,
  safeUuid,
  unitToPixels,
  type ImageOutputFormat,
  type ResizeUnit,
  type TargetKbFormat,
} from '../lib/imageEngine';
import { imagesToPdf } from '../lib/pdfEngine';
import { formatBytes } from '../lib/api';
import sampleProductUrl from '../assets/images/sample_studio_product_1798136820771.jpg';

type ResizeMode = 'dimensions' | 'kb' | 'dual';

interface ResizerItem {
  id: string;
  name: string;
  src: string;
  naturalW: number;
  naturalH: number;
  originalBytes: number;
}

interface PreviewMeta {
  width: number;
  height: number;
  bytes: number;
  formatLabel: string;
  qualityUsed?: number;
  hitTarget?: boolean;
  resizedFallback?: boolean;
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

const KB_PRESETS: Array<{ label: string; kb: number }> = [
  { label: '20 KB', kb: 20 },
  { label: '50 KB', kb: 50 },
  { label: '100 KB', kb: 100 },
  { label: '200 KB', kb: 200 },
  { label: '500 KB', kb: 500 },
  { label: '1 MB', kb: 1024 },
];

export const ImageResizerView: React.FC<ImageResizerViewProps> = ({
  onAttachToPdf,
  onProtectedExport,
}) => {
  const [items, setItems] = useState<ResizerItem[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [mode, setMode] = useState<ResizeMode>('dimensions');
  const [unit, setUnit] = useState<ResizeUnit>('cm');
  const [dpi, setDpi] = useState(300);
  const [widthVal, setWidthVal] = useState(10);
  const [heightVal, setHeightVal] = useState(7.5);
  const [widthDraft, setWidthDraft] = useState('10');
  const [heightDraft, setHeightDraft] = useState('7.5');
  const [keepRatio, setKeepRatio] = useState(true);
  const [format, setFormat] = useState<ImageOutputFormat>('image/png');
  const [quality, setQuality] = useState(0.92);
  const [exportFormats, setExportFormats] = useState<ImageOutputFormat[]>(['image/png']);
  const [pdfPageSize, setPdfPageSize] = useState<'fit' | 'a4' | 'letter'>('fit');

  // Target KB & Dual controls
  const [targetKb, setTargetKb] = useState(100);
  const [targetKbDraft, setTargetKbDraft] = useState('100');
  const [kbFormat, setKbFormat] = useState<TargetKbFormat>('auto');

  const [busy, setBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState(true);
  const [previewMode, setPreviewMode] = useState<'resized' | 'original'>('resized');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<PreviewMeta | null>(null);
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
    Promise.all([
      loadImageFromSrc(sampleProductUrl),
      fetch(sampleProductUrl)
        .then((r) => r.blob())
        .then((b) => b.size)
        .catch(() => 0),
    ])
      .then(([img, byteSize]) => {
        if (!alive) return;
        const entry: ResizerItem = {
          id: 'sample-resize',
          name: 'studio_sample.jpg',
          src: sampleProductUrl,
          naturalW: img.naturalWidth,
          naturalH: img.naturalHeight,
          originalBytes: byteSize,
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
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load the sample image. Upload an image to preview.'
        );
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
  const safeTargetKb = Math.max(5, Math.min(50000, Number.isFinite(targetKb) ? targetKb : 100));

  // Generate live preview matching the active mode (Dimensions / KB / Dual)
  useEffect(() => {
    if (!activeItem) {
      setPreviewUrl(null);
      setPreviewMeta(null);
      return;
    }
    if (mode !== 'kb' && (targetPxW <= 0 || targetPxH <= 0)) {
      setPreviewUrl(null);
      setPreviewMeta(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPreviewBusy(true);
      try {
        const img = await loadImageFromSrc(activeItem.src);
        if (cancelled) return;

        if (mode === 'kb') {
          const res = await compressImageToTargetKb(img, {
            targetKb: safeTargetKb,
            format: kbFormat,
            allowDimensionFallback: true,
          });
          if (cancelled) return;
          setPreviewUrl(res.dataUrl);
          setPreviewMeta({
            width: res.width,
            height: res.height,
            bytes: res.blob.size,
            formatLabel: res.formatUsed === 'image/webp' ? 'WEBP' : 'JPG',
            qualityUsed: res.qualityUsed,
            hitTarget: res.hitTarget,
            resizedFallback: res.resizedFallback,
          });
          return;
        }

        if (mode === 'dual') {
          const res = await compressImageToTargetKb(img, {
            targetKb: safeTargetKb,
            targetW: targetPxW,
            targetH: targetPxH,
            format: kbFormat,
            allowDimensionFallback: false,
          });
          if (cancelled) return;
          setPreviewUrl(res.dataUrl);
          setPreviewMeta({
            width: res.width,
            height: res.height,
            bytes: res.blob.size,
            formatLabel: res.formatUsed === 'image/webp' ? 'WEBP' : 'JPG',
            qualityUsed: res.qualityUsed,
            hitTarget: res.hitTarget,
            resizedFallback: false,
          });
          return;
        }

        // Dimensions mode
        const maxPreviewSide = 960;
        const scale = Math.min(1, maxPreviewSide / Math.max(targetPxW, targetPxH));
        const pw = Math.max(1, Math.round(targetPxW * scale));
        const ph = Math.max(1, Math.round(targetPxH * scale));
        const out = await resizeImageToBlob(img, pw, ph, format, quality);
        let previewDisplayUrl = out.dataUrl;
        if (format === 'image/tiff') {
          const pngPreview = await resizeImageToBlob(img, pw, ph, 'image/png', 1);
          previewDisplayUrl = pngPreview.dataUrl;
        }
        if (cancelled) return;
        const areaRatio = scale < 1 ? (targetPxW * targetPxH) / Math.max(1, pw * ph) : 1;
        setPreviewUrl(previewDisplayUrl);
        setPreviewMeta({
          width: targetPxW,
          height: targetPxH,
          bytes: Math.max(1024, Math.round(out.blob.size * areaRatio)),
          formatLabel: getImageFormatMeta(format).label,
        });
      } catch {
        if (!cancelled) {
          setPreviewUrl(activeItem.src);
          setPreviewMeta(null);
        }
      } finally {
        if (!cancelled) setPreviewBusy(false);
      }
    }, mode === 'dimensions' ? 120 : 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeItem, mode, targetPxW, targetPxH, format, quality, safeTargetKb, kbFormat]);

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
      const pxH = Math.max(
        1,
        Math.round(pxW * (activeItem.naturalH / Math.max(1, activeItem.naturalW)))
      );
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
      const pxW = Math.max(
        1,
        Math.round(pxH * (activeItem.naturalW / Math.max(1, activeItem.naturalH)))
      );
      const nextW = pixelsToUnit(pxW, unit, dpi, activeItem.naturalW);
      setWidthVal(nextW);
      setWidthDraft(String(nextW));
    }
  };

  const handleTargetKbInput = (raw: string) => {
    setTargetKbDraft(raw);
    const parsed = Number(raw);
    if (!raw.trim() || !Number.isFinite(parsed) || parsed < 5) return;
    setTargetKb(Math.min(50000, Math.round(parsed)));
  };

  const handleUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|bmp|gif|svg|avif|tiff?|ico)$/i.test(f.name)
    );
    if (files.length === 0) {
      setError('Please select a valid image file (PNG, JPG, WEBP, SVG, GIF, BMP, ICO, AVIF, or TIFF).');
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
          originalBytes: f.size,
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

  const toggleExportFormat = (fmt: ImageOutputFormat) => {
    setExportFormats((prev) => {
      const next = prev.includes(fmt)
        ? prev.length === 1
          ? prev
          : prev.filter((f) => f !== fmt)
        : [...prev, fmt];
      if (mode === 'dimensions' && next.length === 1) {
        setFormat(next[0]);
      }
      return next;
    });
  };

  const handleModeChange = (nextMode: ResizeMode) => {
    setMode(nextMode);
    if (exportFormats.length === 1) {
      if (nextMode === 'dimensions') {
        setExportFormats([format]);
      } else {
        setExportFormats([kbFormat === 'image/jpeg' ? 'image/jpeg' : 'image/webp']);
      }
    }
  };

  const renderItemOutputs = async (
    item: ResizerItem,
    requestedFormats: ImageOutputFormat[]
  ): Promise<
    Array<{
      blob: Blob;
      dataUrl: string;
      filename: string;
      mime: string;
      width: number;
      height: number;
    }>
  > => {
    const img = await loadImageFromSrc(item.src);
    const stem = item.name.replace(/\.[^.]+$/, '');
    const formatsToRender = requestedFormats.length > 0 ? requestedFormats : [format];

    if (mode === 'kb' || mode === 'dual') {
      const targetW =
        mode === 'dual' ? unitToPixels(widthVal, unit, dpi, item.naturalW) : undefined;
      const targetH =
        mode === 'dual'
          ? keepRatio
            ? Math.max(1, Math.round((targetW || item.naturalW) * (item.naturalH / Math.max(1, item.naturalW))))
            : unitToPixels(heightVal, unit, dpi, item.naturalH)
          : undefined;

      const kbRes = await compressImageToTargetKb(img, {
        targetKb: safeTargetKb,
        targetW,
        targetH,
        format: kbFormat,
        allowDimensionFallback: mode === 'kb',
      });

      const baseImg = await loadImageFromSrc(kbRes.dataUrl);
      const outputs: Array<{
        blob: Blob;
        dataUrl: string;
        filename: string;
        mime: string;
        width: number;
        height: number;
      }> = [];

      for (const fmt of formatsToRender) {
        const meta = getImageFormatMeta(fmt);
        if (fmt === kbRes.formatUsed) {
          const kbTag = Math.max(1, Math.round(kbRes.blob.size / 1024));
          const suffix =
            mode === 'dual' ? `${kbRes.width}x${kbRes.height}_${kbTag}kb` : `${kbTag}kb`;
          outputs.push({
            blob: kbRes.blob,
            dataUrl: kbRes.dataUrl,
            filename: `${stem}_${suffix}.${meta.ext}`,
            mime: fmt,
            width: kbRes.width,
            height: kbRes.height,
          });
        } else {
          const converted = await resizeImageToBlob(
            baseImg,
            kbRes.width,
            kbRes.height,
            fmt,
            quality
          );
          const kbTag = Math.max(1, Math.round(converted.blob.size / 1024));
          const suffix =
            mode === 'dual' ? `${kbRes.width}x${kbRes.height}_${kbTag}kb` : `${kbTag}kb`;
          outputs.push({
            blob: converted.blob,
            dataUrl: converted.dataUrl,
            filename: `${stem}_${suffix}.${meta.ext}`,
            mime: fmt,
            width: kbRes.width,
            height: kbRes.height,
          });
        }
      }
      return outputs;
    }

    const w = unitToPixels(widthVal, unit, dpi, item.naturalW);
    const h = keepRatio
      ? Math.max(1, Math.round(w * (item.naturalH / Math.max(1, item.naturalW))))
      : unitToPixels(heightVal, unit, dpi, item.naturalH);

    const outputs: Array<{
      blob: Blob;
      dataUrl: string;
      filename: string;
      mime: string;
      width: number;
      height: number;
    }> = [];
    for (const fmt of formatsToRender) {
      const meta = getImageFormatMeta(fmt);
      const out = await resizeImageToBlob(img, w, h, fmt, quality);
      outputs.push({
        blob: out.blob,
        dataUrl: out.dataUrl,
        filename: `${stem}_${w}x${h}px.${meta.ext}`,
        mime: fmt,
        width: w,
        height: h,
      });
    }
    return outputs;
  };

  const runExport = async (
    target: 'primary' | 'zip' | 'pdf' | 'share' | 'attach-pdf'
  ) => {
    if (!activeItem) return;
    setBusy(true);
    setError(null);
    try {
      if (target === 'attach-pdf') {
        const primaryFmt = exportFormats[0] || format;
        const [out] = await renderItemOutputs(activeItem, [primaryFmt]);
        onAttachToPdf(out.dataUrl, out.filename);
        return;
      }

      if (target === 'pdf') {
        const pdfPages = await Promise.all(
          items.map(async (it) => {
            const pdfFriendlyFmt: ImageOutputFormat =
              mode === 'dimensions' && format === 'image/jpeg' ? 'image/jpeg' : 'image/png';
            const [out] = await renderItemOutputs(
              it,
              mode === 'dimensions' ? [pdfFriendlyFmt] : [kbFormat === 'image/jpeg' ? 'image/jpeg' : 'image/webp']
            );
            return {
              name: out.filename,
              dataUrl: out.dataUrl,
              width: out.width,
              height: out.height,
            };
          })
        );
        const pdfBytes = await imagesToPdf(pdfPages, {
          pageSize: pdfPageSize,
          orientation: 'portrait',
          marginPt: pdfPageSize === 'fit' ? 0 : 24,
        });
        const pdfBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        const stem =
          items.length === 1
            ? `${activeItem.name.replace(/\.[^.]+$/, '')}_edited.pdf`
            : 'resized_images.pdf';
        await onProtectedExport(pdfBlob, stem, 'application/pdf', 'image-resizer', 'download');
        return;
      }

      const activeFormats = exportFormats.length > 0 ? exportFormats : [format];
      const allOutputs = (
        await Promise.all(items.map((it) => renderItemOutputs(it, activeFormats)))
      ).flat();

      if (target === 'zip' || allOutputs.length > 1) {
        const zip = await bundleFilesAsZip(
          allOutputs.map((o) => ({ name: o.filename, blob: o.blob }))
        );
        const zipName =
          items.length === 1
            ? `${activeItem.name.replace(/\.[^.]+$/, '')}_formats.zip`
            : mode === 'kb'
              ? 'compressed_images.zip'
              : mode === 'dual'
                ? 'resized_compressed_images.zip'
                : 'resized_images.zip';
        await onProtectedExport(
          zip,
          zipName,
          'application/zip',
          'image-resizer',
          target === 'share' ? 'share' : 'download'
        );
        return;
      }

      const single = allOutputs[0];
      await onProtectedExport(
        single.blob,
        single.filename,
        single.mime,
        'image-resizer',
        target === 'share' ? 'share' : 'download'
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Resize export failed. Please try smaller dimensions or a larger KB target.'
      );
    } finally {
      setBusy(false);
    }
  };

  const savedPercent =
    activeItem && activeItem.originalBytes > 0 && previewMeta
      ? Math.round((1 - previewMeta.bytes / activeItem.originalBytes) * 100)
      : null;

  const shownSrc = previewMode === 'original' ? activeItem?.src : previewUrl || activeItem?.src;
  const showDimensionsControls = mode === 'dimensions' || mode === 'dual';
  const showKbControls = mode === 'kb' || mode === 'dual';

  const outputLabel = previewMeta
    ? `${previewMeta.width} × ${previewMeta.height} px · ${previewMeta.formatLabel} · ${formatBytes(
        previewMeta.bytes
      )}`
    : `${targetPxW} × ${targetPxH} px`;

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
              Resize by width and height, reduce directly to a target KB size, or combine both in Dual mode with maximum visual sharpness.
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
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
            {/* Mode Switcher */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Resize mode
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'dimensions', label: 'Size (W×H)' },
                    { id: 'kb', label: 'Reduce KB' },
                    { id: 'dual', label: 'Dual: KB+W×H' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeChange(m.id)}
                    className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      mode === m.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {mode === 'dimensions' &&
                  'Set exact width & height using multi-pass high-quality scaling.'}
                {mode === 'kb' &&
                  'Keep original dimensions and optimize to fit your target KB at the highest possible quality.'}
                {mode === 'dual' &&
                  'Hit both exact width × height AND your target KB ceiling together without sacrificing sharpness.'}
              </p>
            </div>

            {/* Target KB Section (KB & Dual modes) */}
            {showKbControls && (
              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-12 gap-3 items-end">
                  <label className="col-span-6 space-y-1">
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Max file size (KB)
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={50000}
                      step={5}
                      value={targetKbDraft}
                      onChange={(e) => handleTargetKbInput(e.target.value)}
                      onBlur={() => setTargetKbDraft(String(safeTargetKb))}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="col-span-6 space-y-1">
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Output format
                    </span>
                    <select
                      value={kbFormat}
                      onChange={(e) => {
                        const next = e.target.value as TargetKbFormat;
                        setKbFormat(next);
                        if (next === 'image/jpeg' || next === 'image/webp') {
                          setExportFormats([next]);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="auto">Auto (Best Quality)</option>
                      <option value="image/webp">WEBP (Sharpest)</option>
                      <option value="image/jpeg">JPG (Universal)</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  {KB_PRESETS.map((p) => {
                    const active = safeTargetKb === p.kb;
                    return (
                      <button
                        key={p.kb}
                        type="button"
                        onClick={() => {
                          setTargetKb(p.kb);
                          setTargetKbDraft(String(p.kb));
                        }}
                        className={`py-1.5 rounded-md border text-[11px] font-mono tabular-nums font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dimensions Section (Dimensions & Dual modes) */}
            {showDimensionsControls && (
              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Measurement unit
                  </div>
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
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className={`space-y-1 ${mode === 'dual' ? 'col-span-2' : ''}`}>
                    <span className="block font-medium text-slate-700 dark:text-slate-300">
                      Resolution (DPI)
                    </span>
                    <select
                      value={dpi}
                      onChange={(e) => setDpi(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                    >
                      <option value={72}>72 DPI (Screen)</option>
                      <option value={96}>96 DPI (Web)</option>
                      <option value={150}>150 DPI (Draft print)</option>
                      <option value={300}>300 DPI (High print)</option>
                    </select>
                  </label>

                  {mode === 'dimensions' && (
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">
                        Primary format
                      </span>
                      <select
                        value={format}
                        onChange={(e) => {
                          const nextFmt = e.target.value as ImageOutputFormat;
                          setFormat(nextFmt);
                          setExportFormats((prev) =>
                            prev.length <= 1 ? [nextFmt] : prev.includes(nextFmt) ? prev : [nextFmt, ...prev]
                          );
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {IMAGE_OUTPUT_FORMATS.map((f) => (
                          <option key={f.mime} value={f.mime}>
                            {f.label} ({f.shortDesc})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {(getImageFormatMeta(format).supportsQuality ||
                  exportFormats.some((f) => getImageFormatMeta(f).supportsQuality)) && (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Lossy quality (JPG / WEBP)
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {Math.round(quality * 100)}%
                      </span>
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
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Quick size presets
                  </div>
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
              </div>
            )}

            {/* Live Math Readout */}
            {activeItem && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                  <span>Original</span>
                  <span className="text-right">
                    {activeItem.naturalW} &times; {activeItem.naturalH} px
                    {activeItem.originalBytes > 0
                      ? ` · ${formatBytes(activeItem.originalBytes)}`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-slate-900 dark:text-slate-100 font-semibold">
                  <span>Output</span>
                  <span className="text-right">{outputLabel}</span>
                </div>
                {showKbControls && previewMeta?.qualityUsed !== undefined && (
                  <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>Optimized quality</span>
                    <span className="text-right">
                      {Math.round(previewMeta.qualityUsed * 100)}%
                      {savedPercent !== null && savedPercent > 0
                        ? ` · -${savedPercent}% smaller`
                        : ''}
                    </span>
                  </div>
                )}
                {showDimensionsControls && (
                  <div className="flex justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span>Print @ {dpi} DPI</span>
                    <span className="text-right">
                      {pixelsToUnit(targetPxW, 'cm', dpi, activeItem.naturalW)} &times;{' '}
                      {pixelsToUnit(targetPxH, 'cm', dpi, activeItem.naturalH)} cm
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Optimization Status Note for KB & Dual Modes */}
            {showKbControls && previewMeta && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${
                  previewMeta.hitTarget
                    ? previewMeta.resizedFallback
                      ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                {previewMeta.hitTarget && !previewMeta.resizedFallback ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span>
                  {previewMeta.hitTarget && !previewMeta.resizedFallback && (
                    <>
                      Hit your {safeTargetKb} KB target at exact{' '}
                      <strong className="font-mono">
                        {previewMeta.width}×{previewMeta.height} px
                      </strong>{' '}
                      with{' '}
                      <strong className="font-mono">
                        {Math.round((previewMeta.qualityUsed ?? 0.9) * 100)}%
                      </strong>{' '}
                      {previewMeta.formatLabel} quality.
                    </>
                  )}
                  {previewMeta.hitTarget && previewMeta.resizedFallback && (
                    <>
                      Target {safeTargetKb} KB was very small for the original resolution, so dimensions were gently stepped down to{' '}
                      <strong className="font-mono">
                        {previewMeta.width}×{previewMeta.height} px
                      </strong>{' '}
                      to preserve sharpness.
                    </>
                  )}
                  {!previewMeta.hitTarget && (
                    <>
                      Exact{' '}
                      <strong className="font-mono">
                        {previewMeta.width}×{previewMeta.height} px
                      </strong>{' '}
                      reached {formatBytes(previewMeta.bytes)} at minimum quality. Lower the width/height or raise the KB limit for sharper output.
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Live Resized Preview */}
          <div className="lg:col-span-7 space-y-4">
            {activeItem ? (
              <div
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                  dragOver
                    ? 'border-rose-500 ring-2 ring-rose-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeItem.name}
                    </div>
                    <div className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {previewMode === 'original'
                        ? `Original · ${activeItem.naturalW} × ${activeItem.naturalH} px${
                            activeItem.originalBytes > 0
                              ? ` · ${formatBytes(activeItem.originalBytes)}`
                              : ''
                          }`
                        : `Preview · ${outputLabel}`}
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
                      Result preview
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
                      Optimizing
                    </div>
                  )}
                </div>

                <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {/* Multi-Format After-Edit Selector */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                        <span className="font-semibold">Output formats after edit</span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {exportFormats.length} selected ({items.length * exportFormats.length} file
                          {items.length * exportFormats.length === 1 ? '' : 's'})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setExportFormats(IMAGE_OUTPUT_FORMATS.map((f) => f.mime))
                          }
                          className="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportFormats([format])}
                          className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap"
                        >
                          Single ({getImageFormatMeta(format).label})
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {IMAGE_OUTPUT_FORMATS.map((f) => {
                        const checked = exportFormats.includes(f.mime);
                        return (
                          <button
                            key={f.mime}
                            type="button"
                            onClick={() => toggleExportFormat(f.mime)}
                            aria-pressed={checked}
                            className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              checked
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{f.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Export Actions: Image / Multi-Format, ZIP, PDF, Drive, PDF Editor */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runExport('attach-pdf')}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        Attach to PDF Editor
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void runExport('share')}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Save to Drive
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                        <select
                          aria-label="PDF page size"
                          value={pdfPageSize}
                          onChange={(e) =>
                            setPdfPageSize(e.target.value as 'fit' | 'a4' | 'letter')
                          }
                          className="bg-transparent pl-2.5 pr-1 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                        >
                          <option value="fit">Fit Page</option>
                          <option value="a4">A4 PDF</option>
                          <option value="letter">Letter PDF</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void runExport('pdf')}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border-l border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          Download PDF
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void runExport('zip')}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        <FileArchive className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        Download ZIP
                      </button>

                      <button
                        type="button"
                        onClick={() => void runExport('primary')}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        {items.length * exportFormats.length > 1
                          ? `Download ${items.length * exportFormats.length} Files (ZIP)`
                          : `Download ${getImageFormatMeta(exportFormats[0] || format).label}`}
                      </button>
                    </div>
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
                      Supports PNG, JPG, WEBP, SVG, GIF, BMP, ICO, TIFF, and AVIF · Live resized preview updates automatically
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
