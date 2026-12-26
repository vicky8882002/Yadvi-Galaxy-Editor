import type { SiteConfig } from '../types';

/**
 * Upgrades an http:// URL to https:// when SSL asset enforcement is active.
 * Keeps relative paths, data: URIs, and localhost URLs untouched.
 */
export function resolveSslUrl(
  rawUrl: string | undefined | null,
  siteConfig?: Pick<SiteConfig, 'forceSsl' | 'sslUpgradeAssets'> | null
): string {
  if (!rawUrl) return '';
  const url = rawUrl.trim();
  if (!url) return '';
  if (!siteConfig?.forceSsl || !siteConfig?.sslUpgradeAssets) return url;
  if (!/^http:\/\//i.test(url)) return url;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]'
    ) {
      return url;
    }
    parsed.protocol = 'https:';
    return parsed.toString();
  } catch {
    return url;
  }
}
