import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import { loadGoogleFont } from '../data/googleFonts';
import { matchDocumentFont } from './fontDetect';
import { getPdfIconById } from '../data/pdfIcons';
import {
  activateBundledPdfWorker,
  ensurePdfWorker,
  isPdfWorkerLoadError,
  PDF_WORKER_URL,
} from './pdfWorkerSetup';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
}

/**
 * Strips any accidental leading junk bytes before the %PDF- header (common in some downloaded PDFs).
 */
export function normalizePdfHeaderBytes(pdfBytes: Uint8Array): Uint8Array {
  if (!pdfBytes || pdfBytes.length === 0) {
    throw new Error('This PDF file is empty. Please upload a valid PDF file.');
  }
  const scanLen = Math.min(pdfBytes.length, 1024);
  for (let i = 0; i <= scanLen - 5; i++) {
    if (
      pdfBytes[i] === 0x25 && // %
      pdfBytes[i + 1] === 0x50 && // P
      pdfBytes[i + 2] === 0x44 && // D
      pdfBytes[i + 3] === 0x46 && // F
      pdfBytes[i + 4] === 0x2d // -
    ) {
      return i === 0 ? pdfBytes : pdfBytes.slice(i);
    }
  }
  return pdfBytes;
}

function hasPdfSignature(pdfBytes: Uint8Array): boolean {
  const scanLen = Math.min(pdfBytes.length, 1024);
  for (let i = 0; i <= scanLen - 5; i++) {
    if (
      pdfBytes[i] === 0x25 &&
      pdfBytes[i + 1] === 0x50 &&
      pdfBytes[i + 2] === 0x44 &&
      pdfBytes[i + 3] === 0x46 &&
      pdfBytes[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Loads a PDF into pdf-lib safely, handling leading junk bytes, non-standard xref tables, and encrypted flags.
 */
export async function loadPdfLibSafely(pdfBytes: Uint8Array): Promise<PDFDocument> {
  const normalized = normalizePdfHeaderBytes(pdfBytes);
  try {
    return await PDFDocument.load(normalized.slice(), {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
    });
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (/password|encrypt/i.test(msg)) {
      throw new Error('This PDF is password-protected. Unlock it first before converting or editing.');
    }
    if (!hasPdfSignature(normalized)) {
      throw new Error('This file does not appear to be a valid PDF document (missing %PDF- header).');
    }
    throw new Error('This PDF has a damaged structure or invalid Root reference. Please re-save it using "Print to PDF" and try again.');
  }
}

/**
 * Opens a PDF document via pdf.js with automatic pdf-lib xref / Root catalog repair fallback.
 * Fixes "Invalid Root reference." errors on PDFs with non-standard or slightly damaged trailers.
 */
export async function openPdfDocumentSafely(
  pdfBytes: Uint8Array,
  lib: typeof pdfjsLib = pdfjsLib
) {
  const normalized = normalizePdfHeaderBytes(pdfBytes);
  if (!hasPdfSignature(normalized)) {
    throw new Error('This file does not appear to be a valid PDF document (missing %PDF- header).');
  }

  await ensurePdfWorker(lib);

  try {
    return await lib.getDocument({
      data: normalized.slice(),
      stopAtErrors: false,
    }).promise;
  } catch (firstErr: any) {
    if (isPdfWorkerLoadError(firstErr)) {
      await activateBundledPdfWorker(lib);
      return await lib.getDocument({
        data: normalized.slice(),
        stopAtErrors: false,
      }).promise;
    }
    const firstMsg = String(firstErr?.message || firstErr || '');
    if (/password/i.test(firstMsg) && !/root reference/i.test(firstMsg)) {
      throw new Error('This PDF is password-protected. Unlock it first before converting or editing.');
    }
    // Attempt automatic xref & /Root catalog rebuild using pdf-lib
    try {
      const repairedDoc = await PDFDocument.load(normalized.slice(), {
        ignoreEncryption: true,
        throwOnInvalidObject: false,
      });
      const repairedBytes = await repairedDoc.save({ useObjectStreams: false });
      return await lib.getDocument({
        data: repairedBytes.slice(),
        stopAtErrors: false,
      }).promise;
    } catch {
      if (/root reference|invalid pdf|xref/i.test(firstMsg)) {
        throw new Error(
          'This PDF has a damaged xref/Root catalog ("Invalid Root reference"). Try opening it in Chrome/Edge, choosing Print → Save as PDF, and uploading the fresh copy.'
        );
      }
      throw firstErr;
    }
  }
}

export interface PdfPageInfo {
  id: string;
  sourceIndex: number | null; // null = blank added page
  rotation: number; // 0, 90, 180, 270
  widthPt: number;
  heightPt: number;
  previewUrl: string;
}

export type PdfElementType = 'text' | 'image' | 'rect' | 'circle' | 'line' | 'draw' | 'icon';

export interface PdfErasedRect {
  pageId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  coverBg: string;
}

export interface PdfWatermarkConfig {
  enabled: boolean;
  mode: 'text' | 'image';
  scope: 'all' | 'current';
  pageId?: string;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  imageSrc?: string;
  imageName?: string;
  imageScale: number; // 0.1..0.9 relative to page width
  opacity: number; // 0.05..0.95
  rotation: number; // degrees
  layout: 'center' | 'tiled' | 'top' | 'bottom';
}

export interface PdfOverlayElement {
  id: string;
  pageId: string;
  type: PdfElementType;
  // Normalized coordinates relative to page width/height (0..1)
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  flipX?: boolean;
  flipY?: boolean;
  // Original PDF text tracking (makes uploaded PDFs directly editable)
  isExistingPdfText?: boolean;
  origText?: string;
  origRect?: { x: number; y: number; width: number; height: number };
  coverBg?: string;
  modified?: boolean;
  // Text props
  text?: string;
  fontFamily?: string;
  fontSize?: number; // in PDF pt equivalent
  fontWeight?: '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  strikethrough?: boolean;
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  color?: string;
  bgColor?: string;
  borderColor?: string;
  borderWidth?: number;
  lineHeight?: number;
  letterSpacing?: number; // in em
  // Image props
  imageSrc?: string;
  imageName?: string;
  // Icon / Stamp props
  iconId?: string;
  iconColor?: string;
  stampLabel?: string;
  // Shape props
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
  // Draw props (normalized points 0..1 relative to page)
  points?: Array<{ x: number; y: number }>;
}

export async function renderPdfBytesToPreviews(
  pdfBytes: Uint8Array,
  renderScale = 1.6
): Promise<PdfPageInfo[]> {
  const pdf = await openPdfDocumentSafely(pdfBytes, pdfjsLib);
  const pages: PdfPageInfo[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas, background: '#ffffff' }).promise;
    }
    pages.push({
      id: `page-${i}-${crypto.randomUUID().slice(0, 8)}`,
      sourceIndex: i - 1,
      rotation: 0,
      widthPt: vp1.width,
      heightPt: vp1.height,
      previewUrl: canvas.toDataURL('image/png'),
    });
  }

  return pages;
}

export async function renderPdfToImages(
  pdfBytes: Uint8Array,
  dpi = 150,
  format: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
  quality = 0.92
): Promise<Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }>> {
  const scale = dpi / 72;
  const pdf = await openPdfDocumentSafely(pdfBytes, pdfjsLib);
  const out: Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }> = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas, background: '#ffffff' }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
        format,
        quality
      );
    });
    out.push({
      pageNumber: i,
      blob,
      dataUrl: canvas.toDataURL(format, quality),
      width: canvas.width,
      height: canvas.height,
    });
  }

  return out;
}

