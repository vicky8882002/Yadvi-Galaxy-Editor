import React, { useEffect, useRef, useState } from 'react';
import { X, PenTool, Type, Upload, Eraser, Check, Trash2, Stamp, Sparkles, Droplets, Image as ImageIcon } from 'lucide-react';
import { FontPicker } from './FontPicker';
import { loadGoogleFont } from '../data/googleFonts';
import { PDF_STAMPS, PDF_VECTOR_ICONS } from '../data/pdfIcons';
import type { PdfWatermarkConfig } from '../lib/pdfEngine';

const SIGNATURE_FONTS = [
  'Dancing Script',
  'Great Vibes',
  'Pacifico',
  'Allura',
  'Satisfy',
  'Caveat',
];

const INK_COLORS = ['#0f172a', '#1d4ed8', '#be123c', '#059669', '#4f46e5', '#475569'];

const ACCEPTED_RASTER = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';

function isAllowedRasterFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (mime.startsWith('image/') && !mime.includes('svg')) return true;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
}

/** Simple client-side white/near-white background remover for uploaded signatures */
async function removeWhiteBackground(dataUrl: string, threshold = 232): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Could not process signature image.'));
    img.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 400;
  canvas.height = img.naturalHeight || 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = frame.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (r >= threshold && g >= threshold && b >= threshold) {
      d[i + 3] = 0;
    } else if (r >= threshold - 30 && g >= threshold - 30 && b >= threshold - 30) {
      const avg = (r + g + b) / 3;
      const alpha = Math.max(0, Math.min(255, ((threshold - avg) / 30) * 255));
      d[i + 3] = Math.round(Math.min(d[i + 3], alpha));
    }
  }
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL('image/png');
}

interface SignModalProps {
  open: boolean;
  onClose: () => void;
  onInsertSignature: (dataUrl: string, label: string) => void;
}

export const SignModal: React.FC<SignModalProps> = ({ open, onClose, onInsertSignature }) => {
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasStroke, setHasStroke] = useState(false);

  const [typedName, setTypedName] = useState('Your Signature');
  const [typedFont, setTypedFont] = useState('Dancing Script');

  const [uploadedSrc, setUploadedSrc] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState('signature.png');
  const [removeBg, setRemoveBg] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    SIGNATURE_FONTS.forEach((f) => loadGoogleFont(f));
  }, [open]);

  useEffect(() => {
    if (open && tab === 'type') {
      loadGoogleFont(typedFont);
    }
  }, [open, tab, typedFont]);

  if (!open) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 2;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    if (!isAllowedRasterFile(file)) {
      setUploadError('Please upload a PNG, JPG, WEBP, GIF, or BMP signature image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedSrc(String(reader.result));
      setUploadedName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleInsert = async () => {
    if (tab === 'draw') {
      const canvas = canvasRef.current;
      if (!canvas || !hasStroke) return;
      onInsertSignature(canvas.toDataURL('image/png'), 'Drawn signature');
      clearCanvas();
      onClose();
      return;
    }

    if (tab === 'type') {
      const text = typedName.trim();
      if (!text) return;
      await loadGoogleFont(typedFont);
      if (document.fonts?.ready) await document.fonts.ready;
      const c = document.createElement('canvas');
      c.width = 760;
      c.height = 220;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.font = `600 96px "${typedFont}", cursive`;
      ctx.fillStyle = inkColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height / 2 + 6, c.width - 40);
      onInsertSignature(c.toDataURL('image/png'), `Signature: ${text}`);
      onClose();
      return;
    }

    if (tab === 'upload' && uploadedSrc) {
      const finalUrl = removeBg ? await removeWhiteBackground(uploadedSrc) : uploadedSrc;
      onInsertSignature(finalUrl, uploadedName);
      onClose();
    }
  };

  const canSubmit =
    tab === 'draw' ? hasStroke : tab === 'type' ? typedName.trim().length > 0 : Boolean(uploadedSrc);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-rose-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sign Document</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 text-xs">
            {(
              [
                { id: 'draw', label: 'Draw', icon: PenTool },
                { id: 'type', label: 'Type', icon: Type },
                { id: 'upload', label: 'Upload', icon: Upload },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {tab !== 'upload' && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 dark:text-slate-400 mr-1">Ink</span>
                {INK_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setInkColor(hex)}
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                      inkColor === hex ? 'border-rose-500 scale-110' : 'border-white dark:border-slate-800'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Ink color ${hex}`}
                  />
                ))}
              </div>
              {tab === 'draw' && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Size</span>
                  <input
                    type="range"
                    min={1.5}
                    max={7}
                    step={0.5}
                    value={strokeWidth}
                    onChange={(e) => setStrokeWidth(Number(e.target.value))}
                    className="w-20 accent-rose-600"
                  />
                  <button
                    type="button"
                    onClick={clearCanvas}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Eraser className="w-3 h-3" />
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'draw' && (
            <div className="relative rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                width={900}
                height={320}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="w-full h-44 touch-none cursor-crosshair block"
              />
              {!hasStroke && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-xs text-slate-400">
                  Draw your signature here with mouse or touch
                </div>
              )}
              <div className="absolute bottom-6 left-6 right-6 border-b border-slate-200 pointer-events-none" />
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-3">
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Type your full name..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {SIGNATURE_FONTS.map((font) => (
                  <button
                    key={font}
                    type="button"
                    onClick={() => setTypedFont(font)}
                    style={{ fontFamily: `"${font}", cursive` }}
                    className={`px-3 py-1 rounded-lg border text-sm cursor-pointer ${
                      typedFont === font
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {font.split(' ')[0]}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Or any of 1,000+ fonts:</span>
                <FontPicker compact value={typedFont} onChange={setTypedFont} />
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white h-28 flex items-center justify-center px-4 overflow-hidden">
                <span
                  className="text-4xl truncate"
                  style={{ fontFamily: `"${typedFont}", cursive`, color: inkColor }}
                >
                  {typedName || 'Your Signature'}
                </span>
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_RASTER}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f);
                  e.target.value = '';
                }}
              />
              <div
                onClick={() => fileRef.current?.click()}
                className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 bg-slate-50 dark:bg-slate-950/50 p-6 text-center cursor-pointer transition-colors"
              >
                {uploadedSrc ? (
                  <img
                    src={uploadedSrc}
                    alt="Signature preview"
                    className="max-h-28 mx-auto object-contain rounded"
                  />
                ) : (
                  <>
                    <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Click to upload signature image (PNG, JPG, WEBP)
                    </p>
                  </>
                )}
              </div>
              {uploadError && <p className="text-xs text-rose-600 dark:text-rose-400">{uploadError}</p>}
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeBg}
                  onChange={(e) => setRemoveBg(e.target.checked)}
                  className="accent-rose-600"
                />
                Automatically make white paper background transparent
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleInsert}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Insert Signature
          </button>
        </div>
      </div>
    </div>
  );
};

