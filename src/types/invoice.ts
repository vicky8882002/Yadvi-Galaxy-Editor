export type InvoiceTermsLayout = 'row' | 'column';

export type InvoiceTermsBulletStyle =
  | 'numbered'
  | 'bullet'
  | 'square'
  | 'check'
  | 'arrow'
  | 'dash'
  | 'none';

export type InvoiceLogoAlign = 'left' | 'center' | 'right';

export type InvoiceTaxMode = 'none' | 'single' | 'gst_split' | 'igst';

export type InvoiceStatusBadge = 'DRAFT' | 'SENT' | 'PAID' | 'PARTIAL' | 'OVERDUE' | 'CANCELLED' | 'NONE';

export type InvoiceHeaderVariant =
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

export interface InvoiceTemplateSpec {
  id: string;
  name: string;
  description: string;
  variant: InvoiceHeaderVariant;
  primaryColor: string;
  accentColor: string;
  headerBg: string;
  headerText: string;
  surfaceBg: string;
  borderColor: string;
  fontFamily: 'Inter, system-ui, sans-serif' | 'Georgia, serif' | "'Courier New', monospace";
  tableStriped: boolean;
  rounded: boolean;
}

export interface InvoiceColorPalette {
  id: string;
  name: string;
  primary: string;
  accent: string;
  headerBg: string;
  headerText: string;
  softBg: string;
  border: string;
}

export interface InvoiceCurrencyOption {
  code: string;
  symbol: string;
  name: string;
  subunit: string;
}

export interface InvoiceLogoConfig {
  dataUrl: string;
  width: number; // px in preview / scaled in export
  height: number; // px max height
  borderRadius: number; // 0-50
  align: InvoiceLogoAlign;
  showBorder: boolean;
}

export interface InvoiceCustomField {
  id: string;
  label: string;
  value: string;
}

export interface InvoiceParty {
  name: string;
  tagline: string;
  taxId: string; // GSTIN / VAT / EIN / ABN
  address: string;
  cityStateZip: string;
  country: string;
  phone: string;
  email: string;
  website: string;
  customFields: InvoiceCustomField[];
}

export interface InvoiceItem {
  id: string;
  description: string;
  detail: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rate: number;
  discountPct: number;
  taxPct: number;
}

export interface InvoiceColumnConfig {
  showIndex: boolean;
  showHsnSac: boolean;
  showUnit: boolean;
  showDiscount: boolean;
  showTax: boolean;
}

export interface InvoiceTermItem {
  id: string;
  category: string;
  title: string;
  text: string;
  region?: string;
}

export interface InvoiceSignatureConfig {
  mode: 'upload' | 'draw' | 'text';
  dataUrl: string;
  width: number;
  height: number;
  signerName: string;
  designation: string;
  dateLabel: string;
  label: string;
}

export interface InvoicePaymentInfo {
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscSwift: string;
  upiId: string;
  paymentNote: string;
}

export interface InvoiceData {
  templateId: string;
  docTitle: string; // e.g. TAX INVOICE, INVOICE, PROFORMA INVOICE, RECEIPT
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  poNumber: string;
  placeOfSupply: string;
  status: InvoiceStatusBadge;
  currencyCode: string;
  currencySymbol: string;
  // Colors & styling
  primaryColor: string;
  accentColor: string;
  headerBg: string;
  headerText: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  fontFamily: string;
  showWatermark: boolean;
  watermarkText: string;
  // Header logo
  logo: InvoiceLogoConfig;
  // Parties
  from: InvoiceParty;
  billTo: InvoiceParty;
  shipToEnabled: boolean;
  shipTo: string;
  // Items
  columns: InvoiceColumnConfig;
  items: InvoiceItem[];
  // Totals & taxes
  taxMode: InvoiceTaxMode;
  taxLabel: string; // e.g. VAT, GST, Sales Tax
  globalDiscountPct: number;
  shippingFee: number;
  roundOff: boolean;
  amountPaid: number;
  showAmountInWords: boolean;
  // Notes & Payment
  notes: string;
  paymentInfo: InvoicePaymentInfo;
  // Terms & Conditions
  termsHeading: string;
  terms: InvoiceTermItem[];
  termsLayout: InvoiceTermsLayout;
  termsBulletStyle: InvoiceTermsBulletStyle;
  termsCustomPrefix: string;
  // Signature
  signature: InvoiceSignatureConfig;
  // Footer
  footerTagline: string;
}

export interface InvoiceTotals {
  subtotal: number;
  lineDiscountTotal: number;
  globalDiscountAmount: number;
  taxableAmount: number;
  taxTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  shippingFee: number;
  rawTotal: number;
  roundOffAmount: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
}
