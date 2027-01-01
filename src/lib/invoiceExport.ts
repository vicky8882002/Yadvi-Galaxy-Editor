import { PDFDocument, StandardFonts, rgb, type RGB } from 'pdf-lib';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import JSZip from 'jszip';
import type { InvoiceData } from '../types/invoice';
import {
  INVOICE_TEMPLATES,
  calculateInvoiceTotals,
  formatMoney,
  formatTermPrefix,
  lineNetAmount,
  numberToWords,
} from '../data/invoiceCatalog';

// --- Helpers ---

function hexToRgb01(hex: string, fallback: RGB = rgb(0.06, 0.09, 0.16)): RGB {
  const clean = String(hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return rgb(r, g, b);
  }
  return fallback;
}

function pdfSafeText(raw: string): string {
  // Replace common Unicode glyphs unsupported by StandardFonts WinAnsi
  return String(raw || '')
    .replace(/₹/g, 'INR ')
    .replace(/€|EUR/g, 'EUR')
    .replace(/✓/g, '[v]')
    .replace(/▪/g, '*')
    .replace(/→/g, '->')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/•/g, '*')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${line} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      line = next;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } | null {
  try {
    const [head, b64] = dataUrl.split(',');
    if (!head || !b64) return null;
    const mimeMatch = head.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, mime };
  } catch {
    return null;
  }
}

