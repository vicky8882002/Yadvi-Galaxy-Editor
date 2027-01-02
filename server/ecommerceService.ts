import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CURRENCIES, mergeCurrenciesWithDefaults } from '../src/data/currencies.ts';
import {
  formatPassDisplayLabel,
  getPassDurationMs,
  normalizePassDuration,
} from '../src/lib/passDuration.ts';
import type { CurrencyEntry, FxSyncMeta } from '../src/types.ts';

export type BillingInterval = 'free' | 'one_time' | 'day' | 'week' | 'month' | 'year';
export type QuotaPeriod = 'day' | 'week' | 'month';
export type ProductType = 'product' | 'pack' | 'single_unlock';
export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type PaymentMethodId =
  | 'razorpay'
  | 'phonepe'
  | 'paytm'
  | 'cashfree'
  | 'payu'
  | 'instamojo'
  | 'ccavenue'
  | 'billdesk'
  | 'upi'
  | 'stripe'
  | 'paypal'
  | 'paddle'
  | 'lemon_squeezy'
  | 'wise'
  | 'authorize_net'
  | 'square'
  | 'adyen'
  | 'mollie'
  | 'checkout_com'
  | 'braintree'
  | 'twocheckout'
  | 'crypto'
  | 'card'
  | 'bank_transfer'
  | 'free';

export interface SubscriptionPlan {
  id: string;
  name: string;
  slug: string;
  description: string;
  badge: string;
  price: number;
  interval: BillingInterval;
  features: string[];
  downloadsPerPeriod: number; // 0 = unlimited
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  creditsIncluded: number;
  featured: boolean;
  active: boolean;
  sortOrder: number;
}

export interface ProductSubscriptionOverride {
  enabled: boolean;
  label: string;
  price: number;
  interval: BillingInterval;
  trialDays: number;
  downloadsPerPeriod: number; // 0 = unlimited
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  overrideGlobalPlan: boolean;
  features: string[];
  badge: string;
  updatedAt: number;
}

export interface StoreProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  category: string;
  description: string;
  type: ProductType;
  price: number;
  comparePrice: number | null;
  imageUrl: string;
  creditsBonus: number;
  unlockDays: number; // optional pro access days granted on purchase
  isDigital: boolean;
  stock: number; // -1 = unlimited
  active: boolean;
  subscriptionOverride?: ProductSubscriptionOverride | null;
  createdAt: number;
}

export interface DownloadGateRules {
  enabled: boolean;
  subscriptionEnabled?: boolean; // Kept unticked (false) by default until Admin activates subscriptions
  guestFreeDownloadsLimit?: number; // First N downloads allowed without login (default 3)
  loginRequiredAfterGuest?: boolean; // Require login after guest free downloads finish
  freeDownloadsLimit: number; // Logged-in free quota: 0 = unlimited, or 1, 2, 3, 4, 5, etc.
  freePeriod: QuotaPeriod;
  allowFreeLowQuality: boolean;
  freeMaxKb: number; // target KB cap hint / compression target for images
  freeQualityPercent: number; // 20 - 90
  requirePaidForFullQuality: boolean;
  requirePaidForHighCompression: boolean;
  oneTimeUnlockPrice: number;
  singleUnlockLabel: string;
  multiFilePackPrice?: number;
  multiFilePackCount?: number;
  highCompressionPrice: number;
  singleUnlimitedEnabled?: boolean;
  singleUnlimitedPrice?: number;
  singleUnlimitedHours?: number;
  singleUnlimitedMinutes?: number;
  singleUnlimitedLabel?: string;
  hcUnlimitedEnabled?: boolean;
  hcUnlimitedPrice?: number;
  hcUnlimitedHours?: number;
  hcUnlimitedMinutes?: number;
  hcUnlimitedLabel?: string;
  currencySymbol: string;
  currencyCode: string;
  instantDemoApproval: boolean; // explicit admin-controlled preview mode
  paymentInstructions: string;
  enabledPaymentGateways?: PaymentMethodId[];
  enableStorePage: boolean;
  enableCartCheckout: boolean;
  freeLiteLabel?: string;
  freeLiteDesc?: string;
  freeLiteCtaLabel?: string;
  fullHdLabel?: string;
  fullHdDesc?: string;
  fullHdCtaLabel?: string;
  highCompressionLabel?: string;
  highCompressionDesc?: string;
  highCompressionCtaLabel?: string;
  gatewaySecrets?: Record<string, string>;
}

export interface OrderLineItem {
  kind:
    | 'plan'
    | 'product'
    | 'product_subscription'
    | 'single_unlock'
    | 'single_unlimited_pass'
    | 'multi_file_pack'
    | 'high_compression_unlock'
    | 'hc_unlimited_pass';
  refId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  userId: string | null;
  visitorId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes: string;
  items: OrderLineItem[];
  subtotal: number;
  total: number;
  currencyCode: string;
  currencySymbol: string;
  paymentMethod: PaymentMethodId;
  status: OrderStatus;
  createdAt: number;
  paidAt: number | null;
  approvedBy: string;
  isSandbox?: boolean;
}

export interface ProductSubEntitlement {
  productId: string;
  productName: string;
  label: string;
  expiresAt: number | null;
  downloadsPerPeriod: number;
  downloadPeriod: QuotaPeriod;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  overrideGlobalPlan: boolean;
  updatedAt: number;
}

export interface MemberEntitlement {
  key: string; // userId or visitorId
  userId: string | null;
  email: string;
  name: string;
  planId: string;
  planName: string;
  expiresAt: number | null; // null = never expires (e.g. lifetime or free)
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  downloadsPerPeriod: number; // 0 = unlimited
  downloadPeriod: QuotaPeriod;
  credits: number;
  singleUnlockCredits: number;
  fullHdUnlimitedUntil?: number | null;
  highCompressionUnlimitedUntil?: number | null;
  productSubscriptions?: Record<string, ProductSubEntitlement>;
  updatedAt: number;
}

export interface QuotaUsageRecord {
  key: string;
  periodKey: string;
  period: QuotaPeriod;
  count: number;
  updatedAt: number;
}

export interface EcommerceStore {
  rules: DownloadGateRules;
  plans: SubscriptionPlan[];
  products: StoreProduct[];
  orders: StoreOrder[];
  entitlements: Record<string, MemberEntitlement>;
  usage: Record<string, QuotaUsageRecord>;
  currencies: CurrencyEntry[];
  fxSync: FxSyncMeta;
  nextOrderSeq: number;
  updatedAt: number;
}

export interface EffectiveMemberStatus {
  authenticated: boolean;
  isPremium: boolean;
  planId: string;
  planName: string;
  expiresAt: number | null;
  credits: number;
  singleUnlockCredits: number;
  period: QuotaPeriod;
  limit: number; // 0 = unlimited
  used: number;
  remaining: number; // -1 = unlimited
  periodResetAt: number;
  allowFullQuality: boolean;
  allowHighCompression: boolean;
  fullHdUnlimitedUntil?: number | null;
  highCompressionUnlimitedUntil?: number | null;
  guestLimit?: number;
  memberFreeLimit?: number;
  subscriptionEnabled?: boolean;
  guestFreeExpired?: boolean;
  memberFreeExpired?: boolean;
  effectiveSource?: 'free' | 'main_plan' | 'product_override';
  activeOverrideProductId?: string | null;
  activeOverrideProductName?: string | null;
  productSubscriptions?: ProductSubEntitlement[];
}

export type SandboxPersonaId =
  | 'free_guest'
  | 'free_member'
  | 'limit_reached'
  | 'main_pro'
  | 'product_override';

export interface SandboxEventLog {
  id: string;
  timestamp: number;
  action: string;
  status: 'ok' | 'blocked' | 'error';
  httpCode: number;
  message: string;
  detail?: string;
}

export interface SandboxStore {
  persona: SandboxPersonaId;
  orders: StoreOrder[];
  entitlements: Record<string, MemberEntitlement>;
  usage: Record<string, QuotaUsageRecord>;
  events: SandboxEventLog[];
  nextOrderSeq: number;
  updatedAt: number;
}

const DEFAULT_RULES: DownloadGateRules = {
  enabled: true,
  subscriptionEnabled: false,
  guestFreeDownloadsLimit: 3,
  loginRequiredAfterGuest: true,
  freeDownloadsLimit: 3,
  freePeriod: 'day',
  allowFreeLowQuality: true,
  freeMaxKb: 150,
  freeQualityPercent: 55,
  requirePaidForFullQuality: true,
  requirePaidForHighCompression: true,
  oneTimeUnlockPrice: 1.99,
  singleUnlockLabel: 'Single File Unlock (HD + Max Compression)',
  multiFilePackPrice: 5.99,
  multiFilePackCount: 10,
  highCompressionPrice: 2.99,
  singleUnlimitedEnabled: true,
  singleUnlimitedPrice: 4.99,
  singleUnlimitedHours: 24,
  singleUnlimitedMinutes: 0,
  singleUnlimitedLabel: '',
  hcUnlimitedEnabled: true,
  hcUnlimitedPrice: 3.49,
  hcUnlimitedHours: 24,
  hcUnlimitedMinutes: 0,
  hcUnlimitedLabel: '',
  currencySymbol: '$',
  currencyCode: 'USD',
  instantDemoApproval: false,
  paymentInstructions:
    'Pay securely using any Indian gateway (Razorpay, PhonePe, Paytm, Cashfree, PayU, Instamojo, CCAvenue, BillDesk, UPI) or International gateway (Stripe, PayPal, Paddle, Lemon Squeezy, Wise, Authorize.Net, Square, Adyen, Mollie, Checkout.com, Braintree, 2Checkout, Crypto, Bank Transfer). Your order activates once payment is confirmed.',
  enabledPaymentGateways: [
    'razorpay', 'phonepe', 'paytm', 'cashfree', 'payu', 'instamojo', 'ccavenue', 'billdesk', 'upi',
    'stripe', 'paypal', 'paddle', 'lemon_squeezy', 'wise', 'authorize_net', 'square', 'adyen', 'mollie',
    'checkout_com', 'braintree', 'twocheckout', 'crypto', 'card', 'bank_transfer',
  ],
  enableStorePage: true,
  enableCartCheckout: true,
};

