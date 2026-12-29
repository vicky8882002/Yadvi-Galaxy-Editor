import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type TrafficType = 'organic' | 'referral' | 'social' | 'direct' | 'paid' | 'email';

export interface AnalyticsEvent {
  id: string;
  visitorHash: string;
  eventType: 'pageview' | 'click';
  path: string;
  referrerUrl: string;
  referrerDomain: string;
  trafficType: TrafficType;
  searchEngine: string;
  searchQuery: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  country: string;
  city: string;
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  browser: string;
  os: string;
  createdAt: number;
}

const MAX_EVENTS = 10000;
const memoryCacheByFile = new Map<string, AnalyticsEvent[]>();

function analyticsFile(dataDir: string): string {
  return path.resolve(dataDir, 'analytics_events.json');
}

export function loadAnalyticsEvents(dataDir: string): AnalyticsEvent[] {
  const fp = analyticsFile(dataDir);
  try {
    if (fs.existsSync(fp)) {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(parsed)) {
        const list = parsed.slice(-MAX_EVENTS) as AnalyticsEvent[];
        memoryCacheByFile.set(fp, list);
        return list;
      }
    }
  } catch {
    // Fallback to memory cache if disk read fails
  }
  return memoryCacheByFile.get(fp) ? [...memoryCacheByFile.get(fp)!] : [];
}

export function saveAnalyticsEvents(dataDir: string, events: AnalyticsEvent[]): void {
  const fp = analyticsFile(dataDir);
  const trimmed = events.slice(-MAX_EVENTS);
  memoryCacheByFile.set(fp, trimmed);
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${fp}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(trimmed), 'utf8');
    fs.renameSync(tmp, fp);
  } catch {
    // Non-fatal on read-only containers; in-memory cache + external DB sync keep tracking active
  }
}

export function replaceAnalyticsEvents(dataDir: string, events: AnalyticsEvent[]): void {
  saveAnalyticsEvents(dataDir, events);
}

const SEARCH_ENGINES: Array<{ match: RegExp; name: string; queryParam: string }> = [
  { match: /(^|\.)google\./i, name: 'Google', queryParam: 'q' },
  { match: /(^|\.)bing\.com$/i, name: 'Bing', queryParam: 'q' },
  { match: /(^|\.)duckduckgo\.com$/i, name: 'DuckDuckGo', queryParam: 'q' },
  { match: /(^|\.)yahoo\./i, name: 'Yahoo', queryParam: 'p' },
  { match: /(^|\.)yandex\./i, name: 'Yandex', queryParam: 'text' },
  { match: /(^|\.)baidu\.com$/i, name: 'Baidu', queryParam: 'wd' },
  { match: /(^|\.)search\.brave\.com$/i, name: 'Brave Search', queryParam: 'q' },
  { match: /(^|\.)ecosia\.org$/i, name: 'Ecosia', queryParam: 'q' },
  { match: /(^|\.)startpage\.com$/i, name: 'Startpage', queryParam: 'query' },
  { match: /(^|\.)qwant\.com$/i, name: 'Qwant', queryParam: 'q' },
  { match: /(^|\.)ask\.com$/i, name: 'Ask', queryParam: 'q' },
  { match: /(^|\.)aol\./i, name: 'AOL', queryParam: 'q' },
  { match: /(^|\.)naver\.com$/i, name: 'Naver', queryParam: 'query' },
  { match: /(^|\.)seznam\.cz$/i, name: 'Seznam', queryParam: 'q' },
  { match: /(^|\.)mojeek\.com$/i, name: 'Mojeek', queryParam: 'q' },
];

const SOCIAL_DOMAINS = /(^|\.)(facebook|instagram|twitter|x|t\.co|linkedin|youtube|youtu\.be|tiktok|reddit|pinterest|whatsapp|telegram|t\.me|snapchat|threads\.net|quora)\./i;
const EMAIL_DOMAINS = /(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com|mail\.proton\.me)/i;

function safeUrl(raw: string): URL | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u;
  } catch {
    return null;
  }
}

