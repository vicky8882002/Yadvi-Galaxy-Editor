import React, { useEffect, useState } from 'react';
import {
  X,
  User,
  Crown,
  ShoppingBag,
  Clock,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  FileText,
} from 'lucide-react';
import type {
  AuthUser,
  EffectiveMemberStatus,
  StoreOrder,
  VaultFile,
} from '../types';
import { apiUpdateMyProfile } from '../lib/api';
import { apiFetchMyOrders } from '../lib/monetizationApi';

export type CustomerAccountTab = 'profile' | 'subscription' | 'orders' | 'wallet';

interface CustomerAccountModalProps {
  open: boolean;
  initialTab?: CustomerAccountTab;
  user: AuthUser;
  token: string;
  memberStatus: EffectiveMemberStatus | null;
  vaultFiles: VaultFile[];
  onClose: () => void;
  onUserUpdated: (updated: AuthUser) => void;
  onOpenPricing: () => void;
  onOpenStore: () => void;
  onOpenWallet: () => void;
  onLogout: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRemaining(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Expiring soon';
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  if (days >= 1) return `${days}d left`;
  const hours = Math.max(1, Math.floor(ms / (60 * 60 * 1000)));
  return `${hours}h left`;
}

function statusBadgeClass(status: StoreOrder['status']): string {
  switch (status) {
    case 'paid':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800';
    case 'pending':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800';
    case 'cancelled':
    case 'refunded':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export const CustomerAccountModal: React.FC<CustomerAccountModalProps> = ({
  open,
  initialTab = 'profile',
  user,
  token,
  memberStatus,
  vaultFiles,
  onClose,
  onUserUpdated,
  onOpenPricing,
  onOpenStore,
  onOpenWallet,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<CustomerAccountTab>(initialTab);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: user.name || '',
    phone: user.phone || '',
    company: user.company || '',
    jobTitle: user.jobTitle || '',
    website: user.website || '',
    taxId: user.taxId || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    country: user.country || '',
    postalCode: user.postalCode || '',
    bio: user.bio || '',
  });

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setFormData({
      name: user.name || '',
      phone: user.phone || '',
      company: user.company || '',
      jobTitle: user.jobTitle || '',
      website: user.website || '',
      taxId: user.taxId || '',
      address: user.address || '',
      city: user.city || '',
      state: user.state || '',
      country: user.country || '',
      postalCode: user.postalCode || '',
      bio: user.bio || '',
    });
    setSaveMessage(null);
  }, [open, user]);

