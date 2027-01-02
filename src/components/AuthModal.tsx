import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { getLoginDesignById } from '../data/loginDesigns';
import { DEFAULT_AUTH_METHODS } from '../data/defaultAuthEmailConfig';
import type { AuthUser, PublicAuthConfig } from '../types';
import { LoginDesignPage, type AuthCompletionMeta } from './LoginDesignPage';

interface AuthModalProps {
  open: boolean;
  reason?: string;
  authConfig?: PublicAuthConfig;
  brandName?: string;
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
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser, meta?: AuthCompletionMeta) => void;
}

const FALLBACK_PUBLIC_AUTH: PublicAuthConfig = {
  emailPasswordEnabled: DEFAULT_AUTH_METHODS.emailPasswordEnabled,
  registrationEnabled: DEFAULT_AUTH_METHODS.registrationEnabled,
  forgotPasswordEnabled: DEFAULT_AUTH_METHODS.forgotPasswordEnabled,
  magicLinkOtpEnabled: DEFAULT_AUTH_METHODS.magicLinkOtpEnabled,
  loginDesignId: DEFAULT_AUTH_METHODS.loginDesignId,
  oauthProviders: DEFAULT_AUTH_METHODS.oauthProviders.map((p) => ({
    ...p,
    configured: false,
  })),
};

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  reason,
  authConfig = FALLBACK_PUBLIC_AUTH,
  brandName = 'Yadvi Galaxy',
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
  logoFontWeight,
  logoTaglineEnabled,
  logoTaglineText,
  logoTaglineColor,
  onClose,
  onAuthenticated,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeDesign = getLoginDesignById(authConfig.loginDesignId);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Sign in to ${brandName}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Always-visible header bar with crisp Close button */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900">
          <span className="text-xs font-semibold tracking-tight text-slate-700 dark:text-slate-200">
            Account Sign In
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-rose-500/60 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 cursor-pointer"
            aria-label="Close sign-in dialog"
          >
            <X className="h-4 w-4" />
            <span>Close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <LoginDesignPage
            design={activeDesign}
            authConfig={authConfig}
            brandName={brandName}
            brandFirst={brandFirst}
            brandAccent={brandAccent}
            logoUrl={logoUrl}
            logoImageEnabled={logoImageEnabled}
            logoTextEnabled={logoTextEnabled}
            logoTextPosition={logoTextPosition}
            logoTextFirstColor={logoTextFirstColor}
            logoTextAccentColor={logoTextAccentColor}
            logoFontFamily={logoFontFamily}
            logoFontSize={logoFontSize}
            logoFontWeight={logoFontWeight}
            logoTaglineEnabled={logoTaglineEnabled}
            logoTaglineText={logoTaglineText}
            logoTaglineColor={logoTaglineColor}
            subtitle={reason}
            compactModal
            onAuthenticated={onAuthenticated}
          />
        </div>
      </div>
    </div>
  );
};
