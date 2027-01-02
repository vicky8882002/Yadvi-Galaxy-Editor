-- =====================================================================
-- Yadvi Galaxy — Complete Database Schema (MySQL 8 / MariaDB)
-- Covers every website option in its own dedicated, queryable table:
--   • Theme colors, brand, logo & selected designs (login / popup)
--   • Top bar colors & toggles
--   • Popup box design, colors, copy & triggers
--   • Header navigation menu & dropdowns (color, font, size, weight, icon)
--   • Footer links & SSL settings
--   • Tool SEO overrides (title, slug, description, meta title/description)
--   • Posts & Pages CMS + SEO columns
--   • Ad slots, Google AdSense & ads.txt (strictly stored in DB)
--   • Email settings (non-secret) & email template colors/fonts/layouts
--   • Auth methods (non-secret) & users (no passwords/hashes stored here)
--   • E-commerce rules, plans, products, currencies, orders, entitlements
--   • Error logs, backup snapshots metadata & admin settings
--
-- Security note: Secrets, SMTP/DB passwords, API keys, and password hashes
-- are NEVER stored in these tables — keep credentials in server .env only.
-- =====================================================================

-- 1. Full site config snapshot + key searchable columns
CREATE TABLE IF NOT EXISTS site_config (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  brand_name VARCHAR(120) NOT NULL DEFAULT '',
  brand_first VARCHAR(80) NOT NULL DEFAULT '',
  brand_accent VARCHAR(80) NOT NULL DEFAULT '',
  contact_email VARCHAR(190) NOT NULL DEFAULT '',
  accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
  logo_url TEXT NULL,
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
  hero_image_url TEXT NULL,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Theme color, logo, selected login/popup designs, hero banner, default SEO & SSL
CREATE TABLE IF NOT EXISTS site_theme_design (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  accent_color VARCHAR(32) NOT NULL DEFAULT 'rose',
  brand_name VARCHAR(120) NOT NULL DEFAULT '',
  brand_first VARCHAR(80) NOT NULL DEFAULT '',
  brand_accent VARCHAR(80) NOT NULL DEFAULT '',
  logo_url TEXT NULL,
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
  hero_image_url TEXT NULL,
  footer_tagline TEXT NULL,
  footer_copyright VARCHAR(255) NOT NULL DEFAULT '',
  contact_email VARCHAR(190) NOT NULL DEFAULT '',
  seo_default_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_default_description TEXT NULL,
  force_ssl TINYINT(1) NOT NULL DEFAULT 0,
  ssl_upgrade_assets TINYINT(1) NOT NULL DEFAULT 0,
  ssl_hsts_enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. Top bar (background/text colors, welcome message, translator/currency/cart toggles)
CREATE TABLE IF NOT EXISTS top_bar_settings (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Popup box (selected design ID, custom colors, copy, coupon, trigger, targeting)
CREATE TABLE IF NOT EXISTS popup_settings (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Header navigation menu & dropdown items (colors, text font, size, weight, icon)
CREATE TABLE IF NOT EXISTS header_menu_items (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. Footer links
CREATE TABLE IF NOT EXISTS footer_links (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  sort_order INT NOT NULL DEFAULT 0,
  label VARCHAR(120) NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. Per-tool SEO & URL overrides
CREATE TABLE IF NOT EXISTS tool_seo_overrides (
  tool_key VARCHAR(128) NOT NULL PRIMARY KEY,
  title VARCHAR(255) NOT NULL DEFAULT '',
  slug VARCHAR(128) NOT NULL DEFAULT '',
  description TEXT NULL,
  seo_title VARCHAR(255) NOT NULL DEFAULT '',
  seo_description TEXT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. Individual ad slot placements
CREATE TABLE IF NOT EXISTS ad_slots (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. Google AdSense & ads.txt (database-persisted, never wiped on GitHub import)
CREATE TABLE IF NOT EXISTS ads_txt_entries (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  adsense_enabled TINYINT(1) NOT NULL DEFAULT 0,
  adsense_client_id VARCHAR(64) NOT NULL DEFAULT '',
  ads_txt_content LONGTEXT NULL,
  ad_slots_json LONGTEXT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9b. Complete Google Ads settings table (master toggle, publisher IDs, ads.txt, slot counts & units)
CREATE TABLE IF NOT EXISTS google_ads_settings (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  publisher_client_id VARCHAR(64) NOT NULL DEFAULT '',
  publisher_pub_id VARCHAR(64) NOT NULL DEFAULT '',
  ads_txt_content LONGTEXT NULL,
  enabled_slots_count INT NOT NULL DEFAULT 0,
  total_slots_count INT NOT NULL DEFAULT 0,
  ad_slots_json LONGTEXT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. Non-secret email provider settings
CREATE TABLE IF NOT EXISTS email_settings (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. Email templates (layout, brand/bg/text colors, logo, font family, copy)
CREATE TABLE IF NOT EXISTS email_templates (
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
  logo_url TEXT NULL,
  border_radius INT NOT NULL DEFAULT 14,
  show_code_box TINYINT(1) NOT NULL DEFAULT 0,
  font_family VARCHAR(64) NOT NULL DEFAULT 'system',
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. Auth methods & selected login design (no secrets)
CREATE TABLE IF NOT EXISTS auth_methods (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  email_password_enabled TINYINT(1) NOT NULL DEFAULT 1,
  registration_enabled TINYINT(1) NOT NULL DEFAULT 1,
  forgot_password_enabled TINYINT(1) NOT NULL DEFAULT 1,
  magic_link_otp_enabled TINYINT(1) NOT NULL DEFAULT 1,
  login_design_id VARCHAR(64) NOT NULL DEFAULT 'design-001',
  oauth_providers_json LONGTEXT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. Users profile directory (no password hashes)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(128) NOT NULL PRIMARY KEY,
  name VARCHAR(190) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  role VARCHAR(32) NOT NULL DEFAULT 'customer',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  company VARCHAR(190) NOT NULL DEFAULT '',
  notes TEXT NULL,
  created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 14. CMS Posts & Pages with full SEO fields
CREATE TABLE IF NOT EXISTS cms_items (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 15. E-commerce rules, download limits, subscription activation toggle & default currency
CREATE TABLE IF NOT EXISTS ecommerce_rules (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 16. Subscription plans
CREATE TABLE IF NOT EXISTS ecommerce_plans (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 17. Store products
CREATE TABLE IF NOT EXISTS ecommerce_products (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 18. Currencies & FX rates
CREATE TABLE IF NOT EXISTS ecommerce_currencies (
  code VARCHAR(12) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL DEFAULT '',
  symbol VARCHAR(16) NOT NULL DEFAULT '',
  rate_from_usd DOUBLE NOT NULL DEFAULT 1,
  decimals INT NOT NULL DEFAULT 2,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 19. Orders
CREATE TABLE IF NOT EXISTS ecommerce_orders (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 20. Member entitlements / credits
CREATE TABLE IF NOT EXISTS ecommerce_entitlements (
  member_key VARCHAR(190) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL DEFAULT '',
  name VARCHAR(190) NOT NULL DEFAULT '',
  plan_id VARCHAR(128) NOT NULL DEFAULT '',
  credits INT NOT NULL DEFAULT 0,
  single_unlocks INT NOT NULL DEFAULT 0,
  expires_at BIGINT NULL,
  data_json LONGTEXT NOT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 20b. Download quota usage counters (persisted across restarts & GitHub updates)
CREATE TABLE IF NOT EXISTS download_quota_usage (
  member_key VARCHAR(190) NOT NULL PRIMARY KEY,
  is_guest TINYINT(1) NOT NULL DEFAULT 1,
  period_key VARCHAR(32) NOT NULL DEFAULT '',
  used_count INT NOT NULL DEFAULT 0,
  last_download_at BIGINT NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 21. System error logs (latest 100)
CREATE TABLE IF NOT EXISTS error_logs (
  id VARCHAR(128) NOT NULL PRIMARY KEY,
  level VARCHAR(32) NOT NULL DEFAULT 'error',
  source VARCHAR(64) NOT NULL DEFAULT 'server',
  path VARCHAR(255) NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 22. Backup snapshot metadata
CREATE TABLE IF NOT EXISTS backup_snapshots (
  id VARCHAR(128) NOT NULL PRIMARY KEY,
  reason VARCHAR(64) NOT NULL DEFAULT 'manual',
  label VARCHAR(255) NOT NULL DEFAULT '',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 23. DB Sync schedule & non-secret mirror toggles (NO passwords stored here)
CREATE TABLE IF NOT EXISTS db_sync_settings (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  schedule_enabled TINYINT(1) NOT NULL DEFAULT 0,
  default_interval_minutes INT NOT NULL DEFAULT 15,
  daily_times_json TEXT NULL,
  source_target_id VARCHAR(128) NOT NULL DEFAULT 'local',
  targets_meta_json LONGTEXT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 24. Corruption / Downtime Failover Guard settings
CREATE TABLE IF NOT EXISTS backup_failover_settings (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  primary_target_id VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
  active_target_id VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
  standby_order_json TEXT NULL,
  failure_threshold INT NOT NULL DEFAULT 2,
  auto_failback TINYINT(1) NOT NULL DEFAULT 1,
  check_interval_seconds INT NOT NULL DEFAULT 60,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 25. Anonymous visitor & traffic analytics events (no raw IPs stored)
CREATE TABLE IF NOT EXISTS analytics_events (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 26. Generic key/value mirror managed automatically by sync engine
CREATE TABLE IF NOT EXISTS admin_settings (
  setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value LONGTEXT NOT NULL,
  updated_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 27. Guest & logged-in customer Vault attachments (30-day retention + deletion protection across GitHub updates)
CREATE TABLE IF NOT EXISTS vault_files (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 28. Support forum attachments (30-day retention + deletion protection across GitHub updates)
CREATE TABLE IF NOT EXISTS forum_attachments (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- =====================================================================
-- Ready-to-Run Inspection & Update Queries (uncomment to run)
-- =====================================================================

-- View download limits, guest quota, login requirement & subscription toggle (0 = unticked/paused, 1 = active):
-- SELECT subscription_enabled, guest_free_limit, login_required_after_guest, free_quota_limit, free_quota_period, updated_at FROM ecommerce_rules WHERE id = 'primary';

-- Change guest free download limit and logged-in free download limit directly in SQL (example: 5 guest + 5 member):
-- UPDATE ecommerce_rules SET guest_free_limit = 5, free_quota_limit = 5, updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';

-- Activate or pause subscriptions directly in SQL (1 = active after guest + member free quota, 0 = unticked):
-- UPDATE ecommerce_rules SET subscription_enabled = 1, updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';

-- View live guest & member download quota counters:
-- SELECT member_key, is_guest, period_key, used_count, last_download_at FROM download_quota_usage ORDER BY last_download_at DESC LIMIT 100;

-- View protected 30-day Vault attachments (both guest and logged-in users):
-- SELECT id, owner_id, owner_email, is_guest, original_name, tool, size_bytes, retention_days, delete_protected, created_at, expires_at FROM vault_files WHERE expires_at > UNIX_TIMESTAMP() * 1000 ORDER BY created_at DESC;

-- Claim any guest Vault files into a logged-in user account manually if needed:
-- UPDATE vault_files SET owner_id = 'USER_ID', owner_email = 'user@example.com', is_guest = 0, updated_at = UNIX_TIMESTAMP() * 1000 WHERE guest_visitor_id = 'VISITOR_ID';

-- Protect all existing Vault & Forum attachments for at least 30 days (safe against GitHub container rebuilds):
-- UPDATE vault_files SET delete_protected = 1, retention_days = 30, expires_at = GREATEST(expires_at, created_at + 2592000000) WHERE created_at > 0;
-- UPDATE forum_attachments SET delete_protected = 1, retention_days = 30, expires_at = GREATEST(expires_at, created_at + 2592000000) WHERE created_at > 0;

-- View theme colors, logo URL & selected designs (login + popup):
-- SELECT accent_color, brand_name, logo_url, login_design_id, popup_design_id, seo_default_title, force_ssl FROM site_theme_design WHERE id = 'primary';

-- Change accent color, logo & login design (example):
-- UPDATE site_theme_design SET accent_color = 'indigo', logo_url = 'https://example.com/logo.png', login_design_id = 'design-005', updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';

-- View header menu items with colors & fonts:
-- SELECT id, parent_id, sort_order, label, url, color, active_color, font_family, font_size, font_weight, visible FROM header_menu_items ORDER BY parent_id, sort_order;

-- Update a menu item's color and font (example):
-- UPDATE header_menu_items SET color = '#1e293b', active_color = '#e11d48', font_family = 'Inter', font_size = 15, font_weight = 600, updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'nav-pdf-editor';

-- View top bar colors & toggles:
-- SELECT enabled, welcome_text, bg_color, text_color, show_translator, show_currency_switcher, show_cart_button FROM top_bar_settings WHERE id = 'primary';

-- View popup box design & custom colors:
-- SELECT enabled, design_id, title, coupon_code, trigger_type, delay_seconds, custom_primary_color, custom_bg_color, custom_text_color FROM popup_settings WHERE id = 'primary';

-- View all posts & pages SEO:
-- SELECT id, type, status, slug, title, seo_title, seo_description, author, show_in_footer FROM cms_items ORDER BY type, updated_at DESC;

-- Update SEO for a specific post/page slug (example):
-- UPDATE cms_items SET seo_title = 'Custom SEO Title', seo_description = 'Custom meta description', updated_at = UNIX_TIMESTAMP() * 1000 WHERE slug = 'your-slug';

-- View per-tool SEO overrides:
-- SELECT tool_key, title, slug, seo_title, seo_description FROM tool_seo_overrides;

-- View footer links:
-- SELECT sort_order, label, url FROM footer_links ORDER BY sort_order;

-- View all Google Ads / AdSense data, ads.txt & individual ad slots:
-- SELECT enabled, publisher_client_id, publisher_pub_id, enabled_slots_count, total_slots_count, ads_txt_content FROM google_ads_settings WHERE id = 'primary';
-- SELECT id, label, shortcode, enabled, slot_id, format, full_width_responsive, house_title, house_url FROM ad_slots;

-- Update Google Ads publisher ID & ads.txt (example):
-- UPDATE google_ads_settings SET enabled = 1, publisher_client_id = 'ca-pub-XXXXXXXXXXXXXXXX', publisher_pub_id = 'pub-XXXXXXXXXXXXXXXX', ads_txt_content = 'google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0', updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';

-- Update an individual ad slot (example):
-- UPDATE ad_slots SET enabled = 1, slot_id = '1234567890', format = 'horizontal', updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'header_below';

-- View email template colors & fonts:
-- SELECT id, layout, font_family, brand_color, bg_color, card_bg_color, text_color, subject FROM email_templates;

-- View default currency & enabled currencies:
-- SELECT code, name, symbol, rate_from_usd, enabled, is_default FROM ecommerce_currencies WHERE enabled = 1 OR is_default = 1;

-- View Auto-Sync Main DB -> Local Mirror & Failover Guard options:
-- SELECT schedule_enabled, default_interval_minutes, source_target_id, targets_meta_json FROM db_sync_settings WHERE id = 'primary';
-- SELECT enabled, primary_target_id, active_target_id, failure_threshold, auto_failback, check_interval_seconds FROM backup_failover_settings WHERE id = 'primary';

-- Toggle Auto-Sync Local Mirror or Failover Guard directly (example):
-- UPDATE db_sync_settings SET schedule_enabled = 1, updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';
-- UPDATE backup_failover_settings SET enabled = 1, updated_at = UNIX_TIMESTAMP() * 1000 WHERE id = 'primary';
