import { GoogleGenAI } from '@google/genai';

export interface BoundingBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface ParsedInvoiceItem {
  description: string;
  detail: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rate: number;
  discountPct: number;
  taxPct: number;
}

export interface ParsedInvoiceParty {
  name: string;
  tagline: string;
  taxId: string;
  address: string;
  cityStateZip: string;
  country: string;
  phone: string;
  email: string;
  website: string;
}

export interface ParsedInvoiceResult {
  docTitle: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  poNumber: string;
  placeOfSupply: string;
  status: 'DRAFT' | 'SENT' | 'PAID' | 'PARTIAL' | 'OVERDUE' | 'CANCELLED' | 'NONE';
  currencyCode: string;
  currencySymbol: string;
  templateVariant:
    | 'classic'
    | 'banner'
    | 'split'
    | 'minimal'
    | 'sidebar'
    | 'boxed'
    | 'stripe'
    | 'executive'
    | 'creative'
    | 'grid'
    | 'modern_dark'
    | 'compact';
  primaryColor: string;
  accentColor: string;
  headerBg: string;
  headerText: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  fontStyle: 'sans' | 'serif' | 'mono';
  taxMode: 'none' | 'single' | 'gst_split' | 'igst';
  taxLabel: string;
  globalDiscountPct: number;
  shippingFee: number;
  amountPaid: number;
  from: ParsedInvoiceParty;
  billTo: ParsedInvoiceParty;
  shipToEnabled: boolean;
  shipTo: string;
  items: ParsedInvoiceItem[];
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

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const INVOICE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    docTitle: { type: 'string', description: 'Main invoice heading, e.g. TAX INVOICE, INVOICE, PROFORMA INVOICE, RECEIPT' },
    invoiceNumber: { type: 'string' },
    issueDate: { type: 'string', description: 'ISO date YYYY-MM-DD if visible, else empty string' },
    dueDate: { type: 'string', description: 'ISO date YYYY-MM-DD if visible, else empty string' },
    poNumber: { type: 'string' },
    placeOfSupply: { type: 'string' },
    status: {
      type: 'string',
      enum: ['DRAFT', 'SENT', 'PAID', 'PARTIAL', 'OVERDUE', 'CANCELLED', 'NONE'],
    },
    currencyCode: { type: 'string', description: '3-letter ISO currency code like INR, USD, EUR, GBP, AED' },
    currencySymbol: { type: 'string', description: 'Currency symbol like ₹, $, €, £' },
    templateVariant: {
      type: 'string',
      enum: [
        'classic',
        'banner',
        'split',
        'minimal',
        'sidebar',
        'boxed',
        'stripe',
        'executive',
        'creative',
        'grid',
        'modern_dark',
        'compact',
      ],
      description: 'Closest visual layout match for the uploaded invoice',
    },
    primaryColor: { type: 'string', description: 'Dominant brand hex color like #0f172a' },
    accentColor: { type: 'string', description: 'Secondary accent hex color like #2563eb' },
    headerBg: { type: 'string', description: 'Header background hex color like #ffffff or #1e3a8a' },
    headerText: { type: 'string', description: 'Header text hex color providing readable contrast against headerBg' },
    tableHeaderBg: { type: 'string', description: 'Line-items table header background hex color' },
    tableHeaderText: { type: 'string', description: 'Line-items table header text hex color' },
    fontStyle: { type: 'string', enum: ['sans', 'serif', 'mono'] },
    taxMode: { type: 'string', enum: ['none', 'single', 'gst_split', 'igst'] },
    taxLabel: { type: 'string', description: 'e.g. GST, VAT, Sales Tax, Tax' },
    globalDiscountPct: { type: 'number' },
    shippingFee: { type: 'number' },
    amountPaid: { type: 'number' },
    from: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        tagline: { type: 'string' },
        taxId: { type: 'string' },
        address: { type: 'string' },
        cityStateZip: { type: 'string' },
        country: { type: 'string' },
        phone: { type: 'string' },
        email: { type: 'string' },
        website: { type: 'string' },
      },
      required: ['name'],
    },
    billTo: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        tagline: { type: 'string' },
        taxId: { type: 'string' },
        address: { type: 'string' },
        cityStateZip: { type: 'string' },
        country: { type: 'string' },
        phone: { type: 'string' },
        email: { type: 'string' },
        website: { type: 'string' },
      },
      required: ['name'],
    },
    shipToEnabled: { type: 'boolean' },
    shipTo: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          detail: { type: 'string' },
          hsnSac: { type: 'string' },
          quantity: { type: 'number' },
          unit: { type: 'string' },
          rate: { type: 'number' },
          discountPct: { type: 'number' },
          taxPct: { type: 'number' },
        },
        required: ['description', 'quantity', 'rate'],
      },
    },
    paymentInfo: {
      type: 'object',
      properties: {
        bankName: { type: 'string' },
        accountName: { type: 'string' },
        accountNumber: { type: 'string' },
        ifscSwift: { type: 'string' },
        upiId: { type: 'string' },
        paymentNote: { type: 'string' },
      },
    },
    notes: { type: 'string' },
    termsHeading: { type: 'string' },
    terms: {
      type: 'array',
      items: { type: 'string' },
    },
    signature: {
      type: 'object',
      properties: {
        signerName: { type: 'string' },
        designation: { type: 'string' },
        dateLabel: { type: 'string' },
        label: { type: 'string' },
      },
    },
    footerTagline: { type: 'string' },
    logoBox: {
      type: 'object',
      description: 'Tight normalized bounding box (0 to 1000) around the sender company logo image if visually present. Omit or use zeros if no logo image.',
      properties: {
        present: { type: 'boolean' },
        ymin: { type: 'number' },
        xmin: { type: 'number' },
        ymax: { type: 'number' },
        xmax: { type: 'number' },
      },
      required: ['present', 'ymin', 'xmin', 'ymax', 'xmax'],
    },
    signatureBox: {
      type: 'object',
      description: 'Tight normalized bounding box (0 to 1000) around the handwritten signature or stamp image if visually present. Omit or use zeros if none.',
      properties: {
        present: { type: 'boolean' },
        ymin: { type: 'number' },
        xmin: { type: 'number' },
        ymax: { type: 'number' },
        xmax: { type: 'number' },
      },
      required: ['present', 'ymin', 'xmin', 'ymax', 'xmax'],
    },
    summary: { type: 'string', description: 'Short 1-sentence summary of what was detected from the invoice.' },
  },
  required: [
    'docTitle',
    'currencyCode',
    'templateVariant',
    'primaryColor',
    'accentColor',
    'headerBg',
    'headerText',
    'tableHeaderBg',
    'tableHeaderText',
    'from',
    'billTo',
    'items',
    'summary',
  ],
};

