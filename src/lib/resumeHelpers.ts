import type { ResumePhotoShape } from '../types/resume';

/**
 * Normalizes a user-supplied URL, email, or phone into a safe clickable href.
 * Strictly blocks dangerous protocols (javascript:, data:, vbscript:, file:).
 */
export function normalizeSafeHref(
  raw: string,
  kind: 'url' | 'email' | 'phone' = 'url'
): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;

  if (kind === 'email') {
    const clean = val.replace(/^mailto:/i, '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return null;
    return `mailto:${clean}`;
  }

  if (kind === 'phone') {
    const digits = val.replace(/[^\d+]/g, '');
    if (digits.length < 5) return null;
    return `tel:${digits}`;
  }

  const lower = val.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }

  if (/^https?:\/\//i.test(val) || /^mailto:/i.test(val) || /^tel:/i.test(val)) {
    return val;
  }

  // Accept domain-like paths such as "linkedin.com/in/name" or "github.com/user"
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(val)) {
    return `https://${val}`;
  }

  return null;
}

export function formatLinkLabel(raw: string): string {
  const val = String(raw || '').trim();
  return val.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

export function getPhotoDimensions(
  shape: ResumePhotoShape = 'circle',
  baseSizePx = 78
): { width: number; height: number } {
  const s = Math.max(52, Math.min(132, Math.round(baseSizePx || 78)));
  if (shape === 'portrait') {
    return { width: Math.round(s * 0.84), height: Math.round(s * 1.12) };
  }
  if (shape === 'oval') {
    return { width: Math.round(s * 0.86), height: Math.round(s * 1.08) };
  }
  if (shape === 'arch') {
    return { width: Math.round(s * 0.88), height: Math.round(s * 1.08) };
  }
  return { width: s, height: s };
}

export function getPhotoClipStyle(
  shape: ResumePhotoShape = 'circle'
): { borderRadius?: string; clipPath?: string; isFramed?: boolean } {
  switch (shape) {
    case 'circle':
      return { borderRadius: '9999px' };
    case 'oval':
      return { borderRadius: '50% / 50%' };
    case 'rounded':
      return { borderRadius: '14px' };
    case 'square':
      return { borderRadius: '2px' };
    case 'portrait':
      return { borderRadius: '8px' };
    case 'arch':
      return { borderRadius: '9999px 9999px 8px 8px' };
    case 'hexagon':
      return { clipPath: 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)' };
    case 'framed':
      return { borderRadius: '4px', isFramed: true };
    default:
      return { borderRadius: '9999px' };
  }
}

export function compressPhotoToDataUrl(file: File, maxDim = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  shape: ResumePhotoShape,
  w: number,
  h: number,
  pad: number
) {
  const x = pad;
  const y = pad;
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  ctx.beginPath();

  if (shape === 'circle' || shape === 'oval') {
    ctx.ellipse(x + iw / 2, y + ih / 2, iw / 2, ih / 2, 0, 0, Math.PI * 2);
  } else if (shape === 'hexagon') {
    ctx.moveTo(x + iw * 0.5, y);
    ctx.lineTo(x + iw * 0.95, y + ih * 0.25);
    ctx.lineTo(x + iw * 0.95, y + ih * 0.75);
    ctx.lineTo(x + iw * 0.5, y + ih);
    ctx.lineTo(x + iw * 0.05, y + ih * 0.75);
    ctx.lineTo(x + iw * 0.05, y + ih * 0.25);
    ctx.closePath();
  } else if (shape === 'arch') {
    const r = iw / 2;
    const br = Math.min(iw * 0.08, 20);
    ctx.moveTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0, false);
    ctx.lineTo(x + iw, y + ih - br);
    ctx.quadraticCurveTo(x + iw, y + ih, x + iw - br, y + ih);
    ctx.lineTo(x + br, y + ih);
    ctx.quadraticCurveTo(x, y + ih, x, y + ih - br);
    ctx.closePath();
  } else if (shape === 'rounded' || shape === 'portrait') {
    const r = shape === 'rounded' ? Math.min(iw, ih) * 0.18 : Math.min(iw, ih) * 0.09;
    ctx.roundRect(x, y, iw, ih, r);
  } else {
    ctx.rect(x, y, iw, ih);
  }
}

/**
 * Renders the user's photo into a crisp transparent PNG masked to the exact chosen shape
 * (circle, rounded, portrait, oval, arch, hexagon, framed, square) so PDF and DOCX exports
 * match the live canvas preview pixel-for-pixel.
 */
export async function renderMaskedPhotoBytes(
  dataUrl: string,
  shape: ResumePhotoShape = 'circle',
  widthPx = 78,
  heightPx = 78,
  focusY = 25,
  borderColor = '#CBD5E1'
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (!dataUrl || typeof document === 'undefined') return null;

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = dataUrl;
  });
  if (!img || img.naturalWidth === 0 || img.naturalHeight === 0) return null;

  const scale = 3; // crisp ~300 DPI raster
  const w = Math.max(120, Math.round(widthPx * scale));
  const h = Math.max(120, Math.round(heightPx * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isFramed = shape === 'framed';
  const pad = isFramed ? Math.round(w * 0.06) : Math.round(w * 0.015);

  if (isFramed) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = borderColor || '#94A3B8';
    ctx.lineWidth = Math.max(2, scale * 1.1);
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }

  ctx.save();
  traceShapePath(ctx, shape, w, h, pad);
  ctx.clip();

  // object-fit: cover with vertical focusY %
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = iw / ih;
  let drawW = iw;
  let drawH = ih;
  let drawX = pad;
  let drawY = pad;
  if (srcRatio > dstRatio) {
    drawW = ih * srcRatio;
    drawX = pad - (drawW - iw) / 2;
  } else {
    drawH = iw / srcRatio;
    const pct = Math.max(0, Math.min(100, focusY)) / 100;
    drawY = pad - (drawH - ih) * pct;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();

  if (!isFramed && shape !== 'hexagon') {
    ctx.save();
    traceShapePath(ctx, shape, w, h, pad);
    ctx.strokeStyle = borderColor || '#CBD5E1';
    ctx.lineWidth = Math.max(2, scale * 0.9);
    ctx.stroke();
    ctx.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  const buf = await blob.arrayBuffer();
  return { bytes: new Uint8Array(buf), width: w, height: h };
}
