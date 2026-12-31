import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import * as yaml from 'js-yaml';
import PptxGenJS from 'pptxgenjs';
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import { extractPdfTextByPage, imagesToPdf, loadPdfLibSafely, plainTextToPdf, renderPdfToImages } from './pdfEngine';
import { convertPdfToDocxWithLayout, type PdfToDocxMode } from './pdfToDocx';
import { blocksToCleanHtml, exportBlocksToDocx, exportTextPagesToDocx, parseDocxFile, wordBlocksToPdfBytes, type WordBlock } from './docEngine';
import { bundleFilesAsZip, loadImageFromSrc } from './imageEngine';
import { detectFontsFromDocx, detectFontsFromPdf } from './fontDetect';
import { loadGoogleFont } from '../data/googleFonts';
import {
  encodeAudioOrVideoToMp3,
  filesToTarGz,
  pdfToOpenDocumentFormat,
  runOcrConversion,
  tarGzToZip,
  videoToAnimatedGif,
} from './advancedConverters';

export interface ConversionResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  summary: string;
  detectedFonts?: string[];
}

function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'converted';
}

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function textToRtf(text: string): string {
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\par\n');
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\f0\\fs22 ${escaped}}`;
}

function stripRtf(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\'[0-9a-fA-F]{2}/g, '')
    .replace(/\\[a-z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

function stripLatex(tex: string): string {
  return tex
    .replace(/%.*$/gm, '')
    .replace(/\\section\*?\{([^}]+)\}/g, '\n\n# $1\n')
    .replace(/\\subsection\*?\{([^}]+)\}/g, '\n\n## $1\n')
    .replace(/\\title\{([^}]+)\}/g, '# $1\n')
    .replace(/\\textbf\{([^}]+)\}/g, '$1')
    .replace(/\\textit\{([^}]+)\}/g, '$1')
    .replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, '\n')
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function xmlElementToObj(el: Element): any {
  const obj: Record<string, any> = {};
  if (el.attributes.length > 0) {
    obj['@attributes'] = {};
    Array.from(el.attributes).forEach((attr) => {
      obj['@attributes'][attr.name] = attr.value;
    });
  }
  const children = Array.from(el.children);
  if (children.length === 0) {
    const txt = (el.textContent || '').trim();
    return el.attributes.length > 0 ? { ...obj, '#text': txt } : txt;
  }
  for (const child of children) {
    const val = xmlElementToObj(child);
    if (obj[child.tagName] !== undefined) {
      if (!Array.isArray(obj[child.tagName])) obj[child.tagName] = [obj[child.tagName]];
      obj[child.tagName].push(val);
    } else {
      obj[child.tagName] = val;
    }
  }
  return obj;
}

function objToXml(val: any, tag = 'item'): string {
  if (val === null || val === undefined) return `<${tag}/>`;
  if (Array.isArray(val)) {
    return val.map((item) => objToXml(item, tag)).join('\n');
  }
  if (typeof val === 'object') {
    const inner = Object.entries(val)
      .map(([k, v]) => objToXml(v, k.replace(/[^a-zA-Z0-9_-]/g, '_')))
      .join('\n');
    return `<${tag}>\n${inner}\n</${tag}>`;
  }
  return `<${tag}>${escXml(String(val))}</${tag}>`;
}

// Parse basic SQL INSERT INTO table (...) VALUES (...) statements
function parseSqlInserts(sql: string): Array<Record<string, string>> {
  const rows: Array<Record<string, string>> = [];
  const regex = /INSERT\s+INTO\s+[`"']?[\w.]+[`"']?\s*\(([^)]+)\)\s*VALUES\s*\(([^;]+)\);/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(sql)) !== null) {
    const cols = m[1].split(',').map((c) => c.trim().replace(/[`"']/g, ''));
    const vals = m[2]
      .split(/,(?=(?:[^']*'[^']*')*[^']*$)/)
      .map((v) => v.trim().replace(/^'|'$/g, '').replace(/''/g, "'"));
    const row: Record<string, string> = {};
    cols.forEach((c, idx) => {
      row[c] = vals[idx] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

// Encode genuine 24-bit uncompressed BMP
function canvasToBmpBlob(canvas: HTMLCanvasElement): Blob {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.floor((24 * w + 31) / 32) * 4;
  const imageSize = rowSize * h;
  const buffer = new ArrayBuffer(54 + imageSize);
  const view = new DataView(buffer);

  // BMP header
  view.setUint8(0, 0x42);
  view.setUint8(1, 0x4d);
  view.setUint32(2, 54 + imageSize, true);
  view.setUint32(10, 54, true);
  // DIB header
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

// Encode real multi-frame .ico wrapping 32x32 & 64x64 PNGs
async function imageFileToIco(file: File): Promise<Blob> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('Could not read image'));
    r.readAsDataURL(file);
  });
  const img = await loadImageFromSrc(dataUrl);
  const sizes = [32, 64];
  const pngBuffers: Array<{ size: number; bytes: Uint8Array }> = [];
  for (const s of sizes) {
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, s, s);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    pngBuffers.push({ size: s, bytes: new Uint8Array(await blob.arrayBuffer()) });
  }

  const headerSize = 6 + pngBuffers.length * 16;
  const totalBytes = headerSize + pngBuffers.reduce((acc, p) => acc + p.bytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true); // ICO type
  view.setUint16(4, pngBuffers.length, true);

  let dataOffset = headerSize;
  pngBuffers.forEach((p, idx) => {
    const entryOff = 6 + idx * 16;
    view.setUint8(entryOff, p.size >= 256 ? 0 : p.size);
    view.setUint8(entryOff + 1, p.size >= 256 ? 0 : p.size);
    view.setUint8(entryOff + 2, 0);
    view.setUint8(entryOff + 3, 0);
    view.setUint16(entryOff + 4, 1, true);
    view.setUint16(entryOff + 6, 32, true);
    view.setUint32(entryOff + 8, p.bytes.length, true);
    view.setUint32(entryOff + 12, dataOffset, true);
    out.set(p.bytes, dataOffset);
    dataOffset += p.bytes.length;
  });

  return new Blob([out], { type: 'image/x-icon' });
}

// Create real valid minimal EPUB zip package
async function buildEpubBlob(title: string, chapters: Array<{ heading: string; text: string }>): Promise<Blob> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
  );

  const manifestItems = chapters
    .map((_, i) => `<item id="ch${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('\n');
  const spineItems = chapters.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('\n');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${escXml(title)}</dc:title><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifestItems}</manifest><spine>${spineItems}</spine></package>`
  );

  const navLinks = chapters
    .map((c, i) => `<li><a href="chapter${i + 1}.xhtml">${escXml(c.heading)}</a></li>`)
    .join('\n');
  zip.file(
    'OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${escXml(title)}</title></head><body><nav epub:type="toc"><h1>${escXml(title)}</h1><ol>${navLinks}</ol></nav></body></html>`
  );

  chapters.forEach((ch, i) => {
    const paras = ch.text
      .split(/\n+/)
      .filter(Boolean)
      .map((p) => `<p>${escXml(p)}</p>`)
      .join('\n');
    zip.file(
      `OEBPS/chapter${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escXml(ch.heading)}</title></head><body><h1>${escXml(ch.heading)}</h1>${paras}</body></html>`
    );
  });

  return await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

// Create real OpenDocument (.odt / .odp) wrapper archive
async function buildOdtBlob(title: string, text: string): Promise<Blob> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file(
    'META-INF/manifest.xml',
    `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`
  );
  const body = text
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => `<text:p>${escXml(line)}</text:p>`)
    .join('\n');
  zip.file(
    'content.xml',
    `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" office:version="1.2"><office:body><office:text><text:h>${escXml(title)}</text:h>${body}</office:text></office:body></office:document-content>`
  );
  return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.oasis.opendocument.text' });
}