function sanitizeHex(val: unknown, fallback: string): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function sanitizeBox(raw: any): BoundingBox | null {
  if (!raw || raw.present !== true) return null;
  const ymin = Number(raw.ymin);
  const xmin = Number(raw.xmin);
  const ymax = Number(raw.ymax);
  const xmax = Number(raw.xmax);
  if (
    !Number.isFinite(ymin) ||
    !Number.isFinite(xmin) ||
    !Number.isFinite(ymax) ||
    !Number.isFinite(xmax)
  ) {
    return null;
  }
  const cYmin = Math.max(0, Math.min(990, ymin));
  const cXmin = Math.max(0, Math.min(990, xmin));
  const cYmax = Math.max(cYmin + 10, Math.min(1000, ymax));
  const cXmax = Math.max(cXmin + 10, Math.min(1000, xmax));
  if (cYmax - cYmin < 12 || cXmax - cXmin < 12) return null;
  return { ymin: cYmin, xmin: cXmin, ymax: cYmax, xmax: cXmax };
}

function sanitizeParty(raw: any): ParsedInvoiceParty {
  return {
    name: String(raw?.name || '').trim().slice(0, 140),
    tagline: String(raw?.tagline || '').trim().slice(0, 160),
    taxId: String(raw?.taxId || '').trim().slice(0, 80),
    address: String(raw?.address || '').trim().slice(0, 240),
    cityStateZip: String(raw?.cityStateZip || '').trim().slice(0, 140),
    country: String(raw?.country || '').trim().slice(0, 80),
    phone: String(raw?.phone || '').trim().slice(0, 60),
    email: String(raw?.email || '').trim().slice(0, 120),
    website: String(raw?.website || '').trim().slice(0, 160),
  };
}

function sanitizeDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function sanitizeVariant(raw: unknown): ParsedInvoiceResult['templateVariant'] {
  const allowed = new Set<ParsedInvoiceResult['templateVariant']>([
    'classic',
    'banner',
    'split',
    'minimal',
    'sidebar',
    'boxed',
    'stripe',
    'executive',
    'creative',
    'grid',
    'modern_dark',
    'compact',
  ]);
  const s = String(raw || 'classic') as ParsedInvoiceResult['templateVariant'];
  return allowed.has(s) ? s : 'classic';
}

