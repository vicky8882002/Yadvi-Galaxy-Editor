import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ISectionOptions,
} from 'docx';
import { matchDocumentFont } from './fontDetect';

// Minimal type for the pdfjs-dist module so both browser bundle and Node legacy tests work
type PdfjsLike = typeof import('pdfjs-dist');

export interface PdfRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fillHex: string | null;
  strokeHex: string | null;
  strokeWidth: number;
  order: number;
}

export interface PdfLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colorHex: string;
  widthPt: number;
  orientation: 'h' | 'v';
  order: number;
}

export interface PdfImageBox {
  x: number;
  y: number;
  w: number;
  h: number;
  pngBytes?: Uint8Array;
}

export interface PdfTextRun {
  str: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  baselineY: number;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  colorHex: string;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  rects: PdfRect[];
  lines: PdfLine[];
  textRuns: PdfTextRun[];
  images: PdfImageBox[];
  fullPagePng?: Uint8Array;
}

export type PdfToDocxMode = 'layout' | 'visual';

interface TextColorEvent {
  x: number;
  y: number;
  text: string;
  colorHex: string;
  fontSize: number;
  fontName: string;
}

interface GraphicsState {
  ctm: number[];
  fillHex: string | null;
  strokeHex: string | null;
  lineWidth: number;
}

const IDENTITY_MATRIX = [1, 0, 0, 1, 0, 0];

function ptToTwip(pt: number): number {
  return Math.round(pt * 20);
}

function ptToEighthPt(pt: number): number {
  return Math.max(4, Math.min(48, Math.round(pt * 8)));
}

function normalizeHex(raw: string | null | undefined, fallback = '0F172A'): string {
  if (!raw) return fallback;
  const clean = raw.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return clean
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase();
  }
  return fallback;
}

function isNearWhite(hex: string | null | undefined): boolean {
  if (!hex) return true;
  const h = normalizeHex(hex, 'FFFFFF');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return r >= 250 && g >= 250 && b >= 250;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  ).toUpperCase();
}

