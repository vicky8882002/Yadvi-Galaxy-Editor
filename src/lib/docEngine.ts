import mammoth from 'mammoth';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  ImageRun,
} from 'docx';
import { PDFDocument } from 'pdf-lib';
import { loadGoogleFont } from '../data/googleFonts';

export type WordBlockType = 'h1' | 'h2' | 'h3' | 'p' | 'bullet' | 'numbered' | 'quote' | 'image';

export interface WordBlock {
  id: string;
  type: WordBlockType;
  text: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  bold?: boolean;
  fontWeight?: '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  color?: string;
  highlightColor?: string;
  fontSize?: number;
  lineHeight?: number;
  letterSpacing?: number; // in em
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  imageSrc?: string;
  imageWidthPct?: number; // 25..100
}

export async function parseDocxFile(file: File): Promise<{ blocks: WordBlock[]; rawText: string; html: string }> {
  const buffer = await file.arrayBuffer();
  const [htmlRes, rawRes] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer: buffer }),
    mammoth.extractRawText({ arrayBuffer: buffer }),
  ]);

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(htmlRes.value, 'text/html');
  const blocks: WordBlock[] = [];

  const pushEl = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'img') {
      const src = el.getAttribute('src');
      if (src) {
        blocks.push({
          id: crypto.randomUUID(),
          type: 'image',
          text: el.getAttribute('alt') || 'Embedded image',
          imageSrc: src,
          imageWidthPct: 80,
          align: 'center',
        });
      }
      return;
    }

    const txt = (el.textContent || '').trim();
    if (!txt && !el.querySelector('img')) return;

    if (tag === 'h1') {
      blocks.push({ id: crypto.randomUUID(), type: 'h1', text: txt, bold: true });
    } else if (tag === 'h2') {
      blocks.push({ id: crypto.randomUUID(), type: 'h2', text: txt, bold: true });
    } else if (tag === 'h3' || tag === 'h4') {
      blocks.push({ id: crypto.randomUUID(), type: 'h3', text: txt, bold: true });
    } else if (tag === 'li') {
      blocks.push({ id: crypto.randomUUID(), type: 'bullet', text: txt });
    } else if (tag === 'blockquote') {
      blocks.push({ id: crypto.randomUUID(), type: 'quote', text: txt, italic: true });
    } else if (tag === 'ul' || tag === 'ol') {
      Array.from(el.children).forEach(pushEl);
    } else {
      const nestedImg = el.querySelector('img');
      if (txt) {
        blocks.push({ id: crypto.randomUUID(), type: 'p', text: txt });
      }
      if (nestedImg) {
        pushEl(nestedImg);
      }
    }
  };

  Array.from(parsedDoc.body.children).forEach(pushEl);

  if (blocks.length === 0) {
    const lines = rawRes.value.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      blocks.push({ id: crypto.randomUUID(), type: 'p', text: line });
    }
  }

  return { blocks, rawText: rawRes.value, html: htmlRes.value };
}

function hexNoHash(hex?: string): string {
  const clean = (hex || '#0f172a').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  return '0F172A';
}