export async function extractPdfTextByPage(pdfBytes: Uint8Array): Promise<string[]> {
  const pdf = await openPdfDocumentSafely(pdfBytes, pdfjsLib);
  const result: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines = new Map<number, Array<{ x: number; w: number; str: string }>>();

    for (const item of content.items as any[]) {
      if (typeof item.str !== 'string' || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 3.5) * 3.5;
      const x = item.transform[4];
      const w = typeof item.width === 'number' ? item.width : 0;
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y)!.push({ x, w, str: item.str });
    }

    const sortedYs = Array.from(lines.keys()).sort((a, b) => b - a);
    const textLines = sortedYs.map((y) => {
      const parts = lines.get(y)!.sort((a, b) => a.x - b.x);
      let joined = '';
      let prevEnd: number | null = null;
      for (const part of parts) {
        if (prevEnd !== null && part.x - prevEnd > 1.8) joined += ' ';
        joined += part.str;
        prevEnd = part.x + part.w;
      }
      return joined.replace(/\s+/g, ' ').trim();
    });
    result.push(textLines.join('\n'));
  }

  return result;
}

/**
 * Converts a pdfjs color arg (hex string, numeric RGB tuple, etc.) to normalized #rrggbb.
 */
function normalizePdfColor(arg: unknown): string | null {
  if (typeof arg === 'string') {
    const s = arg.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s)) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    }
    const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(s);
    if (rgbMatch) {
      const r = Math.min(255, Math.max(0, Number(rgbMatch[1])));
      const g = Math.min(255, Math.max(0, Number(rgbMatch[2])));
      const b = Math.min(255, Math.max(0, Number(rgbMatch[3])));
      return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }
    return null;
  }
  if (Array.isArray(arg) && arg.length >= 3) {
    const maxVal = Math.max(Number(arg[0]) || 0, Number(arg[1]) || 0, Number(arg[2]) || 0);
    const scale = maxVal <= 1 ? 255 : 1;
    const r = Math.min(255, Math.max(0, Math.round((Number(arg[0]) || 0) * scale)));
    const g = Math.min(255, Math.max(0, Math.round((Number(arg[1]) || 0) * scale)));
    const b = Math.min(255, Math.max(0, Math.round((Number(arg[2]) || 0) * scale)));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const cr = Math.min(255, Math.max(0, Math.round(r)));
  const cg = Math.min(255, Math.max(0, Math.round(g)));
  const cb = Math.min(255, Math.max(0, Math.round(b)));
  return `#${cr.toString(16).padStart(2, '0')}${cg.toString(16).padStart(2, '0')}${cb.toString(16).padStart(2, '0')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec((hex || '').trim());
  if (!m) return [255, 255, 255];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function medianNum(values: number[]): number {
  if (!values.length) return 255;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function multiplyMatrices(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

interface ColorSpan {
  text: string;
  x: number;
  y: number;
  color: string;
}

/**
 * Walks PDF operator list to capture exact fill colors active for every text run.
 * Handles RGB, Gray, CMYK, ICCBased, save/restore stacks, CTM and text matrices.
 */
async function extractPageTextColorSpans(
  page: any,
  viewportTransform: number[]
): Promise<ColorSpan[]> {
  const spans: ColorSpan[] = [];
  try {
    const ops = await page.getOperatorList();
    if (!ops || !Array.isArray(ops.fnArray) || !Array.isArray(ops.argsArray)) return spans;

    const OPS = pdfjsLib.OPS;
    let ctm = [1, 0, 0, 1, 0, 0];
    let fillColor = '#000000';
    let textLeading = 0;
    let textMatrix = [1, 0, 0, 1, 0, 0];
    let textLineMatrix = [1, 0, 0, 1, 0, 0];
    const stack: Array<{ ctm: number[]; fillColor: string; textLeading: number }> = [];

    const decodeGlyphs = (arr: unknown): string => {
      if (!Array.isArray(arr)) return '';
      let out = '';
      for (const g of arr) {
        if (g && typeof g === 'object' && 'unicode' in g && typeof (g as any).unicode === 'string') {
          out += (g as any).unicode;
        }
      }
      return out;
    };

    const recordSpan = (rawText: string) => {
      const cleaned = rawText.replace(/\s+/g, ' ').trim();
      if (!cleaned) return;
      const combined = multiplyMatrices(viewportTransform, multiplyMatrices(ctm, textMatrix));
      spans.push({
        text: cleaned,
        x: combined[4],
        y: combined[5],
        color: fillColor,
      });
    };

    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];

      switch (fn) {
        case OPS.save:
          stack.push({ ctm: [...ctm], fillColor, textLeading });
          break;
        case OPS.restore: {
          const prev = stack.pop();
          if (prev) {
            ctm = prev.ctm;
            fillColor = prev.fillColor;
            textLeading = prev.textLeading;
          }
          break;
        }
        case OPS.transform:
          if (Array.isArray(args) && args.length >= 6) {
            ctm = multiplyMatrices(ctm, [
              Number(args[0]) || 0,
              Number(args[1]) || 0,
              Number(args[2]) || 0,
              Number(args[3]) || 0,
              Number(args[4]) || 0,
              Number(args[5]) || 0,
            ]);
          }
          break;
        case OPS.setFillRGBColor: {
          const parsed =
            normalizePdfColor(args?.[0]) ||
            (Array.isArray(args) && args.length >= 3 ? normalizePdfColor(args) : null);
          if (parsed) fillColor = parsed;
          break;
        }
        case OPS.setFillGray: {
          const g = Math.min(1, Math.max(0, Number(args?.[0]) || 0));
          const v = Math.round(g * 255);
          fillColor = rgbToHex(v, v, v);
          break;
        }
        case OPS.setFillCMYKColor: {
          if (Array.isArray(args) && args.length >= 4) {
            const c = Number(args[0]) || 0;
            const m = Number(args[1]) || 0;
            const y = Number(args[2]) || 0;
            const k = Number(args[3]) || 0;
            fillColor = rgbToHex(
              255 * (1 - c) * (1 - k),
              255 * (1 - m) * (1 - k),
              255 * (1 - y) * (1 - k)
            );
          }
          break;
        }
        case OPS.beginText:
          textMatrix = [1, 0, 0, 1, 0, 0];
          textLineMatrix = [1, 0, 0, 1, 0, 0];
          break;
        case OPS.endText:
          break;
        case OPS.setLeading:
          textLeading = Number(args?.[0]) || 0;
          break;
        case OPS.setTextMatrix: {
          const mat = Array.isArray(args?.[0]) || ArrayBuffer.isView(args?.[0])
            ? Array.from(args[0] as ArrayLike<number>)
            : Array.isArray(args) && args.length >= 6
              ? args
              : null;
          if (mat && mat.length >= 6) {
            textMatrix = [
              Number(mat[0]) || 0,
              Number(mat[1]) || 0,
              Number(mat[2]) || 0,
              Number(mat[3]) || 0,
              Number(mat[4]) || 0,
              Number(mat[5]) || 0,
            ];
            textLineMatrix = [...textMatrix];
          }
          break;
        }
        case OPS.moveText: {
          const tx = Number(args?.[0]) || 0;
          const ty = Number(args?.[1]) || 0;
          textLineMatrix = multiplyMatrices(textLineMatrix, [1, 0, 0, 1, tx, ty]);
          textMatrix = [...textLineMatrix];
          break;
        }
        case OPS.setLeadingMoveText: {
          const tx = Number(args?.[0]) || 0;
          const ty = Number(args?.[1]) || 0;
          textLeading = -ty;
          textLineMatrix = multiplyMatrices(textLineMatrix, [1, 0, 0, 1, tx, ty]);
          textMatrix = [...textLineMatrix];
          break;
        }
        case OPS.nextLine:
          textLineMatrix = multiplyMatrices(textLineMatrix, [1, 0, 0, 1, 0, -textLeading]);
          textMatrix = [...textLineMatrix];
          break;
        case OPS.showText:
        case OPS.showSpacedText: {
          const txt = decodeGlyphs(args?.[0]);
          recordSpan(txt);
          break;
        }
        case OPS.nextLineShowText: {
          textLineMatrix = multiplyMatrices(textLineMatrix, [1, 0, 0, 1, 0, -textLeading]);
          textMatrix = [...textLineMatrix];
          recordSpan(decodeGlyphs(args?.[0]));
          break;
        }
        case OPS.nextLineSetSpacingShowText: {
          textLineMatrix = multiplyMatrices(textLineMatrix, [1, 0, 0, 1, 0, -textLeading]);
          textMatrix = [...textLineMatrix];
          recordSpan(decodeGlyphs(args?.[2]));
          break;
        }
        default:
          break;
      }
    }
  } catch {
    // Fallback to rendered pixel sampling below
  }
  return spans;
}

/**
 * Samples the TRUE median background color around the outer perimeter ring of a text box
 * (24+ points along top, bottom, left, and right edges) so tinted headers, dark cards,
 * and colored banners match seamlessly instead of creating a white patch.
 */
function sampleBoxBackgroundColor(
  ctx: CanvasRenderingContext2D | null,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number
): string {
  if (!ctx || canvasW < 4 || canvasH < 4) return '#ffffff';
  const left = Math.max(0, Math.floor(x * canvasW));
  const right = Math.min(canvasW - 1, Math.ceil((x + w) * canvasW));
  const top = Math.max(0, Math.floor(y * canvasH));
  const bottom = Math.min(canvasH - 1, Math.ceil((y + h) * canvasH));

  const ringTop = Math.max(0, top - 2);
  const ringBottom = Math.min(canvasH - 1, bottom + 2);
  const ringLeft = Math.max(0, left - 2);
  const ringRight = Math.min(canvasW - 1, right + 2);

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const coords: Array<[number, number]> = [];

  const hSteps = 8;
  for (let i = 0; i <= hSteps; i++) {
    const px = Math.round(left + ((right - left) * i) / hSteps);
    coords.push([px, ringTop], [px, ringBottom]);
  }
  const vSteps = 4;
  for (let i = 1; i < vSteps; i++) {
    const py = Math.round(top + ((bottom - top) * i) / vSteps);
    coords.push([ringLeft, py], [ringRight, py]);
  }

  for (const [px, py] of coords) {
    try {
      const d = ctx.getImageData(px, py, 1, 1).data;
      if (d[3] < 20) continue;
      rs.push(d[0]);
      gs.push(d[1]);
      bs.push(d[2]);
    } catch {
      // ignore readback errors
    }
  }
  if (!rs.length) return '#ffffff';
  return rgbToHex(medianNum(rs), medianNum(gs), medianNum(bs));
}

/**
 * Pixel-contrast fallback: detects the strongest foreground glyph ink color inside a text box
 * relative to its background color (works for colored, gray, or white-on-dark PDF text).
 */
function sampleBoxForegroundColor(
  ctx: CanvasRenderingContext2D | null,
  canvasW: number,
  canvasH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  bgHex: string
): string | null {
  if (!ctx || canvasW < 4 || canvasH < 4) return null;
  const left = Math.max(0, Math.floor(x * canvasW));
  const top = Math.max(0, Math.floor(y * canvasH));
  const width = Math.min(canvasW - left, Math.max(2, Math.ceil(w * canvasW)));
  const height = Math.min(canvasH - top, Math.max(2, Math.ceil(h * canvasH)));

  let imgData: Uint8ClampedArray;
  try {
    imgData = ctx.getImageData(left, top, width, height).data;
  } catch {
    return null;
  }

  const [br, bg, bb] = hexToRgb(bgHex);
  const stride = Math.max(1, Math.floor(Math.sqrt((width * height) / 2400)));
  const candidates: Array<{ r: number; g: number; b: number; dist: number }> = [];

  for (let py = 0; py < height; py += stride) {
    for (let px = 0; px < width; px += stride) {
      const idx = (py * width + px) * 4;
      if (imgData[idx + 3] < 128) continue;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const dist = Math.hypot(r - br, g - bg, b - bb);
      if (dist > 28) {
        candidates.push({ r, g, b, dist });
      }
    }
  }

  if (candidates.length < 3) return null;
  candidates.sort((a, b) => b.dist - a.dist);
  // Keep top 30% highest-contrast pixels to exclude anti-aliased halo pixels blended with background
  const topSlice = candidates.slice(0, Math.max(3, Math.floor(candidates.length * 0.3)));
  return rgbToHex(
    medianNum(topSlice.map((p) => p.r)),
    medianNum(topSlice.map((p) => p.g)),
    medianNum(topSlice.map((p) => p.b))
  );
}

/**
 * Extracts real selectable text runs from an uploaded PDF into editable positioned overlay boxes,
 * preserving exact original font family, weight, italic, size, text color, and background match.
 * Lines remain visually untouched (transparent overlay) until edited, moved, styled, or deleted.
 */
export async function extractPdfEditableTextElements(
  pdfBytes: Uint8Array,
  pages: PdfPageInfo[]
): Promise<PdfOverlayElement[]> {
  const pdf = await openPdfDocumentSafely(pdfBytes, pdfjsLib);
  const elements: PdfOverlayElement[] = [];
  const fontsToLoad = new Set<string>();

  for (const pageInfo of pages) {
    if (pageInfo.sourceIndex === null || pageInfo.sourceIndex < 0) continue;
    const pageNum = pageInfo.sourceIndex + 1;
    if (pageNum > pdf.numPages) continue;

    const page = await pdf.getPage(pageNum);
    const vp = page.getViewport({ scale: 1 });
    const [content, colorSpans] = await Promise.all([
      page.getTextContent(),
      extractPageTextColorSpans(page, vp.transform),
    ]);
    const styles = (content.styles || {}) as Record<string, { fontFamily?: string }>;

    // Rendered preview canvas for exact median background matching & ink-color fallback
    let sampleCtx: CanvasRenderingContext2D | null = null;
    let sampleW = 0;
    let sampleH = 0;
    try {
      const img = await loadHtmlImage(pageInfo.previewUrl);
      const sc = document.createElement('canvas');
      sc.width = img.naturalWidth || 600;
      sc.height = img.naturalHeight || 800;
      sampleCtx = sc.getContext('2d', { willReadFrequently: true });
      if (sampleCtx) {
        sampleCtx.drawImage(img, 0, 0);
        sampleW = sc.width;
        sampleH = sc.height;
      }
    } catch {
      sampleCtx = null;
    }

    const findOpColorForRun = (runText: string, left: number, baselineY: number, fontSize: number): string | null => {
      if (!colorSpans.length) return null;
      const needle = runText.replace(/\s+/g, ' ').trim();
      let best: ColorSpan | null = null;
      let bestScore = Infinity;
      const yTol = Math.max(4, fontSize * 0.65);
      const xTol = Math.max(12, fontSize * 2.5);
      for (const sp of colorSpans) {
        const dy = Math.abs(sp.y - baselineY);
        if (dy > yTol) continue;
        const dx = Math.abs(sp.x - left);
        if (dx > xTol && !sp.text.includes(needle) && !needle.includes(sp.text)) continue;
        const textBonus =
          sp.text === needle ? -100 : sp.text.includes(needle) || needle.includes(sp.text) ? -40 : 0;
        const score = dy * 4 + dx + textBonus;
        if (score < bestScore) {
          bestScore = score;
          best = sp;
        }
      }
      return best?.color || null;
    };

    interface Run {
      str: string;
      left: number;
      top: number;
      right: number;
      bottom: number;
      baselineY: number;
      fontSize: number;
      rawFont: string;
      color: string | null;
    }

    const runs: Run[] = [];
    for (const raw of content.items as any[]) {
      if (typeof raw?.str !== 'string' || !raw.str.length) continue;
      if (!raw.str.trim()) continue;
      const tx = pdfjsLib.Util.transform(vp.transform, raw.transform);
      const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.abs(raw.height) || 12);
      const width = Math.max(4, Math.abs(raw.width || 0));
      const left = tx[4];
      const baselineY = tx[5];
      const top = baselineY - fontHeight * 0.86;
      const bottom = baselineY + fontHeight * 0.22;
      const rawFont = styles[raw.fontName]?.fontFamily || raw.fontName || 'Helvetica';
      const opColor = findOpColorForRun(raw.str, left, baselineY, fontHeight);

      runs.push({
        str: raw.str,
        left,
        top,
        right: left + width,
        bottom,
        baselineY,
        fontSize: fontHeight,
        rawFont,
        color: opColor,
      });
    }

    // Sort top-to-bottom, left-to-right
    runs.sort((a, b) => {
      if (Math.abs(a.baselineY - b.baselineY) <= Math.max(3, Math.min(a.fontSize, b.fontSize) * 0.45)) {
        return a.left - b.left;
      }
      return a.baselineY - b.baselineY;
    });

    // Group runs into editable lines/column segments
    const groups: Run[][] = [];
    for (const run of runs) {
      let placed = false;
      for (let i = groups.length - 1; i >= Math.max(0, groups.length - 4); i--) {
        const g = groups[i];
        const last = g[g.length - 1];
        const sameLine = Math.abs(last.baselineY - run.baselineY) <= Math.max(3, Math.min(last.fontSize, run.fontSize) * 0.48);
        const gap = run.left - last.right;
        const similarSize = Math.abs(last.fontSize - run.fontSize) <= Math.max(3, last.fontSize * 0.35);
        if (sameLine && similarSize && gap >= -run.fontSize * 0.8 && gap <= run.fontSize * 2.2) {
          g.push(run);
          placed = true;
          break;
        }
      }
      if (!placed) groups.push([run]);
    }

    for (const g of groups) {
      g.sort((a, b) => a.left - b.left);
      // Merge strings inserting a space when there's a visual word gap
      let text = '';
      for (let i = 0; i < g.length; i++) {
        if (i > 0) {
          const prev = g[i - 1];
          const gap = g[i].left - prev.right;
          if (gap > g[i].fontSize * 0.16 && !text.endsWith(' ') && !g[i].str.startsWith(' ')) {
            text += ' ';
          }
        }
        text += g[i].str;
      }
      text = text.replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const minLeft = Math.min(...g.map((r) => r.left));
      const minTop = Math.min(...g.map((r) => r.top));
      const maxRight = Math.max(...g.map((r) => r.right));
      const maxBottom = Math.max(...g.map((r) => r.bottom));
      const avgFontSize = g.reduce((s, r) => s + r.fontSize, 0) / g.length;
      const primaryRawFont = g[0].rawFont;
      const matched = matchDocumentFont(primaryRawFont);
      fontsToLoad.add(matched.matchedFamily);

      const isBold = /bold|black|heavy|semibold|demi/i.test(primaryRawFont);
      const isItalic = /italic|oblique/i.test(primaryRawFont);

      // Tight mask rect hugs the original glyphs so we never paint a bloated white patch over borders/backgrounds
      const pageW = Math.max(1, vp.width);
      const pageH = Math.max(1, vp.height);
      const origX = Math.max(0, Math.min(0.98, (minLeft - 0.5) / pageW));
      const origY = Math.max(0, Math.min(0.98, (minTop - 0.25) / pageH));
      const origW = Math.max(0.015, Math.min(1 - origX, (maxRight - minLeft + 1.5) / pageW));
      const origH = Math.max(0.012, Math.min(1 - origY, (maxBottom - minTop + 1.0) / pageH));

      // Editable overlay box gets slightly extra right-hand breathing room for typing
      const nx = Math.max(0, Math.min(0.96, (minLeft - 1) / pageW));
      const ny = Math.max(0, Math.min(0.97, (minTop - 0.5) / pageH));
      const nw = Math.max(0.04, Math.min(1 - nx, (maxRight - minLeft + 10) / pageW));
      const nh = Math.max(0.02, Math.min(1 - ny, (maxBottom - minTop + 3) / pageH));

      const coverBg = sampleBoxBackgroundColor(sampleCtx, sampleW, sampleH, origX, origY, origW, origH);

      // Pick dominant color from operator-list runs (weighted by character length), else fall back to pixel contrast sampling
      const colorWeights = new Map<string, number>();
      for (const r of g) {
        if (!r.color) continue;
        colorWeights.set(r.color, (colorWeights.get(r.color) || 0) + Math.max(1, r.str.trim().length));
      }
      let detectedColor = '';
      let maxWeight = 0;
      for (const [col, w] of colorWeights.entries()) {
        if (w > maxWeight) {
          maxWeight = w;
          detectedColor = col;
        }
      }
      if (!detectedColor) {
        detectedColor =
          sampleBoxForegroundColor(sampleCtx, sampleW, sampleH, origX, origY, origW, origH, coverBg) ||
          '#0f172a';
      }

      elements.push({
        id: `pdf-txt-${pageInfo.id}-${elements.length}`,
        pageId: pageInfo.id,
        type: 'text',
        x: nx,
        y: ny,
        width: nw,
        height: nh,
        text,
        origText: text,
        origRect: { x: origX, y: origY, width: origW, height: origH },
        isExistingPdfText: true,
        coverBg,
        modified: false,
        fontFamily: matched.matchedFamily,
        fontSize: Math.max(8, Math.min(72, Math.round(avgFontSize * 10) / 10)),
        fontWeight: isBold ? '700' : '400',
        fontStyle: isItalic ? 'italic' : 'normal',
        textDecoration: 'none',
        textAlign: 'left',
        color: detectedColor,
        bgColor: 'transparent',
        lineHeight: 1.18,
        opacity: 1,
        rotation: 0,
      });
    }
  }

  // Cap per-document preload so huge PDFs stay snappy
  Array.from(fontsToLoad)
    .slice(0, 12)
    .forEach((fam) => loadGoogleFont(fam));

  return elements;
}

export async function createStarterPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({
    x: 0,
    y: 0,
    width: 595.28,
    height: 841.89,
    color: rgb(1, 1, 1),
  });
  page.drawRectangle({
    x: 0,
    y: 790,
    width: 595.28,
    height: 51.89,
    color: rgb(0.97, 0.98, 0.99),
  });
  page.drawLine({
    start: { x: 48, y: 780 },
    end: { x: 547.28, y: 780 },
    thickness: 1,
    color: rgb(0.88, 0.9, 0.93),
  });

  page.drawText('Project Brief', {
    x: 48,
    y: 730,
    size: 28,
    font: helveticaBold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText('Click anywhere on this page or use the toolbar to add text, pick from 1,000+ fonts,', {
    x: 48,
    y: 696,
    size: 11.5,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.41),
  });
  page.drawText('attach uploaded images, draw signatures, or load your own PDF file.', {
    x: 48,
    y: 678,
    size: 11.5,
    font: helvetica,
    color: rgb(0.28, 0.33, 0.41),
  });

  return await doc.save();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load embedded image.'));
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Exports the edited PDF using pdf-lib.
 * Overlays are rendered onto a 2x high-DPI transparent canvas using exact loaded Google Fonts
 * so all 1,000+ font styles, italics, scripts, images, and signatures render identically in the PDF.
 */
export async function exportEditedPdf(params: {
  basePdfBytes: Uint8Array | null;
  pages: PdfPageInfo[];
  elements: PdfOverlayElement[];
  erasedRects?: PdfErasedRect[];
  watermark?: PdfWatermarkConfig | null;
}): Promise<Uint8Array> {
  const { basePdfBytes, pages, elements, erasedRects = [], watermark = null } = params;
  const outDoc = await PDFDocument.create();
  const srcDoc = basePdfBytes ? await loadPdfLibSafely(basePdfBytes) : null;

  // Ensure all Google Fonts & weights used in edited/added text elements & watermarks are loaded before canvas rasterization
  const uniqueFontWeights: Array<{ family: string; weight?: string }> = [];
  const seenKey = new Set<string>();
  elements
    .filter((e) => e.type === 'text' && e.fontFamily && (!e.isExistingPdfText || e.modified))
    .forEach((e) => {
      const key = `${e.fontFamily}:${e.fontWeight || '400'}`;
      if (!seenKey.has(key)) {
        seenKey.add(key);
        uniqueFontWeights.push({ family: e.fontFamily!, weight: e.fontWeight });
      }
    });
  if (watermark?.enabled && watermark.mode === 'text' && watermark.fontFamily) {
    const key = `${watermark.fontFamily}:700`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      uniqueFontWeights.push({ family: watermark.fontFamily, weight: '700' });
    }
  }
  await Promise.all(uniqueFontWeights.map((f) => loadGoogleFont(f.family, f.weight)));
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  // Preload watermark image once if active
  let wmImg: HTMLImageElement | null = null;
  if (watermark?.enabled && watermark.mode === 'image' && watermark.imageSrc) {
    try {
      wmImg = await loadHtmlImage(watermark.imageSrc);
    } catch {
      wmImg = null;
    }
  }

  for (const p of pages) {
    let targetPage;
    if (srcDoc && p.sourceIndex !== null && p.sourceIndex >= 0 && p.sourceIndex < srcDoc.getPageCount()) {
      const [copied] = await outDoc.copyPages(srcDoc, [p.sourceIndex]);
      if (p.rotation) {
        const currentRot = copied.getRotation().angle;
        copied.setRotation(degrees((currentRot + p.rotation) % 360));
      }
      targetPage = outDoc.addPage(copied);
    } else {
      const wPt = p.widthPt || 595.28;
      const hPt = p.heightPt || 841.89;
      targetPage = outDoc.addPage([wPt, hPt]);
      targetPage.drawRectangle({
        x: 0,
        y: 0,
        width: wPt,
        height: hPt,
        color: rgb(1, 1, 1),
      });
      if (p.rotation) {
        targetPage.setRotation(degrees(p.rotation % 360));
      }
    }

    const pageElements = elements.filter((el) => el.pageId === p.id);
    const pageErased = erasedRects.filter((r) => r.pageId === p.id);
    const applyWatermark =
      Boolean(watermark?.enabled) &&
      (watermark!.scope === 'all' || watermark!.pageId === p.id) &&
      ((watermark!.mode === 'text' && Boolean(watermark!.text.trim())) || Boolean(wmImg));
    const hasModified = pageElements.some((el) => !el.isExistingPdfText || el.modified);

    if (!hasModified && pageErased.length === 0 && !applyWatermark) continue;

    const { width: pageW, height: pageH } = targetPage.getSize();
    const scale = 2.25; // crisp ~162-200 dpi vector-like overlay
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pageW * scale);
    canvas.height = Math.round(pageH * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.scale(scale, scale);

    // 1. Cover deleted original PDF text boxes
    for (const er of pageErased) {
      ctx.save();
      ctx.fillStyle = er.coverBg || '#ffffff';
      ctx.fillRect(er.x * pageW - 0.4, er.y * pageH - 0.4, er.width * pageW + 0.8, er.height * pageH + 0.8);
      ctx.restore();
    }

    // 2. Cover original bounding box of any modified/moved extracted PDF text
    for (const el of pageElements) {
      if (el.isExistingPdfText && el.modified && el.origRect) {
        ctx.save();
        ctx.fillStyle = el.coverBg || '#ffffff';
        ctx.fillRect(
          el.origRect.x * pageW - 0.4,
          el.origRect.y * pageH - 0.4,
          el.origRect.width * pageW + 0.8,
          el.origRect.height * pageH + 0.8
        );
        ctx.restore();
      }
    }

    // 3. Draw watermark (text or uploaded image, positioned or tiled)
    if (applyWatermark && watermark) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.05, Math.min(0.95, watermark.opacity ?? 0.25));
      const rad = ((watermark.rotation ?? -35) * Math.PI) / 180;

      const drawSingleWatermark = (cx: number, cy: number, maxW: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        if (watermark.mode === 'text' && watermark.text.trim()) {
          const size = Math.max(10, watermark.fontSize || 42);
          ctx.font = `700 ${size}px "${watermark.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
          ctx.fillStyle = watermark.color || '#64748b';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(watermark.text, 0, 0, maxW);
        } else if (watermark.mode === 'image' && wmImg) {
          const drawW = pageW * Math.max(0.08, Math.min(0.9, watermark.imageScale || 0.35));
          const drawH = drawW * ((wmImg.naturalHeight || 1) / Math.max(1, wmImg.naturalWidth || 1));
          ctx.drawImage(wmImg, -drawW / 2, -drawH / 2, drawW, drawH);
        }
        ctx.restore();
      };

      if (watermark.layout === 'tiled') {
        const cols = 3;
        const rows = 4;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = ((c + 0.5) / cols) * pageW;
            const cy = ((r + 0.5) / rows) * pageH;
            drawSingleWatermark(cx, cy, pageW * 0.42);
          }
        }
      } else if (watermark.layout === 'top') {
        drawSingleWatermark(pageW / 2, pageH * 0.14, pageW * 0.85);
      } else if (watermark.layout === 'bottom') {
        drawSingleWatermark(pageW / 2, pageH * 0.86, pageW * 0.85);
      } else {
        drawSingleWatermark(pageW / 2, pageH / 2, pageW * 0.88);
      }
      ctx.restore();
    }

    // 4. Draw all added or modified overlay elements
    for (const el of pageElements) {
      if (el.isExistingPdfText && !el.modified) continue;

      ctx.save();
      ctx.globalAlpha = el.opacity ?? 1;

      const x = el.x * pageW;
      const y = el.y * pageH;
      const w = el.width * pageW;
      const h = el.height * pageH;

      if ((el.rotation || el.flipX || el.flipY) && el.type !== 'draw') {
        ctx.translate(x + w / 2, y + h / 2);
        if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);
        if (el.flipX || el.flipY) ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
        ctx.translate(-(x + w / 2), -(y + h / 2));
      }

      if (el.type === 'rect') {
        if (el.fillColor && el.fillColor !== 'transparent') {
          ctx.fillStyle = el.fillColor;
          ctx.fillRect(x, y, w, h);
        }
        if (el.strokeColor && (el.strokeWidth ?? 0) > 0) {
          ctx.strokeStyle = el.strokeColor;
          ctx.lineWidth = el.strokeWidth ?? 1.5;
          ctx.strokeRect(x, y, w, h);
        }
      } else if (el.type === 'circle') {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
        if (el.fillColor && el.fillColor !== 'transparent') {
          ctx.fillStyle = el.fillColor;
          ctx.fill();
        }
        if (el.strokeColor && (el.strokeWidth ?? 0) > 0) {
          ctx.strokeStyle = el.strokeColor;
          ctx.lineWidth = el.strokeWidth ?? 1.5;
          ctx.stroke();
        }
      } else if (el.type === 'line') {
        ctx.beginPath();
        ctx.strokeStyle = el.strokeColor || '#0f172a';
        ctx.lineWidth = el.strokeWidth ?? 2;
        ctx.lineCap = 'round';
        ctx.moveTo(x, y + h / 2);
        ctx.lineTo(x + w, y + h / 2);
        ctx.stroke();
      } else if (el.type === 'draw' && el.points && el.points.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = el.strokeColor || '#0f172a';
        ctx.lineWidth = el.strokeWidth ?? 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(el.points[0].x * pageW, el.points[0].y * pageH);
        for (let idx = 1; idx < el.points.length; idx++) {
          ctx.lineTo(el.points[idx].x * pageW, el.points[idx].y * pageH);
        }
        ctx.stroke();
      } else if (el.type === 'image' && el.imageSrc) {
        try {
          const img = await loadHtmlImage(el.imageSrc);
          ctx.drawImage(img, x, y, w, h);
        } catch {
          // Skip broken image cleanly
        }
      } else if (el.type === 'icon') {
        const iconColor = el.iconColor || '#059669';
        if (el.stampLabel) {
          // Crisp office status stamp
          const pad = Math.max(2, Math.min(w, h) * 0.08);
          const radius = Math.min(10, Math.min(w, h) * 0.22);
          ctx.strokeStyle = iconColor;
          ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.075);
          ctx.beginPath();
          ctx.roundRect(x + pad, y + pad, Math.max(8, w - pad * 2), Math.max(8, h - pad * 2), radius);
          ctx.stroke();
          const fontSize = Math.max(8, Math.min(h * 0.54, (w * 0.8) / Math.max(3, el.stampLabel.length * 0.68)));
          ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillStyle = iconColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(el.stampLabel.toUpperCase(), x + w / 2, y + h / 2 + 0.5, Math.max(10, w - pad * 4));
        } else {
          const iconDef = getPdfIconById(el.iconId);
          if (iconDef) {
            const sx = w / 24;
            const sy = h / 24;
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(sx, sy);
            ctx.strokeStyle = iconColor;
            ctx.fillStyle = iconColor;
            ctx.lineWidth = 2.1;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (const part of iconDef.paths) {
              const p2d = new Path2D(part.d);
              if (part.fill) ctx.fill(p2d);
              if (part.stroke !== false || !part.fill) ctx.stroke(p2d);
            }
            ctx.restore();
          }
        }
      } else if (el.type === 'text' && el.text) {
        const fontSize = el.fontSize ?? 16;
        const lh = (el.lineHeight ?? 1.35) * fontSize;
        const family = el.fontFamily || 'Plus Jakarta Sans';
        const style = el.fontStyle === 'italic' ? 'italic' : 'normal';
        const weight = el.fontWeight || '400';

        const transformedText =
          el.textTransform === 'uppercase'
            ? el.text.toUpperCase()
            : el.textTransform === 'lowercase'
            ? el.text.toLowerCase()
            : el.textTransform === 'capitalize'
            ? el.text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase())
            : el.text;

        if (el.bgColor && el.bgColor !== 'transparent') {
          ctx.fillStyle = el.bgColor;
          ctx.fillRect(x, y, w, h);
        }
        if (el.borderColor && el.borderColor !== 'transparent' && (el.borderWidth ?? 0) > 0) {
          ctx.strokeStyle = el.borderColor;
          ctx.lineWidth = el.borderWidth ?? 1;
          ctx.strokeRect(x, y, w, h);
        }

        ctx.font = `${style} ${weight} ${fontSize}px "${family}", sans-serif`;
        if ('letterSpacing' in ctx) {
          (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
            `${(el.letterSpacing ?? 0) * fontSize}px`;
        }
        ctx.fillStyle = el.color || '#0f172a';
        ctx.textBaseline = 'top';
        const rawAlign = el.textAlign || 'left';
        const canvasAlign: CanvasTextAlign = rawAlign === 'justify' ? 'left' : rawAlign;
        ctx.textAlign = canvasAlign;

        const padX = el.isExistingPdfText ? 2 : 4;
        const padY = el.isExistingPdfText ? 1 : 2;
        const maxTextW = Math.max(20, w - padX * 2);
        const lines = wrapCanvasText(ctx, transformedText, maxTextW);
        lines.forEach((line, i) => {
          const lineY = y + padY + i * lh;
          let lineX = x + padX;
          if (canvasAlign === 'center') lineX = x + w / 2;
          if (canvasAlign === 'right') lineX = x + w - padX;

          const words = line.trim().split(/\s+/);
          const isLastLine = i === lines.length - 1;
          if (rawAlign === 'justify' && !isLastLine && words.length > 1) {
            const totalWordsW = words.reduce((acc, wd) => acc + ctx.measureText(wd).width, 0);
            const gap = (maxTextW - totalWordsW) / (words.length - 1);
            let cx = x + padX;
            words.forEach((wd) => {
              ctx.fillText(wd, cx, lineY);
              cx += ctx.measureText(wd).width + gap;
            });
          } else {
            ctx.fillText(line, lineX, lineY);
          }

          if ((el.textDecoration === 'underline' || el.strikethrough) && line.trim()) {
            const metrics = ctx.measureText(line);
            const spanW =
              rawAlign === 'justify' && !isLastLine && words.length > 1 ? maxTextW : metrics.width;
            let ux = lineX;
            if (canvasAlign === 'center') ux = lineX - spanW / 2;
            if (canvasAlign === 'right') ux = lineX - spanW;
            ctx.strokeStyle = el.color || '#0f172a';
            ctx.lineWidth = Math.max(1, fontSize / 15);
            if (el.textDecoration === 'underline') {
              ctx.beginPath();
              ctx.moveTo(ux, lineY + fontSize + 1);
              ctx.lineTo(ux + spanW, lineY + fontSize + 1);
              ctx.stroke();
            }
            if (el.strikethrough) {
              ctx.beginPath();
              ctx.moveTo(ux, lineY + fontSize * 0.54);
              ctx.lineTo(ux + spanW, lineY + fontSize * 0.54);
              ctx.stroke();
            }
          }
        });
      }

      ctx.restore();
    }

    const overlayPngUrl = canvas.toDataURL('image/png');
    const overlayBytes = await fetch(overlayPngUrl).then((r) => r.arrayBuffer());
    const embeddedOverlay = await outDoc.embedPng(overlayBytes);
    targetPage.drawImage(embeddedOverlay, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });
  }

  return await outDoc.save();
}