function parseDeviceBrowserOs(ua: string): {
  deviceType: 'Desktop' | 'Mobile' | 'Tablet';
  browser: string;
  os: string;
} {
  const s = ua || '';
  let deviceType: 'Desktop' | 'Mobile' | 'Tablet' = 'Desktop';
  if (/ipad|tablet|playbook|silk/i.test(s) || (/android/i.test(s) && !/mobile/i.test(s))) {
    deviceType = 'Tablet';
  } else if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(s)) {
    deviceType = 'Mobile';
  }

  let browser = 'Other';
  if (/edg\//i.test(s)) browser = 'Edge';
  else if (/opr\//i.test(s) || /opera/i.test(s)) browser = 'Opera';
  else if (/samsungbrowser/i.test(s)) browser = 'Samsung';
  else if (/firefox|fxios/i.test(s)) browser = 'Firefox';
  else if (/chrome|crios/i.test(s)) browser = 'Chrome';
  else if (/safari/i.test(s)) browser = 'Safari';

  let os = 'Other';
  if (/windows/i.test(s)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(s)) os = 'iOS';
  else if (/android/i.test(s)) os = 'Android';
  else if (/mac os x|macintosh/i.test(s)) os = 'macOS';
  else if (/cros/i.test(s)) os = 'ChromeOS';
  else if (/linux/i.test(s)) os = 'Linux';

  return { deviceType, browser, os };
}

function cleanHeaderValue(raw: unknown, maxLen = 80): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== 'string') return '';
  let decoded = v.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // keep raw
  }
  return decoded.replace(/[\r\n\t<>]/g, '').slice(0, maxLen).trim();
}

export function extractGeoFromHeaders(headers: Record<string, unknown>): {
  country: string;
  city: string;
} {
  const countryRaw =
    cleanHeaderValue(headers['cf-ipcountry'], 64) ||
    cleanHeaderValue(headers['x-vercel-ip-country'], 64) ||
    cleanHeaderValue(headers['x-appengine-country'], 64) ||
    cleanHeaderValue(headers['x-geo-country'], 64) ||
    cleanHeaderValue(headers['x-country-code'], 64);

  const cityRaw =
    cleanHeaderValue(headers['cf-ipcity'], 80) ||
    cleanHeaderValue(headers['x-vercel-ip-city'], 80) ||
    cleanHeaderValue(headers['x-appengine-city'], 80) ||
    cleanHeaderValue(headers['x-geo-city'], 80);

  const country = !countryRaw || countryRaw.toUpperCase() === 'XX' || countryRaw.toUpperCase() === 'T1'
    ? 'Unknown'
    : countryRaw.toUpperCase().length === 2
      ? countryRaw.toUpperCase()
      : countryRaw;

  const city = !cityRaw || cityRaw === '?' ? 'Unknown' : cityRaw;
  return { country, city };
}