function parseColorArgs(args: unknown): string | null {
  if (!args) return null;
  if (typeof args === 'string') {
    if (/^#?[0-9a-fA-F]{3,6}$/.test(args.trim())) return normalizeHex(args);
    return null;
  }
  const arr = Array.isArray(args) ? args : ArrayBuffer.isView(args) ? Array.from(args as Float32Array) : null;
  if (!arr || arr.length === 0) return null;

  // pdfjs v6 passes ["#1a4cb2"] as a 1-element array
  if (arr.length === 1 && typeof arr[0] === 'string') {
    const s = arr[0].trim();
    if (/^#?[0-9a-fA-F]{3,6}$/.test(s)) return normalizeHex(s);
    const rgbMatch = s.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgbMatch) return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
    return null;
  }

  // Grayscale [g]
  if (arr.length === 1 && typeof arr[0] === 'number') {
    const v = arr[0] <= 1 ? arr[0] * 255 : arr[0];
    return rgbToHex(v, v, v);
  }

  // RGB [r, g, b]
  if (arr.length === 3 && arr.every((x) => typeof x === 'number')) {
    const nums = arr as number[];
    const scale = nums.every((n) => n >= 0 && n <= 1) ? 255 : 1;
    return rgbToHex(nums[0] * scale, nums[1] * scale, nums[2] * scale);
  }

  // CMYK [c, m, y, k]
  if (arr.length === 4 && arr.every((x) => typeof x === 'number')) {
    const [c, m, y, k] = arr as number[];
    const scale = c <= 1 && m <= 1 && y <= 1 && k <= 1 ? 1 : 1 / 100;
    const cn = c * scale;
    const mn = m * scale;
    const yn = y * scale;
    const kn = k * scale;
    return rgbToHex(255 * (1 - cn) * (1 - kn), 255 * (1 - mn) * (1 - kn), 255 * (1 - yn) * (1 - kn));
  }

  return null;
}

function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function mapWordFont(rawFont: string): { fontFamily: string; bold: boolean; italic: boolean } {
  const bold = /bold|black|heavy|semibold|demi|medi/i.test(rawFont);
  const italic = /italic|oblique/i.test(rawFont);
  const lower = rawFont.toLowerCase();
  if (/courier|mono|consolas|menlo/.test(lower)) return { fontFamily: 'Courier New', bold, italic };
  if (/times|serif|georgia|garamond|cambria|palatino|merriweather|lora|playfair/.test(lower)) {
    return { fontFamily: 'Times New Roman', bold, italic };
  }
  if (/calibri/.test(lower)) return { fontFamily: 'Calibri', bold, italic };
  if (/arial|helvetica|sans/.test(lower)) return { fontFamily: 'Arial', bold, italic };
  const matched = matchDocumentFont(rawFont);
  return { fontFamily: matched.matchedFamily || 'Calibri', bold, italic };
}

function glyphsToString(glyphs: unknown): string {
  if (!Array.isArray(glyphs)) return '';
  let out = '';
  for (const g of glyphs) {
    if (typeof g === 'string') {
      out += g;
    } else if (g && typeof g === 'object' && 'unicode' in g && typeof (g as { unicode?: unknown }).unicode === 'string') {
      out += (g as { unicode: string }).unicode;
    }
  }
  return out;
}

function isFillOp(op: number, OPS: PdfjsLike['OPS']): boolean {
  return (
    op === OPS.fill ||
    op === OPS.eoFill ||
    op === OPS.fillStroke ||
    op === OPS.eoFillStroke ||
    op === OPS.closeFillStroke ||
    op === OPS.closeEOFillStroke
  );
}

function isStrokeOp(op: number, OPS: PdfjsLike['OPS']): boolean {
  return (
    op === OPS.stroke ||
    op === OPS.closeStroke ||
    op === OPS.fillStroke ||
    op === OPS.eoFillStroke ||
    op === OPS.closeFillStroke ||
    op === OPS.closeEOFillStroke
  );
}

/**
 * Extracts exact rectangles, borders, lines, colored text runs, and embedded image boxes
 * from a single pdfjs page using its operator list + text content.
 */
export async function extractPageLayout(
  page: any,
  pdfjsLib: PdfjsLike,
  pageNumber: number
): Promise<ExtractedPdfPage> {
  const OPS = pdfjsLib.OPS;
  const vp = page.getViewport({ scale: 1 });
  const widthPt = vp.width || 595.28;
  const heightPt = vp.height || 841.89;
  const vpTx = vp.transform as number[];

  const [opList, textContent] = await Promise.all([
    page.getOperatorList(),
    page.getTextContent(),
  ]);

  const styles = (textContent.styles || {}) as Record<string, { fontFamily?: string }>;

  const rects: PdfRect[] = [];
  const lines: PdfLine[] = [];
  const images: PdfImageBox[] = [];
  const textColorEvents: TextColorEvent[] = [];

  const stack: GraphicsState[] = [];
  let state: GraphicsState = {
    ctm: [...IDENTITY_MATRIX],
    fillHex: '000000',
    strokeHex: null,
    lineWidth: 1,
  };

  let textMatrix = [...IDENTITY_MATRIX];
  let lineMatrix = [...IDENTITY_MATRIX];
  let leading = 0;
  let currentFontName = '';
  let currentFontSize = 11;
  let orderCounter = 0;

  const toPagePoint = (ctm: number[], ux: number, uy: number): [number, number] => {
    const full = multiplyMatrix(vpTx, ctm);
    return applyMatrix(full, ux, uy);
  };

  const getScaleFactor = (ctm: number[]): number => {
    const full = multiplyMatrix(vpTx, ctm);
    const sx = Math.hypot(full[0], full[1]);
    const sy = Math.hypot(full[2], full[3]);
    return Math.max(0.25, (sx + sy) / 2);
  };

  const pushAxisLine = (
    px1: number,
    py1: number,
    px2: number,
    py2: number,
    colorHex: string,
    widthPtVal: number
  ) => {
    const dx = Math.abs(px2 - px1);
    const dy = Math.abs(py2 - py1);
    const effW = Math.max(0.35, widthPtVal);
    if (dy <= 1.8 && dx >= 6) {
      const y = (py1 + py2) / 2;
      lines.push({
        x1: Math.min(px1, px2),
        y1: y,
        x2: Math.max(px1, px2),
        y2: y,
        colorHex,
        widthPt: effW,
        orientation: 'h',
        order: orderCounter++,
      });
    } else if (dx <= 1.8 && dy >= 6) {
      const x = (px1 + px2) / 2;
      lines.push({
        x1: x,
        y1: Math.min(py1, py2),
        x2: x,
        y2: Math.max(py1, py2),
        colorHex,
        widthPt: effW,
        orientation: 'v',
        order: orderCounter++,
      });
    }
  };

  const recordPathGeometry = (
    segments: Array<{ kind: 'move' | 'line' | 'rect' | 'close'; coords: number[] }>,
    paintOp: number,
    minMax: number[] | null
  ) => {
    const doFill = isFillOp(paintOp, OPS);
    const doStroke = isStrokeOp(paintOp, OPS);
    if (!doFill && !doStroke) return;

    const strokeW = state.lineWidth * getScaleFactor(state.ctm);
    const fillHex = doFill ? state.fillHex : null;
    const strokeHex = doStroke ? state.strokeHex : null;

    // Detect single clean rectangle
    if (segments.length === 1 && segments[0].kind === 'rect') {
      const [rx, ry, rw, rh] = segments[0].coords;
      const [p1x, p1y] = toPagePoint(state.ctm, rx, ry);
      const [p2x, p2y] = toPagePoint(state.ctm, rx + rw, ry + rh);
      const x = Math.min(p1x, p2x);
      const y = Math.min(p1y, p2y);
      const w = Math.abs(p2x - p1x);
      const h = Math.abs(p2y - p1y);
      pushRectOrLine(x, y, w, h, fillHex, strokeHex, strokeW);
      return;
    }

    // Check if segments form a closed axis-aligned 4-edge rectangle (pdf-lib & Chrome PDF style)
    const movePts: Array<[number, number]> = [];
    const lineSegs: Array<[number, number, number, number]> = [];
    let curX = 0;
    let curY = 0;
    let startX = 0;
    let startY = 0;
    let hasClose = false;

    for (const seg of segments) {
      if (seg.kind === 'move') {
        curX = seg.coords[0];
        curY = seg.coords[1];
        startX = curX;
        startY = curY;
        movePts.push(toPagePoint(state.ctm, curX, curY));
      } else if (seg.kind === 'line') {
        const nx = seg.coords[0];
        const ny = seg.coords[1];
        const [ax, ay] = toPagePoint(state.ctm, curX, curY);
        const [bx, by] = toPagePoint(state.ctm, nx, ny);
        lineSegs.push([ax, ay, bx, by]);
        curX = nx;
        curY = ny;
      } else if (seg.kind === 'rect') {
        const [rx, ry, rw, rh] = seg.coords;
        const [p1x, p1y] = toPagePoint(state.ctm, rx, ry);
        const [p2x, p2y] = toPagePoint(state.ctm, rx + rw, ry + rh);
        pushRectOrLine(
          Math.min(p1x, p2x),
          Math.min(p1y, p2y),
          Math.abs(p2x - p1x),
          Math.abs(p2y - p1y),
          fillHex,
          strokeHex,
          strokeW
        );
      } else if (seg.kind === 'close') {
        hasClose = true;
        if (Math.hypot(curX - startX, curY - startY) > 0.5) {
          const [ax, ay] = toPagePoint(state.ctm, curX, curY);
          const [bx, by] = toPagePoint(state.ctm, startX, startY);
          lineSegs.push([ax, ay, bx, by]);
        }
        curX = startX;
        curY = startY;
      }
    }

    const isAxisAlignedRect =
      lineSegs.length >= 3 &&
      lineSegs.length <= 4 &&
      (hasClose || lineSegs.length === 4) &&
      lineSegs.every(([ax, ay, bx, by]) => Math.abs(ax - bx) <= 1.5 || Math.abs(ay - by) <= 1.5);

    if (isAxisAlignedRect && minMax && minMax.length >= 4) {
      const [p1x, p1y] = toPagePoint(state.ctm, minMax[0], minMax[1]);
      const [p2x, p2y] = toPagePoint(state.ctm, minMax[2], minMax[3]);
      const x = Math.min(p1x, p2x);
      const y = Math.min(p1y, p2y);
      const w = Math.abs(p2x - p1x);
      const h = Math.abs(p2y - p1y);
      pushRectOrLine(x, y, w, h, fillHex, strokeHex, strokeW);
      return;
    }

    // Individual stroked line segments
    if (doStroke && strokeHex) {
      for (const [ax, ay, bx, by] of lineSegs) {
        pushAxisLine(ax, ay, bx, by, strokeHex, strokeW);
      }
    }

    // Fallback filled box from minMax (for non-standard polygons/bars)
    if (doFill && fillHex && minMax && minMax.length >= 4 && lineSegs.length >= 3) {
      const [p1x, p1y] = toPagePoint(state.ctm, minMax[0], minMax[1]);
      const [p2x, p2y] = toPagePoint(state.ctm, minMax[2], minMax[3]);
      const x = Math.min(p1x, p2x);
      const y = Math.min(p1y, p2y);
      const w = Math.abs(p2x - p1x);
      const h = Math.abs(p2y - p1y);
      pushRectOrLine(x, y, w, h, fillHex, strokeHex, strokeW);
    }
  };

  const pushRectOrLine = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillHex: string | null,
    strokeHex: string | null,
    strokeW: number
  ) => {
    if (w < 0.2 && h < 0.2) return;
    // Skip giant full-page white background fill rects
    const isFullPage = w >= widthPt * 0.9 && h >= heightPt * 0.9;
    if (isFullPage && isNearWhite(fillHex) && !strokeHex) return;

    // Very thin filled rectangles act as crisp table borders/dividers in Word/Chrome/ReportLab PDFs
    if (fillHex && h <= 3.5 && w >= 8) {
      pushAxisLine(x, y + h / 2, x + w, y + h / 2, fillHex, Math.max(0.5, h));
      return;
    }
    if (fillHex && w <= 3.5 && h >= 8) {
      pushAxisLine(x + w / 2, y, x + w / 2, y + h, fillHex, Math.max(0.5, w));
      return;
    }

    if (fillHex || strokeHex) {
      rects.push({
        x,
        y,
        w,
        h,
        fillHex,
        strokeHex,
        strokeWidth: Math.max(0.5, strokeW),
        order: orderCounter++,
      });
    }

    // Also add stroked rectangle sides as axis-aligned lines for grid detection
    if (strokeHex && w >= 6 && h >= 6) {
      pushAxisLine(x, y, x + w, y, strokeHex, strokeW);
      pushAxisLine(x, y + h, x + w, y + h, strokeHex, strokeW);
      pushAxisLine(x, y, x, y + h, strokeHex, strokeW);
      pushAxisLine(x + w, y, x + w, y + h, strokeHex, strokeW);
    }
  };

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    switch (fn) {
      case OPS.save:
        stack.push({
          ctm: [...state.ctm],
          fillHex: state.fillHex,
          strokeHex: state.strokeHex,
          lineWidth: state.lineWidth,
        });
        break;
      case OPS.restore:
        if (stack.length > 0) state = stack.pop()!;
        break;
      case OPS.transform:
        if (Array.isArray(args) && args.length >= 6) {
          state.ctm = multiplyMatrix(state.ctm, args as number[]);
        }
        break;
      case OPS.setLineWidth:
        if (Array.isArray(args) && typeof args[0] === 'number') state.lineWidth = args[0];
        break;
      case OPS.setFillRGBColor:
      case OPS.setFillGray:
      case OPS.setFillCMYKColor: {
        const hex = parseColorArgs(args);
        if (hex) state.fillHex = hex;
        break;
      }
      case OPS.setStrokeRGBColor:
      case OPS.setStrokeGray:
      case OPS.setStrokeCMYKColor: {
        const hex = parseColorArgs(args);
        if (hex) state.strokeHex = hex;
        break;
      }
      case OPS.setFillTransparent:
        state.fillHex = null;
        break;
      case OPS.setStrokeTransparent:
        state.strokeHex = null;
        break;
      case OPS.beginText:
        textMatrix = [...IDENTITY_MATRIX];
        lineMatrix = [...IDENTITY_MATRIX];
        break;
      case OPS.setFont:
        if (Array.isArray(args)) {
          currentFontName = String(args[0] || '');
          if (typeof args[1] === 'number') currentFontSize = Math.abs(args[1]);
        }
        break;
      case OPS.setLeading:
        if (Array.isArray(args) && typeof args[0] === 'number') leading = args[0];
        break;
      case OPS.setTextMatrix:
        if (args && Array.isArray(args[0])) {
          textMatrix = [...(args[0] as number[])];
          lineMatrix = [...textMatrix];
        } else if (args && typeof args[0] === 'object' && args[0] !== null && 0 in args[0]) {
          const m = args[0] as Record<number, number>;
          textMatrix = [m[0], m[1], m[2], m[3], m[4], m[5]];
          lineMatrix = [...textMatrix];
        }
        break;
      case OPS.moveText:
        if (Array.isArray(args) && args.length >= 2) {
          lineMatrix = multiplyMatrix(lineMatrix, [1, 0, 0, 1, Number(args[0]) || 0, Number(args[1]) || 0]);
          textMatrix = [...lineMatrix];
        }
        break;
      case OPS.setLeadingMoveText:
        if (Array.isArray(args) && args.length >= 2) {
          leading = -Number(args[1]);
          lineMatrix = multiplyMatrix(lineMatrix, [1, 0, 0, 1, Number(args[0]) || 0, Number(args[1]) || 0]);
          textMatrix = [...lineMatrix];
        }
        break;
      case OPS.nextLine:
        lineMatrix = multiplyMatrix(lineMatrix, [1, 0, 0, 1, 0, -leading]);
        textMatrix = [...lineMatrix];
        break;
      case OPS.showText:
      case OPS.showSpacedText:
      case OPS.nextLineShowText:
      case OPS.nextLineSetSpacingShowText: {
        if (fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText) {
          lineMatrix = multiplyMatrix(lineMatrix, [1, 0, 0, 1, 0, -leading]);
          textMatrix = [...lineMatrix];
        }
        const combined = multiplyMatrix(vpTx, multiplyMatrix(state.ctm, textMatrix));
        const str = glyphsToString(args?.[0]).trim();
        if (str) {
          const effSize = Math.max(5, Math.hypot(combined[2], combined[3]) * (currentFontSize || 11) || currentFontSize);
          textColorEvents.push({
            x: combined[4],
            y: combined[5],
            text: str,
            colorHex: state.fillHex || '0F172A',
            fontSize: effSize,
            fontName: currentFontName,
          });
        }
        break;
      }
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject: {
        // In PDF, images always paint the unit square [0,0]-[1,1] transformed by CTM
        const [p1x, p1y] = toPagePoint(state.ctm, 0, 0);
        const [p2x, p2y] = toPagePoint(state.ctm, 1, 1);
        const ix = Math.min(p1x, p2x);
        const iy = Math.min(p1y, p2y);
        const iw = Math.abs(p2x - p1x);
        const ih = Math.abs(p2y - p1y);
        // Ignore tiny 1x1 spacer pixels or giant full-page white masks
        if (iw >= 14 && ih >= 14 && !(iw >= widthPt * 0.96 && ih >= heightPt * 0.96)) {
          images.push({ x: ix, y: iy, w: iw, h: ih });
        }
        break;
      }
      case OPS.constructPath: {
        if (!Array.isArray(args)) break;
        const minMaxRaw = args[2];
        const minMax =
          minMaxRaw && (Array.isArray(minMaxRaw) || ArrayBuffer.isView(minMaxRaw))
            ? Array.from(minMaxRaw as ArrayLike<number>)
            : minMaxRaw && typeof minMaxRaw === 'object' && 0 in minMaxRaw
            ? [
                (minMaxRaw as Record<number, number>)[0],
                (minMaxRaw as Record<number, number>)[1],
                (minMaxRaw as Record<number, number>)[2],
                (minMaxRaw as Record<number, number>)[3],
              ]
            : null;

        // pdfjs v6 format: [paintOp, [Float32Array of DrawOPS], minMax]
        if (typeof args[0] === 'number' && Array.isArray(args[1])) {
          const paintOp = args[0];
          const rawBuf = args[1][0];
          if (!rawBuf) break;
          const nums = Array.from(rawBuf as ArrayLike<number>);
          const segs: Array<{ kind: 'move' | 'line' | 'rect' | 'close'; coords: number[] }> = [];
          let k = 0;
          while (k < nums.length) {
            const cmd = nums[k++];
            if (cmd === 0 && k + 1 < nums.length) {
              segs.push({ kind: 'move', coords: [nums[k], nums[k + 1]] });
              k += 2;
            } else if (cmd === 1 && k + 1 < nums.length) {
              segs.push({ kind: 'line', coords: [nums[k], nums[k + 1]] });
              k += 2;
            } else if (cmd === 2 && k + 5 < nums.length) {
              segs.push({ kind: 'line', coords: [nums[k + 4], nums[k + 5]] });
              k += 6;
            } else if (cmd === 3 && k + 3 < nums.length) {
              segs.push({ kind: 'line', coords: [nums[k + 2], nums[k + 3]] });
              k += 4;
            } else if (cmd === 4) {
              segs.push({ kind: 'close', coords: [] });
            } else {
              break;
            }
          }
          recordPathGeometry(segs, paintOp, minMax);
        } else if (Array.isArray(args[0]) && Array.isArray(args[1])) {
          // Legacy pdfjs format: [opsArray, coordsArray, minMax]
          const subOps = args[0] as number[];
          const coords = args[1] as number[];
          const segs: Array<{ kind: 'move' | 'line' | 'rect' | 'close'; coords: number[] }> = [];
          let cIdx = 0;
          for (const sop of subOps) {
            if (sop === OPS.moveTo) {
              segs.push({ kind: 'move', coords: [coords[cIdx], coords[cIdx + 1]] });
              cIdx += 2;
            } else if (sop === OPS.lineTo) {
              segs.push({ kind: 'line', coords: [coords[cIdx], coords[cIdx + 1]] });
              cIdx += 2;
            } else if (sop === OPS.curveTo) {
              segs.push({ kind: 'line', coords: [coords[cIdx + 4], coords[cIdx + 5]] });
              cIdx += 6;
            } else if (sop === OPS.rectangle) {
              segs.push({
                kind: 'rect',
                coords: [coords[cIdx], coords[cIdx + 1], coords[cIdx + 2], coords[cIdx + 3]],
              });
              cIdx += 4;
            } else if (sop === OPS.closePath) {
              segs.push({ kind: 'close', coords: [] });
            }
          }
          // Peek next op for paintOp
          const nextFn = opList.fnArray[i + 1];
          recordPathGeometry(segs, nextFn, minMax);
        }
        break;
      }
      default:
        break;
    }
  }

  // Extract structured text runs from getTextContent() and pair each run with exact fill color
  const textRuns: PdfTextRun[] = [];
  for (const raw of textContent.items as any[]) {
    if (typeof raw?.str !== 'string' || !raw.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vpTx, raw.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.abs(raw.height) || 11);
    const width = Math.max(2, Math.abs(raw.width || raw.str.length * fontSize * 0.5));
    const left = tx[4];
    const baselineY = tx[5];
    const top = baselineY - fontSize * 0.85;
    const bottom = baselineY + fontSize * 0.22;

    const styleName = styles[raw.fontName]?.fontFamily || raw.fontName || 'Helvetica';
    const fontInfo = mapWordFont(styleName);

    // Find closest matching text color event by baseline (x, y) and text overlap
    const needle = raw.str.trim().slice(0, 8);
    let bestColor = '0F172A';
    let bestScore = Infinity;
    for (const ev of textColorEvents) {
      const dy = Math.abs(ev.y - baselineY);
      if (dy > Math.max(6, fontSize * 0.7)) continue;
      const dx = Math.abs(ev.x - left);
      if (dx > width + 28) continue;
      const textMatchBonus = ev.text.includes(needle) || needle.includes(ev.text.slice(0, 6)) ? -20 : 0;
      const score = dy * 4 + dx * 0.6 + textMatchBonus;
      if (score < bestScore) {
        bestScore = score;
        bestColor = ev.colorHex;
      }
    }

    textRuns.push({
      str: raw.str,
      left,
      top,
      right: left + width,
      bottom,
      baselineY,
      fontSize,
      fontFamily: fontInfo.fontFamily,
      bold: fontInfo.bold,
      italic: fontInfo.italic,
      colorHex: normalizeHex(bestColor),
    });
  }

  return {
    pageNumber,
    widthPt,
    heightPt,
    rects,
    lines,
    textRuns,
    images,
  };
}

