import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { OAuthProviderId } from '../src/types.ts';

export interface OAuthProviderDef {
  id: OAuthProviderId;
  label: string;
  clientIdEnv: string;
  clientSecretEnv: string;
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string;
  usesPkce?: boolean;
  requiresBasicAuth?: boolean;
  extraAuthParams?: Record<string, string>;
}

export const OAUTH_PROVIDER_DEFS: Record<OAuthProviderId, OAuthProviderDef> = {
  google: {
    id: 'google',
    label: 'Google',
    clientIdEnv: 'GOOGLE_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_CLIENT_SECRET',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    scopes: 'openid email profile',
    extraAuthParams: { prompt: 'select_account', access_type: 'offline' },
  },
  microsoft: {
    id: 'microsoft',
    label: 'Microsoft / Outlook',
    clientIdEnv: 'MICROSOFT_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_CLIENT_SECRET',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfoUrl: 'https://graph.microsoft.com/v1.0/me',
    scopes: 'openid email profile User.Read',
    extraAuthParams: { response_mode: 'query' },
  },
  github: {
    id: 'github',
    label: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userInfoUrl: 'https://api.github.com/user',
    scopes: 'read:user user:email',
  },
  apple: {
    id: 'apple',
    label: 'Apple',
    clientIdEnv: 'APPLE_CLIENT_ID',
    clientSecretEnv: 'APPLE_CLIENT_SECRET',
    authUrl: 'https://appleid.apple.com/auth/authorize',
    tokenUrl: 'https://appleid.apple.com/auth/token',
    userInfoUrl: '',
    scopes: 'name email',
    extraAuthParams: { response_mode: 'query' },
  },
  facebook: {
    id: 'facebook',
    label: 'Facebook',
    clientIdEnv: 'FACEBOOK_CLIENT_ID',
    clientSecretEnv: 'FACEBOOK_CLIENT_SECRET',
    authUrl: 'https://www.facebook.com/v20.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v20.0/oauth/access_token',
    userInfoUrl: 'https://graph.facebook.com/me?fields=id,name,email',
    scopes: 'email,public_profile',
  },
  discord: {
    id: 'discord',
    label: 'Discord',
    clientIdEnv: 'DISCORD_CLIENT_ID',
    clientSecretEnv: 'DISCORD_CLIENT_SECRET',
    authUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    userInfoUrl: 'https://discord.com/api/users/@me',
    scopes: 'identify email',
  },
  twitter: {
    id: 'twitter',
    label: 'X (Twitter)',
    clientIdEnv: 'TWITTER_CLIENT_ID',
    clientSecretEnv: 'TWITTER_CLIENT_SECRET',
    authUrl: 'https://twitter.com/i/oauth2/authorize',
    tokenUrl: 'https://api.twitter.com/2/oauth2/token',
    userInfoUrl: 'https://api.twitter.com/2/users/me?user.fields=name,username',
    scopes: 'users.read tweet.read',
    usesPkce: true,
    requiresBasicAuth: true,
  },
  linkedin: {
    id: 'linkedin',
    label: 'LinkedIn',
    clientIdEnv: 'LINKEDIN_CLIENT_ID',
    clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
    authUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    userInfoUrl: 'https://api.linkedin.com/v2/userinfo',
    scopes: 'openid profile email',
  },
  yahoo: {
    id: 'yahoo',
    label: 'Yahoo',
    clientIdEnv: 'YAHOO_CLIENT_ID',
    clientSecretEnv: 'YAHOO_CLIENT_SECRET',
    authUrl: 'https://api.login.yahoo.com/oauth2/request_auth',
    tokenUrl: 'https://api.login.yahoo.com/oauth2/get_token',
    userInfoUrl: 'https://api.login.yahoo.com/openid/v1/userinfo',
    scopes: 'openid profile email',
    requiresBasicAuth: true,
  },
  slack: {
    id: 'slack',
    label: 'Slack',
    clientIdEnv: 'SLACK_CLIENT_ID',
    clientSecretEnv: 'SLACK_CLIENT_SECRET',
    authUrl: 'https://slack.com/openid/connect/authorize',
    tokenUrl: 'https://slack.com/api/openid.connect.token',
    userInfoUrl: 'https://slack.com/api/openid.connect.userInfo',
    scopes: 'openid profile email',
  },
};

