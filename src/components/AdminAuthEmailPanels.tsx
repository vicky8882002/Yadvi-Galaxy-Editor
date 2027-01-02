import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  KeyRound,
  LayoutGrid,
  Loader2,
  Mail,
  Monitor,
  Palette,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  EMAIL_LAYOUT_PRESETS,
  EMAIL_PROVIDER_META,
  OAUTH_PROVIDER_META,
} from '../data/defaultAuthEmailConfig';
import {
  LOGIN_DESIGNS,
  LOGIN_DESIGN_CATEGORIES,
  getLoginDesignById,
} from '../data/loginDesigns';
import {
  apiAdminClearOutbox,
  apiAdminGetAuthEmail,
  apiAdminSaveAuthMethods,
  apiAdminSaveEmailSettings,
  apiAdminSaveEmailTemplates,
  apiAdminSendTestEmail,
} from '../lib/adminApi';
import { buildClientEmailPreviewHtml } from '../lib/emailPreview';
import type {
  AdminProviderStatusItem,
  AuthMethodsConfig,
  EmailOutboxEntry,
  EmailProviderId,
  EmailSettingsConfig,
  EmailTemplateId,
  EmailTemplatesMap,
  LoginDesignCategory,
  LoginDesignSpec,
  PublicAuthConfig,
} from '../types';
import { LoginDesignPage, LoginDesignThumb } from './LoginDesignPage';

export type AuthEmailPanelMode =
  | 'auth-methods'
  | 'email-providers'
  | 'email-designer'
  | 'login-designs';

interface AdminAuthEmailPanelsProps {
  mode: AuthEmailPanelMode;
  token: string;
  brandName: string;
  logoUrl?: string;
  adminEmail?: string;
  onPublicAuthUpdated?: (cfg: PublicAuthConfig) => void;
  onNotify: (text: string, type?: 'ok' | 'err') => void;
}

const TEMPLATE_KEYS: EmailTemplateId[] = [
  'signin_code',
  'signup_welcome',
  'forgot_password',
  'password_changed',
];