function mergeCoords(values: number[], tolerance = 4): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const merged: number[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - merged[merged.length - 1] <= tolerance) {
      merged[merged.length - 1] = (merged[merged.length - 1] + sorted[i]) / 2;
    } else {
      merged.push(sorted[i]);
    }
  }
  return merged;
}

function linesTouch(a: PdfLine, b: PdfLine, tol = 5): boolean {
  if (a.orientation === 'h' && b.orientation === 'v') {
    return b.x1 >= a.x1 - tol && b.x1 <= a.x2 + tol && a.y1 >= b.y1 - tol && a.y1 <= b.y2 + tol;
  }
  if (a.orientation === 'v' && b.orientation === 'h') {
    return a.x1 >= b.x1 - tol && a.x1 <= b.x2 + tol && b.y1 >= a.y1 - tol && b.y1 <= a.y2 + tol;
  }
  if (a.orientation === 'h' && b.orientation === 'h') {
    return Math.abs(a.y1 - b.y1) <= tol && Math.max(a.x1, b.x1) <= Math.min(a.x2, b.x2) + tol;
  }
  return Math.abs(a.x1 - b.x1) <= tol && Math.max(a.y1, b.y1) <= Math.min(a.y2, b.y2) + tol;
}

interface TableGrid {
  x: number;
  y: number;
  w: number;
  h: number;
  xs: number[];
  ys: number[];
  lines: PdfLine[];
}

