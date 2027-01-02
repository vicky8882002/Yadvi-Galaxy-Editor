import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShoppingBag,
  Crown,
  Sliders,
  Receipt,
  Users,
  X,
  FlaskConical,
  Layers,
  Coins,
} from 'lucide-react';
import { AdminProductSubscriptionsPanel } from './AdminProductSubscriptionsPanel';
import { AdminSandboxPanel } from './AdminSandboxPanel';
import { AdminCurrenciesPanel } from './AdminCurrenciesPanel';
import {
  apiAdminDeleteOrder,
  apiAdminDeletePlan,
  apiAdminDeleteProduct,
  apiAdminGetEcommerce,
  apiAdminGrantEntitlement,
  apiAdminSaveEcommerceRules,
  apiAdminSavePlan,
  apiAdminSaveProduct,
  apiAdminUpdateOrderStatus,
  type AdminEcommerceStateResponse,
} from '../lib/monetizationApi';
import { PAYMENT_GATEWAYS, DEFAULT_ENABLED_PAYMENT_GATEWAYS } from '../data/paymentGateways';
import { formatPassDisplayLabel, formatPassDurationText } from '../lib/passDuration';
import type {
  BillingInterval,
  DownloadGateRules,
  OrderStatus,
  PaymentMethodId,
  ProductType,
  QuotaPeriod,
  StoreProduct,
  SubscriptionPlan,
} from '../types';

interface AdminEcommercePanelProps {
  token: string;
  refreshKey?: number;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
  onMonetizationUpdated?: (newDefaultCode?: string) => void;
}

type EcoTab = 'rules' | 'plans' | 'products' | 'product-subs' | 'currencies' | 'orders' | 'members' | 'sandbox';

const EMPTY_PLAN: Partial<SubscriptionPlan> = {
  name: '',
  slug: '',
  description: '',
  badge: '',
  price: 9.99,
  interval: 'month',
  features: ['Full HD original downloads', 'High-compression optimizer', 'Priority Wallet storage'],
  downloadsPerPeriod: 0,
  downloadPeriod: 'month',
  allowFullQuality: true,
  allowHighCompression: true,
  creditsIncluded: 50,
  featured: false,
  active: true,
  sortOrder: 10,
};

const EMPTY_PRODUCT: Partial<StoreProduct> = {
  name: '',
  slug: '',
  sku: '',
  category: 'Credit Packs',
  description: '',
  type: 'pack',
  price: 4.99,
  comparePrice: null,
  imageUrl: '',
  creditsBonus: 10,
  unlockDays: 0,
  isDigital: true,
  stock: -1,
  active: true,
};

