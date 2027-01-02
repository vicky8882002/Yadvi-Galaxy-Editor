import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileArchive,
  ImagePlus,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  bundleFilesAsZip,
  compressImageToTargetKb,
  loadImageFromSrc,
  pixelsToUnit,
  resizeImageToBlob,
  safeUuid,
  unitToPixels,
  type ResizeUnit,
  type TargetKbFormat,
} from '../lib/imageEngine';
import { formatBytes } from '../lib/api';

export const MAX_BULK_IMAGES = 100;

type BulkSizingMode = 'fit' | 'cover' | 'exact' | 'percent' | 'kb';
type BulkOutputFormat = 'image/jpeg' | 'image/png' | 'image/webp';
type BulkRenameMode = 'sequence' | 'replace' | 'affix';

interface BulkImageItem {
  id: string;
  objectUrl: string;
  originalName: string;
  originalStem: string;
  customStem: string;
  naturalW: number;
  naturalH: number;
  originalBytes: number;
  overrideW: number | null;
  overrideH: number | null;
  selected: boolean;
}

interface BulkImageResizerViewProps {
  onProtectedExport: (
    blob: Blob,
    filename: string,
    mimeType: string,
    tool: string,
    mode: 'download' | 'share'
  ) => Promise<void>;
}

const BULK_PRESETS: Array<{ label: string; w: number; h: number; unit: ResizeUnit; dpi: number; mode: BulkSizingMode }> = [
  { label: 'Instagram Square (1080×1080 px)', w: 1080, h: 1080, unit: 'px', dpi: 72, mode: 'cover' },
  { label: 'Full HD (1920×1080 px)', w: 1920, h: 1080, unit: 'px', dpi: 72, mode: 'fit' },
  { label: 'Product Thumb (800×800 px)', w: 800, h: 800, unit: 'px', dpi: 72, mode: 'fit' },
  { label: 'Web Banner (1200×628 px)', w: 1200, h: 628, unit: 'px', dpi: 72, mode: 'cover' },
  { label: 'Passport (3.5×4.5 cm @300)', w: 3.5, h: 4.5, unit: 'cm', dpi: 300, mode: 'cover' },
  { label: '50% Half Size', w: 50, h: 50, unit: '%', dpi: 72, mode: 'percent' },
];

function stripExt(filename: string): string {
  return filename.replace(/\.[^.]+$/, '') || 'image';
}

