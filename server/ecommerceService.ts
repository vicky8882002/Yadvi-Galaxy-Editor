import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type BillingInterval = 'free' | 'one_time' | 'day' | 'week' | 'month' | 'year';
export type QuotaPeriod = 'day' | 'week' | 'month';
export type ProductType = 'product' | 'pack' | 'single_unlock';
export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type PaymentMethodId = 'card' | 'upi' | 'paypal' | 'bank_transfer' | 'free';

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
  createdAt: number;
}

export interface DownloadGateRules {
  enabled: boolean;
  freeDownloadsLimit: number; // 0 = unlimited, or 1, 2, 3, 4, 5, etc.
  freePeriod: QuotaPeriod;
  allowFreeLowQuality: boolean;
  freeMaxKb: number; // target KB cap hint / compression target for images
  freeQualityPercent: number; // 20 - 90
  requirePaidForFullQuality: boolean;
  requirePaidForHighCompression: boolean;
  oneTimeUnlockPrice: number;
  singleUnlockLabel: string;
  highCompressionPrice: number;
  currencySymbol: string;
  currencyCode: string;
  instantDemoApproval: boolean; // explicit admin-controlled preview mode
  paymentInstructions: string;
  enableStorePage: boolean;
  enableCartCheckout: boolean;
}

export interface OrderLineItem {
  kind: 'plan' | 'product' | 'single_unlock' | 'high_compression_unlock';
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
}