export function safeInvoiceFilename(data: InvoiceData, ext: string): string {
  const base = (data.invoiceNumber || 'invoice')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-');
  return `${base || 'invoice'}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// --- High-DPI HTML5 Canvas Renderer (used for PNG, JPG, WEBP & PSD) ---

export async function renderInvoiceToCanvas(data: InvoiceData): Promise<HTMLCanvasElement> {
  const W = 1240; // A4 @ 150 DPI
  const H = 1754;
  const PAD = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const tpl = INVOICE_TEMPLATES.find((t) => t.id === data.templateId) || INVOICE_TEMPLATES[0];
  const totals = calculateInvoiceTotals(data);
  const cur = data.currencySymbol || '$';

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Left accent bar for sidebar variant
  if (tpl.variant === 'sidebar') {
    ctx.fillStyle = data.primaryColor || tpl.primaryColor;
    ctx.fillRect(0, 0, 22, H);
  }

  // Optional watermark
  if (data.showWatermark && data.watermarkText.trim()) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-0.52);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.045)';
    ctx.font = 'bold 148px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(data.watermarkText.toUpperCase(), 0, 40);
    ctx.restore();
  }

  const headerBg = data.headerBg || tpl.headerBg;
  const headerText = data.headerText || tpl.headerText;
  const primary = data.primaryColor || tpl.primaryColor;
  const accent = data.accentColor || tpl.accentColor;
  const isLightHeader = ['#ffffff', '#f8fafc', '#f0fdf4', '#eff6ff', '#ecfeff', '#fff7ed'].includes(
    headerBg.toLowerCase()
  );

  // Header band
  let y = 0;
  const headerH = 220;
  if (tpl.variant === 'banner' || tpl.variant === 'modern_dark' || tpl.variant === 'executive' || tpl.variant === 'creative' || tpl.variant === 'stripe') {
    ctx.fillStyle = headerBg;
    ctx.fillRect(0, 0, W, headerH);
    if (tpl.variant === 'stripe' || tpl.variant === 'executive') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, headerH, W, 8);
    }
  } else {
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, W, 10);
    if (!isLightHeader) {
      ctx.fillStyle = headerBg;
      ctx.fillRect(0, 10, W, headerH - 10);
    }
  }

  // Logo image
  const logoImg = await loadImage(data.logo.dataUrl);
  let logoDrawW = 0;
  if (logoImg) {
    const scale = 1.65;
    const maxW = Math.min(260, Math.max(48, (data.logo.width || 110) * scale));
    const maxH = Math.min(130, Math.max(36, (data.logo.height || 60) * scale));
    const ratio = Math.min(maxW / logoImg.width, maxH / logoImg.height);
    const dw = logoImg.width * ratio;
    const dh = logoImg.height * ratio;
    const lx = data.logo.align === 'center' ? W / 2 - dw / 2 : data.logo.align === 'right' ? W - PAD - dw : PAD;
    const ly = 42;
    ctx.save();
    if (data.logo.borderRadius > 0) {
      const r = Math.min(dw, dh, data.logo.borderRadius * 1.6) / 2;
      ctx.beginPath();
      ctx.roundRect(lx, ly, dw, dh, r);
      ctx.clip();
    }
    ctx.drawImage(logoImg, lx, ly, dw, dh);
    ctx.restore();
    if (data.logo.align === 'left') logoDrawW = dw + 20;
  }

  const headColor =
    tpl.variant === 'banner' || tpl.variant === 'modern_dark' || tpl.variant === 'executive' || tpl.variant === 'creative' || tpl.variant === 'stripe' || !isLightHeader
      ? headerText
      : '#0f172a';
  const headMuted =
    headColor.toLowerCase() === '#ffffff' || headColor.toLowerCase() === '#f8fafc'
      ? 'rgba(255,255,255,0.82)'
      : '#475569';

  // From Company Name in header
  ctx.textAlign = 'left';
  ctx.fillStyle = headColor;
  ctx.font = 'bold 34px Inter, Arial, sans-serif';
  ctx.fillText(data.from.name || 'Your Business', PAD + logoDrawW, 86, W - PAD * 2 - 330 - logoDrawW);
  ctx.font = '18px Inter, Arial, sans-serif';
  ctx.fillStyle = headMuted;
  if (data.from.tagline) ctx.fillText(data.from.tagline, PAD + logoDrawW, 118, W - PAD * 2 - 330 - logoDrawW);
  if (data.from.taxId) ctx.fillText(data.from.taxId, PAD + logoDrawW, 146);
  const contactLine = [data.from.phone, data.from.email].filter(Boolean).join('  ·  ');
  if (contactLine) ctx.fillText(contactLine, PAD + logoDrawW, 174, W - PAD * 2 - 330 - logoDrawW);

  // Invoice Title & Meta right
  ctx.textAlign = 'right';
  ctx.fillStyle = headColor;
  ctx.font = 'bold 42px Inter, Arial, sans-serif';
  ctx.fillText((data.docTitle || 'INVOICE').toUpperCase(), W - PAD, 88);
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillStyle = headMuted;
  ctx.fillText(`# ${data.invoiceNumber}`, W - PAD, 122);
  if (data.status && data.status !== 'NONE') {
    ctx.font = 'bold 15px Inter, Arial, sans-serif';
    const badgeW = ctx.measureText(data.status).width + 26;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    if (isLightHeader && tpl.variant !== 'banner') ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.roundRect(W - PAD - badgeW, 140, badgeW, 30, 6);
    ctx.fill();
    ctx.fillStyle = headColor;
    ctx.fillText(data.status, W - PAD - 13, 161);
  }

  y = headerH + 38;

  // Separator line if light header
  if (isLightHeader && tpl.variant !== 'banner' && tpl.variant !== 'modern_dark') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, headerH + 4);
    ctx.lineTo(W - PAD, headerH + 4);
    ctx.stroke();
  }

  // Bill To & Invoice Metadata Row
  ctx.textAlign = 'left';
  const colMid = W * 0.56;
  ctx.fillStyle = primary;
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillText('BILL TO', PAD, y);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px Inter, Arial, sans-serif';
  ctx.fillText(data.billTo.name || 'Client Name', PAD, y + 28);
  ctx.font = '16px Inter, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  let by = y + 54;
  [data.billTo.tagline, data.billTo.address, data.billTo.cityStateZip, data.billTo.country, data.billTo.taxId, data.billTo.phone, data.billTo.email]
    .filter(Boolean)
    .forEach((line) => {
      ctx.fillText(line, PAD, by, colMid - PAD - 24);
      by += 22;
    });

  // Meta Box right
  const metaX = colMid;
  const metaW = W - PAD - metaX;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(metaX, y - 14, metaW, 152, 10);
  ctx.fill();
  ctx.stroke();

  const metaRows: Array<[string, string]> = [
    ['Invoice Number', data.invoiceNumber],
    ['Issue Date', data.issueDate],
    ['Due Date', data.dueDate],
    ['PO / Ref #', data.poNumber || '—'],
    ['Place of Supply', data.placeOfSupply || '—'],
  ];
  let my = y + 14;
  for (const [k, v] of metaRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '15px Inter, Arial, sans-serif';
    ctx.fillText(k, metaX + 18, my);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px Inter, Arial, sans-serif';
    ctx.fillText(v, W - PAD - 18, my);
    my += 26;
  }

  y = Math.max(by + 24, y + 172);

  // Table Columns
  const tableW = W - PAD * 2;
  const cols: Array<{ label: string; w: number; align: CanvasTextAlign }> = [];
  if (data.columns.showIndex) cols.push({ label: '#', w: 46, align: 'center' });
  const descExtra =
    (data.columns.showIndex ? 0 : 46) +
    (data.columns.showHsnSac ? 0 : 104) +
    (data.columns.showUnit ? 0 : 80) +
    (data.columns.showDiscount ? 0 : 84) +
    (data.columns.showTax ? 0 : 76);
  cols.push({ label: 'DESCRIPTION', w: 390 + descExtra, align: 'left' });
  if (data.columns.showHsnSac) cols.push({ label: 'HSN/SAC', w: 104, align: 'center' });
  cols.push({ label: 'QTY', w: 72, align: 'right' });
  if (data.columns.showUnit) cols.push({ label: 'UNIT', w: 80, align: 'center' });
  cols.push({ label: 'RATE', w: 120, align: 'right' });
  if (data.columns.showDiscount) cols.push({ label: 'DISC%', w: 84, align: 'right' });
  if (data.columns.showTax) cols.push({ label: 'TAX%', w: 76, align: 'right' });
  cols.push({ label: 'AMOUNT', w: 140, align: 'right' });

  // Header row
  const thBg = data.tableHeaderBg || accent || '#0f172a';
  const thText = data.tableHeaderText || '#ffffff';
  ctx.fillStyle = thBg;
  ctx.fillRect(PAD, y, tableW, 44);
  let cx = PAD;
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillStyle = thText;
  for (const col of cols) {
    ctx.textAlign = col.align;
    const tx = col.align === 'left' ? cx + 10 : col.align === 'right' ? cx + col.w - 10 : cx + col.w / 2;
    ctx.fillText(col.label, tx, y + 27);
    cx += col.w;
  }
  y += 44;

  // Item Rows
  data.items.slice(0, 14).forEach((item, idx) => {
    const descLines = wrapCanvasText(ctx, item.detail || '', cols[data.columns.showIndex ? 1 : 0].w - 20);
    const rowH = Math.max(54, 42 + descLines.slice(0, 2).length * 18);
    if (tpl.tableStriped && idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(PAD, y, tableW, rowH);
    }
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD, y + rowH);
    ctx.lineTo(W - PAD, y + rowH);
    ctx.stroke();

    const vals: string[] = [];
    if (data.columns.showIndex) vals.push(String(idx + 1));
    vals.push(item.description || 'Item');
    if (data.columns.showHsnSac) vals.push(item.hsnSac || '—');
    vals.push(String(item.quantity));
    if (data.columns.showUnit) vals.push(item.unit || '');
    vals.push(formatMoney(item.rate, cur));
    if (data.columns.showDiscount) vals.push(`${item.discountPct || 0}%`);
    if (data.columns.showTax) vals.push(`${item.taxPct || 0}%`);
    vals.push(formatMoney(lineNetAmount(item, data), cur));

    let rx = PAD;
    cols.forEach((col, ci) => {
      const isDesc = (data.columns.showIndex && ci === 1) || (!data.columns.showIndex && ci === 0);
      ctx.textAlign = col.align;
      const tx = col.align === 'left' ? rx + 10 : col.align === 'right' ? rx + col.w - 10 : rx + col.w / 2;
      ctx.fillStyle = '#0f172a';
      ctx.font = isDesc || ci === cols.length - 1 ? 'bold 16px Inter, Arial, sans-serif' : '15px Inter, Arial, sans-serif';
      ctx.fillText(vals[ci], tx, y + 26, col.w - 16);
      if (isDesc && descLines.length > 0) {
        ctx.fillStyle = '#64748b';
        ctx.font = '13px Inter, Arial, sans-serif';
        descLines.slice(0, 2).forEach((ln, li) => {
          ctx.fillText(ln, tx, y + 45 + li * 16, col.w - 16);
        });
      }
      rx += col.w;
    });
    y += rowH;
  });

  y += 28;

  // Bottom Left: Bank / Payment Info & Notes | Bottom Right: Totals Box
  const leftW = tableW * 0.52;
  const rightX = PAD + leftW + 32;
  const rightW = tableW - leftW - 32;

  ctx.textAlign = 'left';
  ctx.fillStyle = primary;
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillText('PAYMENT DETAILS', PAD, y);
  let py = y + 24;
  ctx.font = '15px Inter, Arial, sans-serif';
  ctx.fillStyle = '#334155';
  const bankLines = [
    data.paymentInfo.bankName ? `Bank: ${data.paymentInfo.bankName}` : '',
    data.paymentInfo.accountName ? `A/C Name: ${data.paymentInfo.accountName}` : '',
    data.paymentInfo.accountNumber ? `A/C No: ${data.paymentInfo.accountNumber}` : '',
    data.paymentInfo.ifscSwift ? `IFSC/SWIFT: ${data.paymentInfo.ifscSwift}` : '',
    data.paymentInfo.upiId ? `UPI ID: ${data.paymentInfo.upiId}` : '',
  ].filter(Boolean);
  bankLines.forEach((ln) => {
    ctx.fillText(ln, PAD, py, leftW);
    py += 22;
  });
  if (data.showAmountInWords) {
    py += 10;
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('AMOUNT IN WORDS', PAD, py);
    py += 20;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'italic 15px Inter, Arial, sans-serif';
    wrapCanvasText(ctx, numberToWords(totals.grandTotal, data.currencyCode), leftW).forEach((ln) => {
      ctx.fillText(ln, PAD, py);
      py += 20;
    });
  }

  // Totals right
  const totRows: Array<[string, string, boolean?]> = [
    ['Subtotal', formatMoney(totals.subtotal, cur)],
  ];
  if (totals.lineDiscountTotal > 0) totRows.push(['Line Discount', `-${formatMoney(totals.lineDiscountTotal, cur)}`]);
  if (totals.globalDiscountAmount > 0) totRows.push([`Discount (${data.globalDiscountPct}%)`, `-${formatMoney(totals.globalDiscountAmount, cur)}`]);
  if (data.taxMode === 'gst_split') {
    totRows.push([`CGST`, formatMoney(totals.cgst, cur)]);
    totRows.push([`SGST`, formatMoney(totals.sgst, cur)]);
  } else if (data.taxMode === 'igst') {
    totRows.push([`IGST`, formatMoney(totals.igst, cur)]);
  } else if (data.taxMode === 'single') {
    totRows.push([data.taxLabel || 'Tax', formatMoney(totals.taxTotal, cur)]);
  }
  if (totals.shippingFee > 0) totRows.push(['Shipping', formatMoney(totals.shippingFee, cur)]);
  if (data.roundOff && totals.roundOffAmount !== 0) totRows.push(['Round Off', formatMoney(totals.roundOffAmount, cur)]);

  let ty = y;
  for (const [label, val] of totRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '16px Inter, Arial, sans-serif';
    ctx.fillText(label, rightX, ty);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.fillText(val, W - PAD, ty);
    ty += 26;
  }

  // Grand total bar
  ty += 6;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(rightX - 10, ty - 22, rightW + 10, 48, 8);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.fillText('GRAND TOTAL', rightX + 8, ty + 9);
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px Inter, Arial, sans-serif';
  ctx.fillText(formatMoney(totals.grandTotal, cur), W - PAD - 8, ty + 10);
  ty += 44;

  if (totals.amountPaid > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '15px Inter, Arial, sans-serif';
    ctx.fillText('Amount Paid', rightX, ty);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 15px Inter, Arial, sans-serif';
    ctx.fillText(`-${formatMoney(totals.amountPaid, cur)}`, W - PAD, ty);
    ty += 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.fillText('Balance Due', rightX, ty);
    ctx.textAlign = 'right';
    ctx.fillStyle = primary;
    ctx.fillText(formatMoney(totals.balanceDue, cur), W - PAD, ty);
    ty += 20;
  }

  y = Math.max(py, ty) + 34;

  // Notes
  if (data.notes.trim() && y < H - 360) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('NOTES', PAD, y);
    y += 20;
    ctx.fillStyle = '#334155';
    ctx.font = '15px Inter, Arial, sans-serif';
    wrapCanvasText(ctx, data.notes, tableW).slice(0, 3).forEach((ln) => {
      ctx.fillText(ln, PAD, y);
      y += 20;
    });
    y += 18;
  }

  // Terms & Conditions (Row or Column + Bullet/Number/None)
  const termsAreaTop = Math.min(y, H - 330);
  const sigAreaTop = H - 210;
  let tcY = termsAreaTop;

  if (data.terms.length > 0 && tcY < sigAreaTop - 40) {
    ctx.textAlign = 'left';
    ctx.fillStyle = primary;
    ctx.font = 'bold 14px Inter, Arial, sans-serif';
    ctx.fillText((data.termsHeading || 'Terms & Conditions').toUpperCase(), PAD, tcY);
    tcY += 22;

    ctx.font = '14px Inter, Arial, sans-serif';
    if (data.termsLayout === 'column') {
      const colW = (tableW - 36) / 2;
      let leftY = tcY;
      let rightY = tcY;
      data.terms.forEach((t, idx) => {
        const isRight = idx % 2 === 1;
        const x0 = isRight ? PAD + colW + 36 : PAD;
        let cy = isRight ? rightY : leftY;
        if (cy > sigAreaTop - 24) return;
        const prefix = formatTermPrefix(idx, data.termsBulletStyle, data.termsCustomPrefix);
        const full = `${prefix ? `${prefix} ` : ''}${t.text}`;
        ctx.fillStyle = '#334155';
        wrapCanvasText(ctx, full, colW).slice(0, 3).forEach((ln) => {
          ctx.fillText(ln, x0, cy);
          cy += 18;
        });
        cy += 6;
        if (isRight) rightY = cy;
        else leftY = cy;
      });
    } else {
      for (let i = 0; i < data.terms.length; i++) {
        if (tcY > sigAreaTop - 22) break;
        const prefix = formatTermPrefix(i, data.termsBulletStyle, data.termsCustomPrefix);
        const full = `${prefix ? `${prefix} ` : ''}${data.terms[i].text}`;
        ctx.fillStyle = '#334155';
        wrapCanvasText(ctx, full, tableW).slice(0, 2).forEach((ln) => {
          ctx.fillText(ln, PAD, tcY);
          tcY += 18;
        });
        tcY += 4;
      }
    }
  }

  // Signature block (bottom right)
  const sigX = W - PAD - 290;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, sigAreaTop - 16);
  ctx.lineTo(W - PAD, sigAreaTop - 16);
  ctx.stroke();

  const sigImg = await loadImage(data.signature.dataUrl);
  if (sigImg && data.signature.mode !== 'text') {
    const sw = Math.min(240, Math.max(80, data.signature.width * 1.45));
    const sh = Math.min(92, Math.max(36, data.signature.height * 1.45));
    const r = Math.min(sw / sigImg.width, sh / sigImg.height);
    const dw = sigImg.width * r;
    const dh = sigImg.height * r;
    ctx.drawImage(sigImg, sigX + (260 - dw) / 2, sigAreaTop + 10 + (78 - dh) / 2, dw, dh);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = primary;
    ctx.font = 'italic 30px Georgia, serif';
    ctx.fillText(data.signature.signerName || 'Authorized Signatory', sigX + 130, sigAreaTop + 62, 260);
  }
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sigX, sigAreaTop + 96);
  ctx.lineTo(W - PAD - 10, sigAreaTop + 96);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px Inter, Arial, sans-serif';
  ctx.fillText(data.signature.label || 'Authorized Signature', sigX + 130, sigAreaTop + 118);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px Inter, Arial, sans-serif';
  const signerMeta = [data.signature.signerName, data.signature.designation].filter(Boolean).join(' · ');
  if (signerMeta) ctx.fillText(signerMeta, sigX + 130, sigAreaTop + 138);
  if (data.signature.dateLabel) ctx.fillText(`Date: ${data.signature.dateLabel}`, sigX + 130, sigAreaTop + 156);

  // Footer tagline bottom left
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '13px Inter, Arial, sans-serif';
  ctx.fillText(data.footerTagline || 'Thank you for your business!', PAD, H - 46, W - PAD * 2 - 310);

  return canvas;
}