const DEFAULT_PLANS: SubscriptionPlan[] = [
  {
    id: 'plan-free',
    name: 'Free Starter',
    slug: 'free',
    description: 'Essential browser tools with standard lite downloads.',
    badge: '',
    price: 0,
    interval: 'free',
    features: [
      'Up to 3 free downloads per day',
      'Standard / lite quality exports',
      'Expiring Wallet storage',
      'Ad-supported workspace',
    ],
    downloadsPerPeriod: 3,
    downloadPeriod: 'day',
    allowFullQuality: false,
    allowHighCompression: false,
    creditsIncluded: 0,
    featured: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan-weekly',
    name: 'Weekly Pass',
    slug: 'weekly-pass',
    description: 'Short-term full access for urgent projects and batches.',
    badge: 'Flexible',
    price: 4.99,
    interval: 'week',
    features: [
      '50 HD downloads per week',
      'Full original quality exports',
      'Ultra high-compression KB optimizer',
      '5 bonus single-file credits',
    ],
    downloadsPerPeriod: 50,
    downloadPeriod: 'week',
    allowFullQuality: true,
    allowHighCompression: true,
    creditsIncluded: 5,
    featured: false,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'plan-pro-monthly',
    name: 'Pro Monthly',
    slug: 'pro-monthly',
    description: 'Unlimited high-quality downloads and maximum compression.',
    badge: 'Most Popular',
    price: 9.99,
    interval: 'month',
    features: [
      'Unlimited HD downloads',
      'Full original quality (no KB cap)',
      'Pro high-compression optimizer',
      'Priority batch ZIP exports',
      '10 bonus store credits every cycle',
    ],
    downloadsPerPeriod: 0,
    downloadPeriod: 'month',
    allowFullQuality: true,
    allowHighCompression: true,
    creditsIncluded: 10,
    featured: true,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'plan-business-yearly',
    name: 'Business Yearly',
    slug: 'business-yearly',
    description: 'Best value for agencies, teams, and daily document workflows.',
    badge: 'Best Value',
    price: 79.0,
    interval: 'year',
    features: [
      'Unlimited HD downloads all year',
      'Full original quality & Pro compression',
      '50 bonus credits included',
      'Priority email support',
    ],
    downloadsPerPeriod: 0,
    downloadPeriod: 'month',
    allowFullQuality: true,
    allowHighCompression: true,
    creditsIncluded: 50,
    featured: false,
    active: true,
    sortOrder: 4,
  },
];

const DEFAULT_PRODUCTS: StoreProduct[] = [
  {
    id: 'prod-single-pass',
    name: '10 HD Download Credits Pack',
    slug: '10-hd-credits-pack',
    sku: 'YG-CRD-10',
    category: 'Credit Packs',
    description: 'One-time pack of 10 download credits. Unlock full HD quality or ultra high compression whenever you need it.',
    type: 'pack',
    price: 4.99,
    comparePrice: 7.99,
    imageUrl: '',
    creditsBonus: 10,
    unlockDays: 0,
    isDigital: true,
    stock: -1,
    active: true,
    createdAt: Date.now(),
  },
  {
    id: 'prod-pro-templates',
    name: 'Business PDF & Invoice Template Kit',
    slug: 'business-pdf-template-kit',
    sku: 'YG-TPL-01',
    category: 'Digital Products',
    description: 'Ready-to-edit invoice, resume, proposal, and letterhead templates plus 3 days of Pro access.',
    type: 'product',
    price: 12.0,
    comparePrice: 19.0,
    imageUrl: '',
    creditsBonus: 5,
    unlockDays: 3,
    isDigital: true,
    stock: -1,
    active: true,
    createdAt: Date.now(),
  },
  {
    id: 'prod-agency-bundle',
    name: 'Agency 50-Credit + 30-Day Pro Bundle',
    slug: 'agency-50-credit-bundle',
    sku: 'YG-PRO-50',
    category: 'Bundles',
    description: 'Ideal for high-volume PDF compression, background cutouts, and office conversions.',
    type: 'pack',
    price: 19.99,
    comparePrice: 34.0,
    imageUrl: '',
    creditsBonus: 50,
    unlockDays: 30,
    isDigital: true,
    stock: -1,
    active: true,
    createdAt: Date.now(),
  },
];

export const DEFAULT_FX_SYNC: FxSyncMeta = {
  autoSyncEnabled: true,
  intervalHours: 24,
  lastSyncedAt: null,
  nextSyncAt: null,
  source: '',
  lastStatus: 'never',
  lastError: '',
  updatedCount: 0,
};

function createDefaultStore(): EcommerceStore {
  return {
    rules: structuredClone(DEFAULT_RULES),
    plans: structuredClone(DEFAULT_PLANS),
    products: structuredClone(DEFAULT_PRODUCTS),
    orders: [],
    entitlements: {},
    usage: {},
    currencies: DEFAULT_CURRENCIES.map((c) => ({ ...c })),
    fxSync: { ...DEFAULT_FX_SYNC },
    nextOrderSeq: 1001,
    updatedAt: 0,
  };
}

function storeFilePath(dataDir: string): string {
  return path.resolve(dataDir, 'ecommerce.json');
}

function cleanText(val: unknown, fallback = '', max = 240): string {
  const s = typeof val === 'string' ? val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim() : '';
  return (s || fallback).slice(0, max);
}

function cleanSlug(val: unknown, fallback: string): string {
  const s = String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || fallback;
}

function cleanSafeUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed.slice(0, 300);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

function roundMoney(n: unknown, fallback = 0): number {
  const x = Number(n);
  if (!Number.isFinite(x) || x < 0) return fallback;
  return Math.round(Math.min(x, 1_000_000) * 100) / 100;
}

const VALID_INTERVALS = new Set<BillingInterval>(['free', 'one_time', 'day', 'week', 'month', 'year']);
const VALID_PERIODS = new Set<QuotaPeriod>(['day', 'week', 'month']);
const VALID_PRODUCT_TYPES = new Set<ProductType>(['product', 'pack', 'single_unlock']);
const VALID_PAYMENT_METHODS = new Set<PaymentMethodId>([
  'razorpay', 'phonepe', 'paytm', 'cashfree', 'payu', 'instamojo', 'ccavenue', 'billdesk', 'upi',
  'stripe', 'paypal', 'paddle', 'lemon_squeezy', 'wise', 'authorize_net', 'square', 'adyen', 'mollie',
  'checkout_com', 'braintree', 'twocheckout', 'crypto', 'card', 'bank_transfer', 'free',
]);

