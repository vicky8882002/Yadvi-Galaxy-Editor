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
const TARGET_MAX_BYTES = 110 * 1024;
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
    // Sample pixels efficiently across the image
    const step = Math.max(1, Math.floor((width * height) / 4000)) * 4;
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function drawProgressive(
  source: HTMLImageElement,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  let curW = source.naturalWidth;
  let curH = source.naturalHeight;

  let curCanvas = document.createElement('canvas');
  curCanvas.width = curW;
  curCanvas.height = curH;
  const initCtx = curCanvas.getContext('2d');
  if (initCtx) {
    initCtx.imageSmoothingEnabled = true;
    initCtx.imageSmoothingQuality = 'high';
    initCtx.drawImage(source, 0, 0, curW, curH);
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
  transparent: boolean
): { dataUrl: string; format: 'webp' | 'png' | 'jpeg' } {
  const candidates: { dataUrl: string; format: 'webp' | 'png' | 'jpeg' }[] = [];

  // Prefer high-quality WebP (supports transparency and great compression)
  const webpQualities = [0.9, 0.84, 0.78, 0.7];
  let webpSupported = true;
  for (const q of webpQualities) {
    const url = canvas.toDataURL('image/webp', q);
    if (!url.startsWith('data:image/webp')) {
      webpSupported = false;
      break;
    }
    if (url.length <= HARD_MAX_DATA_URL_LEN) {
      if (approxBytesFromDataUrl(url) <= TARGET_MAX_BYTES || q === 0.7) {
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
  } else {
    for (const q of [0.88, 0.82, 0.75]) {
      const jpgUrl = canvas.toDataURL('image/jpeg', q);
      if (jpgUrl.length <= HARD_MAX_DATA_URL_LEN) {
        if (approxBytesFromDataUrl(jpgUrl) <= TARGET_MAX_BYTES || q === 0.75) {
          candidates.push({ dataUrl: jpgUrl, format: 'jpeg' });
          break;
        }
      }
    }
  }

  if (candidates.length === 0) {
    // Fallback: WebP or PNG even if slightly larger, handled by caller scaling down if needed
    const fallback = webpSupported
      ? { dataUrl: canvas.toDataURL('image/webp', 0.65), format: 'webp' as const }
      : { dataUrl: canvas.toDataURL('image/png'), format: 'png' as const };
    return fallback;
  }

  // Pick the smallest high-quality candidate
  candidates.sort((a, b) => a.dataUrl.length - b.dataUrl.length);
  return candidates[0];
}

export function loadImageFromDataUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image file.'));
    img.src = src;
  });
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export async function optimizeLogoFile(
  file: File,
  opts?: { maxWidth?: number; maxHeight?: number }
): Promise<OptimizedLogoResult> {
  const maxW = opts?.maxWidth ?? MAX_LOGO_WIDTH;
  const maxH = opts?.maxHeight ?? MAX_LOGO_HEIGHT;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image data.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageFromDataUrl(rawDataUrl);
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);

  let scale = Math.min(1, maxW / natW, maxH / natH);
  let targetW = Math.max(1, Math.round(natW * scale));
  let targetH = Math.max(1, Math.round(natH * scale));

  let canvas = drawProgressive(img, targetW, targetH);
  const ctx = canvas.getContext('2d');
  const transparent = ctx ? hasTransparency(ctx, targetW, targetH) : true;
  let encoded = encodeCanvasBest(canvas, transparent);

  // Safety pass: if still over hard server data URL limit, reduce dimensions gradually
  while (encoded.dataUrl.length > HARD_MAX_DATA_URL_LEN && Math.max(targetW, targetH) > 120) {
    scale *= 0.8;
    targetW = Math.max(1, Math.round(natW * scale));
    targetH = Math.max(1, Math.round(natH * scale));
    canvas = drawProgressive(img, targetW, targetH);
    encoded = encodeCanvasBest(canvas, transparent);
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
}