export function getOAuthCredentials(providerId: OAuthProviderId): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const def = OAUTH_PROVIDER_DEFS[providerId];
  const clientId = (process.env[def.clientIdEnv] || '').trim();
  const clientSecret = (process.env[def.clientSecretEnv] || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function isLocalhostHostname(rawHost: string): boolean {
  const host = (rawHost || '').trim().toLowerCase().replace(/:\d+$/, '');
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    host === '::1'
  );
}

function isLocalhostUrl(rawUrl: string): boolean {
  try {
    const { hostname } = new URL(rawUrl);
    return isLocalhostHostname(hostname);
  } catch {
    return true;
  }
}

export function detectHttpsRequest(req: Request): boolean {
  const fwdProto = (req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (fwdProto === 'https') return true;
  if (fwdProto === 'http') return false;

  const cfVisitor = req.get('cf-visitor');
  if (cfVisitor) {
    try {
      const parsed = JSON.parse(cfVisitor) as { scheme?: string };
      if (parsed?.scheme === 'https') return true;
      if (parsed?.scheme === 'http') return false;
    } catch {
      if (/https/i.test(cfVisitor)) return true;
    }
  }

  const fwdSsl = (req.get('x-forwarded-ssl') || '').trim().toLowerCase();
  if (fwdSsl === 'on' || fwdSsl === '1' || fwdSsl === 'true') return true;
  if (fwdSsl === 'off' || fwdSsl === '0' || fwdSsl === 'false') return false;

  const urlScheme = (req.get('x-url-scheme') || '').trim().toLowerCase();
  if (urlScheme === 'https') return true;
  if (urlScheme === 'http') return false;

  if (req.secure) return true;
  return req.protocol === 'https';
}

export function getAppUrl(req?: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const hasValidEnvUrl = Boolean(envUrl && /^https?:\/\//i.test(envUrl));
  if (hasValidEnvUrl && !isLocalhostUrl(envUrl)) {
    return envUrl;
  }
  if (req) {
    const proto = detectHttpsRequest(req) ? 'https' : 'http';
    const rawHost =
      (req.get('x-forwarded-host') || '').split(',')[0].trim() ||
      req.get('host') ||
      '';
    const host = rawHost.replace(/[^a-zA-Z0-9.:[\]-]/g, '');
    if (host) {
      const derived = `${proto}://${host}`.replace(/\/+$/, '');
      if (!isLocalhostUrl(derived) || !hasValidEnvUrl) {
        return derived;
      }
    }
  }
  if (hasValidEnvUrl) {
    return envUrl;
  }
  return 'http://localhost:3000';
}

export function getExpectedOrigin(req?: Request): string {
  const appUrl = getAppUrl(req);
  try {
    return new URL(appUrl).origin;
  } catch {
    return appUrl;
  }
}

export function getOAuthRedirectUri(req?: Request): string {
  return `${getAppUrl(req)}/auth/callback`;
}

export function isAllowedRequestOrigin(req: Request): boolean {
  const origin = req.get('origin');
  if (!origin) return false;
  const expected = getExpectedOrigin(req);
  if (origin === expected) return true;
  try {
    const originUrl = new URL(origin);
    const originHost = originUrl.host.toLowerCase();
    const fwdHost = (req.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase();
    const reqHost = (req.get('host') || '').trim().toLowerCase();
    if (fwdHost && originHost === fwdHost) return true;
    if (reqHost && originHost === reqHost) return true;
  } catch {
    return false;
  }
  if (process.env.NODE_ENV !== 'production') {
    if (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000') {
      return true;
    }
  }
  return false;
}

export function sanitizeReturnPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/';
  if (trimmed.startsWith('/auth/callback')) return '/';
  return trimmed.slice(0, 300) || '/';
}

const MAX_PENDING_STATES = 1000;
const STATE_TTL_MS = 10 * 60 * 1000;

interface PendingStateEntry {
  provider: OAuthProviderId;
  nonceHash: string;
  codeVerifier?: string;
  returnTo?: string;
  expiresAt: number;
}

const MAX_LOGIN_SESSIONS = 1000;
const LOGIN_SESSION_TTL_MS = 5 * 60 * 1000;

interface PendingOAuthLogin {
  userId: string;
  provider: OAuthProviderId;
  isNewUser?: boolean;
  emailSentNote?: string;
  returnTo?: string;
  expiresAt: number;
}

const globalRef = globalThis as typeof globalThis & {
  __yadviOAuthStates?: Map<string, PendingStateEntry>;
  __yadviOAuthLogins?: Map<string, PendingOAuthLogin>;
};

const pendingStates =
  globalRef.__yadviOAuthStates ??
  (globalRef.__yadviOAuthStates = new Map<string, PendingStateEntry>());

const pendingLogins =
  globalRef.__yadviOAuthLogins ??
  (globalRef.__yadviOAuthLogins = new Map<string, PendingOAuthLogin>());

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function pruneExpiredStates() {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const firstKey = pendingStates.keys().next().value;
    if (firstKey === undefined) break;
    pendingStates.delete(firstKey);
  }
}

function pruneExpiredLogins() {
  const now = Date.now();
  for (const [k, v] of pendingLogins.entries()) {
    if (v.expiresAt <= now) pendingLogins.delete(k);
  }
  while (pendingLogins.size >= MAX_LOGIN_SESSIONS) {
    const firstKey = pendingLogins.keys().next().value;
    if (firstKey === undefined) break;
    pendingLogins.delete(firstKey);
  }
}

export const OAUTH_NONCE_COOKIE = 'oauth_state_nonce';
export const OAUTH_LOGIN_COOKIE = 'oauth_session';

export function buildAuthorizeUrl(
  providerId: OAuthProviderId,
  req: Request,
  res: Response,
  returnTo?: string
): string {
  const def = OAUTH_PROVIDER_DEFS[providerId];
  const creds = getOAuthCredentials(providerId);
  if (!creds.configured) {
    throw new Error(`${def.label} OAuth credentials are not configured on the server yet.`);
  }

  pruneExpiredStates();
  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  const codeVerifier = def.usesPkce ? crypto.randomBytes(32).toString('base64url') : undefined;
  const safeReturnTo = sanitizeReturnPath(returnTo);

  pendingStates.set(state, {
    provider: providerId,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    returnTo: safeReturnTo,
    expiresAt: Date.now() + STATE_TTL_MS,
  });

  const secureCookie = detectHttpsRequest(req);
  res.cookie(OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
    path: '/auth/callback',
    maxAge: STATE_TTL_MS,
  });

  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: getOAuthRedirectUri(req),
    response_type: 'code',
    scope: def.scopes,
    state,
    ...(def.extraAuthParams || {}),
  });

  if (codeVerifier) {
    const challenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    params.set('code_challenge', challenge);
    params.set('code_challenge_method', 'S256');
  }

  return `${def.authUrl}?${params.toString()}`;
}

