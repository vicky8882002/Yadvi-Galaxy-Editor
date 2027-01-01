import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';

interface LogoCropModalProps {
  open: boolean;
  imageSrc: string;
  fileName?: string;
  onClose: () => void;
  onApply: (dataUrl: string, note: string) => void;
}

type AspectPreset = 'free' | '3:1' | '4:1' | '1:1';

const ASPECT_MAP: Record<AspectPreset, number | null> = {
  free: null,
  '3:1': 3,
  '4:1': 4,
  '1:1': 1,
};

export const LogoCropModal: React.FC<LogoCropModalProps> = ({
  open,
  imageSrc,
  fileName,
  onClose,
  onApply,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [aspect, setAspect] = useState<AspectPreset>('3:1');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [autoResize, setAutoResize] = useState(true);
  const [maxWidth, setMaxWidth] = useState(320);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, [open, imageSrc]);

  if (!open || !imageSrc) return null;

  const viewportW = 360;
  const targetRatio = ASPECT_MAP[aspect];
  const viewportH = targetRatio ? Math.max(96, Math.min(240, Math.round(viewportW / targetRatio))) : 200;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setOffset({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleUseOriginal = () => {
    if (!autoResize || !imgRef.current || naturalSize.w === 0) {
      onApply(imageSrc, `Original logo kept (${naturalSize.w}×${naturalSize.h}px).`);
      return;
    }
    const scale = naturalSize.w > maxWidth ? maxWidth / naturalSize.w : 1;
    const outW = Math.max(1, Math.round(naturalSize.w * scale));
    const outH = Math.max(1, Math.round(naturalSize.h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onApply(imageSrc, 'Original logo applied.');
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgRef.current, 0, 0, outW, outH);
    const outUrl = canvas.toDataURL('image/png');
    onApply(outUrl, `Original aspect auto-resized to ${outW}×${outH}px.`);
  };

  const handleCropApply = () => {
    const img = imgRef.current;
    if (!img || naturalSize.w === 0 || naturalSize.h === 0) {
      onApply(imageSrc, 'Logo applied.');
      return;
    }

    // Compute how the image is currently fitted inside the viewport box
    const fitScale = Math.min(viewportW / naturalSize.w, viewportH / naturalSize.h);
    const totalScale = fitScale * zoom;
    const drawnW = naturalSize.w * totalScale;
    const drawnH = naturalSize.h * totalScale;
    const drawnLeft = (viewportW - drawnW) / 2 + offset.x;
    const drawnTop = (viewportH - drawnH) / 2 + offset.y;

    // Intersect crop viewport [0,0,viewportW,viewportH] with drawn image coordinates
    const sx = Math.max(0, (0 - drawnLeft) / totalScale);
    const sy = Math.max(0, (0 - drawnTop) / totalScale);
    const sRight = Math.min(naturalSize.w, (viewportW - drawnLeft) / totalScale);
    const sBottom = Math.min(naturalSize.h, (viewportH - drawnTop) / totalScale);
    const sw = Math.max(1, sRight - sx);
    const sh = Math.max(1, sBottom - sy);

    const outScale = autoResize && sw > maxWidth ? maxWidth / sw : 1;
    const outW = Math.max(1, Math.round(sw * outScale));
    const outH = Math.max(1, Math.round(sh * outScale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onApply(imageSrc, 'Logo applied.');
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
    const outUrl = canvas.toDataURL('image/png');
    onApply(outUrl, `Cropped & saved as crisp PNG (${outW}×${outH}px).`);
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crop and Resize Logo"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Crop &amp; Auto-Resize Logo
              </h3>
              {fileName && (
                <p className="text-[11px] text-slate-500 truncate max-w-[260px]">{fileName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close logo cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Interactive crop frame */}
          <div className="flex justify-center">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative overflow-hidden rounded-xl border-2 border-dashed border-rose-400 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#f8fafc_0%_50%)] dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)] bg-[length:16px_16px] cursor-grab active:cursor-grabbing select-none touch-none flex items-center justify-center"
              style={{ width: `${viewportW}px`, maxWidth: '100%', height: `${viewportH}px` }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Logo crop preview"
                draggable={false}
                onLoad={(e) => {
                  const t = e.currentTarget;
                  setNaturalSize({ w: t.naturalWidth, h: t.naturalHeight });
                }}
                style={{
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            Drag to reposition, adjust zoom below, or click <strong>Use Original</strong> to keep the full logo untouched.
          </p>

          {/* Aspect ratio & Zoom */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(['3:1', '4:1', '1:1', 'free'] as AspectPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setAspect(p);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                    aspect === p
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p === 'free' ? 'Free' : p}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-24 accent-rose-600"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Auto-resize option */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5 border border-slate-200/70 dark:border-slate-700/70">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoResize}
                onChange={(e) => setAutoResize(e.target.checked)}
                className="accent-rose-600"
              />
              <Maximize2 className="w-3.5 h-3.5 text-rose-600" />
              Auto-resize for crisp header
            </label>
            {autoResize && (
              <select
                value={maxWidth}
                onChange={(e) => setMaxWidth(Number(e.target.value))}
                className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
              >
                <option value={240}>Max 240px wide</option>
                <option value={320}>Max 320px wide</option>
                <option value={512}>Max 512px wide</option>
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleUseOriginal}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
          >
            Use Same / Original
          </button>
          <button
            type="button"
            onClick={handleCropApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" /> Crop &amp; Apply
          </button>
        </div>
      </div>
    </div>
  );
};