export function sanitizeRules(raw: any, base: DownloadGateRules = DEFAULT_RULES): DownloadGateRules {
  const freePeriod: QuotaPeriod = VALID_PERIODS.has(raw?.freePeriod) ? raw.freePeriod : base.freePeriod;
  const enabledPaymentGateways = Array.isArray(raw?.enabledPaymentGateways)
    ? (raw.enabledPaymentGateways as PaymentMethodId[]).filter((id) => VALID_PAYMENT_METHODS.has(id) && id !== 'free')
    : base.enabledPaymentGateways;
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    subscriptionEnabled:
      raw?.subscriptionEnabled !== undefined
        ? Boolean(raw.subscriptionEnabled)
        : Boolean(base.subscriptionEnabled ?? false),
    guestFreeDownloadsLimit:
      raw?.guestFreeDownloadsLimit !== undefined
        ? Math.max(0, Math.min(100_000, Math.round(Number(raw.guestFreeDownloadsLimit) || 0)))
        : base.guestFreeDownloadsLimit ?? 3,
    loginRequiredAfterGuest:
      raw?.loginRequiredAfterGuest !== undefined
        ? Boolean(raw.loginRequiredAfterGuest)
        : base.loginRequiredAfterGuest ?? true,
    freeDownloadsLimit:
      raw?.freeDownloadsLimit !== undefined
        ? Math.max(0, Math.min(100_000, Math.round(Number(raw.freeDownloadsLimit) || 0)))
        : base.freeDownloadsLimit,
    freePeriod,
    allowFreeLowQuality:
      raw?.allowFreeLowQuality !== undefined ? Boolean(raw.allowFreeLowQuality) : base.allowFreeLowQuality,
    freeMaxKb:
      raw?.freeMaxKb !== undefined
        ? Math.max(15, Math.min(10_000, Math.round(Number(raw.freeMaxKb) || 150)))
        : base.freeMaxKb,
    freeQualityPercent:
      raw?.freeQualityPercent !== undefined
        ? Math.max(20, Math.min(92, Math.round(Number(raw.freeQualityPercent) || 55)))
        : base.freeQualityPercent,
    requirePaidForFullQuality:
      raw?.requirePaidForFullQuality !== undefined
        ? Boolean(raw.requirePaidForFullQuality)
        : base.requirePaidForFullQuality,
    requirePaidForHighCompression:
      raw?.requirePaidForHighCompression !== undefined
        ? Boolean(raw.requirePaidForHighCompression)
        : base.requirePaidForHighCompression,
    oneTimeUnlockPrice:
      raw?.oneTimeUnlockPrice !== undefined ? roundMoney(raw.oneTimeUnlockPrice, base.oneTimeUnlockPrice) : base.oneTimeUnlockPrice,
    singleUnlockLabel: cleanText(raw?.singleUnlockLabel, base.singleUnlockLabel, 100),
    multiFilePackPrice:
      raw?.multiFilePackPrice !== undefined
        ? roundMoney(raw.multiFilePackPrice, base.multiFilePackPrice ?? 5.99)
        : base.multiFilePackPrice ?? 5.99,
    multiFilePackCount:
      raw?.multiFilePackCount !== undefined
        ? Math.max(2, Math.min(500, Math.round(Number(raw.multiFilePackCount) || 10)))
        : base.multiFilePackCount ?? 10,
    highCompressionPrice:
      raw?.highCompressionPrice !== undefined
        ? roundMoney(raw.highCompressionPrice, base.highCompressionPrice)
        : base.highCompressionPrice,
    singleUnlimitedEnabled:
      raw?.singleUnlimitedEnabled !== undefined
        ? Boolean(raw.singleUnlimitedEnabled)
        : base.singleUnlimitedEnabled ?? true,
    singleUnlimitedPrice:
      raw?.singleUnlimitedPrice !== undefined
        ? roundMoney(raw.singleUnlimitedPrice, base.singleUnlimitedPrice ?? 4.99)
        : base.singleUnlimitedPrice ?? 4.99,
    ...(() => {
      const d = normalizePassDuration(
        raw?.singleUnlimitedHours !== undefined ? raw.singleUnlimitedHours : base.singleUnlimitedHours,
        raw?.singleUnlimitedMinutes !== undefined ? raw.singleUnlimitedMinutes : base.singleUnlimitedMinutes,
        24,
        0
      );
      return { singleUnlimitedHours: d.hours, singleUnlimitedMinutes: d.minutes };
    })(),
    singleUnlimitedLabel:
      raw?.singleUnlimitedLabel !== undefined
        ? cleanText(raw.singleUnlimitedLabel, '', 120)
        : base.singleUnlimitedLabel ?? '',
    hcUnlimitedEnabled:
      raw?.hcUnlimitedEnabled !== undefined
        ? Boolean(raw.hcUnlimitedEnabled)
        : base.hcUnlimitedEnabled ?? true,
    hcUnlimitedPrice:
      raw?.hcUnlimitedPrice !== undefined
        ? roundMoney(raw.hcUnlimitedPrice, base.hcUnlimitedPrice ?? 3.49)
        : base.hcUnlimitedPrice ?? 3.49,
    ...(() => {
      const d = normalizePassDuration(
        raw?.hcUnlimitedHours !== undefined ? raw.hcUnlimitedHours : base.hcUnlimitedHours,
        raw?.hcUnlimitedMinutes !== undefined ? raw.hcUnlimitedMinutes : base.hcUnlimitedMinutes,
        24,
        0
      );
      return { hcUnlimitedHours: d.hours, hcUnlimitedMinutes: d.minutes };
    })(),
    hcUnlimitedLabel:
      raw?.hcUnlimitedLabel !== undefined
        ? cleanText(raw.hcUnlimitedLabel, '', 120)
        : base.hcUnlimitedLabel ?? '',
    currencySymbol: cleanText(raw?.currencySymbol, base.currencySymbol, 6),
    currencyCode: cleanText(raw?.currencyCode, base.currencyCode, 8).toUpperCase(),
    instantDemoApproval:
      raw?.instantDemoApproval !== undefined ? Boolean(raw.instantDemoApproval) : base.instantDemoApproval,
    paymentInstructions: cleanText(raw?.paymentInstructions, base.paymentInstructions, 800),
    enabledPaymentGateways: enabledPaymentGateways?.length ? enabledPaymentGateways : DEFAULT_RULES.enabledPaymentGateways,
    enableStorePage:
      raw?.enableStorePage !== undefined ? Boolean(raw.enableStorePage) : base.enableStorePage,
    enableCartCheckout:
      raw?.enableCartCheckout !== undefined ? Boolean(raw.enableCartCheckout) : base.enableCartCheckout,
    freeLiteLabel: cleanText(raw?.freeLiteLabel, base.freeLiteLabel ?? 'Free Lite', 80),
    freeLiteDesc: cleanText(raw?.freeLiteDesc, base.freeLiteDesc ?? 'Standard download (~150 KB, 55% quality for images).', 300),
    freeLiteCtaLabel: cleanText(raw?.freeLiteCtaLabel, base.freeLiteCtaLabel ?? 'Download Free Lite', 60),
    fullHdLabel: cleanText(raw?.fullHdLabel, base.fullHdLabel ?? 'Full Original HD', 80),
    fullHdDesc: cleanText(raw?.fullHdDesc, base.fullHdDesc ?? 'Untouched original resolution and full document fidelity.', 300),
    fullHdCtaLabel: cleanText(raw?.fullHdCtaLabel, base.fullHdCtaLabel ?? 'Download Full HD', 60),
    highCompressionLabel: cleanText(raw?.highCompressionLabel, base.highCompressionLabel ?? 'High Compression', 80),
    highCompressionDesc: cleanText(raw?.highCompressionDesc, base.highCompressionDesc ?? 'Ultra-small KB optimization designed for crisp web uploads and strict portals.', 300),
    highCompressionCtaLabel: cleanText(raw?.highCompressionCtaLabel, base.highCompressionCtaLabel ?? 'Download Compressed', 60),
    gatewaySecrets: raw?.gatewaySecrets && typeof raw.gatewaySecrets === 'object' ? raw.gatewaySecrets : (base.gatewaySecrets || {}),
  };
}

export function getDynamicPublicPlans(store: EcommerceStore): SubscriptionPlan[] {
  const freeLimit = Math.max(0, store.rules.freeDownloadsLimit ?? 3);
  const period = store.rules.freePeriod || 'day';
  const freeSummary =
    freeLimit === 0
      ? `Unlimited free downloads per ${period}`
      : `Up to ${freeLimit} free download${freeLimit === 1 ? '' : 's'} per ${period}`;
  return store.plans
    .filter((p) => p.active)
    .map((p) => {
      if (p.id !== 'plan-free') return p;
      const updatedFeatures = (p.features || []).map((f) =>
        /free downloads?\s+per\s+(day|week|month)/i.test(f) ? freeSummary : f
      );
      if (!updatedFeatures.includes(freeSummary)) {
        updatedFeatures.unshift(freeSummary);
      }
      return {
        ...p,
        downloadsPerPeriod: freeLimit,
        downloadPeriod: period,
        features: updatedFeatures,
      };
    });
}

export function sanitizePlan(raw: any, existing?: SubscriptionPlan): SubscriptionPlan {
  const interval: BillingInterval = VALID_INTERVALS.has(raw?.interval)
    ? raw.interval
    : existing?.interval || 'month';
  const downloadPeriod: QuotaPeriod = VALID_PERIODS.has(raw?.downloadPeriod)
    ? raw.downloadPeriod
    : existing?.downloadPeriod || 'month';
  const id = cleanSlug(raw?.id ?? existing?.id, `plan-${crypto.randomBytes(4).toString('hex')}`);
  const name = cleanText(raw?.name, existing?.name || 'Custom Plan', 80);
  const features = Array.isArray(raw?.features)
    ? raw.features
        .map((f: unknown) => cleanText(f, '', 140))
        .filter(Boolean)
        .slice(0, 16)
    : existing?.features || [];

  return {
    id,
    name,
    slug: cleanSlug(raw?.slug ?? name, existing?.slug || id),
    description: cleanText(raw?.description, existing?.description || '', 280),
    badge: cleanText(raw?.badge, existing?.badge || '', 28),
    price: interval === 'free' ? 0 : roundMoney(raw?.price ?? existing?.price, 0),
    interval,
    features,
    downloadsPerPeriod: Math.max(
      0,
      Math.min(100_000, Math.round(Number(raw?.downloadsPerPeriod ?? existing?.downloadsPerPeriod ?? 0) || 0))
    ),
    downloadPeriod,
    allowFullQuality:
      raw?.allowFullQuality !== undefined ? Boolean(raw.allowFullQuality) : existing?.allowFullQuality ?? true,
    allowHighCompression:
      raw?.allowHighCompression !== undefined
        ? Boolean(raw.allowHighCompression)
        : existing?.allowHighCompression ?? true,
    creditsIncluded: Math.max(
      0,
      Math.min(10_000, Math.round(Number(raw?.creditsIncluded ?? existing?.creditsIncluded ?? 0) || 0))
    ),
    featured: raw?.featured !== undefined ? Boolean(raw.featured) : existing?.featured ?? false,
    active: raw?.active !== undefined ? Boolean(raw.active) : existing?.active ?? true,
    sortOrder: Math.max(0, Math.min(999, Math.round(Number(raw?.sortOrder ?? existing?.sortOrder ?? 10) || 10))),
  };
}

export function sanitizeProduct(raw: any, existing?: StoreProduct): StoreProduct {
  const type: ProductType = VALID_PRODUCT_TYPES.has(raw?.type) ? raw.type : existing?.type || 'product';
  const id = cleanSlug(raw?.id ?? existing?.id, `prod-${crypto.randomBytes(4).toString('hex')}`);
  const name = cleanText(raw?.name, existing?.name || 'New Product', 120);
  const rawCompare = raw?.comparePrice;
  const comparePrice =
    rawCompare === null || rawCompare === '' || rawCompare === undefined
      ? existing?.comparePrice ?? null
      : roundMoney(rawCompare, 0) || null;
  const rawStock = raw?.stock ?? existing?.stock ?? -1;
  const stockNum = Number(rawStock);

  return {
    id,
    name,
    slug: cleanSlug(raw?.slug ?? name, existing?.slug || id),
    sku: cleanText(raw?.sku, existing?.sku || id.toUpperCase().slice(0, 18), 40),
    category: cleanText(raw?.category, existing?.category || 'Digital Products', 50),
    description: cleanText(raw?.description, existing?.description || '', 500),
    type,
    price: roundMoney(raw?.price ?? existing?.price, 0),
    comparePrice,
    imageUrl: raw?.imageUrl !== undefined ? cleanSafeUrl(raw.imageUrl) : existing?.imageUrl || '',
    creditsBonus: Math.max(
      0,
      Math.min(10_000, Math.round(Number(raw?.creditsBonus ?? existing?.creditsBonus ?? 0) || 0))
    ),
    unlockDays: Math.max(
      0,
      Math.min(3650, Math.round(Number(raw?.unlockDays ?? existing?.unlockDays ?? 0) || 0))
    ),
    isDigital: raw?.isDigital !== undefined ? Boolean(raw.isDigital) : existing?.isDigital ?? true,
    stock: Number.isFinite(stockNum) && stockNum >= 0 ? Math.min(1_000_000, Math.round(stockNum)) : -1,
    active: raw?.active !== undefined ? Boolean(raw.active) : existing?.active ?? true,
    subscriptionOverride:
      raw?.subscriptionOverride === null
        ? null
        : raw?.subscriptionOverride !== undefined
          ? sanitizeProductSubscriptionOverride(raw.subscriptionOverride, existing?.subscriptionOverride || undefined)
          : existing?.subscriptionOverride ?? null,
    createdAt: existing?.createdAt ?? (typeof raw?.createdAt === 'number' ? raw.createdAt : Date.now()),
  };
}

