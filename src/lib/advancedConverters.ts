import { Mp3Encoder } from '@breezystack/lamejs';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { createWorker } from 'tesseract.js';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { extractPdfTextByPage, renderPdfToImages } from './pdfEngine';
import type { ConversionResult } from './universalConverter';

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'converted';
}

function floatTo16BitPCM(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/**
 * Real MP3 encoding via Web Audio API + @breezystack/lamejs.
 * Works for WAV, M4A, AAC, FLAC, OGG, OPUS, and Video → MP3 (when browser decodes input).
 */
export async function encodeAudioOrVideoToMp3(
  file: File,
  kbps = 128,
  onProgress?: (msg: string) => void
): Promise<ConversionResult> {
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) throw new Error('Web Audio API is not available in this browser.');

  onProgress?.('Decoding audio stream...');
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } finally {
    ctx.close().catch(() => undefined);
  }

  const channels = Math.min(2, decoded.numberOfChannels);
  const sampleRate = decoded.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const left = floatTo16BitPCM(decoded.getChannelData(0));
  const right = channels > 1 ? floatTo16BitPCM(decoded.getChannelData(1)) : undefined;

  const blockSize = 1152;
  const chunks: Uint8Array[] = [];
  onProgress?.('Encoding MP3 frames...');

  for (let i = 0; i < left.length; i += blockSize) {
    const leftChunk = left.subarray(i, i + blockSize);
    const buf = right
      ? encoder.encodeBuffer(leftChunk, right.subarray(i, i + blockSize))
      : encoder.encodeBuffer(leftChunk);
    if (buf.length > 0) chunks.push(new Uint8Array(buf));
  }

  const end = encoder.flush();
  if (end.length > 0) chunks.push(new Uint8Array(end));

  const blob = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
  return {
    blob,
    filename: `${baseName(file.name)}.mp3`,
    mimeType: 'audio/mpeg',
    summary: `Encoded ${decoded.duration.toFixed(1)}s audio to MP3 (${kbps} kbps, ${sampleRate} Hz).`,
  };
}

/**
 * Real animated GIF89a encoder from MP4 / MOV / WEBM video files using gifenc.
 */
export async function videoToAnimatedGif(
  file: File,
  onProgress?: (msg: string) => void
): Promise<ConversionResult> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((res, rej) => {
      video.onloadedmetadata = () => res();
      video.onerror = () => rej(new Error('This video codec cannot be decoded in the browser.'));
    });

    const maxW = 480;
    const width = Math.min(maxW, video.videoWidth || 480);
    const height = Math.max(
      2,
      Math.round(width * ((video.videoHeight || 270) / Math.max(1, video.videoWidth || 480)))
    );
    const duration = Math.min(8, Math.max(0.5, video.duration || 3));
    const fps = 6;
    const frameCount = Math.min(36, Math.max(4, Math.floor(duration * fps)));
    const delayMs = Math.round(1000 / fps);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const gif = GIFEncoder();

    for (let i = 0; i < frameCount; i++) {
      onProgress?.(`Encoding GIF frame ${i + 1} of ${frameCount}...`);
      const t = Math.min(Math.max(0, (video.duration || duration) - 0.05), (i / frameCount) * duration);
      await new Promise<void>((res) => {
        video.onseeked = () => res();
        video.currentTime = t;
      });
      ctx.drawImage(video, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);
      const palette = quantize(data, 128);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, width, height, { palette, delay: delayMs, repeat: 0 });
    }

    gif.finish();
    const outBytes = gif.bytes();
    const blob = new Blob([new Uint8Array(outBytes)], { type: 'image/gif' });
    return {
      blob,
      filename: `${baseName(file.name)}.gif`,
      mimeType: 'image/gif',
      summary: `Created animated GIF (${frameCount} frames, ${width}×${height} px, ${fps} fps).`,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Converts any readable image data URL to a PNG data URL via canvas so pdf-lib's embedPng never fails on JPG/WEBP/BMP.
 */
async function ensurePngDataUrl(srcDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Could not decode image file.'));
    img.src = srcDataUrl;
  });
  const w = img.naturalWidth || 800;
  const h = img.naturalHeight || 600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  }
  return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
}

export interface OcrOptions {
  /** Force running Tesseract OCR even if a PDF already contains selectable embedded text */
  forceOcr?: boolean;
}

