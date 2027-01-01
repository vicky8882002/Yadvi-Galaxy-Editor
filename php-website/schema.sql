-- Yadvi Galaxy Standalone MySQL / MariaDB Schema
-- Compatible with MySQL 5.7+, MySQL 8+, MariaDB 10.3+ (InnoDB / utf8mb4)
-- Import via phpMyAdmin (cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, XAMPP)

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS `products` (
  `id` VARCHAR(64) NOT NULL,
  `slug` VARCHAR(160) NOT NULL,
  `title` VARCHAR(220) NOT NULL,
  `category` VARCHAR(120) NOT NULL DEFAULT 'Studio Tools',
  `description` TEXT NULL,
  `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `compare_price` DECIMAL(12,2) NULL,
  `sku` VARCHAR(80) NULL,
  `stock` INT NOT NULL DEFAULT 100,
  `image_url` VARCHAR(500) NULL,
  `gallery_json` LONGTEXT NULL,
  `variants_json` LONGTEXT NULL,
  `attributes_json` LONGTEXT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_products_slug` (`slug`),
  KEY `idx_products_category` (`category`),
  KEY `idx_products_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` VARCHAR(64) NOT NULL,
  `order_number` VARCHAR(80) NOT NULL,
  `customer_id` VARCHAR(64) NULL,
  `customer_name` VARCHAR(160) NOT NULL,
  `customer_email` VARCHAR(190) NOT NULL,
  `customer_phone` VARCHAR(40) NULL,
  `shipping_address` TEXT NULL,
  `items_json` LONGTEXT NOT NULL,
  `subtotal` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `shipping_cost` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_method` VARCHAR(60) NOT NULL DEFAULT 'cod',
  `payment_status` VARCHAR(40) NOT NULL DEFAULT 'pending',
  `order_status` VARCHAR(40) NOT NULL DEFAULT 'processing',
  `courier_name` VARCHAR(120) NULL,
  `tracking_number` VARCHAR(120) NULL,
  `notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_orders_number` (`order_number`),
  KEY `idx_orders_email` (`customer_email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `homepage_cms` (
  `id` VARCHAR(64) NOT NULL,
  `section_key` VARCHAR(100) NOT NULL,
  `title` VARCHAR(220) NULL,
  `subtitle` TEXT NULL,
  `content_json` LONGTEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_cms_section` (`section_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `shipping_methods` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(140) NOT NULL,
  `carrier` VARCHAR(120) NOT NULL DEFAULT 'Standard',
  `rate` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `free_over` DECIMAL(10,2) NULL,
  `estimated_days` VARCHAR(80) NOT NULL DEFAULT '3-5 business days',
  `cod_allowed` TINYINT(1) NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_settings` (
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` LONGTEXT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customers` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` VARCHAR(24) NOT NULL DEFAULT 'customer',
  `phone` VARCHAR(40) NULL,
  `company` VARCHAR(160) NULL,
  `notes` TEXT NULL,
  `reset_token_hash` VARCHAR(128) NULL,
  `reset_expires_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_customers_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscribers` (
  `id` VARCHAR(64) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `source` VARCHAR(60) NOT NULL DEFAULT 'website',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_subscribers_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `inquiries` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `phone` VARCHAR(40) NULL,
  `subject` VARCHAR(200) NOT NULL,
  `message` TEXT NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'open',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `site_logo_settings` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `brand_name` VARCHAR(120) NOT NULL DEFAULT '',
  `brand_first` VARCHAR(80) NOT NULL DEFAULT '',
  `brand_accent` VARCHAR(80) NOT NULL DEFAULT '',
  `accent_color` VARCHAR(32) NOT NULL DEFAULT 'rose',
  `logo_url` LONGTEXT NULL,
  `favicon_url` LONGTEXT NULL,
  `logo_image_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `logo_text_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `logo_text_position` VARCHAR(16) NOT NULL DEFAULT 'right',
  `logo_text_first_color` VARCHAR(32) NOT NULL DEFAULT '',
  `logo_text_accent_color` VARCHAR(32) NOT NULL DEFAULT '',
  `logo_font_family` VARCHAR(120) NOT NULL DEFAULT '',
  `logo_font_size` INT NOT NULL DEFAULT 20,
  `logo_font_weight` VARCHAR(16) NOT NULL DEFAULT '800',
  `logo_tagline_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `logo_tagline_text` VARCHAR(160) NOT NULL DEFAULT '',
  `logo_tagline_color` VARCHAR(32) NOT NULL DEFAULT '',
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_profiles` (
  `user_id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `email` VARCHAR(190) NOT NULL DEFAULT '',
  `full_name` VARCHAR(190) NOT NULL DEFAULT '',
  `phone` VARCHAR(64) NOT NULL DEFAULT '',
  `company` VARCHAR(190) NOT NULL DEFAULT '',
  `job_title` VARCHAR(120) NOT NULL DEFAULT '',
  `website` VARCHAR(255) NOT NULL DEFAULT '',
  `address` VARCHAR(255) NOT NULL DEFAULT '',
  `city` VARCHAR(100) NOT NULL DEFAULT '',
  `state` VARCHAR(100) NOT NULL DEFAULT '',
  `country` VARCHAR(100) NOT NULL DEFAULT '',
  `postal_code` VARCHAR(32) NOT NULL DEFAULT '',
  `tax_id` VARCHAR(80) NOT NULL DEFAULT '',
  `bio` TEXT NULL,
  `notes` TEXT NULL,
  `avatar_url` LONGTEXT NULL,
  `custom_fields_json` LONGTEXT NULL,
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `vault_files` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `owner_id` VARCHAR(128) NOT NULL DEFAULT '',
  `owner_email` VARCHAR(190) NOT NULL DEFAULT '',
  `original_name` VARCHAR(255) NOT NULL DEFAULT '',
  `safe_download_name` VARCHAR(255) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  `size_bytes` BIGINT NOT NULL DEFAULT 0,
  `tool` VARCHAR(64) NOT NULL DEFAULT 'wallet',
  `created_at` BIGINT NOT NULL DEFAULT 0,
  `expires_at` BIGINT NOT NULL DEFAULT 0,
  `share_nonce` VARCHAR(128) NOT NULL DEFAULT '',
  `share_active` TINYINT(1) NOT NULL DEFAULT 0,
  `file_base64` LONGTEXT NULL,
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `forum_categories` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL DEFAULT '',
  `slug` VARCHAR(128) NOT NULL DEFAULT '',
  `description` TEXT NULL,
  `color` VARCHAR(32) NOT NULL DEFAULT 'indigo',
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `forum_tickets` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `ticket_number` VARCHAR(64) NOT NULL DEFAULT '',
  `category_id` VARCHAR(128) NOT NULL DEFAULT '',
  `title` VARCHAR(255) NOT NULL DEFAULT '',
  `status` VARCHAR(32) NOT NULL DEFAULT 'open',
  `priority` VARCHAR(32) NOT NULL DEFAULT 'normal',
  `visibility` VARCHAR(32) NOT NULL DEFAULT 'public',
  `pinned` TINYINT(1) NOT NULL DEFAULT 0,
  `author_id` VARCHAR(128) NOT NULL DEFAULT '',
  `author_name` VARCHAR(190) NOT NULL DEFAULT '',
  `author_email` VARCHAR(190) NOT NULL DEFAULT '',
  `data_json` LONGTEXT NOT NULL,
  `created_at` BIGINT NOT NULL DEFAULT 0,
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `forum_attachments` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `ticket_id` VARCHAR(128) NOT NULL DEFAULT '',
  `reply_id` VARCHAR(128) NOT NULL DEFAULT '',
  `original_name` VARCHAR(255) NOT NULL DEFAULT '',
  `stored_file_name` VARCHAR(255) NOT NULL DEFAULT '',
  `mime_type` VARCHAR(128) NOT NULL DEFAULT 'application/octet-stream',
  `size_bytes` BIGINT NOT NULL DEFAULT 0,
  `sha256` VARCHAR(128) NOT NULL DEFAULT '',
  `scan_status` VARCHAR(32) NOT NULL DEFAULT 'clean',
  `is_image` TINYINT(1) NOT NULL DEFAULT 0,
  `file_base64` LONGTEXT NULL,
  `created_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `contact_submissions` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `name` VARCHAR(190) NOT NULL DEFAULT '',
  `email` VARCHAR(190) NOT NULL DEFAULT '',
  `phone` VARCHAR(64) NOT NULL DEFAULT '',
  `subject` VARCHAR(255) NOT NULL DEFAULT '',
  `message` TEXT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'new',
  `created_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `backup_snapshots` (
  `id` VARCHAR(128) NOT NULL PRIMARY KEY,
  `reason` VARCHAR(64) NOT NULL DEFAULT 'manual',
  `label` VARCHAR(255) NOT NULL DEFAULT '',
  `size_bytes` BIGINT NOT NULL DEFAULT 0,
  `created_at` BIGINT NOT NULL DEFAULT 0,
  `expires_at` BIGINT NOT NULL DEFAULT 0,
  `table_counts_json` TEXT NULL,
  `snapshot_json` LONGTEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `db_sync_settings` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `schedule_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `default_interval_minutes` INT NOT NULL DEFAULT 15,
  `daily_times_json` TEXT NULL,
  `source_target_id` VARCHAR(128) NOT NULL DEFAULT 'local',
  `targets_meta_json` LONGTEXT NULL,
  `history_json` LONGTEXT NULL,
  `last_backup_at` BIGINT NULL,
  `last_sync_at` BIGINT NULL,
  `last_sync_summary` VARCHAR(255) NOT NULL DEFAULT '',
  `last_scheduled_run_at` BIGINT NULL,
  `last_daily_slot_key` VARCHAR(64) NOT NULL DEFAULT '',
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `backup_failover_settings` (
  `id` VARCHAR(32) NOT NULL PRIMARY KEY,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `primary_target_id` VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
  `active_target_id` VARCHAR(128) NOT NULL DEFAULT 'local-nodejs-primary',
  `standby_order_json` TEXT NULL,
  `failure_threshold` INT NOT NULL DEFAULT 2,
  `auto_failback` TINYINT(1) NOT NULL DEFAULT 1,
  `check_interval_seconds` INT NOT NULL DEFAULT 60,
  `last_auto_backup_at` BIGINT NULL,
  `health_json` LONGTEXT NULL,
  `events_json` LONGTEXT NULL,
  `updated_at` BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