export function sanitizeProductSubscriptionOverride(
  raw: any,
  existing?: ProductSubscriptionOverride
): ProductSubscriptionOverride {
  const intervalRaw = raw?.interval ?? existing?.interval ?? 'month';
  const interval: BillingInterval =
    VALID_INTERVALS.has(intervalRaw) && intervalRaw !== 'free' ? intervalRaw : 'month';
  const downloadPeriod: QuotaPeriod = VALID_PERIODS.has(raw?.downloadPeriod)
    ? raw.downloadPeriod
    : existing?.downloadPeriod || 'month';
  const rawFeatures = Array.isArray(raw?.features)
    ? raw.features.map((f: unknown) => cleanText(f, '', 140)).filter(Boolean).slice(0, 10)
    : existing?.features || ['Overrides main subscription plan', 'Full original HD quality'];

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : existing?.enabled ?? false,
    label: cleanText(raw?.label, existing?.label || 'Product Subscription Pass', 100),
    price: roundMoney(raw?.price ?? existing?.price, 9.99),
    interval,
    trialDays: Math.max(0, Math.min(90, Math.round(Number(raw?.trialDays ?? existing?.trialDays ?? 0) || 0))),
    downloadsPerPeriod: Math.max(
      0,
      Math.min(100_000, Math.round(Number(raw?.downloadsPerPeriod ?? existing?.downloadsPerPeriod ?? 0) || 0))
    ),
    downloadPeriod,
    allowFullQuality:
      raw?.allowFullQuality !== undefined ? Boolean(raw.allowFullQuality) : existing?.allowFullQuality ?? true,
    allowHighCompression:
      raw?.allowHighCompression !== undefined
        ? Boolean(raw.allowHighCompression)
        : existing?.allowHighCompression ?? true,
    overrideGlobalPlan:
      raw?.overrideGlobalPlan !== undefined
        ? Boolean(raw.overrideGlobalPlan)
        : existing?.overrideGlobalPlan ?? true,
    features: rawFeatures,
    badge: cleanText(raw?.badge, existing?.badge || 'Overrides Main Plan', 32),
    updatedAt: Date.now(),
  };
}

export function sanitizeCurrencies(raw: unknown, defaultCode: string): CurrencyEntry[] {
  const merged = mergeCurrenciesWithDefaults(Array.isArray(raw) ? (raw as CurrencyEntry[]) : undefined);
  const defUpper = String(defaultCode || 'USD').trim().toUpperCase();
  return merged.map((c) => {
    const rawRate = Number(c?.rateFromUsd);
    const rate =
      c.code === 'USD'
        ? 1
        : Number.isFinite(rawRate) && rawRate > 0
          ? Math.min(10_000_000, Math.max(0.000001, rawRate))
          : 1;
    return {
      ...c,
      rateFromUsd: rate,
      enabled: c.code === defUpper ? true : Boolean(c.enabled),
    };
  });
}

export function sanitizeFxSync(raw: any): FxSyncMeta {
  const intervalRaw = Number(raw?.intervalHours);
  const intervalHours =
    Number.isFinite(intervalRaw) && intervalRaw >= 1 && intervalRaw <= 168
      ? Math.round(intervalRaw)
      : DEFAULT_FX_SYNC.intervalHours;
  const status = raw?.lastStatus === 'ok' || raw?.lastStatus === 'error' ? raw.lastStatus : 'never';
  return {
    autoSyncEnabled: raw?.autoSyncEnabled !== undefined ? Boolean(raw.autoSyncEnabled) : true,
    intervalHours,
    lastSyncedAt: typeof raw?.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? raw.lastSyncedAt : null,
    nextSyncAt: typeof raw?.nextSyncAt === 'number' && Number.isFinite(raw.nextSyncAt) ? raw.nextSyncAt : null,
    source: cleanText(raw?.source, '', 120),
    lastStatus: status,
    lastError: cleanText(raw?.lastError, '', 240),
    updatedCount: Math.max(0, Math.round(Number(raw?.updatedCount) || 0)),
  };
}

function roundFxRate(rate: number): number {
  if (rate >= 100) return Math.round(rate * 100) / 100;
  if (rate >= 1) return Math.round(rate * 10000) / 10000;
  return Math.round(rate * 1000000) / 1000000;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export interface FxSyncResult {
  ok: boolean;
  source: string;
  updatedCount: number;
  error?: string;
  store: EcommerceStore;
}

/**
 * Fetches daily live USD-base FX rates from fixed, trusted HTTPS public FX feeds.
 * Primary: ExchangeRate-API Open Access (open.er-api.com) — 160+ ISO 4217 currencies.
 * Fallback: jsDelivr currency-api (fawazahmed0/currency-api) — 200+ currencies.
 */
export async function syncLiveCurrencyRates(dataDir: string): Promise<FxSyncResult> {
  const store = loadEcommerceStore(dataDir);
  if (!store.fxSync) {
    store.fxSync = { ...DEFAULT_FX_SYNC };
  }
  const now = Date.now();
  const intervalMs = Math.max(1, Number(store.fxSync.intervalHours) || 24) * 60 * 60 * 1000;
  let rateMap: Record<string, number> | null = null;
  let source = '';
  const errors: string[] = [];

  // Feed 1: ExchangeRate-API Open Access
  try {
    const data = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD', 8000);
    if (data && data.result === 'success' && data.rates && typeof data.rates === 'object') {
      rateMap = {};
      for (const [k, v] of Object.entries(data.rates)) {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) rateMap[k.toUpperCase()] = num;
      }
      source = 'open.er-api.com (Daily Market FX)';
    } else {
      errors.push('Primary feed returned invalid payload');
    }
  } catch (err: any) {
    errors.push(`Primary feed: ${err?.message || 'failed'}`);
  }

  // Feed 2 (Fallback): fawazahmed0 currency-api via jsDelivr
  if (!rateMap || Object.keys(rateMap).length < 20) {
    try {
      const data = await fetchJsonWithTimeout(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
        8000
      );
      if (data && data.usd && typeof data.usd === 'object') {
        rateMap = {};
        for (const [k, v] of Object.entries(data.usd)) {
          const num = Number(v);
          if (Number.isFinite(num) && num > 0) rateMap[k.toUpperCase()] = num;
        }
        source = 'fawazahmed0/currency-api (jsDelivr Daily FX)';
      } else {
        errors.push('Fallback feed returned invalid payload');
      }
    } catch (err: any) {
      errors.push(`Fallback feed: ${err?.message || 'failed'}`);
    }
  }

  if (!rateMap || Object.keys(rateMap).length < 10) {
    const errMsg = errors.join(' | ').slice(0, 220) || 'Unable to reach live FX feeds.';
    store.fxSync = {
      ...store.fxSync,
      lastStatus: 'error',
      lastError: errMsg,
      nextSyncAt: now + 60 * 60 * 1000, // retry in 1 hour on transient outage
    };
    saveEcommerceStore(dataDir, store);
    return { ok: false, source: '', updatedCount: 0, error: errMsg, store };
  }

  let updatedCount = 0;
  store.currencies = sanitizeCurrencies(store.currencies, store.rules.currencyCode).map((cur) => {
    if (cur.code === 'USD') return { ...cur, rateFromUsd: 1 };
    const live = rateMap![cur.code];
    if (Number.isFinite(live) && live > 0 && live <= 10_000_000) {
      updatedCount += 1;
      return {
        ...cur,
        rateFromUsd: roundFxRate(Math.max(0.000001, live)),
      };
    }
    return cur;
  });

  store.fxSync = {
    ...store.fxSync,
    lastSyncedAt: now,
    nextSyncAt: now + intervalMs,
    source,
    lastStatus: 'ok',
    lastError: '',
    updatedCount,
  };
  saveEcommerceStore(dataDir, store);
  return { ok: true, source, updatedCount, store };
}

function convertMoneyValue(
  amount: number,
  oldRate: number,
  newRate: number,
  targetDecimals: number
): number {
  if (!Number.isFinite(amount) || amount <= 0 || oldRate <= 0 || newRate <= 0) return amount;
  const usd = amount / oldRate;
  const converted = usd * newRate;
  const factor = Math.pow(10, Math.max(0, Math.min(3, targetDecimals)));
  return Math.round(converted * factor) / factor;
}