export function consumeOAuthState(
  state: string | undefined,
  nonceCookie: string | undefined,
  req: Request,
  res: Response
): { provider: OAuthProviderId; codeVerifier?: string; returnTo?: string } | null {
  const secureCookie = detectHttpsRequest(req);
  res.clearCookie(OAUTH_NONCE_COOKIE, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
    path: '/auth/callback',
  });

  if (!state || !nonceCookie) return null;
  const entry = pendingStates.get(state);
  pendingStates.delete(state);
  if (!entry || entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'hex');
  const actualBuf = Buffer.from(sha256Hex(nonceCookie), 'hex');
  if (expectedBuf.length !== actualBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, actualBuf)) return null;

  return { provider: entry.provider, codeVerifier: entry.codeVerifier, returnTo: entry.returnTo };
}

export function saveOAuthLoginCookie(
  userId: string,
  provider: OAuthProviderId,
  req: Request,
  res: Response,
  meta?: { isNewUser?: boolean; emailSentNote?: string; returnTo?: string }
): void {
  pruneExpiredLogins();
  const sid = crypto.randomBytes(32).toString('base64url');
  pendingLogins.set(sha256Hex(sid), {
    userId,
    provider,
    isNewUser: meta?.isNewUser,
    emailSentNote: meta?.emailSentNote,
    returnTo: meta?.returnTo ? sanitizeReturnPath(meta.returnTo) : undefined,
    expiresAt: Date.now() + LOGIN_SESSION_TTL_MS,
  });

  const secureCookie = detectHttpsRequest(req);
  res.cookie(OAUTH_LOGIN_COOKIE, sid, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
    path: '/',
    maxAge: LOGIN_SESSION_TTL_MS,
  });
}