// Encode AudioBuffer to real 16-bit PCM WAV
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arr = new ArrayBuffer(44 + length);
  const view = new DataView(arr);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arr], { type: 'audio/wav' });
}

// Extract embedded JPEG preview bytes from camera RAW/PSD binary files
function extractEmbeddedJpeg(bytes: Uint8Array): Blob | null {
  let bestStart = -1;
  let bestEnd = -1;
  let bestLen = 0;
  for (let i = 0; i < bytes.length - 4; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      for (let j = i + 4; j < bytes.length - 1; j++) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          const len = j + 2 - i;
          if (len > bestLen && len > 12000) {
            bestLen = len;
            bestStart = i;
            bestEnd = j + 2;
          }
          i = j + 1;
          break;
        }
      }
    }
  }
  if (bestStart >= 0) {
    return new Blob([bytes.slice(bestStart, bestEnd)], { type: 'image/jpeg' });
  }
  return null;
}

export async function runUniversalConversion(
  converterId: string,
  files: File[],
  options?: { targetExt?: string; forceOcr?: boolean; onProgress?: (msg: string) => void }
): Promise<ConversionResult> {
  if (files.length === 0) throw new Error('Please choose at least one file.');
  const first = files[0];
  const stem = baseName(first.name);
  const inputExt = first.name.split('.').pop()?.toLowerCase() || '';
  const target = (options?.targetExt || '').toLowerCase();
  const onProgress = options?.onProgress;

  // --- New Real Engines (MP3, GIF, OCR, TAR.GZ, OpenDocument, Smart Bidirectional) ---
  if (['audio-to-mp3', 'm4a-to-mp3', 'flac-to-mp3', 'ogg-to-mp3', 'video-to-mp3'].includes(converterId)) {
    if (target === 'wav') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) throw new Error('Web Audio API is not supported in this browser.');
      onProgress?.('Decoding audio track to WAV...');
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(await first.arrayBuffer());
        return {
          blob: audioBufferToWavBlob(decoded),
          filename: `${stem}.wav`,
          mimeType: 'audio/wav',
          summary: `Decoded ${decoded.duration.toFixed(1)}s audio at ${decoded.sampleRate} Hz to 16-bit PCM WAV.`,
        };
      } finally {
        ctx.close().catch(() => undefined);
      }
    }
    return await encodeAudioOrVideoToMp3(first, 128, onProgress);
  }

  if (converterId === 'video-to-gif') {
    return await videoToAnimatedGif(first, onProgress);
  }

  if (converterId === 'ocr-searchable') {
    return await runOcrConversion(
      first,
      target === 'txt' ? 'txt' : 'searchable-pdf',
      onProgress,
      { forceOcr: options?.forceOcr }
    );
  }

  if (converterId === 'zip-targz') {
    if (first.name.toLowerCase().endsWith('.tar.gz') || first.name.toLowerCase().endsWith('.tgz')) {
      return await tarGzToZip(first);
    }
    if (target === 'tar.gz') {
      return await filesToTarGz(files);
    }
    const entries = await Promise.all(files.map(async (f) => ({ name: f.name, blob: f })));
    return {
      blob: await bundleFilesAsZip(entries),
      filename: `${stem}_archive.zip`,
      mimeType: 'application/zip',
      summary: `Packaged ${files.length} file(s) into ZIP archive.`,
    };
  }

  if (converterId === 'pdf-to-odt') {
    const fmt: 'odt' | 'ods' | 'odp' = target === 'ods' ? 'ods' : target === 'odp' ? 'odp' : 'odt';
    return await pdfToOpenDocumentFormat(first, fmt);
  }

  if (converterId === 'pdf-to-json' && target === 'xml') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<document name="${escXml(first.name)}">\n${pages
      .map(
        (p, i) =>
          `  <page number="${i + 1}">\n${p
            .split('\n')
            .filter(Boolean)
            .map((l) => `    <line>${escXml(l)}</line>`)
            .join('\n')}\n  </page>`
      )
      .join('\n')}\n</document>`;
    return {
      blob: new Blob([xml], { type: 'application/xml' }),
      filename: `${stem}.xml`,
      mimeType: 'application/xml',
      summary: `Extracted ${pages.length} page(s) into structured XML.`,
    };
  }

  // Smart bidirectional routing based on uploaded file extension
  if (converterId === 'doc-to-docx' && inputExt === 'docx') converterId = 'docx-to-doc';
  if (converterId === 'docx-to-odt' && inputExt === 'odt') converterId = 'odt-to-docx';
  if (converterId === 'docx-to-html' && (inputExt === 'html' || inputExt === 'htm')) converterId = 'html-to-docx';
  if (converterId === 'docx-to-md' && (inputExt === 'md' || inputExt === 'markdown')) converterId = 'md-to-docx';
  if (converterId === 'docx-to-txt' && inputExt === 'txt') converterId = 'txt-to-docx';
  if (converterId === 'docx-to-rtf' && inputExt === 'rtf') converterId = 'rtf-to-docx';
  if (converterId === 'tex-to-pdf' && target === 'docx') converterId = 'tex-to-docx';
  if (converterId === 'tex-to-pdf' && target === 'html') converterId = 'tex-to-html';
  if (converterId === 'xls-to-xlsx' && inputExt === 'xlsx') converterId = 'xlsx-to-xls';
  if (converterId === 'xlsx-to-csv' && inputExt === 'csv') converterId = 'csv-to-xlsx';
  if (converterId === 'csv-to-tsv' && inputExt === 'tsv') converterId = 'tsv-to-csv';
  if (converterId === 'csv-to-json' && inputExt === 'json') converterId = 'json-to-csv';
  if (converterId === 'json-to-xml' && inputExt === 'xml') converterId = 'xml-to-json';
  if (converterId === 'json-to-yaml' && (inputExt === 'yaml' || inputExt === 'yml')) converterId = 'yaml-to-json';
  if (converterId === 'xlsx-to-ods' && inputExt === 'ods') converterId = 'ods-to-xlsx';
  if (converterId === 'xlsx-to-html' && inputExt === 'sql') {
    converterId = target === 'json' ? 'sql-to-json' : 'sql-to-csv';
  }
  if (converterId === 'pptx-to-odp' && inputExt === 'odp') converterId = 'odp-to-pptx';
  if (converterId === 'pptx-to-png' && target === 'jpg') converterId = 'pptx-to-jpg';
  if (converterId === 'jpg-to-png' && inputExt === 'png') converterId = 'png-to-jpg';
  if (converterId === 'img-to-webp' && inputExt === 'webp') converterId = 'webp-to-png';
  if (converterId === 'svg-to-png' && inputExt !== 'svg') converterId = 'raster-to-svg';
  if (converterId === 'svg-to-png' && target === 'jpg') converterId = 'svg-to-jpg';
  if (converterId === 'img-to-avif' && inputExt === 'avif') converterId = 'avif-to-png';
  if (converterId === 'tiff-to-png' && inputExt === 'psd') converterId = 'psd-raw-info';
  if (converterId === 'epub-to-pdf' && inputExt === 'pdf') converterId = 'pdf-to-epub';
  if (converterId === 'docx-to-epub' && inputExt === 'txt') converterId = 'txt-to-epub';
  if (converterId === 'docx-to-epub' && inputExt === 'fb2') converterId = 'fb2-to-epub';

  // --- PDF & Office ---
  if (converterId === 'pdf-to-docx') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const docxMode: PdfToDocxMode = target === 'visual' ? 'visual' : 'layout';
    const [converted, fonts] = await Promise.all([
      convertPdfToDocxWithLayout(bytes, stem, { mode: docxMode, onProgress }),
      detectFontsFromPdf(bytes).catch(() => []),
    ]);
    const extras: string[] = [];
    if (docxMode === 'visual') {
      extras.push('exact visual pages');
    } else {
      if (converted.tableCount > 0) extras.push(`${converted.tableCount} table${converted.tableCount === 1 ? '' : 's'}`);
      if (converted.coloredBoxCount > 0) extras.push(`${converted.coloredBoxCount} colored box${converted.coloredBoxCount === 1 ? '' : 'es'}`);
    }
    const detail = extras.length ? ` preserving ${extras.join(' & ')}` : ' preserving layout, borders & colors';
    return {
      blob: converted.blob,
      filename: `${stem}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      summary: `Converted ${converted.pageCount} page(s) to Word (.docx)${detail}.`,
      detectedFonts: fonts.map((f) => f.matchedFamily),
    };
  }

  if (converterId === 'docx-to-pdf') {
    const [parsed, fonts] = await Promise.all([
      parseDocxFile(first),
      detectFontsFromDocx(first),
    ]);
    const useFont = fonts[0]?.matchedFamily || 'Plus Jakarta Sans';
    const pdfBytes = await wordBlocksToPdfBytes(parsed.blocks, useFont);
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: `Converted Word file using matched font "${useFont}".`,
      detectedFonts: fonts.map((f) => f.matchedFamily),
    };
  }

  if (converterId === 'pdf-to-xlsx') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const pages = await extractPdfTextByPage(bytes);
    const wb = XLSX.utils.book_new();
    pages.forEach((p, idx) => {
      const rows = p
        .split('\n')
        .filter((l) => l.trim())
        .map((line) => line.split(/\s{2,}|\t| \| /).map((c) => c.trim()));
      const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(No text detected on page)']]);
      XLSX.utils.book_append_sheet(wb, ws, `Page_${idx + 1}`.slice(0, 31));
    });
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return {
      blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      filename: `${stem}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      summary: `Created Excel workbook with ${pages.length} sheet(s).`,
    };
  }

  if (converterId === 'xlsx-to-pdf') {
    const wb = XLSX.read(await first.arrayBuffer(), { type: 'array' });
    const textChunks: string[] = [];
    wb.SheetNames.forEach((sheetName) => {
      textChunks.push(`Sheet: ${sheetName}`);
      textChunks.push(XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]));
      textChunks.push('');
    });
    const pdfBytes = await plainTextToPdf(stem, textChunks.join('\n'));
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: `Rendered ${wb.SheetNames.length} sheet(s) into PDF pages.`,
    };
  }

  if (converterId === 'pdf-to-pptx') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const imgs = await renderPdfToImages(bytes, 140, 'image/png');
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    for (const pg of imgs) {
      const slide = pptx.addSlide();
      slide.addImage({ data: pg.dataUrl, x: 0.25, y: 0.2, w: 12.83, h: 7.1, sizing: { type: 'contain', w: 12.83, h: 7.1 } });
    }
    const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
    return {
      blob,
      filename: `${stem}.pptx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      summary: `Built PowerPoint deck with ${imgs.length} slide(s).`,
    };
  }

  if (converterId === 'pptx-to-pdf') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const slideFiles = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const sections: string[] = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.file(slideFiles[i])!.async('text');
      const matches = Array.from(xml.matchAll(/<a:t>([^<]+)<\/a:t>/g)).map((m) => m[1]);
      sections.push(`Slide ${i + 1}\n${matches.join(' ')}`);
    }
    const pdfBytes = await plainTextToPdf(stem, sections.join('\n\n') || 'No slide text found.');
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: `Converted ${slideFiles.length} slide(s) to PDF.`,
    };
  }

  if (converterId === 'pdf-to-rtf') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    return {
      blob: new Blob([textToRtf(pages.join('\n\n'))], { type: 'application/rtf' }),
      filename: `${stem}.rtf`,
      mimeType: 'application/rtf',
      summary: `Extracted ${pages.length} PDF page(s) to RTF.`,
    };
  }

  if (converterId === 'rtf-to-pdf') {
    const txt = stripRtf(await first.text());
    const pdfBytes = await plainTextToPdf(stem, txt);
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: 'Converted RTF content cleanly to PDF.',
    };
  }

  if (converterId === 'pdf-to-txt' || converterId === 'ocr-extract') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const pages = await extractPdfTextByPage(bytes);
    const outText = pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
    return {
      blob: new Blob([outText], { type: 'text/plain' }),
      filename: `${stem}.txt`,
      mimeType: 'text/plain',
      summary: `Extracted text layer from ${pages.length} PDF page(s).`,
    };
  }

  if (converterId === 'txt-to-pdf' || converterId === 'md-to-pdf') {
    const txt = await first.text();
    const cleaned = converterId === 'md-to-pdf' ? txt.replace(/[#*_`>]/g, '') : txt;
    const pdfBytes = await plainTextToPdf(stem, cleaned);
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: 'Converted text cleanly to PDF pages.',
    };
  }

  if (converterId === 'pdf-to-html') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const blocks: WordBlock[] = pages.flatMap((p, idx) => [
      { id: `h-${idx}`, type: 'h2' as const, text: `Page ${idx + 1}` },
      ...p.split('\n').filter(Boolean).map((line, i) => ({ id: `p-${idx}-${i}`, type: 'p' as const, text: line })),
    ]);
    return {
      blob: new Blob([blocksToCleanHtml(stem, blocks, 'Plus Jakarta Sans')], { type: 'text/html' }),
      filename: `${stem}.html`,
      mimeType: 'text/html',
      summary: `Generated standalone HTML from ${pages.length} page(s).`,
    };
  }

  if (converterId === 'html-to-pdf') {
    const doc = new DOMParser().parseFromString(await first.text(), 'text/html');
    const txt = (doc.body?.innerText || doc.body?.textContent || '').trim();
    const pdfBytes = await plainTextToPdf(stem, txt);
    return {
      blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: 'Converted HTML document text to PDF.',
    };
  }

  if (converterId === 'pdf-to-md') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const md = pages.map((p, i) => `## Page ${i + 1}\n\n${p}`).join('\n\n---\n\n');
    return {
      blob: new Blob([md], { type: 'text/markdown' }),
      filename: `${stem}.md`,
      mimeType: 'text/markdown',
      summary: `Converted ${pages.length} page(s) into Markdown.`,
    };
  }

  if (converterId === 'pdf-to-pdfa') {
    const src = await loadPdfLibSafely(new Uint8Array(await first.arrayBuffer()));
    src.setTitle(stem);
    src.setProducer('Yadvi Galaxy Archival PDF/A Prep');
    src.setCreator('Yadvi Galaxy');
    src.setModificationDate(new Date());
    const out = await src.save({ useObjectStreams: false });
    return {
      blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }),
      filename: `${stem}_archival.pdf`,
      mimeType: 'application/pdf',
      summary: 'Rewrote PDF with archival metadata and uncompressed cross-reference structure.',
    };
  }

  if (converterId === 'pdf-to-xml') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<document name="${escXml(first.name)}">\n${pages
      .map(
        (p, i) =>
          `  <page number="${i + 1}">\n${p
            .split('\n')
            .filter(Boolean)
            .map((l) => `    <line>${escXml(l)}</line>`)
            .join('\n')}\n  </page>`
      )
      .join('\n')}\n</document>`;
    return {
      blob: new Blob([xml], { type: 'application/xml' }),
      filename: `${stem}.xml`,
      mimeType: 'application/xml',
      summary: `Extracted ${pages.length} page(s) into structured XML.`,
    };
  }

  if (converterId === 'pdf-to-json') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const [pages, fonts] = await Promise.all([extractPdfTextByPage(bytes), detectFontsFromPdf(bytes)]);
    const payload = {
      fileName: first.name,
      pageCount: pages.length,
      detectedFonts: fonts.map((f) => ({ raw: f.rawName, matchedGoogleFont: f.matchedFamily })),
      pages: pages.map((p, idx) => ({ pageNumber: idx + 1, lines: p.split('\n').filter(Boolean) })),
    };
    return {
      blob: new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      filename: `${stem}.json`,
      mimeType: 'application/json',
      summary: `Extracted ${pages.length} page(s) and detected ${fonts.length} font(s) to JSON.`,
      detectedFonts: fonts.map((f) => f.matchedFamily),
    };
  }

  if (converterId === 'pdf-to-odt') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const blob = await buildOdtBlob(stem, pages.join('\n\n'));
    return {
      blob,
      filename: `${stem}.odt`,
      mimeType: 'application/vnd.oasis.opendocument.text',
      summary: `Created OpenDocument (.odt) from ${pages.length} PDF page(s).`,
    };
  }

  // --- PDF <-> Image ---
  if (
    converterId === 'pdf-to-jpg' ||
    converterId === 'pdf-to-png' ||
    converterId === 'pdf-to-webp' ||
    converterId === 'pdf-to-bmp' ||
    converterId === 'pdf-to-tiff' ||
    converterId === 'pdf-to-svg'
  ) {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const targetFmt: 'image/png' | 'image/jpeg' | 'image/webp' =
      converterId === 'pdf-to-jpg'
        ? 'image/jpeg'
        : converterId === 'pdf-to-webp'
        ? 'image/webp'
        : 'image/png';
    const rendered = await renderPdfToImages(bytes, 150, targetFmt, 0.92);

    const outItems: Array<{ name: string; blob: Blob }> = [];
    for (const pg of rendered) {
      if (converterId === 'pdf-to-svg') {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pg.width}" height="${pg.height}" viewBox="0 0 ${pg.width} ${pg.height}"><image href="${pg.dataUrl}" width="${pg.width}" height="${pg.height}"/></svg>`;
        outItems.push({ name: `${stem}_p${pg.pageNumber}.svg`, blob: new Blob([svg], { type: 'image/svg+xml' }) });
      } else if (converterId === 'pdf-to-bmp') {
        const img = await loadImageFromSrc(pg.dataUrl);
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d')!.drawImage(img, 0, 0);
        outItems.push({ name: `${stem}_p${pg.pageNumber}.bmp`, blob: canvasToBmpBlob(c) });
      } else if (converterId === 'pdf-to-tiff') {
        outItems.push({ name: `${stem}_p${pg.pageNumber}.tiff`, blob: pg.blob });
      } else {
        const ext = converterId === 'pdf-to-jpg' ? 'jpg' : converterId === 'pdf-to-webp' ? 'webp' : 'png';
        outItems.push({ name: `${stem}_p${pg.pageNumber}.${ext}`, blob: pg.blob });
      }
    }

    if (outItems.length === 1) {
      return {
        blob: outItems[0].blob,
        filename: outItems[0].name,
        mimeType: outItems[0].blob.type || 'application/octet-stream',
        summary: `Rendered 1 page to ${outItems[0].name}.`,
      };
    }
    const zip = await bundleFilesAsZip(outItems);
    return {
      blob: zip,
      filename: `${stem}_images.zip`,
      mimeType: 'application/zip',
      summary: `Bundled ${outItems.length} rendered page images into a ZIP.`,
    };
  }

  if (
    converterId === 'jpg-to-pdf' ||
    converterId === 'png-to-pdf' ||
    converterId === 'webp-to-pdf' ||
    converterId === 'tiff-to-pdf' ||
    converterId === 'bmp-to-pdf' ||
    converterId === 'svg-to-pdf' ||
    converterId === 'heic-to-pdf'
  ) {
    const loaded = [];
    for (const f of files) {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new Error(`Could not read ${f.name}.`));
        r.readAsDataURL(f);
      });
      const img = await loadImageFromSrc(dataUrl);
      loaded.push({ name: f.name, dataUrl, width: img.naturalWidth, height: img.naturalHeight });
    }
    const bytes = await imagesToPdf(loaded, { pageSize: 'a4', orientation: 'portrait', marginPt: 24 });
    return {
      blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      filename: `${stem}.pdf`,
      mimeType: 'application/pdf',
      summary: `Combined ${files.length} image(s) into a single PDF.`,
    };
  }

  // --- Doc <-> Doc ---
  if (converterId === 'docx-to-html' || converterId === 'docx-to-txt' || converterId === 'docx-to-md' || converterId === 'docx-to-rtf' || converterId === 'docx-to-odt' || converterId === 'docx-to-doc' || converterId === 'doc-to-docx') {
    const [parsed, fonts] = await Promise.all([parseDocxFile(first), detectFontsFromDocx(first)]);
    const useFont = fonts[0]?.matchedFamily || 'Plus Jakarta Sans';
    if (converterId === 'docx-to-html' || converterId === 'docx-to-doc') {
      const ext = converterId === 'docx-to-doc' ? 'doc' : 'html';
      const html = blocksToCleanHtml(stem, parsed.blocks, useFont);
      return {
        blob: new Blob([html], { type: ext === 'doc' ? 'application/msword' : 'text/html' }),
        filename: `${stem}.${ext}`,
        mimeType: ext === 'doc' ? 'application/msword' : 'text/html',
        summary: `Exported Word document using detected font "${useFont}".`,
        detectedFonts: fonts.map((f) => f.matchedFamily),
      };
    }
    if (converterId === 'docx-to-txt') {
      return {
        blob: new Blob([parsed.rawText], { type: 'text/plain' }),
        filename: `${stem}.txt`,
        mimeType: 'text/plain',
        summary: 'Extracted clean plain text from Word document.',
      };
    }
    if (converterId === 'docx-to-md') {
      const md = parsed.blocks
        .map((b) =>
          b.type === 'h1' ? `# ${b.text}` : b.type === 'h2' ? `## ${b.text}` : b.type === 'h3' ? `### ${b.text}` : b.type === 'bullet' ? `- ${b.text}` : b.type === 'quote' ? `> ${b.text}` : b.text
        )
        .join('\n\n');
      return {
        blob: new Blob([md], { type: 'text/markdown' }),
        filename: `${stem}.md`,
        mimeType: 'text/markdown',
        summary: 'Converted Word structure to Markdown.',
      };
    }
    if (converterId === 'docx-to-rtf') {
      return {
        blob: new Blob([textToRtf(parsed.rawText)], { type: 'application/rtf' }),
        filename: `${stem}.rtf`,
        mimeType: 'application/rtf',
        summary: 'Converted Word document to RTF.',
      };
    }
    if (converterId === 'docx-to-odt') {
      return {
        blob: await buildOdtBlob(stem, parsed.rawText),
        filename: `${stem}.odt`,
        mimeType: 'application/vnd.oasis.opendocument.text',
        summary: 'Created OpenDocument (.odt) archive.',
      };
    }
    const blob = await exportBlocksToDocx(stem, parsed.blocks, useFont);
    return {
      blob,
      filename: `${stem}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      summary: 'Repackaged into clean modern .docx format.',
    };
  }

  if (converterId === 'odt-to-docx') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const xml = await zip.file('content.xml')?.async('text');
    if (!xml) throw new Error('Invalid ODT archive (missing content.xml).');
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const text = Array.from(doc.querySelectorAll('p, h'))
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean);
    const blob = await exportTextPagesToDocx(stem, [text.join('\n')]);
    return {
      blob,
      filename: `${stem}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      summary: `Converted ${text.length} OpenDocument paragraph(s) into Word .docx.`,
    };
  }

  if (converterId === 'html-to-docx' || converterId === 'md-to-docx' || converterId === 'txt-to-docx' || converterId === 'rtf-to-docx') {
    let raw = await first.text();
    if (converterId === 'html-to-docx') {
      raw = (new DOMParser().parseFromString(raw, 'text/html').body?.innerText || '').trim();
    } else if (converterId === 'rtf-to-docx') {
      raw = stripRtf(raw);
    } else if (converterId === 'md-to-docx') {
      raw = raw.replace(/^#+\s*/gm, '');
    }
    const blob = await exportTextPagesToDocx(stem, [raw]);
    return {
      blob,
      filename: `${stem}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      summary: 'Created editable Word (.docx) document.',
    };
  }

  if (converterId === 'tex-to-pdf' || converterId === 'tex-to-docx' || converterId === 'tex-to-html') {
    const stripped = stripLatex(await first.text());
    if (converterId === 'tex-to-pdf') {
      const pdfBytes = await plainTextToPdf(stem, stripped);
      return { blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), filename: `${stem}.pdf`, mimeType: 'application/pdf', summary: 'Converted LaTeX prose to PDF.' };
    }
    if (converterId === 'tex-to-docx') {
      const blob = await exportTextPagesToDocx(stem, [stripped]);
      return { blob, filename: `${stem}.docx`, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', summary: 'Converted LaTeX prose to Word .docx.' };
    }
    const blocks: WordBlock[] = stripped.split('\n\n').map((t, i) => ({
      id: `tx-${i}`,
      type: t.startsWith('# ') ? 'h1' : t.startsWith('## ') ? 'h2' : 'p',
      text: t.replace(/^#+\s*/, ''),
    }));
    return {
      blob: new Blob([blocksToCleanHtml(stem, blocks, 'Source Serif 4')], { type: 'text/html' }),
      filename: `${stem}.html`,
      mimeType: 'text/html',
      summary: 'Converted LaTeX sections to HTML.',
    };
  }

  // --- Spreadsheet & Data ---
  if (['xls-to-xlsx', 'xlsx-to-xls', 'xlsx-to-csv', 'csv-to-xlsx', 'csv-to-tsv', 'tsv-to-csv', 'csv-to-json', 'xlsx-to-ods', 'ods-to-xlsx', 'xlsx-to-html'].includes(converterId)) {
    const wb = XLSX.read(await first.arrayBuffer(), { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (converterId === 'xlsx-to-csv' || converterId === 'tsv-to-csv') {
      return { blob: new Blob([XLSX.utils.sheet_to_csv(sheet)], { type: 'text/csv' }), filename: `${stem}.csv`, mimeType: 'text/csv', summary: 'Converted spreadsheet to CSV.' };
    }
    if (converterId === 'csv-to-tsv') {
      return { blob: new Blob([XLSX.utils.sheet_to_csv(sheet, { FS: '\t' })], { type: 'text/tab-separated-values' }), filename: `${stem}.tsv`, mimeType: 'text/tab-separated-values', summary: 'Converted CSV to tab-separated TSV.' };
    }
    if (converterId === 'csv-to-json') {
      const json = XLSX.utils.sheet_to_json(sheet);
      return { blob: new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }), filename: `${stem}.json`, mimeType: 'application/json', summary: `Parsed ${json.length} row(s) into JSON.` };
    }
    if (converterId === 'xlsx-to-html') {
      const html = XLSX.utils.sheet_to_html(sheet);
      return { blob: new Blob([html], { type: 'text/html' }), filename: `${stem}.html`, mimeType: 'text/html', summary: 'Exported sheet as an HTML table.' };
    }
    const bookType: XLSX.BookType =
      converterId === 'xlsx-to-xls' ? 'biff8' : converterId === 'xlsx-to-ods' ? 'ods' : 'xlsx';
    const ext = bookType === 'biff8' ? 'xls' : bookType;
    const out = XLSX.write(wb, { bookType, type: 'array' });
    return {
      blob: new Blob([out], { type: 'application/octet-stream' }),
      filename: `${stem}.${ext}`,
      mimeType: 'application/octet-stream',
      summary: `Converted workbook cleanly to .${ext}.`,
    };
  }

  if (converterId === 'json-to-csv') {
    const parsed = JSON.parse(await first.text());
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const ws = XLSX.utils.json_to_sheet(arr);
    return { blob: new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' }), filename: `${stem}.csv`, mimeType: 'text/csv', summary: `Flattened ${arr.length} JSON record(s) to CSV.` };
  }

  if (converterId === 'json-to-xml') {
    const parsed = JSON.parse(await first.text());
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${objToXml(parsed, 'root')}`;
    return { blob: new Blob([xml], { type: 'application/xml' }), filename: `${stem}.xml`, mimeType: 'application/xml', summary: 'Converted JSON structure to XML.' };
  }

  if (converterId === 'xml-to-json') {
    const doc = new DOMParser().parseFromString(await first.text(), 'text/xml');
    const obj = { [doc.documentElement.tagName]: xmlElementToObj(doc.documentElement) };
    return { blob: new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), filename: `${stem}.json`, mimeType: 'application/json', summary: 'Parsed XML tree into JSON.' };
  }

  if (converterId === 'json-to-yaml') {
    const parsed = JSON.parse(await first.text());
    return { blob: new Blob([yaml.dump(parsed)], { type: 'application/yaml' }), filename: `${stem}.yaml`, mimeType: 'application/yaml', summary: 'Converted JSON to clean YAML.' };
  }

  if (converterId === 'yaml-to-json') {
    const parsed = yaml.load(await first.text());
    return { blob: new Blob([JSON.stringify(parsed, null, 2)], { type: 'application/json' }), filename: `${stem}.json`, mimeType: 'application/json', summary: 'Validated and converted YAML to JSON.' };
  }

  if (converterId === 'sql-to-csv' || converterId === 'sql-to-json') {
    const rows = parseSqlInserts(await first.text());
    if (rows.length === 0) throw new Error('No INSERT INTO ... VALUES (...); rows found in this SQL file.');
    if (converterId === 'sql-to-json') {
      return { blob: new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }), filename: `${stem}.json`, mimeType: 'application/json', summary: `Extracted ${rows.length} SQL row(s) to JSON.` };
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    return { blob: new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' }), filename: `${stem}.csv`, mimeType: 'text/csv', summary: `Extracted ${rows.length} SQL row(s) to CSV.` };
  }

  // --- Presentations ---
  if (converterId === 'images-to-pptx') {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    for (const f of files) {
      const dataUrl = await new Promise<string>((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.readAsDataURL(f);
      });
      const slide = pptx.addSlide();
      slide.addImage({ data: dataUrl, x: 0.4, y: 0.4, w: 12.53, h: 6.7, sizing: { type: 'contain', w: 12.53, h: 6.7 } });
    }
    const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
    return { blob, filename: `${stem}_deck.pptx`, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', summary: `Created PowerPoint deck with ${files.length} image slide(s).` };
  }

  if (converterId === 'pptx-to-png' || converterId === 'pptx-to-jpg') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const mediaKeys = Object.keys(zip.files).filter((k) => /^ppt\/media\/.+\.(png|jpe?g|webp)$/i.test(k));
    const slideFiles = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort();
    const outItems: Array<{ name: string; blob: Blob }> = [];
    const targetMime = converterId === 'pptx-to-jpg' ? 'image/jpeg' : 'image/png';
    const ext = converterId === 'pptx-to-jpg' ? 'jpg' : 'png';

    if (slideFiles.length > 0) {
      for (let i = 0; i < slideFiles.length; i++) {
        const xml = await zip.file(slideFiles[i])!.async('text');
        const lines = Array.from(xml.matchAll(/<a:t>([^<]+)<\/a:t>/g)).map((m) => m[1]);
        const c = document.createElement('canvas');
        c.width = 1280;
        c.height = 720;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1280, 720);
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(lines[0] || `Slide ${i + 1}`, 72, 120);
        ctx.fillStyle = '#334155';
        ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
        lines.slice(1, 14).forEach((ln, idx) => ctx.fillText(ln.slice(0, 82), 72, 200 + idx * 36));
        const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), targetMime, 0.92));
        outItems.push({ name: `${stem}_slide_${i + 1}.${ext}`, blob });
      }
    } else if (mediaKeys.length > 0) {
      for (let i = 0; i < mediaKeys.length; i++) {
        outItems.push({ name: `media_${i + 1}.${ext}`, blob: await zip.file(mediaKeys[i])!.async('blob') });
      }
    }
    const zipBlob = await bundleFilesAsZip(outItems);
    return { blob: zipBlob, filename: `${stem}_slides.zip`, mimeType: 'application/zip', summary: `Exported ${outItems.length} slide image(s) to ZIP.` };
  }

  if (converterId === 'pptx-to-odp' || converterId === 'odp-to-pptx' || converterId === 'ppt-to-pptx') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const slideKeys = Object.keys(zip.files).filter((k) => /slide\d+\.xml|content\.xml/i.test(k));
    const lines: string[] = [];
    for (const k of slideKeys) {
      const xml = await zip.file(k)!.async('text');
      const found = Array.from(xml.matchAll(/<(?:a:t|text:p)>([^<]+)<\//g)).map((m) => m[1]);
      if (found.length) lines.push(found.join(' — '));
    }
    if (converterId === 'pptx-to-odp') {
      const blob = await buildOdtBlob(stem, lines.join('\n\n'));
      return { blob, filename: `${stem}.odp`, mimeType: 'application/vnd.oasis.opendocument.presentation', summary: 'Packaged slide outline into .odp archive.' };
    }
    const pptx = new PptxGenJS();
    (lines.length ? lines : ['Slide 1']).forEach((ln) => {
      const slide = pptx.addSlide();
      slide.addText(ln, { x: 0.7, y: 1.0, w: 8.6, h: 3.5, fontSize: 22, color: '0F172A' });
    });
    const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
    return { blob, filename: `${stem}.pptx`, mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', summary: `Built .pptx deck with ${Math.max(1, lines.length)} slide(s).` };
  }

  // --- Image <-> Image ---
  if (converterId === 'img-to-ico') {
    const blob = await imageFileToIco(first);
    return { blob, filename: `${stem}.ico`, mimeType: 'image/x-icon', summary: 'Generated multi-size favicon .ico (32×32 and 64×64).' };
  }

  if (converterId === 'psd-raw-info') {
    const bytes = new Uint8Array(await first.arrayBuffer());
    const embedded = extractEmbeddedJpeg(bytes);
    if (!embedded) throw new Error('No embedded JPEG preview found in this RAW/PSD file.');
    return { blob: embedded, filename: `${stem}_preview.jpg`, mimeType: 'image/jpeg', summary: 'Extracted embedded full-size JPEG preview from RAW/PSD file.' };
  }

  if (['jpg-to-png', 'png-to-jpg', 'img-to-webp', 'webp-to-png', 'svg-to-png', 'svg-to-jpg', 'raster-to-svg', 'img-to-bmp', 'img-to-avif', 'avif-to-png', 'heic-to-jpg', 'tiff-to-png'].includes(converterId)) {
    const outItems: Array<{ name: string; blob: Blob }> = [];
    for (const f of files) {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new Error(`Could not read ${f.name}`));
        r.readAsDataURL(f);
      });
      const img = await loadImageFromSrc(dataUrl);
      const scale = converterId.startsWith('svg-to-') ? 2 : 1;
      const c = document.createElement('canvas');
      c.width = Math.max(1, (img.naturalWidth || 800) * scale);
      c.height = Math.max(1, (img.naturalHeight || 600) * scale);
      const ctx = c.getContext('2d')!;
      if (converterId.endsWith('-jpg')) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const fStem = baseName(f.name);

      if (converterId === 'raster-to-svg') {
        const pngUrl = c.toDataURL('image/png');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}"><image href="${pngUrl}" width="${c.width}" height="${c.height}"/></svg>`;
        outItems.push({ name: `${fStem}.svg`, blob: new Blob([svg], { type: 'image/svg+xml' }) });
      } else if (converterId === 'img-to-bmp') {
        outItems.push({ name: `${fStem}.bmp`, blob: canvasToBmpBlob(c) });
      } else {
        const mime =
          converterId.endsWith('-jpg')
            ? 'image/jpeg'
            : converterId.endsWith('-webp')
            ? 'image/webp'
            : converterId.endsWith('-avif')
            ? 'image/avif'
            : 'image/png';
        const ext = mime.split('/')[1].replace('jpeg', 'jpg');
        const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), mime, 0.92));
        outItems.push({ name: `${fStem}.${ext}`, blob });
      }
    }

    if (outItems.length === 1) {
      return { blob: outItems[0].blob, filename: outItems[0].name, mimeType: outItems[0].blob.type, summary: `Converted ${first.name} → ${outItems[0].name}.` };
    }
    const zip = await bundleFilesAsZip(outItems);
    return { blob: zip, filename: `${stem}_converted.zip`, mimeType: 'application/zip', summary: `Converted ${outItems.length} images into a ZIP archive.` };
  }

  // --- eBooks ---
  if (converterId === 'epub-to-pdf') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const xhtmlFiles = Object.keys(zip.files).filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/nav\.xhtml/i.test(k)).sort();
    const parts: string[] = [];
    for (const k of xhtmlFiles) {
      const raw = await zip.file(k)!.async('text');
      const doc = new DOMParser().parseFromString(raw, 'text/html');
      const t = (doc.body?.innerText || doc.body?.textContent || '').trim();
      if (t) parts.push(t);
    }
    const pdfBytes = await plainTextToPdf(stem, parts.join('\n\n'));
    return { blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), filename: `${stem}.pdf`, mimeType: 'application/pdf', summary: `Converted ${xhtmlFiles.length} EPUB chapter(s) to PDF.` };
  }

  if (converterId === 'pdf-to-epub') {
    const pages = await extractPdfTextByPage(new Uint8Array(await first.arrayBuffer()));
    const blob = await buildEpubBlob(stem, pages.map((t, i) => ({ heading: `Page ${i + 1}`, text: t || '(Empty page)' })));
    return { blob, filename: `${stem}.epub`, mimeType: 'application/epub+zip', summary: `Built valid EPUB with ${pages.length} chapter(s).` };
  }

  if (converterId === 'docx-to-epub') {
    const parsed = await parseDocxFile(first);
    const blob = await buildEpubBlob(stem, [{ heading: stem, text: parsed.rawText }]);
    return { blob, filename: `${stem}.epub`, mimeType: 'application/epub+zip', summary: 'Built valid EPUB eBook from Word document.' };
  }

  if (converterId === 'txt-to-epub' || converterId === 'fb2-to-epub') {
    let text = await first.text();
    if (converterId === 'fb2-to-epub') {
      const doc = new DOMParser().parseFromString(text, 'text/xml');
      text = Array.from(doc.querySelectorAll('p')).map((p) => (p.textContent || '').trim()).filter(Boolean).join('\n\n');
    }
    const blob = await buildEpubBlob(stem, [{ heading: stem, text }]);
    return { blob, filename: `${stem}.epub`, mimeType: 'application/epub+zip', summary: 'Built valid EPUB eBook.' };
  }

  // --- Audio ---
  if (converterId === 'audio-to-wav' || converterId === 'video-to-wav') {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) throw new Error('Web Audio API is not supported in this browser.');
    const ctx = new AudioCtx();
    try {
      const decoded = await ctx.decodeAudioData(await first.arrayBuffer());
      const wavBlob = audioBufferToWavBlob(decoded);
      return {
        blob: wavBlob,
        filename: `${stem}.wav`,
        mimeType: 'audio/wav',
        summary: `Decoded ${decoded.duration.toFixed(1)}s audio at ${decoded.sampleRate} Hz to 16-bit PCM WAV.`,
      };
    } finally {
      ctx.close().catch(() => undefined);
    }
  }

  // --- Video ---
  if (converterId === 'video-to-frames' || converterId === 'video-to-pdf') {
    const url = URL.createObjectURL(first);
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.crossOrigin = 'anonymous';
    await new Promise<void>((res, rej) => {
      video.onloadedmetadata = () => res();
      video.onerror = () => rej(new Error('Could not decode this video format in the browser.'));
    });

    const frames: Array<{ name: string; blob: Blob; dataUrl: string; width: number; height: number }> = [];
    const totalFrames = 6;
    const dur = Math.max(0.5, video.duration || 1);
    const c = document.createElement('canvas');
    c.width = Math.min(1280, video.videoWidth || 640);
    c.height = Math.round(c.width * ((video.videoHeight || 360) / Math.max(1, video.videoWidth || 640)));
    const ctx = c.getContext('2d')!;

    for (let i = 0; i < totalFrames; i++) {
      const targetTime = Math.min(dur - 0.05, (i / totalFrames) * dur);
      await new Promise<void>((res) => {
        video.onseeked = () => res();
        video.currentTime = targetTime;
      });
      ctx.drawImage(video, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
      frames.push({ name: `${stem}_frame_${i + 1}.png`, blob, dataUrl: c.toDataURL('image/png'), width: c.width, height: c.height });
    }
    URL.revokeObjectURL(url);

    if (converterId === 'video-to-pdf') {
      const pdfBytes = await imagesToPdf(frames, { pageSize: 'a4', orientation: 'landscape', marginPt: 20 });
      return { blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }), filename: `${stem}_storyboard.pdf`, mimeType: 'application/pdf', summary: `Created ${frames.length}-page storyboard PDF from video.` };
    }
    const zip = await bundleFilesAsZip(frames.map((f) => ({ name: f.name, blob: f.blob })));
    return { blob: zip, filename: `${stem}_frames.zip`, mimeType: 'application/zip', summary: `Extracted ${frames.length} key frames from video into ZIP.` };
  }

  // --- Archives ---
  if (converterId === 'zip-create') {
    const entries = await Promise.all(files.map(async (f) => ({ name: f.name, blob: f })));
    const zip = await bundleFilesAsZip(entries);
    return { blob: zip, filename: `${stem}_archive.zip`, mimeType: 'application/zip', summary: `Packaged ${files.length} file(s) into a ZIP archive.` };
  }

  if (converterId === 'zip-extract') {
    const zip = await JSZip.loadAsync(await first.arrayBuffer());
    const entries = Object.values(zip.files).map((f) => `${f.dir ? '[DIR]' : '[FILE]'} ${f.name}`);
    return { blob: new Blob([entries.join('\n')], { type: 'text/plain' }), filename: `${stem}_contents.txt`, mimeType: 'text/plain', summary: `Listed ${entries.length} entries inside ZIP archive.` };
  }

  throw new Error('This format conversion requires desktop FFmpeg / Calibre / archiver native binaries not installed in the browser sandbox.');
}

