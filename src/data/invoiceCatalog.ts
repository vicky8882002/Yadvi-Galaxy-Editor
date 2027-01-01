import type {
  InvoiceColorPalette,
  InvoiceCurrencyOption,
  InvoiceData,
  InvoiceItem,
  InvoiceTemplateSpec,
  InvoiceTermItem,
  InvoiceTermsBulletStyle,
  InvoiceTotals,
} from '../types/invoice.ts';

export const INVOICE_CURRENCIES: InvoiceCurrencyOption[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', subunit: 'Paise' },
  { code: 'USD', symbol: '$', name: 'US Dollar', subunit: 'Cents' },
  { code: 'EUR', symbol: '€', name: 'Euro', subunit: 'Cents' },
  { code: 'GBP', symbol: '£', name: 'British Pound', subunit: 'Pence' },
  { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', subunit: 'Fils' },
  { code: 'SAR', symbol: 'SAR ', name: 'Saudi Riyal', subunit: 'Halalas' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', subunit: 'Cents' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', subunit: 'Cents' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', subunit: 'Cents' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', subunit: 'Sen' },
  { code: 'CHF', symbol: 'CHF ', name: 'Swiss Franc', subunit: 'Rappen' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', subunit: 'Sen' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand', subunit: 'Cents' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', subunit: 'Centavos' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', subunit: 'Centavos' },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won', subunit: 'Jeon' },
];

export const INVOICE_COLOR_PALETTES: InvoiceColorPalette[] = [
  {
    id: 'royal-slate',
    name: 'Royal Slate',
    primary: '#0f172a',
    accent: '#2563eb',
    headerBg: '#0f172a',
    headerText: '#ffffff',
    softBg: '#f8fafc',
    border: '#cbd5e1',
  },
  {
    id: 'crimson-studio',
    name: 'Crimson Pro',
    primary: '#e11d48',
    accent: '#0f172a',
    headerBg: '#e11d48',
    headerText: '#ffffff',
    softBg: '#fff1f2',
    border: '#fecdd3',
  },
  {
    id: 'emerald-gst',
    name: 'Emerald Ledger',
    primary: '#047857',
    accent: '#0f766e',
    headerBg: '#065f46',
    headerText: '#ffffff',
    softBg: '#ecfdf5',
    border: '#a7f3d0',
  },
  {
    id: 'indigo-cloud',
    name: 'Indigo SaaS',
    primary: '#4338ca',
    accent: '#6366f1',
    headerBg: '#312e81',
    headerText: '#ffffff',
    softBg: '#eef2ff',
    border: '#c7d2fe',
  },
  {
    id: 'amber-gold',
    name: 'Amber Gold',
    primary: '#b45309',
    accent: '#78350f',
    headerBg: '#92400e',
    headerText: '#ffffff',
    softBg: '#fffbeb',
    border: '#fde68a',
  },
  {
    id: 'teal-corporate',
    name: 'Ocean Teal',
    primary: '#0e7490',
    accent: '#155e75',
    headerBg: '#0e7490',
    headerText: '#ffffff',
    softBg: '#ecfeff',
    border: '#a5f3fc',
  },
  {
    id: 'plum-creative',
    name: 'Deep Plum',
    primary: '#7e22ce',
    accent: '#a21caf',
    headerBg: '#581c87',
    headerText: '#ffffff',
    softBg: '#faf5ff',
    border: '#e9d5ff',
  },
  {
    id: 'graphite-mono',
    name: 'Graphite Mono',
    primary: '#18181b',
    accent: '#52525b',
    headerBg: '#ffffff',
    headerText: '#18181b',
    softBg: '#f4f4f5',
    border: '#d4d4d8',
  },
  {
    id: 'navy-gold',
    name: 'Executive Navy',
    primary: '#1e3a8a',
    accent: '#d97706',
    headerBg: '#172554',
    headerText: '#f8fafc',
    softBg: '#eff6ff',
    border: '#bfdbfe',
  },
  {
    id: 'forest-kraft',
    name: 'Forest Minimal',
    primary: '#14532d',
    accent: '#4d7c0f',
    headerBg: '#f0fdf4',
    headerText: '#14532d',
    softBg: '#f7fee7',
    border: '#bbf7d0',
  },
  {
    id: 'burnt-orange',
    name: 'Terracotta',
    primary: '#c2410c',
    accent: '#ea580c',
    headerBg: '#9a3412',
    headerText: '#ffffff',
    softBg: '#fff7ed',
    border: '#fed7aa',
  },
  {
    id: 'midnight-violet',
    name: 'Midnight Violet',
    primary: '#3730a3',
    accent: '#ec4899',
    headerBg: '#090d16',
    headerText: '#ffffff',
    softBg: '#f5f3ff',
    border: '#ddd6fe',
  },
];

export const INVOICE_TEMPLATES: InvoiceTemplateSpec[] = [
  {
    id: 'classic-ledger',
    name: 'Classic Ledger',
    description: 'Clean white header with sharp top accent rule & crisp GST/VAT table.',
    variant: 'classic',
    primaryColor: '#0f172a',
    accentColor: '#2563eb',
    headerBg: '#ffffff',
    headerText: '#0f172a',
    surfaceBg: '#f8fafc',
    borderColor: '#cbd5e1',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: true,
    rounded: false,
  },
  {
    id: 'bold-banner',
    name: 'Bold Banner',
    description: 'Full-width solid colored header band for strong brand presence.',
    variant: 'banner',
    primaryColor: '#e11d48',
    accentColor: '#0f172a',
    headerBg: '#e11d48',
    headerText: '#ffffff',
    surfaceBg: '#fff1f2',
    borderColor: '#fecdd3',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: false,
    rounded: true,
  },
  {
    id: 'split-modern',
    name: 'Split Studio',
    description: 'Two-tone split header with brand details left and bold invoice badge right.',
    variant: 'split',
    primaryColor: '#4338ca',
    accentColor: '#6366f1',
    headerBg: '#312e81',
    headerText: '#ffffff',
    surfaceBg: '#eef2ff',
    borderColor: '#c7d2fe',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: true,
    rounded: true,
  },
  {
    id: 'minimal-swiss',
    name: 'Swiss Minimal',
    description: 'Airy typographic grid with subtle hairline borders and zero clutter.',
    variant: 'minimal',
    primaryColor: '#18181b',
    accentColor: '#52525b',
    headerBg: '#ffffff',
    headerText: '#18181b',
    surfaceBg: '#f4f4f5',
    borderColor: '#e4e4e7',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: false,
    rounded: false,
  },
  {
    id: 'sidebar-accent',
    name: 'Left Accent Bar',
    description: 'Vertical colored stripe running down the left margin for agency invoices.',
    variant: 'sidebar',
    primaryColor: '#047857',
    accentColor: '#0f766e',
    headerBg: '#065f46',
    headerText: '#ffffff',
    surfaceBg: '#ecfdf5',
    borderColor: '#a7f3d0',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: true,
    rounded: false,
  },
  {
    id: 'boxed-tally',
    name: 'Boxed Tax Form',
    description: 'Structured bordered tax invoice modeled on Indian GST & Tally compliance.',
    variant: 'boxed',
    primaryColor: '#1e3a8a',
    accentColor: '#1e40af',
    headerBg: '#eff6ff',
    headerText: '#1e3a8a',
    surfaceBg: '#f8fafc',
    borderColor: '#94a3b8',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: false,
    rounded: false,
  },
  {
    id: 'diagonal-stripe',
    name: 'Accent Stripe',
    description: 'Dual-band top accent strip with refined editorial serif title.',
    variant: 'stripe',
    primaryColor: '#b45309',
    accentColor: '#78350f',
    headerBg: '#92400e',
    headerText: '#ffffff',
    surfaceBg: '#fffbeb',
    borderColor: '#fde68a',
    fontFamily: 'Georgia, serif',
    tableStriped: true,
    rounded: true,
  },
  {
    id: 'executive-navy',
    name: 'Executive Navy',
    description: 'Corporate dark-navy header paired with warm gold highlights.',
    variant: 'executive',
    primaryColor: '#1e3a8a',
    accentColor: '#d97706',
    headerBg: '#172554',
    headerText: '#ffffff',
    surfaceBg: '#eff6ff',
    borderColor: '#bfdbfe',
    fontFamily: 'Georgia, serif',
    tableStriped: false,
    rounded: false,
  },
  {
    id: 'creative-plum',
    name: 'Creative Agency',
    description: 'Expressive rounded cards with vibrant header badges for designers & studios.',
    variant: 'creative',
    primaryColor: '#7e22ce',
    accentColor: '#a21caf',
    headerBg: '#581c87',
    headerText: '#ffffff',
    surfaceBg: '#faf5ff',
    borderColor: '#e9d5ff',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: true,
    rounded: true,
  },
  {
    id: 'blueprint-grid',
    name: 'Tech Blueprint',
    description: 'Monospace numbers & precision grid layout tailored for IT & engineering.',
    variant: 'grid',
    primaryColor: '#0e7490',
    accentColor: '#0284c7',
    headerBg: '#ecfeff',
    headerText: '#0e7490',
    surfaceBg: '#f0f9ff',
    borderColor: '#a5f3fc',
    fontFamily: "'Courier New', monospace",
    tableStriped: true,
    rounded: false,
  },
  {
    id: 'modern-dark',
    name: 'Obsidian Header',
    description: 'High-contrast dark header block with crisp white body & pink/violet accent.',
    variant: 'modern_dark',
    primaryColor: '#3730a3',
    accentColor: '#ec4899',
    headerBg: '#090d16',
    headerText: '#ffffff',
    surfaceBg: '#f5f3ff',
    borderColor: '#cbd5e1',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: false,
    rounded: true,
  },
  {
    id: 'compact-retail',
    name: 'Compact Retail',
    description: 'Tightly spaced POS & wholesale invoice fitting 20+ line items cleanly.',
    variant: 'compact',
    primaryColor: '#c2410c',
    accentColor: '#ea580c',
    headerBg: '#fff7ed',
    headerText: '#9a3412',
    surfaceBg: '#fff7ed',
    borderColor: '#fed7aa',
    fontFamily: 'Inter, system-ui, sans-serif',
    tableStriped: true,
    rounded: false,
  },
];

export const TERMS_CATEGORIES = [
  'All Categories',
  'Standard Commercial',
  'India GST & Tax',
  'International & Export',
  'Freelance & Agency',
  'SaaS & Subscriptions',
  'Retail & E-Commerce',
  'Construction & Trades',
  'Consulting & Professional',
  'Shipping & Delivery',
  'Returns & Refunds',
  'Warranty & Liability',
  'Late Payment & Legal',
] as const;

export const WORLDWIDE_TERMS_LIBRARY: InvoiceTermItem[] = [
  // Standard Commercial
  { id: 'std-1', category: 'Standard Commercial', region: 'Global', title: 'Payment Due Net 30', text: 'Full payment is due within 30 calendar days from the invoice date unless otherwise agreed in writing.' },
  { id: 'std-2', category: 'Standard Commercial', region: 'Global', title: 'Payment Due Net 15', text: 'Please remit payment within 15 days of invoice date to keep account services active.' },
  { id: 'std-3', category: 'Standard Commercial', region: 'Global', title: 'Due Upon Receipt', text: 'This invoice is payable in full immediately upon receipt.' },
  { id: 'std-4', category: 'Standard Commercial', region: 'Global', title: 'Accepted Payment Methods', text: 'Payments are accepted via Bank Transfer (NEFT/RTGS/ACH/SEPA/SWIFT), UPI, credit/debit card, or approved online gateway.' },
  { id: 'std-5', category: 'Standard Commercial', region: 'Global', title: 'Reference Number Mandatory', text: 'Please quote the Invoice Number on all bank transfers, cheques, and remittance advices.' },
  { id: 'std-6', category: 'Standard Commercial', region: 'Global', title: 'Ownership Until Paid', text: 'Title to all goods, deliverables, and intellectual property remains with the Seller until full cleared payment is received.' },
  { id: 'std-7', category: 'Standard Commercial', region: 'Global', title: 'Invoice Discrepancies', text: 'Any discrepancy or billing query must be reported in writing within 7 business days of receiving this invoice.' },

  // India GST & Tax
  { id: 'in-1', category: 'India GST & Tax', region: 'India', title: 'GST Reverse Charge Notice', text: 'Tax is not payable on reverse charge basis unless explicitly marked "RCM Applicable" on this tax invoice.' },
  { id: 'in-2', category: 'India GST & Tax', region: 'India', title: 'CGST / SGST / IGST Compliance', text: 'GST has been charged in accordance with the CGST/SGST/IGST Acts based on the declared Place of Supply.' },
  { id: 'in-3', category: 'India GST & Tax', region: 'India', title: 'HSN / SAC Accuracy', text: 'HSN/SAC codes and applicable tax slabs are stated as per prevailing CBIC notifications on the date of billing.' },
  { id: 'in-4', category: 'India GST & Tax', region: 'India', title: 'MSME Delayed Payment Act', text: 'Under the MSMED Act 2006 (Section 15 & 16), payment must be settled within 45 days; compound interest applies at 3x the RBI bank rate thereafter.' },
  { id: 'in-5', category: 'India GST & Tax', region: 'India', title: 'Jurisdiction — India', text: 'All disputes arising from this invoice are subject exclusively to the competent courts at the Seller’s registered city in India.' },
  { id: 'in-6', category: 'India GST & Tax', region: 'India', title: 'TDS Deduction Certificate', text: 'If TDS is deducted under the Income Tax Act, please share Form 16A within 15 days of quarterly filing.' },
  { id: 'in-7', category: 'India GST & Tax', region: 'India', title: 'Computer-Generated E-Invoice', text: 'This is a computer-generated invoice issued in compliance with Rule 46 of CGST Rules; physical signature is optional when digitally signed.' },

  // International & Export
  { id: 'intl-1', category: 'International & Export', region: 'Global', title: 'Export Zero-Rated / LUT', text: 'Supply meant for export under Letter of Undertaking (LUT) / zero-rated VAT without payment of integrated tax.' },
  { id: 'intl-2', category: 'International & Export', region: 'EU / UK', title: 'EU Reverse Charge VAT', text: 'VAT Reverse Charge applies under Article 196 of EU Directive 2006/112/EC. Customer is liable to account for VAT.' },
  { id: 'intl-3', category: 'International & Export', region: 'Global', title: 'Incoterms 2020', text: 'Delivery terms follow Incoterms 2020 (FOB/CIF/EXW/DDP as stated). Import duties and local customs clearance are borne by the Buyer.' },
  { id: 'intl-4', category: 'International & Export', region: 'Global', title: 'Foreign Currency & Bank Charges', text: 'Payment must be remitted in the invoiced currency. All intermediary and wire transfer bank charges are to be borne by the remitter (OUR).' },
  { id: 'intl-5', category: 'International & Export', region: 'USA / Canada', title: 'W-8BEN / W-9 Tax Status', text: 'Independent contractor services are rendered outside the United States / as specified in the attached W-8BEN or W-9.' },
  { id: 'intl-6', category: 'International & Export', region: 'UAE / GCC', title: 'UAE 5% VAT Notice', text: 'Tax Invoice issued in accordance with Federal Decree-Law No. (8) of 2017 on Value Added Tax (UAE).' },
  { id: 'intl-7', category: 'International & Export', region: 'Australia', title: 'Australian GST Tax Invoice', text: 'This document satisfies the requirements of a valid Tax Invoice under the Australian A New Tax System (GST) Act 1999.' },

  // Freelance & Agency
  { id: 'free-1', category: 'Freelance & Agency', region: 'Global', title: '50% Advance / Milestone Billing', text: '50% deposit is required to commence work; remaining 50% is payable prior to final file delivery or deployment.' },
  { id: 'free-2', category: 'Freelance & Agency', region: 'Global', title: 'Revisions & Scope Creep', text: 'Includes up to 2 rounds of minor revisions. Additional changes or out-of-scope features will be billed at the agreed hourly rate.' },
  { id: 'free-3', category: 'Freelance & Agency', region: 'Global', title: 'IP & Source File Transfer', text: 'Full commercial usage rights and editable source files transfer exclusively to the Client upon receipt of 100% payment.' },
  { id: 'free-4', category: 'Freelance & Agency', region: 'Global', title: 'Portfolio Rights', text: 'The Agency reserves the right to showcase completed non-confidential deliverables in its portfolio and marketing materials.' },
  { id: 'free-5', category: 'Freelance & Agency', region: 'Global', title: 'Third-Party Assets & Fonts', text: 'Paid stock photos, font licenses, plugins, and hosting subscriptions are billed separately unless itemized above.' },

  // SaaS & Subscriptions
  { id: 'saas-1', category: 'SaaS & Subscriptions', region: 'Global', title: 'Auto-Renewal Cycle', text: 'Subscription plans renew automatically at the end of each billing cycle unless cancelled at least 48 hours prior to renewal.' },
  { id: 'saas-2', category: 'SaaS & Subscriptions', region: 'Global', title: 'Pro-Rata Upgrades', text: 'Plan upgrades take effect immediately with pro-rated charges calculated for the remaining days of the current billing period.' },
  { id: 'saas-3', category: 'SaaS & Subscriptions', region: 'Global', title: 'Usage Overages', text: 'Bandwidth, API requests, or seat counts exceeding plan limits are billed in arrears at standard overage rates.' },
  { id: 'saas-4', category: 'SaaS & Subscriptions', region: 'Global', title: 'Service Suspension Policy', text: 'Accounts overdue by more than 14 days may experience temporary read-only access or suspension until cleared.' },

  // Retail & E-Commerce
  { id: 'ret-1', category: 'Retail & E-Commerce', region: 'Global', title: 'Goods Sold Inspection', text: 'Goods once sold will be checked for physical defects at delivery; please inspect packages before signing the courier manifest.' },
  { id: 'ret-2', category: 'Retail & E-Commerce', region: 'Global', title: 'Price Validity', text: 'All quoted prices are valid solely for this invoice and do not guarantee pricing on future re-orders.' },
  { id: 'ret-3', category: 'Retail & E-Commerce', region: 'Global', title: 'Promotional Discount Rule', text: 'Promotional discounts cannot be combined with other offers and apply only to eligible line items listed above.' },
  { id: 'ret-4', category: 'Retail & E-Commerce', region: 'Global', title: 'Restocking Fee', text: 'Approved non-defective returns may be subject to a 15% restocking and inspection fee.' },

  // Construction & Trades
  { id: 'con-1', category: 'Construction & Trades', region: 'Global', title: 'Progress Billing & Retention', text: 'Work invoiced reflects certified progress completed to date. Retention sums (if applicable) are payable upon practical completion.' },
  { id: 'con-2', category: 'Construction & Trades', region: 'Global', title: 'Site Access & Utilities', text: 'Client shall provide safe site access, water, and electricity required for execution of contracted trade works.' },
  { id: 'con-3', category: 'Construction & Trades', region: 'Global', title: 'Variation Orders', text: 'Any structural modifications or material upgrades requested on site must be approved via signed Variation Order prior to execution.' },
  { id: 'con-4', category: 'Construction & Trades', region: 'Global', title: 'Workmanship Warranty', text: 'Workmanship is warranted against defects for 12 months from handover, excluding normal wear, misuse, or third-party tampering.' },

  // Consulting & Professional
  { id: 'prof-1', category: 'Consulting & Professional', region: 'Global', title: 'Confidentiality', text: 'Both parties agree to maintain strict confidentiality over all proprietary business, technical, and financial information exchanged.' },
  { id: 'prof-2', category: 'Consulting & Professional', region: 'Global', title: 'Reimbursable Expenses', text: 'Pre-approved travel, accommodation, and filing disbursements are billed at actuals with supporting receipts.' },
  { id: 'prof-3', category: 'Consulting & Professional', region: 'Global', title: 'Advisory Disclaimer', text: 'Recommendations represent professional guidance based on client-provided data; final business decisions rest with the Client.' },
  { id: 'prof-4', category: 'Consulting & Professional', region: 'Global', title: 'Retainer Hours Rollover', text: 'Unused monthly retainer hours do not carry over to the subsequent billing period unless explicitly stated in the MSA.' },

  // Shipping & Delivery
  { id: 'ship-1', category: 'Shipping & Delivery', region: 'Global', title: 'Transit Risk', text: 'Risk of loss or damage passes to the Buyer upon handover of the consignment to the designated carrier or freight forwarder.' },
  { id: 'ship-2', category: 'Shipping & Delivery', region: 'Global', title: 'Estimated Delivery Dates', text: 'Delivery timelines are estimates only. The Seller is not liable for delays caused by carriers, customs, or weather events.' },
  { id: 'ship-3', category: 'Shipping & Delivery', region: 'Global', title: 'Freight & Insurance', text: 'Transit insurance is optional and arranged only upon written request at the Buyer’s cost.' },
  { id: 'ship-4', category: 'Shipping & Delivery', region: 'Global', title: 'Damaged Shipment Claims', text: 'Claims for shortages or transit damage must be supported with unboxing photos within 48 hours of delivery.' },

  // Returns & Refunds
  { id: 'ref-1', category: 'Returns & Refunds', region: 'Global', title: 'No Refund on Digital Goods', text: 'Digital downloads, licenses, and completed professional services are non-refundable once delivered or accessed.' },
  { id: 'ref-2', category: 'Returns & Refunds', region: 'Global', title: '7-Day Replacement Window', text: 'Eligible unopened physical items may be exchanged or refunded within 7 days of delivery with original invoice.' },
  { id: 'ref-3', category: 'Returns & Refunds', region: 'Global', title: 'Custom Orders Final', text: 'Custom-made, personalized, or specially procured items are strictly final sale and non-returnable.' },
  { id: 'ref-4', category: 'Returns & Refunds', region: 'Global', title: 'Credit Note Processing', text: 'Approved refunds are issued via credit note or original payment method within 7–10 business days of return inspection.' },

  // Warranty & Liability
  { id: 'war-1', category: 'Warranty & Liability', region: 'Global', title: 'Manufacturer Warranty Only', text: 'Hardware and branded products carry only the respective original manufacturer’s warranty; physical/liquid damage is excluded.' },
  { id: 'war-2', category: 'Warranty & Liability', region: 'Global', title: 'Limitation of Liability', text: 'Seller’s maximum aggregate liability under this invoice shall not exceed the total amount actually paid by the Buyer for the affected items.' },
  { id: 'war-3', category: 'Warranty & Liability', region: 'Global', title: 'Force Majeure', text: 'Neither party is liable for failure to perform obligations due to natural disasters, strikes, wars, pandemics, or government restrictions.' },
  { id: 'war-4', category: 'Warranty & Liability', region: 'Global', title: 'No Consequential Damages', text: 'Under no circumstances shall the Seller be liable for indirect, incidental, lost-profit, or consequential damages.' },

  // Late Payment & Legal
  { id: 'leg-1', category: 'Late Payment & Legal', region: 'Global', title: 'Late Interest 1.5% / Month', text: 'Overdue balances incur late payment interest of 1.5% per month (18% per annum) or the maximum rate permitted by law.' },
  { id: 'leg-2', category: 'Late Payment & Legal', region: 'UK', title: 'UK Late Payment Act', text: 'We reserve the right to claim statutory interest (8% + Bank of England base rate) and debt recovery costs under the UK Late Payment Act.' },
  { id: 'leg-3', category: 'Late Payment & Legal', region: 'Global', title: 'Debt Collection Costs', text: 'All reasonable legal, agency, and collection fees incurred to recover overdue amounts shall be payable by the Customer.' },
  { id: 'leg-4', category: 'Late Payment & Legal', region: 'Global', title: 'Severability & Governing Law', text: 'If any provision hereof is deemed unenforceable, the remaining terms remain in full force under the governing law of the Seller’s jurisdiction.' },
  { id: 'leg-5', category: 'Late Payment & Legal', region: 'Global', title: 'E. & O.E. (Errors & Omissions)', text: 'E. & O.E. (Errors and Omissions Excepted). The Seller reserves the right to rectify inadvertent calculation or typographical errors.' },
];

export function formatTermPrefix(
  index: number,
  style: InvoiceTermsBulletStyle,
  customPrefix?: string
): string {
  switch (style) {
    case 'numbered':
      return `${index + 1}.`;
    case 'bullet':
      return '•';
    case 'square':
      return '▪';
    case 'check':
      return '✓';
    case 'arrow':
      return '→';
    case 'dash':
      return '—';
    case 'none':
      return customPrefix?.trim() ? customPrefix.trim() : '';
  }
}

export function calculateInvoiceTotals(data: InvoiceData): InvoiceTotals {
  let subtotal = 0;
  let lineDiscountTotal = 0;
  let lineTaxBase = 0;
  let taxTotal = 0;

  for (const item of data.items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    const discPct = Math.max(0, Math.min(100, Number(item.discountPct) || 0));
    const taxPct = Math.max(0, Math.min(100, Number(item.taxPct) || 0));

    const gross = qty * rate;
    const disc = data.columns.showDiscount ? gross * (discPct / 100) : 0;
    const afterDisc = Math.max(0, gross - disc);

    subtotal += gross;
    lineDiscountTotal += disc;
    lineTaxBase += afterDisc;
    if (data.taxMode !== 'none') {
      taxTotal += afterDisc * (taxPct / 100);
    }
  }

  const globalDiscountPct = Math.max(0, Math.min(100, Number(data.globalDiscountPct) || 0));
  const globalDiscountAmount = lineTaxBase * (globalDiscountPct / 100);
  const taxableAmount = Math.max(0, lineTaxBase - globalDiscountAmount);

  // Scale tax proportionally if global discount applied
  if (lineTaxBase > 0 && globalDiscountAmount > 0 && data.taxMode !== 'none') {
    taxTotal = taxTotal * (taxableAmount / lineTaxBase);
  }

  const cgst = data.taxMode === 'gst_split' ? taxTotal / 2 : 0;
  const sgst = data.taxMode === 'gst_split' ? taxTotal / 2 : 0;
  const igst = data.taxMode === 'igst' ? taxTotal : 0;

  const shippingFee = Math.max(0, Number(data.shippingFee) || 0);
  const rawTotal = taxableAmount + (data.taxMode === 'none' ? 0 : taxTotal) + shippingFee;
  const grandTotal = data.roundOff ? Math.round(rawTotal) : Math.round(rawTotal * 100) / 100;
  const roundOffAmount = Math.round((grandTotal - rawTotal) * 100) / 100;
  const amountPaid = Math.max(0, Number(data.amountPaid) || 0);
  const balanceDue = Math.round((grandTotal - amountPaid) * 100) / 100;

  return {
    subtotal: round2(subtotal),
    lineDiscountTotal: round2(lineDiscountTotal),
    globalDiscountAmount: round2(globalDiscountAmount),
    taxableAmount: round2(taxableAmount),
    taxTotal: round2(data.taxMode === 'none' ? 0 : taxTotal),
    cgst: round2(cgst),
    sgst: round2(sgst),
    igst: round2(igst),
    shippingFee: round2(shippingFee),
    rawTotal: round2(rawTotal),
    roundOffAmount,
    grandTotal: round2(grandTotal),
    amountPaid: round2(amountPaid),
    balanceDue: round2(balanceDue),
  };
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function formatMoney(amount: number, symbol: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-${symbol}${abs}` : `${symbol}${abs}`;
}

export function lineNetAmount(item: InvoiceItem, data: InvoiceData): number {
  const gross = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
  const disc = data.columns.showDiscount ? gross * ((Number(item.discountPct) || 0) / 100) : 0;
  const afterDisc = Math.max(0, gross - disc);
  const tax = data.taxMode !== 'none' && data.columns.showTax ? afterDisc * ((Number(item.taxPct) || 0) / 100) : 0;
  return round2(afterDisc + tax);
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ` ${below1000(n % 100)}` : '');
}

export function numberToWords(amount: number, currencyCode = 'INR'): string {
  const cur = INVOICE_CURRENCIES.find((c) => c.code === currencyCode) || INVOICE_CURRENCIES[0];
  const abs = Math.abs(amount);
  const whole = Math.floor(abs);
  const frac = Math.round((abs - whole) * 100);

  let words = '';
  if (whole === 0) {
    words = 'Zero';
  } else if (currencyCode === 'INR') {
    const crore = Math.floor(whole / 10000000);
    const lakh = Math.floor((whole % 10000000) / 100000);
    const thousand = Math.floor((whole % 100000) / 1000);
    const rest = whole % 1000;
    const parts: string[] = [];
    if (crore) parts.push(`${below1000(crore)} Crore`);
    if (lakh) parts.push(`${below1000(lakh)} Lakh`);
    if (thousand) parts.push(`${below1000(thousand)} Thousand`);
    if (rest) parts.push(below1000(rest));
    words = parts.join(' ');
  } else {
    const billion = Math.floor(whole / 1000000000);
    const million = Math.floor((whole % 1000000000) / 1000000);
    const thousand = Math.floor((whole % 1000000) / 1000);
    const rest = whole % 1000;
    const parts: string[] = [];
    if (billion) parts.push(`${below1000(billion)} Billion`);
    if (million) parts.push(`${below1000(million)} Million`);
    if (thousand) parts.push(`${below1000(thousand)} Thousand`);
    if (rest) parts.push(below1000(rest));
    words = parts.join(' ');
  }

  const fracPart = frac > 0 ? ` and ${below1000(frac)} ${cur.subunit}` : '';
  return `${amount < 0 ? 'Minus ' : ''}${cur.name} ${words}${fracPart} Only`;
}

export function createDefaultInvoice(): InvoiceData {
  const today = new Date();
  const due = new Date(today.getTime() + 15 * 24 * 60 * 60 * 1000);
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  return {
    templateId: 'bold-banner',
    docTitle: 'TAX INVOICE',
    invoiceNumber: `INV-${today.getFullYear()}-001`,
    issueDate: iso(today),
    dueDate: iso(due),
    poNumber: 'PO-2027-104',
    placeOfSupply: 'Maharashtra (27)',
    status: 'SENT',
    currencyCode: 'INR',
    currencySymbol: '₹',
    primaryColor: '#e11d48',
    accentColor: '#0f172a',
    headerBg: '#e11d48',
    headerText: '#ffffff',
    tableHeaderBg: '#0f172a',
    tableHeaderText: '#ffffff',
    fontFamily: 'Inter, system-ui, sans-serif',
    showWatermark: false,
    watermarkText: 'PAID',
    logo: {
      dataUrl: '',
      width: 110,
      height: 60,
      borderRadius: 8,
      align: 'left',
      showBorder: false,
    },
    from: {
      name: 'Yadvi Digital Solutions Pvt. Ltd.',
      tagline: 'Software, Design & Cloud Services',
      taxId: 'GSTIN: 27ABCDE1234F1Z5',
      address: '402 Horizon Business Park, Bandra Kurla Complex',
      cityStateZip: 'Mumbai, Maharashtra 400051',
      country: 'India',
      phone: '+91 98765 43210',
      email: 'billing@yadvidigital.com',
      website: 'www.yadvidigital.com',
      customFields: [],
    },
    billTo: {
      name: 'Apex Global Ventures LLP',
      tagline: 'Attn: Accounts Payable',
      taxId: 'GSTIN: 29XYZAB9876K1Z2',
      address: '12th Floor, Prestige Tech Plaza, Outer Ring Road',
      cityStateZip: 'Bengaluru, Karnataka 560103',
      country: 'India',
      phone: '+91 80 4123 5678',
      email: 'accounts@apexglobal.in',
      website: 'www.apexglobal.in',
      customFields: [],
    },
    shipToEnabled: false,
    shipTo: '',
    columns: {
      showIndex: true,
      showHsnSac: true,
      showUnit: true,
      showDiscount: true,
      showTax: true,
    },
    items: [
      {
        id: 'item-1',
        description: 'Custom Web Application Development',
        detail: 'Full-stack React + Node.js responsive portal with admin console.',
        hsnSac: '998314',
        quantity: 1,
        unit: 'Project',
        rate: 45000,
        discountPct: 5,
        taxPct: 18,
      },
      {
        id: 'item-2',
        description: 'UI/UX Brand Design & Design System',
        detail: 'Figma component kit, typography tokens, mobile & desktop screens.',
        hsnSac: '998391',
        quantity: 20,
        unit: 'Hours',
        rate: 1200,
        discountPct: 0,
        taxPct: 18,
      },
      {
        id: 'item-3',
        description: 'Cloud Hosting & SSL Setup',
        detail: 'Managed deployment, CDN, daily backups (Annual).',
        hsnSac: '998315',
        quantity: 1,
        unit: 'Year',
        rate: 8500,
        discountPct: 0,
        taxPct: 18,
      },
    ],
    taxMode: 'gst_split',
    taxLabel: 'GST',
    globalDiscountPct: 0,
    shippingFee: 0,
    roundOff: true,
    amountPaid: 0,
    showAmountInWords: true,
    notes: 'Thank you for your business! Please share payment confirmation once remitted.',
    paymentInfo: {
      bankName: 'HDFC Bank Ltd.',
      accountName: 'Yadvi Digital Solutions Pvt. Ltd.',
      accountNumber: '50200012345678',
      ifscSwift: 'HDFC0000123',
      upiId: 'yadvidigital@hdfcbank',
      paymentNote: 'Scan UPI or use NEFT/RTGS/IMPS/SWIFT',
    },
    termsHeading: 'Terms & Conditions',
    terms: [
      WORLDWIDE_TERMS_LIBRARY[1],
      WORLDWIDE_TERMS_LIBRARY[4],
      WORLDWIDE_TERMS_LIBRARY[5],
      WORLDWIDE_TERMS_LIBRARY[11],
    ],
    termsLayout: 'row',
    termsBulletStyle: 'numbered',
    termsCustomPrefix: '',
    signature: {
      mode: 'text',
      dataUrl: '',
      width: 140,
      height: 54,
      signerName: 'Authorized Signatory',
      designation: 'Director, Finance',
      dateLabel: iso(today),
      label: 'Authorized Signature',
    },
    footerTagline: 'This is a computer-generated invoice issued via Yadvi Galaxy Studio.',
  };
}