// --- Image Export (PNG, JPG, WEBP) ---

export async function exportInvoiceImageBlob(
  data: InvoiceData,
  format: 'png' | 'jpg' | 'webp' = 'png'
): Promise<Blob> {
  const canvas = await renderInvoiceToCanvas(data);
  const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not render invoice image.'))),
      mime,
      format === 'png' ? 1 : 0.94
    );
  });
}

// --- Genuine Adobe Photoshop PSD v1 Binary Export (uncompressed RGB) ---

export async function exportInvoicePsdBlob(data: InvoiceData): Promise<Blob> {
  const canvas = await renderInvoiceToCanvas(data);
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, width, height).data;
  const pixelCount = width * height;

  // Header(26) + ColorMode(4) + ImageResources(4) + LayerMask(4) + Compression(2) + Planar RGB(3 * W * H)
  const totalBytes = 26 + 4 + 4 + 4 + 2 + pixelCount * 3;
  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  // Signature '8BPS'
  out[0] = 0x38;
  out[1] = 0x42;
  out[2] = 0x50;
  out[3] = 0x53;
  view.setUint16(4, 1, false); // Version 1
  // Bytes 6..11 reserved (0)
  view.setUint16(12, 3, false); // Channels: RGB (3)
  view.setUint32(14, height, false);
  view.setUint32(18, width, false);
  view.setUint16(22, 8, false); // 8-bit depth
  view.setUint16(24, 3, false); // Color mode: RGB = 3

  // Color Mode Data length = 0 (offset 26)
  view.setUint32(26, 0, false);
  // Image Resources length = 0 (offset 30)
  view.setUint32(30, 0, false);
  // Layer and Mask Information length = 0 (offset 34)
  view.setUint32(34, 0, false);
  // Compression = 0 (Raw uncompressed) (offset 38)
  view.setUint16(38, 0, false);

  // Planar R, then G, then B
  const rStart = 40;
  const gStart = rStart + pixelCount;
  const bStart = gStart + pixelCount;
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    out[rStart + i] = img[o];
    out[gStart + i] = img[o + 1];
    out[bStart + i] = img[o + 2];
  }

  return new Blob([buf], { type: 'image/vnd.adobe.photoshop' });
}

