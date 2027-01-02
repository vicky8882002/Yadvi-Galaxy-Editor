import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlaskConical,
  RefreshCw,
  RotateCcw,
  ShoppingCart,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Crown,
  UserCheck,
} from 'lucide-react';
import {
  apiAdminGetSandbox,
  apiAdminResetSandbox,
  apiAdminSandboxCheckout,
  apiAdminSandboxConsumeDownload,
  apiAdminSetSandboxPersona,
  apiAdminUpdateSandboxOrderStatus,
} from '../lib/monetizationApi';
import { optimizeBlobForTier, type DownloadTier } from '../lib/downloadOptimizer';
import { triggerBlobDownload } from '../lib/api';
import { DownloadGateModal } from './DownloadGateModal';
import type {
  EffectiveMemberStatus,
  SandboxPersonaId,
  SandboxStateResponse,
} from '../types';

interface AdminSandboxPanelProps {
  token: string;
  onNotify?: (msg: string, type?: 'ok' | 'err') => void;
}

const PERSONAS: Array<{ id: SandboxPersonaId; label: string; desc: string }> = [
  { id: 'free_guest', label: 'Free Guest', desc: 'Signed-out visitor with free quota' },
  { id: 'free_member', label: 'Free Member', desc: 'Signed-in free starter account' },
  { id: 'limit_reached', label: 'Limit Reached (0 left)', desc: 'Tests 429 limit block & upgrade CTA' },
  { id: 'main_pro', label: 'Main Pro Subscriber', desc: 'Active main subscription plan' },
  { id: 'product_override', label: 'Product Sub Override', desc: 'Product sub overriding main plan' },
];

async function buildSampleImageBlob(label: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1280, 720);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#e11d48');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(160 + i * 200, 360 + (i % 2 === 0 ? -90 : 90), 90, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('SANDBOX TEST EXPORT', 90, 320);
    ctx.font = '28px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(label, 90, 380);
    ctx.fillText(new Date().toLocaleString(), 90, 425);
  }
  return new Promise((resolve) => {
    canvas.toBlob(
      (b) => resolve(b || new Blob(['sandbox test'], { type: 'text/plain' })),
      'image/png'
    );
  });
}