/**
 * Smart OCR & Text Recognition for editable PDFs, scanned PDFs, hybrid PDFs, and images.
 * - For PDFs containing editable text, extracts native text instantly without failing on remote OCR downloads.
 * - For scanned PDF pages or uploaded images (or when forceOcr is enabled), runs Tesseract.js OCR.
 * - Normalizes all images to PNG before embedding in pdf-lib so JPG/WEBP/BMP inputs succeed reliably.
 */
export async function runOcrConversion(
  file: File,
  outputType: 'searchable-pdf' | 'txt',
  onProgress?: (msg: string) => void,
  options?: OcrOptions
): Promise<ConversionResult> {
  const stem = baseName(file.name);
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const forceOcr = Boolean(options?.forceOcr);

  let nativeTexts: string[] = [];
  let pageDataUrls: Array<{ dataUrl: string; width: number; height: number; pageNumber: number }> = [];
  let pdfBytes: Uint8Array | null = null;

  if (isPdf) {
    pdfBytes = new Uint8Array(await file.arrayBuffer());
    if (!forceOcr) {
      onProgress?.('Checking PDF for existing editable text...');
      nativeTexts = await extractPdfTextByPage(pdfBytes);
    }

    const totalNativeChars = nativeTexts.join('').replace(/\s+/g, '').length;
    const allHaveText =
      !forceOcr &&
      nativeTexts.length > 0 &&
      nativeTexts.every((t) => t.replace(/\s+/g, '').length >= 10);

    // Fast path: PDF already contains crisp editable/searchable text on every page
    if (allHaveText) {
      if (outputType === 'txt') {
        const text = nativeTexts.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
        return {
          blob: new Blob([text], { type: 'text/plain' }),
          filename: `${stem}_extracted.txt`,
          mimeType: 'text/plain',
          summary: `Extracted native editable text directly from ${nativeTexts.length} PDF page(s) (${totalNativeChars} chars).`,
        };
      }

      // Already searchable PDF — return clean copy preserving vector text & sharpness
      const copyDoc = await PDFDocument.load(pdfBytes.slice());
      copyDoc.setModificationDate(new Date());
      const outBytes = await copyDoc.save();
      return {
        blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
        filename: `${stem}_searchable.pdf`,
        mimeType: 'application/pdf',
        summary: `Verified ${nativeTexts.length} PDF page(s) already contain searchable editable text (${totalNativeChars} chars preserved).`,
      };
    }

    onProgress?.('Rendering PDF page(s) for OCR...');
    const rendered = await renderPdfToImages(pdfBytes, 150, 'image/png');
    pageDataUrls = rendered.slice(0, 10).map((p) => ({
      dataUrl: p.dataUrl,
      width: p.width,
      height: p.height,
      pageNumber: p.pageNumber,
    }));
  } else {
    onProgress?.('Preparing image for OCR...');
    const rawDataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error('Could not read image.'));
      r.readAsDataURL(file);
    });
    const pngNorm = await ensurePngDataUrl(rawDataUrl);
    pageDataUrls = [{ ...pngNorm, pageNumber: 1 }];
  }

  // Decide which pages actually need Tesseract OCR
  const finalTexts: string[] = [];
  const pagesNeedingOcr: number[] = [];
  for (let i = 0; i < pageDataUrls.length; i++) {
    const existing = !forceOcr ? (nativeTexts[i] || '').trim() : '';
    if (existing.replace(/\s+/g, '').length >= 10) {
      finalTexts[i] = existing;
    } else {
      finalTexts[i] = '';
      pagesNeedingOcr.push(i);
    }
  }

  let ocrPagesDone = 0;
  if (pagesNeedingOcr.length > 0) {
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      onProgress?.('Starting OCR engine (English)...');
      worker = await createWorker('eng');
      for (const idx of pagesNeedingOcr) {
        onProgress?.(
          `Running OCR on page ${idx + 1} (${ocrPagesDone + 1}/${pagesNeedingOcr.length})...`
        );
        const res = await worker.recognize(pageDataUrls[idx].dataUrl);
        finalTexts[idx] = (res.data.text || '').trim();
        ocrPagesDone += 1;
      }
    } catch (err: any) {
      const detail = err?.message || 'OCR language data could not be downloaded.';
      // If some native pages succeeded, preserve them instead of failing completely
      const anyText = finalTexts.some((t) => t.trim().length > 0);
      if (!anyText) {
        throw new Error(
          `OCR could not process this scanned file (${detail}). Check your internet connection or use a PDF with selectable text.`
        );
      }
    } finally {
      if (worker) {
        await worker.terminate().catch(() => undefined);
      }
    }
  }

  const nativeCount = pageDataUrls.length - pagesNeedingOcr.length;

  if (outputType === 'txt') {
    const text = finalTexts.map((t, i) => `--- Page ${i + 1} ---\n${t || '(No text detected)'}`).join('\n\n');
    const summaryParts = [];
    if (nativeCount > 0) summaryParts.push(`${nativeCount} editable page(s) read directly`);
    if (ocrPagesDone > 0) summaryParts.push(`${ocrPagesDone} page(s) recognized with OCR`);
    return {
      blob: new Blob([text], { type: 'text/plain' }),
      filename: `${stem}_ocr.txt`,
      mimeType: 'text/plain',
      summary: summaryParts.length ? summaryParts.join(' · ') + '.' : `Processed ${pageDataUrls.length} page(s).`,
    };
  }

  // Build searchable PDF: page image + invisible selectable OCR/text layer
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  for (let i = 0; i < pageDataUrls.length; i++) {
    const pg = pageDataUrls[i];
    const pngBytes = await fetch(pg.dataUrl).then((r) => r.arrayBuffer());
    const embedded = await pdf.embedPng(pngBytes);
    const pageW = 595.28;
    const pageH = pageW * (pg.height / Math.max(1, pg.width));
    const page = pdf.addPage([pageW, pageH]);
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });

    const lines = (finalTexts[i] || '').split('\n').filter(Boolean);
    const lineStep = Math.max(10, (pageH - 40) / Math.max(1, lines.length));
    lines.forEach((line, idx) => {
      const safe = line.replace(/[^\x20-\x7E]/g, ' ');
      if (!safe.trim()) return;
      page.drawText(safe.slice(0, 140), {
        x: 20,
        y: Math.max(12, pageH - 24 - idx * lineStep),
        size: 9,
        font,
        color: rgb(0, 0, 0),
        opacity: 0.01, // Invisible selectable text layer
      });
    });
  }

  const outBytes = await pdf.save();
  const summaryParts = [];
  if (nativeCount > 0) summaryParts.push(`${nativeCount} native text page(s)`);
  if (ocrPagesDone > 0) summaryParts.push(`${ocrPagesDone} OCR page(s)`);
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    filename: `${stem}_searchable.pdf`,
    mimeType: 'application/pdf',
    summary: `Created searchable PDF (${summaryParts.join(' + ') || `${pageDataUrls.length} page(s)`}).`,
  };
}

