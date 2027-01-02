import type {
  CurrencyEntry,
  DownloadGateRules,
  EffectiveMemberStatus,
  FxSyncMeta,
  MemberEntitlement,
  OrderStatus,
  PaymentMethodId,
  ProductSubscriptionOverride,
  SandboxPersonaId,
  SandboxStateResponse,
  StoreOrder,
  StoreProduct,
  SubscriptionPlan,
} from '../types';
import type { DownloadTier } from './downloadOptimizer';

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

function authHeaders(token?: string | null, json = false): Record<string, string> {
  const h: Record<string, string> = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

export interface MonetizationCatalogResponse {
  rules: DownloadGateRules;
  plans: SubscriptionPlan[];
  products: StoreProduct[];
  currencies?: CurrencyEntry[];
  fxSync?: FxSyncMeta;
  member: EffectiveMemberStatus;
}

export interface AdminEcommerceStateResponse {
  rules: DownloadGateRules;
  plans: SubscriptionPlan[];
  products: StoreProduct[];
  orders: StoreOrder[];
  entitlements: MemberEntitlement[];
  currencies?: CurrencyEntry[];
  fxSync?: FxSyncMeta;
  stats: {
    totalRevenue: number;
    pendingOrders: number;
    paidOrders: number;
    activePremiumMembers: number;
  };
}

export async function apiFetchMonetizationCatalog(token?: string | null): Promise<MonetizationCatalogResponse> {
  return req('/api/monetization/catalog', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

export async function apiFetchMemberStatus(
  token?: string | null
): Promise<{
  rules: DownloadGateRules;
  currencies?: CurrencyEntry[];
  fxSync?: FxSyncMeta;
  member: EffectiveMemberStatus;
}> {
  return req('/api/monetization/me', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

export async function apiConsumeDownload(
  token: string | null | undefined,
  tier: DownloadTier
): Promise<{
  allowed: boolean;
  requireLogin?: boolean;
  reason?: string;
  usedCredit?: boolean;
  member: EffectiveMemberStatus;
}> {
  const res = await fetch('/api/monetization/consume-download', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token, true),
    body: JSON.stringify({ tier }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 401 && res.status !== 402 && res.status !== 429) {
    throw new Error((data as { error?: string }).error || 'Could not verify download quota.');
  }
  return data as {
    allowed: boolean;
    requireLogin?: boolean;
    reason?: string;
    usedCredit?: boolean;
    member: EffectiveMemberStatus;
  };
}

export async function apiSendDownloadByEmail(
  token: string | null | undefined,
  payload: {
    email: string;
    filename: string;
    mimeType: string;
    fileBase64: string;
    asZip: boolean;
    tier: DownloadTier;
  }
): Promise<{
  ok?: boolean;
  allowed: boolean;
  requireLogin?: boolean;
  reason?: string;
  emailedAsZip?: boolean;
  filename?: string;
  deliveryStatus?: 'sent' | 'captured' | 'failed';
  deliveryNote?: string;
  member: EffectiveMemberStatus;
}> {
  const res = await fetch('/api/downloads/send-email', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 401 && res.status !== 402 && res.status !== 429) {
    throw new Error((data as { error?: string }).error || 'Could not send file by email.');
  }
  return data as {
    ok?: boolean;
    allowed: boolean;
    requireLogin?: boolean;
    reason?: string;
    emailedAsZip?: boolean;
    filename?: string;
    deliveryStatus?: 'sent' | 'captured' | 'failed';
    deliveryNote?: string;
    member: EffectiveMemberStatus;
  };
}

export async function apiCreateOrderCheckout(
  token: string | null | undefined,
  payload: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string;
    notes?: string;
    paymentMethod: PaymentMethodId;
    items: Array<{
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
      quantity?: number;
    }>;
  }
): Promise<{ order: StoreOrder; member: EffectiveMemberStatus; autoApproved: boolean }> {
  return req('/api/monetization/checkout', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
}

export async function apiFetchMyOrders(token: string): Promise<{ orders: StoreOrder[] }> {
  return req('/api/monetization/orders/me', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

// --- Admin Ecommerce API ---

export async function apiAdminGetEcommerce(token: string): Promise<AdminEcommerceStateResponse> {
  return req('/api/admin/ecommerce', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

export async function apiAdminSaveEcommerceRules(
  token: string,
  rules: Partial<DownloadGateRules>
): Promise<AdminEcommerceStateResponse> {
  return req('/api/admin/ecommerce/rules', {
    method: 'PUT',
    headers: authHeaders(token, true),
    body: JSON.stringify(rules),
  });
}

export async function apiAdminSavePlan(
  token: string,
  plan: Partial<SubscriptionPlan>
): Promise<AdminEcommerceStateResponse> {
  return req('/api/admin/ecommerce/plans', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(plan),
  });
}

export async function apiAdminDeletePlan(
  token: string,
  id: string
): Promise<AdminEcommerceStateResponse> {
  return req(`/api/admin/ecommerce/plans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function apiAdminSaveProduct(
  token: string,
  product: Partial<StoreProduct>
): Promise<AdminEcommerceStateResponse> {
  return req('/api/admin/ecommerce/products', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(product),
  });
}

export async function apiAdminDeleteProduct(
  token: string,
  id: string
): Promise<AdminEcommerceStateResponse> {
  return req(`/api/admin/ecommerce/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function apiAdminUpdateOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<AdminEcommerceStateResponse> {
  return req(`/api/admin/ecommerce/orders/${encodeURIComponent(orderId)}`, {
    method: 'PUT',
    headers: authHeaders(token, true),
    body: JSON.stringify({ status }),
  });
}

export async function apiAdminDeleteOrder(
  token: string,
  orderId: string
): Promise<AdminEcommerceStateResponse> {
  return req(`/api/admin/ecommerce/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function apiAdminGrantEntitlement(
  token: string,
  payload: {
    key: string;
    email?: string;
    name?: string;
    planId?: string;
    durationDays?: number | null;
    addCredits?: number;
    addSingleUnlocks?: number;
    resetQuota?: boolean;
    revoke?: boolean;
  }
): Promise<AdminEcommerceStateResponse> {
  return req('/api/admin/ecommerce/entitlements', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
}

// --- Per-Product Subscription Override ---

export async function apiAdminSaveProductSubscriptionOverride(
  token: string,
  productId: string,
  override: Partial<ProductSubscriptionOverride> | { clear: true }
): Promise<AdminEcommerceStateResponse> {
  return req(`/api/admin/ecommerce/products/${encodeURIComponent(productId)}/subscription-override`, {
    method: 'PUT',
    headers: authHeaders(token, true),
    body: JSON.stringify(override),
  });
}

// --- World Currencies & Daily Live FX Sync ---

export async function apiAdminSaveCurrencies(
  token: string,
  payload: {
    defaultCurrencyCode?: string;
    currencies?: CurrencyEntry[];
    autoSyncEnabled?: boolean;
    intervalHours?: number;
    convertPrices?: boolean;
  }
): Promise<AdminEcommerceStateResponse & { convertedPrices?: boolean; convertedCount?: number }> {
  return req('/api/admin/ecommerce/currencies', {
    method: 'PUT',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
}

export async function apiAdminSyncLiveCurrencies(
  token: string
): Promise<AdminEcommerceStateResponse & { syncResult?: { ok: boolean; source: string; updatedCount: number } }> {
  return req('/api/admin/ecommerce/currencies/sync', {
    method: 'POST',
    headers: authHeaders(token, true),
  });
}

// --- Admin Isolated Customer Sandbox ---

export async function apiAdminGetSandbox(token: string): Promise<SandboxStateResponse> {
  return req('/api/admin/sandbox', {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

export async function apiAdminSetSandboxPersona(
  token: string,
  persona: SandboxPersonaId
): Promise<SandboxStateResponse> {
  return req('/api/admin/sandbox/persona', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({ persona }),
  });
}

export async function apiAdminSandboxCheckout(
  token: string,
  payload: {
    customerName?: string;
    customerEmail?: string;
    paymentMethod?: PaymentMethodId;
    autoApprove?: boolean;
    items: Array<{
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
      quantity?: number;
    }>;
  }
): Promise<{ order: StoreOrder; sandbox: SandboxStateResponse }> {
  return req('/api/admin/sandbox/checkout', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
}

export async function apiAdminUpdateSandboxOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus
): Promise<SandboxStateResponse> {
  return req(`/api/admin/sandbox/orders/${encodeURIComponent(orderId)}`, {
    method: 'PUT',
    headers: authHeaders(token, true),
    body: JSON.stringify({ status }),
  });
}

export async function apiAdminSandboxConsumeDownload(
  token: string,
  tier: DownloadTier
): Promise<{
  allowed: boolean;
  reason?: string;
  usedCredit?: boolean;
  member: EffectiveMemberStatus;
  sandbox: SandboxStateResponse;
}> {
  const res = await fetch('/api/admin/sandbox/consume-download', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token, true),
    body: JSON.stringify({ tier }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 402 && res.status !== 429) {
    throw new Error((data as { error?: string }).error || 'Could not run sandbox download test.');
  }
  return data as {
    allowed: boolean;
    reason?: string;
    usedCredit?: boolean;
    member: EffectiveMemberStatus;
    sandbox: SandboxStateResponse;
  };
}

export async function apiAdminResetSandbox(token: string): Promise<SandboxStateResponse> {
  return req('/api/admin/sandbox/reset', {
    method: 'POST',
    headers: authHeaders(token, true),
  });
}