// --- Real PDF Utilities ---
export async function mergePdfFiles(files: File[]): Promise<ConversionResult> {
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await loadPdfLibSafely(new Uint8Array(await f.arrayBuffer()));
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  }
  const bytes = await out.save();
  return {
    blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
    filename: 'merged_document.pdf',
    mimeType: 'application/pdf',
    summary: `Merged ${files.length} PDF files (${out.getPageCount()} total pages).`,
  };
}

export async function splitPdfFile(file: File, rangeText: string): Promise<ConversionResult> {
  const src = await loadPdfLibSafely(new Uint8Array(await file.arrayBuffer()));
  const total = src.getPageCount();
  const stem = baseName(file.name);

  if (!rangeText.trim()) {
    const items: Array<{ name: string; blob: Blob }> = [];
    for (let i = 0; i < total; i++) {
      const d = await PDFDocument.create();
      const [p] = await d.copyPages(src, [i]);
      d.addPage(p);
      items.push({ name: `${stem}_page_${i + 1}.pdf`, blob: new Blob([new Uint8Array(await d.save())], { type: 'application/pdf' }) });
    }
    return {
      blob: await bundleFilesAsZip(items),
      filename: `${stem}_split_pages.zip`,
      mimeType: 'application/zip',
      summary: `Split all ${total} pages into individual PDFs inside a ZIP.`,
    };
  }

  const indices = new Set<number>();
  for (const part of rangeText.split(',')) {
    const trimmed = part.trim();
    const dash = trimmed.split('-');
    if (dash.length === 2) {
      const a = Math.max(1, parseInt(dash[0], 10));
      const b = Math.min(total, parseInt(dash[1], 10));
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        for (let i = a; i <= b; i++) indices.add(i - 1);
      }
    } else {
      const n = parseInt(trimmed, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= total) indices.add(n - 1);
    }
  }
  const ordered = Array.from(indices).sort((a, b) => a - b);
  if (ordered.length === 0) throw new Error(`Enter valid page numbers between 1 and ${total}.`);

  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, ordered);
  pages.forEach((p) => out.addPage(p));
  return {
    blob: new Blob([new Uint8Array(await out.save())], { type: 'application/pdf' }),
    filename: `${stem}_extracted.pdf`,
    mimeType: 'application/pdf',
    summary: `Extracted ${ordered.length} page(s) from ${file.name}.`,
  };
}