export function consumeOAuthLoginCookie(req: Request, res: Response): PendingOAuthLogin | null {
  const rawSid = (req.cookies as Record<string, string | undefined> | undefined)?.[
    OAUTH_LOGIN_COOKIE
  ];
  const secureCookie = detectHttpsRequest(req);
  res.clearCookie(OAUTH_LOGIN_COOKIE, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: secureCookie ? 'none' : 'lax',
    path: '/',
  });
  if (!rawSid || typeof rawSid !== 'string') return null;

  const hash = sha256Hex(rawSid);
  const entry = pendingLogins.get(hash);
  pendingLogins.delete(hash);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry;
}

export async function exchangeCodeForProfile(
  providerId: OAuthProviderId,
  code: string,
  redirectUri: string,
  codeVerifier?: string
): Promise<{ email: string; name: string; externalId: string }> {
  const def = OAUTH_PROVIDER_DEFS[providerId];
  const creds = getOAuthCredentials(providerId);
  if (!creds.configured) {
    throw new Error(`${def.label} credentials are missing on the server.`);
  }

  const bodyParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Accept: 'application/json',
  };

  if (def.requiresBasicAuth) {
    headers.Authorization = `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64')}`;
  } else {
    bodyParams.set('client_id', creds.clientId);
    bodyParams.set('client_secret', creds.clientSecret);
  }
  if (codeVerifier) {
    bodyParams.set('code_verifier', codeVerifier);
  }

  const tokenRes = await fetch(def.tokenUrl, {
    method: 'POST',
    headers,
    body: bodyParams.toString(),
  });
  const tokenText = await tokenRes.text();
  if (!tokenRes.ok) {
    throw new Error(`${def.label} token exchange failed (${tokenRes.status}).`);
  }

  let tokenJson: Record<string, unknown> = {};
  try {
    tokenJson = JSON.parse(tokenText) as Record<string, unknown>;
  } catch {
    const parsed = new URLSearchParams(tokenText);
    tokenJson = Object.fromEntries(parsed.entries());
  }

  const accessToken = typeof tokenJson.access_token === 'string' ? tokenJson.access_token : '';
  const idToken = typeof tokenJson.id_token === 'string' ? tokenJson.id_token : '';

  if (providerId === 'apple' && idToken) {
    const parts = idToken.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        sub?: string;
        email?: string;
      };
      if (payload.email) {
        return {
          externalId: payload.sub || payload.email,
          email: payload.email.toLowerCase(),
          name: payload.email.split('@')[0],
        };
      }
    }
    throw new Error('Apple did not return an email address.');
  }

  if (!accessToken) {
    throw new Error(`${def.label} did not return an access token.`);
  }

  const profileRes = await fetch(def.userInfoUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      'User-Agent': 'Yadvi-Galaxy-Auth',
    },
  });
  if (!profileRes.ok) {
    throw new Error(`Could not fetch profile from ${def.label} (${profileRes.status}).`);
  }
  const profile = (await profileRes.json()) as Record<string, unknown>;

  if (providerId === 'github') {
    let email = typeof profile.email === 'string' ? profile.email : '';
    if (!email) {
      const emailRes = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          'User-Agent': 'Yadvi-Galaxy-Auth',
        },
      });
      if (emailRes.ok) {
        const list = (await emailRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primary = list.find((e) => e.primary && e.verified) || list.find((e) => e.verified) || list[0];
        if (primary?.email) email = primary.email;
      }
    }
    if (!email) throw new Error('GitHub account has no accessible email address.');
    return {
      externalId: String(profile.id || email),
      email: email.toLowerCase(),
      name: String(profile.name || profile.login || email.split('@')[0]),
    };
  }

  if (providerId === 'microsoft') {
    const email = String(profile.mail || profile.userPrincipalName || '').toLowerCase();
    if (!email) throw new Error('Microsoft account did not return an email address.');
    return {
      externalId: String(profile.id || email),
      email,
      name: String(profile.displayName || email.split('@')[0]),
    };
  }

  if (providerId === 'twitter') {
    const data = (profile.data || profile) as Record<string, unknown>;
    const username = String(data.username || data.id || 'xuser');
    return {
      externalId: String(data.id || username),
      email: `${username}@users.x.yadvigalaxy.local`.toLowerCase(),
      name: String(data.name || username),
    };
  }

  const email = String(profile.email || '').toLowerCase();
  if (!email) {
    throw new Error(`${def.label} account did not share an email address.`);
  }
  const name = String(profile.name || profile.username || profile.given_name || email.split('@')[0]);
  return {
    externalId: String(profile.sub || profile.id || email),
    email,
    name,
  };
}

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOAuthCallbackHtml(
  success: boolean,
  message: string,
  expectedOrigin: string,
  opts?: { isNewUser?: boolean; returnTo?: string }
): string {
  const safeOrigin = JSON.stringify(expectedOrigin);
  const safeMsg = escapeHtmlBasic(message);
  const safeReturnTo = sanitizeReturnPath(opts?.returnTo || '/');
  const redirectTarget = JSON.stringify(
    safeReturnTo + (safeReturnTo.includes('?') ? '&' : '?') + 'oauth_complete=1'
  );
  const payload = JSON.stringify(
    success
      ? { type: 'OAUTH_AUTH_SUCCESS', isNewUser: Boolean(opts?.isNewUser), returnTo: safeReturnTo }
      : { type: 'OAUTH_AUTH_ERROR', error: message }
  );
  const title = success ? 'Sign-in complete' : 'Sign-in failed';
  const accent = success ? '#059669' : '#e11d48';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtmlBasic(title)} — Yadvi Galaxy</title>