// --- Vector PDF Export (using pdf-lib) ---

export async function exportInvoicePdfBlob(data: InvoiceData): Promise<Blob> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 points
  const { width: W, height: H } = page.getSize();
  const PAD = 34;

  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontItalic = await doc.embedFont(StandardFonts.HelveticaOblique);

  const tpl = INVOICE_TEMPLATES.find((t) => t.id === data.templateId) || INVOICE_TEMPLATES[0];
  const primary = hexToRgb01(data.primaryColor || tpl.primaryColor);
  const headerBg = hexToRgb01(data.headerBg || tpl.headerBg, rgb(1, 1, 1));
  const headerText = hexToRgb01(data.headerText || tpl.headerText, rgb(1, 1, 1));
  const thBg = hexToRgb01(data.tableHeaderBg || tpl.accentColor);
  const thText = hexToRgb01(data.tableHeaderText || '#ffffff', rgb(1, 1, 1));
  const darkText = rgb(0.06, 0.09, 0.16);
  const mutedText = rgb(0.39, 0.45, 0.55);
  const lightBorder = rgb(0.85, 0.88, 0.92);
  const softFill = rgb(0.97, 0.98, 0.99);

  const totals = calculateInvoiceTotals(data);
  const cur = pdfSafeText(data.currencySymbol || '$');

  // Header band
  const headerH = 104;
  page.drawRectangle({ x: 0, y: H - headerH, width: W, height: headerH, color: headerBg });
  if (tpl.variant === 'sidebar') {
    page.drawRectangle({ x: 0, y: 0, width: 10, height: H, color: primary });
  }

  let logoOffset = 0;
  if (data.logo.dataUrl) {
    const parsed = dataUrlToBytes(data.logo.dataUrl);
    if (parsed) {
      try {
        const img = parsed.mime.includes('jpeg') || parsed.mime.includes('jpg')
          ? await doc.embedJpg(parsed.bytes)
          : await doc.embedPng(parsed.bytes);
        const maxW = Math.min(110, data.logo.width * 0.72);
        const maxH = Math.min(58, data.logo.height * 0.72);
        const ratio = Math.min(maxW / img.width, maxH / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        page.drawImage(img, { x: PAD, y: H - 20 - dh, width: dw, height: dh });
        logoOffset = dw + 12;
      } catch {
        // ignore unsupported image
      }
    }
  }

  page.drawText(pdfSafeText(data.from.name || 'Your Business'), {
    x: PAD + logoOffset,
    y: H - 38,
    size: 16,
    font: fontBold,
    color: headerText,
  });
  if (data.from.tagline) {
    page.drawText(pdfSafeText(data.from.tagline), {
      x: PAD + logoOffset,
      y: H - 54,
      size: 8.5,
      font: fontReg,
      color: headerText,
    });
  }
  if (data.from.taxId) {
    page.drawText(pdfSafeText(data.from.taxId), {
      x: PAD + logoOffset,
      y: H - 68,
      size: 8,
      font: fontReg,
      color: headerText,
    });
  }
  const fContact = [data.from.phone, data.from.email].filter(Boolean).join(' | ');
  if (fContact) {
    page.drawText(pdfSafeText(fContact), {
      x: PAD + logoOffset,
      y: H - 82,
      size: 8,
      font: fontReg,
      color: headerText,
    });
  }

  const titleTxt = pdfSafeText((data.docTitle || 'INVOICE').toUpperCase());
  const titleW = fontBold.widthOfTextAtSize(titleTxt, 19);
  page.drawText(titleTxt, { x: W - PAD - titleW, y: H - 40, size: 19, font: fontBold, color: headerText });
  const numTxt = pdfSafeText(`# ${data.invoiceNumber}`);
  const numW = fontBold.widthOfTextAtSize(numTxt, 9.5);
  page.drawText(numTxt, { x: W - PAD - numW, y: H - 58, size: 9.5, font: fontBold, color: headerText });

  // Bill To + Metadata
  let y = H - headerH - 26;
  page.drawText('BILL TO', { x: PAD, y, size: 7.5, font: fontBold, color: primary });
  page.drawText(pdfSafeText(data.billTo.name || 'Client'), { x: PAD, y: y - 14, size: 11, font: fontBold, color: darkText });
  let by = y - 27;
  [data.billTo.address, data.billTo.cityStateZip, data.billTo.country, data.billTo.taxId, data.billTo.phone, data.billTo.email]
    .filter(Boolean)
    .forEach((ln) => {
      page.drawText(pdfSafeText(ln), { x: PAD, y: by, size: 8, font: fontReg, color: mutedText });
      by -= 11;
    });

  // Meta Box right
  const boxX = W * 0.56;
  const boxW = W - PAD - boxX;
  page.drawRectangle({ x: boxX, y: y - 68, width: boxW, height: 78, color: softFill, borderColor: lightBorder, borderWidth: 0.75 });
  const metaRows: Array<[string, string]> = [
    ['Invoice #', data.invoiceNumber],
    ['Issue Date', data.issueDate],
    ['Due Date', data.dueDate],
    ['PO / Ref', data.poNumber || '-'],
    ['Supply', data.placeOfSupply || '-'],
  ];
  let my = y - 8;
  for (const [k, v] of metaRows) {
    page.drawText(pdfSafeText(k), { x: boxX + 8, y: my, size: 7.5, font: fontReg, color: mutedText });
    const vs = pdfSafeText(v);
    const vw = fontBold.widthOfTextAtSize(vs, 7.5);
    page.drawText(vs, { x: W - PAD - 8 - vw, y: my, size: 7.5, font: fontBold, color: darkText });
    my -= 13;
  }

  y = Math.min(by, y - 84) - 14;

  // Table header
  const tableW = W - PAD * 2;
  page.drawRectangle({ x: PAD, y: y - 18, width: tableW, height: 22, color: thBg });
  page.drawText('#', { x: PAD + 6, y: y - 10, size: 7.5, font: fontBold, color: thText });
  page.drawText('DESCRIPTION', { x: PAD + 26, y: y - 10, size: 7.5, font: fontBold, color: thText });
  page.drawText('QTY', { x: PAD + 290, y: y - 10, size: 7.5, font: fontBold, color: thText });
  page.drawText('RATE', { x: PAD + 340, y: y - 10, size: 7.5, font: fontBold, color: thText });
  page.drawText('TAX%', { x: PAD + 410, y: y - 10, size: 7.5, font: fontBold, color: thText });
  page.drawText('AMOUNT', { x: W - PAD - 56, y: y - 10, size: 7.5, font: fontBold, color: thText });
  y -= 22;

  for (let i = 0; i < Math.min(data.items.length, 16); i++) {
    const it = data.items[i];
    const rowH = it.detail ? 30 : 22;
    if (i % 2 === 1 && tpl.tableStriped) {
      page.drawRectangle({ x: PAD, y: y - rowH + 4, width: tableW, height: rowH, color: softFill });
    }
    page.drawText(String(i + 1), { x: PAD + 6, y: y - 10, size: 8, font: fontReg, color: mutedText });
    page.drawText(pdfSafeText(it.description || 'Item').slice(0, 46), { x: PAD + 26, y: y - 10, size: 8.5, font: fontBold, color: darkText });
    if (it.detail) {
      page.drawText(pdfSafeText(it.detail).slice(0, 62), { x: PAD + 26, y: y - 20, size: 7, font: fontReg, color: mutedText });
    }
    page.drawText(String(it.quantity), { x: PAD + 290, y: y - 10, size: 8, font: fontReg, color: darkText });
    page.drawText(pdfSafeText(formatMoney(it.rate, cur)), { x: PAD + 332, y: y - 10, size: 8, font: fontReg, color: darkText });
    page.drawText(`${it.taxPct || 0}%`, { x: PAD + 412, y: y - 10, size: 8, font: fontReg, color: darkText });
    const amt = pdfSafeText(formatMoney(lineNetAmount(it, data), cur));
    const aw = fontBold.widthOfTextAtSize(amt, 8);
    page.drawText(amt, { x: W - PAD - 6 - aw, y: y - 10, size: 8, font: fontBold, color: darkText });
    page.drawLine({ start: { x: PAD, y: y - rowH + 4 }, end: { x: W - PAD, y: y - rowH + 4 }, thickness: 0.5, color: lightBorder });
    y -= rowH;
  }

  y -= 18;

  // Payment details left + Totals right
  const rightX = W * 0.58;
  page.drawText('PAYMENT DETAILS', { x: PAD, y, size: 7.5, font: fontBold, color: primary });
  let py = y - 13;
  [
    data.paymentInfo.bankName ? `Bank: ${data.paymentInfo.bankName}` : '',
    data.paymentInfo.accountNumber ? `A/C: ${data.paymentInfo.accountNumber}` : '',
    data.paymentInfo.ifscSwift ? `IFSC/SWIFT: ${data.paymentInfo.ifscSwift}` : '',
    data.paymentInfo.upiId ? `UPI: ${data.paymentInfo.upiId}` : '',
  ]
    .filter(Boolean)
    .forEach((ln) => {
      page.drawText(pdfSafeText(ln), { x: PAD, y: py, size: 7.5, font: fontReg, color: mutedText });
      py -= 11;
    });

  if (data.showAmountInWords) {
    py -= 6;
    page.drawText('Amount in words:', { x: PAD, y: py, size: 7, font: fontBold, color: mutedText });
    py -= 10;
    page.drawText(pdfSafeText(numberToWords(totals.grandTotal, data.currencyCode)).slice(0, 68), {
      x: PAD,
      y: py,
      size: 7.5,
      font: fontItalic,
      color: darkText,
    });
  }

  let ty = y;
  const totLines: Array<[string, string]> = [
    ['Subtotal', formatMoney(totals.subtotal, cur)],
  ];
  if (totals.lineDiscountTotal > 0) totLines.push(['Line Discount', `-${formatMoney(totals.lineDiscountTotal, cur)}`]);
  if (data.taxMode === 'gst_split') {
    totLines.push(['CGST', formatMoney(totals.cgst, cur)]);
    totLines.push(['SGST', formatMoney(totals.sgst, cur)]);
  } else if (data.taxMode === 'igst') {
    totLines.push(['IGST', formatMoney(totals.igst, cur)]);
  } else if (data.taxMode === 'single') {
    totLines.push([data.taxLabel || 'Tax', formatMoney(totals.taxTotal, cur)]);
  }
  if (totals.shippingFee > 0) totLines.push(['Shipping', formatMoney(totals.shippingFee, cur)]);
  for (const [k, v] of totLines) {
    page.drawText(pdfSafeText(k), { x: rightX, y: ty, size: 8, font: fontReg, color: mutedText });
    const vs = pdfSafeText(v);
    const vw = fontBold.widthOfTextAtSize(vs, 8);
    page.drawText(vs, { x: W - PAD - vw, y: ty, size: 8, font: fontBold, color: darkText });
    ty -= 13;
  }

  page.drawRectangle({ x: rightX - 6, y: ty - 16, width: W - PAD - rightX + 6, height: 24, color: primary });
  page.drawText('GRAND TOTAL', { x: rightX + 2, y: ty - 8, size: 8.5, font: fontBold, color: rgb(1, 1, 1) });
  const gt = pdfSafeText(formatMoney(totals.grandTotal, cur));
  const gtw = fontBold.widthOfTextAtSize(gt, 9.5);
  page.drawText(gt, { x: W - PAD - 6 - gtw, y: ty - 8, size: 9.5, font: fontBold, color: rgb(1, 1, 1) });

  // Terms & Conditions
  let tcY = Math.min(py, ty - 34) - 18;
  if (data.terms.length > 0 && tcY > 130) {
    page.drawText(pdfSafeText((data.termsHeading || 'TERMS & CONDITIONS').toUpperCase()), {
      x: PAD,
      y: tcY,
      size: 7.5,
      font: fontBold,
      color: primary,
    });
    tcY -= 13;
    if (data.termsLayout === 'column') {
      const colW = (tableW - 18) / 2;
      let ly = tcY;
      let ry = tcY;
      data.terms.forEach((t, idx) => {
        const isRight = idx % 2 === 1;
        const px = isRight ? PAD + colW + 18 : PAD;
        const cy = isRight ? ry : ly;
        if (cy < 115) return;
        const prefix = formatTermPrefix(idx, data.termsBulletStyle, data.termsCustomPrefix);
        const line = pdfSafeText(`${prefix ? `${prefix} ` : ''}${t.text}`).slice(0, 74);
        page.drawText(line, { x: px, y: cy, size: 7, font: fontReg, color: mutedText });
        if (isRight) ry -= 12;
        else ly -= 12;
      });
    } else {
      data.terms.forEach((t, idx) => {
        if (tcY < 115) return;
        const prefix = formatTermPrefix(idx, data.termsBulletStyle, data.termsCustomPrefix);
        const line = pdfSafeText(`${prefix ? `${prefix} ` : ''}${t.text}`).slice(0, 128);
        page.drawText(line, { x: PAD, y: tcY, size: 7.2, font: fontReg, color: mutedText });
        tcY -= 12;
      });
    }
  }

  // Signature block
  const sigY = 66;
  const sigX = W - PAD - 150;
  page.drawLine({ start: { x: PAD, y: 108 }, end: { x: W - PAD, y: 108 }, thickness: 0.5, color: lightBorder });
  if (data.signature.dataUrl && data.signature.mode !== 'text') {
    const parsed = dataUrlToBytes(data.signature.dataUrl);
    if (parsed) {
      try {
        const img = parsed.mime.includes('jpeg') || parsed.mime.includes('jpg')
          ? await doc.embedJpg(parsed.bytes)
          : await doc.embedPng(parsed.bytes);
        const ratio = Math.min(115 / img.width, 34 / img.height);
        page.drawImage(img, { x: sigX + 18, y: sigY + 4, width: img.width * ratio, height: img.height * ratio });
      } catch {
        // skip
      }
    }
  } else {
    page.drawText(pdfSafeText(data.signature.signerName || 'Authorized'), {
      x: sigX + 12,
      y: sigY + 12,
      size: 13,
      font: fontItalic,
      color: primary,
    });
  }
  page.drawLine({ start: { x: sigX, y: sigY }, end: { x: W - PAD, y: sigY }, thickness: 0.8, color: darkText });
  page.drawText(pdfSafeText(data.signature.label || 'Authorized Signature'), {
    x: sigX + 18,
    y: sigY - 12,
    size: 7.5,
    font: fontBold,
    color: darkText,
  });
  page.drawText(pdfSafeText(data.footerTagline || ''), { x: PAD, y: 28, size: 7, font: fontReg, color: mutedText });

  const bytes = await doc.save();
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/pdf',
  });
}

