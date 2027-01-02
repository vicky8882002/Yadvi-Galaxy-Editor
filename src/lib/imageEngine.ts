import JSZip from 'jszip';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

export type ResizeUnit = 'px' | 'cm' | 'in' | 'mm' | '%';

export type ImageOutputFormat =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/svg+xml'
  | 'image/bmp'
  | 'image/gif'
  | 'image/x-icon'
  | 'image/tiff'
  | 'image/avif';

export interface ImageOutputFormatMeta {
  mime: ImageOutputFormat;
  label: string;
  ext: string;
  shortDesc: string;
  supportsQuality: boolean;
}

function isCanvasMimeSupported(mime: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    return c.toDataURL(mime).startsWith(`data:${mime}`);
  } catch {
    return false;
  }
}

const BASE_IMAGE_OUTPUT_FORMATS: ImageOutputFormatMeta[] = [
  { mime: 'image/png', label: 'PNG', ext: 'png', shortDesc: 'Lossless', supportsQuality: false },
  { mime: 'image/jpeg', label: 'JPG', ext: 'jpg', shortDesc: 'Compact', supportsQuality: true },
  { mime: 'image/webp', label: 'WEBP', ext: 'webp', shortDesc: 'Modern', supportsQuality: true },
  { mime: 'image/svg+xml', label: 'SVG', ext: 'svg', shortDesc: 'Vector wrap', supportsQuality: false },
  { mime: 'image/bmp', label: 'BMP', ext: 'bmp', shortDesc: 'Bitmap', supportsQuality: false },
  { mime: 'image/gif', label: 'GIF', ext: 'gif', shortDesc: '256-color', supportsQuality: false },
  { mime: 'image/x-icon', label: 'ICO', ext: 'ico', shortDesc: 'Icon', supportsQuality: false },
  { mime: 'image/tiff', label: 'TIFF', ext: 'tiff', shortDesc: 'Archival', supportsQuality: false },
];

export const IMAGE_OUTPUT_FORMATS: ImageOutputFormatMeta[] = isCanvasMimeSupported('image/avif')
  ? [
      ...BASE_IMAGE_OUTPUT_FORMATS,
      { mime: 'image/avif', label: 'AVIF', ext: 'avif', shortDesc: 'Next-gen', supportsQuality: true },
    ]
  : BASE_IMAGE_OUTPUT_FORMATS;

export function getImageFormatMeta(mime: ImageOutputFormat): ImageOutputFormatMeta {
  return (
    IMAGE_OUTPUT_FORMATS.find((f) => f.mime === mime) ||
    BASE_IMAGE_OUTPUT_FORMATS.find((f) => f.mime === mime) ||
    BASE_IMAGE_OUTPUT_FORMATS[0]
  );
}

export interface BgRemovalOptions {
  mode: 'auto-border' | 'global-color' | 'smart-light';
  tolerance: number; // 0..100
  feather: number; // 0..10
  defringe: boolean;
  targetHex: string;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [245, 245, 245];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // Balanced RGB RMS distance (keeps blue channel fully sensitive for cool vs warm whites)
  const rms = Math.sqrt((dr * dr + dg * dg + db * db) / 3);
  // Chromaticity / tint difference distinguishes cool gray studio BG from warm cream/white objects
  const dRG = Math.abs((r1 - g1) - (r2 - g2));
  const dGB = Math.abs((g1 - b1) - (g2 - b2));
  const dRB = Math.abs((r1 - b1) - (r2 - b2));
  const chroma = Math.max(dRG, dGB, dRB);
  return rms + chroma * 2.0;
}

export function safeUuid(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // insecure HTTP context fallback
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) throw new Error('Invalid image data URL.');
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  if (/;base64/i.test(header)) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