export const AdminEcommercePanel: React.FC<AdminEcommercePanelProps> = ({
  token,
  refreshKey = 0,
  onNotify,
  onMonetizationUpdated,
}) => {
  const onNotifyRef = useRef(onNotify);
  const onMonetizationUpdatedRef = useRef(onMonetizationUpdated);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);
  useEffect(() => {
    onMonetizationUpdatedRef.current = onMonetizationUpdated;
  }, [onMonetizationUpdated]);

  const [tab, setTab] = useState<EcoTab>('rules');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<AdminEcommerceStateResponse | null>(null);
  const [rulesDraft, setRulesDraft] = useState<DownloadGateRules | null>(null);

  // Plan editor
  const [editingPlan, setEditingPlan] = useState<Partial<SubscriptionPlan> | null>(null);
  const [planFeaturesText, setPlanFeaturesText] = useState('');

  // Product editor
  const [editingProduct, setEditingProduct] = useState<Partial<StoreProduct> | null>(null);

  // Orders filter
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');

  // Grant entitlement form
  const [grantForm, setGrantForm] = useState({
    key: '',
    email: '',
    name: '',
    planId: '',
    durationDays: '30',
    addCredits: '0',
    addSingleUnlocks: '0',
    resetQuota: false,
  });

  const applyServerState = useCallback((data: AdminEcommerceStateResponse) => {
    setState(data);
    setRulesDraft(data.rules);
  }, []);

  const handleMutatedState = useCallback((data: AdminEcommerceStateResponse, newDefaultCode?: string) => {
    setState(data);
    setRulesDraft(data.rules);
    onMonetizationUpdatedRef.current?.(newDefaultCode);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiAdminGetEcommerce(token);
      applyServerState(data);
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Failed to load store settings.', 'err');
    } finally {
      setLoading(false);
    }
  }, [token, applyServerState]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const handleSaveRules = async () => {
    if (!rulesDraft) return;
    setBusy(true);
    try {
      const data = await apiAdminSaveEcommerceRules(token, rulesDraft);
      applyServerState(data);
      onNotify?.('Download rules & store settings saved.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to save rules.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const openPlanEditor = (plan?: SubscriptionPlan) => {
    const base = plan ? { ...plan } : { ...EMPTY_PLAN };
    setEditingPlan(base);
    setPlanFeaturesText((base.features || []).join('\n'));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setBusy(true);
    try {
      const features = planFeaturesText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const data = await apiAdminSavePlan(token, { ...editingPlan, features });
      applyServerState(data);
      setEditingPlan(null);
      onNotify?.('Subscription plan saved.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to save plan.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePlan = async (id: string) => {
    setBusy(true);
    try {
      const data = await apiAdminDeletePlan(token, id);
      applyServerState(data);
      onNotify?.('Plan deleted.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to delete plan.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setBusy(true);
    try {
      const data = await apiAdminSaveProduct(token, editingProduct);
      applyServerState(data);
      setEditingProduct(null);
      onNotify?.('Product saved.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to save product.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setBusy(true);
    try {
      const data = await apiAdminDeleteProduct(token, id);
      applyServerState(data);
      onNotify?.('Product deleted.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to delete product.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    setBusy(true);
    try {
      const data = await apiAdminUpdateOrderStatus(token, orderId, status);
      applyServerState(data);
      onNotify?.(
        status === 'paid'
          ? 'Order approved and member entitlements activated.'
          : `Order marked as ${status}.`,
        'ok'
      );
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to update order.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setBusy(true);
    try {
      const data = await apiAdminDeleteOrder(token, orderId);
      applyServerState(data);
      onNotify?.('Order removed.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to delete order.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetKey = grantForm.key.trim() || grantForm.email.trim();
    if (!targetKey) {
      onNotify?.('Enter a member email or user key.', 'err');
      return;
    }
    setBusy(true);
    try {
      const duration = Number(grantForm.durationDays);
      const data = await apiAdminGrantEntitlement(token, {
        key: targetKey,
        email: grantForm.email.trim() || undefined,
        name: grantForm.name.trim() || undefined,
        planId: grantForm.planId || undefined,
        durationDays: grantForm.planId && Number.isFinite(duration) && duration > 0 ? duration : null,
        addCredits: Number(grantForm.addCredits) || 0,
        addSingleUnlocks: Number(grantForm.addSingleUnlocks) || 0,
        resetQuota: grantForm.resetQuota,
      });
      applyServerState(data);
      setGrantForm({
        key: '',
        email: '',
        name: '',
        planId: '',
        durationDays: '30',
        addCredits: '0',
        addSingleUnlocks: '0',
        resetQuota: false,
      });
      onNotify?.('Member entitlement updated.', 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to update member entitlement.', 'err');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !state || !rulesDraft) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-xs text-slate-500 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading store, subscription plans, and download quota rules…
      </div>
    );
  }

  const currency = rulesDraft.currencySymbol || '$';
  const filteredOrders = state.orders.filter((o) => orderFilter === 'all' || o.status === orderFilter);

  const activeOverridesCount = state.products.filter((p) => p.subscriptionOverride?.enabled).length;
  const enabledCurrenciesCount = (state.currencies || []).filter((c) => c.enabled || c.code === rulesDraft.currencyCode).length;
  const tabs: Array<{ id: EcoTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { id: 'rules', label: 'Download Rules & Quotas', icon: Sliders },
    { id: 'plans', label: 'Subscription Plans', icon: Crown, count: state.plans.length },
    { id: 'products', label: 'Shop Products', icon: ShoppingBag, count: state.products.length },
    { id: 'product-subs', label: 'Product Subscriptions', icon: Layers, count: activeOverridesCount },
    { id: 'currencies', label: 'Currencies & Live FX', icon: Coins, count: enabledCurrenciesCount || undefined },
    { id: 'orders', label: 'Orders & Payments', icon: Receipt, count: state.stats.pendingOrders },
    { id: 'members', label: 'Member Entitlements', icon: Users, count: state.entitlements.length },
    { id: 'sandbox', label: 'Customer Sandbox', icon: FlaskConical },
  ];

  return (
    <div className="space-y-6 text-xs">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500">Total Revenue</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-slate-900 dark:text-slate-100">
            {currency}
            {state.stats.totalRevenue.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500">Pending Orders</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-amber-600 dark:text-amber-400">
            {state.stats.pendingOrders}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500">Paid Orders</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-emerald-600 dark:text-emerald-400">
            {state.stats.paidOrders}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-500">Active Premium Members</div>
          <div className="text-2xl font-bold mt-1 tabular-nums text-rose-600 dark:text-rose-400">
            {state.stats.activePremiumMembers}
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold cursor-pointer transition-colors ${
                active
                  ? 'bg-rose-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
              {typeof t.count === 'number' && t.count > 0 && (
                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${active ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={load}
          disabled={busy}
          className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>

      {/* TAB 1: DOWNLOAD RULES & QUOTAS */}
      {tab === 'rules' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Download Gate, Free Quotas &amp; Quality Tiers
              </h2>
              <p className="text-slate-500 mt-0.5">
                Limit free downloads (1, 2, 3, 4, 5 per day/week/month), offer low-KB Lite copies for free, and require Premium or one-time payment for Full HD or High Compression.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={rulesDraft.enabled}
                onChange={(e) => setRulesDraft((r) => (r ? { ...r, enabled: e.target.checked } : r))}
                className="w-4 h-4 accent-rose-600"
              />
              Enable Download Gate
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Free quota */}
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Free Download Allowance
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 0].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRulesDraft((r) => (r ? { ...r, freeDownloadsLimit: num } : r))}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer border ${
                      rulesDraft.freeDownloadsLimit === num
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {num === 0 ? 'Unlimited' : `${num}x`}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Custom Limit (0 = unlimited)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={rulesDraft.freeDownloadsLimit}
                    onChange={(e) =>
                      setRulesDraft((r) =>
                        r ? { ...r, freeDownloadsLimit: Math.max(0, Number(e.target.value) || 0) } : r
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Reset Period
                  </span>
                  <select
                    value={rulesDraft.freePeriod}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, freePeriod: e.target.value as QuotaPeriod } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="day">Per Day</option>
                    <option value="week">Per Week</option>
                    <option value="month">Per Month</option>
                  </select>
                </label>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3 items-end">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Guest Free Downloads (Before Login)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={rulesDraft.guestFreeDownloadsLimit ?? 3}
                    onChange={(e) =>
                      setRulesDraft((r) =>
                        r ? { ...r, guestFreeDownloadsLimit: Math.max(0, Number(e.target.value) || 0) } : r
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
                <label className="flex items-center gap-2 cursor-pointer pb-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={rulesDraft.loginRequiredAfterGuest !== false}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, loginRequiredAfterGuest: e.target.checked } : r))
                    }
                    className="accent-rose-600"
                  />
                  Require login after guest limit
                </label>
              </div>
            </div>

            {/* Quality tiers */}
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Quality &amp; Compression Rules
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.allowFreeLowQuality}
                  onChange={(e) =>
                    setRulesDraft((r) => (r ? { ...r, allowFreeLowQuality: e.target.checked } : r))
                  }
                  className="accent-rose-600"
                />
                Allow free Lite / low-KB version download
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Free Max Size (KB)</span>
                  <input
                    type="number"
                    min={20}
                    max={5000}
                    value={rulesDraft.freeMaxKb}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, freeMaxKb: Math.max(20, Number(e.target.value) || 150) } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Free Quality (%)</span>
                  <input
                    type="number"
                    min={20}
                    max={90}
                    value={rulesDraft.freeQualityPercent}
                    onChange={(e) =>
                      setRulesDraft((r) =>
                        r ? { ...r, freeQualityPercent: Math.max(20, Math.min(90, Number(e.target.value) || 55)) } : r
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.requirePaidForFullQuality}
                  onChange={(e) =>
                    setRulesDraft((r) => (r ? { ...r, requirePaidForFullQuality: e.target.checked } : r))
                  }
                  className="accent-rose-600"
                />
                Require Premium / One-Time for Full Original (HD) quality
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.requirePaidForHighCompression}
                  onChange={(e) =>
                    setRulesDraft((r) => (r ? { ...r, requirePaidForHighCompression: e.target.checked } : r))
                  }
                  className="accent-rose-600"
                />
                Require Premium / One-Time for High Compression optimizer
              </label>
            </div>

            {/* Pricing & currency */}
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                One-Time Unlock Pricing &amp; Currency
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Default Currency Symbol</span>
                  <input
                    type="text"
                    readOnly
                    value={rulesDraft.currencySymbol}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 cursor-not-allowed"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Default Currency Code</span>
                  <input
                    type="text"
                    readOnly
                    value={rulesDraft.currencyCode}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-mono cursor-not-allowed"
                  />
                </label>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                  <span>Change the default currency in the Currencies tab so all plans &amp; products convert properly.</span>
                  <button
                    type="button"
                    onClick={() => setTab('currencies')}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer shrink-0"
                  >
                    Change Default Currency
                  </button>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Single HD Unlock Price</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={rulesDraft.oneTimeUnlockPrice}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, oneTimeUnlockPrice: Math.max(0, Number(e.target.value) || 0) } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">High Compression Price</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={rulesDraft.highCompressionPrice}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, highCompressionPrice: Math.max(0, Number(e.target.value) || 0) } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">One-Time Unlock Label</span>
                <input
                  type="text"
                  value={rulesDraft.singleUnlockLabel}
                  onChange={(e) => setRulesDraft((r) => (r ? { ...r, singleUnlockLabel: e.target.value } : r))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Multi-File Pack Price</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={rulesDraft.multiFilePackPrice ?? 5.99}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, multiFilePackPrice: Math.max(0, Number(e.target.value) || 0) } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">Files in Multi Pack</span>
                  <input
                    type="number"
                    min={2}
                    max={500}
                    value={rulesDraft.multiFilePackCount ?? 10}
                    onChange={(e) =>
                      setRulesDraft((r) => (r ? { ...r, multiFilePackCount: Math.max(2, Number(e.target.value) || 10) } : r))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </label>
              </div>
            </div>

            {/* Timed Unlimited Passes (24 Hours Default — adjustable Hours & Minutes + separate Rates) */}
            <div className="md:col-span-2 space-y-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/15 p-4">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Timed Unlimited Passes (Hours / Minutes &amp; Separate Rates)
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Configure a timed unlimited pass (default 24 hours) for both Single File Unlock (HD + Max Compression) and One-Time High Compression Unlock. Customers automatically see the exact duration text you set.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* HD + Max Compression Timed Unlimited */}
                <div className="space-y-3 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-3.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      HD + Max Compression Unlimited Pass
                    </span>
                    <input
                      type="checkbox"
                      checked={rulesDraft.singleUnlimitedEnabled !== false}
                      onChange={(e) =>
                        setRulesDraft((r) => (r ? { ...r, singleUnlimitedEnabled: e.target.checked } : r))
                      }
                      className="accent-emerald-600 w-4 h-4"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Rate / Price ({rulesDraft.currencyCode})
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={rulesDraft.singleUnlimitedPrice ?? 4.99}
                      onChange={(e) =>
                        setRulesDraft((r) =>
                          r ? { ...r, singleUnlimitedPrice: Math.max(0, Number(e.target.value) || 0) } : r
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">Hours</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedHours: Math.max(0, (r.singleUnlimitedHours ?? 24) - 1),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={720}
                          value={rulesDraft.singleUnlimitedHours ?? 24}
                          onChange={(e) =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedHours: Math.max(
                                      0,
                                      Math.min(720, Math.floor(Number(e.target.value) || 0))
                                    ),
                                  }
                                : r
                            )
                          }
                          className="w-full px-2 py-1.5 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedHours: Math.min(720, (r.singleUnlimitedHours ?? 24) + 1),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">Minutes</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedMinutes: Math.max(0, (r.singleUnlimitedMinutes ?? 0) - 5),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={59}
                          value={rulesDraft.singleUnlimitedMinutes ?? 0}
                          onChange={(e) =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedMinutes: Math.max(
                                      0,
                                      Math.min(59, Math.floor(Number(e.target.value) || 0))
                                    ),
                                  }
                                : r
                            )
                          }
                          className="w-full px-2 py-1.5 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    singleUnlimitedMinutes: Math.min(59, (r.singleUnlimitedMinutes ?? 0) + 5),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Custom Label (optional — use {'{duration}'} placeholder)
                    </span>
                    <input
                      type="text"
                      value={rulesDraft.singleUnlimitedLabel ?? ''}
                      onChange={(e) =>
                        setRulesDraft((r) => (r ? { ...r, singleUnlimitedLabel: e.target.value } : r))
                      }
                      placeholder="{duration} Unlimited — HD + Max Compression"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>

                  <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                    Shown as:{' '}
                    {formatPassDisplayLabel(
                      rulesDraft.singleUnlimitedHours ?? 24,
                      rulesDraft.singleUnlimitedMinutes ?? 0,
                      'HD + Max Compression',
                      rulesDraft.singleUnlimitedLabel
                    )}{' '}
                    ({rulesDraft.currencySymbol}
                    {(rulesDraft.singleUnlimitedPrice ?? 4.99).toFixed(2)} ·{' '}
                    {formatPassDurationText(
                      rulesDraft.singleUnlimitedHours ?? 24,
                      rulesDraft.singleUnlimitedMinutes ?? 0
                    )}
                    )
                  </div>
                </div>

                {/* High Compression Timed Unlimited */}
                <div className="space-y-3 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-3.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      High Compression Unlimited Pass
                    </span>
                    <input
                      type="checkbox"
                      checked={rulesDraft.hcUnlimitedEnabled !== false}
                      onChange={(e) =>
                        setRulesDraft((r) => (r ? { ...r, hcUnlimitedEnabled: e.target.checked } : r))
                      }
                      className="accent-amber-600 w-4 h-4"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Rate / Price ({rulesDraft.currencyCode})
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={rulesDraft.hcUnlimitedPrice ?? 3.49}
                      onChange={(e) =>
                        setRulesDraft((r) =>
                          r ? { ...r, hcUnlimitedPrice: Math.max(0, Number(e.target.value) || 0) } : r
                        )
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">Hours</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedHours: Math.max(0, (r.hcUnlimitedHours ?? 24) - 1),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={720}
                          value={rulesDraft.hcUnlimitedHours ?? 24}
                          onChange={(e) =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedHours: Math.max(
                                      0,
                                      Math.min(720, Math.floor(Number(e.target.value) || 0))
                                    ),
                                  }
                                : r
                            )
                          }
                          className="w-full px-2 py-1.5 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedHours: Math.min(720, (r.hcUnlimitedHours ?? 24) + 1),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">Minutes</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedMinutes: Math.max(0, (r.hcUnlimitedMinutes ?? 0) - 5),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={59}
                          value={rulesDraft.hcUnlimitedMinutes ?? 0}
                          onChange={(e) =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedMinutes: Math.max(
                                      0,
                                      Math.min(59, Math.floor(Number(e.target.value) || 0))
                                    ),
                                  }
                                : r
                            )
                          }
                          className="w-full px-2 py-1.5 text-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRulesDraft((r) =>
                              r
                                ? {
                                    ...r,
                                    hcUnlimitedMinutes: Math.min(59, (r.hcUnlimitedMinutes ?? 0) + 5),
                                  }
                                : r
                            )
                          }
                          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      Custom Label (optional — use {'{duration}'} placeholder)
                    </span>
                    <input
                      type="text"
                      value={rulesDraft.hcUnlimitedLabel ?? ''}
                      onChange={(e) =>
                        setRulesDraft((r) => (r ? { ...r, hcUnlimitedLabel: e.target.value } : r))
                      }
                      placeholder="{duration} Unlimited — High Compression"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>

                  <div className="rounded-md bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    Shown as:{' '}
                    {formatPassDisplayLabel(
                      rulesDraft.hcUnlimitedHours ?? 24,
                      rulesDraft.hcUnlimitedMinutes ?? 0,
                      'High Compression',
                      rulesDraft.hcUnlimitedLabel
                    )}{' '}
                    ({rulesDraft.currencySymbol}
                    {(rulesDraft.hcUnlimitedPrice ?? 3.49).toFixed(2)} ·{' '}
                    {formatPassDurationText(
                      rulesDraft.hcUnlimitedHours ?? 24,
                      rulesDraft.hcUnlimitedMinutes ?? 0
                    )}
                    )
                  </div>
                </div>
              </div>
            </div>

            {/* Quality Tiers Copy & Labels Customization */}
            <div className="md:col-span-2 space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Quality Tier Titles &amp; Description Copy (Free Lite, Full HD, High Compression)
              </div>
              <p className="text-[11px] text-slate-500">
                Customize the marketing names, descriptions, and button text shown in download modals across all pages.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Free Lite Copy */}
                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                  <div className="font-bold text-xs">Free Lite Tier</div>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Label</span>
                    <input
                      type="text"
                      value={rulesDraft.freeLiteLabel ?? 'Free Lite'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, freeLiteLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Description Copy</span>
                    <textarea
                      rows={2}
                      value={rulesDraft.freeLiteDesc ?? 'Standard download (~150 KB, 55% quality for images).'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, freeLiteDesc: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Button Text</span>
                    <input
                      type="text"
                      value={rulesDraft.freeLiteCtaLabel ?? 'Download Free Lite'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, freeLiteCtaLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                </div>

                {/* Full HD Copy */}
                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                  <div className="font-bold text-xs">Full HD Tier</div>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Label</span>
                    <input
                      type="text"
                      value={rulesDraft.fullHdLabel ?? 'Full Original HD'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, fullHdLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Description Copy</span>
                    <textarea
                      rows={2}
                      value={rulesDraft.fullHdDesc ?? 'Untouched original resolution and full document fidelity.'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, fullHdDesc: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Button Text</span>
                    <input
                      type="text"
                      value={rulesDraft.fullHdCtaLabel ?? 'Download Full HD'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, fullHdCtaLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                </div>

                {/* High Compression Copy */}
                <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
                  <div className="font-bold text-xs">High Compression Tier</div>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Label</span>
                    <input
                      type="text"
                      value={rulesDraft.highCompressionLabel ?? 'High Compression'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, highCompressionLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Description Copy</span>
                    <textarea
                      rows={2}
                      value={rulesDraft.highCompressionDesc ?? 'Ultra-small KB optimization designed for crisp web uploads and strict portals.'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, highCompressionDesc: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[10px] text-slate-500">Button Text</span>
                    <input
                      type="text"
                      value={rulesDraft.highCompressionCtaLabel ?? 'Download Compressed'}
                      onChange={(e) => setRulesDraft((r) => (r ? { ...r, highCompressionCtaLabel: e.target.value } : r))}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Payment Gateway Secret Keys & API Credentials */}
            <div className="md:col-span-2 space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Payment Gateway Secret Keys &amp; API Credentials
              </div>
              <p className="text-[11px] text-slate-500">
                Configure API keys, merchant IDs, and secret tokens for Razorpay, Stripe, PayPal, PhonePe, Paytm, Cashfree, and other gateways. Stored securely.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {PAYMENT_GATEWAYS.filter((gw) => gw.envVars.length > 0).map((gw) => (
                  <div key={gw.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{gw.name}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {gw.region}
                      </span>
                    </div>
                    {gw.envVars.map((envKey) => {
                      const secretsMap = rulesDraft.gatewaySecrets || {};
                      const val = secretsMap[envKey] || '';
                      return (
                        <label key={envKey} className="block space-y-1">
                          <span className="text-[10px] font-mono text-slate-500">{envKey}</span>
                          <input
                            type="password"
                            placeholder={`Enter ${envKey}...`}
                            value={val}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setRulesDraft((r) => {
                                if (!r) return r;
                                const secrets = { ...(r.gatewaySecrets || {}), [envKey]: nextVal };
                                return { ...r, gatewaySecrets: secrets };
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
                          />
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Indian & Foreign Payment Gateways */}
            <div className="md:col-span-2 space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Indian &amp; International Payment Gateways
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Toggle which gateways appear in checkout. API secrets are loaded securely from server environment variables.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRulesDraft((r) => (r ? { ...r, enabledPaymentGateways: DEFAULT_ENABLED_PAYMENT_GATEWAYS } : r))
                  }
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Enable All ({PAYMENT_GATEWAYS.length})
                </button>
              </div>
              {(['indian', 'international', 'direct'] as const).map((region) => (
                <div key={region} className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {region === 'indian'
                      ? 'Indian Payment Gateways'
                      : region === 'international'
                        ? 'International / Foreign Gateways'
                        : 'Direct & Bank Transfers'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {PAYMENT_GATEWAYS.filter((g) => g.region === region).map((gw) => {
                      const activeList = rulesDraft.enabledPaymentGateways || DEFAULT_ENABLED_PAYMENT_GATEWAYS;
                      const enabled = activeList.includes(gw.id);
                      const toggle = () => {
                        setRulesDraft((r) => {
                          if (!r) return r;
                          const cur = r.enabledPaymentGateways || DEFAULT_ENABLED_PAYMENT_GATEWAYS;
                          const next: PaymentMethodId[] = cur.includes(gw.id)
                            ? cur.filter((id) => id !== gw.id)
                            : [...cur, gw.id];
                          return { ...r, enabledPaymentGateways: next.length ? next : ['bank_transfer'] };
                        });
                      };
                      return (
                        <label
                          key={gw.id}
                          className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer text-[11px] transition-colors ${
                            enabled
                              ? 'border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-800 opacity-60'
                          }`}
                        >
                          <input type="checkbox" checked={enabled} onChange={toggle} className="accent-emerald-600 mt-0.5" />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                              {gw.shortLabel} <span className="font-normal text-slate-500">({gw.currencies})</span>
                            </div>
                            {gw.envVars.length > 0 && (
                              <div className="font-mono text-[9px] text-slate-400 truncate">
                                Env: {gw.envVars.join(', ')}
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Storefront & Checkout */}
            <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Storefront &amp; Checkout Approval
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.enableStorePage}
                  onChange={(e) => setRulesDraft((r) => (r ? { ...r, enableStorePage: e.target.checked } : r))}
                  className="accent-rose-600"
                />
                Show public Pricing &amp; Store pages (/pricing, /store)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.enableCartCheckout}
                  onChange={(e) => setRulesDraft((r) => (r ? { ...r, enableCartCheckout: e.target.checked } : r))}
                  className="accent-rose-600"
                />
                Enable shopping cart &amp; order checkout
              </label>
              <label className="flex items-start gap-2 cursor-pointer rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-amber-800 dark:text-amber-300">
                <input
                  type="checkbox"
                  checked={rulesDraft.instantDemoApproval}
                  onChange={(e) =>
                    setRulesDraft((r) => (r ? { ...r, instantDemoApproval: e.target.checked } : r))
                  }
                  className="accent-amber-600 mt-0.5"
                />
                <span>
                  <strong>Instant Demo Approval (Preview Mode):</strong> Auto-mark new orders as Paid without live gateway verification. Keep OFF in production so you verify payments manually under Orders &amp; Payments.
                </span>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  Payment Instructions (UPI / Bank / PayPal details shown at checkout)
                </span>
                <textarea
                  rows={2}
                  value={rulesDraft.paymentInstructions}
                  onChange={(e) => setRulesDraft((r) => (r ? { ...r, paymentInstructions: e.target.value } : r))}
                  placeholder="Send payment via UPI/Bank transfer and include your order number."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveRules}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Save Download &amp; Store Rules
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: SUBSCRIPTION PLANS */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-slate-500">Create weekly, monthly, yearly, or one-time premium membership packages.</p>
            <button
              type="button"
              onClick={() => openPlanEditor()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Plan
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {state.plans.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border bg-white dark:bg-slate-900 p-5 flex flex-col gap-3 ${
                  p.featured ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{p.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {p.active ? 'Active' : 'Hidden'} · /{p.interval}
                      {p.badge ? ` · ${p.badge}` : ''}
                    </div>
                  </div>
                  <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {currency}
                    {p.price.toFixed(2)}
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{p.description}</p>
                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <div>Downloads: {p.downloadsPerPeriod === 0 ? 'Unlimited' : `${p.downloadsPerPeriod}/${p.downloadPeriod}`}</div>
                  <div>Full HD: {p.allowFullQuality ? 'Yes' : 'No'} · High Compression: {p.allowHighCompression ? 'Yes' : 'No'}</div>
                  <div>Credits Included: {p.creditsIncluded}</div>
                </div>
                <div className="mt-auto pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openPlanEditor(p)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(p.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SHOP PRODUCTS */}
      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-slate-500">Sell credit packs, digital templates, single-file unlocks, or physical products.</p>
            <button
              type="button"
              onClick={() => setEditingProduct({ ...EMPTY_PRODUCT })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Bonus</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.products.map((prod) => (
                  <tr key={prod.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{prod.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {prod.category} · {prod.sku || prod.slug}
                        {prod.subscriptionOverride?.enabled && (
                          <span className="ml-2 font-semibold text-rose-600 dark:text-rose-400">
                            · Sub Override: {currency}{prod.subscriptionOverride.price.toFixed(2)}/{prod.subscriptionOverride.interval}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize">{prod.type.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                      {currency}{prod.price.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-500">
                      {prod.creditsBonus > 0 ? `+${prod.creditsBonus} credits` : ''}
                      {prod.unlockDays > 0 ? ` ${prod.unlockDays}d Pro` : ''}
                      {prod.creditsBonus === 0 && prod.unlockDays === 0 ? '—' : ''}
                    </td>
                    <td className="py-3 px-4 font-mono">{prod.stock < 0 ? '∞' : prod.stock}</td>
                    <td className="py-3 px-4">{prod.active ? 'Active' : 'Hidden'}</td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setTab('product-subs')}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Configure subscription override"
                      >
                        <Layers className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProduct({ ...prod })}
                        className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {state.products.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No products yet. Click Add Product to create your first item.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3B: PER-PRODUCT SUBSCRIPTION OVERRIDES */}
      {tab === 'product-subs' && (
        <AdminProductSubscriptionsPanel
          token={token}
          products={state.products}
          currencySymbol={currency}
          onStateUpdated={applyServerState}
          onNotify={onNotify}
        />
      )}

      {/* TAB 3C: WORLD CURRENCIES & DAILY LIVE FX SYNC */}
      {tab === 'currencies' && (
        <AdminCurrenciesPanel
          token={token}
          currencies={state.currencies || []}
          defaultCurrencyCode={rulesDraft.currencyCode || 'USD'}
          plans={state.plans}
          products={state.products}
          fxSync={state.fxSync}
          onUpdated={handleMutatedState}
          onNotify={(msg, type) => onNotify?.(msg, type)}
        />
      )}

      {/* TAB 6: ISOLATED CUSTOMER ORDER SANDBOX */}
      {tab === 'sandbox' && (
        <AdminSandboxPanel
          token={token}
          onNotify={onNotify}
        />
      )}

      {/* TAB 4: ORDERS & PAYMENTS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'pending', 'paid', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setOrderFilter(status)}
                className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer border ${
                  orderFilter === status
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{ord.orderNumber}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(ord.createdAt).toLocaleString()} · {ord.paymentMethod.replace('_', ' ')}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{ord.customerName}</div>
                      <div className="text-[11px] text-slate-500">{ord.customerEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-[11px]">
                      {ord.items.map((it, idx) => (
                        <div key={`${it.refId}-${idx}`}>
                          {it.quantity}× {it.name}
                        </div>
                      ))}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold tabular-nums">
                      {ord.currencySymbol}
                      {ord.total.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 capitalize font-semibold">
                      <span
                        className={
                          ord.status === 'paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ord.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                        }
                      >
                        {ord.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      {ord.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'paid')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve &amp; Activate
                        </button>
                      )}
                      {ord.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleOrderStatus(ord.id, 'cancelled')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(ord.id)}
                        className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Delete order"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No orders found for this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: MEMBER ENTITLEMENTS */}
      {tab === 'members' && (
        <div className="space-y-5">
          <form
            onSubmit={handleGrantSubmit}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Grant Plan, Add Credits, or Reset Quota
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500">Member Email (or user key)</span>
                <input
                  type="text"
                  value={grantForm.email}
                  onChange={(e) => setGrantForm((f) => ({ ...f, email: e.target.value, key: f.key || e.target.value }))}
                  placeholder="customer@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500">Assign Plan</span>
                <select
                  value={grantForm.planId}
                  onChange={(e) => setGrantForm((f) => ({ ...f, planId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="">Keep current plan</option>
                  {state.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500">Duration (days)</span>
                <input
                  type="number"
                  min={1}
                  value={grantForm.durationDays}
                  onChange={(e) => setGrantForm((f) => ({ ...f, durationDays: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500">Add Credits</span>
                <input
                  type="number"
                  min={0}
                  value={grantForm.addCredits}
                  onChange={(e) => setGrantForm((f) => ({ ...f, addCredits: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500">Add Single HD Unlocks</span>
                <input
                  type="number"
                  min={0}
                  value={grantForm.addSingleUnlocks}
                  onChange={(e) => setGrantForm((f) => ({ ...f, addSingleUnlocks: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="flex items-center gap-2 mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={grantForm.resetQuota}
                  onChange={(e) => setGrantForm((f) => ({ ...f, resetQuota: e.target.checked }))}
                  className="accent-rose-600"
                />
                Reset used download quota
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
            >
              Apply Entitlement
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Credits</th>
                  <th className="py-3 px-4">Expires</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {state.entitlements.map((m) => (
                  <tr key={m.key}>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{m.name || m.email || m.key}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{m.email || m.key}</div>
                    </td>
                    <td className="py-3 px-4 font-medium">{m.planName}</td>
                    <td className="py-3 px-4 font-mono">
                      {m.credits} cr / {m.singleUnlockCredits} unlock
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-500">
                      {m.expiresAt ? new Date(m.expiresAt).toLocaleDateString() : 'No expiry'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const data = await apiAdminGrantEntitlement(token, { key: m.key, resetQuota: true });
                            applyServerState(data);
                            onNotify?.('Member download quota reset.', 'ok');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                      >
                        Reset Quota
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const data = await apiAdminGrantEntitlement(token, { key: m.key, revoke: true });
                            applyServerState(data);
                            onNotify?.('Entitlement revoked.', 'ok');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-2.5 py-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
                {state.entitlements.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No custom member entitlements recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PLAN EDITOR MODAL */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{editingPlan.id ? 'Edit Plan' : 'New Subscription Plan'}</h3>
              <button type="button" onClick={() => setEditingPlan(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Plan Name</span>
                <input
                  required
                  type="text"
                  value={editingPlan.name || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Price ({currency})</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingPlan.price ?? 0}
                  onChange={(e) => setEditingPlan({ ...editingPlan, price: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Billing Interval</span>
                <select
                  value={editingPlan.interval || 'month'}
                  onChange={(e) => setEditingPlan({ ...editingPlan, interval: e.target.value as BillingInterval })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="free">Free</option>
                  <option value="one_time">One-Time</option>
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Downloads / Period (0 = ∞)</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.downloadsPerPeriod ?? 0}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, downloadsPerPeriod: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Quota Period</span>
                <select
                  value={editingPlan.downloadPeriod || 'month'}
                  onChange={(e) => setEditingPlan({ ...editingPlan, downloadPeriod: e.target.value as QuotaPeriod })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Credits Included</span>
                <input
                  type="number"
                  min={0}
                  value={editingPlan.creditsIncluded ?? 0}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, creditsIncluded: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Badge (optional)</span>
                <input
                  type="text"
                  value={editingPlan.badge || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                  placeholder="Most Popular"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Description</span>
                <input
                  type="text"
                  value={editingPlan.description || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Features (one per line)</span>
                <textarea
                  rows={4}
                  value={planFeaturesText}
                  onChange={(e) => setPlanFeaturesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPlan.allowFullQuality !== false}
                  onChange={(e) => setEditingPlan({ ...editingPlan, allowFullQuality: e.target.checked })}
                  className="accent-rose-600"
                />
                Allow Full HD
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.allowHighCompression)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, allowHighCompression: e.target.checked })}
                  className="accent-rose-600"
                />
                Allow High Compression
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingPlan.featured)}
                  onChange={(e) => setEditingPlan({ ...editingPlan, featured: e.target.checked })}
                  className="accent-rose-600"
                />
                Featured highlight
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPlan.active !== false}
                  onChange={(e) => setEditingPlan({ ...editingPlan, active: e.target.checked })}
                  className="accent-rose-600"
                />
                Active &amp; visible
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Save Plan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRODUCT EDITOR MODAL */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{editingProduct.id ? 'Edit Product' : 'New Product'}</h3>
              <button type="button" onClick={() => setEditingProduct(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Product Name</span>
                <input
                  required
                  type="text"
                  value={editingProduct.name || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Type</span>
                <select
                  value={editingProduct.type || 'pack'}
                  onChange={(e) => setEditingProduct({ ...editingProduct, type: e.target.value as ProductType })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="pack">Credit / Bundle Pack</option>
                  <option value="product">Digital / Physical Product</option>
                  <option value="single_unlock">Single-File Unlock</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Category</span>
                <input
                  type="text"
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Price ({currency})</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingProduct.price ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, price: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Compare-at Price</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editingProduct.comparePrice ?? ''}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      comparePrice: e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Bonus Credits</span>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.creditsBonus ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, creditsBonus: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Pro Unlock Days</span>
                <input
                  type="number"
                  min={0}
                  value={editingProduct.unlockDays ?? 0}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, unlockDays: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">SKU</span>
                <input
                  type="text"
                  value={editingProduct.sku || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Stock (-1 = unlimited)</span>
                <input
                  type="number"
                  min={-1}
                  value={editingProduct.stock ?? -1}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Description</span>
                <textarea
                  rows={3}
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.isDigital !== false}
                  onChange={(e) => setEditingProduct({ ...editingProduct, isDigital: e.target.checked })}
                  className="accent-rose-600"
                />
                Digital product
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingProduct.active !== false}
                  onChange={(e) => setEditingProduct({ ...editingProduct, active: e.target.checked })}
                  className="accent-rose-600"
                />
                Active &amp; visible
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
