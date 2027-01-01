import * as pdfjsLib from 'pdfjs-dist';
import type { InvoiceData, InvoiceItem, InvoiceTermItem } from '../types/invoice';
import { INVOICE_CURRENCIES, INVOICE_TEMPLATES, createDefaultInvoice } from '../data/invoiceCatalog';
import { openPdfDocumentSafely } from './pdfEngine';
import { PDF_WORKER_URL } from './pdfWorkerSetup';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
}

interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

interface ParsedInvoiceApiResponse {
  docTitle: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  poNumber: string;
  placeOfSupply: string;
  status: InvoiceData['status'];
  currencyCode: string;
  currencySymbol: string;
  templateVariant: string;
  primaryColor: string;
  accentColor: string;
  headerBg: string;
  headerText: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  fontStyle: 'sans' | 'serif' | 'mono';
  taxMode: InvoiceData['taxMode'];
  taxLabel: string;
  globalDiscountPct: number;
  shippingFee: number;
  amountPaid: number;
  from: {
    name: string;
    tagline: string;
    taxId: string;
    address: string;
    cityStateZip: string;
    country: string;
    phone: string;
    email: string;
    website: string;
  };
  billTo: {
    name: string;
    tagline: string;
    taxId: string;
    address: string;
    cityStateZip: string;
    country: string;
    phone: string;
    email: string;
    website: string;
  };
  shipToEnabled: boolean;
  shipTo: string;
  items: Array<{
    description: string;
    detail: string;
    hsnSac: string;
    quantity: number;
    unit: string;
    rate: number;
    discountPct: number;
    taxPct: number;
  }>;
  paymentInfo: {
    bankName: string;
    accountName: string;
    accountNumber: string;
    ifscSwift: string;
    upiId: string;
    paymentNote: string;
  };
  notes: string;
  termsHeading: string;
  terms: string[];
  signature: {
    signerName: string;
    designation: string;
    dateLabel: string;
    label: string;
  };
  footerTagline: string;
  logoBox: BoundingBox | null;
  signatureBox: BoundingBox | null;
  summary: string;
}

export interface ImportedInvoiceOutcome {
  invoice: InvoiceData;
  originalPreviewUrl: string;
  summary: string;
  logoExtracted: boolean;
  signatureExtracted: boolean;
}

async function renderPdfPageToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await openPdfDocumentSafely(bytes, pdfjsLib);
  const page = await pdf.getPage(1);
  const baseVp = page.getViewport({ scale: 1 });
  const targetWidth = 1400;
  const scale = Math.max(1.2, Math.min(2.6, targetWidth / Math.max(1, baseVp.width)));
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas to render the PDF page.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

async function loadImageToCanvas(file: File): Promise<HTMLCanvasElement> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read uploaded image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read uploaded image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode uploaded image.'));
    el.src = dataUrl;
  });

  // Cap large camera photos while keeping sharp detail for OCR & logo cropping
  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(1, Math.max(img.naturalWidth, img.naturalHeight)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas for image processing.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function cropBoxFromCanvas(
  source: HTMLCanvasElement,
  box: BoundingBox,
  padPx = 6
): { dataUrl: string; width: number; height: number } | null {
  const sw = source.width;
  const sh = source.height;
  const x0 = Math.max(0, Math.floor((box.xmin / 1000) * sw) - padPx);
  const y0 = Math.max(0, Math.floor((box.ymin / 1000) * sh) - padPx);
  const x1 = Math.min(sw, Math.ceil((box.xmax / 1000) * sw) + padPx);
  const y1 = Math.min(sh, Math.ceil((box.ymax / 1000) * sh) + padPx);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 16 || h < 12) return null;
  const crop = document.createElement('canvas');
  crop.width = w;
  crop.height = h;
  const ctx = crop.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, x0, y0, w, h, 0, 0, w, h);
  return {
    dataUrl: crop.toDataURL('image/png'),
    width: w,
    height: h,
  };
}

function fontStyleToFamily(style: 'sans' | 'serif' | 'mono'): string {
  if (style === 'serif') return 'Georgia, serif';
  if (style === 'mono') return "'Courier New', monospace";
  return 'Inter, system-ui, sans-serif';
}