// --- Pure POSIX USTAR TAR.GZ Encoder & Decoder (Zero extra dependencies!) ---
function writeTarString(buf: Uint8Array, offset: number, length: number, str: string) {
  const bytes = new TextEncoder().encode(str);
  buf.set(bytes.subarray(0, length), offset);
}

function writeTarOctal(buf: Uint8Array, offset: number, length: number, value: number) {
  const str = value.toString(8).padStart(length - 1, '0') + '\0';
  writeTarString(buf, offset, length, str);
}

export async function filesToTarGz(files: File[]): Promise<ConversionResult> {
  const blocks: Uint8Array[] = [];

  for (const f of files) {
    const data = new Uint8Array(await f.arrayBuffer());
    const header = new Uint8Array(512);
    const cleanName = f.name.replace(/[^\x20-\x7E]/g, '_').slice(0, 99);
    writeTarString(header, 0, 100, cleanName);
    writeTarOctal(header, 100, 8, 0o644);
    writeTarOctal(header, 108, 8, 0);
    writeTarOctal(header, 116, 8, 0);
    writeTarOctal(header, 124, 12, data.length);
    writeTarOctal(header, 136, 12, Math.floor(Date.now() / 1000));
    writeTarString(header, 148, 8, '        ');
    header[156] = 0x30; // regular file '0'
    writeTarString(header, 257, 6, 'ustar\0');
    writeTarString(header, 263, 2, '00');

    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    writeTarString(header, 148, 8, checksum.toString(8).padStart(6, '0') + '\0 ');

    blocks.push(header);
    blocks.push(data);
    const pad = (512 - (data.length % 512)) % 512;
    if (pad > 0) blocks.push(new Uint8Array(pad));
  }
  blocks.push(new Uint8Array(1024)); // EOF marker

  const totalLen = blocks.reduce((s, b) => s + b.length, 0);
  const tar = new Uint8Array(totalLen);
  let pos = 0;
  for (const b of blocks) {
    tar.set(b, pos);
    pos += b.length;
  }

  let outBlob: Blob;
  let ext = 'tar.gz';
  let mime = 'application/gzip';
  if (typeof CompressionStream === 'function') {
    const cs = new CompressionStream('gzip');
    const stream = new Blob([tar]).stream().pipeThrough(cs);
    outBlob = await new Response(stream).blob();
  } else {
    outBlob = new Blob([tar], { type: 'application/x-tar' });
    ext = 'tar';
    mime = 'application/x-tar';
  }

  return {
    blob: outBlob,
    filename: `${baseName(files[0].name)}_archive.${ext}`,
    mimeType: mime,
    summary: `Archived ${files.length} file(s) into genuine .${ext} format.`,
  };
}