function detectTableGrids(lines: PdfLine[], textRuns: PdfTextRun[]): { tables: TableGrid[]; usedLineIndices: Set<number> } {
  const candidates = lines
    .map((l, idx) => ({ l, idx }))
    .filter(({ l }) => (l.orientation === 'h' ? l.x2 - l.x1 >= 18 : l.y2 - l.y1 >= 10));

  const visited = new Set<number>();
  const tables: TableGrid[] = [];
  const usedLineIndices = new Set<number>();

  for (let i = 0; i < candidates.length; i++) {
    if (visited.has(i)) continue;
    const comp: number[] = [i];
    visited.add(i);
    for (let q = 0; q < comp.length; q++) {
      const cur = candidates[comp[q]].l;
      for (let j = 0; j < candidates.length; j++) {
        if (visited.has(j)) continue;
        if (linesTouch(cur, candidates[j].l, 5)) {
          visited.add(j);
          comp.push(j);
        }
      }
    }

    const compLines = comp.map((c) => candidates[c].l);
    const hLines = compLines.filter((l) => l.orientation === 'h');
    const vLines = compLines.filter((l) => l.orientation === 'v');
    const ys = mergeCoords(hLines.map((l) => l.y1), 4.5);
    const xs = mergeCoords(vLines.map((l) => l.x1), 4.5);

    // Must form at least a 2x2 grid or a multi-column header/table with >=2 rows OR >=2 columns
    if (ys.length < 2 || xs.length < 2) continue;
    const isRealTable = (ys.length >= 3 && xs.length >= 2) || xs.length >= 3;
    if (!isRealTable) continue;

    // Ensure at least one text run exists inside the region (so pure decorative frames stay boxes)
    const x0 = xs[0];
    const x1 = xs[xs.length - 1];
    const y0 = ys[0];
    const y1 = ys[ys.length - 1];
    const insideCount = textRuns.filter((tr) => {
      const cx = (tr.left + tr.right) / 2;
      const cy = (tr.top + tr.bottom) / 2;
      return cx >= x0 - 4 && cx <= x1 + 4 && cy >= y0 - 4 && cy <= y1 + 4;
    }).length;
    if (insideCount === 0) continue;

    tables.push({
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      xs,
      ys,
      lines: compLines,
    });
    comp.forEach((c) => usedLineIndices.add(candidates[c].idx));
  }

  return { tables, usedLineIndices };
}

function findEdgeBorder(
  lines: PdfLine[],
  orientation: 'h' | 'v',
  fixedCoord: number,
  start: number,
  end: number,
  tol = 4.5
): { style: (typeof BorderStyle)['SINGLE']; size: number; color: string } | { style: (typeof BorderStyle)['NONE'] } {
  const span = Math.max(1, end - start);
  let covered = 0;
  let bestColor = 'CBD5E1';
  let bestWidth = 0.75;

  for (const l of lines) {
    if (l.orientation !== orientation) continue;
    if (orientation === 'h') {
      if (Math.abs(l.y1 - fixedCoord) > tol) continue;
      const ov = Math.min(end, l.x2) - Math.max(start, l.x1);
      if (ov > 0) {
        covered += ov;
        bestColor = l.colorHex;
        bestWidth = Math.max(bestWidth, l.widthPt);
      }
    } else {
      if (Math.abs(l.x1 - fixedCoord) > tol) continue;
      const ov = Math.min(end, l.y2) - Math.max(start, l.y1);
      if (ov > 0) {
        covered += ov;
        bestColor = l.colorHex;
        bestWidth = Math.max(bestWidth, l.widthPt);
      }
    }
  }

  if (covered / span >= 0.4) {
    return {
      style: BorderStyle.SINGLE,
      size: ptToEighthPt(bestWidth),
      color: normalizeHex(bestColor, '94A3B8'),
    };
  }
  return { style: BorderStyle.NONE };
}

function findCellFill(rects: PdfRect[], x: number, y: number, w: number, h: number): string | null {
  const cx = x + w / 2;
  const cy = y + h / 2;
  let best: PdfRect | null = null;
  for (const r of rects) {
    if (!r.fillHex || isNearWhite(r.fillHex)) continue;
    if (cx < r.x - 1 || cx > r.x + r.w + 1 || cy < r.y - 1 || cy > r.y + r.h + 1) continue;
    const ovX = Math.max(0, Math.min(x + w, r.x + r.w) - Math.max(x, r.x));
    const ovY = Math.max(0, Math.min(y + h, r.y + r.h) - Math.max(y, r.y));
    const ovArea = ovX * ovY;
    if (ovArea < Math.max(1, w * h * 0.35)) continue;
    if (!best || r.order >= best.order) best = r;
  }
  return best?.fillHex || null;
}