interface IconStampModalProps {
  open: boolean;
  onClose: () => void;
  onInsertIcon: (iconId: string, color: string, label: string) => void;
  onInsertStamp: (stampLabel: string, color: string) => void;
}

export const IconStampModal: React.FC<IconStampModalProps> = ({
  open,
  onClose,
  onInsertIcon,
  onInsertStamp,
}) => {
  const [tab, setTab] = useState<'icons' | 'stamps'>('icons');
  const [selectedColor, setSelectedColor] = useState('#e11d48');
  const [customStamp, setCustomStamp] = useState('');

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Add Icon or Stamp
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab('icons')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  tab === 'icons'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Vector Icons
              </button>
              <button
                type="button"
                onClick={() => setTab('stamps')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  tab === 'stamps'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Stamp className="w-3.5 h-3.5" />
                Office Stamps
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
              Color
              <input
                type="color"
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
              />
            </label>
          </div>

          {tab === 'icons' ? (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
              {PDF_VECTOR_ICONS.map((icon) => (
                <button
                  key={icon.id}
                  type="button"
                  onClick={() => {
                    onInsertIcon(icon.id, selectedColor || icon.defaultColor, icon.label);
                    onClose();
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-rose-400 hover:bg-rose-50/40 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                  title={`Add ${icon.label} icon`}
                >
                  <svg
                    viewBox={icon.viewBox}
                    className="w-6 h-6"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                  >
                    {icon.paths.map((p, idx) => (
                      <path
                        key={idx}
                        d={p.d}
                        fill={p.fill ? selectedColor : 'none'}
                        stroke={p.stroke !== false || !p.fill ? selectedColor : 'none'}
                      />
                    ))}
                  </svg>
                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400 truncate max-w-full">
                    {icon.label}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {PDF_STAMPS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onInsertStamp(st.label, st.defaultColor);
                      onClose();
                    }}
                    className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className="px-3 py-1 rounded-md border-2 font-extrabold text-xs tracking-wider"
                      style={{ color: st.defaultColor, borderColor: st.defaultColor }}
                    >
                      {st.label}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="text"
                  value={customStamp}
                  onChange={(e) => setCustomStamp(e.target.value)}
                  maxLength={20}
                  placeholder="Custom stamp text (e.g. URGENT)"
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
                <button
                  type="button"
                  disabled={!customStamp.trim()}
                  onClick={() => {
                    onInsertStamp(customStamp.trim().toUpperCase(), selectedColor);
                    setCustomStamp('');
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface WatermarkModalProps {
  open: boolean;
  activePageId: string;
  current: PdfWatermarkConfig | null;
  onClose: () => void;
  onSave: (wm: PdfWatermarkConfig | null) => void;
}

export const WatermarkModal: React.FC<WatermarkModalProps> = ({
  open,
  activePageId,
  current,
  onClose,
  onSave,
}) => {
  const [mode, setMode] = useState<'text' | 'image'>(current?.mode || 'text');
  const [scope, setScope] = useState<'all' | 'current'>(current?.scope || 'all');
  const [text, setText] = useState(current?.text || 'CONFIDENTIAL');
  const [fontFamily, setFontFamily] = useState(current?.fontFamily || 'Plus Jakarta Sans');
  const [fontSize, setFontSize] = useState(current?.fontSize || 48);
  const [color, setColor] = useState(current?.color || '#64748b');
  const [imageSrc, setImageSrc] = useState<string | undefined>(current?.imageSrc);
  const [imageName, setImageName] = useState<string | undefined>(current?.imageName);
  const [imageScale, setImageScale] = useState(current?.imageScale || 0.35);
  const [opacity, setOpacity] = useState(current?.opacity ?? 0.22);
  const [rotation, setRotation] = useState(current?.rotation ?? -35);
  const [layout, setLayout] = useState<'center' | 'tiled' | 'top' | 'bottom'>(current?.layout || 'center');
  const [error, setError] = useState<string | null>(null);

  const imgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (current) {
      setMode(current.mode);
      setScope(current.scope);
      setText(current.text);
      setFontFamily(current.fontFamily);
      setFontSize(current.fontSize);
      setColor(current.color);
      setImageSrc(current.imageSrc);
      setImageName(current.imageName);
      setImageScale(current.imageScale);
      setOpacity(current.opacity);
      setRotation(current.rotation);
      setLayout(current.layout);
    }
    setError(null);
  }, [open, current]);

  if (!open) return null;

  const handleUploadImage = (file: File) => {
    setError(null);
    if (!isAllowedRasterFile(file)) {
      setError('Please upload a PNG, JPG, WEBP, GIF, or BMP watermark image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(String(reader.result));
      setImageName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleApply = () => {
    if (mode === 'text' && !text.trim()) {
      setError('Enter watermark text first.');
      return;
    }
    if (mode === 'image' && !imageSrc) {
      setError('Upload a watermark image first.');
      return;
    }
    onSave({
      enabled: true,
      mode,
      scope,
      pageId: scope === 'current' ? activePageId : undefined,
      text: text.trim(),
      fontFamily,
      fontSize,
      color,
      imageSrc,
      imageName,
      imageScale,
      opacity,
      rotation,
      layout,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Droplets className="w-4 h-4 text-rose-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Add Watermark
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-medium cursor-pointer ${
                mode === 'text'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Text Watermark
            </button>
            <button
              type="button"
              onClick={() => setMode('image')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-medium cursor-pointer ${
                mode === 'image'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Upload Image
            </button>
          </div>

          {mode === 'text' ? (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Watermark text</span>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="CONFIDENTIAL"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="block font-medium text-slate-700 dark:text-slate-300">Font (1,000+)</span>
                  <FontPicker compact value={fontFamily} onChange={setFontFamily} />
                </div>
                <div className="flex items-end gap-2.5">
                  <label className="space-y-1 flex-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Size (pt)</span>
                    <input
                      type="number"
                      min={12}
                      max={140}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value) || 48)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-slate-700 dark:text-slate-300">Color</span>
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-9 h-8 rounded border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                    />
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                ref={imgInputRef}
                type="file"
                accept={ACCEPTED_RASTER}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadImage(f);
                  e.target.value = '';
                }}
              />
              <div
                onClick={() => imgInputRef.current?.click()}
                className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-rose-400 bg-slate-50 dark:bg-slate-950/50 p-5 text-center cursor-pointer"
              >
                {imageSrc ? (
                  <div className="space-y-2">
                    <img src={imageSrc} alt="Watermark preview" className="max-h-24 mx-auto object-contain" />
                    <div className="text-[11px] text-slate-500 truncate">{imageName || 'Uploaded image'}</div>
                  </div>
                ) : (
                  <>
                    <Upload className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                    <p className="font-medium text-slate-700 dark:text-slate-300">
                      Click to upload logo or watermark image
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">PNG (transparent recommended), JPG, WEBP</p>
                  </>
                )}
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Image size ({Math.round(imageScale * 100)}% of page width)
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.02}
                  value={imageScale}
                  onChange={(e) => setImageScale(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />
              </label>
            </div>
          )}

          {/* Shared Watermark Controls */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="space-y-1">
              <span className="block font-medium text-slate-700 dark:text-slate-300">
                Opacity ({Math.round(opacity * 100)}%)
              </span>
              <input
                type="range"
                min={0.05}
                max={0.85}
                step={0.02}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Angle (deg)</span>
              <input
                type="number"
                min={-180}
                max={180}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Placement</span>
              <select
                value={layout}
                onChange={(e) => setLayout(e.target.value as PdfWatermarkConfig['layout'])}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="center">Center</option>
                <option value="tiled">Tiled (Repeated)</option>
                <option value="top">Top</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-slate-700 dark:text-slate-300">Apply to</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'all' | 'current')}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                <option value="all">All Pages</option>
                <option value="current">Current Page Only</option>
              </select>
            </label>
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <div>
            {current?.enabled && (
              <button
                type="button"
                onClick={() => {
                  onSave(null);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Apply Watermark
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
