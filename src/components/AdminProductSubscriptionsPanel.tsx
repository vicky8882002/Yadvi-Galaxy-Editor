import React, { useState } from 'react';
import {
  Crown,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import {
  apiAdminSaveProductSubscriptionOverride,
  type AdminEcommerceStateResponse,
} from '../lib/monetizationApi';
import type {
  BillingInterval,
  ProductSubscriptionOverride,
  QuotaPeriod,
  StoreProduct,
} from '../types';

interface AdminProductSubscriptionsPanelProps {
  token: string;
  products: StoreProduct[];
  currencySymbol: string;
  onStateUpdated: (next: AdminEcommerceStateResponse) => void;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

function defaultOverrideForProduct(prod: StoreProduct): ProductSubscriptionOverride {
  return {
    enabled: true,
    label: `${prod.name} Pass`,
    price: prod.price > 0 ? prod.price : 9.99,
    interval: 'month',
    trialDays: 0,
    downloadsPerPeriod: 0,
    downloadPeriod: 'month',
    allowFullQuality: true,
    allowHighCompression: true,
    overrideGlobalPlan: true,
    features: [
      `Dedicated subscription for ${prod.name}`,
      'Overrides main site subscription',
      'Full original HD downloads',
    ],
    badge: 'Overrides Main Plan',
    updatedAt: Date.now(),
  };
}

export const AdminProductSubscriptionsPanel: React.FC<AdminProductSubscriptionsPanelProps> = ({
  token,
  products,
  currencySymbol,
  onStateUpdated,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [draft, setDraft] = useState<ProductSubscriptionOverride | null>(null);
  const [featuresText, setFeaturesText] = useState('');

  const openEditor = (prod: StoreProduct) => {
    const base = prod.subscriptionOverride
      ? { ...prod.subscriptionOverride }
      : defaultOverrideForProduct(prod);
    setEditingProduct(prod);
    setDraft(base);
    setFeaturesText((base.features || []).join('\n'));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !draft) return;
    setBusyId(editingProduct.id);
    try {
      const features = featuresText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const next = await apiAdminSaveProductSubscriptionOverride(token, editingProduct.id, {
        ...draft,
        features,
      });
      onStateUpdated(next);
      setEditingProduct(null);
      setDraft(null);
      onNotify?.(`Saved subscription override for "${editingProduct.name}".`, 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to save override.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickToggle = async (prod: StoreProduct) => {
    setBusyId(prod.id);
    try {
      const base = prod.subscriptionOverride
        ? { ...prod.subscriptionOverride, enabled: !prod.subscriptionOverride.enabled }
        : defaultOverrideForProduct(prod);
      const next = await apiAdminSaveProductSubscriptionOverride(token, prod.id, base);
      onStateUpdated(next);
      onNotify?.(
        base.enabled
          ? `Product subscription override enabled for "${prod.name}".`
          : `Product subscription override paused for "${prod.name}".`,
        'ok'
      );
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to toggle override.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const handleClear = async (prod: StoreProduct) => {
    setBusyId(prod.id);
    try {
      const next = await apiAdminSaveProductSubscriptionOverride(token, prod.id, { clear: true });
      onStateUpdated(next);
      onNotify?.(`Removed override — "${prod.name}" now uses the main subscription.`, 'ok');
    } catch (err: unknown) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to remove override.', 'err');
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = products.filter((p) => p.subscriptionOverride?.enabled).length;

  return (
    <div className="space-y-5 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-base font-semibold flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Crown className="w-4 h-4 text-rose-600" />
            Per-Product Subscription Overrides
          </h2>
          <p className="text-slate-500 leading-relaxed">
            Give any single product its own subscription plan (weekly, monthly, yearly, or one-time). When enabled, it{' '}
            <strong className="text-slate-700 dark:text-slate-300">overrides the main site subscription</strong>{' '}
            for that product&rsquo;s price, download limit, and HD / High Compression access.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-right">
          <div className="text-[11px] text-slate-500">Active Overrides</div>
          <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeCount} / {products.length}
          </div>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-slate-500">
          No products found. Add a product under <strong>Shop Products</strong> first, then configure its subscription override here.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {products.map((prod) => {
            const ov = prod.subscriptionOverride;
            const enabled = Boolean(ov?.enabled);
            const busy = busyId === prod.id;
            return (
              <div
                key={prod.id}
                className={`rounded-xl border bg-white dark:bg-slate-900 p-5 flex flex-col gap-3 ${
                  enabled ? 'border-rose-400 dark:border-rose-700' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-500">{prod.category} · One-time {currencySymbol}{prod.price.toFixed(2)}</div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">{prod.name}</h3>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleQuickToggle(prod)}
                    className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] cursor-pointer border transition-colors ${
                      enabled
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {enabled ? 'Override Active' : 'Using Main Plan'}
                  </button>
                </div>

                {ov ? (
                  <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{ov.label}</span>
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        {currencySymbol}
                        {ov.price.toFixed(2)}/{ov.interval.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Quota: {ov.downloadsPerPeriod === 0 ? 'Unlimited' : `${ov.downloadsPerPeriod}/${ov.downloadPeriod}`}
                      {' · '}HD: {ov.allowFullQuality ? 'Yes' : 'No'}
                      {' · '}High Comp: {ov.allowHighCompression ? 'Yes' : 'No'}
                      {ov.trialDays > 0 ? ` · ${ov.trialDays}d trial` : ''}
                    </div>
                    {ov.overrideGlobalPlan && (
                      <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Overrides main global subscription when purchased
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-3 text-[11px] text-slate-500 flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 shrink-0" />
                    No product-specific subscription yet. Customers follow the main subscription plans.
                  </div>
                )}

                <div className="mt-auto pt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEditor(prod)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {ov ? 'Edit Override' : 'Create Override'}
                  </button>
                  {ov && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleClear(prod)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Reset to Main Plan
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Override Editor Modal */}
      {editingProduct && draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Subscription Override
                </h3>
                <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <span>{editingProduct.name}</span>
                  <ArrowRight className="w-3 h-3" />
                  <span>Overrides Main Subscription</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setDraft(null);
                }}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center gap-2 col-span-2 font-semibold cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                  className="accent-rose-600"
                />
                Enable this product subscription override
              </label>

              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Subscription Label</span>
                <input
                  required
                  type="text"
                  value={draft.label}
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Price ({currencySymbol})</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Billing Interval</span>
                <select
                  value={draft.interval}
                  onChange={(e) => setDraft({ ...draft, interval: e.target.value as BillingInterval })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                  <option value="one_time">One-Time</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Downloads / Period (0 = ∞)</span>
                <input
                  type="number"
                  min={0}
                  value={draft.downloadsPerPeriod}
                  onChange={(e) =>
                    setDraft({ ...draft, downloadsPerPeriod: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Quota Period</span>
                <select
                  value={draft.downloadPeriod}
                  onChange={(e) => setDraft({ ...draft, downloadPeriod: e.target.value as QuotaPeriod })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Trial Days (0 = none)</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={draft.trialDays}
                  onChange={(e) => setDraft({ ...draft, trialDays: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-medium">Badge</span>
                <input
                  type="text"
                  value={draft.badge}
                  onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
                  placeholder="Overrides Main Plan"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="block space-y-1 col-span-2">
                <span className="font-medium">Features (one per line)</span>
                <textarea
                  rows={3}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowFullQuality}
                  onChange={(e) => setDraft({ ...draft, allowFullQuality: e.target.checked })}
                  className="accent-rose-600"
                />
                Allow Full HD
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowHighCompression}
                  onChange={(e) => setDraft({ ...draft, allowHighCompression: e.target.checked })}
                  className="accent-rose-600"
                />
                Allow High Compression
              </label>
              <label className="flex items-center gap-2 col-span-2 cursor-pointer font-medium text-emerald-700 dark:text-emerald-400">
                <input
                  type="checkbox"
                  checked={draft.overrideGlobalPlan}
                  onChange={(e) => setDraft({ ...draft, overrideGlobalPlan: e.target.checked })}
                  className="accent-emerald-600"
                />
                Override main global subscription (quota &amp; quality take priority)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setDraft(null);
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === editingProduct.id}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                Save Override
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