export async function tarGzToZip(file: File): Promise<ConversionResult> {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('This browser does not support native gzip decompression.');
  }
  const ds = new DecompressionStream('gzip');
  const rawTar = new Uint8Array(await new Response(file.stream().pipeThrough(ds)).arrayBuffer());
  const dec = new TextDecoder();
  const zip = new JSZip();
  let offset = 0;
  let count = 0;

  while (offset + 512 <= rawTar.length) {
    const header = rawTar.subarray(offset, offset + 512);
    const rawName = dec.decode(header.subarray(0, 100)).replace(/\0.*$/, '').trim();
    if (!rawName) break;
    const sizeOct = dec.decode(header.subarray(124, 136)).replace(/\0.*$/, '').trim();
    const size = parseInt(sizeOct, 8) || 0;
    const typeFlag = header[156];
    const start = offset + 512;
    if (size < 0 || start + size > rawTar.length) break;
    const safeName = rawName
      .replace(/\\/g, '/')
      .split('/')
      .filter((seg) => seg && seg !== '.' && seg !== '..')
      .join('/');
    const content = rawTar.subarray(start, start + size);
    if ((typeFlag === 0x30 || typeFlag === 0) && safeName) {
      zip.file(safeName, content);
      count += 1;
    }
    offset = start + Math.ceil(size / 512) * 512;
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  return {
    blob,
    filename: `${baseName(file.name)}.zip`,
    mimeType: 'application/zip',
    summary: `Converted TAR.GZ archive containing ${count} file(s) into ZIP.`,
  };
}

export async function pdfToOpenDocumentFormat(
  file: File,
  format: 'odt' | 'ods' | 'odp'
): Promise<ConversionResult> {
  const stem = baseName(file.name);
  const pages = await extractPdfTextByPage(new Uint8Array(await file.arrayBuffer()));

  if (format === 'ods') {
    const wb = XLSX.utils.book_new();
    pages.forEach((p, idx) => {
      const rows = p
        .split('\n')
        .filter(Boolean)
        .map((line) => line.split(/\s{2,}|\t/).map((c) => c.trim()));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows.length ? rows : [['']]), `Page_${idx + 1}`);
    });
    const out = XLSX.write(wb, { bookType: 'ods', type: 'array' });
    return {
      blob: new Blob([out], { type: 'application/vnd.oasis.opendocument.spreadsheet' }),
      filename: `${stem}.ods`,
      mimeType: 'application/vnd.oasis.opendocument.spreadsheet',
      summary: `Converted ${pages.length} PDF page(s) to OpenDocument Spreadsheet (.ods).`,
    };
  }

  const mime =
    format === 'odp'
      ? 'application/vnd.oasis.opendocument.presentation'
      : 'application/vnd.oasis.opendocument.text';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const zip = new JSZip();
  zip.file('mimetype', mime, { compression: 'STORE' });
  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`
  );
  const inner =
    format === 'odp'
      ? `<office:presentation>${pages
          .map(
            (p, i) =>
              `<draw:page draw:name="Slide${i + 1}"><draw:frame><draw:text-box><text:p>${esc(p)}</text:p></draw:text-box></draw:frame></draw:page>`
          )
          .join('')}</office:presentation>`
      : `<office:text>${pages
          .flatMap((p) => p.split('\n').filter(Boolean))
          .map((l) => `<text:p>${esc(l)}</text:p>`)
          .join('')}</office:text>`;
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" office:version="1.2"><office:body>${inner}</office:body></office:document-content>`
  );
  const blob = await zip.generateAsync({ type: 'blob', mimeType: mime });
  return {
    blob,
    filename: `${stem}.${format}`,
    mimeType: mime,
    summary: `Exported ${pages.length} PDF page(s) to OpenDocument (.${format}).`,
  };
}