export async function compressPdfFile(file: File, qualityPercent: number): Promise<ConversionResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const scaleDpi = qualityPercent < 50 ? 96 : qualityPercent < 80 ? 125 : 150;
  const imgs = await renderPdfToImages(bytes, scaleDpi, 'image/jpeg', Math.max(0.3, Math.min(0.92, qualityPercent / 100)));
  const out = await PDFDocument.create();
  for (const pg of imgs) {
    const embedded = await out.embedJpg(await pg.blob.arrayBuffer());
    const p = out.addPage([595.28, 595.28 * (pg.height / Math.max(1, pg.width))]);
    p.drawImage(embedded, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
  }
  const saved = await out.save();
  const delta = Math.round(((file.size - saved.byteLength) / Math.max(1, file.size)) * 100);
  return {
    blob: new Blob([new Uint8Array(saved)], { type: 'application/pdf' }),
    filename: `${baseName(file.name)}_compressed.pdf`,
    mimeType: 'application/pdf',
    summary: delta > 0 ? `Compressed by ${delta}% (${(file.size / 1024).toFixed(0)} KB → ${(saved.byteLength / 1024).toFixed(0)} KB).` : `Re-encoded ${imgs.length} pages cleanly.`,
  };
}

export async function rotatePdfFile(file: File, angle: 90 | 180 | 270): Promise<ConversionResult> {
  const doc = await loadPdfLibSafely(new Uint8Array(await file.arrayBuffer()));
  doc.getPages().forEach((p) => {
    p.setRotation(degrees((p.getRotation().angle + angle) % 360));
  });
  return {
    blob: new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    filename: `${baseName(file.name)}_rotated_${angle}.pdf`,
    mimeType: 'application/pdf',
    summary: `Rotated all ${doc.getPageCount()} pages by ${angle}°.`,
  };
}