function mapAlignment(align?: 'left' | 'center' | 'right' | 'justify') {
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

function applyBlockCase(text: string, mode?: 'none' | 'uppercase' | 'lowercase' | 'capitalize'): string {
  if (!mode || mode === 'none') return text;
  if (mode === 'uppercase') return text.toUpperCase();
  if (mode === 'lowercase') return text.toLowerCase();
  return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
}

async function dataUrlToPngBuffer(src: string): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 600;
    canvas.height = img.naturalHeight || 400;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0);
    const pngUrl = canvas.toDataURL('image/png');
    const res = await fetch(pngUrl);
    const ab = await res.arrayBuffer();
    return { bytes: new Uint8Array(ab), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

export async function exportBlocksToDocx(
  title: string,
  blocks: WordBlock[],
  defaultFont = 'Plus Jakarta Sans'
): Promise<Blob> {
  const children: Paragraph[] = [];

  let numCounter = 0;

  for (const b of blocks) {
    if (b.type === 'numbered') {
      numCounter += 1;
    } else {
      numCounter = 0;
    }

    if (b.type === 'image' && b.imageSrc) {
      const converted = await dataUrlToPngBuffer(b.imageSrc);
      if (converted) {
        const targetW = Math.round(520 * ((b.imageWidthPct ?? 80) / 100));
        const targetH = Math.round(targetW * (converted.height / Math.max(1, converted.width)));
        children.push(
          new Paragraph({
            alignment: mapAlignment(b.align || 'center'),
            spacing: { before: 120, after: 160 },
            children: [
              new ImageRun({
                data: converted.bytes,
                type: 'png',
                transformation: { width: targetW, height: targetH },
              }),
            ],
          })
        );
      }
      continue;
    }

    const baseSize =
      b.fontSize
        ? Math.round(b.fontSize * 1.5)
        : b.type === 'h1'
        ? 40
        : b.type === 'h2'
        ? 30
        : b.type === 'h3'
        ? 24
        : 22;

    const rawText = applyBlockCase(b.text, b.textTransform);
    const displayText = b.type === 'numbered' ? `${numCounter}. ${rawText}` : rawText;
    const hasHighlight = Boolean(b.highlightColor && b.highlightColor !== 'transparent');

    const run = new TextRun({
      text: displayText,
      font: defaultFont,
      size: baseSize,
      bold:
        b.fontWeight
          ? Number(b.fontWeight) >= 600
          : b.bold ?? (b.type === 'h1' || b.type === 'h2' || b.type === 'h3'),
      italics: b.italic ?? b.type === 'quote',
      underline: b.underline ? {} : undefined,
      strike: b.strikethrough || undefined,
      color: hexNoHash(b.color),
      characterSpacing: b.letterSpacing ? Math.round(b.letterSpacing * 200) : undefined,
      shading: hasHighlight ? { fill: hexNoHash(b.highlightColor) } : undefined,
    });

    children.push(
      new Paragraph({
        heading:
          b.type === 'h1'
            ? HeadingLevel.HEADING_1
            : b.type === 'h2'
            ? HeadingLevel.HEADING_2
            : b.type === 'h3'
            ? HeadingLevel.HEADING_3
            : undefined,
        bullet: b.type === 'bullet' ? { level: 0 } : undefined,
        alignment: mapAlignment(b.align),
        indent: b.type === 'quote' || b.type === 'numbered' ? { left: 480 } : undefined,
        spacing: {
          before: b.type === 'h1' ? 240 : b.type === 'h2' ? 180 : 80,
          after: b.type === 'h1' ? 140 : 100,
          line: Math.round((b.lineHeight ?? 1.4) * 240),
        },
        children: [run],
      })
    );
  }

  const doc = new Document({
    title,
    creator: 'Yadvi Galaxy Document Studio',
    sections: [
      {
        properties: {},
        children: children.length > 0 ? children : [new Paragraph({ text: '' })],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

export async function exportTextPagesToDocx(title: string, pageTexts: string[]): Promise<Blob> {
  const blocks: WordBlock[] = [];
  if (title.trim()) {
    blocks.push({ id: 't', type: 'h1', text: title.trim() });
  }
  pageTexts.forEach((pt, idx) => {
    if (idx > 0) {
      blocks.push({ id: `sep-${idx}`, type: 'h3', text: `Page ${idx + 1}`, color: '#64748B' });
    }
    pt.split('\n').forEach((line, lIdx) => {
      const t = line.trim();
      if (t) {
        blocks.push({ id: `p-${idx}-${lIdx}`, type: 'p', text: t });
      }
    });
  });
  return exportBlocksToDocx(title, blocks, 'Calibri');
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW || !cur) {
      cur = cand;
    } else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Renders rich Word document blocks cleanly to paginated A4 canvas images.
 * Powers both Word → PDF and Word → Images (.png / .jpg).
 */
export async function renderWordBlocksToImages(
  blocks: WordBlock[],
  fontFamily: string,
  format: 'image/png' | 'image/jpeg' = 'image/png',
  dpi = 150
): Promise<Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }>> {
  const uniqueWeights = new Set<string>(blocks.map((b) => b.fontWeight || (b.bold ? '700' : '400')));
  await Promise.all(Array.from(uniqueWeights).map((w) => loadGoogleFont(fontFamily, w)));
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const pageW = 794; // A4 logical px at 96dpi
  const pageH = 1123;
  const scale = dpi / 96;
  const marginX = 64;
  const marginY = 64;
  const maxW = pageW - marginX * 2;

  const canvases: HTMLCanvasElement[] = [];

  const createPageCanvas = () => {
    const c = document.createElement('canvas');
    c.width = Math.round(pageW * scale);
    c.height = Math.round(pageH * scale);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(scale, scale);
    canvases.push(c);
    return ctx;
  };

  let ctx = createPageCanvas();
  let y = marginY;

  let numberedIdx = 0;
  for (const b of blocks) {
    if (b.type === 'numbered') numberedIdx += 1;
    else numberedIdx = 0;

    if (b.type === 'image' && b.imageSrc) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej();
          img.src = b.imageSrc!;
        });
        const drawW = maxW * ((b.imageWidthPct ?? 80) / 100);
        const drawH = drawW * (img.naturalHeight / Math.max(1, img.naturalWidth));
        const clampedH = Math.min(drawH, pageH - marginY * 2 - 40);
        const clampedW = clampedH < drawH ? clampedH * (img.naturalWidth / Math.max(1, img.naturalHeight)) : drawW;
        if (y + clampedH > pageH - marginY) {
          ctx = createPageCanvas();
          y = marginY;
        }
        let ix = marginX;
        if (b.align === 'center') ix = marginX + (maxW - clampedW) / 2;
        if (b.align === 'right') ix = marginX + maxW - clampedW;
        ctx.drawImage(img, ix, y, clampedW, clampedH);
        y += clampedH + 18;
      } catch {
        // skip unreadable image
      }
      continue;
    }

    const size =
      b.fontSize ?? (b.type === 'h1' ? 30 : b.type === 'h2' ? 22 : b.type === 'h3' ? 17 : 14);
    const weight =
      b.fontWeight || (b.bold || b.type === 'h1' || b.type === 'h2' || b.type === 'h3' ? '700' : '400');
    const style = b.italic || b.type === 'quote' ? 'italic' : 'normal';
    const lh = size * (b.lineHeight ?? 1.5);
    const indent = b.type === 'bullet' || b.type === 'numbered' || b.type === 'quote' ? 26 : 0;

    ctx.font = `${style} ${weight} ${size}px "${fontFamily}", sans-serif`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        `${(b.letterSpacing ?? 0) * size}px`;
    }
    ctx.fillStyle = b.color || (b.type === 'quote' ? '#475569' : '#0f172a');
    ctx.textBaseline = 'top';
    const lines = wrapText(ctx, applyBlockCase(b.text, b.textTransform), maxW - indent);

    const blockHeight = lines.length * lh + 12;
    if (y + Math.min(blockHeight, lh * 2) > pageH - marginY) {
      ctx = createPageCanvas();
      y = marginY;
    }

    if (b.type === 'quote') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(marginX + 6, y + 2, 3, Math.max(lh, lines.length * lh - 2));
      ctx.fillStyle = b.color || '#475569';
    }

    const rawAlign = b.align || 'left';
    const canvasAlign: CanvasTextAlign = rawAlign === 'justify' ? 'left' : rawAlign;

    lines.forEach((line, idx) => {
      if (y + lh > pageH - marginY) {
        ctx = createPageCanvas();
        y = marginY;
        ctx.font = `${style} ${weight} ${size}px "${fontFamily}", sans-serif`;
        ctx.fillStyle = b.color || (b.type === 'quote' ? '#475569' : '#0f172a');
        ctx.textBaseline = 'top';
      }
      if (b.type === 'bullet' && idx === 0) {
        ctx.textAlign = 'left';
        ctx.fillText('•', marginX + 6, y);
      }
      if (b.type === 'numbered' && idx === 0) {
        ctx.textAlign = 'left';
        ctx.fillText(`${numberedIdx}.`, marginX + 2, y);
      }
      const lineMaxW = maxW - indent;
      const metrics = ctx.measureText(line);
      let tx = marginX + indent;
      if (canvasAlign === 'center') tx = marginX + maxW / 2;
      if (canvasAlign === 'right') tx = marginX + maxW;

      const isLastLine = idx === lines.length - 1;
      const words = line.trim().split(/\s+/);
      const drawW = rawAlign === 'justify' && !isLastLine && words.length > 1 ? lineMaxW : metrics.width;
      let hx = tx;
      if (canvasAlign === 'center') hx = tx - drawW / 2;
      if (canvasAlign === 'right') hx = tx - drawW;

      if (b.highlightColor && b.highlightColor !== 'transparent' && line.trim()) {
        const prevFill = ctx.fillStyle;
        ctx.fillStyle = b.highlightColor;
        ctx.fillRect(hx - 2, y, drawW + 4, size * 1.18);
        ctx.fillStyle = prevFill;
      }

      ctx.textAlign = canvasAlign;
      if (rawAlign === 'justify' && !isLastLine && words.length > 1) {
        const totalWordsW = words.reduce((acc, wd) => acc + ctx.measureText(wd).width, 0);
        const gap = (lineMaxW - totalWordsW) / (words.length - 1);
        let cx = marginX + indent;
        words.forEach((wd) => {
          ctx.fillText(wd, cx, y);
          cx += ctx.measureText(wd).width + gap;
        });
      } else {
        ctx.fillText(line, tx, y);
      }

      if ((b.underline || b.strikethrough) && line.trim()) {
        ctx.strokeStyle = b.color || (b.type === 'quote' ? '#475569' : '#0f172a');
        ctx.lineWidth = Math.max(1, size / 14);
        if (b.underline) {
          ctx.beginPath();
          ctx.moveTo(hx, y + size + 1);
          ctx.lineTo(hx + drawW, y + size + 1);
          ctx.stroke();
        }
        if (b.strikethrough) {
          ctx.beginPath();
          ctx.moveTo(hx, y + size * 0.54);
          ctx.lineTo(hx + drawW, y + size * 0.54);
          ctx.stroke();
        }
      }
      y += lh;
    });
    ctx.textAlign = 'left';
    y += b.type === 'h1' ? 14 : b.type === 'h2' ? 10 : 8;
  }

  // Footer page numbers
  const results: Array<{ pageNumber: number; blob: Blob; dataUrl: string; width: number; height: number }> = [];
  for (let i = 0; i < canvases.length; i++) {
    const c = canvases[i];
    const pctx = c.getContext('2d')!;
    pctx.fillStyle = '#94a3b8';
    pctx.font = `400 11px "Plus Jakarta Sans", sans-serif`;
    pctx.textAlign = 'center';
    pctx.fillText(`Page ${i + 1} of ${canvases.length}`, pageW / 2, pageH - 28);

    const blob = await new Promise<Blob>((resolve, reject) => {
      c.toBlob((bl) => (bl ? resolve(bl) : reject(new Error('Export failed'))), format, 0.94);
    });
    results.push({
      pageNumber: i + 1,
      blob,
      dataUrl: c.toDataURL(format, 0.94),
      width: c.width,
      height: c.height,
    });
  }

  return results;
}

