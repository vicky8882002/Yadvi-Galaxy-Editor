import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  AuthUser,
  LoginDesignSpec,
  OAuthProviderId,
  PublicAuthConfig,
} from '../types';
import {
  apiExchangeOAuthSession,
  apiForgotPassword,
  apiGetOAuthStartUrl,
  apiLogin,
  apiRegister,
  apiRequestEmailOtp,
  apiResetPassword,
  apiVerifyEmailOtp,
} from '../lib/api';
import { apiRequestAdminLink } from '../lib/adminApi';
import { loadGoogleFont } from '../data/googleFonts';

export type AuthViewMode = 'login' | 'signup' | 'forgot' | 'reset' | 'otp' | 'admin-link';

function getBgStyle(design: LoginDesignSpec): React.CSSProperties {
  const { pageBg, primaryColor, secondaryColor, bgPattern, isDark } = design;
  const lineCol = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
  switch (bgPattern) {
    case 'mesh-gradient':
      return {
        backgroundColor: pageBg,
        backgroundImage: `radial-gradient(at 15% 20%, ${primaryColor}28 0px, transparent 50%), radial-gradient(at 85% 80%, ${secondaryColor}2b 0px, transparent 50%)`,
      };
    case 'radial-glow':
      return {
        backgroundColor: pageBg,
        backgroundImage: `radial-gradient(circle at 50% 0%, ${primaryColor}22, transparent 58%)`,
      };
    case 'dot-grid':
      return {
        backgroundColor: pageBg,
        backgroundImage: `radial-gradient(${lineCol} 1.4px, transparent 1.4px)`,
        backgroundSize: '20px 20px',
      };
    case 'line-grid':
      return {
        backgroundColor: pageBg,
        backgroundImage: `linear-gradient(to right, ${lineCol} 1px, transparent 1px), linear-gradient(to bottom, ${lineCol} 1px, transparent 1px)`,
        backgroundSize: '28px 28px',
      };
    case 'stripe':
      return {
        backgroundColor: pageBg,
        backgroundImage: `repeating-linear-gradient(-45deg, transparent, transparent 18px, ${lineCol} 18px, ${lineCol} 19px)`,
      };
    case 'wave-band':
      return {
        backgroundColor: pageBg,
        backgroundImage: `linear-gradient(160deg, ${primaryColor}1d 0%, ${pageBg} 46%, ${secondaryColor}1e 100%)`,
      };
    case 'spotlight':
      return {
        backgroundColor: pageBg,
        backgroundImage: `radial-gradient(ellipse at 20% 50%, ${primaryColor}26, transparent 55%), radial-gradient(ellipse at 90% 10%, ${secondaryColor}20, transparent 45%)`,
      };
    case 'duotone':
      return {
        background: `linear-gradient(135deg, ${pageBg} 52%, ${primaryColor}1f 100%)`,
      };
    default:
      return { backgroundColor: pageBg };
  }
}

function getCardRadiusClass(shape: LoginDesignSpec['cardShape']): string {
  switch (shape) {
    case 'sharp':
      return 'rounded-none';
    case 'soft':
      return 'rounded-lg';
    case 'pill':
      return 'rounded-3xl';
    case 'outlined':
      return 'rounded-xl border-2';
    case 'flat':
      return 'rounded-xl shadow-none';
    case 'elevated':
      return 'rounded-2xl shadow-2xl';
    default:
      return 'rounded-2xl shadow-xl';
  }
}

function getInputRadiusClass(shape: LoginDesignSpec['cardShape']): string {
  if (shape === 'sharp') return 'rounded-none';
  if (shape === 'pill') return 'rounded-full';
  return 'rounded-xl';
}

function getFontClass(fontStyle: LoginDesignSpec['fontStyle']): string {
  switch (fontStyle) {
    case 'serif':
      return 'font-serif';
    case 'mono':
      return 'font-mono';
    default:
      return 'font-sans';
  }
}