export async function imagesToPdf(
  files: Array<{ name: string; dataUrl: string; width: number; height: number }>,
  options: { pageSize: 'a4' | 'letter' | 'fit'; orientation: 'portrait' | 'landscape'; marginPt: number }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();

  for (const item of files) {
    const imgEl = await loadHtmlImage(item.dataUrl);
    // Normalize image through canvas as PNG so WebP/BMP/GIF always embed cleanly in pdf-lib
    const normCanvas = document.createElement('canvas');
    normCanvas.width = imgEl.naturalWidth || item.width || 800;
    normCanvas.height = imgEl.naturalHeight || item.height || 600;
    const nctx = normCanvas.getContext('2d');
    if (nctx) {
      nctx.drawImage(imgEl, 0, 0);
    }
    const pngBytes = await fetch(normCanvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
    const embedded = await doc.embedPng(pngBytes);

    let pageW = 595.28;
    let pageH = 841.89;
    if (options.pageSize === 'letter') {
      pageW = 612;
      pageH = 792;
    } else if (options.pageSize === 'fit') {
      pageW = normCanvas.width;
      pageH = normCanvas.height;
    }

    if (options.pageSize !== 'fit' && options.orientation === 'landscape') {
      [pageW, pageH] = [pageH, pageW];
    }

    const page = doc.addPage([pageW, pageH]);
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
    const margin = options.pageSize === 'fit' ? 0 : options.marginPt;
    const maxW = Math.max(20, pageW - margin * 2);
    const maxH = Math.max(20, pageH - margin * 2);
    const ratio = Math.min(maxW / embedded.width, maxH / embedded.height);
    const drawW = embedded.width * ratio;
    const drawH = embedded.height * ratio;

    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return await doc.save();
}

export async function plainTextToPdf(title: string, bodyText: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 52;
  const lineH = 16.5;
  const usableW = pageW - margin * 2;

  let page = doc.addPage([pageW, pageH]);
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  let cursorY = pageH - margin;

  if (title.trim()) {
    page.drawText(title.trim().slice(0, 90), {
      x: margin,
      y: cursorY - 22,
      size: 20,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    });
    cursorY -= 44;
  }

  const paragraphs = bodyText.replace(/\r/g, '').split('\n');
  for (const para of paragraphs) {
    const words = para.split(' ');
    let line = '';
    const wrapped: string[] = [];
    for (const w of words) {
      const cand = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(cand, 11) <= usableW || !line) {
        line = cand;
      } else {
        wrapped.push(line);
        line = w;
      }
    }
    wrapped.push(line);

    for (const wl of wrapped) {
      if (cursorY < margin + 16) {
        page = doc.addPage([pageW, pageH]);
        page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
        cursorY = pageH - margin;
      }
      if (wl) {
        page.drawText(wl, {
          x: margin,
          y: cursorY,
          size: 11,
          font,
          color: rgb(0.15, 0.2, 0.28),
        });
      }
      cursorY -= lineH;
    }
    cursorY -= 4;
  }

  return await doc.save();
}