function isCrossOriginUrl(src: string): boolean {
  if (!/^https?:\/\//i.test(src)) return false;
  try {
    return new URL(src).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (isCrossOriginUrl(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image file. Please try uploading a PNG, JPG, or WEBP image.'));
    img.src = src;
  });
}

function medianChannel(values: number[]): number {
  if (values.length === 0) return 255;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

function sampleBorderAverage(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  const sample = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] > 20) {
      rs.push(data[idx]);
      gs.push(data[idx + 1]);
      bs.push(data[idx + 2]);
    }
  };

  const stepX = Math.max(1, Math.floor(w / 32));
  const stepY = Math.max(1, Math.floor(h / 32));

  for (let x = 0; x < w; x += stepX) {
    sample(x, 0);
    sample(x, Math.max(0, h - 1));
  }
  for (let y = 0; y < h; y += stepY) {
    sample(0, y);
    sample(Math.max(0, w - 1), y);
  }

  if (rs.length === 0) return [255, 255, 255];
  // Use median so an object touching part of the frame border never skews the background color
  return [medianChannel(rs), medianChannel(gs), medianChannel(bs)];
}

/**
 * Removes background pixels using real edge-connected flood fill, global color keying,
 * or luminance keying with smooth alpha feathering.
 */
export function applyBackgroundRemoval(
  img: HTMLImageElement,
  options: BgRemovalOptions,
  maxDim = 1800
): { dataUrl: string; canvas: HTMLCanvasElement; removedPercent: number; width: number; height: number } {
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (!w || !h) {
    throw new Error('This image has invalid dimensions (0px).');
  }
  if (Math.max(w, h) > maxDim) {
    const ratio = maxDim / Math.max(w, h);
    w = Math.max(1, Math.round(w * ratio));
    h = Math.max(1, Math.round(h * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context is not available in this browser.');
  }
  ctx.drawImage(img, 0, 0, w, h);

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, w, h);
  } catch {
    throw new Error('Browser blocked pixel access for this image. Please upload it directly from your device.');
  }
  const d = imageData.data;
  // Tight, chromaticity-aware threshold so light-colored objects (cream/white bottles, silver, skin)
  // are preserved instead of bleeding into neutral studio backgrounds.
  const tolDist = Math.max(3, options.tolerance * 1.15);
  const softBand = Math.max(2, options.feather * 2.2);
  const maxEdgeStep = Math.max(5, Math.min(26, options.tolerance * 1.25));

  let targetRgb: [number, number, number] = hexToRgb(options.targetHex);
  if (options.mode === 'auto-border') {
    targetRgb = sampleBorderAverage(d, w, h);
  }

  let removedCount = 0;

  if (options.mode === 'auto-border') {
    // Edge-stopping flood fill from all 4 image edges for clean object preservation
    const visited = new Uint8Array(w * h);
    const removedMask = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let qStart = 0;
    let qEnd = 0;

    const tryEnqueue = (x: number, y: number, prevIdx: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const pIdx = y * w + x;
      if (visited[pIdx]) return;
      const i = pIdx * 4;
      const dist = colorDistance(d[i], d[i + 1], d[i + 2], targetRgb[0], targetRgb[1], targetRgb[2]);
      if (dist > tolDist + softBand) return;

      // Stop walking across crisp object boundaries even when the object color is close to BG
      if (prevIdx >= 0) {
        const pi = prevIdx * 4;
        const step = colorDistance(d[i], d[i + 1], d[i + 2], d[pi], d[pi + 1], d[pi + 2]);
        if (step > maxEdgeStep) return;
      }

      visited[pIdx] = 1;
      queue[qEnd++] = pIdx;
    };

    for (let x = 0; x < w; x++) {
      tryEnqueue(x, 0, -1);
      tryEnqueue(x, h - 1, -1);
    }
    for (let y = 0; y < h; y++) {
      tryEnqueue(0, y, -1);
      tryEnqueue(w - 1, y, -1);
    }

    while (qStart < qEnd) {
      const pIdx = queue[qStart++];
      const i = pIdx * 4;
      const dist = colorDistance(d[i], d[i + 1], d[i + 2], targetRgb[0], targetRgb[1], targetRgb[2]);

      if (dist <= tolDist) {
        d[i + 3] = 0;
        removedMask[pIdx] = 1;
        removedCount += 1;
      } else {
        const t = (dist - tolDist) / softBand;
        d[i + 3] = Math.round(d[i + 3] * Math.max(0, Math.min(1, t)));
      }

      const x = pIdx % w;
      const y = (pIdx - x) / w;
      if (dist <= tolDist + softBand * 0.25) {
        tryEnqueue(x + 1, y, pIdx);
        tryEnqueue(x - 1, y, pIdx);
        tryEnqueue(x, y + 1, pIdx);
        tryEnqueue(x, y - 1, pIdx);
      }
    }

    // Remove isolated 1px JPEG compression dust specks surrounded by cleared background
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (removedMask[p]) continue;
        const removedNeighbors =
          removedMask[p - 1] + removedMask[p + 1] + removedMask[p - w] + removedMask[p + w];
        if (removedNeighbors >= 3) {
          const idx = p * 4;
          const dist = colorDistance(d[idx], d[idx + 1], d[idx + 2], targetRgb[0], targetRgb[1], targetRgb[2]);
          if (dist <= tolDist + softBand * 2.5) {
            d[idx + 3] = 0;
            removedMask[p] = 1;
            removedCount += 1;
          }
        }
      }
    }

    // Soften only the single-pixel outer silhouette touching removed background when feather > 0
    if (options.feather > 0) {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (removedMask[p]) continue;
          const idx = p * 4;
          if (d[idx + 3] === 0) continue;
          const touchesRemoved =
            removedMask[p - 1] || removedMask[p + 1] || removedMask[p - w] || removedMask[p + w];
          if (touchesRemoved) {
            const dist = colorDistance(d[idx], d[idx + 1], d[idx + 2], targetRgb[0], targetRgb[1], targetRgb[2]);
            if (dist <= tolDist + softBand * 1.6) {
              const t = (dist - tolDist) / Math.max(1, softBand * 1.6);
              d[idx + 3] = Math.min(d[idx + 3], Math.round(255 * Math.max(0.15, Math.min(1, t))));
            }
          }
        }
      }
    }
  } else if (options.mode === 'global-color') {
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      const dist = colorDistance(d[i], d[i + 1], d[i + 2], targetRgb[0], targetRgb[1], targetRgb[2]);
      if (dist <= tolDist) {
        d[i + 3] = 0;
        removedCount += 1;
      } else if (dist <= tolDist + softBand) {
        const t = (dist - tolDist) / softBand;
        d[i + 3] = Math.round(d[i + 3] * Math.max(0, Math.min(1, t)));
      }
    }
  } else {
    // smart-light mode: knock out white/bright near-neutral pixels
    const minLuma = Math.max(90, 255 - options.tolerance * 1.65);
    const maxSat = Math.max(12, options.tolerance * 0.65);
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (luma >= minLuma && sat <= maxSat) {
        d[i + 3] = 0;
        removedCount += 1;
      } else if (luma >= minLuma - softBand * 1.4 && sat <= maxSat + softBand * 0.8) {
        const factor = (minLuma - luma) / Math.max(1, softBand * 1.4);
        d[i + 3] = Math.round(d[i + 3] * Math.max(0, Math.min(1, factor)));
      }
    }
  }

  // Optional edge defringe (soften remaining fringe alpha around deleted pixels)
  if (options.defringe) {
    const copyA = new Uint8ClampedArray(w * h);
    for (let p = 0; p < w * h; p++) copyA[p] = d[p * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        const idx = p * 4;
        if (copyA[p] > 0) {
          const neighborsZero =
            (copyA[p - 1] === 0 ? 1 : 0) +
            (copyA[p + 1] === 0 ? 1 : 0) +
            (copyA[p - w] === 0 ? 1 : 0) +
            (copyA[p + w] === 0 ? 1 : 0);
          if (neighborsZero >= 2) {
            d[idx + 3] = Math.round(d[idx + 3] * 0.55);
          }
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    canvas,
    removedPercent: Math.round((removedCount / Math.max(1, w * h)) * 100),
    width: w,
    height: h,
  };
}

export function unitToPixels(value: number, unit: ResizeUnit, dpi: number, basePx: number): number {
  const safeDpi = Math.max(1, dpi);
  if (unit === 'px') return Math.max(1, Math.round(value));
  if (unit === 'in') return Math.max(1, Math.round(value * safeDpi));
  if (unit === 'cm') return Math.max(1, Math.round((value / 2.54) * safeDpi));
  if (unit === 'mm') return Math.max(1, Math.round((value / 25.4) * safeDpi));
  if (unit === '%') return Math.max(1, Math.round((value / 100) * basePx));
  return Math.max(1, Math.round(value));
}

export function pixelsToUnit(px: number, unit: ResizeUnit, dpi: number, basePx: number): number {
  const safeDpi = Math.max(1, dpi);
  if (unit === 'px') return Math.round(px);
  if (unit === 'in') return Number((px / safeDpi).toFixed(2));
  if (unit === 'cm') return Number(((px / safeDpi) * 2.54).toFixed(2));
  if (unit === 'mm') return Number(((px / safeDpi) * 25.4).toFixed(1));
  if (unit === '%') return Number(((px / Math.max(1, basePx)) * 100).toFixed(1));
  return Math.round(px);
}

function encodeCanvasToBmpBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.floor((24 * w + 31) / 32) * 4;
  const imageSize = rowSize * h;
  const buffer = new ArrayBuffer(54 + imageSize);
  const view = new DataView(buffer);

  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, 54 + imageSize, true);
  view.setUint32(10, 54, true);

  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, imageSize, true);

  let offset = 54;
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      view.setUint8(offset + x * 3, pixels[i + 2]);
      view.setUint8(offset + x * 3 + 1, pixels[i + 1]);
      view.setUint8(offset + x * 3 + 2, pixels[i]);
    }
    offset += rowSize;
  }
  return new Blob([buffer], { type: 'image/bmp' });
}

function encodeCanvasToGifBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  const { data } = ctx.getImageData(0, 0, w, h);
  const palette = quantize(data, 256);
  const index = applyPalette(data, palette);
  const gif = GIFEncoder();
  gif.writeFrame(index, w, h, { palette });
  gif.finish();
  return new Blob([new Uint8Array(gif.bytes())], { type: 'image/gif' });
}

async function encodeCanvasToIcoBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const srcW = Math.max(1, canvas.width);
  const srcH = Math.max(1, canvas.height);
  const scale = Math.min(1, 256 / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.min(256, Math.round(srcW * scale)));
  const targetH = Math.max(1, Math.min(256, Math.round(srcH * scale)));

  const icoCanvas = document.createElement('canvas');
  icoCanvas.width = targetW;
  icoCanvas.height = targetH;
  const ictx = icoCanvas.getContext('2d');
  if (!ictx) throw new Error('Canvas 2D context is not available.');
  ictx.imageSmoothingEnabled = true;
  ictx.imageSmoothingQuality = 'high';
  ictx.drawImage(canvas, 0, 0, targetW, targetH);

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    icoCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('ICO encoding failed'))), 'image/png');
  });
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  const out = new Uint8Array(6 + 16 + pngBytes.length);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);

  view.setUint8(6, targetW >= 256 ? 0 : targetW);
  view.setUint8(7, targetH >= 256 ? 0 : targetH);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, 22, true);
  out.set(pngBytes, 22);

  return new Blob([out], { type: 'image/x-icon' });
}

function encodeCanvasToSvgBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const pngUrl = canvas.toDataURL('image/png');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <image href="${pngUrl}" width="${w}" height="${h}" preserveAspectRatio="none" />\n</svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

function encodeCanvasToTiffBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  const pixels = ctx.getImageData(0, 0, w, h).data;

  const numEntries = 11;
  const ifdOffset = 8;
  const ifdSize = 2 + numEntries * 12 + 4;
  const bitsOffset = ifdOffset + ifdSize;
  const pixelOffset = bitsOffset + 8;
  const pixelBytes = w * h * 4;
  const out = new Uint8Array(pixelOffset + pixelBytes);
  const view = new DataView(out.buffer);

  // Little-endian TIFF header ("II", 42, IFD @ 8)
  view.setUint8(0, 0x49);
  view.setUint8(1, 0x49);
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);
  view.setUint16(ifdOffset, numEntries, true);

  const writeTag = (
    idx: number,
    tag: number,
    type: number,
    count: number,
    valueOrOffset: number
  ) => {
    const off = ifdOffset + 2 + idx * 12;
    view.setUint16(off, tag, true);
    view.setUint16(off + 2, type, true);
    view.setUint32(off + 4, count, true);
    if (type === 3 && count === 1) {
      view.setUint16(off + 8, valueOrOffset, true);
      view.setUint16(off + 10, 0, true);
    } else {
      view.setUint32(off + 8, valueOrOffset, true);
    }
  };

  writeTag(0, 256, 4, 1, w); // ImageWidth
  writeTag(1, 257, 4, 1, h); // ImageLength
  writeTag(2, 258, 3, 4, bitsOffset); // BitsPerSample -> [8,8,8,8]
  writeTag(3, 259, 3, 1, 1); // Compression = None
  writeTag(4, 262, 3, 1, 2); // PhotometricInterpretation = RGB
  writeTag(5, 273, 4, 1, pixelOffset); // StripOffsets
  writeTag(6, 277, 3, 1, 4); // SamplesPerPixel = 4 (RGBA)
  writeTag(7, 278, 4, 1, h); // RowsPerStrip
  writeTag(8, 279, 4, 1, pixelBytes); // StripByteCounts
  writeTag(9, 284, 3, 1, 1); // PlanarConfiguration = Chunky
  writeTag(10, 338, 3, 1, 2); // ExtraSamples = Unassociated Alpha
  view.setUint32(ifdOffset + 2 + numEntries * 12, 0, true); // Next IFD = 0

  for (let i = 0; i < 4; i++) {
    view.setUint16(bitsOffset + i * 2, 8, true);
  }
  out.set(pixels, pixelOffset);
  return new Blob([out], { type: 'image/tiff' });
}