function ProviderBadgeIcon({ id }: { id: OAuthProviderId }) {
  const letters: Record<OAuthProviderId, { text: string; bg: string }> = {
    google: { text: 'G', bg: '#ea4335' },
    microsoft: { text: 'M', bg: '#0078d4' },
    github: { text: 'GH', bg: '#24292f' },
    apple: { text: 'A', bg: '#111827' },
    facebook: { text: 'f', bg: '#1877f2' },
    discord: { text: 'D', bg: '#5865f2' },
    twitter: { text: 'X', bg: '#0f172a' },
    linkedin: { text: 'in', bg: '#0a66c2' },
    yahoo: { text: 'Y!', bg: '#6001d2' },
    slack: { text: 'S', bg: '#4a154b' },
  };
  const info = letters[id];
  return (
    <span
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
      style={{ backgroundColor: info.bg }}
    >
      {info.text}
    </span>
  );
}

export interface AuthCompletionMeta {
  isNewUser?: boolean;
  returnTo?: string;
  emailNotice?: string;
}

interface LoginDesignPageProps {
  design: LoginDesignSpec;
  authConfig: PublicAuthConfig;
  brandName: string;
  brandFirst?: string;
  brandAccent?: string;
  logoUrl?: string;
  logoImageEnabled?: boolean;
  logoTextEnabled?: boolean;
  logoTextPosition?: 'left' | 'right' | 'top' | 'bottom';
  logoTextFirstColor?: string;
  logoTextAccentColor?: string;
  logoFontFamily?: string;
  logoFontSize?: number;
  logoFontWeight?: '500' | '600' | '700' | '800' | '900';
  logoTaglineEnabled?: boolean;
  logoTaglineText?: string;
  logoTaglineColor?: string;
  initialMode?: AuthViewMode;
  resetToken?: string;
  compactModal?: boolean;
  onAuthenticated: (token: string, user: AuthUser, meta?: AuthCompletionMeta) => void;
  onBackHome?: () => void;
  onNavigateMode?: (mode: AuthViewMode) => void;
  subtitle?: string;
}