export function convertAllCatalogPrices(
  store: EcommerceStore,
  oldDefaultCode: string,
  newDefaultCode: string
): { convertedCount: number; factor: number } {
  const curList = Array.isArray(store.currencies) ? store.currencies : [];
  const oldCur = curList.find((c) => c.code.toUpperCase() === oldDefaultCode.toUpperCase());
  const newCur = curList.find((c) => c.code.toUpperCase() === newDefaultCode.toUpperCase());
  const oldRate = Number(oldCur?.rateFromUsd) || 0;
  const newRate = Number(newCur?.rateFromUsd) || 0;
  if (!oldCur || !newCur || oldRate <= 0 || newRate <= 0) {
    return { convertedCount: 0, factor: 1 };
  }
  const factor = newRate / oldRate;
  const dec = Math.max(0, Math.min(3, Number.isInteger(newCur.decimals) ? newCur.decimals : 2));
  let convertedCount = 0;

  store.plans = store.plans.map((p) => {
    const price = Number(p.price) || 0;
    if (p.interval === 'free' || price <= 0) return p;
    convertedCount += 1;
    return { ...p, price: convertMoneyValue(price, oldRate, newRate, dec) };
  });

  store.products = store.products.map((prod) => {
    const next = { ...prod };
    const price = Number(prod.price) || 0;
    if (price > 0) {
      convertedCount += 1;
      next.price = convertMoneyValue(price, oldRate, newRate, dec);
    }
    const comparePrice = Number(prod.comparePrice) || 0;
    if (comparePrice > 0) {
      convertedCount += 1;
      next.comparePrice = convertMoneyValue(comparePrice, oldRate, newRate, dec);
    }
    if (prod.subscriptionOverride) {
      const ovPrice = Number(prod.subscriptionOverride.price) || 0;
      if (ovPrice > 0) {
        convertedCount += 1;
        next.subscriptionOverride = {
          ...prod.subscriptionOverride,
          price: convertMoneyValue(ovPrice, oldRate, newRate, dec),
        };
      }
    }
    return next;
  });

  const unlockPrice = Number(store.rules.oneTimeUnlockPrice) || 0;
  if (unlockPrice > 0) {
    convertedCount += 1;
    store.rules.oneTimeUnlockPrice = convertMoneyValue(unlockPrice, oldRate, newRate, dec);
  }
  const compPrice = Number(store.rules.highCompressionPrice) || 0;
  if (compPrice > 0) {
    convertedCount += 1;
    store.rules.highCompressionPrice = convertMoneyValue(compPrice, oldRate, newRate, dec);
  }
  const singleUnlimPrice = Number(store.rules.singleUnlimitedPrice) || 0;
  if (singleUnlimPrice > 0) {
    convertedCount += 1;
    store.rules.singleUnlimitedPrice = convertMoneyValue(singleUnlimPrice, oldRate, newRate, dec);
  }
  const hcUnlimPrice = Number(store.rules.hcUnlimitedPrice) || 0;
  if (hcUnlimPrice > 0) {
    convertedCount += 1;
    store.rules.hcUnlimitedPrice = convertMoneyValue(hcUnlimPrice, oldRate, newRate, dec);
  }

  return { convertedCount, factor };
}

const memoryEcoStoreByFile = new Map<string, EcommerceStore>();
const warnedEcoWriteErrors = new Set<string>();

export function loadEcommerceStore(dataDir: string): EcommerceStore {
  const file = storeFilePath(dataDir);
  const cached = memoryEcoStoreByFile.get(file);
  try {
    if (!fs.existsSync(file)) {
      if (cached) return structuredClone(cached);
      const def = createDefaultStore();
      saveEcommerceStore(dataDir, def);
      return structuredClone(def);
    }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const diskUpdatedAt = Number(raw?.updatedAt) || 0;
    if (cached && cached.updatedAt > diskUpdatedAt) {
      return structuredClone(cached);
    }
    const rules = sanitizeRules(raw?.rules, DEFAULT_RULES);
    const plans: SubscriptionPlan[] = Array.isArray(raw?.plans) && raw.plans.length > 0
      ? raw.plans.map((p: any) => sanitizePlan(p))
      : structuredClone(DEFAULT_PLANS);
    const products: StoreProduct[] = Array.isArray(raw?.products)
      ? raw.products.map((p: any) => sanitizeProduct(p))
      : structuredClone(DEFAULT_PRODUCTS);
    const orders: StoreOrder[] = Array.isArray(raw?.orders) ? raw.orders.slice(0, 1000) : [];
    const entitlements: Record<string, MemberEntitlement> =
      raw?.entitlements && typeof raw.entitlements === 'object' ? raw.entitlements : {};
    const usage: Record<string, QuotaUsageRecord> =
      raw?.usage && typeof raw.usage === 'object' ? raw.usage : {};
    const currencies = sanitizeCurrencies(raw?.currencies, rules.currencyCode);
    const fxSync = sanitizeFxSync(raw?.fxSync);

    const loaded: EcommerceStore = {
      rules,
      plans: plans.sort((a, b) => a.sortOrder - b.sortOrder),
      products,
      orders,
      entitlements,
      usage,
      currencies,
      fxSync,
      nextOrderSeq: Math.max(1001, Number(raw?.nextOrderSeq) || 1001),
      updatedAt: diskUpdatedAt,
    };
    memoryEcoStoreByFile.set(file, structuredClone(loaded));
    return loaded;
  } catch {
    if (cached) return structuredClone(cached);
    const def = createDefaultStore();
    memoryEcoStoreByFile.set(file, structuredClone(def));
    return def;
  }
}

export function saveEcommerceStore(
  dataDir: string,
  store: EcommerceStore,
  opts?: { preserveUpdatedAt?: boolean }
): void {
  const file = storeFilePath(dataDir);
  if (!opts?.preserveUpdatedAt) {
    store.updatedAt = Date.now();
  }
  // Always update in-memory cache first so the live site & MySQL/PG sync immediately reflect changes
  // even if the local disk mount is read-only or owned by root (EACCES).
  memoryEcoStoreByFile.set(file, structuredClone(store));
  const payload = JSON.stringify(store, null, 2);
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, file);
    } catch {
      // Fallback for Windows/Docker bind mounts where atomic rename over an open target throws EPERM/EBUSY/EXDEV
      fs.writeFileSync(file, payload, 'utf8');
    }
  } catch (err) {
    if (!warnedEcoWriteErrors.has(file)) {
      warnedEcoWriteErrors.add(file);
      console.warn(
        `[ecommerce] Could not write "${file}" (${err instanceof Error ? err.message : err}). Keeping live store in memory and continuing MySQL/PostgreSQL sync.`
      );
    }
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore temp cleanup failure
    }
  }
}