function runsToParagraphs(
  runs: PdfTextRun[],
  containerLeft: number,
  containerWidth: number,
  options?: { allowAlignDetect?: boolean; spaceBeforeTwips?: number; spaceAfterTwips?: number }
): Paragraph[] {
  if (runs.length === 0) {
    return [new Paragraph({ spacing: { before: 0, after: 0 }, children: [new TextRun({ text: '' })] })];
  }

  // Group into baseline lines
  const sorted = [...runs].sort((a, b) => {
    const lineTol = Math.max(3, Math.min(a.fontSize, b.fontSize) * 0.45);
    if (Math.abs(a.baselineY - b.baselineY) <= lineTol) return a.left - b.left;
    return a.baselineY - b.baselineY;
  });

  const lines: PdfTextRun[][] = [];
  for (const r of sorted) {
    const lastLine = lines[lines.length - 1];
    if (
      lastLine &&
      Math.abs(lastLine[0].baselineY - r.baselineY) <= Math.max(3, Math.min(lastLine[0].fontSize, r.fontSize) * 0.48)
    ) {
      lastLine.push(r);
    } else {
      lines.push([r]);
    }
  }

  return lines.map((lineRuns, lineIdx) => {
    lineRuns.sort((a, b) => a.left - b.left);
    const minL = Math.min(...lineRuns.map((r) => r.left));
    const maxR = Math.max(...lineRuns.map((r) => r.right));
    const textW = maxR - minL;

    let alignment: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
    if (options?.allowAlignDetect !== false && containerWidth > 40 && textW < containerWidth * 0.88) {
      const leftGap = minL - containerLeft;
      const rightGap = containerLeft + containerWidth - maxR;
      if (leftGap > 18 && rightGap > 18 && Math.abs(leftGap - rightGap) <= Math.max(18, containerWidth * 0.14)) {
        alignment = AlignmentType.CENTER;
      } else if (leftGap > rightGap * 2.2 && rightGap <= 28 && leftGap >= 30) {
        alignment = AlignmentType.RIGHT;
      }
    }

    const children: TextRun[] = [];
    for (let i = 0; i < lineRuns.length; i++) {
      const r = lineRuns[i];
      let text = r.str;
      if (i > 0) {
        const prev = lineRuns[i - 1];
        const gap = r.left - prev.right;
        const prevText = prev.str;
        if (gap > Math.max(1.2, r.fontSize * 0.14) && !prevText.endsWith(' ') && !text.startsWith(' ')) {
          children.push(
            new TextRun({
              text: ' ',
              font: r.fontFamily,
              size: Math.max(12, Math.round(r.fontSize * 2)),
            })
          );
        }
      }
      children.push(
        new TextRun({
          text,
          font: r.fontFamily,
          size: Math.max(12, Math.round(r.fontSize * 2)),
          bold: r.bold,
          italics: r.italic,
          color: normalizeHex(r.colorHex),
        })
      );
    }

    const prevLineY = lineIdx > 0 ? lines[lineIdx - 1][0].baselineY : lineRuns[0].baselineY;
    const lineGap = lineIdx > 0 ? Math.max(0, lineRuns[0].baselineY - prevLineY - lineRuns[0].fontSize * 1.1) : 0;

    return new Paragraph({
      alignment,
      spacing: {
        before: lineIdx === 0 ? options?.spaceBeforeTwips ?? 0 : Math.min(240, Math.round(lineGap * 16)),
        after: lineIdx === lines.length - 1 ? options?.spaceAfterTwips ?? 20 : 20,
      },
      children,
    });
  });
}

function splitLineIntoColumns(lineRuns: PdfTextRun[]): PdfTextRun[][] {
  const sorted = [...lineRuns].sort((a, b) => a.left - b.left);
  const cols: PdfTextRun[][] = [];
  for (const r of sorted) {
    const prevCol = cols[cols.length - 1];
    if (!prevCol) {
      cols.push([r]);
      continue;
    }
    const last = prevCol[prevCol.length - 1];
    const gap = r.left - last.right;
    const threshold = Math.max(16, Math.max(last.fontSize, r.fontSize) * 1.7);
    if (gap >= threshold) {
      cols.push([r]);
    } else {
      prevCol.push(r);
    }
  }
  return cols;
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_TABLE_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function buildTableFromGrid(
  grid: TableGrid,
  allRects: PdfRect[],
  assignedRuns: PdfTextRun[],
  gridImages: PdfImageBox[]
): Table {
  const numRows = grid.ys.length - 1;
  const numCols = grid.xs.length - 1;
  const colWidths = Array.from({ length: numCols }, (_, c) =>
    Math.max(120, ptToTwip(grid.xs[c + 1] - grid.xs[c]))
  );

  // Assign each text run to its containing cell (or leftmost cell if it spans across borderless columns)
  const cellRuns: PdfTextRun[][][] = Array.from({ length: numRows }, () =>
    Array.from({ length: numCols }, () => [])
  );
  const spanMap: number[][] = Array.from({ length: numRows }, () => Array(numCols).fill(1));

  for (const r of assignedRuns) {
    const cy = (r.top + r.bottom) / 2;
    let rowIdx = 0;
    for (let ri = 0; ri < numRows; ri++) {
      if (cy >= grid.ys[ri] - 3 && cy <= grid.ys[ri + 1] + 3) {
        rowIdx = ri;
        break;
      }
      if (cy > grid.ys[ri + 1]) rowIdx = Math.min(numRows - 1, ri + 1);
    }
    const cx = (r.left + r.right) / 2;
    let colIdx = 0;
    for (let ci = 0; ci < numCols; ci++) {
      if (cx >= grid.xs[ci] - 3 && cx <= grid.xs[ci + 1] + 3) {
        colIdx = ci;
        break;
      }
      if (cx > grid.xs[ci + 1]) colIdx = Math.min(numCols - 1, ci + 1);
    }
    cellRuns[rowIdx][colIdx].push(r);
  }

  // Detect horizontal merges when a text run spans across a missing vertical divider
  for (let ri = 0; ri < numRows; ri++) {
    for (let ci = 0; ci < numCols; ci++) {
      const runsHere = cellRuns[ri][ci];
      if (runsHere.length === 0) continue;
      const maxRight = Math.max(...runsHere.map((x) => x.right));
      let span = 1;
      while (ci + span < numCols) {
        const nextX = grid.xs[ci + span];
        if (maxRight <= nextX + 4) break;
        const divider = findEdgeBorder(grid.lines, 'v', nextX, grid.ys[ri], grid.ys[ri + 1]);
        if (divider.style !== BorderStyle.NONE) break;
        if (cellRuns[ri][ci + span].length > 0) break;
        span += 1;
      }
      spanMap[ri][ci] = span;
      ci += span - 1;
    }
  }

  const rows: TableRow[] = [];
  for (let ri = 0; ri < numRows; ri++) {
    const y0 = grid.ys[ri];
    const y1 = grid.ys[ri + 1];
    const rowH = Math.max(12, y1 - y0);
    const cells: TableCell[] = [];

    for (let ci = 0; ci < numCols; ci++) {
      const span = spanMap[ri][ci];
      const x0 = grid.xs[ci];
      const x1 = grid.xs[ci + span];
      const cellW = x1 - x0;
      const cellWidthTwips = colWidths.slice(ci, ci + span).reduce((s, v) => s + v, 0);

      const topBorder = findEdgeBorder(grid.lines, 'h', y0, x0, x1);
      const bottomBorder = findEdgeBorder(grid.lines, 'h', y1, x0, x1);
      const leftBorder = findEdgeBorder(grid.lines, 'v', x0, y0, y1);
      const rightBorder = findEdgeBorder(grid.lines, 'v', x1, y0, y1);

      const fillHex = findCellFill(allRects, x0, y0, cellW, rowH);

      const cellContent: Paragraph[] = [];
      const matchingImg = gridImages.find((im) => {
        const icx = im.x + im.w / 2;
        const icy = im.y + im.h / 2;
        return im.pngBytes && icx >= x0 && icx <= x1 && icy >= y0 && icy <= y1;
      });
      if (matchingImg?.pngBytes && cellRuns[ri][ci].length === 0) {
        const drawW = Math.min(cellW - 6, matchingImg.w);
        const drawH = drawW * (matchingImg.h / Math.max(1, matchingImg.w));
        cellContent.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new ImageRun({
                data: matchingImg.pngBytes,
                type: 'png',
                transformation: { width: Math.max(16, drawW * 1.333), height: Math.max(16, drawH * 1.333) },
              }),
            ],
          })
        );
      } else {
        cellContent.push(
          ...runsToParagraphs(cellRuns[ri][ci], x0 + 4, Math.max(12, cellW - 8), {
            spaceBeforeTwips: 20,
            spaceAfterTwips: 20,
          })
        );
      }

      cells.push(
        new TableCell({
          columnSpan: span > 1 ? span : undefined,
          width: { size: cellWidthTwips, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 45, bottom: 45, left: 75, right: 75 },
          shading: fillHex ? { type: ShadingType.CLEAR, color: 'auto', fill: normalizeHex(fillHex) } : undefined,
          borders: {
            top: topBorder.style === BorderStyle.NONE ? NO_BORDER : topBorder,
            bottom: bottomBorder.style === BorderStyle.NONE ? NO_BORDER : bottomBorder,
            left: leftBorder.style === BorderStyle.NONE ? NO_BORDER : leftBorder,
            right: rightBorder.style === BorderStyle.NONE ? NO_BORDER : rightBorder,
          },
          children: cellContent,
        })
      );
      ci += span - 1;
    }

    rows.push(
      new TableRow({
        height: { value: ptToTwip(rowH), rule: HeightRule.ATLEAST },
        children: cells,
      })
    );
  }

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: colWidths.reduce((s, v) => s + v, 0), type: WidthType.DXA },
    columnWidths: colWidths,
    borders: NO_TABLE_BORDERS,
    rows,
  });
}

