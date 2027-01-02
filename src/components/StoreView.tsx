import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
  RefreshCw,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  apiCreateOrderCheckout,
  apiFetchMonetizationCatalog,
  apiFetchMyOrders,
  type MonetizationCatalogResponse,
} from '../lib/monetizationApi';
import { DEFAULT_CURRENCIES, formatMoney } from '../data/currencies';
import { PAYMENT_GATEWAYS, getGatewayById } from '../data/paymentGateways';
import { formatPassDisplayLabel, formatPassDurationText } from '../lib/passDuration';
import type {
  AppTab,
  AuthUser,
  EffectiveMemberStatus,
  PaymentMethodId,
  StoreOrder,
} from '../types';

export interface CartItem {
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
}

interface StoreViewProps {
  mode: 'pricing' | 'store';
  user: AuthUser | null;
  token: string | null;
  activeCurrencyCode?: string;
  openCartSignal?: number;
  onCartCountChange?: (count: number) => void;
  presetCartItem?: CartItem | null;
  onConsumePresetCartItem?: () => void;
  onNavigate: (tab: AppTab) => void;
  onRequireLogin?: () => void;
  onEntitlementUpdated?: (m: EffectiveMemberStatus) => void;
}

export const StoreView: React.FC<StoreViewProps> = ({
  mode,
  user,
  token,
  activeCurrencyCode,
  openCartSignal = 0,
  onCartCountChange,
  presetCartItem,
  onConsumePresetCartItem,
  onNavigate,
  onRequireLogin,
  onEntitlementUpdated,
}) => {
  const onEntitlementUpdatedRef = useRef(onEntitlementUpdated);
  const onCartCountChangeRef = useRef(onCartCountChange);
  useEffect(() => {
    onEntitlementUpdatedRef.current = onEntitlementUpdated;
  }, [onEntitlementUpdated]);
  useEffect(() => {
    onCartCountChangeRef.current = onCartCountChange;
  }, [onCartCountChange]);

  const [section, setSection] = useState<'plans' | 'products'>(mode === 'store' ? 'products' : 'plans');
  const [catalog, setCatalog] = useState<MonetizationCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);
  const [myOrders, setMyOrders] = useState<StoreOrder[]>([]);
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('card');

  useEffect(() => {
    setSection(mode === 'store' ? 'products' : 'plans');
  }, [mode]);

  useEffect(() => {
    if (user?.name && !customerName) setCustomerName(user.name);
    if (user?.email && !customerEmail) setCustomerEmail(user.email);
  }, [user, customerName, customerEmail]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetchMonetizationCatalog(token);
      setCatalog(data);
      onEntitlementUpdatedRef.current?.(data.member);
    } catch (err: unknown) {
      setNotice({ text: err instanceof Error ? err.message : 'Failed to load store.', type: 'err' });
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadOrders = useCallback(async () => {
    if (!token) {
      setMyOrders([]);
      return;
    }
    try {
      const res = await apiFetchMyOrders(token);
      setMyOrders(res.orders || []);
    } catch {
      // non-fatal
    }
  }, [token]);

  useEffect(() => {
    void loadCatalog();
    void loadOrders();
  }, [loadCatalog, loadOrders]);

  useEffect(() => {
    if (presetCartItem) {
      setCart((prev) => {
        const exists = prev.find((i) => i.kind === presetCartItem.kind && i.refId === presetCartItem.refId);
        if (exists) {
          return prev.map((i) =>
            i.kind === presetCartItem.kind && i.refId === presetCartItem.refId
              ? { ...i, quantity: i.quantity + presetCartItem.quantity }
              : i
          );
        }
        return [...prev, presetCartItem];
      });
      setCheckoutOpen(true);
      onConsumePresetCartItem?.();
    }
  }, [presetCartItem, onConsumePresetCartItem]);

  useEffect(() => {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    onCartCountChangeRef.current?.(count);
  }, [cart]);

  useEffect(() => {
    if (openCartSignal > 0) {
      setCheckoutOpen(true);
    }
  }, [openCartSignal]);

  const addToCart = (item: CartItem, openImmediately = false) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.kind === item.kind && c.refId === item.refId);
      if (idx >= 0) {
        if (item.kind === 'plan') return prev; // one plan at a time per entry
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, item];
    });
    if (openImmediately) setCheckoutOpen(true);
    else setNotice({ text: `Added "${item.name}" to your cart.`, type: 'ok' });
  };

  const removeFromCart = (kind: CartItem['kind'], refId: string) => {
    setCart((prev) => prev.filter((c) => !(c.kind === kind && c.refId === refId)));
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  const handleSubmitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await apiCreateOrderCheckout(token, {
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim() || undefined,
        notes: notes.trim() || undefined,
        paymentMethod,
        items: cart.map((c) => ({ kind: c.kind, refId: c.refId, quantity: c.quantity })),
      });
      setCart([]);
      setCheckoutOpen(false);
      onEntitlementUpdated?.(res.member);
      setNotice({
        text: res.autoApproved
          ? `Order ${res.order.orderNumber} activated in preview mode! Your access is ready.`
          : `Order ${res.order.orderNumber} placed (${res.order.currencySymbol}${res.order.total.toFixed(2)}). It is pending admin payment verification.`,
        type: 'ok',
      });
      void loadCatalog();
      void loadOrders();
    } catch (err: unknown) {
      setNotice({ text: err instanceof Error ? err.message : 'Checkout failed.', type: 'err' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !catalog) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading plans and store…
      </div>
    );
  }

  const baseCode = catalog.rules.currencyCode || 'USD';
  const currencyList = catalog.currencies && catalog.currencies.length > 0 ? catalog.currencies : DEFAULT_CURRENCIES;
  const displayCode =
    activeCurrencyCode && currencyList.some((c) => c.code === activeCurrencyCode)
      ? activeCurrencyCode
      : baseCode;
  const fmt = (amount: number) => formatMoney(amount, baseCode, displayCode, currencyList);
  const currency = catalog.rules.currencySymbol || '$';
  const isConvertedDisplay = displayCode !== baseCode;
  const activePlans = catalog.plans.filter((p) => p.active);
  const activeProducts = catalog.products.filter((p) => p.active);

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {section === 'plans' ? 'Plans & Subscriptions' : 'Store & Credit Packs'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Upgrade for unlimited Full HD downloads and high-compression optimization, or pick up credit packs and one-time file unlocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs">
            <div className="text-slate-500">
              {catalog.member.effectiveSource === 'product_override'
                ? 'Active Product Subscription Override'
                : 'Current Plan'}
            </div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {catalog.member.planName}
              {catalog.member.limit > 0
                ? ` · ${catalog.member.remaining}/${catalog.member.limit} left/${catalog.member.period}`
                : ' · Unlimited'}
              {catalog.member.credits > 0 ? ` · ${catalog.member.credits} cr` : ''}
            </div>
          </div>

          {catalog.rules.enableCartCheckout && (
            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSection('plans');
            onNavigate('pricing');
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            section === 'plans'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          Subscription Plans
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('products');
            onNavigate('store');
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            section === 'products'
              ? 'bg-rose-600 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Products &amp; Credit Packs
        </button>
      </div>

      {/* PLANS GRID */}
      {section === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {activePlans.map((plan) => {
            const isCurrent = catalog.member.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 p-6 flex flex-col gap-4 ${
                  plan.featured
                    ? 'border-rose-500 shadow-lg ring-1 ring-rose-500/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{plan.name}</h2>
                    {plan.badge && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {plan.price === 0 ? 'Free' : fmt(plan.price)}
                  </span>
                  {plan.price > 0 && (
                    <span className="text-xs text-slate-500">/{plan.interval.replace('_', ' ')}</span>
                  )}
                </div>

                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      {plan.downloadsPerPeriod === 0
                        ? 'Unlimited downloads'
                        : `${plan.downloadsPerPeriod} downloads / ${plan.downloadPeriod}`}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{plan.allowFullQuality ? 'Full Original / HD Quality' : 'Lite low-KB downloads'}</span>
                  </li>
                  {plan.allowHighCompression && (
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>High Compression optimizer</span>
                    </li>
                  )}
                  {plan.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-3">
                  {isCurrent ? (
                    <div className="w-full py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-center text-xs font-semibold">
                      Current Plan
                    </div>
                  ) : plan.price === 0 ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('home')}
                      className="w-full py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Use Free Tools
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        addToCart(
                          { kind: 'plan', refId: plan.id, name: plan.name, unitPrice: plan.price, quantity: 1 },
                          true
                        )
                      }
                      className={`w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        plan.featured
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                      }`}
                    >
                      Choose {plan.name}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PRODUCTS GRID */}
      {section === 'products' && (
        <div className="space-y-6">
          {/* Quick one-time unlocks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {catalog.rules.singleUnlockLabel || 'One-Time HD File Unlock'}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unlock 1 full original-quality download without a monthly subscription.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  addToCart(
                    {
                      kind: 'single_unlock',
                      refId: 'single_unlock',
                      name: catalog.rules.singleUnlockLabel || 'One-Time HD File Unlock',
                      unitPrice: catalog.rules.oneTimeUnlockPrice,
                      quantity: 1,
                    },
                    true
                  )
                }
                className="shrink-0 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
              >
                Buy {fmt(catalog.rules.oneTimeUnlockPrice)}
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  One-Time High Compression Unlock
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unlock ultra-small file size compression for one export.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  addToCart(
                    {
                      kind: 'high_compression_unlock',
                      refId: 'high_compression_unlock',
                      name: 'One-Time High Compression Unlock',
                      unitPrice: catalog.rules.highCompressionPrice,
                      quantity: 1,
                    },
                    true
                  )
                }
                className="shrink-0 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
              >
                Buy {fmt(catalog.rules.highCompressionPrice)}
              </button>
            </div>

            {catalog.rules.singleUnlimitedEnabled !== false && (() => {
              const durText = formatPassDurationText(
                catalog.rules.singleUnlimitedHours ?? 24,
                catalog.rules.singleUnlimitedMinutes ?? 0
              );
              const passName = formatPassDisplayLabel(
                catalog.rules.singleUnlimitedHours ?? 24,
                catalog.rules.singleUnlimitedMinutes ?? 0,
                'HD + Max Compression',
                catalog.rules.singleUnlimitedLabel
              );
              const price = catalog.rules.singleUnlimitedPrice ?? 4.99;
              return (
                <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {passName}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Unlimited Full HD &amp; Max Compression downloads for {durText}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      addToCart(
                        {
                          kind: 'single_unlimited_pass',
                          refId: 'single-unlimited-pass',
                          name: passName,
                          unitPrice: price,
                          quantity: 1,
                        },
                        true
                      )
                    }
                    className="shrink-0 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Buy {fmt(price)}
                  </button>
                </div>
              );
            })()}

            {catalog.rules.hcUnlimitedEnabled !== false && (() => {
              const durText = formatPassDurationText(
                catalog.rules.hcUnlimitedHours ?? 24,
                catalog.rules.hcUnlimitedMinutes ?? 0
              );
              const passName = formatPassDisplayLabel(
                catalog.rules.hcUnlimitedHours ?? 24,
                catalog.rules.hcUnlimitedMinutes ?? 0,
                'High Compression',
                catalog.rules.hcUnlimitedLabel
              );
              const price = catalog.rules.hcUnlimitedPrice ?? 3.49;
              return (
                <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {passName}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      Unlimited ultra-small High Compression exports for {durText}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      addToCart(
                        {
                          kind: 'hc_unlimited_pass',
                          refId: 'hc-unlimited-pass',
                          name: passName,
                          unitPrice: price,
                          quantity: 1,
                        },
                        true
                      )
                    }
                    className="shrink-0 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Buy {fmt(price)}
                  </button>
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeProducts.map((prod) => (
              <div
                key={prod.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-slate-500 uppercase tracking-wide">{prod.category}</div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">{prod.name}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {fmt(prod.price)}
                    </div>
                    {prod.comparePrice && prod.comparePrice > prod.price && (
                      <div className="text-[11px] line-through text-slate-400">
                        {fmt(prod.comparePrice)}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{prod.description}</p>
                <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {prod.creditsBonus > 0 ? `+${prod.creditsBonus} download credits` : ''}
                  {prod.creditsBonus > 0 && prod.unlockDays > 0 ? ' · ' : ''}
                  {prod.unlockDays > 0 ? `${prod.unlockDays} days Pro access` : ''}
                </div>
                {prod.subscriptionOverride?.enabled && (
                  <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/25 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {prod.subscriptionOverride.label}
                      </span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        {fmt(prod.subscriptionOverride.price)}/{prod.subscriptionOverride.interval.replace('_', ' ')}
                      </span>
                    </div>
                    {prod.subscriptionOverride.overrideGlobalPlan && (
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                        {prod.subscriptionOverride.badge || 'Overrides Main Subscription'}
                      </div>
                    )}
                    {prod.subscriptionOverride.features.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {prod.subscriptionOverride.features.slice(0, 4).map((f, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        addToCart(
                          {
                            kind: 'product_subscription',
                            refId: prod.id,
                            name: `${prod.subscriptionOverride!.label} (${prod.subscriptionOverride!.interval})`,
                            unitPrice: prod.subscriptionOverride!.price,
                            quantity: 1,
                          },
                          true
                        )
                      }
                      className="w-full py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer hover:opacity-90"
                    >
                      Subscribe {fmt(prod.subscriptionOverride.price)}/{prod.subscriptionOverride.interval.replace('_', ' ')}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    addToCart({
                      kind: 'product',
                      refId: prod.id,
                      name: prod.name,
                      unitPrice: prod.price,
                      quantity: 1,
                    })
                  }
                  className="mt-auto w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {prod.subscriptionOverride?.enabled
                    ? `Buy Once (${fmt(prod.price)})`
                    : 'Add to Cart'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent orders for signed-in users */}
      {user && myOrders.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Your Recent Orders</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {myOrders.map((ord) => (
              <div key={ord.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold">{ord.orderNumber}</span>
                  <span className="text-slate-500 ml-2">
                    {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold">
                    {ord.currencySymbol}
                    {ord.total.toFixed(2)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 capitalize font-semibold ${
                      ord.status === 'paid'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {ord.status === 'paid' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    {ord.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!user && onRequireLogin && (
        <div className="text-center text-xs text-slate-500">
          Have an account?{' '}
          <button type="button" onClick={onRequireLogin} className="text-rose-600 font-semibold hover:underline cursor-pointer">
            Sign in
          </button>{' '}
          so purchased plans and credits sync across devices.
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Checkout</h3>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="text-slate-500 py-6 text-center">Your cart is empty.</p>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {cart.map((item) => (
                    <div key={`${item.kind}-${item.refId}`} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.quantity} × {fmt(item.unitPrice)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold">
                          {fmt(item.unitPrice * item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.kind, item.refId)}
                          className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="p-3 flex items-center justify-between font-bold bg-slate-50 dark:bg-slate-950">
                    <span>
                      Total {isConvertedDisplay ? `(≈ ${currency}${cartTotal.toFixed(2)} ${baseCode} billed)` : '(verified on server)'}
                    </span>
                    <span className="font-mono">
                      {fmt(cartTotal)}
                    </span>
                  </div>
                </div>

                {catalog.rules.paymentInstructions && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-[11px] text-slate-600 dark:text-slate-400">
                    {catalog.rules.paymentInstructions}
                  </div>
                )}

                {!catalog.rules.instantDemoApproval && (
                  <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-[11px] text-amber-800 dark:text-amber-300">
                    No live card is charged automatically. Submitting creates a <strong>pending order</strong> that the site admin approves and activates after payment verification.
                  </div>
                )}

                <form onSubmit={handleSubmitCheckout} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">Full Name</span>
                      <input
                        required
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Email</span>
                      <input
                        required
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Phone (optional)</span>
                      <input
                        type="text"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </label>
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="font-medium">Payment Gateway (India &amp; International)</span>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethodId)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <optgroup label="Indian Payment Gateways">
                          {PAYMENT_GATEWAYS.filter(
                            (g) =>
                              g.region === 'indian' &&
                              (!catalog.rules.enabledPaymentGateways?.length ||
                                catalog.rules.enabledPaymentGateways.includes(g.id))
                          ).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.currencies})
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="International / Foreign Gateways">
                          {PAYMENT_GATEWAYS.filter(
                            (g) =>
                              g.region === 'international' &&
                              (!catalog.rules.enabledPaymentGateways?.length ||
                                catalog.rules.enabledPaymentGateways.includes(g.id))
                          ).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.currencies})
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Direct Transfer &amp; Cards">
                          {PAYMENT_GATEWAYS.filter(
                            (g) =>
                              g.region === 'direct' &&
                              (!catalog.rules.enabledPaymentGateways?.length ||
                                catalog.rules.enabledPaymentGateways.includes(g.id))
                          ).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.currencies})
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      {(() => {
                        const meta = getGatewayById(paymentMethod);
                        return meta ? (
                          <div className="mt-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-slate-600 dark:text-slate-300">
                              <strong className="text-slate-900 dark:text-slate-100">{meta.name}:</strong>{' '}
                              {meta.description}
                            </span>
                            <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
                              {meta.badge}
                            </span>
                          </div>
                        ) : null;
                      })()}
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="font-medium">Order Notes / Payment Reference (optional)</span>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Transaction ID or special note"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? 'Submitting order…'
                      : catalog.rules.instantDemoApproval
                        ? `Activate Order (${fmt(cartTotal)})`
                        : `Place Order (${fmt(cartTotal)})`}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