export const AdminSandboxPanel: React.FC<AdminSandboxPanelProps> = ({ token, onNotify }) => {
  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const [sandbox, setSandbox] = useState<SandboxStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);
  const [downloadActually, setDownloadActually] = useState(true);
  const [gateBlob, setGateBlob] = useState<{ blob: Blob; filename: string } | null>(null);
  const [gateOpen, setGateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiAdminGetSandbox(token);
      setSandbox(data);
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Failed to load sandbox.', 'err');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePersona = async (persona: SandboxPersonaId) => {
    setBusy(true);
    try {
      const data = await apiAdminSetSandboxPersona(token, persona);
      setSandbox(data);
      onNotifyRef.current?.(`Sandbox persona switched to ${persona.replace('_', ' ')}.`, 'ok');
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Failed to switch persona.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleSandboxBuy = async (
    kind:
      | 'plan'
      | 'product'
      | 'product_subscription'
      | 'single_unlock'
      | 'single_unlimited_pass'
      | 'multi_file_pack'
      | 'high_compression_unlock'
      | 'hc_unlimited_pass',
    refId: string,
    label: string
  ) => {
    setBusy(true);
    try {
      const res = await apiAdminSandboxCheckout(token, {
        customerName: 'Sandbox Test Customer',
        customerEmail: 'sandbox-customer@example.com',
        paymentMethod: 'card',
        autoApprove,
        items: [{ kind, refId, quantity: 1 }],
      });
      setSandbox(res.sandbox);
      onNotifyRef.current?.(
        autoApprove
          ? `Sandbox activated "${label}" (${res.order.orderNumber}).`
          : `Sandbox placed Pending order ${res.order.orderNumber}. Approve it below to test activation.`,
        'ok'
      );
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Sandbox order failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveSandboxOrder = async (orderId: string, status: 'paid' | 'cancelled') => {
    setBusy(true);
    try {
      const data = await apiAdminUpdateSandboxOrderStatus(token, orderId, status);
      setSandbox(data);
      onNotifyRef.current?.(`Sandbox order marked as ${status}.`, 'ok');
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Failed to update sandbox order.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDownloadGateTest = async () => {
    if (!sandbox) return;
    const blob = await buildSampleImageBlob(`Persona: ${sandbox.persona} · Plan: ${sandbox.member.planName}`);
    setGateBlob({ blob, filename: 'sandbox-sample-product.png' });
    setGateOpen(true);
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      const data = await apiAdminResetSandbox(token);
      setSandbox(data);
      onNotifyRef.current?.('Sandbox reset cleanly. Live store data was not affected.', 'ok');
    } catch (err: unknown) {
      onNotifyRef.current?.(err instanceof Error ? err.message : 'Failed to reset sandbox.', 'err');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !sandbox) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-xs text-slate-500 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        Loading isolated Customer Order Sandbox…
      </div>
    );
  }

  const currency = sandbox.rules.currencySymbol || '$';
  const paidPlans = sandbox.plans.filter((p) => p.active && p.interval !== 'free');
  const activeProducts = sandbox.products.filter((p) => p.active);

  return (
    <div className="space-y-6 text-xs">
      {/* Sandbox Banner */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
            <FlaskConical className="w-4 h-4" />
            Customer Preview &amp; Order Sandbox (Isolated Test Mode)
          </div>
          <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
            Test buying main plans, per-product subscription overrides, one-time unlocks, and customer file downloads just like a real customer. Nothing here touches live orders, real revenue, product stock, or customer quotas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Reload
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Sandbox
          </button>
        </div>
      </div>

      {/* Step 1: Persona Switcher + Live Effective Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-rose-600" />
            1. Simulate Customer Type
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PERSONAS.map((p) => {
              const active = sandbox.persona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handlePersona(p.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{p.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{p.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-500" />
            Effective Customer Access
          </div>
          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Active Plan:</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">{sandbox.member.planName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Source:</span>
              <span
                className={`font-semibold ${
                  sandbox.member.effectiveSource === 'product_override'
                    ? 'text-rose-600 dark:text-rose-400'
                    : sandbox.member.effectiveSource === 'main_plan'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {sandbox.member.effectiveSource === 'product_override'
                  ? 'Product Override'
                  : sandbox.member.effectiveSource === 'main_plan'
                    ? 'Main Subscription'
                    : 'Free Tier'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Downloads Left:</span>
              <span className="font-mono font-semibold">
                {sandbox.member.limit === 0 ? 'Unlimited' : `${sandbox.member.remaining}/${sandbox.member.limit} (${sandbox.member.period})`}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Full HD Allowed:</span>
              <span className={sandbox.member.allowFullQuality ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                {sandbox.member.allowFullQuality ? 'Yes' : 'Locked (402)'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">High Compression:</span>
              <span className={sandbox.member.allowHighCompression ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                {sandbox.member.allowHighCompression ? 'Yes' : 'Locked (402)'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Credits / Unlocks:</span>
              <span className="font-mono">{sandbox.member.credits} cr / {sandbox.member.singleUnlockCredits} unlock</span>
            </div>
          </div>
          {!sandbox.rules.enabled && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-2 text-[11px] text-amber-800 dark:text-amber-300">
              Note: Download Gate is currently <strong>OFF</strong> in Download Rules, so free downloads pass unconditionally until you turn it on.
            </div>
          )}
        </div>
      </div>

      {/* Step 2: Test Download Gate & Actual File Export */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Download className="w-4 h-4 text-rose-600" />
            2. Test Customer Download Gate &amp; File Download
          </h3>
          <p className="text-slate-500">
            Opens the real customer quality picker with a 1280×720 test PNG and runs server quota checks against the sandbox customer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={downloadActually}
              onChange={(e) => setDownloadActually(e.target.checked)}
              className="accent-rose-600"
            />
            Actually save file to disk
          </label>
          <button
            type="button"
            onClick={handleOpenDownloadGateTest}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Open Customer Download Gate
          </button>
        </div>
      </div>

      {/* Step 3: Test Purchasing */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-rose-600" />
            3. Test Customer Purchasing (Server-Priced Sandbox Checkout)
          </h3>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
            <input
              type="checkbox"
              checked={autoApprove}
              onChange={(e) => setAutoApprove(e.target.checked)}
              className="accent-emerald-600"
            />
            Auto-approve order immediately (uncheck to test Pending → Approve)
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {paidPlans.map((plan) => (
            <div key={plan.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-slate-500">Main Plan</div>
                <div className="font-semibold truncate">{plan.name}</div>
                <div className="text-[11px] font-mono text-slate-500">{currency}{plan.price.toFixed(2)}/{plan.interval}</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSandboxBuy('plan', plan.id, plan.name)}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer"
              >
                Test Buy
              </button>
            </div>
          ))}

          {activeProducts.map((prod) => (
            <div key={prod.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wide text-slate-500">Product</div>
                  <div className="font-semibold truncate">{prod.name}</div>
                  <div className="text-[11px] font-mono text-slate-500">{currency}{prod.price.toFixed(2)}</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSandboxBuy('product', prod.id, prod.name)}
                  className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Buy Once
                </button>
              </div>
              {prod.subscriptionOverride?.enabled && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="min-w-0 text-[11px] text-rose-600 dark:text-rose-400 font-medium truncate">
                    Override: {prod.subscriptionOverride.label} ({currency}{prod.subscriptionOverride.price.toFixed(2)}/{prod.subscriptionOverride.interval})
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleSandboxBuy(
                        'product_subscription',
                        prod.id,
                        prod.subscriptionOverride?.label || prod.name
                      )
                    }
                    className="shrink-0 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                  >
                    Test Sub
                  </button>
                </div>
              )}
            </div>
          ))}

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-500">One-Time</div>
              <div className="font-semibold">Single HD Unlock</div>
              <div className="text-[11px] font-mono text-slate-500">{currency}{sandbox.rules.oneTimeUnlockPrice.toFixed(2)}</div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSandboxBuy('single_unlock', 'single_unlock', 'Single HD Unlock')}
              className="shrink-0 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Test Buy
            </button>
          </div>
        </div>
      </div>

      {/* Step 4: Sandbox Orders & Diagnostic Event Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Sandbox Orders ({sandbox.orders.length})
          </h3>
          {sandbox.orders.length === 0 ? (
            <p className="text-slate-500 py-4">No sandbox orders yet. Click Test Buy above to simulate an order.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {sandbox.orders.map((ord) => (
                <div key={ord.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold">{ord.orderNumber} · {ord.currencySymbol}{ord.total.toFixed(2)}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {ord.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApproveSandboxOrder(ord.id, 'paid')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApproveSandboxOrder(ord.id, 'cancelled')}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <span
                        className={`font-semibold capitalize ${
                          ord.status === 'paid' ? 'text-emerald-600' : 'text-slate-500'
                        }`}
                      >
                        {ord.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Sandbox Diagnostic Log ({sandbox.events.length})
          </h3>
          {sandbox.events.length === 0 ? (
            <p className="text-slate-500 py-4">Actions and HTTP responses (200 / 402 / 429 / 400) appear here.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {sandbox.events.map((ev) => (
                <div key={ev.id} className="py-2 flex items-start gap-2">
                  {ev.status === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : ev.status === 'blocked' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[11px]">
                        [{ev.httpCode}] {ev.action}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">{ev.message}</div>
                    {ev.detail && <div className="text-[10px] text-slate-500 truncate">{ev.detail}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Real DownloadGateModal wired strictly to isolated sandbox endpoints */}
      {gateBlob && (
        <DownloadGateModal
          open={gateOpen}
          filename={gateBlob.filename}
          blob={gateBlob.blob}
          rules={sandbox.rules}
          member={sandbox.member}
          token={token}
          consumeFn={async (tok, tier: DownloadTier) => {
            const res = await apiAdminSandboxConsumeDownload(tok || token, tier);
            setSandbox(res.sandbox);
            return {
              allowed: res.allowed,
              reason: res.reason,
              usedCredit: res.usedCredit,
              member: res.member,
            };
          }}
          onClose={() => setGateOpen(false)}
          onProceed={async (tier: DownloadTier, nextMember: EffectiveMemberStatus) => {
            setGateOpen(false);
            const opt = await optimizeBlobForTier(gateBlob.blob, gateBlob.filename, tier, {
              freeMaxKb: sandbox.rules.freeMaxKb,
              freeQualityPercent: sandbox.rules.freeQualityPercent,
            });
            if (downloadActually) {
              triggerBlobDownload(opt.blob, `sandbox_${opt.filename}`);
            }
            onNotifyRef.current?.(
              `Sandbox download succeeded (${tier}): ${Math.round(opt.blob.size / 1024)} KB${
                downloadActually ? ' (saved to disk).' : '.'
              } Remaining: ${nextMember.limit === 0 ? 'Unlimited' : `${nextMember.remaining}/${nextMember.limit}`}.`,
              'ok'
            );
          }}
          onOpenStore={() => {
            setGateOpen(false);
            onNotifyRef.current?.('Sandbox: Customer clicked Upgrade → use Test Buy section above.', 'ok');
          }}
          onBuySingleUnlock={(kind) => {
            setGateOpen(false);
            void handleSandboxBuy(
              kind,
              kind,
              kind === 'single_unlock'
                ? 'Single HD Unlock'
                : kind === 'multi_file_pack'
                  ? 'Multi-File Pack'
                  : 'High Compression Unlock'
            );
          }}
        />
      )}
    </div>
  );
};
