export interface OptimizedLogoResult {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  outputBytes: number;
  format: 'webp' | 'png' | 'jpeg';
  savedPercent: number;
}

const MAX_LOGO_WIDTH = 400;
const MAX_LOGO_HEIGHT = 160;
const TARGET_LOGO_BYTES = 110 * 1024;
const HARD_MAX_DATA_URL_LEN = 460_000;

function approxBytesFromDataUrl(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return dataUrl.length;
  const b64Len = dataUrl.length - comma - 1;
  return Math.max(0, Math.round((b64Len * 3) / 4));
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, width, height).data;
    const step = Math.max(1, Math.floor((width * height) / 4000)) * 4;
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Trim excess fully-transparent padding around logos so they fit crisply
 * inside the header without looking tiny.
 */
function trimTransparentPadding(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  if (w < 4 || h < 4) return canvas;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (d[rowOffset + x * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    // Empty image or already tightly cropped
    if (maxX < minX || maxY < minY) return canvas;
    const pad = 2;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
    const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);
    if (sw >= w - 4 && sh >= h - 4) return canvas;

    const trimmed = document.createElement('canvas');
    trimmed.width = sw;
    trimmed.height = sh;
    const tctx = trimmed.getContext('2d');
    if (!tctx) return canvas;
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return trimmed;
  } catch {
    return canvas;
  }
}

function drawProgressiveSource(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  let curW = Math.max(1, srcW);
  let curH = Math.max(1, srcH);

  // Guard extreme source dimensions (e.g. 12000px images) in an initial safe pass
  const maxIntermediate = Math.max(targetW * 4, targetH * 4, 1600);
  if (curW > maxIntermediate || curH > maxIntermediate) {
    const capScale = Math.min(maxIntermediate / curW, maxIntermediate / curH);
    curW = Math.max(targetW, Math.round(curW * capScale));
    curH = Math.max(targetH, Math.round(curH * capScale));
  }

  let curCanvas = document.createElement('canvas');
  curCanvas.width = curW;
  curCanvas.height = curH;
  const initCtx = curCanvas.getContext('2d');
  if (initCtx) {
    initCtx.imageSmoothingEnabled = true;
    initCtx.imageSmoothingQuality = 'high';
    initCtx.drawImage(source, 0, 0, srcW, srcH, 0, 0, curW, curH);
  }

  // Step down by at most 50% per pass for sharp edges on downscaled logos
  while (curW * 0.5 > targetW && curH * 0.5 > targetH) {
    const nextW = Math.max(targetW, Math.round(curW * 0.5));
    const nextH = Math.max(targetH, Math.round(curH * 0.5));
    const next = document.createElement('canvas');
    next.width = nextW;
    next.height = nextH;
    const nctx = next.getContext('2d');
    if (nctx) {
      nctx.imageSmoothingEnabled = true;
      nctx.imageSmoothingQuality = 'high';
      nctx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
    }
    curCanvas = next;
    curW = nextW;
    curH = nextH;
  }

  if (curW !== targetW || curH !== targetH) {
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = targetW;
    finalCanvas.height = targetH;
    const fctx = finalCanvas.getContext('2d');
    if (fctx) {
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, targetW, targetH);
    }
    return finalCanvas;
  }

  return curCanvas;
}

function encodeCanvasBest(
  canvas: HTMLCanvasElement,
  transparent: boolean,
  targetBytes: number
): { dataUrl: string; format: 'webp' | 'png' | 'jpeg' } {
  const candidates: { dataUrl: string; format: 'webp' | 'png' | 'jpeg' }[] = [];

  // Prefer high-quality WebP (supports transparency and great compression)
  const webpQualities = [0.9, 0.84, 0.78, 0.72, 0.62, 0.52];
  for (const q of webpQualities) {
    const url = canvas.toDataURL('image/webp', q);
    if (!url.startsWith('data:image/webp')) break;
    if (url.length <= HARD_MAX_DATA_URL_LEN) {
      if (approxBytesFromDataUrl(url) <= targetBytes || q === 0.52) {
        candidates.push({ dataUrl: url, format: 'webp' });
        break;
      }
    }
  }

  if (transparent) {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= HARD_MAX_DATA_URL_LEN) {
      candidates.push({ dataUrl: pngUrl, format: 'png' });
    }
  }

  // Always consider JPEG fallback for non-transparent images or oversized files
  if (!transparent || candidates.length === 0) {
    const jpgCanvas = transparent ? flattenOntoWhite(canvas) : canvas;
    for (const q of [0.88, 0.82, 0.74, 0.66, 0.55]) {
      const jpgUrl = jpgCanvas.toDataURL('image/jpeg', q);
      if (jpgUrl.length <= HARD_MAX_DATA_URL_LEN) {
        if (approxBytesFromDataUrl(jpgUrl) <= targetBytes || q === 0.55) {
          candidates.push({ dataUrl: jpgUrl, format: 'jpeg' });
          break;
        }
      }
    }
  }

  if (candidates.length === 0) {
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.5), format: 'jpeg' };
  }

  candidates.sort((a, b) => a.dataUrl.length - b.dataUrl.length);
  return candidates[0];
}