function buildBannerBoxTable(
  rect: PdfRect,
  runs: PdfTextRun[],
  contentLeft: number,
  contentWidth: number
): Table {
  // Split into multi-column row if text sits in separated horizontal columns inside the banner
  const lineGroups: PdfTextRun[][] = [];
  const sorted = [...runs].sort((a, b) => a.baselineY - b.baselineY || a.left - b.left);
  for (const r of sorted) {
    const prev = lineGroups[lineGroups.length - 1];
    if (prev && Math.abs(prev[0].baselineY - r.baselineY) <= Math.max(4, r.fontSize * 0.55)) {
      prev.push(r);
    } else {
      lineGroups.push([r]);
    }
  }

  const singleLineCols = lineGroups.length === 1 ? splitLineIntoColumns(lineGroups[0]) : [];
  const useTwoCol = lineGroups.length === 1 && singleLineCols.length >= 2;

  const boxWidth = Math.max(contentWidth * 0.25, Math.min(contentWidth, rect.w));
  const totalTwips = ptToTwip(boxWidth);
  const borderSpec =
    rect.strokeHex
      ? {
          style: BorderStyle.SINGLE,
          size: ptToEighthPt(rect.strokeWidth),
          color: normalizeHex(rect.strokeHex, '94A3B8'),
        }
      : NO_BORDER;

  const shading =
    rect.fillHex && !isNearWhite(rect.fillHex)
      ? { type: ShadingType.CLEAR, color: 'auto', fill: normalizeHex(rect.fillHex) }
      : undefined;

  if (useTwoCol) {
    const colCount = singleLineCols.length;
    const widths: number[] = [];
    for (let i = 0; i < colCount; i++) {
      const xStart = i === 0 ? rect.x : (singleLineCols[i - 1][singleLineCols[i - 1].length - 1].right + singleLineCols[i][0].left) / 2;
      const xEnd = i === colCount - 1 ? rect.x + rect.w : (singleLineCols[i][singleLineCols[i].length - 1].right + singleLineCols[i + 1][0].left) / 2;
      widths.push(Math.max(240, ptToTwip(Math.max(12, xEnd - xStart))));
    }
    const sumW = widths.reduce((a, b) => a + b, 0);
    return new Table({
      layout: TableLayoutType.FIXED,
      width: { size: sumW, type: WidthType.DXA },
      columnWidths: widths,
      borders: NO_TABLE_BORDERS,
      rows: [
        new TableRow({
          height: { value: ptToTwip(Math.max(18, rect.h)), rule: HeightRule.ATLEAST },
          children: singleLineCols.map((colRuns, idx) => {
            const xStart = idx === 0 ? rect.x : colRuns[0].left - 6;
            const colW = widths[idx] / 20;
            return new TableCell({
              width: { size: widths[idx], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              margins: { top: 80, bottom: 80, left: 110, right: 110 },
              shading,
              borders: {
                top: borderSpec,
                bottom: borderSpec,
                left: idx === 0 ? borderSpec : NO_BORDER,
                right: idx === colCount - 1 ? borderSpec : NO_BORDER,
              },
              children: runsToParagraphs(colRuns, xStart, colW, {
                allowAlignDetect: idx === colCount - 1,
                spaceBeforeTwips: 0,
                spaceAfterTwips: 0,
              }).map((p, pIdx) =>
                idx === colCount - 1 && pIdx === 0
                  ? new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      spacing: { before: 0, after: 0 },
                      children: colRuns.map(
                        (r) =>
                          new TextRun({
                            text: r.str,
                            font: r.fontFamily,
                            size: Math.max(12, Math.round(r.fontSize * 2)),
                            bold: r.bold,
                            italics: r.italic,
                            color: normalizeHex(r.colorHex),
                          })
                      ),
                    })
                  : p
              ),
            });
          }),
        }),
      ],
    });
  }

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: totalTwips, type: WidthType.DXA },
    columnWidths: [totalTwips],
    borders: NO_TABLE_BORDERS,
    rows: [
      new TableRow({
        height: { value: ptToTwip(Math.max(18, rect.h)), rule: HeightRule.ATLEAST },
        children: [
          new TableCell({
            width: { size: totalTwips, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            shading,
            borders: {
              top: borderSpec,
              bottom: borderSpec,
              left: borderSpec,
              right: borderSpec,
            },
            children: runsToParagraphs(
              runs,
              rect.x > contentLeft ? rect.x + 6 : contentLeft + 6,
              Math.max(24, boxWidth - 12),
              { spaceBeforeTwips: 0, spaceAfterTwips: 0 }
            ),
          }),
        ],
      }),
    ],
  });
}