function sanitizeStatus(raw: unknown): ParsedInvoiceResult['status'] {
  const allowed = new Set<ParsedInvoiceResult['status']>([
    'DRAFT',
    'SENT',
    'PAID',
    'PARTIAL',
    'OVERDUE',
    'CANCELLED',
    'NONE',
  ]);
  const s = String(raw || 'NONE').toUpperCase() as ParsedInvoiceResult['status'];
  return allowed.has(s) ? s : 'NONE';
}

export async function parseInvoiceWithGemini(params: {
  base64Data: string;
  mimeType: string;
}): Promise<ParsedInvoiceResult> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error(
      'AI invoice analyzer is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  const mimeType = params.mimeType.trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    const err = new Error('Unsupported file format. Upload a PNG, JPG, WEBP, or PDF invoice.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }

  const cleanBase64 = params.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    const err = new Error('Invoice file data is empty.') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }
  const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (approxBytes > 12 * 1024 * 1024) {
    const err = new Error('Invoice file is too large (max 12 MB).') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const blockType = mimeType === 'application/pdf' ? 'document' : 'image';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction:
      'You are an expert invoice OCR and visual design recreation engine. ' +
      'Extract every visible text field, table line item, tax breakdown, payment detail, note, term & condition, and signature caption accurately without inventing missing items. ' +
      'Inspect the visual styling carefully: identify the exact dominant brand color, accent color, header background color, header text color, table header background & text color as 6-digit hex codes (#rrggbb), typography style (sans, serif, mono), and closest layout variant. ' +
      'Return normalized bounding boxes (0 to 1000 scale, [ymin, xmin, ymax, xmax]) for logoBox (sender logo/emblem image) and signatureBox (handwritten signature or stamp) ONLY if visually present.',
    input: [
      {
        type: blockType,
        mime_type: mimeType,
        data: cleanBase64,
      },
      {
        type: 'text',
        text:
          'Analyze this invoice document thoroughly and return structured JSON matching the schema. ' +
          'Preserve exact numbers for quantity, rate, discountPct, taxPct, shippingFee, and amountPaid. ' +
          'For GST invoices showing CGST+SGST split, set taxMode to "gst_split" and taxPct to the combined rate (e.g. 18 for 9%+9%). ' +
          'For IGST, set taxMode to "igst". For single VAT/Sales Tax/Tax, set taxMode to "single". If no tax, set taxMode to "none". ' +
          'Convert visible dates to YYYY-MM-DD when possible. ' +
          'Ensure headerText has clear readable contrast against headerBg, and tableHeaderText has clear readable contrast against tableHeaderBg.',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: INVOICE_JSON_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    const err = new Error('The AI service returned an empty response while analyzing this invoice.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const err = new Error('Could not read structured invoice data from the AI response.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const items: ParsedInvoiceItem[] = rawItems.slice(0, 60).map((it: any) => ({
    description: String(it?.description || 'Item').trim().slice(0, 200),
    detail: String(it?.detail || '').trim().slice(0, 300),
    hsnSac: String(it?.hsnSac || '').trim().slice(0, 40),
    quantity: Number.isFinite(Number(it?.quantity)) ? Math.max(0, Number(it.quantity)) : 1,
    unit: String(it?.unit || 'Nos').trim().slice(0, 24),
    rate: Number.isFinite(Number(it?.rate)) ? Math.max(0, Number(it.rate)) : 0,
    discountPct: Number.isFinite(Number(it?.discountPct))
      ? Math.max(0, Math.min(100, Number(it.discountPct)))
      : 0,
    taxPct: Number.isFinite(Number(it?.taxPct))
      ? Math.max(0, Math.min(100, Number(it.taxPct)))
      : 0,
  }));

  const primaryColor = sanitizeHex(parsed?.primaryColor, '#0f172a');
  const accentColor = sanitizeHex(parsed?.accentColor, '#2563eb');
  const headerBg = sanitizeHex(parsed?.headerBg, primaryColor);
  const headerText = sanitizeHex(parsed?.headerText, '#ffffff');
  const tableHeaderBg = sanitizeHex(parsed?.tableHeaderBg, primaryColor);
  const tableHeaderText = sanitizeHex(parsed?.tableHeaderText, '#ffffff');

  const allowedTaxModes = new Set<ParsedInvoiceResult['taxMode']>([
    'none',
    'single',
    'gst_split',
    'igst',
  ]);
  const taxMode = allowedTaxModes.has(parsed?.taxMode)
    ? (parsed.taxMode as ParsedInvoiceResult['taxMode'])
    : 'single';

  const allowedFonts = new Set<ParsedInvoiceResult['fontStyle']>(['sans', 'serif', 'mono']);
  const fontStyle = allowedFonts.has(parsed?.fontStyle)
    ? (parsed.fontStyle as ParsedInvoiceResult['fontStyle'])
    : 'sans';

  return {
    docTitle: String(parsed?.docTitle || 'INVOICE').trim().slice(0, 80),
    invoiceNumber: String(parsed?.invoiceNumber || '').trim().slice(0, 60),
    issueDate: sanitizeDate(parsed?.issueDate),
    dueDate: sanitizeDate(parsed?.dueDate),
    poNumber: String(parsed?.poNumber || '').trim().slice(0, 60),
    placeOfSupply: String(parsed?.placeOfSupply || '').trim().slice(0, 100),
    status: sanitizeStatus(parsed?.status),
    currencyCode: String(parsed?.currencyCode || 'INR').trim().toUpperCase().slice(0, 6),
    currencySymbol: String(parsed?.currencySymbol || '₹').trim().slice(0, 8),
    templateVariant: sanitizeVariant(parsed?.templateVariant),
    primaryColor,
    accentColor,
    headerBg,
    headerText,
    tableHeaderBg,
    tableHeaderText,
    fontStyle,
    taxMode,
    taxLabel: String(parsed?.taxLabel || (taxMode === 'gst_split' || taxMode === 'igst' ? 'GST' : 'Tax'))
      .trim()
      .slice(0, 24),
    globalDiscountPct: Number.isFinite(Number(parsed?.globalDiscountPct))
      ? Math.max(0, Math.min(100, Number(parsed.globalDiscountPct)))
      : 0,
    shippingFee: Number.isFinite(Number(parsed?.shippingFee))
      ? Math.max(0, Number(parsed.shippingFee))
      : 0,
    amountPaid: Number.isFinite(Number(parsed?.amountPaid))
      ? Math.max(0, Number(parsed.amountPaid))
      : 0,
    from: sanitizeParty(parsed?.from),
    billTo: sanitizeParty(parsed?.billTo),
    shipToEnabled: Boolean(parsed?.shipToEnabled && String(parsed?.shipTo || '').trim()),
    shipTo: String(parsed?.shipTo || '').trim().slice(0, 400),
    items,
    paymentInfo: {
      bankName: String(parsed?.paymentInfo?.bankName || '').trim().slice(0, 120),
      accountName: String(parsed?.paymentInfo?.accountName || '').trim().slice(0, 120),
      accountNumber: String(parsed?.paymentInfo?.accountNumber || '').trim().slice(0, 80),
      ifscSwift: String(parsed?.paymentInfo?.ifscSwift || '').trim().slice(0, 60),
      upiId: String(parsed?.paymentInfo?.upiId || '').trim().slice(0, 120),
      paymentNote: String(parsed?.paymentInfo?.paymentNote || '').trim().slice(0, 240),
    },
    notes: String(parsed?.notes || '').trim().slice(0, 800),
    termsHeading: String(parsed?.termsHeading || 'Terms & Conditions').trim().slice(0, 80),
    terms: Array.isArray(parsed?.terms)
      ? parsed.terms
          .map((t: unknown) => String(t || '').trim().slice(0, 400))
          .filter(Boolean)
          .slice(0, 20)
      : [],
    signature: {
      signerName: String(parsed?.signature?.signerName || '').trim().slice(0, 100),
      designation: String(parsed?.signature?.designation || '').trim().slice(0, 100),
      dateLabel: sanitizeDate(parsed?.signature?.dateLabel),
      label: String(parsed?.signature?.label || 'Authorized Signature').trim().slice(0, 80),
    },
    footerTagline: String(parsed?.footerTagline || '').trim().slice(0, 160),
    logoBox: sanitizeBox(parsed?.logoBox),
    signatureBox: sanitizeBox(parsed?.signatureBox),
    summary: String(parsed?.summary || 'Invoice extracted and recreated for editing.').trim().slice(0, 240),
  };
}