export function getPeriodWindow(period: QuotaPeriod, nowMs = Date.now()): { key: string; resetAt: number } {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();

  if (period === 'day') {
    const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const resetAt = Date.UTC(y, m, day + 1, 0, 0, 0);
    return { key, resetAt };
  }
  if (period === 'week') {
    // ISO-ish UTC Monday start
    const dow = (d.getUTCDay() + 6) % 7;
    const monday = new Date(Date.UTC(y, m, day - dow, 0, 0, 0));
    const key = `W-${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
    const resetAt = monday.getTime() + 7 * 24 * 60 * 60 * 1000;
    return { key, resetAt };
  }
  const key = `M-${y}-${String(m + 1).padStart(2, '0')}`;
  const resetAt = Date.UTC(y, m + 1, 1, 0, 0, 0);
  return { key, resetAt };
}

export function getMemberKey(userId: string | null | undefined, visitorId: string): string {
  return userId ? `u:${userId}` : `v:${visitorId}`;
}

export function computeMemberStatus(
  store: EcommerceStore,
  userId: string | null | undefined,
  visitorId: string,
  nowMs = Date.now()
): EffectiveMemberStatus {
  const key = getMemberKey(userId, visitorId);
  const ent = store.entitlements[key];
  const activeProductSubs = Object.values(ent?.productSubscriptions || {}).filter(
    (ps) => ps && (ps.expiresAt === null || ps.expiresAt > nowMs)
  );
  // Most recently updated active product subscription with overrideGlobalPlan=true takes priority over main plan
  const activeOverride = activeProductSubs
    .filter((ps) => ps.overrideGlobalPlan)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];

  const isActiveMainPaid =
    Boolean(ent) &&
    ent.planId !== 'plan-free' &&
    (ent.expiresAt === null || ent.expiresAt > nowMs);

  const isActivePaid = Boolean(activeOverride) || isActiveMainPaid;
  const effectiveSource: 'free' | 'main_plan' | 'product_override' = activeOverride
    ? 'product_override'
    : isActiveMainPaid
      ? 'main_plan'
      : 'free';

  const period: QuotaPeriod = activeOverride
    ? activeOverride.downloadPeriod
    : isActiveMainPaid
      ? ent.downloadPeriod
      : store.rules.freePeriod;
  const guestLimit = Math.max(0, store.rules.guestFreeDownloadsLimit ?? 3);
  const memberFreeLimit = Math.max(0, store.rules.freeDownloadsLimit ?? 3);
  const subscriptionEnabled = Boolean(store.rules.subscriptionEnabled);
  const limit = activeOverride
    ? activeOverride.downloadsPerPeriod
    : isActiveMainPaid
      ? ent.downloadsPerPeriod
      : !userId
        ? guestLimit
        : store.rules.enabled
          ? memberFreeLimit
          : 0;

  const { key: periodKey, resetAt } = getPeriodWindow(period, nowMs);
  const usageRec = store.usage[key];
  const used = usageRec && usageRec.periodKey === periodKey && usageRec.period === period ? usageRec.count : 0;
  const remaining = limit === 0 ? -1 : Math.max(0, limit - used);

  const credits = ent?.credits || 0;
  const singleUnlockCredits = ent?.singleUnlockCredits || 0;
  const fullHdUnlimitedUntil =
    ent?.fullHdUnlimitedUntil && ent.fullHdUnlimitedUntil > nowMs ? ent.fullHdUnlimitedUntil : null;
  const highCompressionUnlimitedUntil =
    ent?.highCompressionUnlimitedUntil && ent.highCompressionUnlimitedUntil > nowMs
      ? ent.highCompressionUnlimitedUntil
      : null;

  const allowFullQuality =
    !subscriptionEnabled ||
    !store.rules.enabled ||
    !store.rules.requirePaidForFullQuality ||
    Boolean(fullHdUnlimitedUntil) ||
    (activeOverride ? activeOverride.allowFullQuality : isActiveMainPaid && ent.allowFullQuality) ||
    credits > 0 ||
    singleUnlockCredits > 0;

  const allowHighCompression =
    !subscriptionEnabled ||
    !store.rules.enabled ||
    !store.rules.requirePaidForHighCompression ||
    Boolean(fullHdUnlimitedUntil) ||
    Boolean(highCompressionUnlimitedUntil) ||
    (activeOverride ? activeOverride.allowHighCompression : isActiveMainPaid && ent.allowHighCompression) ||
    credits > 0 ||
    singleUnlockCredits > 0;

  const guestFreeExpired =
    !userId &&
    !fullHdUnlimitedUntil &&
    !highCompressionUnlimitedUntil &&
    store.rules.loginRequiredAfterGuest !== false &&
    guestLimit > 0 &&
    used >= guestLimit;
  const memberFreeExpired =
    Boolean(userId) &&
    !isActivePaid &&
    !fullHdUnlimitedUntil &&
    !highCompressionUnlimitedUntil &&
    memberFreeLimit > 0 &&
    used >= memberFreeLimit;

  return {
    authenticated: Boolean(userId),
    isPremium: isActivePaid || Boolean(fullHdUnlimitedUntil),
    planId: activeOverride ? `prod-sub:${activeOverride.productId}` : isActiveMainPaid ? ent.planId : 'plan-free',
    planName: activeOverride
      ? `${activeOverride.label} (Product Override)`
      : isActiveMainPaid
        ? ent.planName
        : 'Free Starter',
    expiresAt: activeOverride ? activeOverride.expiresAt : isActiveMainPaid ? ent.expiresAt : null,
    credits,
    singleUnlockCredits,
    period,
    limit,
    used,
    remaining,
    periodResetAt: resetAt,
    allowFullQuality,
    allowHighCompression,
    fullHdUnlimitedUntil,
    highCompressionUnlimitedUntil,
    guestLimit,
    memberFreeLimit,
    subscriptionEnabled,
    guestFreeExpired,
    memberFreeExpired,
    effectiveSource,
    activeOverrideProductId: activeOverride?.productId || null,
    activeOverrideProductName: activeOverride?.productName || null,
    productSubscriptions: activeProductSubs,
  };
}

export function consumeDownloadQuota(
  store: EcommerceStore,
  params: {
    userId: string | null;
    visitorId: string;
    tier: 'free-lite' | 'full-hd' | 'high-compression';
  }
): { allowed: boolean; requireLogin?: boolean; reason?: string; usedCredit?: boolean; status: EffectiveMemberStatus } {
  const now = Date.now();
  const key = getMemberKey(params.userId, params.visitorId);
  const status = computeMemberStatus(store, params.userId, params.visitorId, now);
  const subscriptionActive = Boolean(store.rules.subscriptionEnabled);

  // 1. Always enforce guest free download limit (admin-configurable, default 3) -> require Sign In / Login after that
  const guestLimit = Math.max(0, store.rules.guestFreeDownloadsLimit ?? 3);
  const memberLimit = Math.max(0, store.rules.freeDownloadsLimit ?? 3);
  const enforceGuestLogin = store.rules.loginRequiredAfterGuest !== false && guestLimit > 0;

  if (!params.userId && enforceGuestLogin && status.used >= guestLimit) {
    const memberHint =
      memberLimit > 0
        ? `unlock ${memberLimit} more free member download${memberLimit === 1 ? '' : 's'}`
        : 'unlock free member downloads';
    return {
      allowed: false,
      requireLogin: true,
      reason: `You have used your ${guestLimit} free guest download${guestLimit === 1 ? '' : 's'}. Sign in or create a free account to ${memberHint} and keep your files saved for 30 days.`,
      status,
    };
  }

  // 2. When subscription paywall in Admin Panel is UNTICKED (subscriptionEnabled === false),
  //    guests are still gated to login at guestLimit above, and logged-in members are never paywall-blocked yet.
  //    We still record usage accurately so when Admin ticks & activates Subscription, enforcement starts immediately!
  if (!store.rules.enabled || !subscriptionActive) {
    const { key: periodKey } = getPeriodWindow(status.period, now);
    store.usage[key] = {
      key,
      periodKey,
      period: status.period,
      count: status.used + 1,
      updatedAt: now,
    };
    return {
      allowed: true,
      status: computeMemberStatus(store, params.userId, params.visitorId, now),
    };
  }

  const ent = store.entitlements[key];

  // Active timed unlimited pass bypasses quota & paywall checks immediately!
  const hasFullHdTimedPass = Boolean(ent?.fullHdUnlimitedUntil && ent.fullHdUnlimitedUntil > now);
  const hasHcTimedPass = Boolean(
    ent?.highCompressionUnlimitedUntil && ent.highCompressionUnlimitedUntil > now
  );
  if (hasFullHdTimedPass) {
    return { allowed: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
  }
  if (hasHcTimedPass && params.tier === 'high-compression') {
    return { allowed: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
  }

  // 3. Subscription IS activated by Admin: enforce quality tiers & post-limit subscription plans
  if (params.tier === 'full-hd') {
    if (store.rules.requirePaidForFullQuality) {
      if (status.isPremium && ent?.allowFullQuality) {
        if (status.limit > 0 && status.remaining <= 0) {
          if (ent.singleUnlockCredits > 0) {
            ent.singleUnlockCredits -= 1;
            ent.updatedAt = now;
            return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
          }
          if (ent.credits > 0) {
            ent.credits -= 1;
            ent.updatedAt = now;
            return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
          }
          return { allowed: false, reason: `Your ${status.planName} download limit for this ${status.period} (${status.limit}) has been reached.`, status };
        }
        const { key: periodKey } = getPeriodWindow(status.period, now);
        store.usage[key] = { key, periodKey, period: status.period, count: status.used + 1, updatedAt: now };
        return { allowed: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }

      if (ent && ent.singleUnlockCredits > 0) {
        ent.singleUnlockCredits -= 1;
        ent.updatedAt = now;
        return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }
      if (ent && ent.credits > 0) {
        ent.credits -= 1;
        ent.updatedAt = now;
        return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }
      return {
        allowed: false,
        reason: 'Full HD original quality requires a Premium subscription, credit pack, or single-file unlock.',
        status,
      };
    }
  }

  if (params.tier === 'high-compression') {
    if (store.rules.requirePaidForHighCompression) {
      if (status.isPremium && ent?.allowHighCompression) {
        if (status.limit > 0 && status.remaining <= 0) {
          if (ent.singleUnlockCredits > 0) {
            ent.singleUnlockCredits -= 1;
            ent.updatedAt = now;
            return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
          }
          if (ent.credits > 0) {
            ent.credits -= 1;
            ent.updatedAt = now;
            return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
          }
          return { allowed: false, reason: `Your ${status.planName} download limit for this ${status.period} (${status.limit}) has been reached.`, status };
        }
        const { key: periodKey } = getPeriodWindow(status.period, now);
        store.usage[key] = { key, periodKey, period: status.period, count: status.used + 1, updatedAt: now };
        return { allowed: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }

      if (ent && ent.singleUnlockCredits > 0) {
        ent.singleUnlockCredits -= 1;
        ent.updatedAt = now;
        return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }
      if (ent && ent.credits > 0) {
        ent.credits -= 1;
        ent.updatedAt = now;
        return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
      }
      return {
        allowed: false,
        reason: 'High compression (Pro small KB optimizer) requires a Premium subscription or one-time payment.',
        status,
      };
    }
  }

  // Free Lite / standard download quota check (after logged-in free limit expires, ask for subscription or use credit)
  if (status.limit > 0 && status.remaining <= 0) {
    if (ent && ent.singleUnlockCredits > 0) {
      ent.singleUnlockCredits -= 1;
      ent.updatedAt = now;
      return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
    }
    if (ent && ent.credits > 0) {
      ent.credits -= 1;
      ent.updatedAt = now;
      return { allowed: true, usedCredit: true, status: computeMemberStatus(store, params.userId, params.visitorId, now) };
    }
    return {
      allowed: false,
      reason: `You have used all ${status.limit} free download${status.limit === 1 ? '' : 's'} per ${status.period}. Choose a subscription plan or single-file unlock to continue.`,
      status,
    };
  }

  const { key: periodKey } = getPeriodWindow(status.period, now);
  store.usage[key] = {
    key,
    periodKey,
    period: status.period,
    count: status.used + 1,
    updatedAt: now,
  };
  return {
    allowed: true,
    status: computeMemberStatus(store, params.userId, params.visitorId, now),
  };
}

function durationMsForInterval(interval: BillingInterval): number | null {
  const DAY = 24 * 60 * 60 * 1000;
  if (interval === 'day') return DAY;
  if (interval === 'week') return 7 * DAY;
  if (interval === 'month') return 30 * DAY;
  if (interval === 'year') return 365 * DAY;
  if (interval === 'one_time') return null;
  return null;
}

export function applyPaidOrderEntitlements(store: EcommerceStore, order: StoreOrder, nowMs = Date.now()): void {
  const key = getMemberKey(order.userId, order.visitorId);
  const existing = store.entitlements[key];
  const ent: MemberEntitlement = existing
    ? { ...existing }
    : {
        key,
        userId: order.userId,
        email: order.customerEmail,
        name: order.customerName,
        planId: 'plan-free',
        planName: 'Free Starter',
        expiresAt: null,
        allowFullQuality: false,
        allowHighCompression: false,
        downloadsPerPeriod: store.rules.freeDownloadsLimit,
        downloadPeriod: store.rules.freePeriod,
        credits: 0,
        singleUnlockCredits: 0,
        updatedAt: nowMs,
      };

  ent.email = order.customerEmail || ent.email;
  ent.name = order.customerName || ent.name;

  for (const item of order.items) {
    if (item.kind === 'plan') {
      const plan = store.plans.find((p) => p.id === item.refId);
      if (plan && plan.interval !== 'free') {
        const dur = durationMsForInterval(plan.interval);
        const startBase = ent.expiresAt && ent.expiresAt > nowMs ? ent.expiresAt : nowMs;
        ent.planId = plan.id;
        ent.planName = plan.name;
        ent.expiresAt = dur === null ? null : startBase + dur * Math.max(1, item.quantity);
        ent.allowFullQuality = plan.allowFullQuality;
        ent.allowHighCompression = plan.allowHighCompression;
        ent.downloadsPerPeriod = plan.downloadsPerPeriod;
        ent.downloadPeriod = plan.downloadPeriod;
        ent.credits += (plan.creditsIncluded || 0) * Math.max(1, item.quantity);
      }
    } else if (item.kind === 'product') {
      const prod = store.products.find((p) => p.id === item.refId);
      if (prod) {
        ent.credits += (prod.creditsBonus || 0) * Math.max(1, item.quantity);
        if (prod.unlockDays > 0) {
          const addMs = prod.unlockDays * 24 * 60 * 60 * 1000 * Math.max(1, item.quantity);
          const base = ent.expiresAt && ent.expiresAt > nowMs ? ent.expiresAt : nowMs;
          ent.expiresAt = base + addMs;
          if (ent.planId === 'plan-free') {
            ent.planId = 'pro-bonus';
            ent.planName = 'Pro Access Pass';
          }
          ent.allowFullQuality = true;
          ent.allowHighCompression = true;
          ent.downloadsPerPeriod = 0;
        }
        if (prod.stock >= 0) {
          prod.stock = Math.max(0, prod.stock - item.quantity);
        }
      }
    } else if (item.kind === 'product_subscription') {
      const prod = store.products.find((p) => p.id === item.refId);
      const ov = prod?.subscriptionOverride;
      if (prod && ov && ov.enabled) {
        const dur = durationMsForInterval(ov.interval);
        const existingSub = ent.productSubscriptions?.[prod.id];
        const base = existingSub?.expiresAt && existingSub.expiresAt > nowMs ? existingSub.expiresAt : nowMs;
        const nextExp = dur === null ? null : base + dur * Math.max(1, item.quantity);
        if (!ent.productSubscriptions) ent.productSubscriptions = {};
        ent.productSubscriptions[prod.id] = {
          productId: prod.id,
          productName: prod.name,
          label: ov.label || `${prod.name} Subscription`,
          expiresAt: nextExp,
          downloadsPerPeriod: ov.downloadsPerPeriod,
          downloadPeriod: ov.downloadPeriod,
          allowFullQuality: ov.allowFullQuality,
          allowHighCompression: ov.allowHighCompression,
          overrideGlobalPlan: ov.overrideGlobalPlan,
          updatedAt: nowMs,
        };
      }
    } else if (item.kind === 'single_unlock' || item.kind === 'high_compression_unlock') {
      ent.singleUnlockCredits += Math.max(1, item.quantity);
    } else if (item.kind === 'single_unlimited_pass') {
      const addMs =
        getPassDurationMs(store.rules.singleUnlimitedHours ?? 24, store.rules.singleUnlimitedMinutes ?? 0) *
        Math.max(1, item.quantity);
      const base = ent.fullHdUnlimitedUntil && ent.fullHdUnlimitedUntil > nowMs ? ent.fullHdUnlimitedUntil : nowMs;
      ent.fullHdUnlimitedUntil = base + addMs;
    } else if (item.kind === 'hc_unlimited_pass') {
      const addMs =
        getPassDurationMs(store.rules.hcUnlimitedHours ?? 24, store.rules.hcUnlimitedMinutes ?? 0) *
        Math.max(1, item.quantity);
      const base =
        ent.highCompressionUnlimitedUntil && ent.highCompressionUnlimitedUntil > nowMs
          ? ent.highCompressionUnlimitedUntil
          : nowMs;
      ent.highCompressionUnlimitedUntil = base + addMs;
    } else if (item.kind === 'multi_file_pack') {
      const packCount = Math.max(2, store.rules.multiFilePackCount || 10);
      ent.singleUnlockCredits += packCount * Math.max(1, item.quantity);
    }
  }

  ent.updatedAt = nowMs;
  store.entitlements[key] = ent;
}

export function createOrderFromServerCatalog(
  store: EcommerceStore,
  params: {
    userId: string | null;
    visitorId: string;
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    notes?: string;
    paymentMethod: string;
    requestedItems: Array<{ kind: string; refId: string; quantity?: number }>;
  }
): { order?: StoreOrder; error?: string } {
  const email = cleanText(params.customerEmail, '', 160).toLowerCase();
  const name = cleanText(params.customerName, 'Customer', 120);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Please provide a valid email address for your order receipt.' };
  }
  if (!Array.isArray(params.requestedItems) || params.requestedItems.length === 0) {
    return { error: 'Your cart is empty.' };
  }

  const resolved: OrderLineItem[] = [];
  for (const rawItem of params.requestedItems.slice(0, 20)) {
    const qty = Math.max(1, Math.min(20, Math.round(Number(rawItem?.quantity) || 1)));
    const kind = String(rawItem?.kind || '');
    const refId = String(rawItem?.refId || '').trim();

    if (kind === 'plan') {
      const plan = store.plans.find((p) => p.id === refId && p.active);
      if (!plan) return { error: 'One of the selected plans is no longer available.' };
      if (plan.interval === 'free') continue;
      resolved.push({
        kind: 'plan',
        refId: plan.id,
        name: `${plan.name} (${plan.interval})`,
        unitPrice: plan.price,
        quantity: qty,
        lineTotal: roundMoney(plan.price * qty, 0),
      });
    } else if (kind === 'product') {
      const prod = store.products.find((p) => p.id === refId && p.active);
      if (!prod) return { error: 'One of the selected products is no longer available.' };
      if (prod.stock >= 0 && prod.stock < qty) {
        return { error: `"${prod.name}" has only ${prod.stock} item(s) left in stock.` };
      }
      resolved.push({
        kind: 'product',
        refId: prod.id,
        name: prod.name,
        unitPrice: prod.price,
        quantity: qty,
        lineTotal: roundMoney(prod.price * qty, 0),
      });
    } else if (kind === 'product_subscription') {
      const prod = store.products.find((p) => p.id === refId && p.active);
      const ov = prod?.subscriptionOverride;
      if (!prod || !ov || !ov.enabled) {
        return { error: 'The selected product subscription override is no longer available.' };
      }
      resolved.push({
        kind: 'product_subscription',
        refId: prod.id,
        name: `${ov.label || prod.name} (${ov.interval}) — ${prod.name}`,
        unitPrice: ov.price,
        quantity: qty,
        lineTotal: roundMoney(ov.price * qty, 0),
      });
    } else if (kind === 'single_unlock') {
      const price = store.rules.oneTimeUnlockPrice;
      resolved.push({
        kind: 'single_unlock',
        refId: 'single-file-unlock',
        name: store.rules.singleUnlockLabel || 'Single File Unlock',
        unitPrice: price,
        quantity: qty,
        lineTotal: roundMoney(price * qty, 0),
      });
    } else if (kind === 'multi_file_pack') {
      const price = store.rules.multiFilePackPrice ?? 5.99;
      const count = store.rules.multiFilePackCount ?? 10;
      resolved.push({
        kind: 'multi_file_pack',
        refId: 'multi-file-pack',
        name: `Multi-File Pack (${count} unlocks)`,
        unitPrice: price,
        quantity: qty,
        lineTotal: roundMoney(price * qty, 0),
      });
    } else if (kind === 'high_compression_unlock') {
      const price = store.rules.highCompressionPrice;
      resolved.push({
        kind: 'high_compression_unlock',
        refId: 'high-compression-unlock',
        name: 'High Compression Unlock Credit',
        unitPrice: price,
        quantity: qty,
        lineTotal: roundMoney(price * qty, 0),
      });
    } else if (kind === 'single_unlimited_pass') {
      if (store.rules.singleUnlimitedEnabled === false) {
        return { error: 'Timed Unlimited HD pass is currently disabled.' };
      }
      const price = store.rules.singleUnlimitedPrice ?? 4.99;
      const name = formatPassDisplayLabel(
        store.rules.singleUnlimitedHours ?? 24,
        store.rules.singleUnlimitedMinutes ?? 0,
        'HD + Max Compression',
        store.rules.singleUnlimitedLabel
      );
      resolved.push({
        kind: 'single_unlimited_pass',
        refId: 'single-unlimited-pass',
        name,
        unitPrice: price,
        quantity: qty,
        lineTotal: roundMoney(price * qty, 0),
      });
    } else if (kind === 'hc_unlimited_pass') {
      if (store.rules.hcUnlimitedEnabled === false) {
        return { error: 'Timed Unlimited High Compression pass is currently disabled.' };
      }
      const price = store.rules.hcUnlimitedPrice ?? 3.49;
      const name = formatPassDisplayLabel(
        store.rules.hcUnlimitedHours ?? 24,
        store.rules.hcUnlimitedMinutes ?? 0,
        'High Compression',
        store.rules.hcUnlimitedLabel
      );
      resolved.push({
        kind: 'hc_unlimited_pass',
        refId: 'hc-unlimited-pass',
        name,
        unitPrice: price,
        quantity: qty,
        lineTotal: roundMoney(price * qty, 0),
      });
    }
  }

  if (resolved.length === 0) {
    return { error: 'Select a paid plan, product, or unlock credit to checkout.' };
  }

  const subtotal = roundMoney(resolved.reduce((acc, i) => acc + i.lineTotal, 0), 0);
  const methodRaw = String(params.paymentMethod || 'bank_transfer') as PaymentMethodId;
  const paymentMethod: PaymentMethodId = VALID_PAYMENT_METHODS.has(methodRaw) ? methodRaw : 'bank_transfer';

  const now = Date.now();
  const orderNumber = `ORD-${store.nextOrderSeq}`;
  store.nextOrderSeq += 1;

  const autoApprove = store.rules.instantDemoApproval || subtotal === 0;
  const order: StoreOrder = {
    id: `ord-${crypto.randomBytes(6).toString('hex')}`,
    orderNumber,
    userId: params.userId,
    visitorId: params.visitorId,
    customerName: name,
    customerEmail: email,
    customerPhone: cleanText(params.customerPhone, '', 40),
    notes: cleanText(params.notes, '', 400),
    items: resolved,
    subtotal,
    total: subtotal,
    currencyCode: store.rules.currencyCode,
    currencySymbol: store.rules.currencySymbol,
    paymentMethod: subtotal === 0 ? 'free' : paymentMethod,
    status: autoApprove ? 'paid' : 'pending',
    createdAt: now,
    paidAt: autoApprove ? now : null,
    approvedBy: autoApprove ? (subtotal === 0 ? 'auto-free' : 'demo-instant') : '',
  };

  store.orders.unshift(order);
  if (store.orders.length > 1000) store.orders.length = 1000;

  if (autoApprove) {
    applyPaidOrderEntitlements(store, order, now);
  }

  return { order };
}

export function sanitizeAdsTxtContent(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .slice(0, 65_536);
}

// =====================================================================
// ISOLATED ADMIN CUSTOMER SANDBOX (never mutates live orders/revenue/stock)
// =====================================================================

export const SANDBOX_VISITOR_ID = 'sandbox-customer';
export const SANDBOX_USER_ID = 'sandbox-user';

function sandboxFilePath(dataDir: string): string {
  return path.join(dataDir, 'ecommerce_sandbox.json');
}

export function createDefaultSandboxStore(): SandboxStore {
  return {
    persona: 'free_member',
    orders: [],
    entitlements: {},
    usage: {},
    events: [],
    nextOrderSeq: 5001,
    updatedAt: Date.now(),
  };
}

export function loadSandboxStore(dataDir: string): SandboxStore {
  const file = sandboxFilePath(dataDir);
  const cached = memorySandboxByFile.get(file);
  try {
    if (!fs.existsSync(file)) {
      if (cached) return structuredClone(cached);
      const def = createDefaultSandboxStore();
      saveSandboxStore(dataDir, def);
      return structuredClone(def);
    }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const diskUpdatedAt = Number(raw?.updatedAt) || 0;
    if (cached && cached.updatedAt > diskUpdatedAt) {
      return structuredClone(cached);
    }
    const loaded: SandboxStore = {
      persona: raw?.persona || 'free_member',
      orders: Array.isArray(raw?.orders) ? raw.orders.slice(0, 200) : [],
      entitlements: raw?.entitlements && typeof raw.entitlements === 'object' ? raw.entitlements : {},
      usage: raw?.usage && typeof raw.usage === 'object' ? raw.usage : {},
      events: Array.isArray(raw?.events) ? raw.events.slice(0, 150) : [],
      nextOrderSeq: Math.max(5001, Number(raw?.nextOrderSeq) || 5001),
      updatedAt: diskUpdatedAt || Date.now(),
    };
    memorySandboxByFile.set(file, structuredClone(loaded));
    return loaded;
  } catch {
    if (cached) return structuredClone(cached);
    const def = createDefaultSandboxStore();
    memorySandboxByFile.set(file, structuredClone(def));
    return def;
  }
}

const memorySandboxByFile = new Map<string, SandboxStore>();

export function saveSandboxStore(dataDir: string, sb: SandboxStore): void {
  const file = sandboxFilePath(dataDir);
  sb.updatedAt = Date.now();
  memorySandboxByFile.set(file, structuredClone(sb));
  const payload = JSON.stringify(sb, null, 2);
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, payload, 'utf8');
    try {
      fs.renameSync(tmp, file);
    } catch {
      fs.writeFileSync(file, payload, 'utf8');
    }
  } catch (err) {
    console.warn(`[sandbox] Could not write "${file}" (${err instanceof Error ? err.message : err}). Keeping sandbox in memory.`);
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}

export function logSandboxEvent(
  sb: SandboxStore,
  action: string,
  status: 'ok' | 'blocked' | 'error',
  httpCode: number,
  message: string,
  detail?: string
): void {
  sb.events.unshift({
    id: `sbx-ev-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: Date.now(),
    action,
    status,
    httpCode,
    message,
    detail,
  });
  if (sb.events.length > 120) sb.events.length = 120;
}