const DEFAULT_RULES: DownloadGateRules = {
  enabled: false, // off by default until admin enables, keeping existing flows smooth
  freeDownloadsLimit: 3,
  freePeriod: 'day',
  allowFreeLowQuality: true,
  freeMaxKb: 150,
  freeQualityPercent: 55,
  requirePaidForFullQuality: true,
  requirePaidForHighCompression: true,
  oneTimeUnlockPrice: 1.99,
  singleUnlockLabel: 'Single File Unlock (HD + Max Compression)',
  highCompressionPrice: 2.99,
  currencySymbol: '$',
  currencyCode: 'USD',
  instantDemoApproval: false,
  paymentInstructions:
    'Complete your payment using UPI, Bank Transfer, PayPal, or your preferred gateway. Your order stays Pending until an administrator verifies and activates your plan or credits.',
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
      '7-day expiring cloud vault',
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

function createDefaultStore(): EcommerceStore {
  return {
    rules: structuredClone(DEFAULT_RULES),
    plans: structuredClone(DEFAULT_PLANS),
    products: structuredClone(DEFAULT_PRODUCTS),
    orders: [],
    entitlements: {},
    usage: {},
    nextOrderSeq: 1001,
    updatedAt: Date.now(),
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
const VALID_PAYMENT_METHODS = new Set<PaymentMethodId>(['card', 'upi', 'paypal', 'bank_transfer', 'free']);

export function sanitizeRules(raw: any, base: DownloadGateRules = DEFAULT_RULES): DownloadGateRules {
  const freePeriod: QuotaPeriod = VALID_PERIODS.has(raw?.freePeriod) ? raw.freePeriod : base.freePeriod;
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : base.enabled,
    freeDownloadsLimit:
      raw?.freeDownloadsLimit !== undefined
        ? Math.max(0, Math.min(1000, Math.round(Number(raw.freeDownloadsLimit) || 0)))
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
    highCompressionPrice:
      raw?.highCompressionPrice !== undefined
        ? roundMoney(raw.highCompressionPrice, base.highCompressionPrice)
        : base.highCompressionPrice,
    currencySymbol: cleanText(raw?.currencySymbol, base.currencySymbol, 6),
    currencyCode: cleanText(raw?.currencyCode, base.currencyCode, 8).toUpperCase(),
    instantDemoApproval:
      raw?.instantDemoApproval !== undefined ? Boolean(raw.instantDemoApproval) : base.instantDemoApproval,
    paymentInstructions: cleanText(raw?.paymentInstructions, base.paymentInstructions, 600),
    enableStorePage:
      raw?.enableStorePage !== undefined ? Boolean(raw.enableStorePage) : base.enableStorePage,
    enableCartCheckout:
      raw?.enableCartCheckout !== undefined ? Boolean(raw.enableCartCheckout) : base.enableCartCheckout,
  };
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
    createdAt: existing?.createdAt ?? (typeof raw?.createdAt === 'number' ? raw.createdAt : Date.now()),
  };
}

export function loadEcommerceStore(dataDir: string): EcommerceStore {
  const file = storeFilePath(dataDir);
  try {
    if (!fs.existsSync(file)) {
      const def = createDefaultStore();
      saveEcommerceStore(dataDir, def);
      return def;
    }
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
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

    return {
      rules: sanitizeRules(raw?.rules, DEFAULT_RULES),
      plans: plans.sort((a, b) => a.sortOrder - b.sortOrder),
      products,
      orders,
      entitlements,
      usage,
      nextOrderSeq: Math.max(1001, Number(raw?.nextOrderSeq) || 1001),
      updatedAt: Number(raw?.updatedAt) || Date.now(),
    };
  } catch {
    return createDefaultStore();
  }
}

export function saveEcommerceStore(dataDir: string, store: EcommerceStore): void {
  const file = storeFilePath(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  store.updatedAt = Date.now();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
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
  const isActivePaid =
    Boolean(ent) &&
    ent.planId !== 'plan-free' &&
    (ent.expiresAt === null || ent.expiresAt > nowMs);

  const period: QuotaPeriod = isActivePaid ? ent.downloadPeriod : store.rules.freePeriod;
  const limit = isActivePaid
    ? ent.downloadsPerPeriod
    : store.rules.enabled
      ? store.rules.freeDownloadsLimit
      : 0;

  const { key: periodKey, resetAt } = getPeriodWindow(period, nowMs);
  const usageRec = store.usage[key];
  const used = usageRec && usageRec.periodKey === periodKey && usageRec.period === period ? usageRec.count : 0;
  const remaining = limit === 0 ? -1 : Math.max(0, limit - used);

  const credits = ent?.credits || 0;
  const singleUnlockCredits = ent?.singleUnlockCredits || 0;

  const allowFullQuality =
    !store.rules.enabled ||
    !store.rules.requirePaidForFullQuality ||
    (isActivePaid && ent.allowFullQuality) ||
    credits > 0 ||
    singleUnlockCredits > 0;

  const allowHighCompression =
    !store.rules.enabled ||
    !store.rules.requirePaidForHighCompression ||
    (isActivePaid && ent.allowHighCompression) ||
    credits > 0 ||
    singleUnlockCredits > 0;

  return {
    authenticated: Boolean(userId),
    isPremium: isActivePaid,
    planId: isActivePaid ? ent.planId : 'plan-free',
    planName: isActivePaid ? ent.planName : 'Free Starter',
    expiresAt: isActivePaid ? ent.expiresAt : null,
    credits,
    singleUnlockCredits,
    period,
    limit,
    used,
    remaining,
    periodResetAt: resetAt,
    allowFullQuality,
    allowHighCompression,
  };
}

export function consumeDownloadQuota(
  store: EcommerceStore,
  params: {
    userId: string | null;
    visitorId: string;
    tier: 'free-lite' | 'full-hd' | 'high-compression';
  }
): { allowed: boolean; reason?: string; usedCredit?: boolean; status: EffectiveMemberStatus } {
  const now = Date.now();
  const key = getMemberKey(params.userId, params.visitorId);
  const status = computeMemberStatus(store, params.userId, params.visitorId, now);

  if (!store.rules.enabled) {
    return { allowed: true, status };
  }

  const ent = store.entitlements[key];

  // Premium / paid tiers check
  if (params.tier === 'full-hd') {
    if (store.rules.requirePaidForFullQuality) {
      if (status.isPremium && ent?.allowFullQuality) {
        // Check plan quota if non-zero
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
          return { allowed: false, reason: `Your ${status.planName} download limit for this ${status.period} has been reached.`, status };
        }
        // Increment usage counter for tracking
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
          return { allowed: false, reason: `Your ${status.planName} download limit for this ${status.period} has been reached.`, status };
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

  // Free Lite / standard download quota check
  if (status.limit > 0 && status.remaining <= 0) {
    return {
      allowed: false,
      reason: `Free download limit reached (${status.limit} per ${status.period}). Upgrade or purchase a single-file unlock to continue.`,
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
    } else if (item.kind === 'single_unlock' || item.kind === 'high_compression_unlock') {
      ent.singleUnlockCredits += Math.max(1, item.quantity);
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