function buildMultiColumnRowTable(
  rowColsList: Array<{ y: number; cols: PdfTextRun[][] }>,
  contentLeft: number,
  contentWidth: number
): Table {
  // Determine consistent column boundaries from all segments across the grouped lines
  const colStarts = mergeCoords(
    rowColsList.flatMap((row) => row.cols.map((c) => c[0].left)),
    22
  );
  const numCols = Math.max(2, colStarts.length);
  const bounds: number[] = [contentLeft];
  for (let i = 1; i < numCols; i++) {
    bounds.push(Math.max(bounds[i - 1] + 24, colStarts[i] - 6));
  }
  bounds.push(Math.max(bounds[bounds.length - 1] + 36, contentLeft + contentWidth));
  const colWidths = bounds.slice(0, -1).map((b, i) => Math.max(200, ptToTwip(bounds[i + 1] - b)));

  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: colWidths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: colWidths,
    borders: NO_TABLE_BORDERS,
    rows: rowColsList.map((row) => {
      const buckets: PdfTextRun[][] = Array.from({ length: numCols }, () => []);
      for (const seg of row.cols) {
        const sx = seg[0].left;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let ci = 0; ci < numCols; ci++) {
          const dist = Math.abs(sx - colStarts[ci]);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = ci;
          }
        }
        buckets[bestIdx].push(...seg);
      }
      return new TableRow({
        children: buckets.map((bRuns, ci) =>
          new TableCell({
            width: { size: colWidths[ci], type: WidthType.DXA },
            margins: { top: 20, bottom: 20, left: ci === 0 ? 0 : 60, right: 40 },
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            children: runsToParagraphs(bRuns, bounds[ci], bounds[ci + 1] - bounds[ci], {
              allowAlignDetect: ci === numCols - 1,
              spaceBeforeTwips: 0,
              spaceAfterTwips: 0,
            }),
          })
        ),
      });
    }),
  });
}

function buildSectionForPage(page: ExtractedPdfPage, mode: PdfToDocxMode): ISectionOptions {
  const pageW = Math.max(200, page.widthPt);
  const pageH = Math.max(200, page.heightPt);

  // Visual mode or scanned/image-only page (0 text runs)
  if (page.fullPagePng && (mode === 'visual' || page.textRuns.length === 0)) {
    const marginPt = 0;
    return {
      properties: {
        page: {
          size: { width: ptToTwip(pageW), height: ptToTwip(pageH) },
          margin: { top: marginPt, bottom: marginPt, left: marginPt, right: marginPt },
        },
      },
      children: [
        new Paragraph({
          spacing: { before: 0, after: 0 },
          children: [
            new ImageRun({
              data: page.fullPagePng,
              type: 'png',
              // docx expects px at 96dpi (1 pt = 96/72 = 1.3333 px)
              transformation: {
                width: Math.round((pageW * 96) / 72),
                height: Math.round((pageH * 96) / 72),
              },
            }),
          ],
        }),
      ],
    };
  }

  // Derive tight matching margins from actual page content bounds
  const allXs: number[] = [];
  const allYs: number[] = [];
  for (const r of page.textRuns) {
    allXs.push(r.left, r.right);
    allYs.push(r.top, r.bottom);
  }
  for (const rect of page.rects) {
    allXs.push(rect.x, rect.x + rect.w);
    allYs.push(rect.y, rect.y + rect.h);
  }
  for (const ln of page.lines) {
    allXs.push(ln.x1, ln.x2);
    allYs.push(ln.y1, ln.y2);
  }

  const marginLeft = allXs.length ? Math.max(18, Math.min(48, Math.floor(Math.min(...allXs) - 4))) : 36;
  const marginRight = allXs.length
    ? Math.max(18, Math.min(48, Math.floor(pageW - Math.max(...allXs) - 4)))
    : 36;
  const marginTop = allYs.length ? Math.max(18, Math.min(48, Math.floor(Math.min(...allYs) - 4))) : 36;
  const marginBottom = allYs.length
    ? Math.max(18, Math.min(48, Math.floor(pageH - Math.max(...allYs) - 4)))
    : 36;
  const contentLeft = marginLeft;
  const contentWidth = Math.max(200, pageW - marginLeft - marginRight);

  // 1. Detect bordered table grids
  const { tables, usedLineIndices } = detectTableGrids(page.lines, page.textRuns);
  const consumedRuns = new Set<number>();
  const consumedRects = new Set<number>();

  type FlowItem = { y: number; endY: number; node: Paragraph | Table };
  const flowItems: FlowItem[] = [];

  for (const grid of tables) {
    const gridRuns: PdfTextRun[] = [];
    page.textRuns.forEach((tr, idx) => {
      if (consumedRuns.has(idx)) return;
      const cx = (tr.left + tr.right) / 2;
      const cy = (tr.top + tr.bottom) / 2;
      if (cx >= grid.x - 4 && cx <= grid.x + grid.w + 4 && cy >= grid.y - 4 && cy <= grid.y + grid.h + 4) {
        gridRuns.push(tr);
        consumedRuns.add(idx);
      }
    });
    page.rects.forEach((rect, idx) => {
      const rcx = rect.x + rect.w / 2;
      const rcy = rect.y + rect.h / 2;
      if (rcx >= grid.x - 3 && rcx <= grid.x + grid.w + 3 && rcy >= grid.y - 3 && rcy <= grid.y + grid.h + 3) {
        consumedRects.add(idx);
      }
    });
    flowItems.push({
      y: grid.y,
      endY: grid.y + grid.h,
      node: buildTableFromGrid(grid, page.rects, gridRuns, page.images),
    });
  }

  // 2. Detect shaded banners / colored boxes / bordered callout frames enclosing text
  const boxCandidates = page.rects
    .map((rect, idx) => ({ rect, idx }))
    .filter(({ rect, idx }) => {
      if (consumedRects.has(idx)) return false;
      if (rect.w < 24 || rect.h < 12) return false;
      return Boolean((rect.fillHex && !isNearWhite(rect.fillHex)) || rect.strokeHex);
    })
    .sort((a, b) => a.rect.w * a.rect.h - b.rect.w * b.rect.h);

  for (const { rect, idx } of boxCandidates) {
    const insideRuns: Array<{ tr: PdfTextRun; rIdx: number }> = [];
    page.textRuns.forEach((tr, rIdx) => {
      if (consumedRuns.has(rIdx)) return;
      const cx = (tr.left + tr.right) / 2;
      const cy = (tr.top + tr.bottom) / 2;
      if (cx >= rect.x - 3 && cx <= rect.x + rect.w + 3 && cy >= rect.y - 3 && cy <= rect.y + rect.h + 3) {
        insideRuns.push({ tr, rIdx });
      }
    });
    if (insideRuns.length === 0) continue;
    insideRuns.forEach(({ rIdx }) => consumedRuns.add(rIdx));
    consumedRects.add(idx);
    flowItems.push({
      y: rect.y,
      endY: rect.y + rect.h,
      node: buildBannerBoxTable(
        rect,
        insideRuns.map((x) => x.tr),
        contentLeft,
        contentWidth
      ),
    });
  }

  // 3. Standalone horizontal divider lines not consumed by tables
  page.lines.forEach((ln, idx) => {
    if (usedLineIndices.has(idx)) return;
    if (ln.orientation !== 'h' || ln.x2 - ln.x1 < 36) return;
    flowItems.push({
      y: ln.y1,
      endY: ln.y1 + Math.max(2, ln.widthPt),
      node: new Paragraph({
        spacing: { before: 20, after: 40 },
        border: {
          bottom: {
            style: BorderStyle.SINGLE,
            size: ptToEighthPt(ln.widthPt),
            color: normalizeHex(ln.colorHex, 'CBD5E1'),
          },
        },
        children: [new TextRun({ text: '', size: 4 })],
      }),
    });
  });

  // 4. Standalone embedded raster images outside table grids
  for (const img of page.images) {
    if (!img.pngBytes) continue;
    const insideTable = tables.some(
      (g) =>
        img.x + img.w / 2 >= g.x &&
        img.x + img.w / 2 <= g.x + g.w &&
        img.y + img.h / 2 >= g.y &&
        img.y + img.h / 2 <= g.y + g.h
    );
    if (insideTable) continue;
    flowItems.push({
      y: img.y,
      endY: img.y + img.h,
      node: new Paragraph({
        spacing: { before: 40, after: 40 },
        children: [
          new ImageRun({
            data: img.pngBytes,
            type: 'png',
            transformation: {
              width: Math.max(24, Math.min((contentWidth * 96) / 72, (img.w * 96) / 72)),
              height: Math.max(16, (img.h * 96) / 72),
            },
          }),
        ],
      }),
    });
  }

  // 5. Remaining text runs grouped by baseline Y; preserve multi-column rows as borderless tables!
  const remainingRuns = page.textRuns.filter((_, idx) => !consumedRuns.has(idx));
  const sortedRem = [...remainingRuns].sort((a, b) => {
    const tol = Math.max(3, Math.min(a.fontSize, b.fontSize) * 0.45);
    if (Math.abs(a.baselineY - b.baselineY) <= tol) return a.left - b.left;
    return a.baselineY - b.baselineY;
  });

  const remLines: PdfTextRun[][] = [];
  for (const r of sortedRem) {
    const last = remLines[remLines.length - 1];
    if (
      last &&
      Math.abs(last[0].baselineY - r.baselineY) <= Math.max(3, Math.min(last[0].fontSize, r.fontSize) * 0.48)
    ) {
      last.push(r);
    } else {
      remLines.push([r]);
    }
  }

  // Buffer consecutive multi-column lines so they share a crisp aligned column grid
  let multiColBuffer: Array<{ y: number; endY: number; cols: PdfTextRun[][] }> = [];
  const flushMultiCol = () => {
    if (multiColBuffer.length === 0) return;
    flowItems.push({
      y: multiColBuffer[0].y,
      endY: multiColBuffer[multiColBuffer.length - 1].endY,
      node: buildMultiColumnRowTable(multiColBuffer, contentLeft, contentWidth),
    });
    multiColBuffer = [];
  };

  for (const lineRuns of remLines) {
    const lineY = Math.min(...lineRuns.map((r) => r.top));
    const lineEndY = Math.max(...lineRuns.map((r) => r.bottom));
    const cols = splitLineIntoColumns(lineRuns);

    if (cols.length >= 2) {
      const prev = multiColBuffer[multiColBuffer.length - 1];
      if (prev && lineY - prev.endY <= 26) {
        multiColBuffer.push({ y: lineY, endY: lineEndY, cols });
      } else {
        flushMultiCol();
        multiColBuffer.push({ y: lineY, endY: lineEndY, cols });
      }
    } else {
      flushMultiCol();
      const paras = runsToParagraphs(lineRuns, contentLeft, contentWidth, {
        spaceBeforeTwips: 20,
        spaceAfterTwips: 20,
      });
      paras.forEach((p, idx) => {
        flowItems.push({ y: lineY + idx * 0.1, endY: lineEndY, node: p });
      });
    }
  }
  flushMultiCol();

  // Sort everything cleanly top-to-bottom and add proportional vertical spacing gaps
  flowItems.sort((a, b) => a.y - b.y);
  const children: Array<Paragraph | Table> = [];
  for (let i = 0; i < flowItems.length; i++) {
    const cur = flowItems[i];
    if (i > 0) {
      const gapPt = cur.y - flowItems[i - 1].endY;
      if (gapPt >= 10) {
        children.push(
          new Paragraph({
            spacing: { before: 0, after: Math.min(360, Math.round(gapPt * 10)) },
            children: [new TextRun({ text: '', size: 4 })],
          })
        );
      }
    }
    children.push(cur.node);
  }

  return {
    properties: {
      page: {
        size: { width: ptToTwip(pageW), height: ptToTwip(pageH) },
        margin: {
          top: ptToTwip(marginTop),
          bottom: ptToTwip(marginBottom),
          left: ptToTwip(marginLeft),
          right: ptToTwip(marginRight),
        },
      },
    },
    children: children.length > 0 ? children : [new Paragraph({ text: '' })],
  };
}