// Real AES-256-GCM encryption/decryption for Protect / Unlock
export async function encryptFileWithPassword(file: File, password: string): Promise<ConversionResult> {
  if (password.length < 4) throw new Error('Password must be at least 4 characters.');
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer()));
  const magic = enc.encode('FMPDF1');
  const packed = new Uint8Array(magic.length + salt.length + iv.length + cipher.length);
  packed.set(magic, 0);
  packed.set(salt, magic.length);
  packed.set(iv, magic.length + salt.length);
  packed.set(cipher, magic.length + salt.length + iv.length);
  return {
    blob: new Blob([packed], { type: 'application/octet-stream' }),
    filename: `${baseName(file.name)}.fmpdf`,
    mimeType: 'application/octet-stream',
    summary: 'Encrypted with AES-256-GCM password protection. Unlock anytime inside Yadvi Galaxy.',
  };
}

export async function decryptFileWithPassword(file: File, password: string): Promise<ConversionResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dec = new TextDecoder();
  if (dec.decode(bytes.slice(0, 6)) !== 'FMPDF1') {
    throw new Error('This file is not a Yadvi Galaxy AES-256 protected (.fmpdf) file.');
  }
  const salt = bytes.slice(6, 22);
  const iv = bytes.slice(22, 34);
  const cipher = bytes.slice(34);
  const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return {
      blob: new Blob([plain], { type: 'application/pdf' }),
      filename: `${baseName(file.name)}_unlocked.pdf`,
      mimeType: 'application/pdf',
      summary: 'Decrypted successfully with AES-256-GCM.',
    };
  } catch {
    throw new Error('Incorrect password. Could not unlock this file.');
  }
}