// --- Editable Word (.docx) Export ---

export async function exportInvoiceDocxBlob(data: InvoiceData): Promise<Blob> {
  const totals = calculateInvoiceTotals(data);
  const cur = data.currencySymbol || '$';
  const primaryHex = (data.primaryColor || '#0f172a').replace('#', '');
  const thHex = (data.tableHeaderBg || '#0f172a').replace('#', '');

  const headerChildren: Paragraph[] = [];
  if (data.logo.dataUrl) {
    const parsed = dataUrlToBytes(data.logo.dataUrl);
    if (parsed) {
      try {
        headerChildren.push(
          new Paragraph({
            children: [
              new ImageRun({
                data: parsed.bytes,
                transformation: { width: Math.min(120, data.logo.width), height: Math.min(60, data.logo.height) },
                type: parsed.mime.includes('jpeg') ? 'jpg' : 'png',
              }),
            ],
          })
        );
      } catch {
        // skip
      }
    }
  }
  headerChildren.push(
    new Paragraph({
      children: [new TextRun({ text: data.from.name || 'Your Business', bold: true, size: 32, color: primaryHex })],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: [data.from.tagline, data.from.taxId, data.from.phone, data.from.email].filter(Boolean).join(' · '),
          size: 18,
          color: '64748b',
        }),
      ],
    })
  );

  const tableRows: TableRow[] = [
    new TableRow({
      children: ['#', 'Description', 'Qty', 'Rate', 'Tax%', 'Amount'].map(
        (h) =>
          new TableCell({
            shading: { fill: thHex, type: ShadingType.CLEAR },
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'ffffff', size: 18 })] })],
          })
      ),
    }),
    ...data.items.map(
      (item, idx) =>
        new TableRow({
          children: [
            String(idx + 1),
            `${item.description}${item.detail ? `\n${item.detail}` : ''}`,
            `${item.quantity} ${item.unit || ''}`.trim(),
            formatMoney(item.rate, cur),
            `${item.taxPct || 0}%`,
            formatMoney(lineNetAmount(item, data), cur),
          ].map(
            (cellTxt, ci) =>
              new TableCell({
                children: [
                  new Paragraph({
                    alignment: ci >= 2 ? AlignmentType.RIGHT : AlignmentType.LEFT,
                    children: [new TextRun({ text: cellTxt, size: 18, bold: ci === 1 || ci === 5 })],
                  }),
                ],
              })
          ),
        })
    ),
  ];

  const termsParas = data.terms.map(
    (t, idx) =>
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `${formatTermPrefix(idx, data.termsBulletStyle, data.termsCustomPrefix)} ${t.text}`.trim(),
            size: 18,
            color: '334155',
          }),
        ],
      })
  );

  const sigChildren: Paragraph[] = [];
  if (data.signature.dataUrl && data.signature.mode !== 'text') {
    const parsed = dataUrlToBytes(data.signature.dataUrl);
    if (parsed) {
      try {
        sigChildren.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new ImageRun({
                data: parsed.bytes,
                transformation: { width: Math.min(130, data.signature.width), height: Math.min(50, data.signature.height) },
                type: parsed.mime.includes('jpeg') ? 'jpg' : 'png',
              }),
            ],
          })
        );
      } catch {
        // skip
      }
    }
  }
  sigChildren.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [new TextRun({ text: data.signature.label || 'Authorized Signature', bold: true, size: 19 })],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      children: [
        new TextRun({
          text: [data.signature.signerName, data.signature.designation, data.signature.dateLabel].filter(Boolean).join(' · '),
          size: 17,
          color: '64748b',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        children: [
          ...headerChildren,
          new Paragraph({ spacing: { before: 160, after: 80 }, children: [new TextRun({ text: `${data.docTitle} #${data.invoiceNumber}`, bold: true, size: 28, color: primaryHex })] }),
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({ text: `Issue Date: ${data.issueDate}   Due Date: ${data.dueDate}   PO: ${data.poNumber || '-'}`, size: 18, color: '475569' }),
            ],
          }),
          new Paragraph({ children: [new TextRun({ text: `Bill To: ${data.billTo.name}`, bold: true, size: 22 })] }),
          new Paragraph({
            spacing: { after: 160 },
            children: [
              new TextRun({
                text: [data.billTo.address, data.billTo.cityStateZip, data.billTo.country, data.billTo.taxId, data.billTo.email].filter(Boolean).join(', '),
                size: 18,
                color: '475569',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: 'cbd5e1' },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: 'cbd5e1' },
              left: { style: BorderStyle.NONE, size: 0, color: 'ffffff' },
              right: { style: BorderStyle.NONE, size: 0, color: 'ffffff' },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'e2e8f0' },
              insideVertical: { style: BorderStyle.NONE, size: 0, color: 'ffffff' },
            },
            rows: tableRows,
          }),
          new Paragraph({ spacing: { before: 180 }, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Subtotal: ${formatMoney(totals.subtotal, cur)}`, size: 20 })] }),
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Tax: ${formatMoney(totals.taxTotal, cur)}`, size: 20 })] }),
          new Paragraph({ spacing: { after: 140 }, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `GRAND TOTAL: ${formatMoney(totals.grandTotal, cur)}`, bold: true, size: 26, color: primaryHex })] }),
          ...(data.showAmountInWords
            ? [new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: `Amount in Words: ${numberToWords(totals.grandTotal, data.currencyCode)}`, italics: true, size: 18 })] })]
            : []),
          new Paragraph({ spacing: { before: 100, after: 60 }, children: [new TextRun({ text: data.termsHeading || 'Terms & Conditions', bold: true, size: 20, color: primaryHex })] }),
          ...termsParas,
          new Paragraph({ spacing: { before: 220 }, children: [] }),
          ...sigChildren,
          new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: data.footerTagline || '', size: 16, color: '94a3b8' })] }),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