/**
 * Pure builder (works in both browser and Node.js) that turns extracted PDF page layouts
 * into a styled Word (.docx) Document preserving tables, borders, colors, and columns.
 */
export function buildDocxDocumentFromPages(
  title: string,
  pages: ExtractedPdfPage[],
  mode: PdfToDocxMode = 'layout'
): Document {
  return new Document({
    title,
    creator: 'Yadvi Galaxy PDF to Word Engine',
    sections: pages.map((page) => buildSectionForPage(page, mode)),
  });
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Canvas snapshot failed'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * High-fidelity browser converter: converts PDF bytes to an editable Word (.docx) Blob
 * preserving tables, borders, background/fill colors, text colors, fonts, multi-column rows,
 * embedded images, and page dimensions.
 */
export async function convertPdfToDocxWithLayout(
  pdfBytes: Uint8Array,
  title: string,
  options?: { mode?: PdfToDocxMode; onProgress?: (msg: string) => void }
): Promise<{
  blob: Blob;
  pageCount: number;
  tableCount: number;
  coloredBoxCount: number;
}> {
  const mode: PdfToDocxMode = options?.mode || 'layout';
  const onProgress = options?.onProgress;
  const pdfjsLib = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const { openPdfDocumentSafely } = await import('./pdfEngine');
  const pdf = await openPdfDocumentSafely(pdfBytes, pdfjsLib);
  const pages: ExtractedPdfPage[] = [];
  let tableCount = 0;
  let coloredBoxCount = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    onProgress?.(`Analyzing layout, borders & colors (page ${p}/${pdf.numPages})...`);
    const page = await pdf.getPage(p);
    const extracted = await extractPageLayout(page, pdfjsLib, p);

    const detected = detectTableGrids(extracted.lines, extracted.textRuns);
    tableCount += detected.tables.length;
    coloredBoxCount += extracted.rects.filter((r) => r.fillHex && !isNearWhite(r.fillHex)).length;

    // Render page canvas when in visual mode, scanned page (0 text), or when cropping embedded images
    const needsCanvas =
      mode === 'visual' || extracted.textRuns.length === 0 || extracted.images.length > 0;
    if (needsCanvas && typeof document !== 'undefined') {
      const renderScale = mode === 'visual' ? 2.0 : 1.75;
      const vp = page.getViewport({ scale: renderScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(vp.width));
      canvas.height = Math.max(1, Math.ceil(vp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas, background: '#ffffff' }).promise;

        if (mode === 'visual' || extracted.textRuns.length === 0) {
          extracted.fullPagePng = await canvasToPngBytes(canvas);
        } else {
          // Crop embedded image regions cleanly from the rendered page
          for (const imgBox of extracted.images.slice(0, 12)) {
            const sx = Math.max(0, Math.floor(imgBox.x * renderScale));
            const sy = Math.max(0, Math.floor(imgBox.y * renderScale));
            const sw = Math.max(1, Math.min(canvas.width - sx, Math.ceil(imgBox.w * renderScale)));
            const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(imgBox.h * renderScale)));
            if (sw < 12 || sh < 12) continue;
            const crop = document.createElement('canvas');
            crop.width = sw;
            crop.height = sh;
            const cctx = crop.getContext('2d');
            if (cctx) {
              cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
              imgBox.pngBytes = await canvasToPngBytes(crop);
            }
          }
        }
      }
    }

    pages.push(extracted);
  }

  onProgress?.('Building Word (.docx) with borders, colors & tables...');
  const doc = buildDocxDocumentFromPages(title, pages, mode);
  const blob = await Packer.toBlob(doc);
  return {
    blob,
    pageCount: pages.length,
    tableCount,
    coloredBoxCount,
  };
}
