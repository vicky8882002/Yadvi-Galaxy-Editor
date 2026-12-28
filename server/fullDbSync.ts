import type mysql from 'mysql2/promise';
import type pg from 'pg';
import type { SiteConfig } from '../src/types.ts';

export interface FullDbSyncDataset {
  siteConfig: SiteConfig;
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    phone?: string;
    company?: string;
    notes?: string;
    createdAt: number;
  }>;
  cmsItems: Array<{
    id: string;
    type: string;
    status: string;
    slug: string;
    title: string;
    excerpt?: string;
    contentHtml?: string;
    featuredImage?: string;
    category?: string;
    tags?: string[];
    seoTitle?: string;
    seoDescription?: string;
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
  backupSnapshots: Array<{
    id: string;
    reason: string;
    label?: string;
    sizeBytes?: number;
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

function summarize(rowCounts: Record<string, number>): FullDbSyncResult {
  const tablesSynced = Object.keys(rowCounts).length;
  const parts: string[] = [];
  if (rowCounts.users) parts.push(`${rowCounts.users} users`);
  if (rowCounts.cms_items) parts.push(`${rowCounts.cms_items} pages/posts`);
  if (rowCounts.ecommerce_plans) parts.push(`${rowCounts.ecommerce_plans} plans`);
  if (rowCounts.ecommerce_products) parts.push(`${rowCounts.ecommerce_products} products`);
  if (rowCounts.ecommerce_currencies) parts.push(`${rowCounts.ecommerce_currencies} currencies`);
  if (rowCounts.ecommerce_orders) parts.push(`${rowCounts.ecommerce_orders} orders`);
  return {
    tablesSynced,
    rowCounts,
    summary: `${tablesSynced} tables synced${parts.length ? ` (${parts.join(', ')})` : ''}`,
  };
}

/**
 * Creates all 14 normalized relational tables (plus admin_settings managed by caller)
 * and upserts the entire non-secret Node.js store into MySQL / MariaDB using parameterized queries.
 */
export async function syncFullSchemaToMysql(
  conn: mysql.Connection,
  data: FullDbSyncDataset
): Promise<FullDbSyncResult> {
  const now = Date.now();
  const rowCounts: Record<string, number> = {};

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS site_config (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      brand_name VARCHAR(120) NOT NULL DEFAULT '',
      contact_email VARCHAR(190) NOT NULL DEFAULT '',
      accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
      adsense_enabled TINYINT(1) NOT NULL DEFAULT 0,
      adsense_client_id VARCHAR(64) NOT NULL DEFAULT '',
      ads_txt_content LONGTEXT NULL,
      config_json LONGTEXT NOT NULL,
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
      category VARCHAR(100) NOT NULL DEFAULT '',
      tags_json TEXT NULL,
      seo_title VARCHAR(255) NOT NULL DEFAULT '',
      seo_description TEXT NULL,
      published_at BIGINT NULL,
      updated_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,
    `CREATE TABLE IF NOT EXISTS ecommerce_rules (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      currency_code VARCHAR(12) NOT NULL DEFAULT 'USD',
      currency_symbol VARCHAR(12) NOT NULL DEFAULT '$',
      one_time_unlock_price DOUBLE NOT NULL DEFAULT 0,
      high_compression_price DOUBLE NOT NULL DEFAULT 0,
      free_quota_limit INT NOT NULL DEFAULT 1,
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
      created_at BIGINT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,
  ];

  for (const ddl of ddlStatements) {
    await conn.execute(ddl);
  }

  // 1. site_config
  await conn.execute(
    `INSERT INTO site_config (id, brand_name, contact_email, accent_color, adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE brand_name=VALUES(brand_name), contact_email=VALUES(contact_email), accent_color=VALUES(accent_color),
       adsense_enabled=VALUES(adsense_enabled), adsense_client_id=VALUES(adsense_client_id), ads_txt_content=VALUES(ads_txt_content),
       config_json=VALUES(config_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      str(data.siteConfig.brandName, 120),
      str(data.siteConfig.contactEmail, 190),
      str(data.siteConfig.accentColor, 32),
      data.siteConfig.adsenseEnabled ? 1 : 0,
      str(data.siteConfig.adsenseClientId, 64),
      str(data.siteConfig.adsTxtContent || ''),
      safeJson(data.siteConfig),
      num(data.siteConfig.updatedAt, now),
    ]
  );
  rowCounts.site_config = 1;

  // 2. ads_txt_entries
  await conn.execute(
    `INSERT INTO ads_txt_entries (id, adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE adsense_enabled=VALUES(adsense_enabled), adsense_client_id=VALUES(adsense_client_id),
       ads_txt_content=VALUES(ads_txt_content), ad_slots_json=VALUES(ad_slots_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      data.siteConfig.adsenseEnabled ? 1 : 0,
      str(data.siteConfig.adsenseClientId, 64),
      str(data.siteConfig.adsTxtContent || ''),
      safeJson(data.siteConfig.adSlots || []),
      num(data.siteConfig.updatedAt, now),
    ]
  );
  rowCounts.ads_txt_entries = 1;

  // 3. email_settings (non-secret fields ONLY)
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

  // 4. auth_methods (no client secrets)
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
      str(data.authMethods.loginDesignId, 64),
      safeJson(data.authMethods.oauthProviders || []),
      num(data.authMethods.updatedAt, now),
    ]
  );
  rowCounts.auth_methods = 1;

  // 5. users (no password hashes/secrets)
  for (const u of data.users) {
    await conn.execute(
      `INSERT INTO users (id, name, email, role, phone, company, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), email=VALUES(email), role=VALUES(role),
         phone=VALUES(phone), company=VALUES(company), notes=VALUES(notes);`,
      [
        str(u.id, 128),
        str(u.name, 190),
        str(u.email, 190),
        str(u.role, 32),
        str(u.phone || '', 64),
        str(u.company || '', 190),
        str(u.notes || '', 2000),
        num(u.createdAt, now),
      ]
    );
  }
  rowCounts.users = data.users.length;

  // 6. cms_items
  for (const c of data.cmsItems) {
    await conn.execute(
      `INSERT INTO cms_items (id, type, status, slug, title, excerpt, content_html, featured_image, category, tags_json, seo_title, seo_description, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE type=VALUES(type), status=VALUES(status), slug=VALUES(slug), title=VALUES(title),
         excerpt=VALUES(excerpt), content_html=VALUES(content_html), featured_image=VALUES(featured_image),
         category=VALUES(category), tags_json=VALUES(tags_json), seo_title=VALUES(seo_title),
         seo_description=VALUES(seo_description), published_at=VALUES(published_at), updated_at=VALUES(updated_at);`,
      [
        str(c.id, 128),
        str(c.type, 32),
        str(c.status, 32),
        str(c.slug, 128),
        str(c.title, 255),
        str(c.excerpt || '', 2000),
        str(c.contentHtml || '', 400000),
        str(c.featuredImage || '', 2000),
        str(c.category || '', 100),
        safeJson(c.tags || []),
        str(c.seoTitle || '', 255),
        str(c.seoDescription || '', 2000),
        c.publishedAt ? num(c.publishedAt) : null,
        num(c.updatedAt, now),
      ]
    );
  }
  rowCounts.cms_items = data.cmsItems.length;

  // 7. ecommerce_rules
  const rules = data.ecommerce.rules || {};
  const defaultCode = str(rules.currencyCode || 'USD', 12).toUpperCase();
  await conn.execute(
    `INSERT INTO ecommerce_rules (id, currency_code, currency_symbol, one_time_unlock_price, high_compression_price, free_quota_limit, free_quota_period, rules_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE currency_code=VALUES(currency_code), currency_symbol=VALUES(currency_symbol),
       one_time_unlock_price=VALUES(one_time_unlock_price), high_compression_price=VALUES(high_compression_price),
       free_quota_limit=VALUES(free_quota_limit), free_quota_period=VALUES(free_quota_period),
       rules_json=VALUES(rules_json), updated_at=VALUES(updated_at);`,
    [
      'primary',
      defaultCode,
      str(rules.currencySymbol || '$', 12),
      num(rules.oneTimeUnlockPrice, 0),
      num(rules.highCompressionPrice, 0),
      Math.round(num(rules.freeDownloadsPerPeriod ?? rules.freeQuotaLimit, 1)),
      str(rules.freeDownloadPeriod ?? rules.freeQuotaPeriod ?? 'day', 32),
      safeJson(rules),
      now,
    ]
  );
  rowCounts.ecommerce_rules = 1;

  // 8. ecommerce_plans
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

  // 9. ecommerce_products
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

  // 10. ecommerce_currencies (batch upsert in chunks of 40 for speed)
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

  // 11. ecommerce_orders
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

  // 12. ecommerce_entitlements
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

  // 13. error_logs (latest 100)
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

  // 14. backup_snapshots metadata
  for (const bk of data.backupSnapshots || []) {
    if (!bk?.id) continue;
    await conn.execute(
      `INSERT INTO backup_snapshots (id, reason, label, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE reason=VALUES(reason), label=VALUES(label), size_bytes=VALUES(size_bytes);`,
      [
        str(bk.id, 128),
        str(bk.reason || 'manual', 64),
        str(bk.label || '', 255),
        Math.round(num(bk.sizeBytes, 0)),
        num(bk.createdAt, now),
      ]
    );
  }
  rowCounts.backup_snapshots = (data.backupSnapshots || []).length;

  return summarize(rowCounts);
}

/**
 * Creates all 14 normalized relational tables (plus admin_settings managed by caller)
 * and upserts the entire non-secret Node.js store into PostgreSQL using parameterized queries.
 */
export async function syncFullSchemaToPostgres(
  client: pg.Client,
  data: FullDbSyncDataset
): Promise<FullDbSyncResult> {
  const now = Date.now();
  const rowCounts: Record<string, number> = {};

  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS site_config (
      id TEXT PRIMARY KEY, brand_name TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT 'rose', adsense_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      adsense_client_id TEXT NOT NULL DEFAULT '', ads_txt_content TEXT, config_json TEXT NOT NULL, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ads_txt_entries (
      id TEXT PRIMARY KEY, adsense_enabled BOOLEAN NOT NULL DEFAULT FALSE, adsense_client_id TEXT NOT NULL DEFAULT '',
      ads_txt_content TEXT, ad_slots_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS email_settings (
      id TEXT PRIMARY KEY, active_provider TEXT NOT NULL DEFAULT 'preview_outbox', from_name TEXT NOT NULL DEFAULT '',
      from_email TEXT NOT NULL DEFAULT '', reply_to TEXT NOT NULL DEFAULT '', smtp_host TEXT NOT NULL DEFAULT '',
      smtp_port INT NOT NULL DEFAULT 587, smtp_secure BOOLEAN NOT NULL DEFAULT FALSE,
      mailgun_domain TEXT NOT NULL DEFAULT '', mailgun_region TEXT NOT NULL DEFAULT 'us', updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS auth_methods (
      id TEXT PRIMARY KEY, email_password_enabled BOOLEAN NOT NULL DEFAULT TRUE, registration_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      forgot_password_enabled BOOLEAN NOT NULL DEFAULT TRUE, magic_link_otp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      login_design_id TEXT NOT NULL DEFAULT 'design-001', oauth_providers_json TEXT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT 'customer',
      phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL DEFAULT '', notes TEXT, created_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS cms_items (
      id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'post', status TEXT NOT NULL DEFAULT 'draft', slug TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '', excerpt TEXT, content_html TEXT, featured_image TEXT, category TEXT NOT NULL DEFAULT '',
      tags_json TEXT, seo_title TEXT NOT NULL DEFAULT '', seo_description TEXT, published_at BIGINT, updated_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS ecommerce_rules (
      id TEXT PRIMARY KEY, currency_code TEXT NOT NULL DEFAULT 'USD', currency_symbol TEXT NOT NULL DEFAULT '$',
      one_time_unlock_price DOUBLE PRECISION NOT NULL DEFAULT 0, high_compression_price DOUBLE PRECISION NOT NULL DEFAULT 0,
      free_quota_limit INT NOT NULL DEFAULT 1, free_quota_period TEXT NOT NULL DEFAULT 'day', rules_json TEXT NOT NULL, updated_at BIGINT NOT NULL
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
    `CREATE TABLE IF NOT EXISTS error_logs (
      id TEXT PRIMARY KEY, level TEXT NOT NULL DEFAULT 'error', source TEXT NOT NULL DEFAULT 'server',
      path TEXT NOT NULL DEFAULT '', message TEXT NOT NULL, created_at BIGINT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS backup_snapshots (
      id TEXT PRIMARY KEY, reason TEXT NOT NULL DEFAULT 'manual', label TEXT NOT NULL DEFAULT '',
      size_bytes BIGINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
    );`,
  ];

  for (const ddl of ddlStatements) {
    await client.query(ddl);
  }

  await client.query(
    `INSERT INTO site_config (id, brand_name, contact_email, accent_color, adsense_enabled, adsense_client_id, ads_txt_content, config_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET brand_name=EXCLUDED.brand_name, contact_email=EXCLUDED.contact_email, accent_color=EXCLUDED.accent_color,
       adsense_enabled=EXCLUDED.adsense_enabled, adsense_client_id=EXCLUDED.adsense_client_id, ads_txt_content=EXCLUDED.ads_txt_content,
       config_json=EXCLUDED.config_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      str(data.siteConfig.brandName, 120),
      str(data.siteConfig.contactEmail, 190),
      str(data.siteConfig.accentColor, 32),
      Boolean(data.siteConfig.adsenseEnabled),
      str(data.siteConfig.adsenseClientId, 64),
      str(data.siteConfig.adsTxtContent || ''),
      safeJson(data.siteConfig),
      num(data.siteConfig.updatedAt, now),
    ]
  );
  rowCounts.site_config = 1;

  await client.query(
    `INSERT INTO ads_txt_entries (id, adsense_enabled, adsense_client_id, ads_txt_content, ad_slots_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (id) DO UPDATE SET adsense_enabled=EXCLUDED.adsense_enabled, adsense_client_id=EXCLUDED.adsense_client_id,
       ads_txt_content=EXCLUDED.ads_txt_content, ad_slots_json=EXCLUDED.ad_slots_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      Boolean(data.siteConfig.adsenseEnabled),
      str(data.siteConfig.adsenseClientId, 64),
      str(data.siteConfig.adsTxtContent || ''),
      safeJson(data.siteConfig.adSlots || []),
      num(data.siteConfig.updatedAt, now),
    ]
  );
  rowCounts.ads_txt_entries = 1;

  await client.query(
    `INSERT INTO email_settings (id, active_provider, from_name, from_email, reply_to, smtp_host, smtp_port, smtp_secure, mailgun_domain, mailgun_region, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (id) DO UPDATE SET active_provider=EXCLUDED.active_provider, from_name=EXCLUDED.from_name, from_email=EXCLUDED.from_email,
       reply_to=EXCLUDED.reply_to, smtp_host=EXCLUDED.smtp_host, smtp_port=EXCLUDED.smtp_port, smtp_secure=EXCLUDED.smtp_secure,
       mailgun_domain=EXCLUDED.mailgun_domain, mailgun_region=EXCLUDED.mailgun_region, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      str(data.emailSettings.activeProvider, 64),
      str(data.emailSettings.fromName, 120),
      str(data.emailSettings.fromEmail, 190),
      str(data.emailSettings.replyTo, 190),
      str(data.emailSettings.smtpHost, 190),
      Math.round(num(data.emailSettings.smtpPort, 587)),
      Boolean(data.emailSettings.smtpSecure),
      str(data.emailSettings.mailgunDomain || '', 190),
      str(data.emailSettings.mailgunRegion || 'us', 16),
      num(data.emailSettings.updatedAt, now),
    ]
  );
  rowCounts.email_settings = 1;

  await client.query(
    `INSERT INTO auth_methods (id, email_password_enabled, registration_enabled, forgot_password_enabled, magic_link_otp_enabled, login_design_id, oauth_providers_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (id) DO UPDATE SET email_password_enabled=EXCLUDED.email_password_enabled, registration_enabled=EXCLUDED.registration_enabled,
       forgot_password_enabled=EXCLUDED.forgot_password_enabled, magic_link_otp_enabled=EXCLUDED.magic_link_otp_enabled,
       login_design_id=EXCLUDED.login_design_id, oauth_providers_json=EXCLUDED.oauth_providers_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary',
      Boolean(data.authMethods.emailPasswordEnabled),
      Boolean(data.authMethods.registrationEnabled),
      Boolean(data.authMethods.forgotPasswordEnabled),
      Boolean(data.authMethods.magicLinkOtpEnabled),
      str(data.authMethods.loginDesignId, 64),
      safeJson(data.authMethods.oauthProviders || []),
      num(data.authMethods.updatedAt, now),
    ]
  );
  rowCounts.auth_methods = 1;

  for (const u of data.users) {
    await client.query(
      `INSERT INTO users (id, name, email, role, phone, company, notes, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, email=EXCLUDED.email, role=EXCLUDED.role,
         phone=EXCLUDED.phone, company=EXCLUDED.company, notes=EXCLUDED.notes;`,
      [str(u.id, 128), str(u.name, 190), str(u.email, 190), str(u.role, 32), str(u.phone || '', 64), str(u.company || '', 190), str(u.notes || '', 2000), num(u.createdAt, now)]
    );
  }
  rowCounts.users = data.users.length;

  for (const c of data.cmsItems) {
    await client.query(
      `INSERT INTO cms_items (id, type, status, slug, title, excerpt, content_html, featured_image, category, tags_json, seo_title, seo_description, published_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT (id) DO UPDATE SET type=EXCLUDED.type, status=EXCLUDED.status, slug=EXCLUDED.slug, title=EXCLUDED.title,
         excerpt=EXCLUDED.excerpt, content_html=EXCLUDED.content_html, featured_image=EXCLUDED.featured_image,
         category=EXCLUDED.category, tags_json=EXCLUDED.tags_json, seo_title=EXCLUDED.seo_title,
         seo_description=EXCLUDED.seo_description, published_at=EXCLUDED.published_at, updated_at=EXCLUDED.updated_at;`,
      [
        str(c.id, 128), str(c.type, 32), str(c.status, 32), str(c.slug, 128), str(c.title, 255),
        str(c.excerpt || '', 2000), str(c.contentHtml || '', 400000), str(c.featuredImage || '', 2000),
        str(c.category || '', 100), safeJson(c.tags || []), str(c.seoTitle || '', 255),
        str(c.seoDescription || '', 2000), c.publishedAt ? num(c.publishedAt) : null, num(c.updatedAt, now),
      ]
    );
  }
  rowCounts.cms_items = data.cmsItems.length;

  const rules = data.ecommerce.rules || {};
  const defaultCode = str(rules.currencyCode || 'USD', 12).toUpperCase();
  await client.query(
    `INSERT INTO ecommerce_rules (id, currency_code, currency_symbol, one_time_unlock_price, high_compression_price, free_quota_limit, free_quota_period, rules_json, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (id) DO UPDATE SET currency_code=EXCLUDED.currency_code, currency_symbol=EXCLUDED.currency_symbol,
       one_time_unlock_price=EXCLUDED.one_time_unlock_price, high_compression_price=EXCLUDED.high_compression_price,
       free_quota_limit=EXCLUDED.free_quota_limit, free_quota_period=EXCLUDED.free_quota_period,
       rules_json=EXCLUDED.rules_json, updated_at=EXCLUDED.updated_at;`,
    [
      'primary', defaultCode, str(rules.currencySymbol || '$', 12), num(rules.oneTimeUnlockPrice, 0),
      num(rules.highCompressionPrice, 0), Math.round(num(rules.freeDownloadsPerPeriod ?? rules.freeQuotaLimit, 1)),
      str(rules.freeDownloadPeriod ?? rules.freeQuotaPeriod ?? 'day', 32), safeJson(rules), now,
    ]
  );
  rowCounts.ecommerce_rules = 1;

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

  for (const bk of data.backupSnapshots || []) {
    if (!bk?.id) continue;
    await client.query(
      `INSERT INTO backup_snapshots (id, reason, label, size_bytes, created_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO UPDATE SET reason=EXCLUDED.reason, label=EXCLUDED.label, size_bytes=EXCLUDED.size_bytes;`,
      [str(bk.id, 128), str(bk.reason || 'manual', 64), str(bk.label || '', 255), Math.round(num(bk.sizeBytes, 0)), num(bk.createdAt, now)]
    );
  }
  rowCounts.backup_snapshots = (data.backupSnapshots || []).length;

  return summarize(rowCounts);
}

export interface LoadedFullDbState {
  hasAnyData: boolean;
  siteConfig?: Partial<SiteConfig> & { updatedAt?: number };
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
    maxUpdatedAt: number;
  };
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
 * Missing tables are skipped safely so fresh/empty databases never throw.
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
        adSlots: Array.isArray(slots) ? slots : undefined,
        updatedAt: num(row.updated_at, 0),
      };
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
    const [rows] = (await conn.execute(
      `SELECT id, type, status, slug, title, excerpt, content_html, featured_image, category, tags_json, seo_title, seo_description, published_at, updated_at FROM cms_items`
    )) as any;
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
        category: String(r.category || ''),
        tags: safeParseJson<string[]>(r.tags_json, []),
        seoTitle: String(r.seo_title || ''),
        seoDescription: String(r.seo_description || ''),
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
      `SELECT currency_code, currency_symbol, rules_json, updated_at FROM ecommerce_rules WHERE id = ? LIMIT 1`,
      ['primary']
    )) as any;
    const row = Array.isArray(rows) ? rows[0] : null;
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.rules_json, {});
      eco.rules = {
        ...parsed,
        currencyCode: String(row.currency_code || parsed.currencyCode || 'USD').toUpperCase(),
        currencySymbol: String(row.currency_symbol || parsed.currencySymbol || '$'),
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
      eco.currencies = rows.map((r: any) => {
        eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(r.updated_at, 0));
        return {
          code: String(r.code || '').toUpperCase(),
          name: String(r.name || ''),
          symbol: String(r.symbol || ''),
          rateFromUsd: num(r.rate_from_usd, 1),
          decimals: Math.round(num(r.decimals, 2)),
          enabled: parseBool(r.enabled) || parseBool(r.is_default),
        };
      });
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

  if (ecoHasRows) {
    out.ecommerce = eco;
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
    // table may not exist yet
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
        adSlots: Array.isArray(slots) ? slots : undefined,
        updatedAt: num(row.updated_at, 0),
      };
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
    const r = await client.query(
      `SELECT id, type, status, slug, title, excerpt, content_html, featured_image, category, tags_json, seo_title, seo_description, published_at, updated_at FROM cms_items`
    );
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
        category: String(row.category || ''),
        tags: safeParseJson<string[]>(row.tags_json, []),
        seoTitle: String(row.seo_title || ''),
        seoDescription: String(row.seo_description || ''),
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
      `SELECT currency_code, currency_symbol, rules_json, updated_at FROM ecommerce_rules WHERE id = $1 LIMIT 1`,
      ['primary']
    );
    const row = r.rows[0];
    if (row) {
      const parsed = safeParseJson<Record<string, any>>(row.rules_json, {});
      eco.rules = {
        ...parsed,
        currencyCode: String(row.currency_code || parsed.currencyCode || 'USD').toUpperCase(),
        currencySymbol: String(row.currency_symbol || parsed.currencySymbol || '$'),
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
      eco.currencies = r.rows.map((row: any) => {
        eco.maxUpdatedAt = Math.max(eco.maxUpdatedAt, num(row.updated_at, 0));
        return {
          code: String(row.code || '').toUpperCase(),
          name: String(row.name || ''),
          symbol: String(row.symbol || ''),
          rateFromUsd: num(row.rate_from_usd, 1),
          decimals: Math.round(num(row.decimals, 2)),
          enabled: parseBool(row.enabled) || parseBool(row.is_default),
        };
      });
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

  return out;
}