export async function encodeCanvasToImageBlob(
  canvas: HTMLCanvasElement,
  format: ImageOutputFormat,
  quality = 0.92
): Promise<Blob> {
  if (format === 'image/svg+xml') return encodeCanvasToSvgBlob(canvas);
  if (format === 'image/bmp') return encodeCanvasToBmpBlob(canvas);
  if (format === 'image/gif') return encodeCanvasToGifBlob(canvas);
  if (format === 'image/x-icon') return await encodeCanvasToIcoBlob(canvas);
  if (format === 'image/tiff') return encodeCanvasToTiffBlob(canvas);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
      format,
      quality
    );
  });
}

export async function resizeImageToBlob(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  format: ImageOutputFormat,
  quality: number
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  const w = Math.max(1, Math.min(10000, Math.round(targetW)));
  const h = Math.max(1, Math.min(10000, Math.round(targetH)));
  const flattenWhite =
    format === 'image/jpeg' || format === 'image/bmp' || format === 'image/gif';

  const canvas = drawSteppedCanvas(img, w, h, flattenWhite);
  const blob = await encodeCanvasToImageBlob(canvas, format, quality);

  return {
    blob,
    dataUrl: await blobToDataUrl(blob),
    width: w,
    height: h,
  };
}

export type TargetKbFormat = 'auto' | 'image/webp' | 'image/jpeg';