export function buildAnalyticsEvent(params: {
  path: string;
  eventType?: 'pageview' | 'click';
  referrer?: string;
  host?: string;
  pageSearch?: string;
  headers: Record<string, unknown>;
  ip: string;
}): AnalyticsEvent {
  const now = Date.now();
  const safePath = String(params.path || '/').split('?')[0].slice(0, 200) || '/';
  const rawRef = String(params.referrer || '').trim().slice(0, 600);
  const refUrl = safeUrl(rawRef);
  const ownHost = String(params.host || '').split(':')[0].toLowerCase().replace(/^www\./, '');
  let referrerDomain = '';
  if (refUrl) {
    const dom = refUrl.hostname.toLowerCase().replace(/^www\./, '');
    if (dom && dom !== ownHost && dom !== 'localhost' && dom !== '127.0.0.1') {
      referrerDomain = dom;
    }
  }

  let utmSource = '';
  let utmMedium = '';
  let utmCampaign = '';
  let hasPaidClickId = false;
  if (params.pageSearch) {
    try {
      const qs = new URLSearchParams(params.pageSearch);
      utmSource = (qs.get('utm_source') || '').trim().slice(0, 80);
      utmMedium = (qs.get('utm_medium') || '').trim().slice(0, 80);
      utmCampaign = (qs.get('utm_campaign') || '').trim().slice(0, 120);
      hasPaidClickId = Boolean(qs.get('gclid') || qs.get('msclkid') || qs.get('fbclid'));
    } catch {
      // ignore malformed query string
    }
  }

  let trafficType: TrafficType = 'direct';
  let searchEngine = '';
  let searchQuery = '';

  const mediumLower = utmMedium.toLowerCase();
  const isPaid =
    hasPaidClickId ||
    /^(cpc|ppc|paid|paid_social|paidsearch|display|banner|ad|ads)$/i.test(mediumLower);

  if (referrerDomain) {
    const engine = SEARCH_ENGINES.find((e) => e.match.test(referrerDomain));
    if (engine) {
      searchEngine = engine.name;
      trafficType = isPaid ? 'paid' : 'organic';
      if (refUrl) {
        searchQuery = (refUrl.searchParams.get(engine.queryParam) || '').trim().slice(0, 160);
      }
    } else if (EMAIL_DOMAINS.test(referrerDomain) || mediumLower === 'email') {
      trafficType = 'email';
    } else if (SOCIAL_DOMAINS.test(referrerDomain) || mediumLower === 'social') {
      trafficType = isPaid ? 'paid' : 'social';
    } else {
      trafficType = isPaid ? 'paid' : 'referral';
    }
  } else if (isPaid) {
    trafficType = 'paid';
    if (/google/i.test(utmSource)) searchEngine = 'Google';
    else if (/bing/i.test(utmSource)) searchEngine = 'Bing';
  } else if (mediumLower === 'organic') {
    trafficType = 'organic';
    if (utmSource) searchEngine = utmSource;
  } else if (mediumLower === 'email') {
    trafficType = 'email';
  } else if (mediumLower === 'social') {
    trafficType = 'social';
  } else if (utmSource) {
    trafficType = 'referral';
    referrerDomain = utmSource.toLowerCase();
  }

  const ua = String(params.headers['user-agent'] || '');
  const { deviceType, browser, os } = parseDeviceBrowserOs(ua);
  const { country, city } = extractGeoFromHeaders(params.headers);

  // Daily-rotated anonymous SHA-256 visitor hash (raw IP is never stored)
  const dayKey = new Date(now).toISOString().slice(0, 10);
  const visitorHash = crypto
    .createHash('sha256')
    .update(`${dayKey}|${params.ip || 'anon'}|${ua.slice(0, 120)}`)
    .digest('hex')
    .slice(0, 16);

  return {
    id: `clk-${now.toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    visitorHash,
    eventType: params.eventType === 'click' ? 'click' : 'pageview',
    path: safePath,
    referrerUrl: referrerDomain ? rawRef : '',
    referrerDomain: referrerDomain || 'direct',
    trafficType,
    searchEngine,
    searchQuery,
    utmSource,
    utmMedium,
    utmCampaign,
    country,
    city,
    deviceType,
    browser,
    os,
    createdAt: now,
  };
}

export function filterAnalyticsEvents(
  events: AnalyticsEvent[],
  opts: { days?: number; trafficType?: string; search?: string }
): AnalyticsEvent[] {
  const days = Number(opts.days || 0);
  const cutoff = days > 0 ? Date.now() - days * 24 * 60 * 60 * 1000 : 0;
  const typeFilter = String(opts.trafficType || 'all').toLowerCase();
  const q = String(opts.search || '').trim().toLowerCase();

  return events.filter((ev) => {
    if (cutoff > 0 && ev.createdAt < cutoff) return false;
    if (typeFilter !== 'all' && ev.trafficType !== typeFilter) return false;
    if (q) {
      const hay = `${ev.path} ${ev.referrerDomain} ${ev.searchEngine} ${ev.searchQuery} ${ev.country} ${ev.city} ${ev.trafficType} ${ev.browser} ${ev.utmCampaign}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function topBuckets(map: Map<string, number>, limit = 12): Array<{ name: string; value: number }> {
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, value]) => ({ name, value }));
}