export function AdminAuthEmailPanels({
  mode,
  token,
  brandName,
  logoUrl,
  adminEmail,
  onPublicAuthUpdated,
  onNotify,
}: AdminAuthEmailPanelsProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [authMethods, setAuthMethods] = useState<AuthMethodsConfig | null>(null);
  const [oauthStatuses, setOauthStatuses] = useState<AdminProviderStatusItem[]>([]);
  const [emailSettings, setEmailSettings] = useState<EmailSettingsConfig | null>(null);
  const [emailStatuses, setEmailStatuses] = useState<AdminProviderStatusItem[]>([]);
  const [templates, setTemplates] = useState<EmailTemplatesMap | null>(null);
  const [outbox, setOutbox] = useState<EmailOutboxEntry[]>([]);
  const [callbackUrl, setCallbackUrl] = useState('');

  // Email test & outbox preview
  const [testTo, setTestTo] = useState(adminEmail || '');
  const [testBusy, setTestBusy] = useState(false);
  const [selectedOutbox, setSelectedOutbox] = useState<EmailOutboxEntry | null>(null);

  // Email Designer controls
  const [activeTplId, setActiveTplId] = useState<EmailTemplateId>('signin_code');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');

  // 200 Login Designs gallery
  const [designSearch, setDesignSearch] = useState('');
  const [designCat, setDesignCat] = useState<'All' | LoginDesignCategory>('All');
  const [designPage, setDesignPage] = useState(1);
  const [previewDesign, setPreviewDesign] = useState<LoginDesignSpec | null>(null);
  const [copiedText, setCopiedText] = useState('');

  const pageSize = 24;

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await apiAdminGetAuthEmail(token);
      setAuthMethods(data.authMethods);
      setOauthStatuses(data.oauthStatuses);
      setEmailSettings(data.emailSettings);
      setEmailStatuses(data.emailProviderStatuses);
      setTemplates(data.emailTemplates);
      setOutbox(data.outbox);
      setCallbackUrl(data.callbackUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load auth & email settings.', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const copyToClipboard = (val: string, label: string) => {
    navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopiedText(label);
    onNotify(`Copied ${label}.`);
    window.setTimeout(() => setCopiedText(''), 1800);
  };

  const filteredDesigns = useMemo(() => {
    const q = designSearch.trim().toLowerCase();
    return LOGIN_DESIGNS.filter((d) => {
      if (designCat !== 'All' && d.category !== designCat) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        String(d.index).includes(q) ||
        `#${d.index}` === q
      );
    });
  }, [designSearch, designCat]);

  const totalPages = Math.max(1, Math.ceil(filteredDesigns.length / pageSize));
  const pagedDesigns = filteredDesigns.slice((designPage - 1) * pageSize, designPage * pageSize);

  if (loading || !authMethods || !emailSettings || !templates) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-rose-600" />
        <span className="text-sm text-slate-600 dark:text-slate-400">Loading settings...</span>
      </div>
    );
  }

  const saveAuthMethods = async (nextMethods: AuthMethodsConfig, successMsg = 'Sign-in settings saved.') => {
    setSaving(true);
    try {
      const res = await apiAdminSaveAuthMethods(token, nextMethods);
      setAuthMethods(res.authMethods);
      onPublicAuthUpdated?.(res.publicAuthConfig);
      onNotify(successMsg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save sign-in settings.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const saveEmailSettings = async () => {
    setSaving(true);
    try {
      const res = await apiAdminSaveEmailSettings(token, emailSettings);
      setEmailSettings(res.emailSettings);
      onNotify('Email provider settings saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save email settings.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const saveTemplates = async () => {
    setSaving(true);
    try {
      const res = await apiAdminSaveEmailTemplates(token, templates);
      setTemplates(res.emailTemplates);
      onNotify('Email templates saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save email templates.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const sendTestEmail = async (tplId: EmailTemplateId, useDraftTemplate = false) => {
    if (!testTo.trim()) {
      onNotify('Enter a recipient email address first.', 'err');
      return;
    }
    setTestBusy(true);
    try {
      const res = await apiAdminSendTestEmail(token, {
        to: testTo.trim(),
        templateId: tplId,
        template: useDraftTemplate ? templates[tplId] : undefined,
      });
      setOutbox((prev) => [res.entry, ...prev].slice(0, 40));
      setSelectedOutbox(res.entry);
      if (res.entry.status === 'failed') {
        onNotify(res.entry.error || 'Email delivery failed.', 'err');
      } else if (res.entry.status === 'captured') {
        onNotify('Test email captured in the Preview Outbox below.');
      } else {
        onNotify(`Test email sent to ${res.entry.to}.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Test email failed.', 'err');
    } finally {
      setTestBusy(false);
    }
  };

  // ==================== TAB 1: SIGN-IN METHODS ====================
  if (mode === 'auth-methods') {
    const isLocalOrigin = (url: string) => {
      try {
        const { hostname } = new URL(url);
        return (
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          hostname === '0.0.0.0' ||
          hostname === '[::1]' ||
          hostname === '::1'
        );
      } catch {
        return true;
      }
    };
    const browserOrigin =
      typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : '';
    const devCallback =
      callbackUrl && !(isLocalOrigin(callbackUrl) && browserOrigin && !isLocalOrigin(browserOrigin))
        ? callbackUrl
        : browserOrigin
          ? `${browserOrigin}/auth/callback`
          : callbackUrl;
    return (
      <div className="space-y-6">
        {/* Core toggles */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Core Sign-In &amp; Account Controls
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Turn sign-in methods on or off immediately across the login page and sign-in modal.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveAuthMethods(authMethods)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              Save Sign-In Rules
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: 'emailPasswordEnabled',
                  title: 'Email & Password Sign-In',
                  desc: 'Allow existing users to sign in with email and scrypt-hashed password.',
                },
                {
                  key: 'registrationEnabled',
                  title: 'New Account Registration',
                  desc: 'Allow visitors to create new accounts via Sign Up, OTP, or OAuth.',
                },
                {
                  key: 'forgotPasswordEnabled',
                  title: 'Forgot / Reset Password',
                  desc: 'Enable self-service password reset links via the configured email provider.',
                },
                {
                  key: 'magicLinkOtpEnabled',
                  title: 'Email 6-Digit Code (Passwordless)',
                  desc: 'Let users sign in using a single-use verification code emailed to them.',
                },
              ] as const
            ).map((item) => {
              const checked = authMethods[item.key];
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.desc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setAuthMethods((prev) =>
                        prev ? { ...prev, [item.key]: e.target.checked } : prev
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-rose-600"
                  />
                </label>
              );
            })}
          </div>

          <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Email Code Expiry (minutes)
              </span>
              <input
                type="number"
                min={5}
                max={60}
                value={authMethods.otpExpiryMinutes}
                onChange={(e) =>
                  setAuthMethods((p) =>
                    p ? { ...p, otpExpiryMinutes: Number(e.target.value) || 15 } : p
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Password Reset Link Expiry (minutes)
              </span>
              <input
                type="number"
                min={10}
                max={120}
                value={authMethods.resetExpiryMinutes}
                onChange={(e) =>
                  setAuthMethods((p) =>
                    p ? { ...p, resetExpiryMinutes: Number(e.target.value) || 30 } : p
                  )
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          </div>
        </section>

        {/* Callback URL notice */}
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
          <div className="flex items-start gap-2.5">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="font-semibold text-indigo-950 dark:text-indigo-200">
                OAuth Redirect / Callback URL (register in each provider console)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <code className="break-all rounded-md bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                  {devCallback}
                </code>
                <button
                  type="button"
                  onClick={() => copyToClipboard(devCallback, 'Callback URL')}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
                >
                  {copiedText === 'Callback URL' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  Copy
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-indigo-900/85 dark:text-indigo-300/85">
                For security, there are no Client ID or Client Secret input boxes in this browser screen. Add them on the server instead using the exact variable names below, then restart the app:
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-indigo-900/85 dark:text-indigo-300/85">
                <li>
                  <strong>AI Studio:</strong> open <strong>Settings &gt; Secrets</strong> and add the variables.
                </li>
                <li>
                  <strong>DirectAdmin / Docker / VPS:</strong> add them to your server <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[10px] dark:bg-slate-900/80">.env</code> file or hosting Environment Variables panel, then restart Node.js.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* All 10 OAuth Providers */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Social &amp; Enterprise OAuth Sign-In (10 Providers)
            </h2>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Status
            </button>
          </div>
          <div className="mb-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <div className="font-bold flex items-center justify-between">
              <span>Google / OAuth Redirect URI Configuration</span>
              <button
                type="button"
                onClick={() => copyToClipboard(devCallback, 'redirect-uri')}
                className="inline-flex items-center gap-1 rounded bg-amber-200/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-300 dark:bg-amber-900/60 dark:text-amber-200 cursor-pointer"
              >
                {copiedText === 'redirect-uri' ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                Copy Redirect URI
              </button>
            </div>
            <p className="leading-relaxed">
              To resolve <code className="font-mono bg-amber-100 dark:bg-amber-900/40 px-1 py-0.5 rounded">redirect_uri_mismatch</code> errors when signing in with Google or social providers, add your exact callback URL (<code className="font-mono font-semibold">{devCallback}</code>) to the <strong>Authorized redirect URIs</strong> list in your <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="underline font-semibold">Google Cloud Console Credentials</a>.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {OAUTH_PROVIDER_META.map((meta) => {
              const toggle = authMethods.oauthProviders.find((p) => p.id === meta.id);
              const status = oauthStatuses.find((s) => s.id === meta.id);
              if (!toggle) return null;
              const idConfigured = Boolean(
                status?.envVars?.find((v) => v.name === meta.clientIdEnv)?.configured
              );
              const secretConfigured = Boolean(
                status?.envVars?.find((v) => v.name === meta.clientSecretEnv)?.configured
              );
              const envSnippet = `${meta.clientIdEnv}=\n${meta.clientSecretEnv}=`;
              return (
                <div
                  key={meta.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {meta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          status?.configured
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {status?.configured ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Configured
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3 w-3" /> Needs Secrets
                          </>
                        )}
                      </span>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={toggle.enabled}
                        onChange={(e) =>
                          setAuthMethods((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  oauthProviders: prev.oauthProviders.map((p) =>
                                    p.id === meta.id ? { ...p, enabled: e.target.checked } : p
                                  ),
                                }
                              : prev
                          )
                        }
                        className="h-4 w-4 accent-rose-600"
                      />
                      {toggle.enabled ? 'On' : 'Off'}
                    </label>
                  </div>

                  {/* Server Environment Variables (read-only status + copy) */}
                  <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                    {[
                      { name: meta.clientIdEnv, ok: idConfigured },
                      { name: meta.clientSecretEnv, ok: secretConfigured },
                    ].map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              item.ok ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          <code className="truncate font-mono text-[10px] text-slate-700 dark:text-slate-300">
                            {item.name}
                          </code>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`text-[10px] font-medium ${
                              item.ok
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {item.ok ? 'Set' : 'Missing'}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(item.name, item.name)}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            title={`Copy ${item.name}`}
                          >
                            {copiedText === item.name ? (
                              <Check className="h-2.5 w-2.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-2.5 w-2.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={toggle.buttonText}
                      onChange={(e) =>
                        setAuthMethods((prev) =>
                          prev
                            ? {
                                ...prev,
                                oauthProviders: prev.oauthProviders.map((p) =>
                                  p.id === meta.id ? { ...p, buttonText: e.target.value } : p
                                ),
                              }
                            : prev
                        )
                      }
                      className="min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      placeholder="Button label"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(envSnippet, `${meta.id}-env`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {copiedText === `${meta.id}-env` ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      .env
                    </button>
                    <a
                      href={meta.setupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Console <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ==================== TAB 2: EMAIL PROVIDERS ====================
  if (mode === 'email-providers') {
    const activeMeta =
      EMAIL_PROVIDER_META.find((p) => p.id === emailSettings.activeProvider) ||
      EMAIL_PROVIDER_META[0];
    const activeStatus = emailStatuses.find((s) => s.id === activeMeta.id);

    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Email Delivery Provider (SMTP &amp; REST APIs)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select any SMTP or API provider to deliver Sign-In codes, Sign-Up welcome, and Forgot Password emails.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveEmailSettings()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              Save Provider Settings
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {EMAIL_PROVIDER_META.map((meta) => {
              const selected = emailSettings.activeProvider === meta.id;
              const status = emailStatuses.find((s) => s.id === meta.id);
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() =>
                    setEmailSettings((prev) =>
                      prev
                        ? {
                            ...prev,
                            activeProvider: meta.id as EmailProviderId,
                            smtpHost: meta.defaultHost ?? prev.smtpHost,
                            smtpPort: meta.defaultPort ?? prev.smtpPort,
                            smtpSecure: meta.defaultSecure ?? prev.smtpSecure,
                          }
                        : prev
                    )
                  }
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500 dark:bg-rose-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {meta.label}
                    </span>
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {meta.kind}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {meta.description}
                  </p>
                  <span
                    className={`mt-1 text-[10px] font-semibold ${
                      status?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {meta.kind === 'preview'
                      ? 'Ready (no secrets required)'
                      : status?.configured
                        ? 'All secrets configured'
                        : 'Add secrets in Settings > Secrets'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Non-secret sender & server details */}
          <div className="mt-5 grid gap-3 border-t border-slate-200 pt-5 sm:grid-cols-3 dark:border-slate-800">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Sender Name</span>
              <input
                type="text"
                value={emailSettings.fromName}
                onChange={(e) => setEmailSettings((p) => (p ? { ...p, fromName: e.target.value } : p))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">From Email</span>
              <input
                type="email"
                value={emailSettings.fromEmail}
                onChange={(e) => setEmailSettings((p) => (p ? { ...p, fromEmail: e.target.value } : p))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Reply-To Email</span>
              <input
                type="email"
                value={emailSettings.replyTo}
                onChange={(e) => setEmailSettings((p) => (p ? { ...p, replyTo: e.target.value } : p))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>

            {activeMeta.kind === 'smtp' && (
              <>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">SMTP Host</span>
                  <input
                    type="text"
                    value={emailSettings.smtpHost}
                    onChange={(e) => setEmailSettings((p) => (p ? { ...p, smtpHost: e.target.value } : p))}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">SMTP Port</span>
                  <input
                    type="number"
                    value={emailSettings.smtpPort}
                    onChange={(e) => setEmailSettings((p) => (p ? { ...p, smtpPort: Number(e.target.value) || 587 } : p))}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={emailSettings.smtpSecure}
                    onChange={(e) => setEmailSettings((p) => (p ? { ...p, smtpSecure: e.target.checked } : p))}
                    className="h-4 w-4 accent-rose-600"
                  />
                  Use direct SSL/TLS (port 465)
                </label>
              </>
            )}

            {activeMeta.id === 'mailgun' && (
              <>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Mailgun Domain</span>
                  <input
                    type="text"
                    value={emailSettings.mailgunDomain}
                    onChange={(e) => setEmailSettings((p) => (p ? { ...p, mailgunDomain: e.target.value } : p))}
                    placeholder="mg.yourdomain.com"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Mailgun Region</span>
                  <select
                    value={emailSettings.mailgunRegion}
                    onChange={(e) =>
                      setEmailSettings((p) =>
                        p ? { ...p, mailgunRegion: e.target.value === 'eu' ? 'eu' : 'us' } : p
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="us">US (api.mailgun.net)</option>
                    <option value="eu">EU (api.eu.mailgun.net)</option>
                  </select>
                </label>
              </>
            )}
          </div>

          {/* Required secret env vars checklist */}
          {activeMeta.envVars.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-2 font-semibold text-slate-800 dark:text-slate-200">
                Server Environment Secrets for {activeMeta.label}
              </div>
              <div className="flex flex-wrap gap-2">
                {activeStatus?.envVars.map((env) => (
                  <span
                    key={env.name}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] ${
                      env.configured
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {env.configured ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                    {env.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Send Test Email */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <input
              type="email"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="recipient@example.com"
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={testBusy}
              onClick={() => void sendTestEmail('signin_code', false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
            >
              {testBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Send Test Email
            </button>
          </div>
        </section>

        {/* Outbox / Preview log */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Mail className="h-4 w-4 text-rose-600" />
              Recent Email Outbox ({outbox.length})
            </h3>
            {outbox.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await apiAdminClearOutbox(token);
                  setOutbox([]);
                  setSelectedOutbox(null);
                  onNotify('Outbox cleared.');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                <Trash2 className="h-3 w-3" /> Clear
              </button>
            )}
          </div>
          {outbox.length === 0 ? (
            <p className="text-xs text-slate-500">
              No emails recorded yet. Click <strong>Send Test Email</strong> above or trigger Sign Up / Forgot Password to preview rendered emails.
            </p>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {outbox.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedOutbox(entry)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      selectedOutbox?.id === entry.id
                        ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/30'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {entry.subject}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          entry.status === 'failed'
                            ? 'bg-rose-100 text-rose-700'
                            : entry.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{entry.to}</span>
                      <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </button>
                ))}
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
                {selectedOutbox ? (
                  <iframe
                    sandbox=""
                    srcDoc={selectedOutbox.html}
                    title="Outbox email preview"
                    className="h-72 w-full bg-white"
                  />
                ) : (
                  <div className="flex h-72 items-center justify-center text-xs text-slate-400">
                    Select an email to preview safely
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // ==================== TAB 3: PETAL EMAIL DESIGNER ====================
  if (mode === 'email-designer') {
    const activeTpl = templates[activeTplId];
    const previewHtml = buildClientEmailPreviewHtml(activeTpl, brandName);
    const updateTpl = (patch: Partial<typeof activeTpl>) => {
      setTemplates((prev) =>
        prev ? { ...prev, [activeTplId]: { ...prev[activeTplId], ...patch } } : prev
      );
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTplId(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeTplId === key
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {templates[key].label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyToClipboard(previewHtml, 'Email HTML')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy HTML
            </button>
            <button
              type="button"
              disabled={testBusy}
              onClick={() => void sendTestEmail(activeTplId, true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              <Send className="h-3.5 w-3.5" />
              Send Test
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveTemplates()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              Save All Templates
            </button>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Palette className="h-3.5 w-3.5 text-rose-600" />
                Petal Layout Preset (10 Styles)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {EMAIL_LAYOUT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => updateTpl({ layout: preset.id, brandColor: preset.swatchAccent })}
                    className={`flex items-center gap-2 rounded-lg border p-2 text-left text-[11px] transition ${
                      activeTpl.layout === preset.id
                        ? 'border-rose-500 bg-rose-50/60 font-semibold dark:bg-rose-950/30'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800'
                    }`}
                  >
                    <span
                      className="h-5 w-5 shrink-0 rounded border border-slate-200"
                      style={{
                        background: `linear-gradient(135deg, ${preset.swatchBg} 50%, ${preset.swatchAccent} 50%)`,
                      }}
                    />
                    <span className="truncate">{preset.label.replace('Petal ', '')}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium">Brand Color</span>
                <input
                  type="color"
                  value={activeTpl.brandColor}
                  onChange={(e) => updateTpl({ brandColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 dark:border-slate-700"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Background Color</span>
                <input
                  type="color"
                  value={activeTpl.bgColor}
                  onChange={(e) => updateTpl({ bgColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 dark:border-slate-700"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium">Font Family</span>
                <select
                  value={activeTpl.fontFamily}
                  onChange={(e) =>
                    updateTpl({ fontFamily: e.target.value as typeof activeTpl.fontFamily })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="inter">Inter / Sans</option>
                  <option value="system">System UI</option>
                  <option value="georgia">Editorial Serif</option>
                  <option value="mono">Monospace</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium">Corner Radius ({activeTpl.borderRadius}px)</span>
                <input
                  type="range"
                  min={0}
                  max={28}
                  value={activeTpl.borderRadius}
                  onChange={(e) => updateTpl({ borderRadius: Number(e.target.value) })}
                  className="mt-2 w-full accent-rose-600"
                />
              </label>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="font-medium">Subject Line</span>
                <input
                  type="text"
                  value={activeTpl.subject}
                  onChange={(e) => updateTpl({ subject: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-medium">Badge</span>
                  <input
                    type="text"
                    value={activeTpl.badgeText}
                    onChange={(e) => updateTpl({ badgeText: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">CTA Button</span>
                  <input
                    type="text"
                    value={activeTpl.ctaLabel}
                    onChange={(e) => updateTpl({ ctaLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium">Heading</span>
                <input
                  type="text"
                  value={activeTpl.heading}
                  onChange={(e) => updateTpl({ heading: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Body Copy</span>
                <textarea
                  rows={3}
                  value={activeTpl.bodyText}
                  onChange={(e) => updateTpl({ bodyText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Footer Note</span>
                <input
                  type="text"
                  value={activeTpl.footerNote}
                  onChange={(e) => updateTpl({ footerNote: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Logo URL (optional HTTPS)</span>
                <input
                  type="url"
                  value={activeTpl.logoUrl}
                  onChange={(e) => updateTpl({ logoUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              <label className="flex items-center gap-2 pt-1 font-medium">
                <input
                  type="checkbox"
                  checked={activeTpl.showCodeBox}
                  onChange={(e) => updateTpl({ showCodeBox: e.target.checked })}
                  className="h-4 w-4 accent-rose-600"
                />
                Show 6-digit OTP verification code box
              </label>
              <p className="text-[11px] text-slate-500">
                Tokens: <code>{'{{name}}'}</code>, <code>{'{{email}}'}</code>, <code>{'{{code}}'}</code>, <code>{'{{brandName}}'}</code>, <code>{'{{expiresMinutes}}'}</code>
              </p>
            </div>
          </div>

          {/* Live sandboxed iframe preview */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Live Sandboxed Preview — {activeTpl.label}
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`rounded-md p-1.5 ${previewDevice === 'desktop' ? 'bg-white shadow-xs dark:bg-slate-900' : 'text-slate-500'}`}
                  aria-label="Desktop preview"
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`rounded-md p-1.5 ${previewDevice === 'mobile' ? 'bg-white shadow-xs dark:bg-slate-900' : 'text-slate-500'}`}
                  aria-label="Mobile preview"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-1 justify-center rounded-xl bg-slate-100 p-4 dark:bg-slate-950">
              <iframe
                sandbox=""
                srcDoc={previewHtml}
                title="Email template live preview"
                className={`h-[640px] rounded-xl border border-slate-200 bg-white shadow-sm transition-all dark:border-slate-800 ${
                  previewDevice === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== TAB 4: 200 LOGIN PAGE DESIGNS ====================
  const activeDesign = getLoginDesignById(authMethods.loginDesignId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <LayoutGrid className="h-4 w-4 text-rose-600" />
            200 Login Page Designs Gallery
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Active design:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              #{activeDesign.index} {activeDesign.name}
            </strong>{' '}
            ({activeDesign.category}) — applies live to /login, /signup, /forgot-password, and the sign-in modal.
          </p>
        </div>
        <a
          href="/login"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
        >
          Open /login <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={designSearch}
            onChange={(e) => {
              setDesignSearch(e.target.value);
              setDesignPage(1);
            }}
            placeholder="Search 200 designs by name, category, or #number (e.g. #42, Dark, Split, Glass)..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:ring-2 focus:ring-rose-500/30 dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {LOGIN_DESIGN_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setDesignCat(cat);
                setDesignPage(1);
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                designCat === cat
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {pagedDesigns.map((design) => {
          const isActive = design.id === authMethods.loginDesignId;
          return (
            <div
              key={design.id}
              className={`flex flex-col rounded-2xl border bg-white p-3 shadow-xs transition dark:bg-slate-900 ${
                isActive
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
              }`}
            >
              <LoginDesignThumb design={design} />
              <div className="mt-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    #{design.index} {design.name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {design.category} · {design.layout}
                  </div>
                </div>
                {isActive && (
                  <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[9px] font-bold text-white">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-3 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewDesign(design)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Eye className="h-3 w-3" /> Preview
                </button>
                <button
                  type="button"
                  disabled={saving || isActive}
                  onClick={() =>
                    void saveAuthMethods(
                      { ...authMethods, loginDesignId: design.id },
                      `Activated design #${design.index} (${design.name}).`
                    )
                  }
                  className={`flex-1 rounded-lg py-1.5 text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-600 text-white hover:bg-rose-700'
                  }`}
                >
                  {isActive ? 'Active' : 'Activate'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Showing {pagedDesigns.length} of {filteredDesigns.length} designs (200 total)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={designPage <= 1}
            onClick={() => setDesignPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
          >
            Previous
          </button>
          <span className="px-2 font-medium text-slate-800 dark:text-slate-200">
            Page {designPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={designPage >= totalPages}
            onClick={() => setDesignPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
          >
            Next
          </button>
        </div>
      </div>

      {/* Full-size live preview modal */}
      {previewDesign && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/80 backdrop-blur-xs">
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-5 py-3 text-white">
            <div className="text-sm font-semibold">
              Preview: #{previewDesign.index} {previewDesign.name} ({previewDesign.category})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await saveAuthMethods(
                    { ...authMethods, loginDesignId: previewDesign.id },
                    `Activated design #${previewDesign.index} (${previewDesign.name}).`
                  );
                  setPreviewDesign(null);
                }}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Activate This Design
              </button>
              <button
                type="button"
                onClick={() => setPreviewDesign(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            <LoginDesignPage
              design={previewDesign}
              authConfig={{
                emailPasswordEnabled: authMethods.emailPasswordEnabled,
                registrationEnabled: authMethods.registrationEnabled,
                forgotPasswordEnabled: authMethods.forgotPasswordEnabled,
                magicLinkOtpEnabled: authMethods.magicLinkOtpEnabled,
                loginDesignId: previewDesign.id,
                oauthProviders: authMethods.oauthProviders.map((p) => ({
                  ...p,
                  configured: oauthStatuses.find((s) => s.id === p.id)?.configured ?? false,
                })),
              }}
              brandName={brandName}
              logoUrl={logoUrl}
              onAuthenticated={() => undefined}
              onBackHome={() => setPreviewDesign(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
