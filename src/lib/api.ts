import type { AuthUser, OAuthProviderId, PublicAuthConfig, VaultFile } from '../types';

export interface AuthResponse {
  token: string;
  expiresAt: number;
  rememberMe?: boolean;
  user: AuthUser;
  isNewUser?: boolean;
  returnTo?: string;
  emailNotice?: string;
}

export async function apiFetchPublicAuthConfig(): Promise<PublicAuthConfig> {
  const res = await fetch('/api/auth/config', { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load sign-in settings.');
  return data;
}

export async function apiRestoreSession(): Promise<AuthResponse | null> {
  const retryDelays = [0, 800, 1600];
  for (let i = 0; i < retryDelays.length; i++) {
    if (retryDelays[i] > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, retryDelays[i]));
    }
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        continue;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.token || !data?.user) return null;
      return data as AuthResponse;
    } catch {
      if (i === retryDelays.length - 1) return null;
    }
  }
  return null;
}

export async function apiRegister(
  name: string,
  email: string,
  password: string,
  rememberMe = true
): Promise<AuthResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password, rememberMe }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not create account.');
  return data;
}

export async function apiLogin(
  email: string,
  password: string,
  rememberMe = true
): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, rememberMe }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sign-in failed.');
  return data;
}

export async function apiRequestEmailOtp(email: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/auth/otp/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not send sign-in code.');
  return data;
}

export async function apiVerifyEmailOtp(
  email: string,
  code: string,
  rememberMe = true
): Promise<AuthResponse> {
  const res = await fetch('/api/auth/otp/verify', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code, rememberMe }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Invalid verification code.');
  return data;
}

export async function apiForgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start password reset.');
  return data;
}

export async function apiResetPassword(
  token: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not reset password.');
  return data;
}

export async function apiGetOAuthStartUrl(
  provider: OAuthProviderId,
  returnTo?: string
): Promise<string> {
  const qs = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
  const res = await fetch(`/api/auth/oauth/${encodeURIComponent(provider)}/url${qs}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Sign-in provider unavailable.');
  return data.url;
}

export async function apiExchangeOAuthSession(rememberMe = true): Promise<AuthResponse> {
  const res = await fetch('/api/auth/oauth/exchange', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rememberMe }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not finish sign-in.');
  return data;
}

export async function apiLogout(token?: string | null): Promise<void> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers,
  }).catch(() => undefined);
}

export interface CustomerProfilePatch {
  name?: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  taxId?: string;
  bio?: string;
  avatarUrl?: string;
  customFields?: Record<string, string>;
}

export async function apiUpdateMyProfile(
  token: string,
  patch: CustomerProfilePatch
): Promise<AuthUser> {
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not update profile.');
  return data.user as AuthUser;
}

export async function apiFetchVaultFiles(token: string): Promise<{ files: VaultFile[]; serverTime: number }> {
  const res = await fetch('/api/vault/files', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load Wallet files.');
  return data;
}

export async function apiUploadToVault(
  token: string,
  blob: Blob,
  fileName: string,
  mimeType: string,
  tool: string
): Promise<VaultFile> {
  const buffer = await blob.arrayBuffer();
  const res = await fetch('/api/vault/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mimeType || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(fileName),
      'X-File-Mime': mimeType || 'application/octet-stream',
      'X-File-Tool': tool,
    },
    body: buffer,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload to Wallet failed.');
  return data.file;
}

export async function apiDownloadVaultFile(token: string, fileId: string, fallbackName: string): Promise<void> {
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'File expired or unavailable.' }));
    throw new Error(err.error || 'Download failed.');
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName);
}

export async function apiDeleteVaultFile(token: string, fileId: string): Promise<void> {
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not delete file.' }));
    throw new Error(err.error || 'Delete failed.');
  }
}

export async function apiCreateShareLink(
  token: string,
  fileId: string
): Promise<{ shareUrl: string; relativePath: string; expiresAt: number; fileName: string }> {
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/share-link`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not create share link.');
  // Ensure full origin URL if backend returned relative path
  const resolvedUrl = data.shareUrl.startsWith('http')
    ? data.shareUrl
    : `${window.location.origin}${data.relativePath}`;
  return { ...data, shareUrl: resolvedUrl };
}

export async function apiRevokeShareLink(token: string, fileId: string): Promise<void> {
  const res = await fetch(`/api/vault/files/${encodeURIComponent(fileId)}/revoke-share`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Could not revoke share link.' }));
    throw new Error(err.error || 'Revoke failed.');
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) {
    return `${days}d ${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