export interface TargetKbOptions {
  targetKb: number;
  targetW?: number;
  targetH?: number;
  format: TargetKbFormat;
  allowDimensionFallback?: boolean;
  maxQuality?: number;
  minQuality?: number;
}

export interface TargetKbResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  qualityUsed: number;
  formatUsed: 'image/webp' | 'image/jpeg';
  hitTarget: boolean;
  resizedFallback: boolean;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read encoded image.'));
    reader.readAsDataURL(blob);
  });
}

function drawSteppedCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  fillWhite: boolean
): HTMLCanvasElement {
  const w = Math.max(1, Math.min(10000, Math.round(targetW)));
  const h = Math.max(1, Math.min(10000, Math.round(targetH)));
  const srcW = img.naturalWidth || img.width || w;
  const srcH = img.naturalHeight || img.height || h;

  let currentSource: HTMLImageElement | HTMLCanvasElement = img;
  let cw = srcW;
  let ch = srcH;

  // Multi-pass 2× stepped downscaling prevents aliasing and keeps fine detail crisp
  while (cw * 0.5 > w && ch * 0.5 > h) {
    cw = Math.max(w, Math.round(cw * 0.5));
    ch = Math.max(h, Math.round(ch * 0.5));
    const step = document.createElement('canvas');
    step.width = cw;
    step.height = ch;
    const sctx = step.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(currentSource, 0, 0, cw, ch);
    currentSource = step;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (fillWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(currentSource, 0, 0, w, h);
  return canvas;
}

function canvasToBlobAsync(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Compression failed'))),
      mime,
      quality
    );
  });
}

async function binarySearchQuality(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  targetBytes: number,
  minQuality: number,
  maxQuality: number
): Promise<{ blob: Blob; quality: number; formatUsed: 'image/webp' | 'image/jpeg'; hit: boolean }> {
  const highBlob = await canvasToBlobAsync(canvas, mime, maxQuality);
  const actualMime: 'image/webp' | 'image/jpeg' =
    highBlob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

  if (highBlob.size <= targetBytes) {
    return { blob: highBlob, quality: maxQuality, formatUsed: actualMime, hit: true };
  }

  const lowBlob = await canvasToBlobAsync(canvas, actualMime, minQuality);
  if (lowBlob.size > targetBytes) {
    return { blob: lowBlob, quality: minQuality, formatUsed: actualMime, hit: false };
  }

  let lo = minQuality;
  let hi = maxQuality;
  let bestBlob = lowBlob;
  let bestQ = minQuality;

  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    const blob = await canvasToBlobAsync(canvas, actualMime, mid);
    if (blob.size <= targetBytes) {
      bestBlob = blob;
      bestQ = mid;
      lo = mid;
    } else {
      hi = mid;
    }
    if (hi - lo < 0.015) break;
  }

  return { blob: bestBlob, quality: Number(bestQ.toFixed(2)), formatUsed: actualMime, hit: true };
}

/**
 * Compresses an image to fit under targetKb with the highest possible visual quality
 * using stepped high-quality downscaling and binary-search quality optimization.
 */