export function buildSandboxViewStore(liveStore: EcommerceStore, sb: SandboxStore): EcommerceStore {
  return {
    rules: liveStore.rules,
    plans: liveStore.plans,
    // Clone products so sandbox stock never mutates live catalog
    products: liveStore.products.map((p) => ({ ...p, stock: -1 })),
    orders: sb.orders,
    entitlements: sb.entitlements,
    usage: sb.usage,
    currencies: liveStore.currencies,
    fxSync: liveStore.fxSync,
    nextOrderSeq: sb.nextOrderSeq,
    updatedAt: sb.updatedAt,
  };
}

export function getSandboxIdentity(persona: SandboxPersonaId): { userId: string | null; visitorId: string } {
  return persona === 'free_guest'
    ? { userId: null, visitorId: SANDBOX_VISITOR_ID }
    : { userId: SANDBOX_USER_ID, visitorId: SANDBOX_VISITOR_ID };
}

export function applySandboxPersona(
  liveStore: EcommerceStore,
  sb: SandboxStore,
  persona: SandboxPersonaId
): void {
  const now = Date.now();
  sb.persona = persona;
  sb.entitlements = {};
  sb.usage = {};
  const { userId, visitorId } = getSandboxIdentity(persona);
  const key = getMemberKey(userId, visitorId);

  if (persona === 'limit_reached') {
    const limit = liveStore.rules.freeDownloadsLimit > 0 ? liveStore.rules.freeDownloadsLimit : 3;
    const { key: periodKey } = getPeriodWindow(liveStore.rules.freePeriod, now);
    sb.usage[key] = {
      key,
      periodKey,
      period: liveStore.rules.freePeriod,
      count: limit,
      updatedAt: now,
    };
  } else if (persona === 'main_pro') {
    const proPlan =
      liveStore.plans.find((p) => p.active && p.interval !== 'free' && p.featured) ||
      liveStore.plans.find((p) => p.active && p.interval !== 'free');
    sb.entitlements[key] = {
      key,
      userId,
      email: 'sandbox-customer@example.com',
      name: 'Sandbox Pro Customer',
      planId: proPlan?.id || 'plan-pro-monthly',
      planName: proPlan?.name || 'Pro Monthly',
      expiresAt: now + 30 * 24 * 60 * 60 * 1000,
      allowFullQuality: proPlan?.allowFullQuality ?? true,
      allowHighCompression: proPlan?.allowHighCompression ?? true,
      downloadsPerPeriod: proPlan?.downloadsPerPeriod ?? 0,
      downloadPeriod: proPlan?.downloadPeriod ?? 'month',
      credits: 25,
      singleUnlockCredits: 0,
      updatedAt: now,
    };
  } else if (persona === 'product_override') {
    const overrideProd = liveStore.products.find((p) => p.active && p.subscriptionOverride?.enabled);
    const ov = overrideProd?.subscriptionOverride;
    sb.entitlements[key] = {
      key,
      userId,
      email: 'sandbox-customer@example.com',
      name: 'Sandbox Override Customer',
      planId: 'plan-pro-monthly',
      planName: 'Main Pro (Overridden)',
      expiresAt: now + 30 * 24 * 60 * 60 * 1000,
      allowFullQuality: false,
      allowHighCompression: false,
      downloadsPerPeriod: 2,
      downloadPeriod: 'day',
      credits: 0,
      singleUnlockCredits: 0,
      productSubscriptions: overrideProd && ov
        ? {
            [overrideProd.id]: {
              productId: overrideProd.id,
              productName: overrideProd.name,
              label: ov.label,
              expiresAt: now + 30 * 24 * 60 * 60 * 1000,
              downloadsPerPeriod: ov.downloadsPerPeriod,
              downloadPeriod: ov.downloadPeriod,
              allowFullQuality: ov.allowFullQuality,
              allowHighCompression: ov.allowHighCompression,
              overrideGlobalPlan: ov.overrideGlobalPlan,
              updatedAt: now,
            },
          }
        : {
            'sandbox-sample-prod': {
              productId: 'sandbox-sample-prod',
              productName: 'Sample Product',
              label: 'Sample Product Override Pass',
              expiresAt: now + 30 * 24 * 60 * 60 * 1000,
              downloadsPerPeriod: 0,
              downloadPeriod: 'month',
              allowFullQuality: true,
              allowHighCompression: true,
              overrideGlobalPlan: true,
              updatedAt: now,
            },
          },
      updatedAt: now,
    };
  }

  logSandboxEvent(sb, 'persona', 'ok', 200, `Switched simulated customer persona to "${persona}".`);
}