export function buildAnalyticsSummary(
  allEvents: AnalyticsEvent[],
  opts: { days?: number; trafficType?: string; search?: string; limit?: number }
) {
  const filtered = filterAnalyticsEvents(allEvents, opts);
  const visitors = new Set<string>();
  const bySourceMap = new Map<string, number>();
  const byEngineMap = new Map<string, number>();
  const byCountryMap = new Map<string, number>();
  const byCityMap = new Map<string, number>();
  const byWebsiteMap = new Map<string, number>();
  const byPageMap = new Map<string, number>();
  const byDeviceMap = new Map<string, number>();
  const dailyMap = new Map<
    string,
    { date: string; total: number; organic: number; referral: number; direct: number; social: number; paid: number }
  >();

  let organicClicks = 0;
  let referralClicks = 0;
  let directClicks = 0;
  let socialClicks = 0;
  let paidClicks = 0;
  let emailClicks = 0;

  for (const ev of filtered) {
    visitors.add(ev.visitorHash);
    const label = ev.trafficType.charAt(0).toUpperCase() + ev.trafficType.slice(1);
    bySourceMap.set(label, (bySourceMap.get(label) || 0) + 1);

    if (ev.trafficType === 'organic') organicClicks++;
    else if (ev.trafficType === 'referral') referralClicks++;
    else if (ev.trafficType === 'direct') directClicks++;
    else if (ev.trafficType === 'social') socialClicks++;
    else if (ev.trafficType === 'paid') paidClicks++;
    else if (ev.trafficType === 'email') emailClicks++;

    if (ev.searchEngine) {
      byEngineMap.set(ev.searchEngine, (byEngineMap.get(ev.searchEngine) || 0) + 1);
    }
    byCountryMap.set(ev.country || 'Unknown', (byCountryMap.get(ev.country || 'Unknown') || 0) + 1);
    const cityKey = ev.city && ev.city !== 'Unknown'
      ? `${ev.city}${ev.country && ev.country !== 'Unknown' ? `, ${ev.country}` : ''}`
      : 'Unknown';
    byCityMap.set(cityKey, (byCityMap.get(cityKey) || 0) + 1);
    byWebsiteMap.set(ev.referrerDomain || 'direct', (byWebsiteMap.get(ev.referrerDomain || 'direct') || 0) + 1);
    byPageMap.set(ev.path || '/', (byPageMap.get(ev.path || '/') || 0) + 1);
    byDeviceMap.set(ev.deviceType || 'Desktop', (byDeviceMap.get(ev.deviceType || 'Desktop') || 0) + 1);

    const day = new Date(ev.createdAt).toISOString().slice(0, 10);
    const bucket = dailyMap.get(day) || {
      date: day,
      total: 0,
      organic: 0,
      referral: 0,
      direct: 0,
      social: 0,
      paid: 0,
    };
    bucket.total += 1;
    if (ev.trafficType === 'organic') bucket.organic += 1;
    else if (ev.trafficType === 'referral') bucket.referral += 1;
    else if (ev.trafficType === 'direct') bucket.direct += 1;
    else if (ev.trafficType === 'social') bucket.social += 1;
    else if (ev.trafficType === 'paid') bucket.paid += 1;
    dailyMap.set(day, bucket);
  }

  const timeline = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const recentLimit = Math.max(10, Math.min(500, Number(opts.limit) || 150));
  const recentClicks = [...filtered]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, recentLimit);

  const byEngine = topBuckets(byEngineMap, 10);
  const byCountry = topBuckets(byCountryMap, 10);

  return {
    totalClicks: filtered.length,
    uniqueVisitors: visitors.size,
    organicClicks,
    organicShare: filtered.length > 0 ? Math.round((organicClicks / filtered.length) * 1000) / 10 : 0,
    referralClicks,
    directClicks,
    socialClicks,
    paidClicks,
    emailClicks,
    topSearchEngine: byEngine[0]?.name || '—',
    topCountry: byCountry[0]?.name || '—',
    timeline,
    bySource: topBuckets(bySourceMap, 8),
    bySearchEngine: byEngine,
    byCountry,
    byDevice: topBuckets(byDeviceMap, 5),
    topWebsites: topBuckets(byWebsiteMap, 15),
    topCities: topBuckets(byCityMap, 15),
    topPages: topBuckets(byPageMap, 15),
    recentClicks,
  };
}

function escapeCsvCell(raw: unknown): string {
  let str = String(raw ?? '');
  // Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function analyticsEventsToCsv(events: AnalyticsEvent[]): string {
  const header = [
    'Date & Time (ISO)',
    'Event Type',
    'Page Path',
    'Traffic Type',
    'Website / Referrer',
    'Search Engine',
    'Search Query',
    'Country',
    'City',
    'Device',
    'Browser',
    'OS',
    'UTM Source',
    'UTM Medium',
    'UTM Campaign',
  ];
  const rows = [...events]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((ev) =>
      [
        new Date(ev.createdAt).toISOString(),
        ev.eventType,
        ev.path,
        ev.trafficType,
        ev.referrerDomain,
        ev.searchEngine,
        ev.searchQuery,
        ev.country,
        ev.city,
        ev.deviceType,
        ev.browser,
        ev.os,
        ev.utmSource,
        ev.utmMedium,
        ev.utmCampaign,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  return [header.join(','), ...rows].join('\r\n');
}