export function LoginDesignPage({
  design,
  authConfig,
  brandName,
  brandFirst,
  brandAccent,
  logoUrl,
  logoImageEnabled = true,
  logoTextEnabled = true,
  logoTextPosition = 'right',
  logoTextFirstColor,
  logoTextAccentColor,
  logoFontFamily,
  logoFontSize,
  logoFontWeight = '700',
  logoTaglineEnabled = false,
  logoTaglineText,
  logoTaglineColor,
  initialMode = 'login',
  resetToken: initialResetToken = '',
  compactModal = false,
  onAuthenticated,
  onBackHome,
  onNavigateMode,
  subtitle,
}: LoginDesignPageProps) {
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<OAuthProviderId | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [blockedOAuthUrl, setBlockedOAuthUrl] = useState<string | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const oauthSettledRef = useRef(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (logoFontFamily?.trim()) {
      loadGoogleFont(logoFontFamily.trim(), Number(logoFontWeight || 700));
    }
  }, [logoFontFamily, logoFontWeight]);

  useEffect(() => {
    const clearPopupTimer = () => {
      if (popupTimerRef.current) {
        window.clearInterval(popupTimerRef.current);
        popupTimerRef.current = null;
      }
    };

    const finalizeOAuth = async () => {
      if (oauthSettledRef.current) return;
      oauthSettledRef.current = true;
      clearPopupTimer();
      try {
        setError('');
        const res = await apiExchangeOAuthSession(rememberMe);
        onAuthenticated(res.token, res.user, {
          isNewUser: res.isNewUser,
          returnTo: res.returnTo,
          emailNotice: res.emailNotice,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not finalize sign-in.');
      } finally {
        setOauthBusy(null);
      }
    };

    const handlePayload = (data: { type?: string; error?: string } | null) => {
      if (!data || typeof data !== 'object') return;
      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        void finalizeOAuth();
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        oauthSettledRef.current = true;
        clearPopupTimer();
        setOauthBusy(null);
        setError(data.error || 'OAuth sign-in was canceled.');
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        try {
          if (new URL(event.origin).host.toLowerCase() !== window.location.host.toLowerCase()) {
            return;
          }
        } catch {
          return;
        }
      }
      handlePayload(event.data as { type?: string; error?: string } | null);
    };

    window.addEventListener('message', onMessage);
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('yadvi_oauth_channel');
        bc.onmessage = (ev) => {
          handlePayload(ev.data as { type?: string; error?: string } | null);
        };
      }
    } catch {
      bc = null;
    }

    return () => {
      window.removeEventListener('message', onMessage);
      try {
        bc?.close();
      } catch {
        // ignore close error
      }
      clearPopupTimer();
    };
  }, [onAuthenticated, rememberMe]);

  const switchMode = (next: AuthViewMode) => {
    setMode(next);
    setError('');
    setInfo('');
    setBlockedOAuthUrl(null);
    onNavigateMode?.(next);
  };

  const enabledOAuth = authConfig.oauthProviders.filter((p) => p.enabled);

  const handleOAuthClick = async (providerId: OAuthProviderId) => {
    setError('');
    setInfo('');
    setBlockedOAuthUrl(null);
    oauthSettledRef.current = false;
    setOauthBusy(providerId);
    try {
      const currentPath = window.location.pathname + window.location.search;
      const isAuthRoute = /^\/(login|signup|forgot-password|reset-password)(\/|$|\?)/i.test(currentPath);
      const returnTo = isAuthRoute ? '/' : currentPath;
      const url = await apiGetOAuthStartUrl(providerId, returnTo);
      const popup = window.open(
        url,
        'yadvi_oauth_popup',
        'width=580,height=680,menubar=no,toolbar=no,status=no'
      );
      if (!popup) {
        setOauthBusy(null);
        setBlockedOAuthUrl(url);
        setError('Popup was blocked by your browser. Click below to continue sign-in in this tab.');
        return;
      }
      if (popupTimerRef.current) window.clearInterval(popupTimerRef.current);
      popupTimerRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (popupTimerRef.current) {
            window.clearInterval(popupTimerRef.current);
            popupTimerRef.current = null;
          }
          // Fallback exchange when window.opener is severed (e.g. COOP headers)
          window.setTimeout(async () => {
            if (oauthSettledRef.current) return;
            try {
              const res = await apiExchangeOAuthSession(rememberMe);
              oauthSettledRef.current = true;
              onAuthenticated(res.token, res.user, {
                isNewUser: res.isNewUser,
                returnTo: res.returnTo,
                emailNotice: res.emailNotice,
              });
            } catch {
              // User simply closed the popup before completing sign-in
            } finally {
              setOauthBusy(null);
            }
          }, 150);
        }
      }, 450);
    } catch (err) {
      setOauthBusy(null);
      setError(err instanceof Error ? err.message : 'Sign-in provider is not available yet.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBlockedOAuthUrl(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await apiLogin(email.trim(), password, rememberMe);
        onAuthenticated(res.token, res.user, {
          isNewUser: res.isNewUser,
          returnTo: res.returnTo,
          emailNotice: res.emailNotice,
        });
      } else if (mode === 'signup') {
        const res = await apiRegister(name.trim(), email.trim(), password, rememberMe);
        onAuthenticated(res.token, res.user, {
          isNewUser: res.isNewUser ?? true,
          returnTo: res.returnTo,
          emailNotice: res.emailNotice,
        });
      } else if (mode === 'forgot') {
        const res = await apiForgotPassword(email.trim());
        setInfo(res.message);
      } else if (mode === 'admin-link') {
        const res = await apiRequestAdminLink(email.trim());
        setInfo(res.message);
      } else if (mode === 'reset') {
        const res = await apiResetPassword(initialResetToken, newPassword);
        setInfo(res.message);
        setNewPassword('');
        window.setTimeout(() => switchMode('login'), 1200);
      } else if (mode === 'otp') {
        if (!otpSent) {
          const res = await apiRequestEmailOtp(email.trim());
          setOtpSent(true);
          setInfo(res.message);
        } else {
          const res = await apiVerifyEmailOtp(email.trim(), otpCode, rememberMe);
          onAuthenticated(res.token, res.user, {
            isNewUser: res.isNewUser,
            returnTo: res.returnTo,
            emailNotice: res.emailNotice,
          });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const isSplit = !compactModal && (design.layout === 'split-left' || design.layout === 'split-right');
  const radiusCard = getCardRadiusClass(design.cardShape);
  const radiusInput = getInputRadiusClass(design.cardShape);
  const fontCls = getFontClass(design.fontStyle);

  const inputStyle: React.CSSProperties = {
    backgroundColor: design.isDark ? 'rgba(255,255,255,0.05)' : '#f8fafc',
    borderColor: design.borderColor,
    color: design.textColor,
  };

  const headingByMode: Record<AuthViewMode, string> = {
    login: 'Welcome back',
    signup: 'Create your account',
    forgot: 'Forgot password?',
    reset: 'Set a new password',
    otp: 'Sign in with email code',
    'admin-link': 'Request Admin Link',
  };

  const formContent = (
    <div className={`w-full ${compactModal ? '' : 'p-6 sm:p-9'}`}>
      <div className="mb-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex flex-col items-start">
            <div
              className={`flex items-center justify-center ${
                logoTextPosition === 'top'
                  ? 'flex-col-reverse gap-1'
                  : logoTextPosition === 'bottom'
                  ? 'flex-col gap-1'
                  : logoTextPosition === 'left'
                  ? 'flex-row-reverse gap-2.5'
                  : 'flex-row gap-2.5'
              }`}
            >
              {logoUrl && logoImageEnabled !== false ? (
                <img src={logoUrl} alt={brandName} className="h-7 w-auto object-contain rounded" />
              ) : logoImageEnabled !== false ? (
                <span
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-extrabold"
                  style={{ backgroundColor: design.primaryColor, color: design.buttonText }}
                >
                  YG
                </span>
              ) : null}
              {(logoTextEnabled !== false || !(logoUrl && logoImageEnabled !== false)) && (
                <span
                  className="text-sm font-bold tracking-tight"
                  style={{
                    color: design.textColor,
                    fontFamily: logoFontFamily ? `"${logoFontFamily}", sans-serif` : undefined,
                    fontWeight: logoFontWeight ? Number(logoFontWeight) : undefined,
                    fontSize: logoFontSize && logoFontSize > 0 ? `${Math.min(24, logoFontSize)}px` : undefined,
                  }}
                >
                  {brandFirst || brandAccent ? (
                    <>
                      <span style={logoTextFirstColor ? { color: logoTextFirstColor } : undefined}>
                        {brandFirst}
                      </span>
                      {brandFirst && brandAccent ? ' ' : ''}
                      {brandAccent && (
                        <span style={logoTextAccentColor ? { color: logoTextAccentColor } : undefined}>
                          {brandAccent}
                        </span>
                      )}
                    </>
                  ) : (
                    <span style={logoTextFirstColor ? { color: logoTextFirstColor } : undefined}>
                      {brandName}
                    </span>
                  )}
                </span>
              )}
            </div>
            {logoTaglineEnabled && logoTaglineText?.trim() && (
              <span
                className="mt-0.5 text-[11px] font-medium opacity-80"
                style={{
                  color: logoTaglineColor || design.textColor,
                  fontFamily: logoFontFamily ? `"${logoFontFamily}", sans-serif` : undefined,
                }}
              >
                {logoTaglineText.trim()}
              </span>
            )}
          </div>
          {!compactModal && (
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: `${design.primaryColor}1a`,
                color: design.primaryColor,
              }}
            >
              {design.badge}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-bold tracking-tight" style={{ color: design.textColor }}>
          {headingByMode[mode]}
        </h1>
        <p className="mt-1 text-xs sm:text-sm" style={{ color: design.mutedColor }}>
          {subtitle || design.tagline}
        </p>
      </div>

      {/* Mode Tabs */}
      {(mode === 'login' || mode === 'signup' || mode === 'otp') && (
        <div
          className={`mb-4 grid gap-1 p-1 ${radiusInput}`}
          style={{
            backgroundColor: design.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)',
            gridTemplateColumns: `repeat(${
              (authConfig.emailPasswordEnabled ? 1 : 0) +
              (authConfig.registrationEnabled ? 1 : 0) +
              (authConfig.magicLinkOtpEnabled ? 1 : 0) || 1
            }, minmax(0, 1fr))`,
          }}
        >
          {authConfig.emailPasswordEnabled && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-1.5 text-xs font-semibold transition ${radiusInput}`}
              style={
                mode === 'login'
                  ? { backgroundColor: design.primaryColor, color: design.buttonText }
                  : { color: design.mutedColor }
              }
            >
              Sign In
            </button>
          )}
          {authConfig.registrationEnabled && (
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-1.5 text-xs font-semibold transition ${radiusInput}`}
              style={
                mode === 'signup'
                  ? { backgroundColor: design.primaryColor, color: design.buttonText }
                  : { color: design.mutedColor }
              }
            >
              Sign Up
            </button>
          )}
          {authConfig.magicLinkOtpEnabled && (
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                switchMode('otp');
              }}
              className={`py-1.5 text-xs font-semibold transition ${radiusInput}`}
              style={
                mode === 'otp'
                  ? { backgroundColor: design.primaryColor, color: design.buttonText }
                  : { color: design.mutedColor }
              }
            >
              Email Code
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
          <div>{error}</div>
          {blockedOAuthUrl && (
            <button
              type="button"
              onClick={() => {
                window.location.href = blockedOAuthUrl;
              }}
              className="mt-2 inline-flex items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              Continue sign-in in this tab
            </button>
          )}
        </div>
      )}
      {info && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{info}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        {mode === 'signup' && (
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: design.mutedColor }}>
              Full name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" style={{ color: design.textColor }} />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                style={inputStyle}
                className={`w-full border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 ${radiusInput}`}
              />
            </div>
          </div>
        )}

        {mode !== 'reset' && (authConfig.emailPasswordEnabled || mode === 'signup' || mode === 'otp' || mode === 'forgot' || mode === 'admin-link') && (
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: design.mutedColor }}>
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" style={{ color: design.textColor }} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={inputStyle}
                className={`w-full border py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 ${radiusInput}`}
              />
            </div>
          </div>
        )}

        {(mode === 'login' || mode === 'signup') && authConfig.emailPasswordEnabled && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium" style={{ color: design.mutedColor }}>
                Password
              </label>
              {mode === 'login' && (
                <div className="flex items-center gap-2.5">
                  {authConfig.forgotPasswordEnabled && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium hover:underline"
                      style={{ color: design.primaryColor }}
                    >
                      Forgot password?
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => switchMode('admin-link')}
                    className="text-xs font-medium opacity-80 hover:opacity-100 hover:underline"
                    style={{ color: design.mutedColor }}
                  >
                    Forgot admin link?
                  </button>
                </div>
              )}
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" style={{ color: design.textColor }} />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'signup' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                style={inputStyle}
                className={`w-full border py-2 pl-9 pr-10 text-sm outline-none focus:ring-2 ${radiusInput}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-2.5 opacity-60 hover:opacity-100"
                style={{ color: design.textColor }}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}

        {mode === 'otp' && otpSent && (
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: design.mutedColor }}>
              6-digit verification code
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" style={{ color: design.textColor }} />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                style={inputStyle}
                className={`w-full border py-2 pl-9 pr-3 text-center font-mono text-base tracking-[0.3em] outline-none ${radiusInput}`}
              />
            </div>
          </div>
        )}

        {mode === 'reset' && (
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: design.mutedColor }}>
              New password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 opacity-50" style={{ color: design.textColor }} />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                style={inputStyle}
                className={`w-full border py-2 pl-9 pr-3 text-sm outline-none ${radiusInput}`}
              />
            </div>
          </div>
        )}

        {(mode === 'login' || mode === 'signup' || mode === 'otp') && (
          <label
            className="flex cursor-pointer select-none items-center gap-2 pt-0.5 text-xs"
            style={{ color: design.mutedColor }}
          >
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-rose-600"
              style={{ accentColor: design.primaryColor }}
            />
            <span>Remember me for 30 days (auto-renews while active)</span>
          </label>
        )}

        <button
          type="submit"
          disabled={busy || oauthBusy !== null}
          style={{ backgroundColor: design.primaryColor, color: design.buttonText }}
          className={`flex w-full items-center justify-center gap-2 py-2.5 text-sm font-semibold transition hover:opacity-95 disabled:opacity-60 ${radiusInput}`}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'login' && 'Sign In'}
          {mode === 'signup' && 'Create Account'}
          {mode === 'forgot' && 'Send Reset Link'}
          {mode === 'admin-link' && 'Email Admin Panel Link'}
          {mode === 'reset' && 'Update Password'}
          {mode === 'otp' && (otpSent ? 'Verify & Sign In' : 'Send 6-Digit Code')}
        </button>

        {(mode === 'forgot' || mode === 'reset' || mode === 'admin-link') && (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-medium hover:underline"
            style={{ color: design.mutedColor }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </button>
        )}
      </form>

      {/* Enabled OAuth Providers */}
      {enabledOAuth.length > 0 && (mode === 'login' || mode === 'signup') && (
        <div className="mt-5">
          <div className="mb-3 flex items-center gap-2 text-[11px]" style={{ color: design.mutedColor }}>
            <span className="h-px flex-1" style={{ backgroundColor: design.borderColor }} />
            <span>or continue with</span>
            <span className="h-px flex-1" style={{ backgroundColor: design.borderColor }} />
          </div>
          <div className={`grid gap-2 ${enabledOAuth.length > 3 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {enabledOAuth.map((provider) => (
              <button
                key={provider.id}
                type="button"
                disabled={oauthBusy !== null}
                onClick={() => handleOAuthClick(provider.id)}
                title={
                  provider.configured
                    ? provider.buttonText
                    : `${provider.label} requires OAuth credentials in Settings > Secrets`
                }
                style={{
                  borderColor: design.borderColor,
                  color: design.textColor,
                  backgroundColor: design.isDark ? 'rgba(255,255,255,0.03)' : '#ffffff',
                }}
                className={`flex items-center justify-center gap-2 border px-3 py-2 text-xs font-semibold transition hover:opacity-90 disabled:opacity-50 ${radiusInput}`}
              >
                {oauthBusy === provider.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ProviderBadgeIcon id={provider.id} />
                )}
                <span className="truncate">{enabledOAuth.length > 3 ? provider.label : provider.buttonText}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className="mt-5 flex items-center justify-between border-t pt-3 text-[11px]"
        style={{ borderColor: design.borderColor, color: design.mutedColor }}
      >
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: design.primaryColor }} />
          Auto-delete Wallet
        </span>
        {onBackHome && !compactModal && (
          <button
            type="button"
            onClick={onBackHome}
            className="font-semibold hover:underline"
            style={{ color: design.textColor }}
          >
            Back to Studio
          </button>
        )}
      </div>
    </div>
  );

  if (compactModal) {
    return (
      <div
        className={`w-full overflow-hidden border p-6 ${radiusCard} ${fontCls}`}
        style={{
          backgroundColor: design.cardBg,
          borderColor: design.borderColor,
          backdropFilter: design.category === 'Glass' ? 'blur(16px)' : undefined,
        }}
      >
        {formContent}
      </div>
    );
  }

  const showcasePanel = (
    <div
      className="relative flex flex-col justify-between overflow-hidden p-8 text-white sm:p-10"
      style={{
        background: `linear-gradient(155deg, ${design.panelBg}, ${design.primaryColor})`,
      }}
    >
      <div>
        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
          <Sparkles className="h-3.5 w-3.5" />
          {design.name}
        </div>
        <h2 className="mt-6 text-3xl font-bold leading-tight tracking-tight">
          Your entire document &amp; media studio, secured.
        </h2>
        <p className="mt-3 max-w-sm text-sm text-white/80">
          {design.tagline}
        </p>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 text-xs">
        {[
          { k: '1,198+', v: 'Google Fonts' },
          { k: '72', v: 'Converters & OCR' },
          { k: 'Wallet', v: 'Auto-Delete Storage' },
          { k: '10+', v: 'Cloud Drives' },
        ].map((stat) => (
          <div key={stat.v} className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <div className="text-base font-extrabold">{stat.k}</div>
            <div className="text-white/75">{stat.v}</div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      className={`flex min-h-[calc(100vh-4rem)] w-full items-center justify-center p-4 sm:p-8 ${fontCls}`}
      style={getBgStyle(design)}
    >
      {design.layout === 'top-banner' ? (
        <div className="w-full max-w-md overflow-hidden border shadow-xl" style={{ backgroundColor: design.cardBg, borderColor: design.borderColor, borderRadius: 20 }}>
          <div className="h-24 w-full p-5 text-white" style={{ background: `linear-gradient(120deg, ${design.primaryColor}, ${design.secondaryColor})` }}>
            <div className="text-xs font-semibold uppercase tracking-widest opacity-90">{design.badge}</div>
            <div className="mt-1 text-lg font-bold">{brandName}</div>
          </div>
          {formContent}
        </div>
      ) : isSplit ? (
        <div
          className={`grid w-full max-w-4xl overflow-hidden border ${radiusCard} md:grid-cols-2`}
          style={{ backgroundColor: design.cardBg, borderColor: design.borderColor }}
        >
          {design.layout === 'split-left' ? (
            <>
              {showcasePanel}
              {formContent}
            </>
          ) : (
            <>
              {formContent}
              {showcasePanel}
            </>
          )}
        </div>
      ) : (
        <div
          className={`w-full max-w-md overflow-hidden border ${radiusCard}`}
          style={{
            backgroundColor: design.cardBg,
            borderColor: design.borderColor,
            backdropFilter: design.category === 'Glass' ? 'blur(16px)' : undefined,
          }}
        >
          {formContent}
        </div>
      )}
    </div>
  );
}

export function LoginDesignThumb({ design }: { design: LoginDesignSpec }) {
  const isSplit = design.layout === 'split-left' || design.layout === 'split-right';
  const isTopBanner = design.layout === 'top-banner';

  return (
    <div
      className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-lg border p-2.5"
      style={{
        ...getBgStyle(design),
        borderColor: design.borderColor,
      }}
    >
      {isSplit ? (
        <div
          className="grid h-full w-full grid-cols-2 overflow-hidden rounded-md border"
          style={{ borderColor: design.borderColor, backgroundColor: design.cardBg }}
        >
          <div
            className={design.layout === 'split-right' ? 'order-2' : 'order-1'}
            style={{ background: `linear-gradient(150deg, ${design.panelBg}, ${design.primaryColor})` }}
          />
          <div className={`flex flex-col justify-center gap-1 p-2 ${design.layout === 'split-right' ? 'order-1' : 'order-2'}`}>
            <div className="h-1.5 w-10 rounded" style={{ backgroundColor: design.textColor, opacity: 0.7 }} />
            <div className="h-2.5 w-full rounded" style={{ backgroundColor: design.borderColor }} />
            <div className="h-2.5 w-full rounded" style={{ backgroundColor: design.borderColor }} />
            <div className="mt-0.5 h-3 w-full rounded" style={{ backgroundColor: design.primaryColor }} />
          </div>
        </div>
      ) : isTopBanner ? (
        <div
          className="flex h-full w-3/4 flex-col overflow-hidden rounded-md border shadow-sm"
          style={{ backgroundColor: design.cardBg, borderColor: design.borderColor }}
        >
          <div className="h-6 w-full" style={{ background: `linear-gradient(90deg, ${design.primaryColor}, ${design.secondaryColor})` }} />
          <div className="flex flex-1 flex-col justify-center gap-1 px-2.5">
            <div className="h-2 w-full rounded" style={{ backgroundColor: design.borderColor }} />
            <div className="h-2 w-full rounded" style={{ backgroundColor: design.borderColor }} />
            <div className="h-2.5 w-full rounded" style={{ backgroundColor: design.primaryColor }} />
          </div>
        </div>
      ) : (
        <div
          className={`flex w-2/3 flex-col gap-1 border p-2.5 shadow-sm ${
            design.cardShape === 'sharp' ? 'rounded-none' : design.cardShape === 'pill' ? 'rounded-xl' : 'rounded-md'
          }`}
          style={{ backgroundColor: design.cardBg, borderColor: design.borderColor }}
        >
          <div className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: design.primaryColor }} />
            <span className="h-1.5 w-9 rounded" style={{ backgroundColor: design.textColor, opacity: 0.7 }} />
          </div>
          <div className="mt-0.5 h-2.5 w-full rounded" style={{ backgroundColor: design.borderColor }} />
          <div className="h-2.5 w-full rounded" style={{ backgroundColor: design.borderColor }} />
          <div className="mt-0.5 h-3 w-full rounded" style={{ backgroundColor: design.primaryColor }} />
        </div>
      )}
    </div>
  );
}
