import type mysql from 'mysql2/promise';
import type pg from 'pg';
import type { HeaderMenuItem, SiteConfig } from '../src/types.ts';

export interface EmailTemplateSyncRow {
  id: string;
  label?: string;
  layout?: string;
  subject?: string;
  preheader?: string;
  badgeText?: string;
  greeting?: string;
  heading?: string;
  bodyText?: string;
  secondaryText?: string;
  ctaLabel?: string;
  footerNote?: string;
  brandColor?: string;
  bgColor?: string;
  cardBgColor?: string;
  textColor?: string;
  buttonTextColor?: string;
  logoUrl?: string;
  borderRadius?: number;
  showCodeBox?: boolean;
  fontFamily?: string;
}

export interface FullDbSyncDataset {
  siteConfig: SiteConfig;
  defaultHeaderMenu?: HeaderMenuItem[];
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    phone?: string;
    company?: string;
    notes?: string;
    passwordSalt?: string;
    passwordHash?: string;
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
    createdAt: number;
    updatedAt?: number;
  }>;
  vaultSyncComplete?: boolean;
  vaultFiles?: Array<{
    id: string;
    ownerId: string;
    ownerEmail?: string;
    isGuest?: boolean;
    guestVisitorId?: string;
    originalName: string;
    safeDownloadName: string;
    mimeType: string;
    size: number;
    tool: string;
    createdAt: number;
    expiresAt: number;
    deleteProtected?: boolean;
    shareNonce: string;
    shareActive: boolean;
    fileBase64?: string;
  }>;
  forumData?: {
    categories?: Array<Record<string, any>>;
    tickets?: Array<Record<string, any>>;
    attachments?: Array<{
      id: string;
      ticketId: string;
      replyId: string;
      name: string;
      storedFileName: string;
      mimeType: string;
      size: number;
      sha256: string;
      scanStatus: string;
      isImage: boolean;
      base64Data?: string;
      createdAt: number;
      expiresAt?: number;
      deleteProtected?: boolean;
    }>;
    contactSubmissions?: Array<Record<string, any>>;
  };
  cmsItems: Array<{
    id: string;
    type: string;
    status: string;
    slug: string;
    title: string;
    excerpt?: string;
    contentHtml?: string;
    featuredImage?: string;
    videoUrl?: string;
    category?: string;
    tags?: string[];
    author?: string;
    seoTitle?: string;
    seoDescription?: string;
    showInFooter?: boolean;
    createdAt?: number;
    publishedAt?: number | null;
    updatedAt?: number;
  }>;
  ecommerce: {
    rules: Record<string, any>;
    plans: Array<Record<string, any>>;
    products: Array<Record<string, any>>;
    currencies: Array<Record<string, any>>;
    orders: Array<Record<string, any>>;
    entitlements: Record<string, any>;
    usage?: Record<string, { periodKey: string; count: number; lastDownloadAt?: number }>;
  };
  emailSettings: {
    activeProvider: string;
    fromName: string;
    fromEmail: string;
    replyTo: string;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    mailgunDomain?: string;
    mailgunRegion?: string;
    updatedAt?: number;
  };
  emailTemplates?: Record<string, EmailTemplateSyncRow>;
  authMethods: {
    emailPasswordEnabled: boolean;
    registrationEnabled: boolean;
    forgotPasswordEnabled: boolean;
    magicLinkOtpEnabled: boolean;
    loginDesignId: string;
    oauthProviders: Array<Record<string, any>>;
    updatedAt?: number;
  };
  errorLogs: Array<{
    id: string;
    level: string;
    source?: string;
    path?: string;
    message: string;
    timestamp: number;
  }>;
  backupSyncComplete?: boolean;
  backupSnapshots: Array<{
    id: string;
    reason: string;
    label?: string;
    sizeBytes?: number;
    createdAt: number;
    expiresAt?: number;
    tableCounts?: Record<string, number>;
    snapshotJson?: string;
  }>;
  dbSyncSettings?: {
    enabled: boolean;
    defaultIntervalMinutes: number;
    dailyTimes: string[];
    sourceTargetId: string;
    targetsMeta: Array<Record<string, any>>;
    history?: Array<Record<string, any>>;
    lastBackupAt?: number | null;
    lastSyncAt?: number | null;
    lastSyncSummary?: string;
    lastScheduledRunAt?: number | null;
    lastDailySlotKey?: string;
    updatedAt?: number;
  };
  failoverSettings?: {
    enabled: boolean;
    primaryTargetId: string;
    activeTargetId: string;
    standbyOrder: string[];
    failureThreshold: number;
    autoFailback: boolean;
    checkIntervalSeconds: number;
    lastAutoBackupAt?: number | null;
    health?: Record<string, any>;
    events?: Array<Record<string, any>>;
    updatedAt?: number;
  };
  analyticsEvents?: Array<{
    id: string;
    visitorHash: string;
    eventType: string;
    path: string;
    referrerUrl: string;
    referrerDomain: string;
    trafficType: string;
    searchEngine: string;
    searchQuery: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    country: string;
    city: string;
    deviceType: string;
    browser: string;
    os: string;
    createdAt: number;
  }>;
}

export interface FullDbSyncResult {
  tablesSynced: number;
  rowCounts: Record<string, number>;
  summary: string;
}

function safeJson(val: unknown): string {
  try {
    return JSON.stringify(val ?? null);
  } catch {
    return 'null';
  }
}

function num(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function str(val: unknown, maxLen = 60000): string {
  return String(val ?? '').slice(0, maxLen);
}

interface FlatMenuItem {
  id: string;
  parentId: string;
  sortOrder: number;
  label: string;
  url: string;
  icon: string;
  color: string;
  activeColor: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  openInNewTab: boolean;
  visible: boolean;
  description: string;
}

function flattenHeaderMenu(items: HeaderMenuItem[]): FlatMenuItem[] {
  const rows: FlatMenuItem[] = [];
  const usedIds = new Set<string>();
  const ensureId = (rawId: unknown, fallback: string) => {
    let base = str(rawId || fallback, 120).trim() || fallback;
    if (!usedIds.has(base)) {
      usedIds.add(base);
      return base;
    }
    let idx = 2;
    while (usedIds.has(`${base}-${idx}`)) idx++;
    const next = `${base}-${idx}`.slice(0, 128);
    usedIds.add(next);
    return next;
  };

  items.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const id = ensureId(item.id, `nav-${idx + 1}`);
    rows.push({
      id,
      parentId: '',
      sortOrder: idx,
      label: str(item.label, 120),
      url: str(item.url, 500),
      icon: str(item.icon || '', 64),
      color: str(item.color || '', 32),
      activeColor: str(item.activeColor || '', 32),
      fontFamily: str(item.fontFamily || '', 120),
      fontSize: Math.round(num(item.fontSize, 14)),
      fontWeight: Math.round(num(item.fontWeight, 500)),
      openInNewTab: Boolean(item.openInNewTab),
      visible: item.visible !== false,
      description: str(item.description || '', 500),
    });

    const children = Array.isArray(item.children) ? item.children : [];
    children.forEach((child, cIdx) => {
      if (!child || typeof child !== 'object') return;
      const cid = ensureId(child.id, `${id}-sub-${cIdx + 1}`);
      rows.push({
        id: cid,
        parentId: id,
        sortOrder: cIdx,
        label: str(child.label, 120),
        url: str(child.url, 500),
        icon: str(child.icon || '', 64),
        color: str(child.color || '', 32),
        activeColor: str(child.activeColor || '', 32),
        fontFamily: str(child.fontFamily || '', 120),
        fontSize: Math.round(num(child.fontSize, 13)),
        fontWeight: Math.round(num(child.fontWeight, 500)),
        openInNewTab: Boolean(child.openInNewTab),
        visible: child.visible !== false,
        description: str(child.description || '', 500),
      });
    });
  });

  return rows;
}