function sanitizeStem(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function getExtForFormat(fmt: BulkOutputFormat): string {
  if (fmt === 'image/jpeg') return 'jpg';
  if (fmt === 'image/webp') return 'webp';
  return 'png';
}

function computeTargetDimensions(
  item: BulkImageItem,
  sizingMode: BulkSizingMode,
  unit: ResizeUnit,
  dpi: number,
  widthVal: number,
  heightVal: number,
  keepRatio: boolean,
  percentVal: number
): { width: number; height: number } {
  if (item.overrideW && item.overrideH) {
    return {
      width: Math.max(1, Math.min(10000, Math.round(item.overrideW))),
      height: Math.max(1, Math.min(10000, Math.round(item.overrideH))),
    };
  }

  const nw = Math.max(1, item.naturalW);
  const nh = Math.max(1, item.naturalH);

  if (sizingMode === 'percent') {
    const scale = Math.max(1, Math.min(400, percentVal)) / 100;
    return {
      width: Math.max(1, Math.round(nw * scale)),
      height: Math.max(1, Math.round(nh * scale)),
    };
  }

  if (sizingMode === 'kb') {
    return { width: nw, height: nh };
  }

  const targetW = Math.max(1, unitToPixels(widthVal, unit, dpi, nw));
  const targetH = Math.max(1, unitToPixels(heightVal, unit, dpi, nh));

  if (sizingMode === 'fit') {
    if (keepRatio) {
      const ratio = Math.min(targetW / nw, targetH / nh);
      return {
        width: Math.max(1, Math.round(nw * ratio)),
        height: Math.max(1, Math.round(nh * ratio)),
      };
    }
    return {
      width: targetW,
      height: Math.max(1, Math.round(targetW * (nh / nw))),
    };
  }

  return { width: targetW, height: targetH };
}

async function renderCoverCropBlob(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  format: BulkOutputFormat,
  quality: number
): Promise<Blob> {
  const w = Math.max(1, Math.min(10000, Math.round(targetW)));
  const h = Math.max(1, Math.min(10000, Math.round(targetH)));
  const sw = Math.max(1, img.naturalWidth || img.width);
  const sh = Math.max(1, img.naturalHeight || img.height);

  const srcAspect = sw / sh;
  const dstAspect = w / h;
  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (srcAspect > dstAspect) {
    cropW = Math.round(sh * dstAspect);
    sx = Math.round((sw - cropW) / 2);
  } else if (srcAspect < dstAspect) {
    cropH = Math.round(sw / dstAspect);
    sy = Math.round((sh - cropH) / 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (format === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, w, h);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image export failed'))), format, quality);
  });
}

export const BulkImageResizerView: React.FC<BulkImageResizerViewProps> = ({
  onProtectedExport,
}) => {
  const [items, setItems] = useState<BulkImageItem[]>([]);
  const [sizingMode, setSizingMode] = useState<BulkSizingMode>('fit');
  const [unit, setUnit] = useState<ResizeUnit>('px');
  const [dpi, setDpi] = useState<number>(96);
  const [widthVal, setWidthVal] = useState<number>(1200);
  const [heightVal, setHeightVal] = useState<number>(1200);
  const [widthDraft, setWidthDraft] = useState<string>('1200');
  const [heightDraft, setHeightDraft] = useState<string>('1200');
  const [percentVal, setPercentVal] = useState<number>(50);
  const [percentDraft, setPercentDraft] = useState<string>('50');
  const [keepRatio, setKeepRatio] = useState<boolean>(true);
  const [format, setFormat] = useState<BulkOutputFormat>('image/jpeg');
  const [quality, setQuality] = useState<number>(0.9);
  const [targetKb, setTargetKb] = useState<number>(150);
  const [targetKbDraft, setTargetKbDraft] = useState<string>('150');
  const [kbFormat, setKbFormat] = useState<TargetKbFormat>('auto');

  // Batch Rename Controls
  const [renameMode, setRenameMode] = useState<BulkRenameMode>('sequence');
  const [seqPrefix, setSeqPrefix] = useState<string>('image-');
  const [seqStart, setSeqStart] = useState<number>(1);
  const [seqPad, setSeqPad] = useState<number>(3);
  const [seqSuffix, setSeqSuffix] = useState<string>('');
  const [findText, setFindText] = useState<string>('');
  const [replaceText, setReplaceText] = useState<string>('');
  const [affixPrefix, setAffixPrefix] = useState<string>('');
  const [affixSuffix, setAffixSuffix] = useState<string>('_resized');
  const [zipFilename, setZipFilename] = useState<string>('resized_renamed_images');

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [exportingItemId, setExportingItemId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const setDims = (w: number, h: number) => {
    setWidthVal(w);
    setHeightVal(h);
    setWidthDraft(String(w));
    setHeightDraft(String(h));
  };

  const switchUnit = (nextUnit: ResizeUnit) => {
    if (nextUnit === '%') {
      setSizingMode('percent');
      setUnit('px');
      return;
    }
    const basePxW = unitToPixels(widthVal, unit, dpi, 1200);
    const basePxH = unitToPixels(heightVal, unit, dpi, 1200);
    setDims(
      pixelsToUnit(basePxW, nextUnit, dpi, 1200),
      pixelsToUnit(basePxH, nextUnit, dpi, 1200)
    );
    setUnit(nextUnit);
  };

  const handleUpload = async (fileList: FileList | File[]) => {
    const validFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|svg)$/i.test(f.name)
    );
    if (validFiles.length === 0) {
      setError('Please select valid image files (PNG, JPG, WEBP, GIF, BMP, or SVG).');
      return;
    }

    const remaining = MAX_BULK_IMAGES - items.length;
    if (remaining <= 0) {
      setError(`Limit reached: you can queue up to ${MAX_BULK_IMAGES} images at a time. Clear or remove items to add more.`);
      return;
    }

    const filesToAdd = validFiles.slice(0, remaining);
    const skipped = validFiles.length - filesToAdd.length;
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const loaded: BulkImageItem[] = [];
      for (let i = 0; i < filesToAdd.length; i++) {
        const file = filesToAdd[i];
        setProgress({ done: i + 1, total: filesToAdd.length, label: 'Loading images' });
        const objectUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(objectUrl);
        try {
          const img = await loadImageFromSrc(objectUrl);
          const stem = stripExt(file.name);
          loaded.push({
            id: safeUuid(),
            objectUrl,
            originalName: file.name,
            originalStem: stem,
            customStem: stem,
            naturalW: img.naturalWidth || 1,
            naturalH: img.naturalHeight || 1,
            originalBytes: file.size,
            overrideW: null,
            overrideH: null,
            selected: true,
          });
        } catch {
          URL.revokeObjectURL(objectUrl);
          objectUrlsRef.current.delete(objectUrl);
        }
        if (i % 10 === 9) {
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (loaded.length === 0) {
        setError('Could not decode the selected image files.');
      } else {
        setItems((prev) => [...prev, ...loaded].slice(0, MAX_BULK_IMAGES));
        if (skipped > 0) {
          setNotice(`Added ${loaded.length} images (${skipped} skipped — maximum ${MAX_BULK_IMAGES} images per batch).`);
        } else {
          setNotice(`Added ${loaded.length} image${loaded.length === 1 ? '' : 's'} to batch.`);
        }
      }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) {
        URL.revokeObjectURL(target.objectUrl);
        objectUrlsRef.current.delete(target.objectUrl);
      }
      return prev.filter((x) => x.id !== id);
    });
  };

  const handleClearAll = () => {
    items.forEach((it) => {
      URL.revokeObjectURL(it.objectUrl);
      objectUrlsRef.current.delete(it.objectUrl);
    });
    setItems([]);
    setNotice(null);
    setError(null);
  };

  const applyBatchRename = (onlySelected: boolean) => {
    let counter = 0;
    setItems((prev) =>
      prev.map((it) => {
        if (onlySelected && !it.selected) return it;
        let nextStem = it.customStem;
        if (renameMode === 'sequence') {
          const num = String(seqStart + counter).padStart(Math.max(1, seqPad), '0');
          nextStem = `${seqPrefix}${num}${seqSuffix}`;
          counter += 1;
        } else if (renameMode === 'replace') {
          if (findText) {
            nextStem = it.customStem.split(findText).join(replaceText);
          }
        } else if (renameMode === 'affix') {
          nextStem = `${affixPrefix}${it.customStem}${affixSuffix}`;
        }
        return {
          ...it,
          customStem: nextStem,
        };
      })
    );
    setNotice('Updated filenames. Ready to export.');
  };

  const applyCaseFormat = (kind: 'lower' | 'slug' | 'reset') => {
    setItems((prev) =>
      prev.map((it) => {
        if (!it.selected) return it;
        if (kind === 'reset') return { ...it, customStem: it.originalStem };
        if (kind === 'lower') return { ...it, customStem: it.customStem.toLowerCase() };
        return {
          ...it,
          customStem: it.customStem
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '') || it.originalStem,
        };
      })
    );
  };

  const resetAllOverrides = () => {
    setItems((prev) => prev.map((it) => ({ ...it, overrideW: null, overrideH: null })));
    setNotice('Cleared per-image dimension overrides.');
  };

  // Deduplicated final filenames previewed in real time
  const resolvedFilenames = useMemo(() => {
    const ext = sizingMode === 'kb'
      ? kbFormat === 'image/jpeg'
        ? 'jpg'
        : 'webp'
      : getExtForFormat(format);
    const seen = new Map<string, number>();
    const map = new Map<string, { finalName: string; isDuplicateResolved: boolean }>();

    for (const it of items) {
      const cleanStem = sanitizeStem(it.customStem, it.originalStem);
      const key = `${cleanStem.toLowerCase()}.${ext}`;
      const count = seen.get(key) || 0;
      seen.set(key, count + 1);
      const uniqueStem = count === 0 ? cleanStem : `${cleanStem}_${count + 1}`;
      map.set(it.id, {
        finalName: `${uniqueStem}.${ext}`,
        isDuplicateResolved: count > 0,
      });
    }
    return map;
  }, [items, format, sizingMode, kbFormat]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.originalName.toLowerCase().includes(q) ||
        it.customStem.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const selectedItems = useMemo(() => items.filter((it) => it.selected), [items]);
  const allSelected = items.length > 0 && selectedItems.length === items.length;

  const toggleAllSelected = () => {
    const target = !allSelected;
    setItems((prev) => prev.map((it) => ({ ...it, selected: target })));
  };

  const safeTargetKb = Math.max(5, Math.min(50000, Number.isFinite(targetKb) ? targetKb : 150));

  const renderResizedItem = async (
    item: BulkImageItem,
    resolvedNameHint?: string
  ): Promise<{ blob: Blob; filename: string; mime: string }> => {
    const img = await loadImageFromSrc(item.objectUrl);
    const { width, height } = computeTargetDimensions(
      item,
      sizingMode,
      unit,
      dpi,
      widthVal,
      heightVal,
      keepRatio,
      percentVal
    );

    const stemBase = sanitizeStem(
      resolvedNameHint ? stripExt(resolvedNameHint) : item.customStem,
      item.originalStem
    );

    if (sizingMode === 'kb') {
      const out = await compressImageToTargetKb(img, {
        targetKb: safeTargetKb,
        format: kbFormat,
        allowDimensionFallback: true,
      });
      const ext = out.formatUsed === 'image/webp' ? 'webp' : 'jpg';
      return {
        blob: out.blob,
        filename: `${stemBase}.${ext}`,
        mime: out.formatUsed,
      };
    }

    if (sizingMode === 'cover') {
      const blob = await renderCoverCropBlob(img, width, height, format, quality);
      return {
        blob,
        filename: `${stemBase}.${getExtForFormat(format)}`,
        mime: format,
      };
    }

    const out = await resizeImageToBlob(img, width, height, format, quality);
    return {
      blob: out.blob,
      filename: `${stemBase}.${getExtForFormat(format)}`,
      mime: format,
    };
  };

  const handleDownloadSingle = async (item: BulkImageItem) => {
    setExportingItemId(item.id);
    setError(null);
    try {
      const resolved = resolvedFilenames.get(item.id)?.finalName;
      const out = await renderResizedItem(item, resolved);
      await onProtectedExport(out.blob, out.filename, out.mime, 'bulk-image-resizer', 'download');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Failed to export "${item.originalName}".`);
    } finally {
      setExportingItemId(null);
    }
  };

  const handleExportBatchZip = async (mode: 'download' | 'share') => {
    const queue = selectedItems.length > 0 ? selectedItems : items;
    if (queue.length === 0) return;

    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: queue.length, label: 'Resizing & packaging' });

    try {
      const usedNames = new Map<string, number>();
      const entries: Array<{ name: string; blob: Blob }> = [];

      for (let i = 0; i < queue.length; i++) {
        const it = queue[i];
        const previewResolved = resolvedFilenames.get(it.id)?.finalName;
        const rendered = await renderResizedItem(it, previewResolved);

        // Guarantee unique entry names inside ZIP even across actual encoded extensions
        const rawName = rendered.filename;
        const dotIdx = rawName.lastIndexOf('.');
        const stem = dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
        const ext = dotIdx > 0 ? rawName.slice(dotIdx) : '';
        const lowerKey = rawName.toLowerCase();
        const cnt = usedNames.get(lowerKey) || 0;
        usedNames.set(lowerKey, cnt + 1);
        const entryName = cnt === 0 ? rawName : `${stem}_${cnt + 1}${ext}`;

        entries.push({ name: entryName, blob: rendered.blob });
        setProgress({ done: i + 1, total: queue.length, label: 'Resizing & packaging' });
        if (i % 5 === 4) {
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      if (entries.length === 1 && mode === 'download') {
        await onProtectedExport(
          entries[0].blob,
          entries[0].name,
          entries[0].blob.type || format,
          'bulk-image-resizer',
          'download'
        );
      } else {
        const zipBlob = await bundleFilesAsZip(entries);
        const safeZip = `${sanitizeStem(zipFilename, 'resized_renamed_images')}.zip`;
        await onProtectedExport(
          zipBlob,
          safeZip,
          'application/zip',
          'bulk-image-resizer',
          mode
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Bulk export failed. Try fewer images or smaller dimensions.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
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
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Bulk image resizer &amp; renamer
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Resize and rename up to {MAX_BULK_IMAGES} pictures at once, edit names individually or by pattern, and export every file with its new name.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {items.length} / {MAX_BULK_IMAGES} images
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
            {items.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy || items.length >= MAX_BULK_IMAGES}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {items.length === 0 ? 'Upload images (max 100)' : 'Add more images'}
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
              className="font-semibold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {notice && !error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {progress && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                {progress.label}...
              </span>
              <span className="font-mono tabular-nums">
                {progress.done} / {progress.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-rose-600 transition-all duration-150"
                style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Batch Size + Batch Rename + Export */}
          <div className="lg:col-span-4 space-y-5">
            {/* Batch Sizing Settings */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Batch resize settings
                </h2>
                {items.some((i) => i.overrideW !== null) && (
                  <button
                    type="button"
                    onClick={resetAllOverrides}
                    className="text-[11px] font-medium text-rose-600 hover:underline cursor-pointer"
                  >
                    Reset custom sizes
                  </button>
                )}
              </div>

              {/* Resize behavior */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Resize behavior
                </span>
                <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { id: 'fit', label: 'Fit' },
                      { id: 'cover', label: 'Crop' },
                      { id: 'exact', label: 'Exact' },
                      { id: 'percent', label: '%' },
                      { id: 'kb', label: 'KB' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSizingMode(m.id)}
                      className={`py-1.5 px-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        sizingMode === m.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {sizingMode === 'fit' && 'Scales each image proportionally to fit within your target width & height.'}
                  {sizingMode === 'cover' && 'Center-crops and fills the exact target width & height cleanly.'}
                  {sizingMode === 'exact' && 'Forces exact target pixel dimensions across every picture.'}
                  {sizingMode === 'percent' && 'Resizes every image uniformly by percentage.'}
                  {sizingMode === 'kb' && 'Compresses every photo under your target KB file size limit.'}
                </p>
              </div>

              {sizingMode === 'percent' && (
                <label className="block space-y-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Scale percentage (1% – 400%)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={400}
                      value={percentDraft}
                      onChange={(e) => {
                        setPercentDraft(e.target.value);
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) setPercentVal(Math.min(400, v));
                      }}
                      onBlur={() => setPercentDraft(String(percentVal))}
                      className="w-28 px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex gap-1.5 flex-wrap">
                      {[25, 50, 75, 150].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setPercentVal(pct);
                            setPercentDraft(String(pct));
                          }}
                          className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono cursor-pointer ${
                            percentVal === pct
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                </label>
              )}

              {sizingMode === 'kb' && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Max size (KB)
                    </span>
                    <input
                      type="number"
                      min={5}
                      max={50000}
                      value={targetKbDraft}
                      onChange={(e) => {
                        setTargetKbDraft(e.target.value);
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 5) setTargetKb(Math.min(50000, Math.round(v)));
                      }}
                      onBlur={() => setTargetKbDraft(String(safeTargetKb))}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Format
                    </span>
                    <select
                      value={kbFormat}
                      onChange={(e) => setKbFormat(e.target.value as TargetKbFormat)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="auto">Auto (Best Quality)</option>
                      <option value="image/webp">WEBP</option>
                      <option value="image/jpeg">JPG</option>
                    </select>
                  </label>
                </div>
              )}

              {(sizingMode === 'fit' || sizingMode === 'cover' || sizingMode === 'exact') && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {(['px', 'cm', 'in', 'mm'] as ResizeUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => switchUnit(u)}
                        className={`py-1 text-xs font-mono font-semibold rounded-md cursor-pointer ${
                          unit === u
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-12 gap-2.5 items-end">
                    <label className="col-span-5 space-y-1">
                      <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Width ({unit})
                      </span>
                      <input
                        type="number"
                        step={unit === 'px' ? 1 : 0.1}
                        min={0.1}
                        value={widthDraft}
                        onChange={(e) => {
                          setWidthDraft(e.target.value);
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) setWidthVal(v);
                        }}
                        onBlur={() => setWidthDraft(String(widthVal))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <div className="col-span-2 flex justify-center pb-1">
                      <button
                        type="button"
                        onClick={() => setKeepRatio((k) => !k)}
                        title={keepRatio ? 'Proportional fit enabled' : 'Width-priority fit'}
                        className={`p-2 rounded-lg border cursor-pointer ${
                          keepRatio
                            ? 'border-rose-300 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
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
                        onChange={(e) => {
                          setHeightDraft(e.target.value);
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v > 0) setHeightVal(v);
                        }}
                        onBlur={() => setHeightDraft(String(heightVal))}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>

                  {unit !== 'px' && (
                    <label className="block space-y-1 text-xs">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">
                        Print DPI
                      </span>
                      <select
                        value={dpi}
                        onChange={(e) => setDpi(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                      >
                        <option value={72}>72 DPI (Screen)</option>
                        <option value={96}>96 DPI (Web)</option>
                        <option value={150}>150 DPI (Print draft)</option>
                        <option value={300}>300 DPI (High print)</option>
                      </select>
                    </label>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {BULK_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setSizingMode(p.mode);
                          if (p.mode === 'percent') {
                            setPercentVal(p.w);
                            setPercentDraft(String(p.w));
                          } else {
                            setUnit(p.unit);
                            setDpi(p.dpi);
                            setDims(p.w, p.h);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer truncate"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {sizingMode !== 'kb' && (
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">
                      Output format
                    </span>
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value as BulkOutputFormat)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="image/jpeg">JPG (Compact)</option>
                      <option value="image/png">PNG (Lossless)</option>
                      <option value="image/webp">WEBP (Sharpest)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-700 dark:text-slate-300">Quality</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {format === 'image/png' ? '100%' : `${Math.round(quality * 100)}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={1}
                      step={0.05}
                      disabled={format === 'image/png'}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="w-full accent-rose-600 mt-2 disabled:opacity-40"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Batch Rename Settings */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bulk rename pattern
                </h2>
                <button
                  type="button"
                  onClick={() => applyCaseFormat('reset')}
                  disabled={items.length === 0}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore original
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { id: 'sequence', label: 'Sequence' },
                    { id: 'affix', label: 'Prefix / Suffix' },
                    { id: 'replace', label: 'Find / Replace' },
                  ] as const
                ).map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => setRenameMode(rm.id)}
                    className={`py-1.5 px-1 text-[11px] font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                      renameMode === rm.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {rm.label}
                  </button>
                ))}
              </div>

              {renameMode === 'sequence' && (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Base prefix</span>
                      <input
                        type="text"
                        value={seqPrefix}
                        onChange={(e) => setSeqPrefix(e.target.value)}
                        placeholder="product-"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Suffix (optional)</span>
                      <input
                        type="text"
                        value={seqSuffix}
                        onChange={(e) => setSeqSuffix(e.target.value)}
                        placeholder="_web"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Start number</span>
                      <input
                        type="number"
                        min={0}
                        value={seqStart}
                        onChange={(e) => setSeqStart(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-medium text-slate-700 dark:text-slate-300">Zero digits</span>
                      <select
                        value={seqPad}
                        onChange={(e) => setSeqPad(Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                      >
                        <option value={1}>1 (1, 2, 3)</option>
                        <option value={2}>2 (01, 02, 03)</option>
                        <option value={3}>3 (001, 002, 003)</option>
                        <option value={4}>4 (0001, 0002)</option>
                      </select>
                    </label>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    Preview: {seqPrefix}{String(seqStart).padStart(Math.max(1, seqPad), '0')}{seqSuffix}.{sizingMode === 'kb' && kbFormat !== 'image/jpeg' ? 'webp' : getExtForFormat(format)}
                  </div>
                </div>
              )}

              {renameMode === 'affix' && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Add prefix</span>
                    <input
                      type="text"
                      value={affixPrefix}
                      onChange={(e) => setAffixPrefix(e.target.value)}
                      placeholder="2027-"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Add suffix</span>
                    <input
                      type="text"
                      value={affixSuffix}
                      onChange={(e) => setAffixSuffix(e.target.value)}
                      placeholder="_resized"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}

              {renameMode === 'replace' && (
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Find text</span>
                    <input
                      type="text"
                      value={findText}
                      onChange={(e) => setFindText(e.target.value)}
                      placeholder="IMG_"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Replace with</span>
                    <input
                      type="text"
                      value={replaceText}
                      onChange={(e) => setReplaceText(e.target.value)}
                      placeholder="photo-"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyBatchRename(true)}
                  disabled={selectedItems.length === 0}
                  className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Apply to selected ({selectedItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => applyBatchRename(false)}
                  disabled={items.length === 0}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                >
                  Apply to all ({items.length})
                </button>
              </div>

              <div className="flex items-center gap-2 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => applyCaseFormat('lower')}
                  disabled={selectedItems.length === 0}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                >
                  lowercase
                </button>
                <button
                  type="button"
                  onClick={() => applyCaseFormat('slug')}
                  disabled={selectedItems.length === 0}
                  className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                >
                  url-slug-names
                </button>
              </div>
            </div>

            {/* Export Box */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <label className="block space-y-1 text-xs">
                <span className="block font-medium text-slate-700 dark:text-slate-300">
                  Archive ZIP filename
                </span>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden">
                  <input
                    type="text"
                    value={zipFilename}
                    onChange={(e) => setZipFilename(e.target.value)}
                    placeholder="resized_renamed_images"
                    className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <span className="px-2.5 text-xs font-mono text-slate-500 border-l border-slate-200 dark:border-slate-800">
                    .zip
                  </span>
                </div>
              </label>

              <button
                type="button"
                onClick={() => void handleExportBatchZip('download')}
                disabled={busy || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileArchive className="w-4 h-4" />}
                {selectedItems.length > 0 && selectedItems.length < items.length
                  ? `Export selected with rename (${selectedItems.length})`
                  : `Export all with rename (${items.length})`}
              </button>

              <button
                type="button"
                onClick={() => void handleExportBatchZip('share')}
                disabled={busy || items.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                Save renamed ZIP to Drive
              </button>
            </div>
          </div>

          {/* Right Column: Image Queue & Inline Rename Editor (up to 100 images) */}
          <div className="lg:col-span-8 space-y-4">
            {items.length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed bg-white dark:bg-slate-900 p-12 text-center cursor-pointer transition-colors min-h-[460px] flex flex-col items-center justify-center ${
                  dragOver
                    ? 'border-rose-500 bg-rose-50/40 dark:bg-rose-950/20'
                    : 'border-slate-300 dark:border-slate-700 hover:border-rose-400'
                }`}
              >
                <ImagePlus className="w-11 h-11 text-slate-400 mb-3" />
                <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Drop up to {MAX_BULK_IMAGES} images here or click to select
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                  Upload JPG, PNG, WEBP, GIF, BMP, or SVG photos. Resize all images together or customize individual dimensions, rename every file cleanly, and export one renamed ZIP or download individually.
                </p>
              </div>
            ) : (
              <div
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                  dragOver
                    ? 'border-rose-500 ring-2 ring-rose-500/30'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Queue Toolbar */}
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAllSelected}
                      className="rounded border-slate-300 accent-rose-600 w-4 h-4 cursor-pointer"
                    />
                    <span>
                      Select all ({selectedItems.length}/{items.length})
                    </span>
                  </label>

                  <div className="relative flex-1 max-w-xs min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by filename..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Image List */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[760px] overflow-y-auto">
                  {filteredItems.map((it, idx) => {
                    const outDims = computeTargetDimensions(
                      it,
                      sizingMode,
                      unit,
                      dpi,
                      widthVal,
                      heightVal,
                      keepRatio,
                      percentVal
                    );
                    const resolved = resolvedFilenames.get(it.id);
                    const finalName = resolved?.finalName || `${it.customStem}.${getExtForFormat(format)}`;
                    const dotIdx = finalName.lastIndexOf('.');
                    const extPart = dotIdx >= 0 ? finalName.slice(dotIdx) : '';

                    return (
                      <div
                        key={it.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        {/* Select + Thumbnail */}
                        <div className="flex items-center gap-3 shrink-0">
                          <input
                            type="checkbox"
                            checked={it.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setItems((prev) =>
                                prev.map((row) => (row.id === it.id ? { ...row, selected: checked } : row))
                              );
                            }}
                            aria-label={`Select ${it.originalName}`}
                            className="rounded border-slate-300 accent-rose-600 w-4 h-4 cursor-pointer shrink-0"
                          />
                          <div className="w-14 h-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-checkerboard overflow-hidden shrink-0">
                            <img
                              src={it.objectUrl}
                              alt={it.originalName}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        </div>

                        {/* Filename Editor + Info */}
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 w-6 shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex-1 flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-rose-500 overflow-hidden">
                              <input
                                type="text"
                                value={it.customStem}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setItems((prev) =>
                                    prev.map((row) =>
                                      row.id === it.id ? { ...row, customStem: next } : row
                                    )
                                  );
                                }}
                                aria-label={`Rename ${it.originalName}`}
                                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                              />
                              <span className="px-2 py-1.5 text-[11px] font-mono text-slate-500 border-l border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 shrink-0">
                                {extPart}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-7 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            <span className="truncate max-w-[200px]" title={it.originalName}>
                              Original: {it.originalName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {it.naturalW}×{it.naturalH} →{' '}
                              <strong className="text-slate-800 dark:text-slate-200">
                                {outDims.width}×{outDims.height} px
                              </strong>
                            </span>
                            {it.originalBytes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatBytes(it.originalBytes)}</span>
                              </>
                            )}
                            {resolved?.isDuplicateResolved && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400">
                                  Exported as {finalName}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Optional Per-Image Custom Size Inputs + Individual Export */}
                        <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            placeholder={String(outDims.width)}
                            value={it.overrideW ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const num = raw ? Math.max(1, Math.round(Number(raw))) : null;
                              setItems((prev) =>
                                prev.map((row) => {
                                  if (row.id !== it.id) return row;
                                  if (num === null) return { ...row, overrideW: null, overrideH: null };
                                  const autoH = Math.max(
                                    1,
                                    Math.round(num * (row.naturalH / Math.max(1, row.naturalW)))
                                  );
                                  return {
                                    ...row,
                                    overrideW: num,
                                    overrideH: row.overrideH ?? autoH,
                                  };
                                })
                              );
                            }}
                            title="Custom width (px) for this photo only"
                            aria-label={`Custom width for ${it.originalName}`}
                            className="w-16 px-2 py-1 text-[11px] font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                          />
                          <span className="text-[11px] text-slate-400">×</span>
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            placeholder={String(outDims.height)}
                            value={it.overrideH ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const num = raw ? Math.max(1, Math.round(Number(raw))) : null;
                              setItems((prev) =>
                                prev.map((row) => {
                                  if (row.id !== it.id) return row;
                                  if (num === null) return { ...row, overrideW: null, overrideH: null };
                                  const autoW = Math.max(
                                    1,
                                    Math.round(num * (row.naturalW / Math.max(1, row.naturalH)))
                                  );
                                  return {
                                    ...row,
                                    overrideW: row.overrideW ?? autoW,
                                    overrideH: num,
                                  };
                                })
                              );
                            }}
                            title="Custom height (px) for this photo only"
                            aria-label={`Custom height for ${it.originalName}`}
                            className="w-16 px-2 py-1 text-[11px] font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                          />

                          <button
                            type="button"
                            onClick={() => void handleDownloadSingle(it)}
                            disabled={busy || exportingItemId === it.id}
                            title={`Download as ${finalName}`}
                            aria-label={`Download ${finalName}`}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            {exportingItemId === it.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(it.id)}
                            disabled={busy}
                            title="Remove image"
                            aria-label={`Remove ${it.originalName}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {filteredItems.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No queued images match &ldquo;{searchQuery}&rdquo;.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