export function createSandboxOrder(
  liveStore: EcommerceStore,
  sb: SandboxStore,
  params: {
    customerName?: string;
    customerEmail?: string;
    paymentMethod?: string;
    autoApprove?: boolean;
    requestedItems: Array<{ kind: string; refId: string; quantity?: number }>;
  }
): { order?: StoreOrder; error?: string } {
  const viewStore = buildSandboxViewStore(liveStore, sb);
  const { userId, visitorId } = getSandboxIdentity(sb.persona);
  const result = createOrderFromServerCatalog(viewStore, {
    userId,
    visitorId,
    customerName: params.customerName || 'Sandbox Customer',
    customerEmail: params.customerEmail || 'sandbox-customer@example.com',
    notes: 'Sandbox preview test order (no live charge)',
    paymentMethod: params.paymentMethod || 'card',
    requestedItems: params.requestedItems,
  });

  if (result.error || !result.order) {
    logSandboxEvent(sb, 'checkout', 'error', 400, result.error || 'Sandbox checkout failed.');
    return result;
  }

  const order = result.order;
  order.orderNumber = `SBX-${sb.nextOrderSeq}`;
  sb.nextOrderSeq += 1;
  order.isSandbox = true;

  // Replace viewStore's autoApprove decision with sandbox explicit autoApprove flag
  const shouldApprove = Boolean(params.autoApprove);
  order.status = shouldApprove ? 'paid' : 'pending';
  order.paidAt = shouldApprove ? Date.now() : null;
  order.approvedBy = shouldApprove ? 'sandbox-auto' : '';

  // Sync back orders/entitlements from viewStore safely
  sb.orders = [order, ...sb.orders.filter((o) => o.id !== order.id)].slice(0, 200);
  if (shouldApprove) {
    const applyView = buildSandboxViewStore(liveStore, sb);
    applyPaidOrderEntitlements(applyView, order, Date.now());
    sb.entitlements = applyView.entitlements;
  }

  logSandboxEvent(
    sb,
    'checkout',
    'ok',
    200,
    shouldApprove
      ? `Sandbox order ${order.orderNumber} auto-approved (${order.currencySymbol}${order.total.toFixed(2)}).`
      : `Sandbox order ${order.orderNumber} created as Pending (${order.currencySymbol}${order.total.toFixed(2)}).`,
    order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')
  );
  return { order };
}
