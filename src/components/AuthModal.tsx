import React from 'react';
import { X } from 'lucide-react';
import { getLoginDesignById } from '../data/loginDesigns';
import { DEFAULT_AUTH_METHODS } from '../data/defaultAuthEmailConfig';
import type { AuthUser, PublicAuthConfig } from '../types';
import { LoginDesignPage } from './LoginDesignPage';

interface AuthModalProps {
  open: boolean;
  reason?: string;
  authConfig?: PublicAuthConfig;
  brandName?: string;
  logoUrl?: string;
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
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
  logoUrl,
  onClose,
  onAuthenticated,
}) => {
  if (!open) return null;

  const activeDesign = getLoginDesignById(authConfig.loginDesignId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Yadvi Galaxy"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 rounded-full bg-slate-900/10 p-1.5 text-slate-600 transition hover:bg-slate-900/20 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20"
          aria-label="Close sign-in dialog"
        >
          <X className="h-4 w-4" />
        </button>
        <LoginDesignPage
          design={activeDesign}
          authConfig={authConfig}
          brandName={brandName}
          logoUrl={logoUrl}
          subtitle={reason}
          compactModal
          onAuthenticated={onAuthenticated}
        />
      </div>
    </div>
  );
};