function rebuildHeaderMenu(rows: FlatMenuItem[]): HeaderMenuItem[] {
  const roots = rows
    .filter((r) => !r.parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const childrenByParent = new Map<string, FlatMenuItem[]>();
  for (const r of rows) {
    if (!r.parentId) continue;
    const list = childrenByParent.get(r.parentId) || [];
    list.push(r);
    childrenByParent.set(r.parentId, list);
  }
  return roots.map((r) => {
    const kids = (childrenByParent.get(r.id) || []).sort((a, b) => a.sortOrder - b.sortOrder);
    return {
      id: r.id,
      label: r.label,
      url: r.url,
      icon: r.icon || '',
      color: r.color || '',
      activeColor: r.activeColor || '',
      fontFamily: r.fontFamily || '',
      fontSize: r.fontSize || 14,
      fontWeight: r.fontWeight || 500,
      openInNewTab: r.openInNewTab,
      visible: r.visible,
      description: r.description || '',
      children: kids.map((c) => ({
        id: c.id,
        label: c.label,
        url: c.url,
        icon: c.icon || '',
        color: c.color || '',
        activeColor: c.activeColor || '',
        fontFamily: c.fontFamily || '',
        fontSize: c.fontSize || 13,
        fontWeight: c.fontWeight || 500,
        openInNewTab: c.openInNewTab,
        visible: c.visible,
        description: c.description || '',
      })),
    };
  });
}

function summarize(rowCounts: Record<string, number>): FullDbSyncResult {
  const tablesSynced = Object.keys(rowCounts).length;
  const parts: string[] = [];
  if (rowCounts.header_menu_items) parts.push(`${rowCounts.header_menu_items} menu items`);
  if (rowCounts.cms_items) parts.push(`${rowCounts.cms_items} pages/posts`);
  if (rowCounts.tool_seo_overrides) parts.push(`${rowCounts.tool_seo_overrides} tool SEO rows`);
  if (rowCounts.ad_slots) parts.push(`${rowCounts.ad_slots} ad slots`);
  if (rowCounts.users) parts.push(`${rowCounts.users} users`);
  if (rowCounts.customer_profiles) parts.push(`${rowCounts.customer_profiles} profiles`);
  if (rowCounts.vault_files) parts.push(`${rowCounts.vault_files} wallet files`);
  if (rowCounts.forum_tickets) parts.push(`${rowCounts.forum_tickets} tickets`);
  if (rowCounts.forum_attachments) parts.push(`${rowCounts.forum_attachments} attachments`);
  if (rowCounts.ecommerce_plans) parts.push(`${rowCounts.ecommerce_plans} plans`);
  if (rowCounts.ecommerce_products) parts.push(`${rowCounts.ecommerce_products} products`);
  if (rowCounts.ecommerce_currencies) parts.push(`${rowCounts.ecommerce_currencies} currencies`);
  if (rowCounts.ecommerce_orders) parts.push(`${rowCounts.ecommerce_orders} orders`);
  if (rowCounts.download_quota_usage) parts.push(`${rowCounts.download_quota_usage} quota counters`);
  if (rowCounts.analytics_events) parts.push(`${rowCounts.analytics_events} clicks`);
  return {
    tablesSynced,
    rowCounts,
    summary: `${tablesSynced} tables synced${parts.length ? ` (${parts.join(', ')})` : ''}`,
  };
}

/** Safely adds a column to an existing MySQL/MariaDB table (no-op if it already exists). */
async function ensureMysqlColumn(
  conn: mysql.Connection,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  try {
    await conn.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  } catch {
    // Column already exists or older privilege restriction — safe to ignore
  }
}

/** Safely widens an existing MySQL/MariaDB column (e.g. TEXT -> LONGTEXT for base64 logos/images). */
async function tryModifyMysqlColumn(
  conn: mysql.Connection,
  table: string,
  column: string,
  definition: string
): Promise<void> {
  try {
    await conn.execute(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${definition}`);
  } catch {
    // Safe to ignore on fresh tables or restricted privileges
  }
}

/**
 * Creates all 22 normalized relational tables (plus admin_settings managed by caller)
 * covering every website option (theme colors, fonts, menu, logo & selected designs,
 * top bar, popup box, footer links, posts & pages SEO, tool SEO overrides, ad slots,
 * AdSense/ads.txt, SSL, email templates, auth methods, users, store & logs)
 * and upserts the entire non-secret Node.js store into MySQL / MariaDB using parameterized queries.
 */
export async function syncFullSchemaToMysql(
  conn: mysql.Connection,
  data: FullDbSyncDataset
): Promise<FullDbSyncResult> {
  const now = Date.now();
  const rowCounts: Record<string, number> = {};
  const sc = data.siteConfig;
  const loginDesignId = str(data.authMethods?.loginDesignId || sc.loginDesignId || 'design-001', 64);
  const popup = sc.popupConfig;
  const topBar = sc.topBarConfig;
  const popupDesignId = str(popup?.designId || 'popup-001', 64);
  const menuSource = Array.isArray(sc.headerMenu) && sc.headerMenu.length > 0
    ? sc.headerMenu
    : Array.isArray(data.defaultHeaderMenu)
      ? data.defaultHeaderMenu
      : [];
  const flatMenu = flattenHeaderMenu(menuSource);

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS site_config (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      brand_name VARCHAR(120) NOT NULL DEFAULT '',
      brand_first VARCHAR(80) NOT NULL DEFAULT '',
      brand_accent VARCHAR(80) NOT NULL DEFAULT '',
      contact_email VARCHAR(190) NOT NULL DEFAULT '',
      accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
      logo_url LONGTEXT NULL,
      login_design_id VARCHAR(64) NOT NULL DEFAULT 'design-001',
      popup_design_id VARCHAR(64) NOT NULL DEFAULT 'popup-001',
      announcement_enabled TINYINT(1) NOT NULL DEFAULT 0,
      announcement_text VARCHAR(255) NOT NULL DEFAULT '',
      announcement_url TEXT NULL,
      hero_badge VARCHAR(255) NOT NULL DEFAULT '',
      hero_title VARCHAR(255) NOT NULL DEFAULT '',
      hero_subtitle TEXT NULL,
      hero_primary_cta VARCHAR(120) NOT NULL DEFAULT '',
      hero_secondary_cta VARCHAR(120) NOT NULL DEFAULT '',
      hero_image_url LONGTEXT NULL,
      footer_tagline TEXT NULL,
      footer_copyright VARCHAR(255) NOT NULL DEFAULT '',
      seo_default_title VARCHAR(255) NOT NULL DEFAULT '',
      seo_default_description TEXT NULL,
      force_ssl TINYINT(1) NOT NULL DEFAULT 0,
      ssl_upgrade_assets TINYINT(1) NOT NULL DEFAULT 0,
      ssl_hsts_enabled TINYINT(1) NOT NULL DEFAULT 0,
      adsense_enabled TINYINT(1) NOT NULL DEFAULT 0,
      adsense_client_id VARCHAR(64) NOT NULL DEFAULT '',
      ads_txt_content LONGTEXT NULL,
      config_json LONGTEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS site_theme_design (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
      brand_name VARCHAR(120) NOT NULL DEFAULT '',
      brand_first VARCHAR(80) NOT NULL DEFAULT '',
      brand_accent VARCHAR(80) NOT NULL DEFAULT '',
      logo_url LONGTEXT NULL,
      login_design_id VARCHAR(64) NOT NULL DEFAULT 'design-001',
      popup_design_id VARCHAR(64) NOT NULL DEFAULT 'popup-001',
      announcement_enabled TINYINT(1) NOT NULL DEFAULT 0,
      announcement_text VARCHAR(255) NOT NULL DEFAULT '',
      announcement_url TEXT NULL,
      hero_badge VARCHAR(255) NOT NULL DEFAULT '',
      hero_title VARCHAR(255) NOT NULL DEFAULT '',
      hero_subtitle TEXT NULL,
      hero_primary_cta VARCHAR(120) NOT NULL DEFAULT '',
      hero_secondary_cta VARCHAR(120) NOT NULL DEFAULT '',
      hero_image_url LONGTEXT NULL,
      footer_tagline TEXT NULL,
      footer_copyright VARCHAR(255) NOT NULL DEFAULT '',
      contact_email VARCHAR(190) NOT NULL DEFAULT '',
      seo_default_title VARCHAR(255) NOT NULL DEFAULT '',
      seo_default_description TEXT NULL,
      force_ssl TINYINT(1) NOT NULL DEFAULT 0,
      ssl_upgrade_assets TINYINT(1) NOT NULL DEFAULT 0,
      ssl_hsts_enabled TINYINT(1) NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS site_logo_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      brand_name VARCHAR(120) NOT NULL DEFAULT '',
      brand_first VARCHAR(80) NOT NULL DEFAULT '',
      brand_accent VARCHAR(80) NOT NULL DEFAULT '',
      accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
      logo_url LONGTEXT NULL,
      favicon_url LONGTEXT NULL,
      logo_image_enabled TINYINT(1) NOT NULL DEFAULT 1,
      logo_text_enabled TINYINT(1) NOT NULL DEFAULT 1,
      logo_text_position VARCHAR(16) NOT NULL DEFAULT 'right',
      logo_text_first_color VARCHAR(32) NOT NULL DEFAULT '',
      logo_text_accent_color VARCHAR(32) NOT NULL DEFAULT '',
      logo_font_family VARCHAR(120) NOT NULL DEFAULT '',
      logo_font_size INT NOT NULL DEFAULT 20,
      logo_font_weight VARCHAR(16) NOT NULL DEFAULT '800',
      logo_tagline_enabled TINYINT(1) NOT NULL DEFAULT 0,
      logo_tagline_text VARCHAR(160) NOT NULL DEFAULT '',
      logo_tagline_color VARCHAR(32) NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS top_bar_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      welcome_text VARCHAR(255) NOT NULL DEFAULT '',
      link_url TEXT NULL,
      bg_color VARCHAR(32) NOT NULL DEFAULT '#0f172a',
      text_color VARCHAR(32) NOT NULL DEFAULT '#ffffff',
      show_translator TINYINT(1) NOT NULL DEFAULT 1,
      show_currency_switcher TINYINT(1) NOT NULL DEFAULT 1,
      show_cart_button TINYINT(1) NOT NULL DEFAULT 1,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS popup_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      design_id VARCHAR(64) NOT NULL DEFAULT 'popup-001',
      badge_text VARCHAR(120) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      body TEXT NULL,
      image_url TEXT NULL,
      coupon_code VARCHAR(80) NOT NULL DEFAULT '',
      primary_cta_label VARCHAR(120) NOT NULL DEFAULT '',
      primary_cta_url TEXT NULL,
      dismiss_label VARCHAR(80) NOT NULL DEFAULT '',
      trigger_type VARCHAR(32) NOT NULL DEFAULT 'delay',
      delay_seconds INT NOT NULL DEFAULT 4,
      frequency VARCHAR(32) NOT NULL DEFAULT 'once_per_session',
      target_pages VARCHAR(32) NOT NULL DEFAULT 'all',
      show_backdrop TINYINT(1) NOT NULL DEFAULT 1,
      custom_primary_color VARCHAR(32) NOT NULL DEFAULT '',
      custom_bg_color VARCHAR(32) NOT NULL DEFAULT '',
      custom_text_color VARCHAR(32) NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS header_menu_items (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      parent_id VARCHAR(128) NOT NULL DEFAULT '',
      sort_order INT NOT NULL DEFAULT 0,
      label VARCHAR(120) NOT NULL DEFAULT '',
      url TEXT NOT NULL,
      icon VARCHAR(64) NOT NULL DEFAULT '',
      color VARCHAR(32) NOT NULL DEFAULT '',
      active_color VARCHAR(32) NOT NULL DEFAULT '',
      font_family VARCHAR(120) NOT NULL DEFAULT '',
      font_size INT NOT NULL DEFAULT 14,
      font_weight INT NOT NULL DEFAULT 500,
      open_in_new_tab TINYINT(1) NOT NULL DEFAULT 0,
      visible TINYINT(1) NOT NULL DEFAULT 1,
      description VARCHAR(500) NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS footer_links (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      sort_order INT NOT NULL DEFAULT 0,
      label VARCHAR(120) NOT NULL DEFAULT '',
      url TEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS tool_seo_overrides (
      tool_key VARCHAR(128) NOT NULL PRIMARY KEY,
      title VARCHAR(255) NOT NULL DEFAULT '',
      slug VARCHAR(128) NOT NULL DEFAULT '',
      description TEXT NULL,
      seo_title VARCHAR(255) NOT NULL DEFAULT '',
      seo_description TEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ad_slots (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      label VARCHAR(190) NOT NULL DEFAULT '',
      shortcode VARCHAR(120) NOT NULL DEFAULT '',
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      slot_id VARCHAR(120) NOT NULL DEFAULT '',
      format VARCHAR(32) NOT NULL DEFAULT 'auto',
      full_width_responsive TINYINT(1) NOT NULL DEFAULT 1,
      house_title VARCHAR(255) NOT NULL DEFAULT '',
      house_url TEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ads_txt_entries (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      adsense_enabled TINYINT(1) NOT NULL DEFAULT 0,
      adsense_client_id VARCHAR(64) NOT NULL DEFAULT '',
      ads_txt_content LONGTEXT NULL,
      ad_slots_json LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS google_ads_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      publisher_client_id VARCHAR(64) NOT NULL DEFAULT '',
      publisher_pub_id VARCHAR(64) NOT NULL DEFAULT '',
      ads_txt_content LONGTEXT NULL,
      enabled_slots_count INT NOT NULL DEFAULT 0,
      total_slots_count INT NOT NULL DEFAULT 0,
      ad_slots_json LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS email_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      active_provider VARCHAR(64) NOT NULL DEFAULT 'preview_outbox',
      from_name VARCHAR(120) NOT NULL DEFAULT '',
      from_email VARCHAR(190) NOT NULL DEFAULT '',
      reply_to VARCHAR(190) NOT NULL DEFAULT '',
      smtp_host VARCHAR(190) NOT NULL DEFAULT '',
      smtp_port INT NOT NULL DEFAULT 587,
      smtp_secure TINYINT(1) NOT NULL DEFAULT 0,
      mailgun_domain VARCHAR(190) NOT NULL DEFAULT '',
      mailgun_region VARCHAR(16) NOT NULL DEFAULT 'us',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS email_templates (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      label VARCHAR(120) NOT NULL DEFAULT '',
      layout VARCHAR(64) NOT NULL DEFAULT 'clean',
      subject VARCHAR(255) NOT NULL DEFAULT '',
      preheader VARCHAR(255) NOT NULL DEFAULT '',
      badge_text VARCHAR(120) NOT NULL DEFAULT '',
      greeting VARCHAR(160) NOT NULL DEFAULT '',
      heading VARCHAR(255) NOT NULL DEFAULT '',
      body_text TEXT NULL,
      secondary_text TEXT NULL,
      cta_label VARCHAR(120) NOT NULL DEFAULT '',
      footer_note TEXT NULL,
      brand_color VARCHAR(32) NOT NULL DEFAULT '#e11d48',
      bg_color VARCHAR(32) NOT NULL DEFAULT '#f8fafc',
      card_bg_color VARCHAR(32) NOT NULL DEFAULT '#ffffff',
      text_color VARCHAR(32) NOT NULL DEFAULT '#0f172a',
      button_text_color VARCHAR(32) NOT NULL DEFAULT '#ffffff',
      logo_url LONGTEXT NULL,
      border_radius INT NOT NULL DEFAULT 14,
      show_code_box TINYINT(1) NOT NULL DEFAULT 0,
      font_family VARCHAR(64) NOT NULL DEFAULT 'system',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS auth_methods (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      email_password_enabled TINYINT(1) NOT NULL DEFAULT 1,
      registration_enabled TINYINT(1) NOT NULL DEFAULT 1,
      forgot_password_enabled TINYINT(1) NOT NULL DEFAULT 1,
      magic_link_otp_enabled TINYINT(1) NOT NULL DEFAULT 1,
      login_design_id VARCHAR(64) NOT NULL DEFAULT 'design-001',
      oauth_providers_json LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      name VARCHAR(190) NOT NULL DEFAULT '',
      email VARCHAR(190) NOT NULL DEFAULT '',
      role VARCHAR(32) NOT NULL DEFAULT 'customer',
      phone VARCHAR(64) NOT NULL DEFAULT '',
      company VARCHAR(190) NOT NULL DEFAULT '',
      notes TEXT NULL,
      password_salt VARCHAR(128) NOT NULL DEFAULT '',
      password_hash VARCHAR(256) NOT NULL DEFAULT '',
      job_title VARCHAR(120) NOT NULL DEFAULT '',
      website VARCHAR(255) NOT NULL DEFAULT '',
      address VARCHAR(255) NOT NULL DEFAULT '',
      city VARCHAR(100) NOT NULL DEFAULT '',
      state VARCHAR(100) NOT NULL DEFAULT '',
      country VARCHAR(100) NOT NULL DEFAULT '',
      postal_code VARCHAR(32) NOT NULL DEFAULT '',
      tax_id VARCHAR(80) NOT NULL DEFAULT '',
      bio TEXT NULL,
      avatar_url LONGTEXT NULL,
      custom_fields_json LONGTEXT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS customer_profiles (
      user_id VARCHAR(128) NOT NULL PRIMARY KEY,
      email VARCHAR(190) NOT NULL DEFAULT '',
      full_name VARCHAR(190) NOT NULL DEFAULT '',
      phone VARCHAR(64) NOT NULL DEFAULT '',
      company VARCHAR(190) NOT NULL DEFAULT '',
      job_title VARCHAR(120) NOT NULL DEFAULT '',
      website VARCHAR(255) NOT NULL DEFAULT '',
      address VARCHAR(255) NOT NULL DEFAULT '',
      city VARCHAR(100) NOT NULL DEFAULT '',
      state VARCHAR(100) NOT NULL DEFAULT '',
      country VARCHAR(100) NOT NULL DEFAULT '',
      postal_code VARCHAR(32) NOT NULL DEFAULT '',
      tax_id VARCHAR(80) NOT NULL DEFAULT '',
      bio TEXT NULL,
      notes TEXT NULL,
      avatar_url LONGTEXT NULL,
      custom_fields_json LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS vault_files (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      owner_id VARCHAR(128) NOT NULL DEFAULT '',
      owner_email VARCHAR(190) NOT NULL DEFAULT '',
      is_guest TINYINT(1) NOT NULL DEFAULT 0,
      guest_visitor_id VARCHAR(128) NOT NULL DEFAULT '',
      original_name VARCHAR(255) NOT NULL DEFAULT '',
      safe_download_name VARCHAR(255) NOT NULL DEFAULT '',
      mime_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
      size_bytes BIGINT NOT NULL DEFAULT 0,
      tool VARCHAR(64) NOT NULL DEFAULT 'wallet',
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      retention_days INT NOT NULL DEFAULT 30,
      delete_protected TINYINT(1) NOT NULL DEFAULT 1,
      share_nonce VARCHAR(128) NOT NULL DEFAULT '',
      share_active TINYINT(1) NOT NULL DEFAULT 0,
      file_base64 LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS forum_categories (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      name VARCHAR(120) NOT NULL DEFAULT '',
      slug VARCHAR(128) NOT NULL DEFAULT '',
      description TEXT NULL,
      color VARCHAR(32) NOT NULL DEFAULT 'indigo',
      sort_order INT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS forum_tickets (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      ticket_number VARCHAR(64) NOT NULL DEFAULT '',
      category_id VARCHAR(128) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      priority VARCHAR(32) NOT NULL DEFAULT 'normal',
      visibility VARCHAR(32) NOT NULL DEFAULT 'public',
      pinned TINYINT(1) NOT NULL DEFAULT 0,
      author_id VARCHAR(128) NOT NULL DEFAULT '',
      author_name VARCHAR(190) NOT NULL DEFAULT '',
      author_email VARCHAR(190) NOT NULL DEFAULT '',
      data_json LONGTEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS forum_attachments (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      ticket_id VARCHAR(128) NOT NULL DEFAULT '',
      reply_id VARCHAR(128) NOT NULL DEFAULT '',
      original_name VARCHAR(255) NOT NULL DEFAULT '',
      stored_file_name VARCHAR(255) NOT NULL DEFAULT '',
      mime_type VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
      size_bytes BIGINT NOT NULL DEFAULT 0,
      sha256 VARCHAR(128) NOT NULL DEFAULT '',
      scan_status VARCHAR(32) NOT NULL DEFAULT 'clean',
      is_image TINYINT(1) NOT NULL DEFAULT 0,
      file_base64 LONGTEXT NULL,
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL DEFAULT 0,
      retention_days INT NOT NULL DEFAULT 30,
      delete_protected TINYINT(1) NOT NULL DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS contact_submissions (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      name VARCHAR(190) NOT NULL DEFAULT '',
      email VARCHAR(190) NOT NULL DEFAULT '',
      phone VARCHAR(64) NOT NULL DEFAULT '',
      subject VARCHAR(255) NOT NULL DEFAULT '',
      message TEXT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'new',
      created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS cms_items (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      type VARCHAR(32) NOT NULL DEFAULT 'post',
      status VARCHAR(32) NOT NULL DEFAULT 'draft',
      slug VARCHAR(128) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      excerpt TEXT NULL,
      content_html LONGTEXT NULL,
      featured_image TEXT NULL,
      video_url TEXT NULL,
      category VARCHAR(100) NOT NULL DEFAULT '',
      tags_json TEXT NULL,
      author VARCHAR(120) NOT NULL DEFAULT 'Admin',
      seo_title VARCHAR(255) NOT NULL DEFAULT '',
      seo_description TEXT NULL,
      show_in_footer TINYINT(1) NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL DEFAULT 0,
      published_at BIGINT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_rules (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      currency_code VARCHAR(12) NOT NULL DEFAULT 'USD',
      currency_symbol VARCHAR(12) NOT NULL DEFAULT '$',
      one_time_unlock_price DOUBLE NOT NULL DEFAULT 0,
      high_compression_price DOUBLE NOT NULL DEFAULT 0,
      subscription_enabled TINYINT(1) NOT NULL DEFAULT 0,
      guest_free_limit INT NOT NULL DEFAULT 3,
      login_required_after_guest TINYINT(1) NOT NULL DEFAULT 1,
      free_quota_limit INT NOT NULL DEFAULT 3,
      free_quota_period VARCHAR(32) NOT NULL DEFAULT 'day',
      rules_json LONGTEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_plans (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      slug VARCHAR(128) NOT NULL DEFAULT '',
      name VARCHAR(190) NOT NULL DEFAULT '',
      price DOUBLE NOT NULL DEFAULT 0,
      billing_interval VARCHAR(32) NOT NULL DEFAULT 'month',
      active TINYINT(1) NOT NULL DEFAULT 1,
      featured TINYINT(1) NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      data_json LONGTEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_products (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      slug VARCHAR(128) NOT NULL DEFAULT '',
      sku VARCHAR(128) NOT NULL DEFAULT '',
      name VARCHAR(190) NOT NULL DEFAULT '',
      category VARCHAR(128) NOT NULL DEFAULT '',
      type VARCHAR(32) NOT NULL DEFAULT 'digital',
      price DOUBLE NOT NULL DEFAULT 0,
      compare_price DOUBLE NULL,
      active TINYINT(1) NOT NULL DEFAULT 1,
      has_subscription_override TINYINT(1) NOT NULL DEFAULT 0,
      data_json LONGTEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_currencies (
      code VARCHAR(12) NOT NULL PRIMARY KEY,
      name VARCHAR(120) NOT NULL DEFAULT '',
      symbol VARCHAR(16) NOT NULL DEFAULT '',
      rate_from_usd DOUBLE NOT NULL DEFAULT 1,
      decimals INT NOT NULL DEFAULT 2,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      is_default TINYINT(1) NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_orders (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      order_number VARCHAR(64) NOT NULL DEFAULT '',
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      customer_name VARCHAR(190) NOT NULL DEFAULT '',
      customer_email VARCHAR(190) NOT NULL DEFAULT '',
      currency_code VARCHAR(12) NOT NULL DEFAULT 'USD',
      total DOUBLE NOT NULL DEFAULT 0,
      payment_method VARCHAR(64) NOT NULL DEFAULT '',
      items_json LONGTEXT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS ecommerce_entitlements (
      member_key VARCHAR(190) NOT NULL PRIMARY KEY,
      email VARCHAR(190) NOT NULL DEFAULT '',
      name VARCHAR(190) NOT NULL DEFAULT '',
      plan_id VARCHAR(128) NOT NULL DEFAULT '',
      credits INT NOT NULL DEFAULT 0,
      single_unlocks INT NOT NULL DEFAULT 0,
      expires_at BIGINT NULL,
      data_json LONGTEXT NOT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS download_quota_usage (
      member_key VARCHAR(190) NOT NULL PRIMARY KEY,
      is_guest TINYINT(1) NOT NULL DEFAULT 1,
      period_key VARCHAR(32) NOT NULL DEFAULT '',
      used_count INT NOT NULL DEFAULT 0,
      last_download_at BIGINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS error_logs (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      level VARCHAR(32) NOT NULL DEFAULT 'error',
      source VARCHAR(64) NOT NULL DEFAULT 'server',
      path VARCHAR(255) NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS backup_snapshots (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      reason VARCHAR(64) NOT NULL DEFAULT 'manual',
      label VARCHAR(255) NOT NULL DEFAULT '',
      size_bytes BIGINT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL DEFAULT 0,
      table_counts_json TEXT NULL,
      snapshot_json LONGTEXT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS db_sync_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      schedule_enabled TINYINT(1) NOT NULL DEFAULT 0,
      default_interval_minutes INT NOT NULL DEFAULT 15,
      daily_times_json TEXT NULL,
      source_target_id VARCHAR(128) NOT NULL DEFAULT 'local',
      targets_meta_json LONGTEXT NULL,
      history_json LONGTEXT NULL,
      last_backup_at BIGINT NULL,
      last_sync_at BIGINT NULL,
      last_sync_summary VARCHAR(255) NOT NULL DEFAULT '',
      last_scheduled_run_at BIGINT NULL,
      last_daily_slot_key VARCHAR(64) NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS backup_failover_settings (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      primary_target_id VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
      active_target_id VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
      standby_order_json TEXT NULL,
      failure_threshold INT NOT NULL DEFAULT 2,
      auto_failback TINYINT(1) NOT NULL DEFAULT 1,
      check_interval_seconds INT NOT NULL DEFAULT 60,
      last_auto_backup_at BIGINT NULL,
      health_json LONGTEXT NULL,
      events_json LONGTEXT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

    `CREATE TABLE IF NOT EXISTS analytics_events (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      visitor_hash VARCHAR(32) NOT NULL DEFAULT '',
      event_type VARCHAR(24) NOT NULL DEFAULT 'pageview',
      path VARCHAR(255) NOT NULL DEFAULT '/',
      referrer_url TEXT NULL,
      referrer_domain VARCHAR(190) NOT NULL DEFAULT 'direct',
      traffic_type VARCHAR(32) NOT NULL DEFAULT 'direct',
      search_engine VARCHAR(64) NOT NULL DEFAULT '',
      search_query VARCHAR(190) NOT NULL DEFAULT '',
      utm_source VARCHAR(100) NOT NULL DEFAULT '',
      utm_medium VARCHAR(100) NOT NULL DEFAULT '',
      utm_campaign VARCHAR(140) NOT NULL DEFAULT '',
      country VARCHAR(64) NOT NULL DEFAULT 'Unknown',
      city VARCHAR(100) NOT NULL DEFAULT 'Unknown',
      device_type VARCHAR(24) NOT NULL DEFAULT 'Desktop',
      browser VARCHAR(48) NOT NULL DEFAULT 'Other',
      os VARCHAR(48) NOT NULL DEFAULT 'Other',
      created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,
  ];

  for (const ddl of ddlStatements) {
    await conn.execute(ddl);
  }

  // Upgrade older existing MySQL/MariaDB tables safely so new columns exist before upsert.
  const siteConfigCols: Array<[string, string]> = [
    ['brand_first', "VARCHAR(80) NOT NULL DEFAULT ''"],
    ['brand_accent', "VARCHAR(80) NOT NULL DEFAULT ''"],
    ['logo_url', 'LONGTEXT NULL'],
    ['login_design_id', "VARCHAR(64) NOT NULL DEFAULT 'design-001'"],
    ['popup_design_id', "VARCHAR(64) NOT NULL DEFAULT 'popup-001'"],
    ['announcement_enabled', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['announcement_text', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['announcement_url', 'TEXT NULL'],
    ['hero_badge', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['hero_title', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['hero_subtitle', 'TEXT NULL'],
    ['hero_primary_cta', "VARCHAR(120) NOT NULL DEFAULT ''"],
    ['hero_secondary_cta', "VARCHAR(120) NOT NULL DEFAULT ''"],
    ['hero_image_url', 'LONGTEXT NULL'],
    ['footer_tagline', 'TEXT NULL'],
    ['footer_copyright', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['seo_default_title', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['seo_default_description', 'TEXT NULL'],
    ['force_ssl', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['ssl_upgrade_assets', 'TINYINT(1) NOT NULL DEFAULT 0'],
    ['ssl_hsts_enabled', 'TINYINT(1) NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of siteConfigCols) {
    await ensureMysqlColumn(conn, 'site_config', col, def);
  }
  await tryModifyMysqlColumn(conn, 'site_config', 'logo_url', 'LONGTEXT NULL');
  await tryModifyMysqlColumn(conn, 'site_config', 'hero_image_url', 'LONGTEXT NULL');
  await tryModifyMysqlColumn(conn, 'site_theme_design', 'logo_url', 'LONGTEXT NULL');
  await tryModifyMysqlColumn(conn, 'site_theme_design', 'hero_image_url', 'LONGTEXT NULL');
  await tryModifyMysqlColumn(conn, 'email_templates', 'logo_url', 'LONGTEXT NULL');

  const usersCols: Array<[string, string]> = [
    ['password_salt', "VARCHAR(128) NOT NULL DEFAULT ''"],
    ['password_hash', "VARCHAR(256) NOT NULL DEFAULT ''"],
    ['job_title', "VARCHAR(120) NOT NULL DEFAULT ''"],
    ['website', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['address', "VARCHAR(255) NOT NULL DEFAULT ''"],
    ['city', "VARCHAR(100) NOT NULL DEFAULT ''"],
    ['state', "VARCHAR(100) NOT NULL DEFAULT ''"],
    ['country', "VARCHAR(100) NOT NULL DEFAULT ''"],
    ['postal_code', "VARCHAR(32) NOT NULL DEFAULT ''"],
    ['tax_id', "VARCHAR(80) NOT NULL DEFAULT ''"],
    ['bio', 'TEXT NULL'],
    ['avatar_url', 'LONGTEXT NULL'],
    ['custom_fields_json', 'LONGTEXT NULL'],
    ['updated_at', 'BIGINT NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of usersCols) {
    await ensureMysqlColumn(conn, 'users', col, def);
  }

  await ensureMysqlColumn(conn, 'cms_items', 'video_url', 'TEXT NULL');
  await ensureMysqlColumn(conn, 'cms_items', 'author', "VARCHAR(120) NOT NULL DEFAULT 'Admin'");
  await ensureMysqlColumn(conn, 'cms_items', 'show_in_footer', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureMysqlColumn(conn, 'cms_items', 'created_at', 'BIGINT NOT NULL DEFAULT 0');

  await ensureMysqlColumn(conn, 'ecommerce_rules', 'subscription_enabled', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureMysqlColumn(conn, 'ecommerce_rules', 'guest_free_limit', 'INT NOT NULL DEFAULT 3');
  await ensureMysqlColumn(conn, 'ecommerce_rules', 'login_required_after_guest', 'TINYINT(1) NOT NULL DEFAULT 1');

  await ensureMysqlColumn(conn, 'vault_files', 'is_guest', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureMysqlColumn(conn, 'vault_files', 'guest_visitor_id', "VARCHAR(128) NOT NULL DEFAULT ''");
  await ensureMysqlColumn(conn, 'vault_files', 'retention_days', 'INT NOT NULL DEFAULT 30');
  await ensureMysqlColumn(conn, 'vault_files', 'delete_protected', 'TINYINT(1) NOT NULL DEFAULT 1');

  await ensureMysqlColumn(conn, 'forum_attachments', 'expires_at', 'BIGINT NOT NULL DEFAULT 0');
  await ensureMysqlColumn(conn, 'forum_attachments', 'retention_days', 'INT NOT NULL DEFAULT 30');
  await ensureMysqlColumn(conn, 'forum_attachments', 'delete_protected', 'TINYINT(1) NOT NULL DEFAULT 1');

  await ensureMysqlColumn(conn, 'backup_snapshots', 'expires_at', 'BIGINT NOT NULL DEFAULT 0');
  await ensureMysqlColumn(conn, 'backup_snapshots', 'table_counts_json', 'TEXT NULL');
  await ensureMysqlColumn(conn, 'backup_snapshots', 'snapshot_json', 'LONGTEXT NULL');
  await ensureMysqlColumn(conn, 'db_sync_settings', 'history_json', 'LONGTEXT NULL');
  await ensureMysqlColumn(conn, 'db_sync_settings', 'last_backup_at', 'BIGINT NULL');
  await ensureMysqlColumn(conn, 'db_sync_settings', 'last_sync_at', 'BIGINT NULL');
  await ensureMysqlColumn(conn, 'db_sync_settings', 'last_sync_summary', "VARCHAR(255) NOT NULL DEFAULT ''");
  await ensureMysqlColumn(conn, 'db_sync_settings', 'last_scheduled_run_at', 'BIGINT NULL');
  await ensureMysqlColumn(conn, 'db_sync_settings', 'last_daily_slot_key', "VARCHAR(64) NOT NULL DEFAULT ''");
  await ensureMysqlColumn(conn, 'backup_failover_settings', 'last_auto_backup_at', 'BIGINT NULL');
  await ensureMysqlColumn(conn, 'backup_failover_settings', 'health_json', 'LONGTEXT NULL');
  await ensureMysqlColumn(conn, 'backup_failover_settings', 'events_json', 'LONGTEXT NULL');

  const siteUpdated = num(sc.updatedAt, now);

  // 1. site_config (full snapshot + individual columns)
  await conn.execute(
    `INSERT INTO site_config (
      id, brand_name, brand_first, brand_accent, contact_email, accent_color, logo_url,
      login_design_id, popup_design_id, announcement_enabled, announcement_text, announcement_url,
      hero_badge, hero_title, hero_subtitle, hero_primary_cta, hero_secondary_cta, hero_image_url,
      footer_tagline, footer_copyright, seo_default_title, seo_default_description,
      force_ssl, ssl_upgrade_assets, ssl_hsts_enabled,
      adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE
      brand_name=VALUES(brand_name), brand_first=VALUES(brand_first), brand_accent=VALUES(brand_accent),
      contact_email=VALUES(contact_email), accent_color=VALUES(accent_color), logo_url=VALUES(logo_url),
      login_design_id=VALUES(login_design_id), popup_design_id=VALUES(popup_design_id),
      announcement_enabled=VALUES(announcement_enabled), announcement_text=VALUES(announcement_text), announcement_url=VALUES(announcement_url),
      hero_badge=VALUES(hero_badge), hero_title=VALUES(hero_title), hero_subtitle=VALUES(hero_subtitle),
      hero_primary_cta=VALUES(hero_primary_cta), hero_secondary_cta=VALUES(hero_secondary_cta), hero_image_url=VALUES(hero_image_url),
      footer_tagline=VALUES(footer_tagline), footer_copyright=VALUES(footer_copyright),
      seo_default_title=VALUES(seo_default_title), seo_default_description=VALUES(seo_default_description),
      force_ssl=VALUES(force_ssl), ssl_upgrade_assets=VALUES(ssl_upgrade_assets), ssl_hsts_enabled=VALUES(ssl_hsts_enabled),
      adsense_enabled=VALUES(adsense_enabled), adsense_client_id=VALUES(adsense_client_id), ads_txt_content=VALUES(ads_txt_content),
      config_json=VALUES(config_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      str(sc.brandName, 120),
      str(sc.brandFirst, 80),
      str(sc.brandAccent, 80),
      str(sc.contactEmail, 190),
      str(sc.accentColor, 32),
      str(sc.logoUrl || '', 2_000_000),
      loginDesignId,
      popupDesignId,
      sc.announcementEnabled ? 1 : 0,
      str(sc.announcementText || '', 255),
      str(sc.announcementUrl || '', 2000),
      str(sc.heroBadge || '', 255),
      str(sc.heroTitle || '', 255),
      str(sc.heroSubtitle || '', 2000),
      str(sc.heroPrimaryCta || '', 120),
      str(sc.heroSecondaryCta || '', 120),
      str(sc.heroImageUrl || '', 2_000_000),
      str(sc.footerTagline || '', 2000),
      str(sc.footerCopyright || '', 255),
      str(sc.seoDefaultTitle || '', 255),
      str(sc.seoDefaultDescription || '', 2000),
      sc.forceSsl ? 1 : 0,
      sc.sslUpgradeAssets ? 1 : 0,
      sc.sslHstsEnabled ? 1 : 0,
      sc.adsenseEnabled ? 1 : 0,
      str(sc.adsenseClientId, 64),
      str(sc.adsTxtContent || ''),
      safeJson(sc),
      siteUpdated,
    ]
  );
  rowCounts.site_config = 1;

  // 2. site_theme_design (clean dedicated table for colors, logo, designs, hero, SEO & SSL)
  await conn.execute(
    `INSERT INTO site_theme_design (
      id, accent_color, brand_name, brand_first, brand_accent, logo_url, login_design_id, popup_design_id,
      announcement_enabled, announcement_text, announcement_url, hero_badge, hero_title, hero_subtitle,
      hero_primary_cta, hero_secondary_cta, hero_image_url, footer_tagline, footer_copyright, contact_email,
      seo_default_title, seo_default_description, force_ssl, ssl_upgrade_assets, ssl_hsts_enabled, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE
      accent_color=VALUES(accent_color), brand_name=VALUES(brand_name), brand_first=VALUES(brand_first),
      brand_accent=VALUES(brand_accent), logo_url=VALUES(logo_url), login_design_id=VALUES(login_design_id),
      popup_design_id=VALUES(popup_design_id), announcement_enabled=VALUES(announcement_enabled),
      announcement_text=VALUES(announcement_text), announcement_url=VALUES(announcement_url),
      hero_badge=VALUES(hero_badge), hero_title=VALUES(hero_title), hero_subtitle=VALUES(hero_subtitle),
      hero_primary_cta=VALUES(hero_primary_cta), hero_secondary_cta=VALUES(hero_secondary_cta),
      hero_image_url=VALUES(hero_image_url), footer_tagline=VALUES(footer_tagline),
      footer_copyright=VALUES(footer_copyright), contact_email=VALUES(contact_email),
      seo_default_title=VALUES(seo_default_title), seo_default_description=VALUES(seo_default_description),
      force_ssl=VALUES(force_ssl), ssl_upgrade_assets=VALUES(ssl_upgrade_assets),
      ssl_hsts_enabled=VALUES(ssl_hsts_enabled), updated_at=VALUES(updated_at);`,
    [
      'primary',
      str(sc.accentColor, 32),
      str(sc.brandName, 120),
      str(sc.brandFirst, 80),
      str(sc.brandAccent, 80),
      str(sc.logoUrl || '', 2_000_000),
      loginDesignId,
      popupDesignId,
      sc.announcementEnabled ? 1 : 0,
      str(sc.announcementText || '', 255),
      str(sc.announcementUrl || '', 2000),
      str(sc.heroBadge || '', 255),
      str(sc.heroTitle || '', 255),
      str(sc.heroSubtitle || '', 2000),
      str(sc.heroPrimaryCta || '', 120),
      str(sc.heroSecondaryCta || '', 120),
      str(sc.heroImageUrl || '', 2_000_000),
      str(sc.footerTagline || '', 2000),
      str(sc.footerCopyright || '', 255),
      str(sc.contactEmail || '', 190),
      str(sc.seoDefaultTitle || '', 255),
      str(sc.seoDefaultDescription || '', 2000),
      sc.forceSsl ? 1 : 0,
      sc.sslUpgradeAssets ? 1 : 0,
      sc.sslHstsEnabled ? 1 : 0,
      siteUpdated,
    ]
  );
  rowCounts.site_theme_design = 1;

  // 2b. site_logo_settings (dedicated full table for every logo/favicon/font/tagline field)
  await conn.execute(
    `INSERT INTO site_logo_settings (
      id, brand_name, brand_first, brand_accent, accent_color, logo_url, favicon_url,
      logo_image_enabled, logo_text_enabled, logo_text_position, logo_text_first_color, logo_text_accent_color,
      logo_font_family, logo_font_size, logo_font_weight,
      logo_tagline_enabled, logo_tagline_text, logo_tagline_color, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE
      brand_name=VALUES(brand_name), brand_first=VALUES(brand_first), brand_accent=VALUES(brand_accent),
      accent_color=VALUES(accent_color), logo_url=VALUES(logo_url), favicon_url=VALUES(favicon_url),
      logo_image_enabled=VALUES(logo_image_enabled), logo_text_enabled=VALUES(logo_text_enabled),
      logo_text_position=VALUES(logo_text_position), logo_text_first_color=VALUES(logo_text_first_color),
      logo_text_accent_color=VALUES(logo_text_accent_color), logo_font_family=VALUES(logo_font_family),
      logo_font_size=VALUES(logo_font_size), logo_font_weight=VALUES(logo_font_weight),
      logo_tagline_enabled=VALUES(logo_tagline_enabled), logo_tagline_text=VALUES(logo_tagline_text),
      logo_tagline_color=VALUES(logo_tagline_color), updated_at=VALUES(updated_at);`,
    [
      'primary',
      str(sc.brandName, 120),
      str(sc.brandFirst, 80),
      str(sc.brandAccent, 80),
      str(sc.accentColor, 32),
      str(sc.logoUrl || '', 2_000_000),
      str(sc.faviconUrl || '', 500_000),
      sc.logoImageEnabled !== false ? 1 : 0,
      sc.logoTextEnabled !== false ? 1 : 0,
      str(sc.logoTextPosition || 'right', 16),
      str(sc.logoTextFirstColor || '', 32),
      str(sc.logoTextAccentColor || '', 32),
      str(sc.logoFontFamily || '', 120),
      Math.round(num(sc.logoFontSize, 20)),
      str(sc.logoFontWeight || '800', 16),
      sc.logoTaglineEnabled ? 1 : 0,
      str(sc.logoTaglineText || '', 160),
      str(sc.logoTaglineColor || '', 32),
      siteUpdated,
    ]
  );
  rowCounts.site_logo_settings = 1;

  // 3. top_bar_settings
  await conn.execute(
    `INSERT INTO top_bar_settings (
      id, enabled, welcome_text, link_url, bg_color, text_color,
      show_translator, show_currency_switcher, show_cart_button, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE
      enabled=VALUES(enabled), welcome_text=VALUES(welcome_text), link_url=VALUES(link_url),
      bg_color=VALUES(bg_color), text_color=VALUES(text_color), show_translator=VALUES(show_translator),
      show_currency_switcher=VALUES(show_currency_switcher), show_cart_button=VALUES(show_cart_button),
      updated_at=VALUES(updated_at);`,
    [
      'primary',
      topBar?.enabled === false ? 0 : 1,
      str(topBar?.welcomeText || '', 255),
      str(topBar?.linkUrl || '', 2000),
      str(topBar?.bgColor || '#0f172a', 32),
      str(topBar?.textColor || '#ffffff', 32),
      topBar?.showTranslator === false ? 0 : 1,
      topBar?.showCurrencySwitcher === false ? 0 : 1,
      topBar?.showCartButton === false ? 0 : 1,
      siteUpdated,
    ]
  );
  rowCounts.top_bar_settings = 1;

  // 4. popup_settings
  await conn.execute(
    `INSERT INTO popup_settings (
      id, enabled, design_id, badge_text, title, body, image_url, coupon_code,
      primary_cta_label, primary_cta_url, dismiss_label, trigger_type, delay_seconds,
      frequency, target_pages, show_backdrop, custom_primary_color, custom_bg_color,
      custom_text_color, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE
      enabled=VALUES(enabled), design_id=VALUES(design_id), badge_text=VALUES(badge_text),
      title=VALUES(title), body=VALUES(body), image_url=VALUES(image_url),
      coupon_code=VALUES(coupon_code), primary_cta_label=VALUES(primary_cta_label),
      primary_cta_url=VALUES(primary_cta_url), dismiss_label=VALUES(dismiss_label),
      trigger_type=VALUES(trigger_type), delay_seconds=VALUES(delay_seconds),
      frequency=VALUES(frequency), target_pages=VALUES(target_pages),
      show_backdrop=VALUES(show_backdrop), custom_primary_color=VALUES(custom_primary_color),
      custom_bg_color=VALUES(custom_bg_color), custom_text_color=VALUES(custom_text_color),
      updated_at=VALUES(updated_at);`,
    [
      'primary',
      popup?.enabled ? 1 : 0,
      popupDesignId,
      str(popup?.badgeText || '', 120),
      str(popup?.title || '', 255),
      str(popup?.body || '', 2000),
      str(popup?.imageUrl || '', 2000),
      str(popup?.couponCode || '', 80),
      str(popup?.primaryCtaLabel || '', 120),
      str(popup?.primaryCtaUrl || '', 2000),
      str(popup?.dismissLabel || '', 80),
      str(popup?.trigger || 'delay', 32),
      Math.round(num(popup?.delaySeconds, 4)),
      str(popup?.frequency || 'once_per_session', 32),
      str(popup?.targetPages || 'all', 32),
      popup?.showBackdrop === false ? 0 : 1,
      str(popup?.customPrimaryColor || '', 32),
      str(popup?.customBgColor || '', 32),
      str(popup?.customTextColor || '', 32),
      siteUpdated,
    ]
  );
  rowCounts.popup_settings = 1;

  // 5. header_menu_items (per-item colors, fonts, icons, URLs, dropdown hierarchy)
  for (const m of flatMenu) {
    await conn.execute(
      `INSERT INTO header_menu_items (
        id, parent_id, sort_order, label, url, icon, color, active_color,
        font_family, font_size, font_weight, open_in_new_tab, visible, description, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        parent_id=VALUES(parent_id), sort_order=VALUES(sort_order), label=VALUES(label),
        url=VALUES(url), icon=VALUES(icon), color=VALUES(color), active_color=VALUES(active_color),
        font_family=VALUES(font_family), font_size=VALUES(font_size), font_weight=VALUES(font_weight),
        open_in_new_tab=VALUES(open_in_new_tab), visible=VALUES(visible),
        description=VALUES(description), updated_at=VALUES(updated_at);`,
      [
        m.id, m.parentId, m.sortOrder, m.label, m.url, m.icon, m.color, m.activeColor,
        m.fontFamily, m.fontSize, m.fontWeight, m.openInNewTab ? 1 : 0, m.visible ? 1 : 0,
        m.description, siteUpdated,
      ]
    );
  }
  if (flatMenu.length > 0) {
    const ph = flatMenu.map(() => '?').join(',');
    await conn.execute(`DELETE FROM header_menu_items WHERE id NOT IN (${ph})`, flatMenu.map((m) => m.id));
  } else {
    await conn.execute(`DELETE FROM header_menu_items`);
  }
  rowCounts.header_menu_items = flatMenu.length;

  // 6. footer_links
  const footerLinks = Array.isArray(sc.footerLinks) ? sc.footerLinks : [];
  const footerIds: string[] = [];
  for (let i = 0; i < footerLinks.length; i++) {
    const fl = footerLinks[i];
    if (!fl?.label && !fl?.url) continue;
    const id = `footer-${i + 1}`;
    footerIds.push(id);
    await conn.execute(
      `INSERT INTO footer_links (id, sort_order, label, url, updated_at)
       VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE sort_order=VALUES(sort_order), label=VALUES(label), url=VALUES(url), updated_at=VALUES(updated_at);`,
      [id, i, str(fl.label, 120), str(fl.url, 500), siteUpdated]
    );
  }
  if (footerIds.length > 0) {
    const ph = footerIds.map(() => '?').join(',');
    await conn.execute(`DELETE FROM footer_links WHERE id NOT IN (${ph})`, footerIds);
  } else {
    await conn.execute(`DELETE FROM footer_links`);
  }
  rowCounts.footer_links = footerIds.length;

  // 7. tool_seo_overrides
  const overrideEntries = Object.entries(sc.toolOverrides || {});
  for (const [toolKey, ov] of overrideEntries) {
    if (!toolKey || !ov) continue;
    await conn.execute(
      `INSERT INTO tool_seo_overrides (tool_key, title, slug, description, seo_title, seo_description, updated_at)
       VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE title=VALUES(title), slug=VALUES(slug), description=VALUES(description),
         seo_title=VALUES(seo_title), seo_description=VALUES(seo_description), updated_at=VALUES(updated_at);`,
      [
        str(toolKey, 128),
        str(ov.title || '', 255),
        str(ov.slug || '', 128),
        str(ov.description || '', 2000),
        str(ov.seoTitle || '', 255),
        str(ov.seoDescription || '', 2000),
        siteUpdated,
      ]
    );
  }
  if (overrideEntries.length > 0) {
    const keys = overrideEntries.map(([k]) => str(k, 128));
    const ph = keys.map(() => '?').join(',');
    await conn.execute(`DELETE FROM tool_seo_overrides WHERE tool_key NOT IN (${ph})`, keys);
  }
  rowCounts.tool_seo_overrides = overrideEntries.length;

  // 8. ad_slots
  const adSlots = Array.isArray(sc.adSlots) ? sc.adSlots : [];
  for (const slot of adSlots) {
    if (!slot?.id) continue;
    await conn.execute(
      `INSERT INTO ad_slots (
        id, label, shortcode, enabled, slot_id, format, full_width_responsive,
        house_title, house_url, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        label=VALUES(label), shortcode=VALUES(shortcode), enabled=VALUES(enabled),
        slot_id=VALUES(slot_id), format=VALUES(format), full_width_responsive=VALUES(full_width_responsive),
        house_title=VALUES(house_title), house_url=VALUES(house_url), updated_at=VALUES(updated_at);`,
      [
        str(slot.id, 64),
        str(slot.label || slot.id, 190),
        str(slot.shortcode || '', 120),
        slot.enabled ? 1 : 0,
        str(slot.slotId || '', 120),
        str(slot.format || 'auto', 32),
        slot.fullWidthResponsive === false ? 0 : 1,
        str(slot.houseTitle || '', 255),
        str(slot.houseUrl || '', 2000),
        siteUpdated,
      ]
    );
  }
  rowCounts.ad_slots = adSlots.length;

  // 9. ads_txt_entries (AdSense & ads.txt strictly DB-persisted)
  await conn.execute(
    `INSERT INTO ads_txt_entries (id, adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE adsense_enabled=VALUES(adsense_enabled), adsense_client_id=VALUES(adsense_client_id),
       ads_txt_content=VALUES(ads_txt_content), ad_slots_json=VALUES(ad_slots_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      sc.adsenseEnabled ? 1 : 0,
      str(sc.adsenseClientId, 64),
      str(sc.adsTxtContent || ''),
      safeJson(adSlots),
      siteUpdated,
    ]
  );
  rowCounts.ads_txt_entries = 1;

  // 9b. google_ads_settings (complete Google Ads / AdSense / ads.txt / slots store)
  const pubIdOnly = str(sc.adsenseClientId || '', 64).replace(/^ca-/i, '');
  const enabledSlotsCount = adSlots.filter((s) => s && s.enabled).length;
  await conn.execute(
    `INSERT INTO google_ads_settings (
      id, enabled, publisher_client_id, publisher_pub_id, ads_txt_content,
      enabled_slots_count, total_slots_count, ad_slots_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      enabled=VALUES(enabled), publisher_client_id=VALUES(publisher_client_id),
      publisher_pub_id=VALUES(publisher_pub_id), ads_txt_content=VALUES(ads_txt_content),
      enabled_slots_count=VALUES(enabled_slots_count), total_slots_count=VALUES(total_slots_count),
      ad_slots_json=VALUES(ad_slots_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      sc.adsenseEnabled ? 1 : 0,
      str(sc.adsenseClientId, 64),
      pubIdOnly,
      str(sc.adsTxtContent || ''),
      enabledSlotsCount,
      adSlots.length,
      safeJson(adSlots),
      siteUpdated,
    ]
  );
  rowCounts.google_ads_settings = 1;

  // 10. email_settings (non-secret fields ONLY)
  await conn.execute(
    `INSERT INTO email_settings (id, active_provider, from_name, from_email, reply_to, smtp_host, smtp_port, smtp_secure, mailgun_domain, mailgun_region, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE active_provider=VALUES(active_provider), from_name=VALUES(from_name), from_email=VALUES(from_email),
       reply_to=VALUES(reply_to), smtp_host=VALUES(smtp_host), smtp_port=VALUES(smtp_port), smtp_secure=VALUES(smtp_secure),
       mailgun_domain=VALUES(mailgun_domain), mailgun_region=VALUES(mailgun_region), updated_at=VALUES(updated_at);`,
    [
      'primary',
      str(data.emailSettings.activeProvider, 64),
      str(data.emailSettings.fromName, 120),
      str(data.emailSettings.fromEmail, 190),
      str(data.emailSettings.replyTo, 190),
      str(data.emailSettings.smtpHost, 190),
      Math.round(num(data.emailSettings.smtpPort, 587)),
      data.emailSettings.smtpSecure ? 1 : 0,
      str(data.emailSettings.mailgunDomain || '', 190),
      str(data.emailSettings.mailgunRegion || 'us', 16),
      num(data.emailSettings.updatedAt, now),
    ]
  );
  rowCounts.email_settings = 1;

  // 11. email_templates (design colors, fonts, layout & copy for transactional emails)
  const tplEntries = Object.entries(data.emailTemplates || {});
  for (const [tplId, tpl] of tplEntries) {
    if (!tplId || !tpl) continue;
    await conn.execute(
      `INSERT INTO email_templates (
        id, label, layout, subject, preheader, badge_text, greeting, heading, body_text,
        secondary_text, cta_label, footer_note, brand_color, bg_color, card_bg_color,
        text_color, button_text_color, logo_url, border_radius, show_code_box, font_family, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        label=VALUES(label), layout=VALUES(layout), subject=VALUES(subject), preheader=VALUES(preheader),
        badge_text=VALUES(badge_text), greeting=VALUES(greeting), heading=VALUES(heading),
        body_text=VALUES(body_text), secondary_text=VALUES(secondary_text), cta_label=VALUES(cta_label),
        footer_note=VALUES(footer_note), brand_color=VALUES(brand_color), bg_color=VALUES(bg_color),
        card_bg_color=VALUES(card_bg_color), text_color=VALUES(text_color),
        button_text_color=VALUES(button_text_color), logo_url=VALUES(logo_url),
        border_radius=VALUES(border_radius), show_code_box=VALUES(show_code_box),
        font_family=VALUES(font_family), updated_at=VALUES(updated_at);`,
      [
        str(tplId, 64),
        str(tpl.label || tplId, 120),
        str(tpl.layout || 'clean', 64),
        str(tpl.subject || '', 255),
        str(tpl.preheader || '', 255),
        str(tpl.badgeText || '', 120),
        str(tpl.greeting || '', 160),
        str(tpl.heading || '', 255),
        str(tpl.bodyText || '', 4000),
        str(tpl.secondaryText || '', 2000),
        str(tpl.ctaLabel || '', 120),
        str(tpl.footerNote || '', 1000),
        str(tpl.brandColor || '#e11d48', 32),
        str(tpl.bgColor || '#f8fafc', 32),
        str(tpl.cardBgColor || '#ffffff', 32),
        str(tpl.textColor || '#0f172a', 32),
        str(tpl.buttonTextColor || '#ffffff', 32),
        str(tpl.logoUrl || '', 500_000),
        Math.round(num(tpl.borderRadius, 14)),
        tpl.showCodeBox ? 1 : 0,
        str(tpl.fontFamily || 'system', 64),
        num(data.emailSettings.updatedAt, now),
      ]
    );
  }
  rowCounts.email_templates = tplEntries.length;

  // 12. auth_methods (no client secrets)
  await conn.execute(
    `INSERT INTO auth_methods (id, email_password_enabled, registration_enabled, forgot_password_enabled, magic_link_otp_enabled, login_design_id, oauth_providers_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE email_password_enabled=VALUES(email_password_enabled), registration_enabled=VALUES(registration_enabled),
       forgot_password_enabled=VALUES(forgot_password_enabled), magic_link_otp_enabled=VALUES(magic_link_otp_enabled),
       login_design_id=VALUES(login_design_id), oauth_providers_json=VALUES(oauth_providers_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      data.authMethods.emailPasswordEnabled ? 1 : 0,
      data.authMethods.registrationEnabled ? 1 : 0,
      data.authMethods.forgotPasswordEnabled ? 1 : 0,
      data.authMethods.magicLinkOtpEnabled ? 1 : 0,
      loginDesignId,
      safeJson(data.authMethods.oauthProviders || []),
      num(data.authMethods.updatedAt, now),
    ]
  );
  rowCounts.auth_methods = 1;

  // 13. users & customer_profiles (full customer records, custom profile details & credential backup)
  for (const u of data.users) {
    if (!u?.id) continue;
    const customJson = safeJson(u.customFields && typeof u.customFields === 'object' ? u.customFields : {});
    const uUpdated = num(u.updatedAt, num(u.createdAt, now));
    await conn.execute(
      `INSERT INTO users (
        id, name, email, role, phone, company, notes,
        password_salt, password_hash, job_title, website, address, city, state, country, postal_code, tax_id,
        bio, avatar_url, custom_fields_json, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        name=VALUES(name), email=VALUES(email), role=VALUES(role), phone=VALUES(phone),
        company=VALUES(company), notes=VALUES(notes),
        password_salt=COALESCE(NULLIF(VALUES(password_salt), ''), password_salt),
        password_hash=COALESCE(NULLIF(VALUES(password_hash), ''), password_hash),
        job_title=VALUES(job_title), website=VALUES(website), address=VALUES(address),
        city=VALUES(city), state=VALUES(state), country=VALUES(country), postal_code=VALUES(postal_code),
        tax_id=VALUES(tax_id), bio=VALUES(bio), avatar_url=VALUES(avatar_url),
        custom_fields_json=VALUES(custom_fields_json), updated_at=VALUES(updated_at);`,
      [
        str(u.id, 128),
        str(u.name, 190),
        str(u.email, 190),
        str(u.role, 32),
        str(u.phone || '', 64),
        str(u.company || '', 190),
        str(u.notes || '', 2000),
        str(u.passwordSalt || '', 128),
        str(u.passwordHash || '', 256),
        str(u.jobTitle || '', 120),
        str(u.website || '', 255),
        str(u.address || '', 255),
        str(u.city || '', 100),
        str(u.state || '', 100),
        str(u.country || '', 100),
        str(u.postalCode || '', 32),
        str(u.taxId || '', 80),
        str(u.bio || '', 4000),
        str(u.avatarUrl || '', 500_000),
        customJson,
        num(u.createdAt, now),
        uUpdated,
      ]
    );
    await conn.execute(
      `INSERT INTO customer_profiles (
        user_id, email, full_name, phone, company, job_title, website, address, city, state, country,
        postal_code, tax_id, bio, notes, avatar_url, custom_fields_json, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        email=VALUES(email), full_name=VALUES(full_name), phone=VALUES(phone), company=VALUES(company),
        job_title=VALUES(job_title), website=VALUES(website), address=VALUES(address), city=VALUES(city),
        state=VALUES(state), country=VALUES(country), postal_code=VALUES(postal_code), tax_id=VALUES(tax_id),
        bio=VALUES(bio), notes=VALUES(notes), avatar_url=VALUES(avatar_url),
        custom_fields_json=VALUES(custom_fields_json), updated_at=VALUES(updated_at);`,
      [
        str(u.id, 128),
        str(u.email, 190),
        str(u.name, 190),
        str(u.phone || '', 64),
        str(u.company || '', 190),
        str(u.jobTitle || '', 120),
        str(u.website || '', 255),
        str(u.address || '', 255),
        str(u.city || '', 100),
        str(u.state || '', 100),
        str(u.country || '', 100),
        str(u.postalCode || '', 32),
        str(u.taxId || '', 80),
        str(u.bio || '', 4000),
        str(u.notes || '', 2000),
        str(u.avatarUrl || '', 500_000),
        customJson,
        uUpdated,
      ]
    );
  }
  rowCounts.users = data.users.length;
  rowCounts.customer_profiles = data.users.length;

  // 14. cms_items (posts & pages with full SEO)
  for (const c of data.cmsItems) {
    await conn.execute(
      `INSERT INTO cms_items (
        id, type, status, slug, title, excerpt, content_html, featured_image, video_url,
        category, tags_json, author, seo_title, seo_description, show_in_footer,
        created_at, published_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        type=VALUES(type), status=VALUES(status), slug=VALUES(slug), title=VALUES(title),
        excerpt=VALUES(excerpt), content_html=VALUES(content_html), featured_image=VALUES(featured_image),
        video_url=VALUES(video_url), category=VALUES(category), tags_json=VALUES(tags_json),
        author=VALUES(author), seo_title=VALUES(seo_title), seo_description=VALUES(seo_description),
        show_in_footer=VALUES(show_in_footer), published_at=VALUES(published_at), updated_at=VALUES(updated_at);`,
      [
        str(c.id, 128),
        str(c.type, 32),
        str(c.status, 32),
        str(c.slug, 128),
        str(c.title, 255),
        str(c.excerpt || '', 2000),
        str(c.contentHtml || '', 400000),
        str(c.featuredImage || '', 2000),
        str(c.videoUrl || '', 2000),
        str(c.category || '', 100),
        safeJson(c.tags || []),
        str(c.author || 'Admin', 120),
        str(c.seoTitle || '', 255),
        str(c.seoDescription || '', 2000),
        c.showInFooter ? 1 : 0,
        num(c.createdAt, num(c.updatedAt, now)),
        c.publishedAt ? num(c.publishedAt) : null,
        num(c.updatedAt, now),
      ]
    );
  }
  rowCounts.cms_items = data.cmsItems.length;

  // 15. ecommerce_rules
  const rules = data.ecommerce.rules || {};
  const defaultCode = str(rules.currencyCode || 'USD', 12).toUpperCase();
  await conn.execute(
    `INSERT INTO ecommerce_rules (
      id, currency_code, currency_symbol, one_time_unlock_price, high_compression_price,
      subscription_enabled, guest_free_limit, login_required_after_guest,
      free_quota_limit, free_quota_period, rules_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      currency_code=VALUES(currency_code), currency_symbol=VALUES(currency_symbol),
      one_time_unlock_price=VALUES(one_time_unlock_price), high_compression_price=VALUES(high_compression_price),
      subscription_enabled=VALUES(subscription_enabled), guest_free_limit=VALUES(guest_free_limit),
      login_required_after_guest=VALUES(login_required_after_guest),
      free_quota_limit=VALUES(free_quota_limit), free_quota_period=VALUES(free_quota_period),
      rules_json=VALUES(rules_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      defaultCode,
      str(rules.currencySymbol || '$', 12),
      num(rules.oneTimeUnlockPrice, 0),
      num(rules.highCompressionPrice, 0),
      rules.subscriptionEnabled === true ? 1 : 0,
      Math.max(0, Math.round(num(rules.guestFreeDownloadsLimit, 3))),
      rules.loginRequiredAfterGuest !== false ? 1 : 0,
      Math.max(0, Math.round(num(rules.freeDownloadsLimit ?? rules.freeDownloadsPerPeriod ?? rules.freeQuotaLimit, 3))),
      str(rules.freePeriod ?? rules.freeDownloadPeriod ?? rules.freeQuotaPeriod ?? 'day', 32),
      safeJson(rules),
      now,
    ]
  );
  rowCounts.ecommerce_rules = 1;

  // 16. ecommerce_plans
  for (const p of data.ecommerce.plans || []) {
    if (!p?.id) continue;
    await conn.execute(
      `INSERT INTO ecommerce_plans (id, slug, name, price, billing_interval, active, featured, sort_order, data_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE slug=VALUES(slug), name=VALUES(name), price=VALUES(price),
         billing_interval=VALUES(billing_interval), active=VALUES(active), featured=VALUES(featured),
         sort_order=VALUES(sort_order), data_json=VALUES(data_json), updated_at=VALUES(updated_at);`,
      [
        str(p.id, 128),
        str(p.slug || '', 128),
        str(p.name || '', 190),
        num(p.price, 0),
        str(p.interval || 'month', 32),
        p.active === false ? 0 : 1,
        p.featured ? 1 : 0,
        Math.round(num(p.sortOrder, 0)),
        safeJson(p),
        now,
      ]
    );
  }
  rowCounts.ecommerce_plans = (data.ecommerce.plans || []).length;

  // 17. ecommerce_products
  for (const prod of data.ecommerce.products || []) {
    if (!prod?.id) continue;
    await conn.execute(
      `INSERT INTO ecommerce_products (id, slug, sku, name, category, type, price, compare_price, active, has_subscription_override, data_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE slug=VALUES(slug), sku=VALUES(sku), name=VALUES(name), category=VALUES(category),
         type=VALUES(type), price=VALUES(price), compare_price=VALUES(compare_price), active=VALUES(active),
         has_subscription_override=VALUES(has_subscription_override), data_json=VALUES(data_json), updated_at=VALUES(updated_at);`,
      [
        str(prod.id, 128),
        str(prod.slug || '', 128),
        str(prod.sku || '', 128),
        str(prod.name || '', 190),
        str(prod.category || '', 128),
        str(prod.type || 'digital', 32),
        num(prod.price, 0),
        prod.comparePrice != null ? num(prod.comparePrice, 0) : null,
        prod.active === false ? 0 : 1,
        prod.subscriptionOverride?.enabled ? 1 : 0,
        safeJson(prod),
        now,
      ]
    );
  }
  rowCounts.ecommerce_products = (data.ecommerce.products || []).length;

  // 18. ecommerce_currencies
  const currencies = data.ecommerce.currencies || [];
  for (let i = 0; i < currencies.length; i += 40) {
    const chunk = currencies.slice(i, i + 40).filter((c) => c?.code);
    if (!chunk.length) continue;
    const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    const params: any[] = [];
    for (const c of chunk) {
      const code = str(c.code, 12).toUpperCase();
      params.push(
        code,
        str(c.name || code, 120),
        str(c.symbol || code, 16),
        num(c.rateFromUsd, 1),
        Math.round(num(c.decimals, 2)),
        c.enabled || code === defaultCode ? 1 : 0,
        code === defaultCode ? 1 : 0,
        now
      );
    }
    await conn.execute(
      `INSERT INTO ecommerce_currencies (code, name, symbol, rate_from_usd, decimals, enabled, is_default, updated_at)
       VALUES ${placeholders}
       ON DUPLICATE KEY UPDATE name=VALUES(name), symbol=VALUES(symbol), rate_from_usd=VALUES(rate_from_usd),
         decimals=VALUES(decimals), enabled=VALUES(enabled), is_default=VALUES(is_default), updated_at=VALUES(updated_at);`,
      params
    );
  }
  rowCounts.ecommerce_currencies = currencies.length;

  // 19. ecommerce_orders
  for (const o of data.ecommerce.orders || []) {
    if (!o?.id) continue;
    await conn.execute(
      `INSERT INTO ecommerce_orders (id, order_number, status, customer_name, customer_email, currency_code, total, payment_method, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), customer_name=VALUES(customer_name), customer_email=VALUES(customer_email),
         currency_code=VALUES(currency_code), total=VALUES(total), payment_method=VALUES(payment_method),
         items_json=VALUES(items_json), updated_at=VALUES(updated_at);`,
      [
        str(o.id, 128),
        str(o.orderNumber || o.id, 64),
        str(o.status || 'pending', 32),
        str(o.customerName || '', 190),
        str(o.customerEmail || '', 190),
        str(o.currencyCode || defaultCode, 12),
        num(o.total, 0),
        str(o.paymentMethod || '', 64),
        safeJson(o.items || []),
        num(o.createdAt, now),
        num(o.updatedAt, now),
      ]
    );
  }
  rowCounts.ecommerce_orders = (data.ecommerce.orders || []).length;

  // 20. ecommerce_entitlements
  const entEntries = Object.entries(data.ecommerce.entitlements || {});
  for (const [key, ent] of entEntries) {
    if (!key || !ent) continue;
    await conn.execute(
      `INSERT INTO ecommerce_entitlements (member_key, email, name, plan_id, credits, single_unlocks, expires_at, data_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email=VALUES(email), name=VALUES(name), plan_id=VALUES(plan_id),
         credits=VALUES(credits), single_unlocks=VALUES(single_unlocks), expires_at=VALUES(expires_at),
         data_json=VALUES(data_json), updated_at=VALUES(updated_at);`,
      [
        str(key, 190),
        str(ent.email || '', 190),
        str(ent.name || '', 190),
        str(ent.planId || '', 128),
        Math.round(num(ent.credits, 0)),
        Math.round(num(ent.singleUnlocks, 0)),
        ent.planExpiresAt ? num(ent.planExpiresAt) : null,
        safeJson(ent),
        now,
      ]
    );
  }
  rowCounts.ecommerce_entitlements = entEntries.length;



  // 20b. download_quota_usage (preserve counts safely across container rebuilds)
  const usageEntries = Object.entries(data.ecommerce.usage || {});
  for (const [mKey, u] of usageEntries) {
    if (!mKey || !u) continue;
    await conn.execute(
      `INSERT INTO download_quota_usage (member_key, is_guest, period_key, used_count, last_download_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         is_guest=VALUES(is_guest),
         used_count=CASE
           WHEN period_key = VALUES(period_key) THEN GREATEST(used_count, VALUES(used_count))
           WHEN VALUES(last_download_at) >= last_download_at THEN VALUES(used_count)
           ELSE used_count
         END,
         period_key=CASE
           WHEN VALUES(last_download_at) >= last_download_at THEN VALUES(period_key)
           ELSE period_key
         END,
         last_download_at=GREATEST(last_download_at, VALUES(last_download_at)),
         updated_at=VALUES(updated_at);`,
      [
        str(mKey, 190),
        mKey.startsWith('user:') ? 0 : 1,
        str(u.periodKey || '', 32),
        Math.max(0, Math.round(num(u.count, 0))),
        Math.max(0, Math.round(num(u.lastDownloadAt, 0))),
        now,
      ]
    );
  }
  rowCounts.download_quota_usage = usageEntries.length;

  // 21. error_logs (latest 100)
  const logs = (data.errorLogs || []).slice(0, 100);
  for (const lg of logs) {
    if (!lg?.id) continue;
    await conn.execute(
      `INSERT INTO error_logs (id, level, source, path, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE level=VALUES(level), message=VALUES(message);`,
      [
        str(lg.id, 128),
        str(lg.level || 'error', 32),
        str(lg.source || 'server', 64),
        str(lg.path || '', 255),
        str(lg.message || '', 2000),
        num(lg.timestamp, now),
      ]
    );
  }
  rowCounts.error_logs = logs.length;

  // 22. backup_snapshots metadata + full restoreable payload
  await conn.execute(`DELETE FROM backup_snapshots WHERE expires_at > 0 AND expires_at <= ?`, [now]);
  const bkListMysql = (data.backupSnapshots || []).filter((bk) => bk?.id && (num(bk.expiresAt, 0) === 0 || num(bk.expiresAt, 0) > now));
  let syncedBkMysql = 0;
  for (const bk of bkListMysql) {
    try {
      await conn.execute(
        `INSERT INTO backup_snapshots (id, reason, label, size_bytes, created_at, expires_at, table_counts_json, snapshot_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           reason=VALUES(reason), label=VALUES(label), size_bytes=VALUES(size_bytes),
           expires_at=VALUES(expires_at), table_counts_json=VALUES(table_counts_json),
           snapshot_json=COALESCE(NULLIF(VALUES(snapshot_json), ''), snapshot_json);`,
        [
          str(bk.id, 128),
          str(bk.reason || 'manual', 64),
          str(bk.label || '', 255),
          Math.round(num(bk.sizeBytes, 0)),
          num(bk.createdAt, now),
          num(bk.expiresAt, num(bk.createdAt, now) + 30 * 24 * 60 * 60 * 1000),
          safeJson(bk.tableCounts || {}),
          bk.snapshotJson ? String(bk.snapshotJson) : '',
        ]
      );
      syncedBkMysql += 1;
    } catch (err) {
      console.warn('[DB Sync] Skipping oversized/unwritable backup_snapshot row:', bk.id, err instanceof Error ? err.message : err);
    }
  }
  if (data.backupSyncComplete) {
    const activeBkIds = bkListMysql.map((bk) => str(bk.id, 128));
    if (activeBkIds.length > 0) {
      const ph = activeBkIds.map(() => '?').join(',');
      await conn.execute(`DELETE FROM backup_snapshots WHERE id NOT IN (${ph}) AND expires_at > 0 AND expires_at <= ?`, [...activeBkIds, now]);
    }
  }
  rowCounts.backup_snapshots = syncedBkMysql;

  // 23. db_sync_settings (non-secret schedule, targets, history & mirror toggles — NO passwords)
  if (data.dbSyncSettings) {
    const ds = data.dbSyncSettings;
    await conn.execute(
      `INSERT INTO db_sync_settings (
        id, schedule_enabled, default_interval_minutes, daily_times_json,
        source_target_id, targets_meta_json, history_json,
        last_backup_at, last_sync_at, last_sync_summary,
        last_scheduled_run_at, last_daily_slot_key, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        schedule_enabled=VALUES(schedule_enabled), default_interval_minutes=VALUES(default_interval_minutes),
        daily_times_json=VALUES(daily_times_json), source_target_id=VALUES(source_target_id),
        targets_meta_json=VALUES(targets_meta_json), history_json=VALUES(history_json),
        last_backup_at=VALUES(last_backup_at), last_sync_at=VALUES(last_sync_at),
        last_sync_summary=VALUES(last_sync_summary), last_scheduled_run_at=VALUES(last_scheduled_run_at),
        last_daily_slot_key=VALUES(last_daily_slot_key), updated_at=VALUES(updated_at);`,
      [
        'primary',
        ds.enabled ? 1 : 0,
        Math.round(num(ds.defaultIntervalMinutes, 15)),
        safeJson(ds.dailyTimes || []),
        str(ds.sourceTargetId || 'local', 128),
        safeJson(ds.targetsMeta || []),
        safeJson((ds.history || []).slice(0, 60)),
        ds.lastBackupAt ?? null,
        ds.lastSyncAt ?? null,
        str(ds.lastSyncSummary || '', 255),
        ds.lastScheduledRunAt ?? null,
        str(ds.lastDailySlotKey || '', 64),
        num(ds.updatedAt, now),
      ]
    );
    rowCounts.db_sync_settings = 1;
  }

  // 24. backup_failover_settings (Failover Guard toggles, health, events & thresholds)
  if (data.failoverSettings) {
    const fo = data.failoverSettings;
    await conn.execute(
      `INSERT INTO backup_failover_settings (
        id, enabled, primary_target_id, active_target_id, standby_order_json,
        failure_threshold, auto_failback, check_interval_seconds,
        last_auto_backup_at, health_json, events_json, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        enabled=VALUES(enabled), primary_target_id=VALUES(primary_target_id),
        active_target_id=VALUES(active_target_id), standby_order_json=VALUES(standby_order_json),
        failure_threshold=VALUES(failure_threshold), auto_failback=VALUES(auto_failback),
        check_interval_seconds=VALUES(check_interval_seconds), last_auto_backup_at=VALUES(last_auto_backup_at),
        health_json=VALUES(health_json), events_json=VALUES(events_json), updated_at=VALUES(updated_at);`,
      [
        'primary',
        fo.enabled ? 1 : 0,
        str(fo.primaryTargetId || 'local-nodejs-primary', 128),
        str(fo.activeTargetId || 'local-nodejs-primary', 128),
        safeJson(fo.standbyOrder || []),
        Math.round(num(fo.failureThreshold, 2)),
        fo.autoFailback !== false ? 1 : 0,
        Math.round(num(fo.checkIntervalSeconds, 60)),
        fo.lastAutoBackupAt ?? null,
        safeJson(fo.health || {}),
        safeJson((fo.events || []).slice(0, 100)),
        num(fo.updatedAt, now),
      ]
    );
    rowCounts.backup_failover_settings = 1;
  }

  // 25. analytics_events (latest 500 click/pageview rows per sync batch for speed)
  const clickRows = (data.analyticsEvents || []).slice(-500);
  for (let i = 0; i < clickRows.length; i += 25) {
    const chunk = clickRows.slice(i, i + 25).filter((ev) => ev?.id);
    if (!chunk.length) continue;
    const placeholders = chunk.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(', ');
    const params: any[] = [];
    for (const ev of chunk) {
      params.push(
        str(ev.id, 128),
        str(ev.visitorHash || '', 32),
        str(ev.eventType || 'pageview', 24),
        str(ev.path || '/', 255),
        str(ev.referrerUrl || '', 600),
        str(ev.referrerDomain || 'direct', 190),
        str(ev.trafficType || 'direct', 32),
        str(ev.searchEngine || '', 64),
        str(ev.searchQuery || '', 190),
        str(ev.utmSource || '', 100),
        str(ev.utmMedium || '', 100),
        str(ev.utmCampaign || '', 140),
        str(ev.country || 'Unknown', 64),
        str(ev.city || 'Unknown', 100),
        str(ev.deviceType || 'Desktop', 24),
        str(ev.browser || 'Other', 48),
        str(ev.os || 'Other', 48),
        num(ev.createdAt, now)
      );
    }
    await conn.execute(
      `INSERT INTO analytics_events (
        id, visitor_hash, event_type, path, referrer_url, referrer_domain, traffic_type,
        search_engine, search_query, utm_source, utm_medium, utm_campaign,
        country, city, device_type, browser, os, created_at
      ) VALUES ${placeholders}
      ON DUPLICATE KEY UPDATE path=VALUES(path);`,
      params
    );
  }
  rowCounts.analytics_events = clickRows.length;

  // 26. vault_files (customer & guest 30-day attachments — strict deletion protection across GitHub updates)
  const retentionCutoffMsMysql = now - 30 * 24 * 60 * 60 * 1000;
  await conn.execute(
    `DELETE FROM vault_files WHERE expires_at > 0 AND expires_at <= ? AND created_at <= ?`,
    [now, retentionCutoffMsMysql]
  );
  const vFiles = Array.isArray(data.vaultFiles) ? data.vaultFiles : [];
  let syncedVaultCount = 0;
  for (const vf of vFiles) {
    const min30Days = num(vf?.createdAt, now) + 30 * 24 * 60 * 60 * 1000;
    const effectiveExpiresAt = Math.max(num(vf?.expiresAt, min30Days), min30Days);
    if (!vf?.id || effectiveExpiresAt <= now) continue;
    const ownerStr = str(vf.ownerId || '', 128);
    const isGuestFile = Boolean(vf.isGuest) || ownerStr.startsWith('guest:');
    const visitorIdStr = str(
      vf.guestVisitorId || (ownerStr.startsWith('guest:') ? ownerStr.slice('guest:'.length) : ''),
      128
    );
    try {
      await conn.execute(
        `INSERT INTO vault_files (
          id, owner_id, owner_email, is_guest, guest_visitor_id, original_name, safe_download_name, mime_type, size_bytes,
          tool, created_at, expires_at, retention_days, delete_protected, share_nonce, share_active, file_base64, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          owner_id=VALUES(owner_id), owner_email=VALUES(owner_email),
          is_guest=VALUES(is_guest),
          guest_visitor_id=COALESCE(NULLIF(VALUES(guest_visitor_id), ''), guest_visitor_id),
          original_name=VALUES(original_name),
          safe_download_name=VALUES(safe_download_name), mime_type=VALUES(mime_type), size_bytes=VALUES(size_bytes),
          tool=VALUES(tool), expires_at=GREATEST(expires_at, VALUES(expires_at)),
          retention_days=30, delete_protected=1,
          share_nonce=VALUES(share_nonce), share_active=VALUES(share_active),
          file_base64=COALESCE(NULLIF(VALUES(file_base64), ''), file_base64),
          updated_at=VALUES(updated_at);`,
        [
          str(vf.id, 128),
          ownerStr,
          str(vf.ownerEmail || '', 190),
          isGuestFile ? 1 : 0,
          visitorIdStr,
          str(vf.originalName || 'file', 255),
          str(vf.safeDownloadName || vf.originalName || 'file', 255),
          str(vf.mimeType || 'application/octet-stream', 128),
          Math.round(num(vf.size, 0)),
          str(vf.tool || 'wallet', 64),
          num(vf.createdAt, now),
          effectiveExpiresAt,
          30,
          1,
          str(vf.shareNonce || '', 128),
          vf.shareActive ? 1 : 0,
          vf.fileBase64 ? String(vf.fileBase64) : '',
          now,
        ]
      );
      syncedVaultCount += 1;
    } catch (err) {
      console.warn('[DB Sync] Skipping oversized/unwritable vault_file row:', vf.id, err instanceof Error ? err.message : err);
    }
  }
  rowCounts.vault_files = syncedVaultCount;

  // 27. forum_categories, forum_tickets, forum_attachments, contact_submissions
  const fd = data.forumData || {};
  const fCats = Array.isArray(fd.categories) ? fd.categories : [];
  for (let i = 0; i < fCats.length; i++) {
    const cat = fCats[i];
    if (!cat?.id) continue;
    await conn.execute(
      `INSERT INTO forum_categories (id, name, slug, description, color, sort_order, updated_at)
       VALUES (?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), slug=VALUES(slug), description=VALUES(description),
         color=VALUES(color), sort_order=VALUES(sort_order), updated_at=VALUES(updated_at);`,
      [
        str(cat.id, 128),
        str(cat.name || cat.id, 120),
        str(cat.slug || cat.id, 128),
        str(cat.description || '', 1000),
        str(cat.color || 'indigo', 32),
        i,
        now,
      ]
    );
  }
  rowCounts.forum_categories = fCats.length;

  const fTickets = Array.isArray(fd.tickets) ? fd.tickets : [];
  for (const t of fTickets) {
    if (!t?.id) continue;
    await conn.execute(
      `INSERT INTO forum_tickets (
        id, ticket_number, category_id, title, status, priority, visibility, pinned,
        author_id, author_name, author_email, data_json, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE
        ticket_number=VALUES(ticket_number), category_id=VALUES(category_id), title=VALUES(title),
        status=VALUES(status), priority=VALUES(priority), visibility=VALUES(visibility),
        pinned=VALUES(pinned), author_id=VALUES(author_id), author_name=VALUES(author_name),
        author_email=VALUES(author_email), data_json=VALUES(data_json), updated_at=VALUES(updated_at);`,
      [
        str(t.id, 128),
        str(t.ticketNumber || '', 64),
        str(t.categoryId || '', 128),
        str(t.title || '', 255),
        str(t.status || 'open', 32),
        str(t.priority || 'normal', 32),
        str(t.visibility || 'public', 32),
        t.pinned ? 1 : 0,
        str(t.authorId || '', 128),
        str(t.authorName || '', 190),
        str(t.authorEmail || '', 190),
        safeJson(t),
        num(t.createdAt, now),
        num(t.updatedAt, now),
      ]
    );
  }
  rowCounts.forum_tickets = fTickets.length;

  const fAtts = Array.isArray(fd.attachments) ? fd.attachments : [];
  let syncedAttCount = 0;
  for (const att of fAtts) {
    if (!att?.id) continue;
    const attCreated = num(att.createdAt, now);
    const attExpires = Math.max(num(att.expiresAt, attCreated + 30 * 24 * 60 * 60 * 1000), attCreated + 30 * 24 * 60 * 60 * 1000);
    try {
      await conn.execute(
        `INSERT INTO forum_attachments (
          id, ticket_id, reply_id, original_name, stored_file_name, mime_type, size_bytes,
          sha256, scan_status, is_image, file_base64, created_at, expires_at, retention_days, delete_protected
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          ticket_id=VALUES(ticket_id), reply_id=VALUES(reply_id), original_name=VALUES(original_name),
          stored_file_name=VALUES(stored_file_name), mime_type=VALUES(mime_type), size_bytes=VALUES(size_bytes),
          sha256=VALUES(sha256), scan_status=VALUES(scan_status), is_image=VALUES(is_image),
          expires_at=GREATEST(expires_at, VALUES(expires_at)), retention_days=30, delete_protected=1,
          file_base64=COALESCE(NULLIF(VALUES(file_base64), ''), file_base64);`,
        [
          str(att.id, 128),
          str(att.ticketId || '', 128),
          str(att.replyId || '', 128),
          str(att.name || 'attachment', 255),
          str(att.storedFileName || '', 255),
          str(att.mimeType || 'application/octet-stream', 128),
          Math.round(num(att.size, 0)),
          str(att.sha256 || '', 128),
          str(att.scanStatus || 'clean', 32),
          att.isImage ? 1 : 0,
          att.base64Data ? String(att.base64Data) : '',
          attCreated,
          attExpires,
          30,
          1,
        ]
      );
      syncedAttCount += 1;
    } catch (err) {
      console.warn('[DB Sync] Skipping oversized/unwritable forum_attachment row:', att.id, err instanceof Error ? err.message : err);
    }
  }
  rowCounts.forum_attachments = syncedAttCount;

  const fContacts = Array.isArray(fd.contactSubmissions) ? fd.contactSubmissions : [];
  for (const c of fContacts) {
    if (!c?.id) continue;
    await conn.execute(
      `INSERT INTO contact_submissions (id, name, email, phone, subject, message, status, created_at)
       VALUES (?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE status=VALUES(status);`,
      [
        str(c.id, 128),
        str(c.name || '', 190),
        str(c.email || '', 190),
        str(c.phone || '', 64),
        str(c.subject || '', 255),
        str(c.message || '', 8000),
        str(c.status || 'new', 32),
        num(c.createdAt, now),
      ]
    );
  }
  rowCounts.contact_submissions = fContacts.length;

  return summarize(rowCounts);
}

/**
 * Creates all 22 normalized relational tables (plus admin_settings managed by caller)
 * and upserts the entire non-secret Node.js store into PostgreSQL using parameterized queries.
 */
export async function syncFullSchemaToPostgres(
  client: pg.Client,
  data: FullDbSyncDataset
): Promise<FullDbSyncResult> {
  const now = Date.now();
  const rowCounts: Record<string, number> = {};
  const sc = data.siteConfig;
  const loginDesignId = str(data.authMethods?.loginDesignId || sc.loginDesignId || 'design-001', 64);
  const popup = sc.popupConfig;
  const topBar = sc.topBarConfig;
  const popupDesignId = str(popup?.designId || 'popup-001', 64);
  const menuSource = Array.isArray(sc.headerMenu) && sc.headerMenu.length > 0
    ? sc.headerMenu
    : Array.isArray(data.defaultHeaderMenu)
      ? data.defaultHeaderMenu
      : [];
  const flatMenu = flattenHeaderMenu(menuSource);
  const siteUpdated = num(sc.updatedAt, now);

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS site_config (
      id TEXT PRIMARY KEY, brand_name TEXT NOT NULL DEFAULT '', brand_first TEXT NOT NULL DEFAULT '',
      brand_accent TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '', accent_color TEXT NOT NULL DEFAULT 'rose',
      logo_url TEXT, login_design_id TEXT NOT NULL DEFAULT 'design-001', popup_design_id TEXT NOT NULL DEFAULT 'popup-001',
      announcement_enabled BOOLEAN NOT NULL DEFAULT FALSE, announcement_text TEXT NOT NULL DEFAULT '', announcement_url TEXT,
      hero_badge TEXT NOT NULL DEFAULT '', hero_title TEXT NOT NULL DEFAULT '', hero_subtitle TEXT,
      hero_primary_cta TEXT NOT NULL DEFAULT '', hero_secondary_cta TEXT NOT NULL DEFAULT '', hero_image_url TEXT,
      footer_tagline TEXT, footer_copyright TEXT NOT NULL DEFAULT '', seo_default_title TEXT NOT NULL DEFAULT '',
      seo_default_description TEXT, force_ssl BOOLEAN NOT NULL DEFAULT FALSE, ssl_upgrade_assets BOOLEAN NOT NULL DEFAULT FALSE,
      ssl_hsts_enabled BOOLEAN NOT NULL DEFAULT FALSE, adsense_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      adsense_client_id TEXT NOT NULL DEFAULT '', ads_txt_content TEXT, config_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS site_theme_design (
      id TEXT PRIMARY KEY, accent_color TEXT NOT NULL DEFAULT 'rose', brand_name TEXT NOT NULL DEFAULT '',
      brand_first TEXT NOT NULL DEFAULT '', brand_accent TEXT NOT NULL DEFAULT '', logo_url TEXT,
      login_design_id TEXT NOT NULL DEFAULT 'design-001', popup_design_id TEXT NOT NULL DEFAULT 'popup-001',
      announcement_enabled BOOLEAN NOT NULL DEFAULT FALSE, announcement_text TEXT NOT NULL DEFAULT '', announcement_url TEXT,
      hero_badge TEXT NOT NULL DEFAULT '', hero_title TEXT NOT NULL DEFAULT '', hero_subtitle TEXT,
      hero_primary_cta TEXT NOT NULL DEFAULT '', hero_secondary_cta TEXT NOT NULL DEFAULT '', hero_image_url TEXT,
      footer_tagline TEXT, footer_copyright TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '',
      seo_default_title TEXT NOT NULL DEFAULT '', seo_default_description TEXT,
      force_ssl BOOLEAN NOT NULL DEFAULT FALSE, ssl_upgrade_assets BOOLEAN NOT NULL DEFAULT FALSE,
      ssl_hsts_enabled BOOLEAN NOT NULL DEFAULT FALSE, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS site_logo_settings (
      id TEXT PRIMARY KEY,
      brand_name TEXT NOT NULL DEFAULT '',
      brand_first TEXT NOT NULL DEFAULT '',
      brand_accent TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT 'rose',
      logo_url TEXT,
      favicon_url TEXT,
      logo_image_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      logo_text_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      logo_text_position TEXT NOT NULL DEFAULT 'right',
      logo_text_first_color TEXT NOT NULL DEFAULT '',
      logo_text_accent_color TEXT NOT NULL DEFAULT '',
      logo_font_family TEXT NOT NULL DEFAULT '',
      logo_font_size INT NOT NULL DEFAULT 20,
      logo_font_weight TEXT NOT NULL DEFAULT '800',
      logo_tagline_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      logo_tagline_text TEXT NOT NULL DEFAULT '',
      logo_tagline_color TEXT NOT NULL DEFAULT '',
      updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS top_bar_settings (
      id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT TRUE, welcome_text TEXT NOT NULL DEFAULT '',
      link_url TEXT, bg_color TEXT NOT NULL DEFAULT '#0f172a', text_color TEXT NOT NULL DEFAULT '#ffffff',
      show_translator BOOLEAN NOT NULL DEFAULT TRUE, show_currency_switcher BOOLEAN NOT NULL DEFAULT TRUE,
      show_cart_button BOOLEAN NOT NULL DEFAULT TRUE, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS popup_settings (
      id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE, design_id TEXT NOT NULL DEFAULT 'popup-001',
      badge_text TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', body TEXT, image_url TEXT,
      coupon_code TEXT NOT NULL DEFAULT '', primary_cta_label TEXT NOT NULL DEFAULT '', primary_cta_url TEXT,
      dismiss_label TEXT NOT NULL DEFAULT '', trigger_type TEXT NOT NULL DEFAULT 'delay', delay_seconds INT NOT NULL DEFAULT 4,
      frequency TEXT NOT NULL DEFAULT 'once_per_session', target_pages TEXT NOT NULL DEFAULT 'all',
      show_backdrop BOOLEAN NOT NULL DEFAULT TRUE, custom_primary_color TEXT NOT NULL DEFAULT '',
      custom_bg_color TEXT NOT NULL DEFAULT '', custom_text_color TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS header_menu_items (
      id TEXT PRIMARY KEY, parent_id TEXT NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0,
      label TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '', active_color TEXT NOT NULL DEFAULT '', font_family TEXT NOT NULL DEFAULT '',
      font_size INT NOT NULL DEFAULT 14, font_weight INT NOT NULL DEFAULT 500,
      open_in_new_tab BOOLEAN NOT NULL DEFAULT FALSE, visible BOOLEAN NOT NULL DEFAULT TRUE,
      description TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS footer_links (
      id TEXT PRIMARY KEY, sort_order INT NOT NULL DEFAULT 0, label TEXT NOT NULL DEFAULT '', url TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS tool_seo_overrides (
      tool_key TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '', slug TEXT NOT NULL DEFAULT '',
      description TEXT, seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ad_slots (
      id TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', shortcode TEXT NOT NULL DEFAULT '',
      enabled BOOLEAN NOT NULL DEFAULT FALSE, slot_id TEXT NOT NULL DEFAULT '', format TEXT NOT NULL DEFAULT 'auto',
      full_width_responsive BOOLEAN NOT NULL DEFAULT TRUE, house_title TEXT NOT NULL DEFAULT '', house_url TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ads_txt_entries (
      id TEXT PRIMARY KEY, adsense_enabled BOOLEAN NOT NULL DEFAULT FALSE, adsense_client_id TEXT NOT NULL DEFAULT '',
      ads_txt_content TEXT, ad_slots_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS google_ads_settings (
      id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE, publisher_client_id TEXT NOT NULL DEFAULT '',
      publisher_pub_id TEXT NOT NULL DEFAULT '', ads_txt_content TEXT,
      enabled_slots_count INT NOT NULL DEFAULT 0, total_slots_count INT NOT NULL DEFAULT 0,
      ad_slots_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS email_settings (
      id TEXT PRIMARY KEY, active_provider TEXT NOT NULL DEFAULT 'preview_outbox', from_name TEXT NOT NULL DEFAULT '',
      from_email TEXT NOT NULL DEFAULT '', reply_to TEXT NOT NULL DEFAULT '', smtp_host TEXT NOT NULL DEFAULT '',
      smtp_port INT NOT NULL DEFAULT 587, smtp_secure BOOLEAN NOT NULL DEFAULT FALSE,
      mailgun_domain TEXT NOT NULL DEFAULT '', mailgun_region TEXT NOT NULL DEFAULT 'us', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS email_templates (
      id TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', layout TEXT NOT NULL DEFAULT 'clean',
      subject TEXT NOT NULL DEFAULT '', preheader TEXT NOT NULL DEFAULT '', badge_text TEXT NOT NULL DEFAULT '',
      greeting TEXT NOT NULL DEFAULT '', heading TEXT NOT NULL DEFAULT '', body_text TEXT, secondary_text TEXT,
      cta_label TEXT NOT NULL DEFAULT '', footer_note TEXT, brand_color TEXT NOT NULL DEFAULT '#e11d48',
      bg_color TEXT NOT NULL DEFAULT '#f8fafc', card_bg_color TEXT NOT NULL DEFAULT '#ffffff',
      text_color TEXT NOT NULL DEFAULT '#0f172a', button_text_color TEXT NOT NULL DEFAULT '#ffffff',
      logo_url TEXT, border_radius INT NOT NULL DEFAULT 14, show_code_box BOOLEAN NOT NULL DEFAULT FALSE,
      font_family TEXT NOT NULL DEFAULT 'system', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS auth_methods (
      id TEXT PRIMARY KEY, email_password_enabled BOOLEAN NOT NULL DEFAULT TRUE, registration_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      forgot_password_enabled BOOLEAN NOT NULL DEFAULT TRUE, magic_link_otp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      login_design_id TEXT NOT NULL DEFAULT 'design-001', oauth_providers_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'customer',
      phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '', notes TEXT,
      password_salt TEXT NOT NULL DEFAULT '', password_hash TEXT NOT NULL DEFAULT '',
      job_title TEXT NOT NULL DEFAULT '', website TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '', postal_code TEXT NOT NULL DEFAULT '', tax_id TEXT NOT NULL DEFAULT '',
      bio TEXT, avatar_url TEXT, custom_fields_json TEXT,
      created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL DEFAULT 0
    );`,
    `CREATE TABLE IF NOT EXISTS customer_profiles (
      user_id TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT '', full_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '', job_title TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', postal_code TEXT NOT NULL DEFAULT '',
      tax_id TEXT NOT NULL DEFAULT '', bio TEXT, notes TEXT, avatar_url TEXT, custom_fields_json TEXT,
      updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS vault_files (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT '', owner_email TEXT NOT NULL DEFAULT '',
      is_guest BOOLEAN NOT NULL DEFAULT FALSE, guest_visitor_id TEXT NOT NULL DEFAULT '',
      original_name TEXT NOT NULL DEFAULT '', safe_download_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream', size_bytes BIGINT NOT NULL DEFAULT 0,
      tool TEXT NOT NULL DEFAULT 'wallet', created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL,
      retention_days INT NOT NULL DEFAULT 30, delete_protected BOOLEAN NOT NULL DEFAULT TRUE,
      share_nonce TEXT NOT NULL DEFAULT '', share_active BOOLEAN NOT NULL DEFAULT FALSE,
      file_base64 TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS forum_categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', slug TEXT NOT NULL DEFAULT '',
      description TEXT, color TEXT NOT NULL DEFAULT 'indigo', sort_order INT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS forum_tickets (
      id TEXT PRIMARY KEY, ticket_number TEXT NOT NULL DEFAULT '', category_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', priority TEXT NOT NULL DEFAULT 'normal',
      visibility TEXT NOT NULL DEFAULT 'public', pinned BOOLEAN NOT NULL DEFAULT FALSE,
      author_id TEXT NOT NULL DEFAULT '', author_name TEXT NOT NULL DEFAULT '', author_email TEXT NOT NULL DEFAULT '',
      data_json TEXT NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS forum_attachments (
      id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL DEFAULT '', reply_id TEXT NOT NULL DEFAULT '',
      original_name TEXT NOT NULL DEFAULT '', stored_file_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT 'application/octet-stream', size_bytes BIGINT NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL DEFAULT '', scan_status TEXT NOT NULL DEFAULT 'clean',
      is_image BOOLEAN NOT NULL DEFAULT FALSE, file_base64 TEXT, created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL DEFAULT 0, retention_days INT NOT NULL DEFAULT 30, delete_protected BOOLEAN NOT NULL DEFAULT TRUE
    );`,
    `CREATE TABLE IF NOT EXISTS contact_submissions (
      id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', message TEXT,
      status TEXT NOT NULL DEFAULT 'new', created_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS cms_items (
      id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'post', status TEXT NOT NULL DEFAULT 'draft', slug TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '', excerpt TEXT, content_html TEXT, featured_image TEXT, video_url TEXT,
      category TEXT NOT NULL DEFAULT '', tags_json TEXT, author TEXT NOT NULL DEFAULT 'Admin',
      seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT, show_in_footer BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL DEFAULT 0, published_at BIGINT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_rules (
      id TEXT PRIMARY KEY, currency_code TEXT NOT NULL DEFAULT 'USD', currency_symbol TEXT NOT NULL DEFAULT '$',
      one_time_unlock_price DOUBLE PRECISION NOT NULL DEFAULT 0, high_compression_price DOUBLE PRECISION NOT NULL DEFAULT 0,
      subscription_enabled BOOLEAN NOT NULL DEFAULT FALSE, guest_free_limit INT NOT NULL DEFAULT 3,
      login_required_after_guest BOOLEAN NOT NULL DEFAULT TRUE,
      free_quota_limit INT NOT NULL DEFAULT 3, free_quota_period TEXT NOT NULL DEFAULT 'day', rules_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_plans (
      id TEXT PRIMARY KEY, slug TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', price DOUBLE PRECISION NOT NULL DEFAULT 0,
      billing_interval TEXT NOT NULL DEFAULT 'month', active BOOLEAN NOT NULL DEFAULT TRUE, featured BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order INT NOT NULL DEFAULT 0, data_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_products (
      id TEXT PRIMARY KEY, slug TEXT NOT NULL DEFAULT '', sku TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT 'digital', price DOUBLE PRECISION NOT NULL DEFAULT 0,
      compare_price DOUBLE PRECISION, active BOOLEAN NOT NULL DEFAULT TRUE, has_subscription_override BOOLEAN NOT NULL DEFAULT FALSE,
      data_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_currencies (
      code TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', symbol TEXT NOT NULL DEFAULT '', rate_from_usd DOUBLE PRECISION NOT NULL DEFAULT 1,
      decimals INT NOT NULL DEFAULT 2, enabled BOOLEAN NOT NULL DEFAULT FALSE, is_default BOOLEAN NOT NULL DEFAULT FALSE, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_orders (
      id TEXT PRIMARY KEY, order_number TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending',
      customer_name TEXT NOT NULL DEFAULT '', customer_email TEXT NOT NULL DEFAULT '', currency_code TEXT NOT NULL DEFAULT 'USD',
      total DOUBLE PRECISION NOT NULL DEFAULT 0, payment_method TEXT NOT NULL DEFAULT '', items_json TEXT,
      created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_entitlements (
      member_key TEXT PRIMARY KEY, email TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', plan_id TEXT NOT NULL DEFAULT '',
      credits INT NOT NULL DEFAULT 0, single_unlocks INT NOT NULL DEFAULT 0, expires_at BIGINT, data_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS download_quota_usage (
      member_key TEXT PRIMARY KEY, is_guest BOOLEAN NOT NULL DEFAULT TRUE, period_key TEXT NOT NULL DEFAULT '',
      used_count INT NOT NULL DEFAULT 0, last_download_at BIGINT NOT NULL DEFAULT 0, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS error_logs (
      id TEXT PRIMARY KEY, level TEXT NOT NULL DEFAULT 'error', source TEXT NOT NULL DEFAULT 'server',
      path TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, created_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS backup_snapshots (
      id TEXT PRIMARY KEY, reason TEXT NOT NULL DEFAULT 'manual', label TEXT NOT NULL DEFAULT '',
      size_bytes BIGINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL DEFAULT 0, table_counts_json TEXT, snapshot_json TEXT
    );`,
    `CREATE TABLE IF NOT EXISTS db_sync_settings (
      id TEXT PRIMARY KEY, schedule_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      default_interval_minutes INT NOT NULL DEFAULT 15, daily_times_json TEXT,
      source_target_id TEXT NOT NULL DEFAULT 'local', targets_meta_json TEXT,
      history_json TEXT, last_backup_at BIGINT, last_sync_at BIGINT, last_sync_summary TEXT NOT NULL DEFAULT '',
      last_scheduled_run_at BIGINT, last_daily_slot_key TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS backup_failover_settings (
      id TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE,
      primary_target_id TEXT NOT NULL DEFAULT 'local-nodejs-primary',
      active_target_id TEXT NOT NULL DEFAULT 'local-nodejs-primary',
      standby_order_json TEXT, failure_threshold INT NOT NULL DEFAULT 2,
      auto_failback BOOLEAN NOT NULL DEFAULT TRUE, check_interval_seconds INT NOT NULL DEFAULT 60,
      last_auto_backup_at BIGINT, health_json TEXT, events_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY, visitor_hash TEXT NOT NULL DEFAULT '', event_type TEXT NOT NULL DEFAULT 'pageview',
      path TEXT NOT NULL DEFAULT '/', referrer_url TEXT, referrer_domain TEXT NOT NULL DEFAULT 'direct',
      traffic_type TEXT NOT NULL DEFAULT 'direct', search_engine TEXT NOT NULL DEFAULT '',
      search_query TEXT NOT NULL DEFAULT '', utm_source TEXT NOT NULL DEFAULT '',
      utm_medium TEXT NOT NULL DEFAULT '', utm_campaign TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'Unknown', city TEXT NOT NULL DEFAULT 'Unknown',
      device_type TEXT NOT NULL DEFAULT 'Desktop', browser TEXT NOT NULL DEFAULT 'Other',
      os TEXT NOT NULL DEFAULT 'Other', created_at BIGINT NOT NULL
    );`,
  ];

  for (const ddl of ddlStatements) {
    await client.query(ddl);
  }

  // Upgrade older existing PostgreSQL tables safely
  const pgAlterStatements = [
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS brand_first TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS brand_accent TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS logo_url TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS login_design_id TEXT NOT NULL DEFAULT 'design-001';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS popup_design_id TEXT NOT NULL DEFAULT 'popup-001';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS announcement_enabled BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS announcement_text TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS announcement_url TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_badge TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_title TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_subtitle TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_primary_cta TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_secondary_cta TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS hero_image_url TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS footer_tagline TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS footer_copyright TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS seo_default_title TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS seo_default_description TEXT;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS force_ssl BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS ssl_upgrade_assets BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE site_config ADD COLUMN IF NOT EXISTS ssl_hsts_enabled BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE cms_items ADD COLUMN IF NOT EXISTS video_url TEXT;`,
    `ALTER TABLE cms_items ADD COLUMN IF NOT EXISTS author TEXT NOT NULL DEFAULT 'Admin';`,
    `ALTER TABLE cms_items ADD COLUMN IF NOT EXISTS show_in_footer BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE cms_items ADD COLUMN IF NOT EXISTS created_at BIGINT NOT NULL DEFAULT 0;`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_salt TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS website TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS postal_code TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS tax_id TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_fields_json TEXT;`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at BIGINT NOT NULL DEFAULT 0;`,
    `ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS expires_at BIGINT NOT NULL DEFAULT 0;`,
    `ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS table_counts_json TEXT;`,
    `ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS snapshot_json TEXT;`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS history_json TEXT;`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS last_backup_at BIGINT;`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS last_sync_at BIGINT;`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS last_sync_summary TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS last_scheduled_run_at BIGINT;`,
    `ALTER TABLE db_sync_settings ADD COLUMN IF NOT EXISTS last_daily_slot_key TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE backup_failover_settings ADD COLUMN IF NOT EXISTS last_auto_backup_at BIGINT;`,
    `ALTER TABLE backup_failover_settings ADD COLUMN IF NOT EXISTS health_json TEXT;`,
    `ALTER TABLE backup_failover_settings ADD COLUMN IF NOT EXISTS events_json TEXT;`,
    `ALTER TABLE ecommerce_rules ADD COLUMN IF NOT EXISTS subscription_enabled BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE ecommerce_rules ADD COLUMN IF NOT EXISTS guest_free_limit INT NOT NULL DEFAULT 3;`,
    `ALTER TABLE ecommerce_rules ADD COLUMN IF NOT EXISTS login_required_after_guest BOOLEAN NOT NULL DEFAULT TRUE;`,
    `ALTER TABLE vault_files ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT FALSE;`,
    `ALTER TABLE vault_files ADD COLUMN IF NOT EXISTS guest_visitor_id TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE vault_files ADD COLUMN IF NOT EXISTS retention_days INT NOT NULL DEFAULT 30;`,
    `ALTER TABLE vault_files ADD COLUMN IF NOT EXISTS delete_protected BOOLEAN NOT NULL DEFAULT TRUE;`,
    `ALTER TABLE forum_attachments ADD COLUMN IF NOT EXISTS expires_at BIGINT NOT NULL DEFAULT 0;`,
    `ALTER TABLE forum_attachments ADD COLUMN IF NOT EXISTS retention_days INT NOT NULL DEFAULT 30;`,
    `ALTER TABLE forum_attachments ADD COLUMN IF NOT EXISTS delete_protected BOOLEAN NOT NULL DEFAULT TRUE;`,
  ];
  for (const stmt of pgAlterStatements) {
    try {
      await client.query(stmt);
    } catch {
      // safe to ignore
    }
  }

  // 1. site_config
  await client.query(
    `INSERT INTO site_config (
      id, brand_name, brand_first, brand_accent, contact_email, accent_color, logo_url,
      login_design_id, popup_design_id, announcement_enabled, announcement_text, announcement_url,
      hero_badge, hero_title, hero_subtitle, hero_primary_cta, hero_secondary_cta, hero_image_url,
      footer_tagline, footer_copyright, seo_default_title, seo_default_description,
      force_ssl, ssl_upgrade_assets, ssl_hsts_enabled,
      adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
    ON CONFLICT (id) DO UPDATE SET
      brand_name=EXCLUDED.brand_name, brand_first=EXCLUDED.brand_first, brand_accent=EXCLUDED.brand_accent,
      contact_email=EXCLUDED.contact_email, accent_color=EXCLUDED.accent_color, logo_url=EXCLUDED.logo_url,
      login_design_id=EXCLUDED.login_design_id, popup_design_id=EXCLUDED.popup_design_id,
      announcement_enabled=EXCLUDED.announcement_enabled, announcement_text=EXCLUDED.announcement_text, announcement_url=EXCLUDED.announcement_url,
      hero_badge=EXCLUDED.hero_badge, hero_title=EXCLUDED.hero_title, hero_subtitle=EXCLUDED.hero_subtitle,
      hero_primary_cta=EXCLUDED.hero_primary_cta, hero_secondary_cta=EXCLUDED.hero_secondary_cta, hero_image_url=EXCLUDED.hero_image_url,
      footer_tagline=EXCLUDED.footer_tagline, footer_copyright=EXCLUDED.footer_copyright,
      seo_default_title=EXCLUDED.seo_default_title, seo_default_description=EXCLUDED.seo_default_description,
      force_ssl=EXCLUDED.force_ssl, ssl_upgrade_assets=EXCLUDED.ssl_upgrade_assets, ssl_hsts_enabled=EXCLUDED.ssl_hsts_enabled,
      adsense_enabled=EXCLUDED.adsense_enabled, adsense_client_id=EXCLUDED.adsense_client_id, ads_txt_content=EXCLUDED.ads_txt_content,
      config_json=EXCLUDED.config_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', str(sc.brandName, 120), str(sc.brandFirst, 80), str(sc.brandAccent, 80),
      str(sc.contactEmail, 190), str(sc.accentColor, 32), str(sc.logoUrl || '', 2_000_000),
      loginDesignId, popupDesignId, Boolean(sc.announcementEnabled), str(sc.announcementText || '', 255),
      str(sc.announcementUrl || '', 2000), str(sc.heroBadge || '', 255), str(sc.heroTitle || '', 255),
      str(sc.heroSubtitle || '', 2000), str(sc.heroPrimaryCta || '', 120), str(sc.heroSecondaryCta || '', 120),
      str(sc.heroImageUrl || '', 2_000_000), str(sc.footerTagline || '', 2000), str(sc.footerCopyright || '', 255),
      str(sc.seoDefaultTitle || '', 255), str(sc.seoDefaultDescription || '', 2000),
      Boolean(sc.forceSsl), Boolean(sc.sslUpgradeAssets), Boolean(sc.sslHstsEnabled),
      Boolean(sc.adsenseEnabled), str(sc.adsenseClientId, 64), str(sc.adsTxtContent || ''),
      safeJson(sc), siteUpdated,
    ]
  );
  rowCounts.site_config = 1;

  // 2. site_theme_design
  await client.query(
    `INSERT INTO site_theme_design (
      id, accent_color, brand_name, brand_first, brand_accent, logo_url, login_design_id, popup_design_id,
      announcement_enabled, announcement_text, announcement_url, hero_badge, hero_title, hero_subtitle,
      hero_primary_cta, hero_secondary_cta, hero_image_url, footer_tagline, footer_copyright, contact_email,
      seo_default_title, seo_default_description, force_ssl, ssl_upgrade_assets, ssl_hsts_enabled, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
    ON CONFLICT (id) DO UPDATE SET
      accent_color=EXCLUDED.accent_color, brand_name=EXCLUDED.brand_name, brand_first=EXCLUDED.brand_first,
      brand_accent=EXCLUDED.brand_accent, logo_url=EXCLUDED.logo_url, login_design_id=EXCLUDED.login_design_id,
      popup_design_id=EXCLUDED.popup_design_id, announcement_enabled=EXCLUDED.announcement_enabled,
      announcement_text=EXCLUDED.announcement_text, announcement_url=EXCLUDED.announcement_url,
      hero_badge=EXCLUDED.hero_badge, hero_title=EXCLUDED.hero_title, hero_subtitle=EXCLUDED.hero_subtitle,
      hero_primary_cta=EXCLUDED.hero_primary_cta, hero_secondary_cta=EXCLUDED.hero_secondary_cta,
      hero_image_url=EXCLUDED.hero_image_url, footer_tagline=EXCLUDED.footer_tagline,
      footer_copyright=EXCLUDED.footer_copyright, contact_email=EXCLUDED.contact_email,
      seo_default_title=EXCLUDED.seo_default_title, seo_default_description=EXCLUDED.seo_default_description,
      force_ssl=EXCLUDED.force_ssl, ssl_upgrade_assets=EXCLUDED.ssl_upgrade_assets,
      ssl_hsts_enabled=EXCLUDED.ssl_hsts_enabled, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', str(sc.accentColor, 32), str(sc.brandName, 120), str(sc.brandFirst, 80), str(sc.brandAccent, 80),
      str(sc.logoUrl || '', 2_000_000), loginDesignId, popupDesignId, Boolean(sc.announcementEnabled),
      str(sc.announcementText || '', 255), str(sc.announcementUrl || '', 2000), str(sc.heroBadge || '', 255),
      str(sc.heroTitle || '', 255), str(sc.heroSubtitle || '', 2000), str(sc.heroPrimaryCta || '', 120),
      str(sc.heroSecondaryCta || '', 120), str(sc.heroImageUrl || '', 2_000_000), str(sc.footerTagline || '', 2000),
      str(sc.footerCopyright || '', 255), str(sc.contactEmail || '', 190), str(sc.seoDefaultTitle || '', 255),
      str(sc.seoDefaultDescription || '', 2000), Boolean(sc.forceSsl), Boolean(sc.sslUpgradeAssets),
      Boolean(sc.sslHstsEnabled), siteUpdated,
    ]
  );
  rowCounts.site_theme_design = 1;

  // 2b. site_logo_settings
  await client.query(
    `INSERT INTO site_logo_settings (
      id, brand_name, brand_first, brand_accent, accent_color, logo_url, favicon_url,
      logo_image_enabled, logo_text_enabled, logo_text_position, logo_text_first_color, logo_text_accent_color,
      logo_font_family, logo_font_size, logo_font_weight,
      logo_tagline_enabled, logo_tagline_text, logo_tagline_color, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
    ON CONFLICT (id) DO UPDATE SET
      brand_name=EXCLUDED.brand_name, brand_first=EXCLUDED.brand_first, brand_accent=EXCLUDED.brand_accent,
      accent_color=EXCLUDED.accent_color, logo_url=EXCLUDED.logo_url, favicon_url=EXCLUDED.favicon_url,
      logo_image_enabled=EXCLUDED.logo_image_enabled, logo_text_enabled=EXCLUDED.logo_text_enabled,
      logo_text_position=EXCLUDED.logo_text_position, logo_text_first_color=EXCLUDED.logo_text_first_color,
      logo_text_accent_color=EXCLUDED.logo_text_accent_color, logo_font_family=EXCLUDED.logo_font_family,
      logo_font_size=EXCLUDED.logo_font_size, logo_font_weight=EXCLUDED.logo_font_weight,
      logo_tagline_enabled=EXCLUDED.logo_tagline_enabled, logo_tagline_text=EXCLUDED.logo_tagline_text,
      logo_tagline_color=EXCLUDED.logo_tagline_color, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      str(sc.brandName, 120),
      str(sc.brandFirst, 80),
      str(sc.brandAccent, 80),
      str(sc.accentColor, 32),
      str(sc.logoUrl || '', 2_000_000),
      str(sc.faviconUrl || '', 500_000),
      sc.logoImageEnabled !== false,
      sc.logoTextEnabled !== false,
      str(sc.logoTextPosition || 'right', 16),
      str(sc.logoTextFirstColor || '', 32),
      str(sc.logoTextAccentColor || '', 32),
      str(sc.logoFontFamily || '', 120),
      Math.round(num(sc.logoFontSize, 20)),
      str(sc.logoFontWeight || '800', 16),
      Boolean(sc.logoTaglineEnabled),
      str(sc.logoTaglineText || '', 160),
      str(sc.logoTaglineColor || '', 32),
      siteUpdated,
    ]
  );
  rowCounts.site_logo_settings = 1;

  // 3. top_bar_settings
  await client.query(
    `INSERT INTO top_bar_settings (
      id, enabled, welcome_text, link_url, bg_color, text_color,
      show_translator, show_currency_switcher, show_cart_button, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    ON CONFLICT (id) DO UPDATE SET
      enabled=EXCLUDED.enabled, welcome_text=EXCLUDED.welcome_text, link_url=EXCLUDED.link_url,
      bg_color=EXCLUDED.bg_color, text_color=EXCLUDED.text_color, show_translator=EXCLUDED.show_translator,
      show_currency_switcher=EXCLUDED.show_currency_switcher, show_cart_button=EXCLUDED.show_cart_button,
      updated_at=EXCLUDED.updated_at;`,
    [
      'primary', topBar?.enabled !== false, str(topBar?.welcomeText || '', 255), str(topBar?.linkUrl || '', 2000),
      str(topBar?.bgColor || '#0f172a', 32), str(topBar?.textColor || '#ffffff', 32),
      topBar?.showTranslator !== false, topBar?.showCurrencySwitcher !== false, topBar?.showCartButton !== false, siteUpdated,
    ]
  );
  rowCounts.top_bar_settings = 1;

  // 4. popup_settings
  await client.query(
    `INSERT INTO popup_settings (
      id, enabled, design_id, badge_text, title, body, image_url, coupon_code,
      primary_cta_label, primary_cta_url, dismiss_label, trigger_type, delay_seconds,
      frequency, target_pages, show_backdrop, custom_primary_color, custom_bg_color,
      custom_text_color, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
    ON CONFLICT (id) DO UPDATE SET
      enabled=EXCLUDED.enabled, design_id=EXCLUDED.design_id, badge_text=EXCLUDED.badge_text,
      title=EXCLUDED.title, body=EXCLUDED.body, image_url=EXCLUDED.image_url,
      coupon_code=EXCLUDED.coupon_code, primary_cta_label=EXCLUDED.primary_cta_label,
      primary_cta_url=EXCLUDED.primary_cta_url, dismiss_label=EXCLUDED.dismiss_label,
      trigger_type=EXCLUDED.trigger_type, delay_seconds=EXCLUDED.delay_seconds,
      frequency=EXCLUDED.frequency, target_pages=EXCLUDED.target_pages,
      show_backdrop=EXCLUDED.show_backdrop, custom_primary_color=EXCLUDED.custom_primary_color,
      custom_bg_color=EXCLUDED.custom_bg_color, custom_text_color=EXCLUDED.custom_text_color,
      updated_at=EXCLUDED.updated_at;`,
    [
      'primary', Boolean(popup?.enabled), popupDesignId, str(popup?.badgeText || '', 120),
      str(popup?.title || '', 255), str(popup?.body || '', 2000), str(popup?.imageUrl || '', 2000),
      str(popup?.couponCode || '', 80), str(popup?.primaryCtaLabel || '', 120), str(popup?.primaryCtaUrl || '', 2000),
      str(popup?.dismissLabel || '', 80), str(popup?.trigger || 'delay', 32), Math.round(num(popup?.delaySeconds, 4)),
      str(popup?.frequency || 'once_per_session', 32), str(popup?.targetPages || 'all', 32),
      popup?.showBackdrop !== false, str(popup?.customPrimaryColor || '', 32),
      str(popup?.customBgColor || '', 32), str(popup?.customTextColor || '', 32), siteUpdated,
    ]
  );
  rowCounts.popup_settings = 1;

  // 5. header_menu_items
  for (const m of flatMenu) {
    await client.query(
      `INSERT INTO header_menu_items (
        id, parent_id, sort_order, label, url, icon, color, active_color,
        font_family, font_size, font_weight, open_in_new_tab, visible, description, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      ON CONFLICT (id) DO UPDATE SET
        parent_id=EXCLUDED.parent_id, sort_order=EXCLUDED.sort_order, label=EXCLUDED.label,
        url=EXCLUDED.url, icon=EXCLUDED.icon, color=EXCLUDED.color, active_color=EXCLUDED.active_color,
        font_family=EXCLUDED.font_family, font_size=EXCLUDED.font_size, font_weight=EXCLUDED.font_weight,
        open_in_new_tab=EXCLUDED.open_in_new_tab, visible=EXCLUDED.visible,
        description=EXCLUDED.description, updated_at=EXCLUDED.updated_at;`,
      [
        m.id, m.parentId, m.sortOrder, m.label, m.url, m.icon, m.color, m.activeColor,
        m.fontFamily, m.fontSize, m.fontWeight, m.openInNewTab, m.visible, m.description, siteUpdated,
      ]
    );
  }
  if (flatMenu.length > 0) {
    await client.query(`DELETE FROM header_menu_items WHERE NOT (id = ANY($1::text[]))`, [flatMenu.map((m) => m.id)]);
  } else {
    await client.query(`DELETE FROM header_menu_items`);
  }
  rowCounts.header_menu_items = flatMenu.length;

  // 6. footer_links
  const footerLinks = Array.isArray(sc.footerLinks) ? sc.footerLinks : [];
  const footerIds: string[] = [];
  for (let i = 0; i < footerLinks.length; i++) {
    const fl = footerLinks[i];
    if (!fl?.label && !fl?.url) continue;
    const id = `footer-${i + 1}`;
    footerIds.push(id);
    await client.query(
      `INSERT INTO footer_links (id, sort_order, label, url, updated_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO UPDATE SET sort_order=EXCLUDED.sort_order, label=EXCLUDED.label, url=EXCLUDED.url, updated_at=EXCLUDED.updated_at;`,
      [id, i, str(fl.label, 120), str(fl.url, 500), siteUpdated]
    );
  }
  if (footerIds.length > 0) {
    await client.query(`DELETE FROM footer_links WHERE NOT (id = ANY($1::text[]))`, [footerIds]);
  } else {
    await client.query(`DELETE FROM footer_links`);
  }
  rowCounts.footer_links = footerIds.length;

  // 7. tool_seo_overrides
  const overrideEntries = Object.entries(sc.toolOverrides || {});
  for (const [toolKey, ov] of overrideEntries) {
    if (!toolKey || !ov) continue;
    await client.query(
      `INSERT INTO tool_seo_overrides (tool_key, title, slug, description, seo_title, seo_description, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (tool_key) DO UPDATE SET title=EXCLUDED.title, slug=EXCLUDED.slug, description=EXCLUDED.description,
         seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description, updated_at=EXCLUDED.updated_at;`,
      [
        str(toolKey, 128), str(ov.title || '', 255), str(ov.slug || '', 128),
        str(ov.description || '', 2000), str(ov.seoTitle || '', 255), str(ov.seoDescription || '', 2000), siteUpdated,
      ]
    );
  }
  if (overrideEntries.length > 0) {
    await client.query(
      `DELETE FROM tool_seo_overrides WHERE NOT (tool_key = ANY($1::text[]))`,
      [overrideEntries.map(([k]) => str(k, 128))]
    );
  }
  rowCounts.tool_seo_overrides = overrideEntries.length;

  // 8. ad_slots
  const adSlots = Array.isArray(sc.adSlots) ? sc.adSlots : [];
  for (const slot of adSlots) {
    if (!slot?.id) continue;
    await client.query(
      `INSERT INTO ad_slots (
        id, label, shortcode, enabled, slot_id, format, full_width_responsive,
        house_title, house_url, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (id) DO UPDATE SET
        label=EXCLUDED.label, shortcode=EXCLUDED.shortcode, enabled=EXCLUDED.enabled,
        slot_id=EXCLUDED.slot_id, format=EXCLUDED.format, full_width_responsive=EXCLUDED.full_width_responsive,
        house_title=EXCLUDED.house_title, house_url=EXCLUDED.house_url, updated_at=EXCLUDED.updated_at;`,
      [
        str(slot.id, 64), str(slot.label || slot.id, 190), str(slot.shortcode || '', 120),
        Boolean(slot.enabled), str(slot.slotId || '', 120), str(slot.format || 'auto', 32),
        slot.fullWidthResponsive !== false, str(slot.houseTitle || '', 255), str(slot.houseUrl || '', 2000), siteUpdated,
      ]
    );
  }
  rowCounts.ad_slots = adSlots.length;

  // 9. ads_txt_entries
  await client.query(
    `INSERT INTO ads_txt_entries (id, adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET adsense_enabled=EXCLUDED.adsense_enabled, adsense_client_id=EXCLUDED.adsense_client_id,
       ads_txt_content=EXCLUDED.ads_txt_content, ad_slots_json=EXCLUDED.ad_slots_json, updated_at=EXCLUDED.updated_at;`,
    ['primary', Boolean(sc.adsenseEnabled), str(sc.adsenseClientId, 64), str(sc.adsTxtContent || ''), safeJson(adSlots), siteUpdated]
  );
  rowCounts.ads_txt_entries = 1;

  // 9b. google_ads_settings
  const pubIdOnlyPg = str(sc.adsenseClientId || '', 64).replace(/^ca-/i, '');
  const enabledSlotsCountPg = adSlots.filter((s) => s && s.enabled).length;
  await client.query(
    `INSERT INTO google_ads_settings (
      id, enabled, publisher_client_id, publisher_pub_id, ads_txt_content,
      enabled_slots_count, total_slots_count, ad_slots_json, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (id) DO UPDATE SET
      enabled=EXCLUDED.enabled, publisher_client_id=EXCLUDED.publisher_client_id,
      publisher_pub_id=EXCLUDED.publisher_pub_id, ads_txt_content=EXCLUDED.ads_txt_content,
      enabled_slots_count=EXCLUDED.enabled_slots_count, total_slots_count=EXCLUDED.total_slots_count,
      ad_slots_json=EXCLUDED.ad_slots_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', Boolean(sc.adsenseEnabled), str(sc.adsenseClientId, 64), pubIdOnlyPg,
      str(sc.adsTxtContent || ''), enabledSlotsCountPg, adSlots.length, safeJson(adSlots), siteUpdated,
    ]
  );
  rowCounts.google_ads_settings = 1;

  // 10. email_settings
  await client.query(
    `INSERT INTO email_settings (id, active_provider, from_name, from_email, reply_to, smtp_host, smtp_port, smtp_secure, mailgun_domain, mailgun_region, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (id) DO UPDATE SET active_provider=EXCLUDED.active_provider, from_name=EXCLUDED.from_name, from_email=EXCLUDED.from_email,
       reply_to=EXCLUDED.reply_to, smtp_host=EXCLUDED.smtp_host, smtp_port=EXCLUDED.smtp_port, smtp_secure=EXCLUDED.smtp_secure,
       mailgun_domain=EXCLUDED.mailgun_domain, mailgun_region=EXCLUDED.mailgun_region, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', str(data.emailSettings.activeProvider, 64), str(data.emailSettings.fromName, 120),
      str(data.emailSettings.fromEmail, 190), str(data.emailSettings.replyTo, 190), str(data.emailSettings.smtpHost, 190),
      Math.round(num(data.emailSettings.smtpPort, 587)), Boolean(data.emailSettings.smtpSecure),
      str(data.emailSettings.mailgunDomain || '', 190), str(data.emailSettings.mailgunRegion || 'us', 16),
      num(data.emailSettings.updatedAt, now),
    ]
  );
  rowCounts.email_settings = 1;

  // 11. email_templates
  const tplEntries = Object.entries(data.emailTemplates || {});
  for (const [tplId, tpl] of tplEntries) {
    if (!tplId || !tpl) continue;
    await client.query(
      `INSERT INTO email_templates (
        id, label, layout, subject, preheader, badge_text, greeting, heading, body_text,
        secondary_text, cta_label, footer_note, brand_color, bg_color, card_bg_color,
        text_color, button_text_color, logo_url, border_radius, show_code_box, font_family, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
      ON CONFLICT (id) DO UPDATE SET
        label=EXCLUDED.label, layout=EXCLUDED.layout, subject=EXCLUDED.subject, preheader=EXCLUDED.preheader,
        badge_text=EXCLUDED.badge_text, greeting=EXCLUDED.greeting, heading=EXCLUDED.heading,
        body_text=EXCLUDED.body_text, secondary_text=EXCLUDED.secondary_text, cta_label=EXCLUDED.cta_label,
        footer_note=EXCLUDED.footer_note, brand_color=EXCLUDED.brand_color, bg_color=EXCLUDED.bg_color,
        card_bg_color=EXCLUDED.card_bg_color, text_color=EXCLUDED.text_color,
        button_text_color=EXCLUDED.button_text_color, logo_url=EXCLUDED.logo_url,
        border_radius=EXCLUDED.border_radius, show_code_box=EXCLUDED.show_code_box,
        font_family=EXCLUDED.font_family, updated_at=EXCLUDED.updated_at;`,
      [
        str(tplId, 64), str(tpl.label || tplId, 120), str(tpl.layout || 'clean', 64),
        str(tpl.subject || '', 255), str(tpl.preheader || '', 255), str(tpl.badgeText || '', 120),
        str(tpl.greeting || '', 160), str(tpl.heading || '', 255), str(tpl.bodyText || '', 4000),
        str(tpl.secondaryText || '', 2000), str(tpl.ctaLabel || '', 120), str(tpl.footerNote || '', 1000),
        str(tpl.brandColor || '#e11d48', 32), str(tpl.bgColor || '#f8fafc', 32), str(tpl.cardBgColor || '#ffffff', 32),
        str(tpl.textColor || '#0f172a', 32), str(tpl.buttonTextColor || '#ffffff', 32), str(tpl.logoUrl || '', 500_000),
        Math.round(num(tpl.borderRadius, 14)), Boolean(tpl.showCodeBox), str(tpl.fontFamily || 'system', 64),
        num(data.emailSettings.updatedAt, now),
      ]
    );
  }
  rowCounts.email_templates = tplEntries.length;

  // 12. auth_methods
  await client.query(
    `INSERT INTO auth_methods (id, email_password_enabled, registration_enabled, forgot_password_enabled, magic_link_otp_enabled, login_design_id, oauth_providers_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO UPDATE SET email_password_enabled=EXCLUDED.email_password_enabled, registration_enabled=EXCLUDED.registration_enabled,
       forgot_password_enabled=EXCLUDED.forgot_password_enabled, magic_link_otp_enabled=EXCLUDED.magic_link_otp_enabled,
       login_design_id=EXCLUDED.login_design_id, oauth_providers_json=EXCLUDED.oauth_providers_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', Boolean(data.authMethods.emailPasswordEnabled), Boolean(data.authMethods.registrationEnabled),
      Boolean(data.authMethods.forgotPasswordEnabled), Boolean(data.authMethods.magicLinkOtpEnabled),
      loginDesignId, safeJson(data.authMethods.oauthProviders || []), num(data.authMethods.updatedAt, now),
    ]
  );
  rowCounts.auth_methods = 1;

  // 13. users & customer_profiles
  for (const u of data.users) {
    if (!u?.id) continue;
    const customJson = safeJson(u.customFields && typeof u.customFields === 'object' ? u.customFields : {});
    const uUpdated = num(u.updatedAt, num(u.createdAt, now));
    await client.query(
      `INSERT INTO users (
        id, name, email, role, phone, company, notes,
        password_salt, password_hash, job_title, website, address, city, state, country, postal_code, tax_id,
        bio, avatar_url, custom_fields_json, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
      ON CONFLICT (id) DO UPDATE SET
        name=EXCLUDED.name, email=EXCLUDED.email, role=EXCLUDED.role, phone=EXCLUDED.phone,
        company=EXCLUDED.company, notes=EXCLUDED.notes,
        password_salt=COALESCE(NULLIF(EXCLUDED.password_salt, ''), users.password_salt),
        password_hash=COALESCE(NULLIF(EXCLUDED.password_hash, ''), users.password_hash),
        job_title=EXCLUDED.job_title, website=EXCLUDED.website, address=EXCLUDED.address,
        city=EXCLUDED.city, state=EXCLUDED.state, country=EXCLUDED.country, postal_code=EXCLUDED.postal_code,
        tax_id=EXCLUDED.tax_id, bio=EXCLUDED.bio, avatar_url=EXCLUDED.avatar_url,
        custom_fields_json=EXCLUDED.custom_fields_json, updated_at=EXCLUDED.updated_at;`,
      [
        str(u.id, 128), str(u.name, 190), str(u.email, 190), str(u.role, 32), str(u.phone || '', 64),
        str(u.company || '', 190), str(u.notes || '', 2000), str(u.passwordSalt || '', 128),
        str(u.passwordHash || '', 256), str(u.jobTitle || '', 120), str(u.website || '', 255),
        str(u.address || '', 255), str(u.city || '', 100), str(u.state || '', 100),
        str(u.country || '', 100), str(u.postalCode || '', 32), str(u.taxId || '', 80),
        str(u.bio || '', 4000), str(u.avatarUrl || '', 500_000), customJson, num(u.createdAt, now), uUpdated,
      ]
    );
    await client.query(
      `INSERT INTO customer_profiles (
        user_id, email, full_name, phone, company, job_title, website, address, city, state, country,
        postal_code, tax_id, bio, notes, avatar_url, custom_fields_json, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT (user_id) DO UPDATE SET
        email=EXCLUDED.email, full_name=EXCLUDED.full_name, phone=EXCLUDED.phone, company=EXCLUDED.company,
        job_title=EXCLUDED.job_title, website=EXCLUDED.website, address=EXCLUDED.address, city=EXCLUDED.city,
        state=EXCLUDED.state, country=EXCLUDED.country, postal_code=EXCLUDED.postal_code, tax_id=EXCLUDED.tax_id,
        bio=EXCLUDED.bio, notes=EXCLUDED.notes, avatar_url=EXCLUDED.avatar_url,
        custom_fields_json=EXCLUDED.custom_fields_json, updated_at=EXCLUDED.updated_at;`,
      [
        str(u.id, 128), str(u.email, 190), str(u.name, 190), str(u.phone || '', 64), str(u.company || '', 190),
        str(u.jobTitle || '', 120), str(u.website || '', 255), str(u.address || '', 255), str(u.city || '', 100),
        str(u.state || '', 100), str(u.country || '', 100), str(u.postalCode || '', 32), str(u.taxId || '', 80),
        str(u.bio || '', 4000), str(u.notes || '', 2000), str(u.avatarUrl || '', 500_000), customJson, uUpdated,
      ]
    );
  }
  rowCounts.users = data.users.length;
  rowCounts.customer_profiles = data.users.length;

  // 14. cms_items
  for (const c of data.cmsItems) {
    await client.query(
      `INSERT INTO cms_items (
        id, type, status, slug, title, excerpt, content_html, featured_image, video_url,
        category, tags_json, author, seo_title, seo_description, show_in_footer,
        created_at, published_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT (id) DO UPDATE SET
        type=EXCLUDED.type, status=EXCLUDED.status, slug=EXCLUDED.slug, title=EXCLUDED.title,
        excerpt=EXCLUDED.excerpt, content_html=EXCLUDED.content_html, featured_image=EXCLUDED.featured_image,
        video_url=EXCLUDED.video_url, category=EXCLUDED.category, tags_json=EXCLUDED.tags_json,
        author=EXCLUDED.author, seo_title=EXCLUDED.seo_title, seo_description=EXCLUDED.seo_description,
        show_in_footer=EXCLUDED.show_in_footer, published_at=EXCLUDED.published_at, updated_at=EXCLUDED.updated_at;`,
      [
        str(c.id, 128), str(c.type, 32), str(c.status, 32), str(c.slug, 128), str(c.title, 255),
        str(c.excerpt || '', 2000), str(c.contentHtml || '', 400000), str(c.featuredImage || '', 2000),
        str(c.videoUrl || '', 2000), str(c.category || '', 100), safeJson(c.tags || []),
        str(c.author || 'Admin', 120), str(c.seoTitle || '', 255), str(c.seoDescription || '', 2000),
        Boolean(c.showInFooter), num(c.createdAt, num(c.updatedAt, now)),
        c.publishedAt ? num(c.publishedAt) : null, num(c.updatedAt, now),
      ]
    );
  }
  rowCounts.cms_items = data.cmsItems.length;

  // 15. ecommerce_rules
  const rules = data.ecommerce.rules || {};
  const defaultCode = str(rules.currencyCode || 'USD', 12).toUpperCase();
  await client.query(
    `INSERT INTO ecommerce_rules (
      id, currency_code, currency_symbol, one_time_unlock_price, high_compression_price,
      subscription_enabled, guest_free_limit, login_required_after_guest,
      free_quota_limit, free_quota_period, rules_json, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (id) DO UPDATE SET
      currency_code=EXCLUDED.currency_code, currency_symbol=EXCLUDED.currency_symbol,
      one_time_unlock_price=EXCLUDED.one_time_unlock_price, high_compression_price=EXCLUDED.high_compression_price,
      subscription_enabled=EXCLUDED.subscription_enabled, guest_free_limit=EXCLUDED.guest_free_limit,
      login_required_after_guest=EXCLUDED.login_required_after_guest,
      free_quota_limit=EXCLUDED.free_quota_limit, free_quota_period=EXCLUDED.free_quota_period,
      rules_json=EXCLUDED.rules_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      defaultCode,
      str(rules.currencySymbol || '$', 12),
      num(rules.oneTimeUnlockPrice, 0),
      num(rules.highCompressionPrice, 0),
      rules.subscriptionEnabled === true,
      Math.max(0, Math.round(num(rules.guestFreeDownloadsLimit, 3))),
      rules.loginRequiredAfterGuest !== false,
      Math.max(0, Math.round(num(rules.freeDownloadsLimit ?? rules.freeDownloadsPerPeriod ?? rules.freeQuotaLimit, 3))),
      str(rules.freePeriod ?? rules.freeDownloadPeriod ?? rules.freeQuotaPeriod ?? 'day', 32),
      safeJson(rules),
      now,
    ]
  );
  rowCounts.ecommerce_rules = 1;

  // 16. ecommerce_plans
  for (const p of data.ecommerce.plans || []) {
    if (!p?.id) continue;
    await client.query(
      `INSERT INTO ecommerce_plans (id, slug, name, price, billing_interval, active, featured, sort_order, data_json, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug, name=EXCLUDED.name, price=EXCLUDED.price,
         billing_interval=EXCLUDED.billing_interval, active=EXCLUDED.active, featured=EXCLUDED.featured,
         sort_order=EXCLUDED.sort_order, data_json=EXCLUDED.data_json, updated_at=EXCLUDED.updated_at;`,
      [str(p.id, 128), str(p.slug || '', 128), str(p.name || '', 190), num(p.price, 0), str(p.interval || 'month', 32), p.active !== false, Boolean(p.featured), Math.round(num(p.sortOrder, 0)), safeJson(p), now]
    );
  }
  rowCounts.ecommerce_plans = (data.ecommerce.plans || []).length;

  // 17. ecommerce_products
  for (const prod of data.ecommerce.products || []) {
    if (!prod?.id) continue;
    await client.query(
      `INSERT INTO ecommerce_products (id, slug, sku, name, category, type, price, compare_price, active, has_subscription_override, data_json, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug, sku=EXCLUDED.sku, name=EXCLUDED.name, category=EXCLUDED.category,
         type=EXCLUDED.type, price=EXCLUDED.price, compare_price=EXCLUDED.compare_price, active=EXCLUDED.active,
         has_subscription_override=EXCLUDED.has_subscription_override, data_json=EXCLUDED.data_json, updated_at=EXCLUDED.updated_at;`,
      [
        str(prod.id, 128), str(prod.slug || '', 128), str(prod.sku || '', 128), str(prod.name || '', 190),
        str(prod.category || '', 128), str(prod.type || 'digital', 32), num(prod.price, 0),
        prod.comparePrice != null ? num(prod.comparePrice, 0) : null, prod.active !== false,
        Boolean(prod.subscriptionOverride?.enabled), safeJson(prod), now,
      ]
    );
  }
  rowCounts.ecommerce_products = (data.ecommerce.products || []).length;

  // 18. ecommerce_currencies
  for (const c of data.ecommerce.currencies || []) {
    if (!c?.code) continue;
    const code = str(c.code, 12).toUpperCase();
    await client.query(
      `INSERT INTO ecommerce_currencies (code, name, symbol, rate_from_usd, decimals, enabled, is_default, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name, symbol=EXCLUDED.symbol, rate_from_usd=EXCLUDED.rate_from_usd,
         decimals=EXCLUDED.decimals, enabled=EXCLUDED.enabled, is_default=EXCLUDED.is_default, updated_at=EXCLUDED.updated_at;`,
      [code, str(c.name || code, 120), str(c.symbol || code, 16), num(c.rateFromUsd, 1), Math.round(num(c.decimals, 2)), Boolean(c.enabled || code === defaultCode), code === defaultCode, now]
    );
  }
  rowCounts.ecommerce_currencies = (data.ecommerce.currencies || []).length;

  // 19. ecommerce_orders
  for (const o of data.ecommerce.orders || []) {
    if (!o?.id) continue;
    await client.query(
      `INSERT INTO ecommerce_orders (id, order_number, status, customer_name, customer_email, currency_code, total, payment_method, items_json, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status, customer_name=EXCLUDED.customer_name, customer_email=EXCLUDED.customer_email,
         currency_code=EXCLUDED.currency_code, total=EXCLUDED.total, payment_method=EXCLUDED.payment_method,
         items_json=EXCLUDED.items_json, updated_at=EXCLUDED.updated_at;`,
      [str(o.id, 128), str(o.orderNumber || o.id, 64), str(o.status || 'pending', 32), str(o.customerName || '', 190), str(o.customerEmail || '', 190), str(o.currencyCode || defaultCode, 12), num(o.total, 0), str(o.paymentMethod || '', 64), safeJson(o.items || []), num(o.createdAt, now), num(o.updatedAt, now)]
    );
  }
  rowCounts.ecommerce_orders = (data.ecommerce.orders || []).length;

  // 20. ecommerce_entitlements
  const entEntries = Object.entries(data.ecommerce.entitlements || {});
  for (const [key, ent] of entEntries) {
    if (!key || !ent) continue;
    await client.query(
      `INSERT INTO ecommerce_entitlements (member_key, email, name, plan_id, credits, single_unlocks, expires_at, data_json, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (member_key) DO UPDATE SET email=EXCLUDED.email, name=EXCLUDED.name, plan_id=EXCLUDED.plan_id,
         credits=EXCLUDED.credits, single_unlocks=EXCLUDED.single_unlocks, expires_at=EXCLUDED.expires_at,
         data_json=EXCLUDED.data_json, updated_at=EXCLUDED.updated_at;`,
      [str(key, 190), str(ent.email || '', 190), str(ent.name || '', 190), str(ent.planId || '', 128), Math.round(num(ent.credits, 0)), Math.round(num(ent.singleUnlocks, 0)), ent.planExpiresAt ? num(ent.planExpiresAt) : null, safeJson(ent), now]
    );
  }
  rowCounts.ecommerce_entitlements = entEntries.length;

  // 21. error_logs
  const logs = (data.errorLogs || []).slice(0, 100);
  for (const lg of logs) {
    if (!lg?.id) continue;
    await client.query(
      `INSERT INTO error_logs (id, level, source, path, message, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET level=EXCLUDED.level, message=EXCLUDED.message;`,
      [str(lg.id, 128), str(lg.level || 'error', 32), str(lg.source || 'server', 64), str(lg.path || '', 255), str(lg.message || '', 2000), num(lg.timestamp, now)]
    );
  }
  rowCounts.error_logs = logs.length;

  // 22. backup_snapshots
  await client.query(`DELETE FROM backup_snapshots WHERE expires_at > 0 AND expires_at <= $1`, [now]);
  const bkListPg = (data.backupSnapshots || []).filter((bk) => bk?.id && (num(bk.expiresAt, 0) === 0 || num(bk.expiresAt, 0) > now));
  let syncedBkPg = 0;
  for (const bk of bkListPg) {
    try {
      await client.query(
        `INSERT INTO backup_snapshots (id, reason, label, size_bytes, created_at, expires_at, table_counts_json, snapshot_json)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET
           reason=EXCLUDED.reason, label=EXCLUDED.label, size_bytes=EXCLUDED.size_bytes,
           expires_at=EXCLUDED.expires_at, table_counts_json=EXCLUDED.table_counts_json,
           snapshot_json=COALESCE(NULLIF(EXCLUDED.snapshot_json, ''), backup_snapshots.snapshot_json);`,
        [
          str(bk.id, 128),
          str(bk.reason || 'manual', 64),
          str(bk.label || '', 255),
          Math.round(num(bk.sizeBytes, 0)),
          num(bk.createdAt, now),
          num(bk.expiresAt, num(bk.createdAt, now) + 30 * 24 * 60 * 60 * 1000),
          safeJson(bk.tableCounts || {}),
          bk.snapshotJson ? String(bk.snapshotJson) : '',
        ]
      );
      syncedBkPg += 1;
    } catch (err) {
      console.warn('[DB Sync] Skipping oversized/unwritable PG backup_snapshot row:', bk.id, err instanceof Error ? err.message : err);
    }
  }
  if (data.backupSyncComplete) {
    const activeBkIdsPg = bkListPg.map((bk) => str(bk.id, 128));
    if (activeBkIdsPg.length > 0) {
      const ph = activeBkIdsPg.map((_, i) => `$${i + 1}`).join(',');
      await client.query(`DELETE FROM backup_snapshots WHERE id NOT IN (${ph}) AND expires_at > 0 AND expires_at <= $${activeBkIdsPg.length + 1}`, [...activeBkIdsPg, now]);
    }
  }
  rowCounts.backup_snapshots = syncedBkPg;

  if (data.dbSyncSettings) {
    const ds = data.dbSyncSettings;
    await client.query(
      `INSERT INTO db_sync_settings (
        id, schedule_enabled, default_interval_minutes, daily_times_json,
        source_target_id, targets_meta_json, history_json,
        last_backup_at, last_sync_at, last_sync_summary,
        last_scheduled_run_at, last_daily_slot_key, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (id) DO UPDATE SET
        schedule_enabled=EXCLUDED.schedule_enabled, default_interval_minutes=EXCLUDED.default_interval_minutes,
        daily_times_json=EXCLUDED.daily_times_json, source_target_id=EXCLUDED.source_target_id,
        targets_meta_json=EXCLUDED.targets_meta_json, history_json=EXCLUDED.history_json,
        last_backup_at=EXCLUDED.last_backup_at, last_sync_at=EXCLUDED.last_sync_at,
        last_sync_summary=EXCLUDED.last_sync_summary, last_scheduled_run_at=EXCLUDED.last_scheduled_run_at,
        last_daily_slot_key=EXCLUDED.last_daily_slot_key, updated_at=EXCLUDED.updated_at;`,
      [
        'primary',
        Boolean(ds.enabled),
        Math.round(num(ds.defaultIntervalMinutes, 15)),
        safeJson(ds.dailyTimes || []),
        str(ds.sourceTargetId || 'local', 128),
        safeJson(ds.targetsMeta || []),
        safeJson((ds.history || []).slice(0, 60)),
        ds.lastBackupAt ?? null,
        ds.lastSyncAt ?? null,
        str(ds.lastSyncSummary || '', 255),
        ds.lastScheduledRunAt ?? null,
        str(ds.lastDailySlotKey || '', 64),
        num(ds.updatedAt, now),
      ]
    );
    rowCounts.db_sync_settings = 1;
  }

  if (data.failoverSettings) {
    const fo = data.failoverSettings;
    await client.query(
      `INSERT INTO backup_failover_settings (
        id, enabled, primary_target_id, active_target_id, standby_order_json,
        failure_threshold, auto_failback, check_interval_seconds,
        last_auto_backup_at, health_json, events_json, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      ON CONFLICT (id) DO UPDATE SET
        enabled=EXCLUDED.enabled, primary_target_id=EXCLUDED.primary_target_id,
        active_target_id=EXCLUDED.active_target_id, standby_order_json=EXCLUDED.standby_order_json,
        failure_threshold=EXCLUDED.failure_threshold, auto_failback=EXCLUDED.auto_failback,
        check_interval_seconds=EXCLUDED.check_interval_seconds, last_auto_backup_at=EXCLUDED.last_auto_backup_at,
        health_json=EXCLUDED.health_json, events_json=EXCLUDED.events_json, updated_at=EXCLUDED.updated_at;`,
      [
        'primary',
        Boolean(fo.enabled),
        str(fo.primaryTargetId || 'local-nodejs-primary', 128),
        str(fo.activeTargetId || 'local-nodejs-primary', 128),
        safeJson(fo.standbyOrder || []),
        Math.round(num(fo.failureThreshold, 2)),
        fo.autoFailback !== false,
        Math.round(num(fo.checkIntervalSeconds, 60)),
        fo.lastAutoBackupAt ?? null,
        safeJson(fo.health || {}),
        safeJson((fo.events || []).slice(0, 100)),
        num(fo.updatedAt, now),
      ]
    );
    rowCounts.backup_failover_settings = 1;
  }

  const clickRowsPg = (data.analyticsEvents || []).slice(-500);
  for (const ev of clickRowsPg) {
    if (!ev?.id) continue;
    await client.query(
      `INSERT INTO analytics_events (
        id, visitor_hash, event_type, path, referrer_url, referrer_domain, traffic_type,
        search_engine, search_query, utm_source, utm_medium, utm_campaign,
        country, city, device_type, browser, os, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT (id) DO NOTHING;`,
      [
        str(ev.id, 128), str(ev.visitorHash || '', 32), str(ev.eventType || 'pageview', 24),
        str(ev.path || '/', 255), str(ev.referrerUrl || '', 600), str(ev.referrerDomain || 'direct', 190),
        str(ev.trafficType || 'direct', 32), str(ev.searchEngine || '', 64), str(ev.searchQuery || '', 190),
        str(ev.utmSource || '', 100), str(ev.utmMedium || '', 100), str(ev.utmCampaign || '', 140),
        str(ev.country || 'Unknown', 64), str(ev.city || 'Unknown', 100), str(ev.deviceType || 'Desktop', 24),
        str(ev.browser || 'Other', 48), str(ev.os || 'Other', 48), num(ev.createdAt, now),
      ]
    );
  }
  rowCounts.analytics_events = clickRowsPg.length;

  // 26. vault_files (30-day retention & deletion protection across GitHub updates)
  const retentionCutoffMsPg = now - 30 * 24 * 60 * 60 * 1000;
  await client.query(
    `DELETE FROM vault_files WHERE expires_at > 0 AND expires_at <= $1 AND created_at <= $2`,
    [now, retentionCutoffMsPg]
  );
  const vFilesPg = Array.isArray(data.vaultFiles) ? data.vaultFiles : [];
  let syncedVaultPg = 0;
  for (const vf of vFilesPg) {
    const min30Days = num(vf?.createdAt, now) + 30 * 24 * 60 * 60 * 1000;
    const effectiveExpiresAt = Math.max(num(vf?.expiresAt, min30Days), min30Days);
    if (!vf?.id || effectiveExpiresAt <= now) continue;
    const ownerStr = str(vf.ownerId || '', 128);
    const isGuestFile = Boolean(vf.isGuest) || ownerStr.startsWith('guest:');
    const visitorIdStr = str(
      vf.guestVisitorId || (ownerStr.startsWith('guest:') ? ownerStr.slice('guest:'.length) : ''),
      128
    );
    try {
      await client.query(
        `INSERT INTO vault_files (
          id, owner_id, owner_email, is_guest, guest_visitor_id, original_name, safe_download_name, mime_type, size_bytes,
          tool, created_at, expires_at, retention_days, delete_protected, share_nonce, share_active, file_base64, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
        ON CONFLICT (id) DO UPDATE SET
          owner_id=EXCLUDED.owner_id, owner_email=EXCLUDED.owner_email,
          is_guest=EXCLUDED.is_guest,
          guest_visitor_id=COALESCE(NULLIF(EXCLUDED.guest_visitor_id, ''), vault_files.guest_visitor_id),
          original_name=EXCLUDED.original_name,
          safe_download_name=EXCLUDED.safe_download_name, mime_type=EXCLUDED.mime_type, size_bytes=EXCLUDED.size_bytes,
          tool=EXCLUDED.tool, expires_at=GREATEST(vault_files.expires_at, EXCLUDED.expires_at),
          retention_days=30, delete_protected=TRUE,
          share_nonce=EXCLUDED.share_nonce, share_active=EXCLUDED.share_active,
          file_base64=COALESCE(NULLIF(EXCLUDED.file_base64, ''), vault_files.file_base64),
          updated_at=EXCLUDED.updated_at;`,
        [
          str(vf.id, 128), ownerStr, str(vf.ownerEmail || '', 190), isGuestFile, visitorIdStr,
          str(vf.originalName || 'file', 255), str(vf.safeDownloadName || vf.originalName || 'file', 255),
          str(vf.mimeType || 'application/octet-stream', 128), Math.round(num(vf.size, 0)),
          str(vf.tool || 'wallet', 64), num(vf.createdAt, now), effectiveExpiresAt, 30, true,
          str(vf.shareNonce || '', 128), Boolean(vf.shareActive), vf.fileBase64 ? String(vf.fileBase64) : '', now,
        ]
      );
      syncedVaultPg += 1;
    } catch (err) {
      console.warn('[PG Sync] Skipping oversized/unwritable vault_file row:', vf.id, err instanceof Error ? err.message : err);
    }
  }
  rowCounts.vault_files = syncedVaultPg;

  // 27. forum_categories, forum_tickets, forum_attachments, contact_submissions
  const fdPg = data.forumData || {};
  const fCatsPg = Array.isArray(fdPg.categories) ? fdPg.categories : [];
  for (let i = 0; i < fCatsPg.length; i++) {
    const cat = fCatsPg[i];
    if (!cat?.id) continue;
    await client.query(
      `INSERT INTO forum_categories (id, name, slug, description, color, sort_order, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, slug=EXCLUDED.slug, description=EXCLUDED.description,
         color=EXCLUDED.color, sort_order=EXCLUDED.sort_order, updated_at=EXCLUDED.updated_at;`,
      [str(cat.id, 128), str(cat.name || cat.id, 120), str(cat.slug || cat.id, 128), str(cat.description || '', 1000), str(cat.color || 'indigo', 32), i, now]
    );
  }
  rowCounts.forum_categories = fCatsPg.length;

  const fTicketsPg = Array.isArray(fdPg.tickets) ? fdPg.tickets : [];
  for (const t of fTicketsPg) {
    if (!t?.id) continue;
    await client.query(
      `INSERT INTO forum_tickets (
        id, ticket_number, category_id, title, status, priority, visibility, pinned,
        author_id, author_name, author_email, data_json, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT (id) DO UPDATE SET
        ticket_number=EXCLUDED.ticket_number, category_id=EXCLUDED.category_id, title=EXCLUDED.title,
        status=EXCLUDED.status, priority=EXCLUDED.priority, visibility=EXCLUDED.visibility,
        pinned=EXCLUDED.pinned, author_id=EXCLUDED.author_id, author_name=EXCLUDED.author_name,
        author_email=EXCLUDED.author_email, data_json=EXCLUDED.data_json, updated_at=EXCLUDED.updated_at;`,
      [
        str(t.id, 128), str(t.ticketNumber || '', 64), str(t.categoryId || '', 128), str(t.title || '', 255),
        str(t.status || 'open', 32), str(t.priority || 'normal', 32), str(t.visibility || 'public', 32), Boolean(t.pinned),
        str(t.authorId || '', 128), str(t.authorName || '', 190), str(t.authorEmail || '', 190), safeJson(t),
        num(t.createdAt, now), num(t.updatedAt, now),
      ]
    );
  }
  rowCounts.forum_tickets = fTicketsPg.length;

  const fAttsPg = Array.isArray(fdPg.attachments) ? fdPg.attachments : [];
  let syncedAttPg = 0;
  for (const att of fAttsPg) {
    if (!att?.id) continue;
    const attCreated = num(att.createdAt, now);
    const attExpires = Math.max(num(att.expiresAt, attCreated + 30 * 24 * 60 * 60 * 1000), attCreated + 30 * 24 * 60 * 60 * 1000);
    try {
      await client.query(
        `INSERT INTO forum_attachments (
          id, ticket_id, reply_id, original_name, stored_file_name, mime_type, size_bytes,
          sha256, scan_status, is_image, file_base64, created_at, expires_at, retention_days, delete_protected
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (id) DO UPDATE SET
          ticket_id=EXCLUDED.ticket_id, reply_id=EXCLUDED.reply_id, original_name=EXCLUDED.original_name,
          stored_file_name=EXCLUDED.stored_file_name, mime_type=EXCLUDED.mime_type, size_bytes=EXCLUDED.size_bytes,
          sha256=EXCLUDED.sha256, scan_status=EXCLUDED.scan_status, is_image=EXCLUDED.is_image,
          expires_at=GREATEST(forum_attachments.expires_at, EXCLUDED.expires_at), retention_days=30, delete_protected=TRUE,
          file_base64=COALESCE(NULLIF(EXCLUDED.file_base64, ''), forum_attachments.file_base64);`,
        [
          str(att.id, 128), str(att.ticketId || '', 128), str(att.replyId || '', 128), str(att.name || 'attachment', 255),
          str(att.storedFileName || '', 255), str(att.mimeType || 'application/octet-stream', 128), Math.round(num(att.size, 0)),
          str(att.sha256 || '', 128), str(att.scanStatus || 'clean', 32), Boolean(att.isImage),
          att.base64Data ? String(att.base64Data) : '', attCreated, attExpires, 30, true,
        ]
      );
      syncedAttPg += 1;
    } catch (err) {
      console.warn('[PG Sync] Skipping oversized/unwritable forum_attachment row:', att.id, err instanceof Error ? err.message : err);
    }
  }
  rowCounts.forum_attachments = syncedAttPg;

  const fContactsPg = Array.isArray(fdPg.contactSubmissions) ? fdPg.contactSubmissions : [];
  for (const c of fContactsPg) {
    if (!c?.id) continue;
    await client.query(
      `INSERT INTO contact_submissions (id, name, email, phone, subject, message, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status;`,
      [str(c.id, 128), str(c.name || '', 190), str(c.email || '', 190), str(c.phone || '', 64), str(c.subject || '', 255), str(c.message || '', 8000), str(c.status || 'new', 32), num(c.createdAt, now)]
    );
  }
  rowCounts.contact_submissions = fContactsPg.length;

  return summarize(rowCounts);
}

export interface LoadedFullDbState {
  hasAnyData: boolean;
  siteConfig?: Partial<SiteConfig> & { updatedAt?: number };
  users?: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    phone?: string;
    company?: string;
    notes?: string;
    passwordSalt?: string;
    passwordHash?: string;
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
    createdAt: number;
    updatedAt?: number;
  }>;
  vaultFiles?: Array<{
    id: string;
    ownerId: string;
    ownerEmail?: string;
    isGuest?: boolean;
    guestVisitorId?: string;
    originalName: string;
    safeDownloadName: string;
    mimeType: string;
    size: number;
    tool: string;
    createdAt: number;
    expiresAt: number;
    deleteProtected?: boolean;
    shareNonce: string;
    shareActive: boolean;
    fileBase64?: string;
  }>;
  forumData?: {
    categories?: Array<Record<string, any>>;
    tickets?: Array<Record<string, any>>;
    attachments?: Array<{
      id: string;
      ticketId: string;
      replyId: string;
      name: string;
      storedFileName: string;
      mimeType: string;
      size: number;
      sha256: string;
      scanStatus: string;
      isImage: boolean;
      base64Data?: string;
      createdAt: number;
      expiresAt?: number;
      deleteProtected?: boolean;
    }>;
    contactSubmissions?: Array<Record<string, any>>;
  };
  adsTxtEntry?: {
    adsenseEnabled: boolean;
    adsenseClientId: string;
    adsTxtContent: string;
    adSlots?: Array<Record<string, any>>;
    updatedAt: number;
  };
  emailSettings?: {
    activeProvider?: string;
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure?: boolean;
    mailgunDomain?: string;
    mailgunRegion?: string;
    updatedAt?: number;
  };
  emailTemplates?: Record<string, EmailTemplateSyncRow>;
  authMethods?: {
    emailPasswordEnabled?: boolean;
    registrationEnabled?: boolean;
    forgotPasswordEnabled?: boolean;
    magicLinkOtpEnabled?: boolean;
    loginDesignId?: string;
    oauthProviders?: Array<Record<string, any>>;
    updatedAt?: number;
  };
  cmsItems?: Array<Record<string, any>>;
  ecommerce?: {
    rules?: Record<string, any>;
    rulesUpdatedAt?: number;
    plans?: Array<Record<string, any>>;
    products?: Array<Record<string, any>>;
    currencies?: Array<Record<string, any>>;
    orders?: Array<Record<string, any>>;
    entitlements?: Record<string, any>;
    usage?: Record<string, { periodKey: string; count: number; lastDownloadAt?: number }>;
    maxUpdatedAt: number;
  };
  backupSnapshots?: Array<{
    id: string;
    reason: string;
    label: string;
    sizeBytes: number;
    createdAt: number;
    expiresAt: number;
    tableCounts: Record<string, number>;
    snapshotJson?: string;
  }>;
  dbSyncSettings?: {
    enabled: boolean;
    defaultIntervalMinutes: number;
    dailyTimes: string[];
    sourceTargetId: string;
    targetsMeta: Array<Record<string, any>>;
    history?: Array<Record<string, any>>;
    lastBackupAt?: number | null;
    lastSyncAt?: number | null;
    lastSyncSummary?: string;
    lastScheduledRunAt?: number | null;
    lastDailySlotKey?: string;
    updatedAt: number;
  };
  failoverSettings?: {
    enabled: boolean;
    primaryTargetId: string;
    activeTargetId: string;
    standbyOrder: string[];
    failureThreshold: number;
    autoFailback: boolean;
    checkIntervalSeconds: number;
    lastAutoBackupAt?: number | null;
    health?: Record<string, any>;
    events?: Array<Record<string, any>>;
    updatedAt: number;
  };
  analyticsEvents?: Array<Record<string, any>>;
}

function safeParseJson<T = any>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw as T;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v === '1' || v.toLowerCase() === 'true' || v === 't';
  return false;
}

/**
 * Loads saved non-secret application state from MySQL / MariaDB using parameterized queries.
 * Dedicated tables (site_theme_design, top_bar_settings, popup_settings, header_menu_items,
 * footer_links, tool_seo_overrides, ad_slots, email_templates) overlay site_config so direct
 * SQL edits in phpMyAdmin / MySQL Workbench apply immediately on restart.
 */
export async function loadFullStateFromMysql(conn: mysql.Connection): Promise<LoadedFullDbState> {
  const out: LoadedFullDbState = { hasAnyData: false };

  try {
    const [rows] = (await conn.execute(
      `SELECT adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at FROM site_config WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.config_json, {});
      out.siteConfig = {
        ...parsed,
        adsenseEnabled: parseBool(row.adsense_enabled ?? parsed.adsenseEnabled),
        adsenseClientId: String(row.adsense_client_id ?? parsed.adsenseClientId ?? ''),
        adsTxtContent: String(row.ads_txt_content ?? parsed.adsTxtContent ?? ''),
        updatedAt: num(row.updated_at, num(parsed.updatedAt, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated site_theme_design overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM site_theme_design WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        accentColor: row.accent_color || out.siteConfig?.accentColor,
        brandName: row.brand_name ?? out.siteConfig?.brandName,
        brandFirst: row.brand_first ?? out.siteConfig?.brandFirst,
        brandAccent: row.brand_accent ?? out.siteConfig?.brandAccent,
        logoUrl: row.logo_url ?? out.siteConfig?.logoUrl,
        loginDesignId: row.login_design_id || out.siteConfig?.loginDesignId,
        announcementEnabled: parseBool(row.announcement_enabled),
        announcementText: row.announcement_text ?? out.siteConfig?.announcementText,
        announcementUrl: row.announcement_url ?? out.siteConfig?.announcementUrl,
        heroBadge: row.hero_badge ?? out.siteConfig?.heroBadge,
        heroTitle: row.hero_title ?? out.siteConfig?.heroTitle,
        heroSubtitle: row.hero_subtitle ?? out.siteConfig?.heroSubtitle,
        heroPrimaryCta: row.hero_primary_cta ?? out.siteConfig?.heroPrimaryCta,
        heroSecondaryCta: row.hero_secondary_cta ?? out.siteConfig?.heroSecondaryCta,
        heroImageUrl: row.hero_image_url ?? out.siteConfig?.heroImageUrl,
        footerTagline: row.footer_tagline ?? out.siteConfig?.footerTagline,
        footerCopyright: row.footer_copyright ?? out.siteConfig?.footerCopyright,
        contactEmail: row.contact_email ?? out.siteConfig?.contactEmail,
        seoDefaultTitle: row.seo_default_title ?? out.siteConfig?.seoDefaultTitle,
        seoDefaultDescription: row.seo_default_description ?? out.siteConfig?.seoDefaultDescription,
        forceSsl: parseBool(row.force_ssl),
        sslUpgradeAssets: parseBool(row.ssl_upgrade_assets),
        sslHstsEnabled: parseBool(row.ssl_hsts_enabled),
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated site_logo_settings overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM site_logo_settings WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        brandName: row.brand_name ?? out.siteConfig?.brandName,
        brandFirst: row.brand_first ?? out.siteConfig?.brandFirst,
        brandAccent: row.brand_accent ?? out.siteConfig?.brandAccent,
        accentColor: row.accent_color || out.siteConfig?.accentColor,
        logoUrl: row.logo_url ?? out.siteConfig?.logoUrl,
        faviconUrl: row.favicon_url ?? out.siteConfig?.faviconUrl,
        logoImageEnabled: row.logo_image_enabled != null ? parseBool(row.logo_image_enabled) : out.siteConfig?.logoImageEnabled,
        logoTextEnabled: row.logo_text_enabled != null ? parseBool(row.logo_text_enabled) : out.siteConfig?.logoTextEnabled,
        logoTextPosition: (row.logo_text_position || out.siteConfig?.logoTextPosition || 'right') as any,
        logoTextFirstColor: row.logo_text_first_color ?? out.siteConfig?.logoTextFirstColor,
        logoTextAccentColor: row.logo_text_accent_color ?? out.siteConfig?.logoTextAccentColor,
        logoFontFamily: row.logo_font_family ?? out.siteConfig?.logoFontFamily,
        logoFontSize: row.logo_font_size != null ? Math.round(num(row.logo_font_size, 20)) : out.siteConfig?.logoFontSize,
        logoFontWeight: (row.logo_font_weight || out.siteConfig?.logoFontWeight || '800') as any,
        logoTaglineEnabled: row.logo_tagline_enabled != null ? parseBool(row.logo_tagline_enabled) : out.siteConfig?.logoTaglineEnabled,
        logoTaglineText: row.logo_tagline_text ?? out.siteConfig?.logoTaglineText,
        logoTaglineColor: row.logo_tagline_color ?? out.siteConfig?.logoTaglineColor,
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated top_bar_settings overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM top_bar_settings WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        topBarConfig: {
          enabled: parseBool(row.enabled),
          welcomeText: String(row.welcome_text ?? ''),
          linkUrl: String(row.link_url ?? ''),
          bgColor: String(row.bg_color || '#0f172a'),
          textColor: String(row.text_color || '#ffffff'),
          showTranslator: parseBool(row.show_translator),
          showCurrencySwitcher: parseBool(row.show_currency_switcher),
          showCartButton: parseBool(row.show_cart_button),
        },
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated popup_settings overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM popup_settings WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        popupConfig: {
          enabled: parseBool(row.enabled),
          designId: String(row.design_id || 'popup-001'),
          badgeText: String(row.badge_text ?? ''),
          title: String(row.title ?? ''),
          body: String(row.body ?? ''),
          imageUrl: String(row.image_url ?? ''),
          couponCode: String(row.coupon_code ?? ''),
          primaryCtaLabel: String(row.primary_cta_label ?? ''),
          primaryCtaUrl: String(row.primary_cta_url ?? ''),
          dismissLabel: String(row.dismiss_label ?? ''),
          trigger: (row.trigger_type || 'delay') as any,
          delaySeconds: Math.round(num(row.delay_seconds, 4)),
          frequency: (row.frequency || 'once_per_session') as any,
          targetPages: (row.target_pages || 'all') as any,
          showBackdrop: parseBool(row.show_backdrop),
          customPrimaryColor: row.custom_primary_color ? String(row.custom_primary_color) : undefined,
          customBgColor: row.custom_bg_color ? String(row.custom_bg_color) : undefined,
          customTextColor: row.custom_text_color ? String(row.custom_text_color) : undefined,
        },
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated header_menu_items overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM header_menu_items ORDER BY sort_order ASC`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const flat: FlatMenuItem[] = rows.map((r: any) => ({
        id: String(r.id),
        parentId: String(r.parent_id || ''),
        sortOrder: Math.round(num(r.sort_order, 0)),
        label: String(r.label || ''),
        url: String(r.url || ''),
        icon: String(r.icon || ''),
        color: String(r.color || ''),
        activeColor: String(r.active_color || ''),
        fontFamily: String(r.font_family || ''),
        fontSize: Math.round(num(r.font_size, 14)),
        fontWeight: Math.round(num(r.font_weight, 500)),
        openInNewTab: parseBool(r.open_in_new_tab),
        visible: parseBool(r.visible),
        description: String(r.description || ''),
      }));
      out.siteConfig = {
        ...(out.siteConfig || {}),
        headerMenu: rebuildHeaderMenu(flat),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated footer_links overlay
  try {
    const [rows] = (await conn.execute(`SELECT label, url, sort_order FROM footer_links ORDER BY sort_order ASC`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        footerLinks: rows.map((r: any) => ({
          label: String(r.label || ''),
          url: String(r.url || ''),
        })),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated tool_seo_overrides overlay
  try {
    const [rows] = (await conn.execute(`SELECT * FROM tool_seo_overrides`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const overrides: Record<string, any> = {};
      for (const r of rows) {
        if (!r.tool_key) continue;
        overrides[String(r.tool_key)] = {
          title: String(r.title || ''),
          slug: String(r.slug || ''),
          description: String(r.description || ''),
          seoTitle: String(r.seo_title || ''),
          seoDescription: String(r.seo_description || ''),
        };
      }
      out.siteConfig = {
        ...(out.siteConfig || {}),
        toolOverrides: overrides,
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated ad_slots overlay
  let loadedAdSlots: Array<Record<string, any>> | undefined;
  try {
    const [rows] = (await conn.execute(`SELECT * FROM ad_slots`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      loadedAdSlots = rows.map((r: any) => ({
        id: String(r.id),
        label: String(r.label || r.id),
        shortcode: String(r.shortcode || ''),
        enabled: parseBool(r.enabled),
        slotId: String(r.slot_id || ''),
        format: String(r.format || 'auto'),
        fullWidthResponsive: parseBool(r.full_width_responsive),
        houseTitle: String(r.house_title || ''),
        houseUrl: String(r.house_url || ''),
      }));
      out.siteConfig = {
        ...(out.siteConfig || {}),
        adSlots: loadedAdSlots as any,
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at FROM ads_txt_entries WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const slots = safeParseJson<Array<Record<string, any>> | null>(row.ad_slots_json, null);
      out.adsTxtEntry = {
        adsenseEnabled: parseBool(row.adsense_enabled),
        adsenseClientId: String(row.adsense_client_id ?? ''),
        adsTxtContent: String(row.ads_txt_content ?? ''),
        adSlots: loadedAdSlots || (Array.isArray(slots) ? slots : undefined),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated google_ads_settings overlay (overrides ads_txt_entries if newer)
  try {
    const [rows] = (await conn.execute(
      `SELECT enabled, publisher_client_id, ads_txt_content, ad_slots_json, updated_at FROM google_ads_settings WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const slots = safeParseJson<Array<Record<string, any>> | null>(row.ad_slots_json, null);
      const rowUpdated = num(row.updated_at, 0);
      if (!out.adsTxtEntry || rowUpdated >= out.adsTxtEntry.updatedAt) {
        out.adsTxtEntry = {
          adsenseEnabled: parseBool(row.enabled),
          adsenseClientId: String(row.publisher_client_id ?? ''),
          adsTxtContent: String(row.ads_txt_content ?? ''),
          adSlots: loadedAdSlots || (Array.isArray(slots) ? slots : undefined),
          updatedAt: rowUpdated,
        };
      }
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT active_provider, from_name, from_email, reply_to, smtp_host, smtp_port, smtp_secure, mailgun_domain, mailgun_region, updated_at FROM email_settings WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.emailSettings = {
        activeProvider: String(row.active_provider || ''),
        fromName: String(row.from_name || ''),
        fromEmail: String(row.from_email || ''),
        replyTo: String(row.reply_to || ''),
        smtpHost: String(row.smtp_host || ''),
        smtpPort: Math.round(num(row.smtp_port, 587)),
        smtpSecure: parseBool(row.smtp_secure),
        mailgunDomain: String(row.mailgun_domain || ''),
        mailgunRegion: String(row.mailgun_region || 'us'),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(`SELECT * FROM email_templates`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const tplMap: Record<string, EmailTemplateSyncRow> = {};
      for (const r of rows) {
        if (!r.id) continue;
        tplMap[String(r.id)] = {
          id: String(r.id),
          label: String(r.label || r.id),
          layout: String(r.layout || 'clean'),
          subject: String(r.subject || ''),
          preheader: String(r.preheader || ''),
          badgeText: String(r.badge_text || ''),
          greeting: String(r.greeting || ''),
          heading: String(r.heading || ''),
          bodyText: String(r.body_text || ''),
          secondaryText: String(r.secondary_text || ''),
          ctaLabel: String(r.cta_label || ''),
          footerNote: String(r.footer_note || ''),
          brandColor: String(r.brand_color || '#e11d48'),
          bgColor: String(r.bg_color || '#f8fafc'),
          cardBgColor: String(r.card_bg_color || '#ffffff'),
          textColor: String(r.text_color || '#0f172a'),
          buttonTextColor: String(r.button_text_color || '#ffffff'),
          logoUrl: String(r.logo_url || ''),
          borderRadius: Math.round(num(r.border_radius, 14)),
          showCodeBox: parseBool(r.show_code_box),
          fontFamily: String(r.font_family || 'system'),
        };
      }
      out.emailTemplates = tplMap;
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT email_password_enabled, registration_enabled, forgot_password_enabled, magic_link_otp_enabled, login_design_id, oauth_providers_json, updated_at FROM auth_methods WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const oauth = safeParseJson<Array<Record<string, any>> | null>(row.oauth_providers_json, null);
      out.authMethods = {
        emailPasswordEnabled: parseBool(row.email_password_enabled),
        registrationEnabled: parseBool(row.registration_enabled),
        forgotPasswordEnabled: parseBool(row.forgot_password_enabled),
        magicLinkOtpEnabled: parseBool(row.magic_link_otp_enabled),
        loginDesignId: String(row.login_design_id || ''),
        oauthProviders: Array.isArray(oauth) ? oauth : undefined,
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(`SELECT * FROM cms_items`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      out.cmsItems = rows.map((r: any) => ({
        id: String(r.id),
        type: String(r.type || 'post'),
        status: String(r.status || 'draft'),
        slug: String(r.slug || ''),
        title: String(r.title || ''),
        excerpt: String(r.excerpt || ''),
        contentHtml: String(r.content_html || ''),
        featuredImage: String(r.featured_image || ''),
        videoUrl: String(r.video_url || ''),
        category: String(r.category || ''),
        tags: safeParseJson<string[]>(r.tags_json, []),
        author: String(r.author || 'Admin'),
        seoTitle: String(r.seo_title || ''),
        seoDescription: String(r.seo_description || ''),
        showInFooter: parseBool(r.show_in_footer),
        createdAt: num(r.created_at, num(r.updated_at, 0)),
        publishedAt: r.published_at != null ? num(r.published_at) : undefined,
        updatedAt: num(r.updated_at, 0),
      }));
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  const eco: NonNullable<LoadedFullDbState['ecommerce']> = { maxUpdatedAt: 0 };
  let ecoHasRows = false;

  try {
    const [rows] = (await conn.execute(
      `SELECT currency_code, currency_symbol, one_time_unlock_price, high_compression_price,
              subscription_enabled, guest_free_limit, login_required_after_guest,
              free_quota_limit, free_quota_period, rules_json, updated_at
       FROM ecommerce_rules WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.rules_json, {});
      eco.rules = {
        ...parsed,
        currencyCode: String(row.currency_code || parsed.currencyCode || 'USD').toUpperCase(),
        currencySymbol: String(row.currency_symbol || parsed.currencySymbol || '$'),
        oneTimeUnlockPrice: row.one_time_unlock_price != null ? num(row.one_time_unlock_price, 0) : parsed.oneTimeUnlockPrice,
        highCompressionPrice: row.high_compression_price != null ? num(row.high_compression_price, 0) : parsed.highCompressionPrice,
        subscriptionEnabled:
          row.subscription_enabled != null ? parseBool(row.subscription_enabled) : Boolean(parsed.subscriptionEnabled),
        guestFreeDownloadsLimit:
          row.guest_free_limit != null ? Math.max(0, Math.round(num(row.guest_free_limit, 3))) : parsed.guestFreeDownloadsLimit,
        loginRequiredAfterGuest:
          row.login_required_after_guest != null
            ? parseBool(row.login_required_after_guest)
            : parsed.loginRequiredAfterGuest !== false,
        freeDownloadsLimit:
          row.free_quota_limit != null ? Math.max(0, Math.round(num(row.free_quota_limit, 3))) : parsed.freeDownloadsLimit,
        freePeriod: String(row.free_quota_period || parsed.freePeriod || 'day'),
      };
      eco.rulesUpdatedAt = num(row.updated_at, 0);
      eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, eco.rulesUpdatedAt);
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(`SELECT data_json, sort_order, updated_at FROM ecommerce_plans ORDER BY sort_order ASC`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      eco.plans = rows
        .map((r: any) => {
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
          return safeParseJson<Record<string, any> | null>(r.data_json, null);
        })
        .filter(Boolean) as Array<Record<string, any>>;
      if (eco.plans.length > 0) ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(`SELECT data_json, updated_at FROM ecommerce_products`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      eco.products = rows
        .map((r: any) => {
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
          return safeParseJson<Record<string, any> | null>(r.data_json, null);
        })
        .filter(Boolean) as Array<Record<string, any>>;
      if (eco.products.length > 0) ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT code, name, symbol, rate_from_usd, decimals, enabled, is_default, updated_at FROM ecommerce_currencies`
    )) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      let defaultRow: { code: string; symbol: string } | null = null;
      eco.currencies = rows.map((r: any) => {
        eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
        const code = String(r.code || '').toUpperCase();
        const symbol = String(r.symbol || '');
        const isDef = parseBool(r.is_default);
        if (isDef && code) {
          defaultRow = { code, symbol: symbol || '$' };
        }
        return {
          code,
          name: String(r.name || ''),
          symbol,
          rateFromUsd: num(r.rate_from_usd, 1),
          decimals: Math.round(num(r.decimals, 2)),
          enabled: parseBool(r.enabled) || isDef,
        };
      });
      if (defaultRow) {
        const picked = defaultRow as { code: string; symbol: string };
        const ruleCode = String(eco.rules?.currencyCode || '').toUpperCase();
        if (!eco.rules || !ruleCode || (ruleCode === 'USD' && picked.code !== 'USD')) {
          eco.rules = {
            ...(eco.rules || {}),
            currencyCode: picked.code,
            currencySymbol: picked.symbol,
          };
        }
      }
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT id, order_number, status, customer_name, customer_email, currency_code, total, payment_method, items_json, created_at, updated_at FROM ecommerce_orders`
    )) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      eco.orders = rows.map((r: any) => ({
        id: String(r.id),
        orderNumber: String(r.order_number || r.id),
        status: String(r.status || 'pending'),
        customerName: String(r.customer_name || ''),
        customerEmail: String(r.customer_email || ''),
        currencyCode: String(r.currency_code || 'USD'),
        total: num(r.total, 0),
        paymentMethod: String(r.payment_method || ''),
        items: safeParseJson<any[]>(r.items_json, []),
        createdAt: num(r.created_at, 0),
        updatedAt: num(r.updated_at, 0),
      }));
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(`SELECT member_key, data_json, updated_at FROM ecommerce_entitlements`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const entMap: Record<string, any> = {};
      for (const r of rows) {
        const parsed = safeParseJson<Record<string, any> | null>(r.data_json, null);
        if (parsed && r.member_key) {
          entMap[String(r.member_key)] = parsed;
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
        }
      }
      if (Object.keys(entMap).length > 0) {
        eco.entitlements = entMap;
        ecoHasRows = true;
      }
    }
  } catch {
    // skip
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT member_key, period_key, used_count, last_download_at, updated_at FROM download_quota_usage`
    )) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const usageMap: Record<string, { periodKey: string; count: number; lastDownloadAt?: number }> = {};
      for (const r of rows) {
        if (!r?.member_key) continue;
        usageMap[String(r.member_key)] = {
          periodKey: String(r.period_key || ''),
          count: Math.max(0, Math.round(num(r.used_count, 0))),
          lastDownloadAt: Math.max(0, Math.round(num(r.last_download_at, 0))),
        };
        eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
      }
      if (Object.keys(usageMap).length > 0) {
        eco.usage = usageMap;
        ecoHasRows = true;
      }
    }
  } catch {
    // skip
  }



  if (ecoHasRows) {
    out.ecommerce = eco;
    out.hasAnyData = true;
  }

  try {
    const [rows] = (await conn.execute(`SELECT * FROM db_sync_settings WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.dbSyncSettings = {
        enabled: parseBool(row.schedule_enabled),
        defaultIntervalMinutes: Math.round(num(row.default_interval_minutes, 15)),
        dailyTimes: safeParseJson<string[]>(row.daily_times_json, []),
        sourceTargetId: String(row.source_target_id || 'local'),
        targetsMeta: safeParseJson<Array<Record<string, any>>>(row.targets_meta_json, []),
        history: safeParseJson<Array<Record<string, any>>>(row.history_json, []),
        lastBackupAt: row.last_backup_at !== null && row.last_backup_at !== undefined ? num(row.last_backup_at, 0) || null : null,
        lastSyncAt: row.last_sync_at !== null && row.last_sync_at !== undefined ? num(row.last_sync_at, 0) || null : null,
        lastSyncSummary: String(row.last_sync_summary || ''),
        lastScheduledRunAt: row.last_scheduled_run_at !== null && row.last_scheduled_run_at !== undefined ? num(row.last_scheduled_run_at, 0) || null : null,
        lastDailySlotKey: String(row.last_daily_slot_key || ''),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(`SELECT * FROM backup_failover_settings WHERE id = ? LIMIT 1`, ['primary'])) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      out.failoverSettings = {
        enabled: parseBool(row.enabled),
        primaryTargetId: String(row.primary_target_id || 'local-nodejs-primary'),
        activeTargetId: String(row.active_target_id || 'local-nodejs-primary'),
        standbyOrder: safeParseJson<string[]>(row.standby_order_json, []),
        failureThreshold: Math.round(num(row.failure_threshold, 2)),
        autoFailback: parseBool(row.auto_failback),
        checkIntervalSeconds: Math.round(num(row.check_interval_seconds, 60)),
        lastAutoBackupAt: row.last_auto_backup_at !== null && row.last_auto_backup_at !== undefined ? num(row.last_auto_backup_at, 0) || null : null,
        health: safeParseJson<Record<string, any>>(row.health_json, {}),
        events: safeParseJson<Array<Record<string, any>>>(row.events_json, []),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(
      `SELECT * FROM backup_snapshots ORDER BY created_at DESC LIMIT 60`
    )) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      const nowMs = Date.now();
      out.backupSnapshots = rows
        .filter((r: any) => r?.id && (num(r.expires_at, 0) === 0 || num(r.expires_at, 0) > nowMs))
        .map((r: any) => ({
          id: String(r.id),
          reason: String(r.reason || 'manual'),
          label: String(r.label || r.id),
          sizeBytes: num(r.size_bytes, 0),
          createdAt: num(r.created_at, nowMs),
          expiresAt: num(r.expires_at, num(r.created_at, nowMs) + 30 * 24 * 60 * 60 * 1000),
          tableCounts: safeParseJson<Record<string, number>>(r.table_counts_json, {}),
          snapshotJson: typeof r.snapshot_json === 'string' && r.snapshot_json ? r.snapshot_json : undefined,
        }));
      if (out.backupSnapshots.length > 0) out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  try {
    const [rows] = (await conn.execute(`SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT 5000`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      out.analyticsEvents = rows.reverse().map((r: any) => ({
        id: String(r.id),
        visitorHash: String(r.visitor_hash || ''),
        eventType: r.event_type === 'click' ? 'click' : 'pageview',
        path: String(r.path || '/'),
        referrerUrl: String(r.referrer_url || ''),
        referrerDomain: String(r.referrer_domain || 'direct'),
        trafficType: String(r.traffic_type || 'direct'),
        searchEngine: String(r.search_engine || ''),
        searchQuery: String(r.search_query || ''),
        utmSource: String(r.utm_source || ''),
        utmMedium: String(r.utm_medium || ''),
        utmCampaign: String(r.utm_campaign || ''),
        country: String(r.country || 'Unknown'),
        city: String(r.city || 'Unknown'),
        deviceType: String(r.device_type || 'Desktop'),
        browser: String(r.browser || 'Other'),
        os: String(r.os || 'Other'),
        createdAt: num(r.created_at, 0),
      }));
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated users + customer_profiles
  try {
    const profileMap = new Map<string, any>();
    try {
      const [pRows] = (await conn.execute(`SELECT * FROM customer_profiles`)) as any;
      if (Array.isArray(pRows)) {
        for (const pr of pRows) {
          if (pr?.user_id) profileMap.set(String(pr.user_id), pr);
        }
      }
    } catch {
      // customer_profiles may not exist on legacy DB
    }
    const [uRows] = (await conn.execute(`SELECT * FROM users`)) as any;
    if (Array.isArray(uRows) && uRows.length > 0) {
      out.users = uRows.map((u: any) => {
        const p = profileMap.get(String(u.id));
        const customFields = safeParseJson<Record<string, string>>(
          p?.custom_fields_json || u.custom_fields_json,
          {}
        );
        return {
          id: String(u.id),
          name: String(p?.full_name || u.name || ''),
          email: String(u.email || p?.email || ''),
          role: String(u.role || 'customer'),
          phone: String(p?.phone ?? u.phone ?? ''),
          company: String(p?.company ?? u.company ?? ''),
          notes: String(p?.notes ?? u.notes ?? ''),
          passwordSalt: String(u.password_salt || ''),
          passwordHash: String(u.password_hash || ''),
          jobTitle: String(p?.job_title ?? u.job_title ?? ''),
          website: String(p?.website ?? u.website ?? ''),
          address: String(p?.address ?? u.address ?? ''),
          city: String(p?.city ?? u.city ?? ''),
          state: String(p?.state ?? u.state ?? ''),
          country: String(p?.country ?? u.country ?? ''),
          postalCode: String(p?.postal_code ?? u.postal_code ?? ''),
          taxId: String(p?.tax_id ?? u.tax_id ?? ''),
          bio: String(p?.bio ?? u.bio ?? ''),
          avatarUrl: String(p?.avatar_url ?? u.avatar_url ?? ''),
          customFields: customFields && typeof customFields === 'object' ? customFields : {},
          createdAt: num(u.created_at, 0),
          updatedAt: Math.max(num(u.updated_at, 0), num(p?.updated_at, 0)),
        };
      });
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated vault_files (active non-expired files, guest + logged-in)
  try {
    const [rows] = (await conn.execute(`SELECT * FROM vault_files WHERE expires_at > ?`, [Date.now()])) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      out.vaultFiles = rows.map((r: any) => ({
        id: String(r.id),
        ownerId: String(r.owner_id || ''),
        ownerEmail: String(r.owner_email || ''),
        isGuest: parseBool(r.is_guest) || String(r.owner_id || '').startsWith('guest:'),
        guestVisitorId: String(r.guest_visitor_id || ''),
        originalName: String(r.original_name || 'file'),
        safeDownloadName: String(r.safe_download_name || r.original_name || 'file'),
        mimeType: String(r.mime_type || 'application/octet-stream'),
        size: Math.round(num(r.size_bytes, 0)),
        tool: String(r.tool || 'wallet'),
        createdAt: num(r.created_at, 0),
        expiresAt: Math.max(num(r.expires_at, 0), num(r.created_at, 0) + 30 * 24 * 60 * 60 * 1000),
        deleteProtected: r.delete_protected != null ? parseBool(r.delete_protected) : true,
        shareNonce: String(r.share_nonce || ''),
        shareActive: parseBool(r.share_active),
        fileBase64: r.file_base64 ? String(r.file_base64) : undefined,
      }));
      out.hasAnyData = true;
    }
  } catch {
    // table may not exist yet
  }

  // Dedicated forum_categories, forum_tickets, forum_attachments, contact_submissions
  const forumState: NonNullable<LoadedFullDbState['forumData']> = {};
  let hasForumData = false;
  try {
    const [rows] = (await conn.execute(`SELECT * FROM forum_categories ORDER BY sort_order ASC`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      forumState.categories = rows.map((r: any) => ({
        id: String(r.id),
        name: String(r.name || r.id),
        slug: String(r.slug || r.id),
        description: String(r.description || ''),
        color: String(r.color || 'indigo'),
      }));
      hasForumData = true;
    }
  } catch {
    // skip
  }
  try {
    const [rows] = (await conn.execute(`SELECT data_json FROM forum_tickets ORDER BY updated_at DESC`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      forumState.tickets = rows
        .map((r: any) => safeParseJson<Record<string, any> | null>(r.data_json, null))
        .filter(Boolean) as Array<Record<string, any>>;
      if (forumState.tickets.length > 0) hasForumData = true;
    }
  } catch {
    // skip
  }
  try {
    const [rows] = (await conn.execute(`SELECT * FROM forum_attachments`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      forumState.attachments = rows.map((r: any) => {
        const created = num(r.created_at, 0);
        return {
          id: String(r.id),
          ticketId: String(r.ticket_id || ''),
          replyId: String(r.reply_id || ''),
          name: String(r.original_name || 'attachment'),
          storedFileName: String(r.stored_file_name || ''),
          mimeType: String(r.mime_type || 'application/octet-stream'),
          size: Math.round(num(r.size_bytes, 0)),
          sha256: String(r.sha256 || ''),
          scanStatus: String(r.scan_status || 'clean'),
          isImage: parseBool(r.is_image),
          base64Data: r.file_base64 ? String(r.file_base64) : undefined,
          createdAt: created,
          expiresAt: num(r.expires_at, created + 30 * 24 * 60 * 60 * 1000),
          deleteProtected: r.delete_protected != null ? parseBool(r.delete_protected) : true,
        };
      });
      hasForumData = true;
    }
  } catch {
    // skip
  }
  try {
    const [rows] = (await conn.execute(`SELECT * FROM contact_submissions ORDER BY created_at DESC LIMIT 200`)) as any;
    if (Array.isArray(rows) && rows.length > 0) {
      forumState.contactSubmissions = rows.map((r: any) => ({
        id: String(r.id),
        name: String(r.name || ''),
        email: String(r.email || ''),
        phone: String(r.phone || ''),
        subject: String(r.subject || ''),
        message: String(r.message || ''),
        status: String(r.status || 'new'),
        createdAt: num(r.created_at, 0),
      }));
      hasForumData = true;
    }
  } catch {
    // skip
  }
  if (hasForumData) {
    out.forumData = forumState;
    out.hasAnyData = true;
  }

  return out;
}

/**
 * Loads saved non-secret application state from PostgreSQL using parameterized queries.
 * Missing tables are skipped safely so fresh/empty databases never throw.
 */
export async function loadFullStateFromPostgres(client: pg.Client): Promise<LoadedFullDbState> {
  const out: LoadedFullDbState = { hasAnyData: false };

  try {
    const r = await client.query(
      `SELECT adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at FROM site_config WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.config_json, {});
      out.siteConfig = {
        ...parsed,
        adsenseEnabled: parseBool(row.adsense_enabled ?? parsed.adsenseEnabled),
        adsenseClientId: String(row.adsense_client_id ?? parsed.adsenseClientId ?? ''),
        adsTxtContent: String(row.ads_txt_content ?? parsed.adsTxtContent ?? ''),
        updatedAt: num(row.updated_at, num(parsed.updatedAt, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM site_theme_design WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        accentColor: row.accent_color || out.siteConfig?.accentColor,
        brandName: row.brand_name ?? out.siteConfig?.brandName,
        brandFirst: row.brand_first ?? out.siteConfig?.brandFirst,
        brandAccent: row.brand_accent ?? out.siteConfig?.brandAccent,
        logoUrl: row.logo_url ?? out.siteConfig?.logoUrl,
        loginDesignId: row.login_design_id || out.siteConfig?.loginDesignId,
        announcementEnabled: parseBool(row.announcement_enabled),
        announcementText: row.announcement_text ?? out.siteConfig?.announcementText,
        announcementUrl: row.announcement_url ?? out.siteConfig?.announcementUrl,
        heroBadge: row.hero_badge ?? out.siteConfig?.heroBadge,
        heroTitle: row.hero_title ?? out.siteConfig?.heroTitle,
        heroSubtitle: row.hero_subtitle ?? out.siteConfig?.heroSubtitle,
        heroPrimaryCta: row.hero_primary_cta ?? out.siteConfig?.heroPrimaryCta,
        heroSecondaryCta: row.hero_secondary_cta ?? out.siteConfig?.heroSecondaryCta,
        heroImageUrl: row.hero_image_url ?? out.siteConfig?.heroImageUrl,
        footerTagline: row.footer_tagline ?? out.siteConfig?.footerTagline,
        footerCopyright: row.footer_copyright ?? out.siteConfig?.footerCopyright,
        contactEmail: row.contact_email ?? out.siteConfig?.contactEmail,
        seoDefaultTitle: row.seo_default_title ?? out.siteConfig?.seoDefaultTitle,
        seoDefaultDescription: row.seo_default_description ?? out.siteConfig?.seoDefaultDescription,
        forceSsl: parseBool(row.force_ssl),
        sslUpgradeAssets: parseBool(row.ssl_upgrade_assets),
        sslHstsEnabled: parseBool(row.ssl_hsts_enabled),
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  // Dedicated site_logo_settings overlay
  try {
    const r = await client.query(`SELECT * FROM site_logo_settings WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        brandName: row.brand_name ?? out.siteConfig?.brandName,
        brandFirst: row.brand_first ?? out.siteConfig?.brandFirst,
        brandAccent: row.brand_accent ?? out.siteConfig?.brandAccent,
        accentColor: row.accent_color || out.siteConfig?.accentColor,
        logoUrl: row.logo_url ?? out.siteConfig?.logoUrl,
        faviconUrl: row.favicon_url ?? out.siteConfig?.faviconUrl,
        logoImageEnabled: row.logo_image_enabled != null ? parseBool(row.logo_image_enabled) : out.siteConfig?.logoImageEnabled,
        logoTextEnabled: row.logo_text_enabled != null ? parseBool(row.logo_text_enabled) : out.siteConfig?.logoTextEnabled,
        logoTextPosition: (row.logo_text_position || out.siteConfig?.logoTextPosition || 'right') as any,
        logoTextFirstColor: row.logo_text_first_color ?? out.siteConfig?.logoTextFirstColor,
        logoTextAccentColor: row.logo_text_accent_color ?? out.siteConfig?.logoTextAccentColor,
        logoFontFamily: row.logo_font_family ?? out.siteConfig?.logoFontFamily,
        logoFontSize: row.logo_font_size != null ? Math.round(num(row.logo_font_size, 20)) : out.siteConfig?.logoFontSize,
        logoFontWeight: (row.logo_font_weight || out.siteConfig?.logoFontWeight || '800') as any,
        logoTaglineEnabled: row.logo_tagline_enabled != null ? parseBool(row.logo_tagline_enabled) : out.siteConfig?.logoTaglineEnabled,
        logoTaglineText: row.logo_tagline_text ?? out.siteConfig?.logoTaglineText,
        logoTaglineColor: row.logo_tagline_color ?? out.siteConfig?.logoTaglineColor,
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM top_bar_settings WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        topBarConfig: {
          enabled: parseBool(row.enabled),
          welcomeText: String(row.welcome_text ?? ''),
          linkUrl: String(row.link_url ?? ''),
          bgColor: String(row.bg_color || '#0f172a'),
          textColor: String(row.text_color || '#ffffff'),
          showTranslator: parseBool(row.show_translator),
          showCurrencySwitcher: parseBool(row.show_currency_switcher),
          showCartButton: parseBool(row.show_cart_button),
        },
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM popup_settings WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        popupConfig: {
          enabled: parseBool(row.enabled),
          designId: String(row.design_id || 'popup-001'),
          badgeText: String(row.badge_text ?? ''),
          title: String(row.title ?? ''),
          body: String(row.body ?? ''),
          imageUrl: String(row.image_url ?? ''),
          couponCode: String(row.coupon_code ?? ''),
          primaryCtaLabel: String(row.primary_cta_label ?? ''),
          primaryCtaUrl: String(row.primary_cta_url ?? ''),
          dismissLabel: String(row.dismiss_label ?? ''),
          trigger: (row.trigger_type || 'delay') as any,
          delaySeconds: Math.round(num(row.delay_seconds, 4)),
          frequency: (row.frequency || 'once_per_session') as any,
          targetPages: (row.target_pages || 'all') as any,
          showBackdrop: parseBool(row.show_backdrop),
          customPrimaryColor: row.custom_primary_color ? String(row.custom_primary_color) : undefined,
          customBgColor: row.custom_bg_color ? String(row.custom_bg_color) : undefined,
          customTextColor: row.custom_text_color ? String(row.custom_text_color) : undefined,
        },
        updatedAt: Math.max(num(out.siteConfig?.updatedAt, 0), num(row.updated_at, 0)),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM header_menu_items ORDER BY sort_order ASC`);
    if (r.rows.length > 0) {
      const flat: FlatMenuItem[] = r.rows.map((row: any) => ({
        id: String(row.id),
        parentId: String(row.parent_id || ''),
        sortOrder: Math.round(num(row.sort_order, 0)),
        label: String(row.label || ''),
        url: String(row.url || ''),
        icon: String(row.icon || ''),
        color: String(row.color || ''),
        activeColor: String(row.active_color || ''),
        fontFamily: String(row.font_family || ''),
        fontSize: Math.round(num(row.font_size, 14)),
        fontWeight: Math.round(num(row.font_weight, 500)),
        openInNewTab: parseBool(row.open_in_new_tab),
        visible: parseBool(row.visible),
        description: String(row.description || ''),
      }));
      out.siteConfig = {
        ...(out.siteConfig || {}),
        headerMenu: rebuildHeaderMenu(flat),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT label, url, sort_order FROM footer_links ORDER BY sort_order ASC`);
    if (r.rows.length > 0) {
      out.siteConfig = {
        ...(out.siteConfig || {}),
        footerLinks: r.rows.map((row: any) => ({
          label: String(row.label || ''),
          url: String(row.url || ''),
        })),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM tool_seo_overrides`);
    if (r.rows.length > 0) {
      const overrides: Record<string, any> = {};
      for (const row of r.rows) {
        if (!row.tool_key) continue;
        overrides[String(row.tool_key)] = {
          title: String(row.title || ''),
          slug: String(row.slug || ''),
          description: String(row.description || ''),
          seoTitle: String(row.seo_title || ''),
          seoDescription: String(row.seo_description || ''),
        };
      }
      out.siteConfig = {
        ...(out.siteConfig || {}),
        toolOverrides: overrides,
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  let loadedAdSlots: Array<Record<string, any>> | undefined;
  try {
    const r = await client.query(`SELECT * FROM ad_slots`);
    if (r.rows.length > 0) {
      loadedAdSlots = r.rows.map((row: any) => ({
        id: String(row.id),
        label: String(row.label || row.id),
        shortcode: String(row.shortcode || ''),
        enabled: parseBool(row.enabled),
        slotId: String(row.slot_id || ''),
        format: String(row.format || 'auto'),
        fullWidthResponsive: parseBool(row.full_width_responsive),
        houseTitle: String(row.house_title || ''),
        houseUrl: String(row.house_url || ''),
      }));
      out.siteConfig = {
        ...(out.siteConfig || {}),
        adSlots: loadedAdSlots as any,
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at FROM ads_txt_entries WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const slots = safeParseJson<Array<Record<string, any>> | null>(row.ad_slots_json, null);
      out.adsTxtEntry = {
        adsenseEnabled: parseBool(row.adsense_enabled),
        adsenseClientId: String(row.adsense_client_id ?? ''),
        adsTxtContent: String(row.ads_txt_content ?? ''),
        adSlots: loadedAdSlots || (Array.isArray(slots) ? slots : undefined),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT enabled, publisher_client_id, ads_txt_content, ad_slots_json, updated_at FROM google_ads_settings WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const slots = safeParseJson<Array<Record<string, any>> | null>(row.ad_slots_json, null);
      const rowUpdated = num(row.updated_at, 0);
      if (!out.adsTxtEntry || rowUpdated >= out.adsTxtEntry.updatedAt) {
        out.adsTxtEntry = {
          adsenseEnabled: parseBool(row.enabled),
          adsenseClientId: String(row.publisher_client_id ?? ''),
          adsTxtContent: String(row.ads_txt_content ?? ''),
          adSlots: loadedAdSlots || (Array.isArray(slots) ? slots : undefined),
          updatedAt: rowUpdated,
        };
      }
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT active_provider, from_name, from_email, reply_to, smtp_host, smtp_port, smtp_secure, mailgun_domain, mailgun_region, updated_at FROM email_settings WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      out.emailSettings = {
        activeProvider: String(row.active_provider || ''),
        fromName: String(row.from_name || ''),
        fromEmail: String(row.from_email || ''),
        replyTo: String(row.reply_to || ''),
        smtpHost: String(row.smtp_host || ''),
        smtpPort: Math.round(num(row.smtp_port, 587)),
        smtpSecure: parseBool(row.smtp_secure),
        mailgunDomain: String(row.mailgun_domain || ''),
        mailgunRegion: String(row.mailgun_region || 'us'),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM email_templates`);
    if (r.rows.length > 0) {
      const tplMap: Record<string, EmailTemplateSyncRow> = {};
      for (const row of r.rows) {
        if (!row.id) continue;
        tplMap[String(row.id)] = {
          id: String(row.id),
          label: String(row.label || row.id),
          layout: String(row.layout || 'clean'),
          subject: String(row.subject || ''),
          preheader: String(row.preheader || ''),
          badgeText: String(row.badge_text || ''),
          greeting: String(row.greeting || ''),
          heading: String(row.heading || ''),
          bodyText: String(row.body_text || ''),
          secondaryText: String(row.secondary_text || ''),
          ctaLabel: String(row.cta_label || ''),
          footerNote: String(row.footer_note || ''),
          brandColor: String(row.brand_color || '#e11d48'),
          bgColor: String(row.bg_color || '#f8fafc'),
          cardBgColor: String(row.card_bg_color || '#ffffff'),
          textColor: String(row.text_color || '#0f172a'),
          buttonTextColor: String(row.button_text_color || '#ffffff'),
          logoUrl: String(row.logo_url || ''),
          borderRadius: Math.round(num(row.border_radius, 14)),
          showCodeBox: parseBool(row.show_code_box),
          fontFamily: String(row.font_family || 'system'),
        };
      }
      out.emailTemplates = tplMap;
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT email_password_enabled, registration_enabled, forgot_password_enabled, magic_link_otp_enabled, login_design_id, oauth_providers_json, updated_at FROM auth_methods WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const oauth = safeParseJson<Array<Record<string, any>> | null>(row.oauth_providers_json, null);
      out.authMethods = {
        emailPasswordEnabled: parseBool(row.email_password_enabled),
        registrationEnabled: parseBool(row.registration_enabled),
        forgotPasswordEnabled: parseBool(row.forgot_password_enabled),
        magicLinkOtpEnabled: parseBool(row.magic_link_otp_enabled),
        loginDesignId: String(row.login_design_id || ''),
        oauthProviders: Array.isArray(oauth) ? oauth : undefined,
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM cms_items`);
    if (r.rows.length > 0) {
      out.cmsItems = r.rows.map((row: any) => ({
        id: String(row.id),
        type: String(row.type || 'post'),
        status: String(row.status || 'draft'),
        slug: String(row.slug || ''),
        title: String(row.title || ''),
        excerpt: String(row.excerpt || ''),
        contentHtml: String(row.content_html || ''),
        featuredImage: String(row.featured_image || ''),
        videoUrl: String(row.video_url || ''),
        category: String(row.category || ''),
        tags: safeParseJson<string[]>(row.tags_json, []),
        author: String(row.author || 'Admin'),
        seoTitle: String(row.seo_title || ''),
        seoDescription: String(row.seo_description || ''),
        showInFooter: parseBool(row.show_in_footer),
        createdAt: num(row.created_at, num(row.updated_at, 0)),
        publishedAt: row.published_at != null ? num(row.published_at) : undefined,
        updatedAt: num(row.updated_at, 0),
      }));
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  const eco: NonNullable<LoadedFullDbState['ecommerce']> = { maxUpdatedAt: 0 };
  let ecoHasRows = false;

  try {
    const r = await client.query(
      `SELECT currency_code, currency_symbol, one_time_unlock_price, high_compression_price,
              subscription_enabled, guest_free_limit, login_required_after_guest,
              free_quota_limit, free_quota_period, rules_json, updated_at
       FROM ecommerce_rules WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.rules_json, {});
      eco.rules = {
        ...parsed,
        currencyCode: String(row.currency_code || parsed.currencyCode || 'USD').toUpperCase(),
        currencySymbol: String(row.currency_symbol || parsed.currencySymbol || '$'),
        oneTimeUnlockPrice: row.one_time_unlock_price != null ? num(row.one_time_unlock_price, 0) : parsed.oneTimeUnlockPrice,
        highCompressionPrice: row.high_compression_price != null ? num(row.high_compression_price, 0) : parsed.highCompressionPrice,
        subscriptionEnabled:
          row.subscription_enabled != null ? parseBool(row.subscription_enabled) : Boolean(parsed.subscriptionEnabled),
        guestFreeDownloadsLimit:
          row.guest_free_limit != null ? Math.max(0, Math.round(num(row.guest_free_limit, 3))) : parsed.guestFreeDownloadsLimit,
        loginRequiredAfterGuest:
          row.login_required_after_guest != null
            ? parseBool(row.login_required_after_guest)
            : parsed.loginRequiredAfterGuest !== false,
        freeDownloadsLimit:
          row.free_quota_limit != null ? Math.max(0, Math.round(num(row.free_quota_limit, 3))) : parsed.freeDownloadsLimit,
        freePeriod: String(row.free_quota_period || parsed.freePeriod || 'day'),
      };
      eco.rulesUpdatedAt = num(row.updated_at, 0);
      eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, eco.rulesUpdatedAt);
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT data_json, sort_order, updated_at FROM ecommerce_plans ORDER BY sort_order ASC`);
    if (r.rows.length > 0) {
      eco.plans = r.rows
        .map((row: any) => {
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(row.updated_at, 0));
          return safeParseJson<Record<string, any> | null>(row.data_json, null);
        })
        .filter(Boolean) as Array<Record<string, any>>;
      if (eco.plans.length > 0) ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT data_json, updated_at FROM ecommerce_products`);
    if (r.rows.length > 0) {
      eco.products = r.rows
        .map((row: any) => {
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(row.updated_at, 0));
          return safeParseJson<Record<string, any> | null>(row.data_json, null);
        })
        .filter(Boolean) as Array<Record<string, any>>;
      if (eco.products.length > 0) ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT code, name, symbol, rate_from_usd, decimals, enabled, is_default, updated_at FROM ecommerce_currencies`
    );
    if (r.rows.length > 0) {
      let defaultRow: { code: string; symbol: string } | null = null;
      eco.currencies = r.rows.map((row: any) => {
        eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(row.updated_at, 0));
        const code = String(row.code || '').toUpperCase();
        const symbol = String(row.symbol || '');
        const isDef = parseBool(row.is_default);
        if (isDef && code) {
          defaultRow = { code, symbol: symbol || '$' };
        }
        return {
          code,
          name: String(row.name || ''),
          symbol,
          rateFromUsd: num(row.rate_from_usd, 1),
          decimals: Math.round(num(row.decimals, 2)),
          enabled: parseBool(row.enabled) || isDef,
        };
      });
      if (defaultRow) {
        const picked = defaultRow as { code: string; symbol: string };
        const ruleCode = String(eco.rules?.currencyCode || '').toUpperCase();
        if (!eco.rules || !ruleCode || (ruleCode === 'USD' && picked.code !== 'USD')) {
          eco.rules = {
            ...(eco.rules || {}),
            currencyCode: picked.code,
            currencySymbol: picked.symbol,
          };
        }
      }
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(
      `SELECT id, order_number, status, customer_name, customer_email, currency_code, total, payment_method, items_json, created_at, updated_at FROM ecommerce_orders`
    );
    if (r.rows.length > 0) {
      eco.orders = r.rows.map((row: any) => ({
        id: String(row.id),
        orderNumber: String(row.order_number || row.id),
        status: String(row.status || 'pending'),
        customerName: String(row.customer_name || ''),
        customerEmail: String(row.customer_email || ''),
        currencyCode: String(row.currency_code || 'USD'),
        total: num(row.total, 0),
        paymentMethod: String(row.payment_method || ''),
        items: safeParseJson<any[]>(row.items_json, []),
        createdAt: num(row.created_at, 0),
        updatedAt: num(row.updated_at, 0),
      }));
      ecoHasRows = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT member_key, data_json, updated_at FROM ecommerce_entitlements`);
    if (r.rows.length > 0) {
      const entMap: Record<string, any> = {};
      for (const row of r.rows) {
        const parsed = safeParseJson<Record<string, any> | null>(row.data_json, null);
        if (parsed && row.member_key) {
          entMap[String(row.member_key)] = parsed;
          eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(row.updated_at, 0));
        }
      }
      if (Object.keys(entMap).length > 0) {
        eco.entitlements = entMap;
        ecoHasRows = true;
      }
    }
  } catch {
    // skip
  }

  if (ecoHasRows) {
    out.ecommerce = eco;
    out.hasAnyData = true;
  }

  try {
    const r = await client.query(`SELECT * FROM db_sync_settings WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.dbSyncSettings = {
        enabled: parseBool(row.schedule_enabled),
        defaultIntervalMinutes: Math.round(num(row.default_interval_minutes, 15)),
        dailyTimes: safeParseJson<string[]>(row.daily_times_json, []),
        sourceTargetId: String(row.source_target_id || 'local'),
        targetsMeta: safeParseJson<Array<Record<string, any>>>(row.targets_meta_json, []),
        history: safeParseJson<Array<Record<string, any>>>(row.history_json, []),
        lastBackupAt: row.last_backup_at !== null && row.last_backup_at !== undefined ? num(row.last_backup_at, 0) || null : null,
        lastSyncAt: row.last_sync_at !== null && row.last_sync_at !== undefined ? num(row.last_sync_at, 0) || null : null,
        lastSyncSummary: String(row.last_sync_summary || ''),
        lastScheduledRunAt: row.last_scheduled_run_at !== null && row.last_scheduled_run_at !== undefined ? num(row.last_scheduled_run_at, 0) || null : null,
        lastDailySlotKey: String(row.last_daily_slot_key || ''),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM backup_failover_settings WHERE id = $1 LIMIT 1`, ['primary']);
    const row = r.rows[0];
    if (row) {
      out.failoverSettings = {
        enabled: parseBool(row.enabled),
        primaryTargetId: String(row.primary_target_id || 'local-nodejs-primary'),
        activeTargetId: String(row.active_target_id || 'local-nodejs-primary'),
        standbyOrder: safeParseJson<string[]>(row.standby_order_json, []),
        failureThreshold: Math.round(num(row.failure_threshold, 2)),
        autoFailback: parseBool(row.auto_failback),
        checkIntervalSeconds: Math.round(num(row.check_interval_seconds, 60)),
        lastAutoBackupAt: row.last_auto_backup_at !== null && row.last_auto_backup_at !== undefined ? num(row.last_auto_backup_at, 0) || null : null,
        health: safeParseJson<Record<string, any>>(row.health_json, {}),
        events: safeParseJson<Array<Record<string, any>>>(row.events_json, []),
        updatedAt: num(row.updated_at, 0),
      };
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM backup_snapshots ORDER BY created_at DESC LIMIT 60`);
    if (r.rows.length > 0) {
      const nowMs = Date.now();
      out.backupSnapshots = r.rows
        .filter((row: any) => row?.id && (num(row.expires_at, 0) === 0 || num(row.expires_at, 0) > nowMs))
        .map((row: any) => ({
          id: String(row.id),
          reason: String(row.reason || 'manual'),
          label: String(row.label || row.id),
          sizeBytes: num(row.size_bytes, 0),
          createdAt: num(row.created_at, nowMs),
          expiresAt: num(row.expires_at, num(row.created_at, nowMs) + 30 * 24 * 60 * 60 * 1000),
          tableCounts: safeParseJson<Record<string, number>>(row.table_counts_json, {}),
          snapshotJson: typeof row.snapshot_json === 'string' && row.snapshot_json ? row.snapshot_json : undefined,
        }));
      if (out.backupSnapshots.length > 0) out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  try {
    const r = await client.query(`SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT 5000`);
    if (r.rows.length > 0) {
      out.analyticsEvents = r.rows.reverse().map((row: any) => ({
        id: String(row.id),
        visitorHash: String(row.visitor_hash || ''),
        eventType: row.event_type === 'click' ? 'click' : 'pageview',
        path: String(row.path || '/'),
        referrerUrl: String(row.referrer_url || ''),
        referrerDomain: String(row.referrer_domain || 'direct'),
        trafficType: String(row.traffic_type || 'direct'),
        searchEngine: String(row.search_engine || ''),
        searchQuery: String(row.search_query || ''),
        utmSource: String(row.utm_source || ''),
        utmMedium: String(row.utm_medium || ''),
        utmCampaign: String(row.utm_campaign || ''),
        country: String(row.country || 'Unknown'),
        city: String(row.city || 'Unknown'),
        deviceType: String(row.device_type || 'Desktop'),
        browser: String(row.browser || 'Other'),
        os: String(row.os || 'Other'),
        createdAt: num(row.created_at, 0),
      }));
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  // Dedicated users + customer_profiles
  try {
    const profileMap = new Map<string, any>();
    try {
      const pr = await client.query(`SELECT * FROM customer_profiles`);
      for (const row of pr.rows) {
        if (row?.user_id) profileMap.set(String(row.user_id), row);
      }
    } catch {
      // skip
    }
    const ur = await client.query(`SELECT * FROM users`);
    if (ur.rows.length > 0) {
      out.users = ur.rows.map((u: any) => {
        const p = profileMap.get(String(u.id));
        const customFields = safeParseJson<Record<string, string>>(
          p?.custom_fields_json || u.custom_fields_json,
          {}
        );
        return {
          id: String(u.id),
          name: String(p?.full_name || u.name || ''),
          email: String(u.email || p?.email || ''),
          role: String(u.role || 'customer'),
          phone: String(p?.phone ?? u.phone ?? ''),
          company: String(p?.company ?? u.company ?? ''),
          notes: String(p?.notes ?? u.notes ?? ''),
          passwordSalt: String(u.password_salt || ''),
          passwordHash: String(u.password_hash || ''),
          jobTitle: String(p?.job_title ?? u.job_title ?? ''),
          website: String(p?.website ?? u.website ?? ''),
          address: String(p?.address ?? u.address ?? ''),
          city: String(p?.city ?? u.city ?? ''),
          state: String(p?.state ?? u.state ?? ''),
          country: String(p?.country ?? u.country ?? ''),
          postalCode: String(p?.postal_code ?? u.postal_code ?? ''),
          taxId: String(p?.tax_id ?? u.tax_id ?? ''),
          bio: String(p?.bio ?? u.bio ?? ''),
          avatarUrl: String(p?.avatar_url ?? u.avatar_url ?? ''),
          customFields: customFields && typeof customFields === 'object' ? customFields : {},
          createdAt: num(u.created_at, 0),
          updatedAt: Math.max(num(u.updated_at, 0), num(p?.updated_at, 0)),
        };
      });
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  // Dedicated vault_files
  try {
    const r = await client.query(`SELECT * FROM vault_files WHERE expires_at > $1`, [Date.now()]);
    if (r.rows.length > 0) {
      out.vaultFiles = r.rows.map((row: any) => ({
        id: String(row.id),
        ownerId: String(row.owner_id || ''),
        ownerEmail: String(row.owner_email || ''),
        isGuest: parseBool(row.is_guest) || String(row.owner_id || '').startsWith('guest:'),
        guestVisitorId: String(row.guest_visitor_id || ''),
        originalName: String(row.original_name || 'file'),
        safeDownloadName: String(row.safe_download_name || row.original_name || 'file'),
        mimeType: String(row.mime_type || 'application/octet-stream'),
        size: Math.round(num(row.size_bytes, 0)),
        tool: String(row.tool || 'wallet'),
        createdAt: num(row.created_at, 0),
        expiresAt: Math.max(num(row.expires_at, 0), num(row.created_at, 0) + 30 * 24 * 60 * 60 * 1000),
        deleteProtected: row.delete_protected != null ? parseBool(row.delete_protected) : true,
        shareNonce: String(row.share_nonce || ''),
        shareActive: parseBool(row.share_active),
        fileBase64: row.file_base64 ? String(row.file_base64) : undefined,
      }));
      out.hasAnyData = true;
    }
  } catch {
    // skip
  }

  // Dedicated forum_categories, forum_tickets, forum_attachments, contact_submissions
  const forumStatePg: NonNullable<LoadedFullDbState['forumData']> = {};
  let hasForumPg = false;
  try {
    const r = await client.query(`SELECT * FROM forum_categories ORDER BY sort_order ASC`);
    if (r.rows.length > 0) {
      forumStatePg.categories = r.rows.map((row: any) => ({
        id: String(row.id),
        name: String(row.name || row.id),
        slug: String(row.slug || row.id),
        description: String(row.description || ''),
        color: String(row.color || 'indigo'),
      }));
      hasForumPg = true;
    }
  } catch {
    // skip
  }
  try {
    const r = await client.query(`SELECT data_json FROM forum_tickets ORDER BY updated_at DESC`);
    if (r.rows.length > 0) {
      forumStatePg.tickets = r.rows
        .map((row: any) => safeParseJson<Record<string, any> | null>(row.data_json, null))
        .filter(Boolean) as Array<Record<string, any>>;
      if (forumStatePg.tickets.length > 0) hasForumPg = true;
    }
  } catch {
    // skip
  }
  try {
    const r = await client.query(`SELECT * FROM forum_attachments`);
    if (r.rows.length > 0) {
      forumStatePg.attachments = r.rows.map((row: any) => {
        const created = num(row.created_at, 0);
        return {
          id: String(row.id),
          ticketId: String(row.ticket_id || ''),
          replyId: String(row.reply_id || ''),
          name: String(row.original_name || 'attachment'),
          storedFileName: String(row.stored_file_name || ''),
          mimeType: String(row.mime_type || 'application/octet-stream'),
          size: Math.round(num(row.size_bytes, 0)),
          sha256: String(row.sha256 || ''),
          scanStatus: String(row.scan_status || 'clean'),
          isImage: parseBool(row.is_image),
          base64Data: row.file_base64 ? String(row.file_base64) : undefined,
          createdAt: created,
          expiresAt: num(row.expires_at, created + 30 * 24 * 60 * 60 * 1000),
          deleteProtected: row.delete_protected != null ? parseBool(row.delete_protected) : true,
        };
      });
      hasForumPg = true;
    }
  } catch {
    // skip
  }
  try {
    const r = await client.query(`SELECT * FROM contact_submissions ORDER BY created_at DESC LIMIT 200`);
    if (r.rows.length > 0) {
      forumStatePg.contactSubmissions = r.rows.map((row: any) => ({
        id: String(row.id),
        name: String(row.name || ''),
        email: String(row.email || ''),
        phone: String(row.phone || ''),
        subject: String(row.subject || ''),
        message: String(row.message || ''),
        status: String(row.status || 'new'),
        createdAt: num(row.created_at, 0),
      }));
      hasForumPg = true;
    }
  } catch {
    // skip
  }
  if (hasForumPg) {
    out.forumData = forumStatePg;
    out.hasAnyData = true;
  }

  return out;
}