export async function importInvoiceFromFile(
  file: File,
  currentInvoice?: InvoiceData
): Promise<ImportedInvoiceOutcome> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
  if (!isPdf && !isImage) {
    throw new Error('Please upload an invoice PDF or image (PNG, JPG, or WEBP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Invoice file is too large (max 12 MB).');
  }

  const pageCanvas = isPdf ? await renderPdfPageToCanvas(file) : await loadImageToCanvas(file);
  const previewDataUrl = pageCanvas.toDataURL('image/png');
  const sendDataUrl =
    isImage && file.type === 'image/jpeg' && pageCanvas.width <= 1800
      ? pageCanvas.toDataURL('image/jpeg', 0.9)
      : previewDataUrl;
  const sendMime = sendDataUrl.startsWith('data:image/jpeg') ? 'image/jpeg' : 'image/png';
  const base64Data = sendDataUrl.split(',')[1] || '';

  const res = await fetch('/api/invoice/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base64Data,
      mimeType: sendMime,
      fileName: file.name,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (body as { error?: string }).error || `Failed to analyze invoice (HTTP ${res.status}).`
    );
  }

  const parsed = body as ParsedInvoiceApiResponse;
  const base = createDefaultInvoice();
  const matchedTemplate =
    INVOICE_TEMPLATES.find((t) => t.variant === parsed.templateVariant) || INVOICE_TEMPLATES[0];
  const matchedCurrency =
    INVOICE_CURRENCIES.find((c) => c.code === parsed.currencyCode) || null;

  // Crop extracted logo and signature straight from the uploaded invoice canvas
  let logo = currentInvoice ? { ...base.logo, dataUrl: '' } : { ...base.logo, dataUrl: '' };
  let logoExtracted = false;
  if (parsed.logoBox) {
    const cropped = cropBoxFromCanvas(pageCanvas, parsed.logoBox, 8);
    if (cropped) {
      const ratio = cropped.width / Math.max(1, cropped.height);
      const targetH = Math.max(36, Math.min(82, Math.round(cropped.height * 0.45)));
      const targetW = Math.max(48, Math.min(220, Math.round(targetH * ratio)));
      logo = {
        dataUrl: cropped.dataUrl,
        width: targetW,
        height: targetH,
        borderRadius: 4,
        align: 'left',
        showBorder: false,
      };
      logoExtracted = true;
    }
  }

  let signature = {
    ...base.signature,
    mode: 'text' as InvoiceData['signature']['mode'],
    dataUrl: '',
    signerName: parsed.signature?.signerName || parsed.from?.name || '',
    designation: parsed.signature?.designation || '',
    dateLabel: parsed.signature?.dateLabel || parsed.issueDate || base.signature.dateLabel,
    label: parsed.signature?.label || 'Authorized Signature',
  };
  let signatureExtracted = false;
  if (parsed.signatureBox) {
    const croppedSig = cropBoxFromCanvas(pageCanvas, parsed.signatureBox, 6);
    if (croppedSig) {
      const ratio = croppedSig.width / Math.max(1, croppedSig.height);
      const targetH = Math.max(38, Math.min(76, Math.round(croppedSig.height * 0.5)));
      const targetW = Math.max(90, Math.min(220, Math.round(targetH * ratio)));
      signature = {
        ...signature,
        mode: 'upload',
        dataUrl: croppedSig.dataUrl,
        width: targetW,
        height: targetH,
      };
      signatureExtracted = true;
    }
  }

  const nowId = Date.now();
  const items: InvoiceItem[] =
    parsed.items.length > 0
      ? parsed.items.map((it, idx) => ({
          id: `imp-${nowId}-${idx}`,
          description: it.description || `Item ${idx + 1}`,
          detail: it.detail || '',
          hsnSac: it.hsnSac || '',
          quantity: it.quantity,
          unit: it.unit || 'Nos',
          rate: it.rate,
          discountPct: it.discountPct || 0,
          taxPct: it.taxPct || 0,
        }))
      : base.items;

  const terms: InvoiceTermItem[] =
    parsed.terms && parsed.terms.length > 0
      ? parsed.terms.map((text, idx) => ({
          id: `imp-term-${nowId}-${idx}`,
          category: 'Imported',
          title: `Term ${idx + 1}`,
          text,
        }))
      : [];

  const invoice: InvoiceData = {
    ...base,
    templateId: matchedTemplate.id,
    docTitle: parsed.docTitle || 'INVOICE',
    invoiceNumber: parsed.invoiceNumber || base.invoiceNumber,
    issueDate: parsed.issueDate || base.issueDate,
    dueDate: parsed.dueDate || base.dueDate,
    poNumber: parsed.poNumber || '',
    placeOfSupply: parsed.placeOfSupply || '',
    status: parsed.status || 'NONE',
    currencyCode: matchedCurrency?.code || parsed.currencyCode || base.currencyCode,
    currencySymbol: matchedCurrency?.symbol || parsed.currencySymbol || base.currencySymbol,
    primaryColor: parsed.primaryColor || matchedTemplate.primaryColor,
    accentColor: parsed.accentColor || matchedTemplate.accentColor,
    headerBg: parsed.headerBg || matchedTemplate.headerBg,
    headerText: parsed.headerText || matchedTemplate.headerText,
    tableHeaderBg: parsed.tableHeaderBg || parsed.primaryColor || matchedTemplate.primaryColor,
    tableHeaderText: parsed.tableHeaderText || '#ffffff',
    fontFamily: fontStyleToFamily(parsed.fontStyle),
    logo,
    from: {
      ...base.from,
      ...parsed.from,
      customFields: [],
    },
    billTo: {
      ...base.billTo,
      ...parsed.billTo,
      customFields: [],
    },
    shipToEnabled: parsed.shipToEnabled,
    shipTo: parsed.shipTo || '',
    columns: {
      showIndex: true,
      showHsnSac: items.some((i) => Boolean(i.hsnSac)),
      showUnit: items.some((i) => Boolean(i.unit)),
      showDiscount: items.some((i) => i.discountPct > 0),
      showTax: parsed.taxMode !== 'none' || items.some((i) => i.taxPct > 0),
    },
    items,
    taxMode: parsed.taxMode,
    taxLabel: parsed.taxLabel || base.taxLabel,
    globalDiscountPct: parsed.globalDiscountPct || 0,
    shippingFee: parsed.shippingFee || 0,
    amountPaid: parsed.amountPaid || 0,
    notes: parsed.notes || '',
    paymentInfo: {
      bankName: parsed.paymentInfo?.bankName || '',
      accountName: parsed.paymentInfo?.accountName || '',
      accountNumber: parsed.paymentInfo?.accountNumber || '',
      ifscSwift: parsed.paymentInfo?.ifscSwift || '',
      upiId: parsed.paymentInfo?.upiId || '',
      paymentNote: parsed.paymentInfo?.paymentNote || '',
    },
    termsHeading: parsed.termsHeading || 'Terms & Conditions',
    terms,
    termsLayout: 'column',
    termsBulletStyle: terms.length > 0 ? 'numbered' : base.termsBulletStyle,
    signature,
    footerTagline: parsed.footerTagline || '',
  };

  return {
    invoice,
    originalPreviewUrl: previewDataUrl,
    summary: parsed.summary,
    logoExtracted,
    signatureExtracted,
  };
}