// --- CSV & JSON ---

export function exportInvoiceCsvBlob(data: InvoiceData): Blob {
  const totals = calculateInvoiceTotals(data);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows: string[] = [
    ['Invoice Number', data.invoiceNumber, 'Date', data.issueDate, 'Due', data.dueDate, 'Bill To', data.billTo.name].map(esc).join(','),
    '',
    ['#', 'Description', 'Detail', 'HSN/SAC', 'Qty', 'Unit', 'Rate', 'Discount %', 'Tax %', 'Net Amount'].map(esc).join(','),
    ...data.items.map((it, idx) =>
      [idx + 1, it.description, it.detail, it.hsnSac, it.quantity, it.unit, it.rate, it.discountPct, it.taxPct, lineNetAmount(it, data)].map(esc).join(',')
    ),
    '',
    ['Subtotal', totals.subtotal, 'Tax', totals.taxTotal, 'Grand Total', totals.grandTotal, 'Balance Due', totals.balanceDue].map(esc).join(','),
  ];
  return new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}

export function exportInvoiceJsonBlob(data: InvoiceData): Blob {
  const payload = { ...data, computedTotals: calculateInvoiceTotals(data) };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

// --- Complete All-Formats ZIP Bundle ---

export async function exportInvoiceZipBlob(data: InvoiceData): Promise<Blob> {
  const zip = new JSZip();
  const [pdf, docx, png, psd] = await Promise.all([
    exportInvoicePdfBlob(data),
    exportInvoiceDocxBlob(data),
    exportInvoiceImageBlob(data, 'png'),
    exportInvoicePsdBlob(data),
  ]);
  zip.file(safeInvoiceFilename(data, 'pdf'), pdf);
  zip.file(safeInvoiceFilename(data, 'docx'), docx);
  zip.file(safeInvoiceFilename(data, 'png'), png);
  zip.file(safeInvoiceFilename(data, 'psd'), psd);
  zip.file(safeInvoiceFilename(data, 'csv'), exportInvoiceCsvBlob(data));
  zip.file(safeInvoiceFilename(data, 'json'), exportInvoiceJsonBlob(data));
  return zip.generateAsync({ type: 'blob' });
}