export async function compressImageToTargetKb(
  img: HTMLImageElement,
  options: TargetKbOptions
): Promise<TargetKbResult> {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const baseW = Math.max(1, Math.min(10000, Math.round(options.targetW ?? srcW)));
  const baseH = Math.max(1, Math.min(10000, Math.round(options.targetH ?? srcH)));
  const targetBytes = Math.max(4 * 1024, Math.round(Math.max(5, options.targetKb) * 1024));
  const maxQ = options.maxQuality ?? 0.96;
  const minQ = options.minQuality ?? (options.allowDimensionFallback ? 0.58 : 0.16);

  const tryEncode = async (
    w: number,
    h: number,
    qMin: number
  ): Promise<{ blob: Blob; quality: number; formatUsed: 'image/webp' | 'image/jpeg'; hit: boolean }> => {
    if (options.format === 'auto') {
      const webpCanvas = drawSteppedCanvas(img, w, h, false);
      const webpRes = await binarySearchQuality(webpCanvas, 'image/webp', targetBytes, qMin, maxQ);
      // If WebP already hits at high quality (>=0.82), return it immediately for speed
      if (webpRes.hit && webpRes.quality >= 0.82) {
        return webpRes;
      }
      const jpgCanvas = drawSteppedCanvas(img, w, h, true);
      const jpgRes = await binarySearchQuality(jpgCanvas, 'image/jpeg', targetBytes, qMin, maxQ);
      if (webpRes.hit && !jpgRes.hit) return webpRes;
      if (jpgRes.hit && !webpRes.hit) return jpgRes;
      if (webpRes.hit && jpgRes.hit) {
        return webpRes.quality >= jpgRes.quality ? webpRes : jpgRes;
      }
      return webpRes.blob.size <= jpgRes.blob.size ? webpRes : jpgRes;
    }

    const canvas = drawSteppedCanvas(img, w, h, options.format === 'image/jpeg');
    return await binarySearchQuality(canvas, options.format, targetBytes, qMin, maxQ);
  };

  // Pass 1: try exact dimensions (preserving crispness)
  let best = await tryEncode(baseW, baseH, minQ);
  if (best.hit || !options.allowDimensionFallback) {
    // In dual mode if still over target, already searched down to minQ (0.16)
    return {
      blob: best.blob,
      dataUrl: await blobToDataUrl(best.blob),
      width: baseW,
      height: baseH,
      qualityUsed: best.quality,
      formatUsed: best.formatUsed,
      hitTarget: best.hit,
      resizedFallback: false,
    };
  }

  // Pass 2 (KB-only mode): try slightly lower quality (down to 0.42) before shrinking dimensions
  const lowerQ = await tryEncode(baseW, baseH, 0.42);
  if (lowerQ.hit) {
    return {
      blob: lowerQ.blob,
      dataUrl: await blobToDataUrl(lowerQ.blob),
      width: baseW,
      height: baseH,
      qualityUsed: lowerQ.quality,
      formatUsed: lowerQ.formatUsed,
      hitTarget: true,
      resizedFallback: false,
    };
  }

  // Pass 3 (KB-only fallback for very tight targets like 20 KB on huge photos):
  // gently downscale while keeping sharp encoding quality (>= 0.62)
  const scaleSteps = [0.9, 0.8, 0.72, 0.64, 0.56, 0.48, 0.4, 0.32, 0.25, 0.18];
  for (const s of scaleSteps) {
    const sw = Math.max(64, Math.round(baseW * s));
    const sh = Math.max(64, Math.round(baseH * s));
    if (sw === baseW && sh === baseH) continue;
    const candidate = await tryEncode(sw, sh, 0.62);
    best = candidate;
    if (candidate.hit) {
      return {
        blob: candidate.blob,
        dataUrl: await blobToDataUrl(candidate.blob),
        width: sw,
        height: sh,
        qualityUsed: candidate.quality,
        formatUsed: candidate.formatUsed,
        hitTarget: true,
        resizedFallback: true,
      };
    }
  }

  // Final pass at smallest reasonable scale + low quality
  const finalW = Math.max(64, Math.round(baseW * 0.18));
  const finalH = Math.max(64, Math.round(baseH * 0.18));
  const last = await tryEncode(finalW, finalH, 0.25);
  return {
    blob: last.blob,
    dataUrl: await blobToDataUrl(last.blob),
    width: finalW,
    height: finalH,
    qualityUsed: last.quality,
    formatUsed: last.formatUsed,
    hitTarget: last.hit,
    resizedFallback: true,
  };
}

export async function bundleFilesAsZip(entries: Array<{ name: string; blob: Blob }>): Promise<Blob> {
  const zip = new JSZip();
  for (const e of entries) {
    zip.file(e.name, e.blob);
  }
  return await zip.generateAsync({ type: 'blob' });
}