export async function wordBlocksToPdfBytes(blocks: WordBlock[], fontFamily: string): Promise<Uint8Array> {
  const images = await renderWordBlocksToImages(blocks, fontFamily, 'image/png', 160);
  const pdf = await PDFDocument.create();
  for (const img of images) {
    const bytes = await img.blob.arrayBuffer();
    const embedded = await pdf.embedPng(bytes);
    const page = pdf.addPage([595.28, 841.89]);
    page.drawImage(embedded, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return await pdf.save();
}

export function blocksToPlainText(blocks: WordBlock[]): string {
  let num = 0;
  return blocks
    .map((b) => {
      if (b.type === 'numbered') num += 1;
      else num = 0;
      if (b.type === 'image') return `[Image: ${b.text || 'attachment'}]`;
      const txt = applyBlockCase(b.text, b.textTransform);
      if (b.type === 'bullet') return `• ${txt}`;
      if (b.type === 'numbered') return `${num}. ${txt}`;
      return txt;
    })
    .join('\n\n');
}

export function blocksToCleanHtml(title: string, blocks: WordBlock[], fontFamily: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  let num = 0;
  const body = blocks
    .map((b) => {
      if (b.type === 'numbered') num += 1;
      else num = 0;
      const deco = [b.underline ? 'underline' : '', b.strikethrough ? 'line-through' : '']
        .filter(Boolean)
        .join(' ');
      const styles = [
        `text-align:${b.align || 'left'}`,
        `color:${b.color || '#0f172a'}`,
        b.highlightColor && b.highlightColor !== 'transparent' ? `background-color:${b.highlightColor}` : '',
        b.fontSize ? `font-size:${b.fontSize}px` : '',
        b.lineHeight ? `line-height:${b.lineHeight}` : '',
        b.letterSpacing ? `letter-spacing:${b.letterSpacing}em` : '',
        b.fontWeight ? `font-weight:${b.fontWeight}` : b.bold ? 'font-weight:700' : '',
        b.italic ? 'font-style:italic' : '',
        deco ? `text-decoration:${deco}` : '',
        b.textTransform && b.textTransform !== 'none' ? `text-transform:${b.textTransform}` : '',
      ]
        .filter(Boolean)
        .join(';');
      if (b.type === 'h1') return `<h1 style="${styles}">${esc(b.text)}</h1>`;
      if (b.type === 'h2') return `<h2 style="${styles}">${esc(b.text)}</h2>`;
      if (b.type === 'h3') return `<h3 style="${styles}">${esc(b.text)}</h3>`;
      if (b.type === 'quote') return `<blockquote style="${styles}">${esc(b.text)}</blockquote>`;
      if (b.type === 'bullet') return `<p style="${styles}">&bull; ${esc(b.text)}</p>`;
      if (b.type === 'numbered') return `<p style="${styles}">${num}. ${esc(b.text)}</p>`;
      if (b.type === 'image' && b.imageSrc) {
        return `<p style="text-align:${b.align || 'center'}"><img src="${esc(b.imageSrc)}" alt="${esc(b.text)}" style="max-width:${b.imageWidthPct ?? 80}%;height:auto;" /></p>`;
      }
      return `<p style="${styles}">${esc(b.text)}</p>`;
    })
    .join('\n');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>${esc(title)}</title><style>body{font-family:"${esc(fontFamily)}",sans-serif;max-width:760px;margin:48px auto;line-height:1.6;padding:0 24px;color:#0f172a;}blockquote{border-left:3px solid #cbd5e1;padding-left:16px;color:#475569;}</style></head><body>${body}</body></html>`;
}