<style>
  body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#f8fafc; color:#0f172a; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; }
  .card { background:#fff; border:1px solid #e2e8f0; border-radius:16px; max-width:380px; width:100%; padding:28px; text-align:center; box-shadow:0 12px 32px rgba(15,23,42,0.08); }
  .dot { width:44px; height:44px; border-radius:999px; background:${accent}; color:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:20px; font-weight:700; margin-bottom:14px; }
  h1 { margin:0 0 8px; font-size:18px; }
  p { margin:0 0 18px; font-size:13px; color:#475569; line-height:1.5; }
  button, a.btn { display:inline-block; background:#0f172a; color:#fff; border:0; border-radius:10px; padding:10px 18px; font-weight:600; font-size:13px; text-decoration:none; cursor:pointer; }
</style>
</head>
<body>
  <div class="card">
    <div class="dot">${success ? '✓' : '!'}</div>
    <h1>${escapeHtmlBasic(title)}</h1>
    <p>${safeMsg}</p>
    <button type="button" onclick="try{window.close();}catch(e){} window.location.href=${redirectTarget};">Continue</button>
  </div>
  <script>
    (function () {
      var targetOrigin = ${safeOrigin};
      var message = ${payload};
      var sentToOpener = false;
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(message, targetOrigin);
          sentToOpener = true;
        }
      } catch (e) {}
      try {
        if (window.opener && !window.opener.closed && window.location.origin !== targetOrigin) {
          window.opener.postMessage(message, window.location.origin);
          sentToOpener = true;
        }
      } catch (e) {}
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          var bc = new BroadcastChannel('yadvi_oauth_channel');
          bc.postMessage(message);
          bc.close();
        }
      } catch (e) {}
      if (${success ? 'true' : 'false'}) {
        if (sentToOpener) {
          setTimeout(function () { try { window.close(); } catch (e) {} }, 350);
        } else {
          // Popup opener was severed (e.g. COOP header or full-page redirect flow): return directly to the app
          setTimeout(function () {
            try { window.close(); } catch (e) {}
            window.location.replace(${redirectTarget});
          }, 450);
        }
      }
    })();
  </script>
</body>
</html>`;
}