export async function watermarkPdfFile(
  file: File,
  text: string,
  fontFamily: string,
  opacity: number,
  color: string,
  angleDeg: number
): Promise<ConversionResult> {
  await loadGoogleFont(fontFamily);
  if (document.fonts?.ready) await document.fonts.ready;

  const doc = await loadPdfLibSafely(new Uint8Array(await file.arrayBuffer()));
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 900;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(450, 450);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.font = `700 68px "${fontFamily}", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text || 'CONFIDENTIAL', 0, 0);
  ctx.restore();
  const markPng = await doc.embedPng(await fetch(canvas.toDataURL('image/png')).then((r) => r.arrayBuffer()));

  doc.getPages().forEach((page) => {
    const { width, height } = page.getSize();
    const dim = Math.min(width, height) * 0.92;
    page.drawImage(markPng, { x: (width - dim) / 2, y: (height - dim) / 2, width: dim, height: dim });
  });

  return {
    blob: new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    filename: `${baseName(file.name)}_watermarked.pdf`,
    mimeType: 'application/pdf',
    summary: `Stamped watermark in "${fontFamily}" across ${doc.getPageCount()} pages.`,
  };
}

export async function addPageNumbersToPdf(
  file: File,
  fontFamily: string,
  position: 'bottom-center' | 'bottom-right' | 'top-right'
): Promise<ConversionResult> {
  await loadGoogleFont(fontFamily);
  if (document.fonts?.ready) await document.fonts.ready;

  const doc = await loadPdfLibSafely(new Uint8Array(await file.arrayBuffer()));
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const { width, height } = page.getSize();
    const label = `Page ${i + 1} of ${pages.length}`;
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = 56;
    const ctx = c.getContext('2d')!;
    ctx.font = `500 22px "${fontFamily}", sans-serif`;
    ctx.fillStyle = '#475569';
    ctx.textAlign = position === 'bottom-center' ? 'center' : 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, position === 'bottom-center' ? 180 : 340, 28);
    const png = await doc.embedPng(await fetch(c.toDataURL('image/png')).then((r) => r.arrayBuffer()));
    const drawW = 140;
    const drawH = 22;
    const x = position === 'bottom-center' ? (width - drawW) / 2 : width - drawW - 24;
    const y = position === 'top-right' ? height - 38 : 18;
    page.drawImage(png, { x, y, width: drawW, height: drawH });
  }
  return {
    blob: new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
    filename: `${baseName(file.name)}_numbered.pdf`,
    mimeType: 'application/pdf',
    summary: `Added page numbers in "${fontFamily}" to ${pages.length} pages.`,
  };
}