function flattenOntoWhite(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(src, 0, 0);
  }
  return c;
}

async function decodeImageFile(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode this image file.'));
      el.src = objectUrl;
    });
    const w = img.naturalWidth || img.width || 400;
    const h = img.naturalHeight || img.height || 400;
    return {
      source: img,
      width: w,
      height: h,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Automatically accepts ANY image file size & format, trims excess transparent
 * margins (for logos), resizes crisply to fit, and compresses to optimal quality.
 */
export async function optimizeLogoFile(
  file: File,
  opts?: {
    maxWidth?: number;
    maxHeight?: number;
    targetBytes?: number;
    trimPadding?: boolean;
  }
): Promise<OptimizedLogoResult> {
  const maxW = opts?.maxWidth ?? MAX_LOGO_WIDTH;
  const maxH = opts?.maxHeight ?? MAX_LOGO_HEIGHT;
  const targetBytes = opts?.targetBytes ?? TARGET_LOGO_BYTES;
  const shouldTrim = opts?.trimPadding !== false;

  const decoded = await decodeImageFile(file);
  try {
    const natW = Math.max(1, decoded.width);
    const natH = Math.max(1, decoded.height);

    // First draw at reasonable working size (so trimming transparent padding is fast even for huge files)
    const workMaxW = shouldTrim ? Math.max(maxW * 2, 800) : maxW;
    const workMaxH = shouldTrim ? Math.max(maxH * 2, 400) : maxH;
    const workScale = Math.min(1, workMaxW / natW, workMaxH / natH);
    const workW = Math.max(1, Math.round(natW * workScale));
    const workH = Math.max(1, Math.round(natH * workScale));

    let baseCanvas = drawProgressiveSource(decoded.source, natW, natH, workW, workH);
    const baseCtx = baseCanvas.getContext('2d');
    const transparent = baseCtx ? hasTransparency(baseCtx, baseCanvas.width, baseCanvas.height) : true;

    if (shouldTrim && transparent) {
      baseCanvas = trimTransparentPadding(baseCanvas);
    }

    const srcW = baseCanvas.width;
    const srcH = baseCanvas.height;
    let fitScale = Math.min(1, maxW / srcW, maxH / srcH);
    let targetW = Math.max(1, Math.round(srcW * fitScale));
    let targetH = Math.max(1, Math.round(srcH * fitScale));

    let canvas = drawProgressiveSource(baseCanvas, srcW, srcH, targetW, targetH);
    let encoded = encodeCanvasBest(canvas, transparent, targetBytes);

    // Keep reducing gently until guaranteed under the server's safe URL cap
    while (encoded.dataUrl.length > HARD_MAX_DATA_URL_LEN && Math.max(targetW, targetH) > 96) {
      fitScale *= 0.8;
      targetW = Math.max(1, Math.round(srcW * fitScale));
      targetH = Math.max(1, Math.round(srcH * fitScale));
      canvas = drawProgressiveSource(baseCanvas, srcW, srcH, targetW, targetH);
      encoded = encodeCanvasBest(canvas, transparent, targetBytes);
    }

    const outputBytes = approxBytesFromDataUrl(encoded.dataUrl);
    const savedPercent =
      file.size > 0 && outputBytes < file.size
        ? Math.round(((file.size - outputBytes) / file.size) * 100)
        : 0;

    return {
      dataUrl: encoded.dataUrl,
      width: targetW,
      height: targetH,
      originalBytes: file.size,
      outputBytes,
      format: encoded.format,
      savedPercent,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function optimizeFaviconFile(file: File): Promise<string> {
  const decoded = await decodeImageFile(file);
  try {
    const size = 128;
    const natW = Math.max(1, decoded.width);
    const natH = Math.max(1, decoded.height);
    const scale = Math.min(size / natW, size / natH);
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const fitted = drawProgressiveSource(decoded.source, natW, natH, w, h);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(fitted, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
    }
    return canvas.toDataURL('image/png');
  } finally {
    decoded.cleanup();
  }
}