  useEffect(() => {
    if (!open || activeTab !== 'orders' || !token) return;
    let cancelled = false;
    setOrdersLoading(true);
    setOrdersError(null);
    apiFetchMyOrders(token)
      .then((res) => {
        if (!cancelled) setOrders(Array.isArray(res.orders) ? res.orders : []);
      })
      .catch((err) => {
        if (!cancelled) {
          setOrdersError(err instanceof Error ? err.message : 'Could not load orders.');
        }
      })
      .finally(() => {
        if (!cancelled) setOrdersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, token]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const updated = await apiUpdateMyProfile(token, {
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        company: formData.company.trim(),
        jobTitle: formData.jobTitle.trim(),
        website: formData.website.trim(),
        taxId: formData.taxId.trim(),
        address: formData.address.trim(),
        city: formData.city.trim(),
        state: formData.state.trim(),
        country: formData.country.trim(),
        postalCode: formData.postalCode.trim(),
        bio: formData.bio.trim(),
      });
      onUserUpdated(updated);
      setSaveMessage({ type: 'ok', text: 'Profile details saved to your account.' });
    } catch (err) {
      setSaveMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save profile details.',
      });
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: CustomerAccountTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'subscription', label: 'Plan & Quota', icon: Crown },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'wallet', label: `Wallet (${vaultFiles.length})`, icon: Clock },
  ];

  const isPremium = Boolean(memberStatus?.isPremium);
  const quotaLimit = memberStatus?.limit ?? 0;
  const quotaUsed = memberStatus?.used ?? 0;
  const quotaRemaining = memberStatus?.remaining ?? Math.max(0, quotaLimit - quotaUsed);
  const quotaPct = quotaLimit > 0 ? Math.min(100, Math.round((quotaUsed / quotaLimit) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="My Account"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-base font-bold text-white shadow-sm">
              {(user.name.trim()[0] || 'U').toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                  {user.name}
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                    user.role === 'admin'
                      ? 'bg-slate-900 text-white dark:bg-rose-600'
                      : isPremium
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {user.role === 'admin' ? (
                    <>
                      <ShieldCheck className="h-3 w-3" />
                      Admin
                    </>
                  ) : isPremium ? (
                    <>
                      <Crown className="h-3 w-3" />
                      {memberStatus?.planName || 'Pro'}
                    </>
                  ) : (
                    'Free Member'
                  )}
                </span>
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-500/60 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        {/* Tab Strip */}
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-rose-600'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {saveMessage && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    saveMessage.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  {saveMessage.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{saveMessage.text}</span>
                </div>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Full Name
                  </span>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email Address
                  </span>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Phone Number
                  </span>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+1 555 000 0000"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Company / Organization
                  </span>
                  <input
                    type="text"
                    value={formData.company}
                    onChange={(e) => setFormData((p) => ({ ...p, company: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Job Title
                  </span>
                  <input
                    type="text"
                    value={formData.jobTitle}
                    onChange={(e) => setFormData((p) => ({ ...p, jobTitle: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Website
                  </span>
                  <input
                    type="url"
                    value={formData.website}
                    onChange={(e) => setFormData((p) => ({ ...p, website: e.target.value }))}
                    placeholder="https://example.com"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Street Address
                  </span>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData((p) => ({ ...p, address: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    City
                  </span>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData((p) => ({ ...p, city: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    State / Province
                  </span>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData((p) => ({ ...p, state: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Country
                  </span>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => setFormData((p) => ({ ...p, country: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Postal Code / Tax ID
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={formData.postalCode}
                      onChange={(e) => setFormData((p) => ({ ...p, postalCode: e.target.value }))}
                      placeholder="Postal"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={formData.taxId}
                      onChange={(e) => setFormData((p) => ({ ...p, taxId: e.target.value }))}
                      placeholder="Tax / VAT"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Short Bio / Billing Note
                  </span>
                  <textarea
                    rows={2}
                    value={formData.bio}
                    onChange={(e) => setFormData((p) => ({ ...p, bio: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Member since {new Date(user.createdAt).toLocaleDateString()}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'subscription' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Current Plan
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-slate-100">
                      <Crown className={`h-5 w-5 ${isPremium ? 'text-amber-500' : 'text-slate-400'}`} />
                      {memberStatus?.planName || 'Free Plan'}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {memberStatus?.expiresAt
                        ? `Active until ${new Date(memberStatus.expiresAt).toLocaleDateString()}`
                        : isPremium
                          ? 'Active subscription'
                          : 'Free account with 30-day saved file wallet.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPricing();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isPremium ? 'Manage / Change Plan' : 'View Pro Plans'}
                  </button>
                </div>

                {quotaLimit > 0 && (
                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Downloads Used ({quotaUsed} / {quotaLimit})
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {quotaRemaining} left
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full transition-all ${
                          quotaRemaining === 0 ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Full HD Downloads
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {memberStatus?.allowFullQuality ? 'Unlocked' : 'Locked / Pay-per-file'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    High Compression
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {memberStatus?.allowHighCompression ? 'Unlocked' : 'Locked / Pay-per-file'}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Extra Unlock Credits
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {(memberStatus?.credits ?? 0) + (memberStatus?.singleUnlockCredits ?? 0)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-4">
              {ordersLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading your orders...
                </div>
              ) : ordersError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                  {ordersError}
                </div>
              ) : orders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                  <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
                  <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">
                    No orders yet
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    When you purchase a subscription, credit pack, or store product, it will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStore();
                    }}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-rose-600 cursor-pointer"
                  >
                    Browse Store
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            Order #{order.orderNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {new Date(order.createdAt).toLocaleString()} · {order.paymentMethod}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(
                              order.status
                            )}`}
                          >
                            {order.status}
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {order.currencySymbol}
                            {order.total.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      {order.items.length > 0 && (
                        <ul className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                          {order.items.map((item, idx) => (
                            <li key={`${order.id}-${idx}`} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {item.name} × {item.quantity}
                              </span>
                              <span className="shrink-0 font-mono text-[11px]">
                                {order.currencySymbol}
                                {(item.unitPrice * item.quantity).toFixed(2)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'wallet' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    30-Day Saved Files
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Files you export while signed in are preserved here for 30 days.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWallet();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-rose-600 cursor-pointer"
                >
                  Open Full Wallet
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {vaultFiles.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
                  <FileText className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No saved files in your wallet yet. Export any document to save it for 30 days.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {vaultFiles.slice(0, 12).map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {f.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {f.tool} · {formatBytes(f.size)} · {formatRemaining(f.remainingMs)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenWallet();
                        }}
                        className="shrink-0 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                      >
                        View
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/90">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
          >
            Log out
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
          >
            Stay on Current Page
          </button>
        </div>
      </div>
    </div>
  );
};
