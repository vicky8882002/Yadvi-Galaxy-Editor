# Yadvi / FolioMint — Full-Stack Document, Image & CMS Suite

All-in-one Node.js + React/Vite platform featuring a PDF editor, **Unlock PDF** studio, Word studio, ATS Resume Maker (**56 unique templates**) & ATS Checker, Invoice Generator, 10 converter menus, background remover, image resizer, **Bulk Resize & Rename (up to 100 images)**, CMS pages & blog posts, support forum, drag-and-drop navigation menu builder, Wallet, optional PHP/MySQL export bundle, and multi-database sync (MySQL/MariaDB, PostgreSQL, and Node.js local JSON/CSV/SQL backups).

> **Complete SQL Schema:** See [`database-schema.sql`](./database-schema.sql) for ready-to-run `CREATE TABLE` and example `SELECT` / `UPDATE` queries covering every website option (colors, fonts, header menu, footer links, logo & selected login/popup designs, top bar, popup box, tool SEO overrides, posts & pages SEO, ad slots, AdSense/`ads.txt`, SSL, email templates, auth methods, users, and store data).

---

## Quick Start (Local Development)

Requirements: **Node.js >= 22.0.0** and npm.

```bash
cp .env.example .env
npm install
npm run dev
```

The server listens on `http://localhost:3000` (controlled by `PORT`).

Production build & start:

```bash
npm run build
npm run start
```

---

## Latest Updates & Feature Highlights

- **Unlock PDF (`/unlock-pdf`, alias `/pdf-unlock`)**:
  - **3-Step Guided Flow**: Upload a locked `.pdf` and click **Next** (`POST /api/pdf/unlock/inspect`) -> server validates encryption and prompts for the password -> enter password and click **Unlock & Download PDF** (`POST /api/pdf/unlock/process`) to download `<name>_unlocked.pdf` with password protection removed.
  - **Multi-Engine Lossless Decryption (`server/pdfUnlockEngine.ts`)**: Authoritatively verifies user and owner passwords with `pdfjs-dist`, decrypts `RC4`, `AES-128` (`R=4`), and `AES-256` (`R=5`/`R=6`) PDFs natively using Node `crypto` + `pdf-lib` (preserving vector fonts, hyperlinks, and layout), and uses Ghostscript (`pdfwrite` with hex-safe password passing) as a secondary fallback.
  - **Temporary Session Safety**: Staged upload files in `os.tmpdir()` expire automatically (15-minute TTL) and are deleted immediately upon successful unlock or cancellation (`DELETE /api/pdf/unlock/session/:sessionId`).
- **Bulk Image Resizer & Renamer (`/bulk-image-resizer`)**:
  - Batch resize and rename up to 100 images at once using `px`, `cm`, `in`, `mm`, `%`, or target KB, with per-file or pattern renaming and individual or ZIP export.
- **56 Unique ATS Resume Templates & Reliable PDF/Office Conversions**:
  - Deduplicated resume formats to **56 distinct layouts** across **Resume Maker** (`/resume-maker`) and **ATS Resume Checker** (`/ats-checker`), paired with bundled PDF worker loading and server-backed document/Office conversions.
- **Upgrade-Safe Customer Profiles, Logos, Attachments & Database Backups**:
  - Extended customer profile fields, uploaded logo assets, customer/forum attachments, and rolling database backups are stored outside tracked source updates (`./data` / `YADVI_DATA_DIR`, `./tmp_vault` / `YADVI_VAULT_DIR`, or MySQL/PostgreSQL) so GitHub pulls and rebuilds do not wipe live data.
- **Admin Panel Quality Tier Copy Editor & Payment Gateway Secrets**:
  - Dedicated admin controls under Download Rules & Quotas to customize display names, descriptions, and button text for **Free Lite**, **Full HD**, and **High Compression** tiers across all pages.
  - Secure input configuration for payment gateway API keys and credentials (Razorpay, Stripe, PayPal, PhonePe, Paytm, Cashfree, etc.).
- **Manual Customer & Subscription Plan Assignment**:
  - Admin controls in the Customer and Member Entitlements tabs to assign customers directly to specific subscription plans, set custom expiration duration, and grant bonus credits.

---

## Important Git & Docker Fix (`src/data/`)

Earlier versions of `.gitignore` (`data/`) and `.dockerignore` (`data`) were unanchored, which accidentally ignored **both** runtime `/data/` **and** source `/src/data/`. That caused Docker builds to fail with:

```
[UNRESOLVED_IMPORT] Could not resolve './data/defaultSiteConfig' in src/App.tsx
```

Both files are now anchored to the repository root (`/data/` and `/data`).

**After pulling this fix**, make sure `src/data/` is committed and pushed to your Git branch:

```bash
git add -f src/data/
git commit -m "Include src/data source modules and fix root-anchored data ignore rules"
git push origin main
```

Also note: if you see a stray archive `src/src.tar.gz`, it is not required for building or running the app and can safely be removed from your repository.

---

## Docker Compose Deployment

### 1. App only (default Node.js JSON/CSV/SQL store)

```bash
cp .env.example .env
# Edit .env — at minimum set SESSION_SECRET (min 16 random chars)
docker compose up -d --build
```

### 2. App + MariaDB/MySQL container

Set `DB_ROOT_PASS`, `DB_PASS`, `DB_NAME`, and `DB_USER` in `.env`, then run:

```bash
docker compose --profile mysql up -d --build
```

Inside the **Admin → PHP/DB Sync** panel, configure MySQL with:

| Field | Value |
| --- | --- |
| **Host** | `mysql` (Docker Compose service name — **not** `localhost`) |
| **Port** | `3306` |
| **Database Name** | Value of `DB_NAME` (default `yadvi_galaxy`) |
| **Username** | Value of `DB_USER` (default `yadvi`) |
| **Password** | Value of `DB_PASS` |
| **Require SSL/TLS** | `OFF` (for internal Docker network) |

### 3. App + PostgreSQL container

Set `PG_PASSWORD`, `PG_DATABASE`, and `PG_USER` in `.env`, then run:

```bash
docker compose --profile postgres up -d --build
```

Use **Host:** `postgres`, **Port:** `5432`, **SSL:** `OFF`.

### 4. App + Both MySQL & PostgreSQL

```bash
docker compose --profile all-db up -d --build
```

### 5. Connecting Docker to MySQL installed directly on the host machine

`compose.yml` maps `host.docker.internal:host-gateway` so Linux Docker hosts can reach host services.

| Scenario | Host to enter |
| --- | --- |
| MySQL in Docker Compose (`--profile mysql`) | `mysql` |
| MySQL installed on the Docker host OS | `host.docker.internal` |
| MySQL on same server (running Node directly, no Docker) | `127.0.0.1` |
| Remote / cPanel / DirectAdmin / cloud MySQL | Public hostname or IP (e.g. `db.example.com`) |

> **Cloud preview note:** A hosted cloud preview sandbox cannot reach a `localhost` MySQL server running on your personal PC. Use a reachable remote MySQL host or test `mysql` / `host.docker.internal` inside your own Docker deployment.

---

## Environment Variables Reference (`.env.example`)

Copy `.env.example` to `.env` and fill in only the variables you need. Never commit `.env` and never prefix private secrets with `VITE_`.

### Core, Security & Persistence

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | HTTP server listening port |
| `HOST_PORT` | No | `3000` | Host port mapped to container port `3000` in `compose.yml` |
| `NODE_ENV` | No | `development` | Set `production` in deployed containers to serve `dist/` |
| `DISABLE_HMR` | No | — | Set `true` to disable Vite HMR/file watching in managed environments |
| `APP_URL` | Recommended | — | Public origin URL (used for OAuth callbacks, emails, and self-referential links) |
| `SESSION_SECRET` | Strongly recommended | random per boot | Min 16 characters. Enables HMAC-signed sessions that survive server restarts and Git redeploys without logging users out |
| `YADVI_DATA_DIR` | Recommended in Git deploys | `./data` | Persistent directory for users, sessions, site config, CMS, error logs, ecommerce data, and `db_sync_config.json` |
| `YADVI_VAULT_DIR` | Recommended in Git deploys | `./tmp_vault` | Persistent directory for Customer Wallet file uploads |
| `ADMIN_EMAIL` | No | — | Optional env-based administrator login email |
| `ADMIN_PASSCODE` | No | — | Optional env-based administrator passcode |
| `GEMINI_API_KEY` | Optional | — | Server-side key for Gemini AI features (e.g., invoice parsing) |

### Branding (Non-Secret)

> Note: Google AdSense and `ads.txt` are managed strictly in the Admin Panel and stored in the database (never in `.env`).

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `BRAND_NAME` | No | `Yadvi Galaxy` | Optional default site brand name hydrated into Admin Panel & DB if unset |
| `CONTACT_EMAIL` | No | — | Optional default contact/reply-to email hydrated into Admin Panel & DB if unset |

### OAuth 2.0 Sign-In Providers (Optional)

Callback path for all providers: `/auth/callback` (e.g. `https://your-domain.com/auth/callback`).

| Variable | Provider | Required | Description |
| --- | --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Google | For Google Sign-In | Google OAuth 2.0 Client ID |
| `GOOGLE_CLIENT_SECRET` | Google | For Google Sign-In | Google OAuth 2.0 Client Secret |
| `MICROSOFT_CLIENT_ID` | Microsoft | For Microsoft Sign-In | Microsoft Entra / Azure AD Client ID |
| `MICROSOFT_CLIENT_SECRET` | Microsoft | For Microsoft Sign-In | Microsoft Entra / Azure AD Client Secret |
| `GITHUB_CLIENT_ID` | GitHub | For GitHub Sign-In | GitHub OAuth App Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub | For GitHub Sign-In | GitHub OAuth App Client Secret |
| `APPLE_CLIENT_ID` | Apple | For Apple Sign-In | Apple Services ID |
| `APPLE_CLIENT_SECRET` | Apple | For Apple Sign-In | Apple Client Secret JWT / key |
| `FACEBOOK_CLIENT_ID` | Facebook | For Facebook Sign-In | Meta/Facebook App ID |
| `FACEBOOK_CLIENT_SECRET` | Facebook | For Facebook Sign-In | Meta/Facebook App Secret |
| `DISCORD_CLIENT_ID` | Discord | For Discord Sign-In | Discord Application Client ID |
| `DISCORD_CLIENT_SECRET` | Discord | For Discord Sign-In | Discord Application Client Secret |
| `TWITTER_CLIENT_ID` | X / Twitter | For X/Twitter Sign-In | X/Twitter OAuth 2.0 Client ID |
| `TWITTER_CLIENT_SECRET` | X / Twitter | For X/Twitter Sign-In | X/Twitter OAuth 2.0 Client Secret |
| `LINKEDIN_CLIENT_ID` | LinkedIn | For LinkedIn Sign-In | LinkedIn App Client ID |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn | For LinkedIn Sign-In | LinkedIn App Client Secret |
| `YAHOO_CLIENT_ID` | Yahoo | For Yahoo Sign-In | Yahoo OAuth Client ID |
| `YAHOO_CLIENT_SECRET` | Yahoo | For Yahoo Sign-In | Yahoo OAuth Client Secret |
| `SLACK_CLIENT_ID` | Slack | For Slack Sign-In | Slack App Client ID |
| `SLACK_CLIENT_SECRET` | Slack | For Slack Sign-In | Slack App Client Secret |

### Email — SMTP & Provider Presets (Optional)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SMTP_HOST` | For custom SMTP | — | SMTP server hostname (e.g. `smtp.example.com`) |
| `SMTP_PORT` | No | `587` | SMTP TCP port (`465` uses implicit TLS; `587` uses STARTTLS with automatic `465`/`587` fallback) |
| `SMTP_SECURE` | No | auto from port | `true` for implicit TLS (port `465`) or `false` for STARTTLS (port `587`) |
| `SMTP_USER` | For custom SMTP | — | SMTP authentication username |
| `SMTP_PASS` | For custom SMTP | — | SMTP authentication password / app password |
| `SMTP_FROM` | No | `SMTP_USER` | Sender email address (aliases: `EMAIL_FROM`, `MAIL_FROM_ADDRESS`, `MAIL_FROM`) |
| `SMTP_FROM_NAME` | No | `BRAND_NAME` | Sender display name (aliases: `EMAIL_FROM_NAME`, `MAIL_FROM_NAME`) |
| `EMAIL_REPLY_TO` | No | `CONTACT_EMAIL` | Reply-to email address (alias: `SMTP_REPLY_TO`) |
| `GMAIL_USER` | For Gmail preset | — | Gmail / Google Workspace address |
| `GMAIL_APP_PASSWORD` | For Gmail preset | — | 16-character Google App Password |
| `OUTLOOK_USER` | For Outlook preset | — | Outlook / Microsoft 365 email address |
| `OUTLOOK_PASSWORD` | For Outlook preset | — | Outlook password / app password |
| `YAHOO_EMAIL` | For Yahoo preset | — | Yahoo Mail address |
| `YAHOO_APP_PASSWORD` | For Yahoo preset | — | Yahoo App Password |
| `ZOHO_USER` | For Zoho preset | — | Zoho Mail email address |
| `ZOHO_PASSWORD` | For Zoho preset | — | Zoho Mail password / app password |
| `ICLOUD_USER` | For iCloud preset | — | iCloud Mail address |
| `ICLOUD_APP_PASSWORD` | For iCloud preset | — | iCloud app-specific password |
| `AWS_SES_SMTP_HOST` | For AWS SES SMTP | — | Regional SES SMTP endpoint (e.g. `email-smtp.us-east-1.amazonaws.com`) |
| `AWS_SES_SMTP_USER` | For AWS SES SMTP | — | SES SMTP IAM username |
| `AWS_SES_SMTP_PASS` | For AWS SES SMTP | — | SES SMTP IAM password |

### Email — REST API Providers (Optional)

| Variable | Provider | Required | Description |
| --- | --- | --- | --- |
| `RESEND_API_KEY` | Resend | For Resend | Resend API key |
| `SENDGRID_API_KEY` | SendGrid | For SendGrid | SendGrid API key |
| `MAILGUN_API_KEY` | Mailgun | For Mailgun | Mailgun private API key |
| `MAILGUN_DOMAIN` | Mailgun | For Mailgun | Verified Mailgun sending domain |
| `BREVO_API_KEY` | Brevo | For Brevo | Brevo (Sendinblue) v3 API key |
| `POSTMARK_SERVER_TOKEN` | Postmark | For Postmark | Postmark Server API token |
| `MAILJET_API_KEY` | Mailjet | For Mailjet | Mailjet API key (public) |
| `MAILJET_SECRET_KEY` | Mailjet | For Mailjet | Mailjet Secret key (private) |
| `OUTLOOK_GRAPH_CLIENT_ID` | Microsoft Graph | For Outlook Graph API | Azure App Registration Client ID |
| `OUTLOOK_GRAPH_CLIENT_SECRET` | Microsoft Graph | For Outlook Graph API | Azure App Registration Client Secret |
| `OUTLOOK_GRAPH_TENANT_ID` | Microsoft Graph | For Outlook Graph API | Azure Tenant ID |
| `OUTLOOK_GRAPH_SENDER` | Microsoft Graph | For Outlook Graph API | Licensed sender mailbox email address |

### Databases & Docker Profiles

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_CLIENT` | Optional | auto-detect | Set `mysql`, `mariadb`, `postgres`, `postgresql`, `sqlite`, or `json` to explicitly choose the preferred engine |
| `DB_HOST` | For env MySQL | `mysql` (in Compose) | MySQL/MariaDB hostname |
| `DB_PORT` | No | `3306` | MySQL/MariaDB TCP port |
| `DB_NAME` (or `DB_DATABASE`) | For MySQL | `yadvi_galaxy` | Database name (must exist before connecting) |
| `DB_USER` | For MySQL | `yadvi` | MySQL username |
| `DB_PASS` (or `DB_PASSWORD`) | For MySQL | — | MySQL password (never stored in JSON; used as fallback when a sync target leaves password blank) |
| `DB_SSL` | No | `false` | Set `true` to enforce TLS/SSL for MySQL connections |
| `DB_ROOT_PASS` | Only for `--profile mysql` / `all-db` | — | MariaDB root password on container init |
| `DB_HOST_PORT` | No | `3306` | Host port exposed for Compose MariaDB |
| `PG_HOST` | For env PostgreSQL | `postgres` (in Compose) | PostgreSQL hostname |
| `PG_PORT` | No | `5432` | PostgreSQL TCP port |
| `PG_DATABASE` (or `PG_NAME`) | For PostgreSQL | `yadvi_galaxy` | PostgreSQL database name |
| `PG_USER` | For PostgreSQL | `yadvi` | PostgreSQL username |
| `PG_PASSWORD` (or `PG_PASS`) | For PostgreSQL | — | PostgreSQL password (never stored in JSON; used as fallback when a sync target leaves password blank) |
| `PG_SSL` | No | `false` | Set `true` to enforce TLS/SSL for PostgreSQL connections |
| `PG_HOST_PORT` | No | `5432` | Host port exposed for Compose PostgreSQL |

> **Automatic `.env` Database Detection:** When `DB_HOST`, `DB_NAME` (or `DB_DATABASE`), and `DB_USER` are set in server `.env`, the server automatically registers and enables the MySQL/MariaDB target (`mysql-env`), displays **MYSQL / MARIADB** in the Database Hub, runs a non-blocking connection check + initial snapshot sync on startup, and shows live status (latency or exact failure error) inside **Admin → PHP / DB Download**. Local JSON files remain active alongside MySQL/PostgreSQL as a fast cache and automatic failover store. (Same automatic detection applies to `PG_*` variables for PostgreSQL.)

### Optional Courier Flags (PHP Export Bundle)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SHIPROCKET_EMAIL` | No | — | Marks Standard Courier API integration as configured in the exported PHP bundle |
| `SHIPPO_API_TOKEN` | No | — | Marks Express Priority courier API integration as configured in the exported PHP bundle |

---

## Multi-Database Sync & Required Fields

Open **Admin Panel → PHP / MySQL Export → Multi-Database Sync**.

### Supported Target Types

1. **MySQL / MariaDB**
   - Required: `Friendly Name`, `Host`, `Port` (default `3306`), `Database Name`, `Username`.
   - Password: Stored server-side only (never sent back to the browser; masked as `********` after saving). If blank, the server falls back to `DB_PASS` from `.env`.
   - Optional: `Require SSL/TLS` (keep **OFF** for local/Docker DBs without TLS).
   - Required SQL privileges: `CREATE`, `SELECT`, `INSERT`, `UPDATE` on the target database (table `admin_settings` is created automatically on sync).
2. **PostgreSQL**
   - Required: `Friendly Name`, `Host`, `Port` (default `5432`), `Database Name`, `Username`.
   - Password: Stored server-side only. Falls back to `PG_PASSWORD` from `.env` if blank.
   - Optional: `Require SSL/TLS`.
3. **Node.js Local Backup Store**
   - Required: `Friendly Name`, `Backup Folder` (safe subfolder inside `data/backups/`), `Formats` (`JSON`, `CSV`, `SQL`).

### Cross-Sync & Scheduler Options

- **Source Database:** Defaults to `Primary Node.js Store (Live)`. When selecting a MySQL/PostgreSQL target as the source, sync **TO** that database at least once first so the `admin_settings` snapshot row exists.
- **Avoid self-sync:** Do not run a single-target sync onto the same database selected as Source.
- **Default Interval:** Preset buttons (`5m`, `15m`, `30m`, `1h`, `6h`, `12h`, `24h`) or any value `1–1440` minutes.
- **Multiple Daily Sync Times:** Add up to 24 `HH:MM` (24-hour server clock) triggers.
- **Per-Target Override:** Each target can follow the global schedule or use a custom minute interval.
- **Restore Backup:** Restores `siteConfig` from `data/backups/latest_settings_backup.json`.

---

## Troubleshooting MySQL / Database Connection Errors

The **Test Connection** button now reports the exact error code, non-empty message (including Node 22 `AggregateError` sub-errors for `localhost` IPv6/IPv4), attempted target metadata (without password), and tailored fix hints.

| Error Code | Common Cause | How to Fix |
| --- | --- | --- |
| `ECONNREFUSED` | Wrong host (`localhost` inside Docker) or MySQL stopped | Inside Compose use `mysql`; for host-installed MySQL use `host.docker.internal`; verify MySQL listens on TCP port `3306` |
| `ER_ACCESS_DENIED_ERROR` | Wrong password or user only allowed from `'localhost'` | Check username/password (note if `.env` fallback was used). Grant remote/container access: `GRANT ALL PRIVILEGES ON \`yadvi_galaxy\`.* TO 'yadvi'@'%'; FLUSH PRIVILEGES;` |
| `ER_BAD_DB_ERROR` | Database does not exist yet | Create it first: `CREATE DATABASE \`yadvi_galaxy\` CHARACTER SET utf8mb4;` and optionally import `php-website/schema.sql` |
| `ER_NO_SUCH_TABLE` | Chosen source DB has never been synced to | Switch Source Database to `Primary Node.js Store (Live)` and sync TO the DB once first |
| `ENOTFOUND` / `EAI_AGAIN` | Typo in hostname or DNS unavailable | Check spelling or use IP / Compose service name (`mysql` or `postgres`) |
| `ETIMEDOUT` | Firewall or Remote MySQL allowlist blocking port `3306` | Allow inbound TCP `3306` and whitelist the app server IP in cPanel/DirectAdmin Remote MySQL |
| `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` | MySQL 8+/9+ using `sha256_password` or `caching_sha2_password` without TLS | Handled automatically: the server now tries opportunistic TLS first (encrypted) and falls back to `allowPublicKeyRetrieval: true` when the MySQL server does not support TLS. For maximum security, enable TLS on your MySQL server and set `DB_SSL=true`. |
| `ER_NOT_SUPPORTED_AUTH_MODE` | Incompatible MySQL password plugin | Use MariaDB 11 or switch user to a compatible password auth plugin |
| SSL / TLS errors | SSL enabled on non-TLS local DB, or disabled on TLS-required cloud DB | Toggle **Require SSL/TLS** in the target form (or `DB_SSL` / `PG_SSL` in `.env`) |

### Compose `DB_HOST` override note

In `compose.yml`, `DB_HOST: ${DB_HOST:-mysql}` ensures `--profile mysql` works out of the box. If you specify an external MySQL host, place `DB_HOST=your-host` inside the `.env` file next to `compose.yml` (or set it in your deployment platform's environment variables) so Compose interpolates it properly.

---

## Security Notes

- Keep all secrets (`SESSION_SECRET`, `DB_PASS`, `PG_PASSWORD`, SMTP keys, OAuth secrets) in server-side `.env` or host environment variables — never commit `.env` or prefix secrets with `VITE_`.
- Saved database target passwords stay exclusively on the server and are never returned in API responses or error diagnostics.
- SQL sync operations use parameterized queries, and admin routes require authenticated administrator sessions.
- Mount `./data` and `./tmp_vault` as persistent volumes (or set `YADVI_DATA_DIR` / `YADVI_VAULT_DIR` outside the Git directory) so deployments never erase accounts, sessions, settings, or backups.

---

## Database Hub, 30-Day Rotating Backups, Restore & Auto-Failover

Open **Admin Panel → PHP / DB Download** to manage backups, cross-engine mirroring, and disaster recovery:

- **Auto-Backup & Safe Upgrade / Sync DB:** Creates a `pre_upgrade` safety backup before syncing all enabled targets—recommended before pulling GitHub updates or deploying upgrades.
- **30-Day Rotating Archive:** Automatic daily 24-hour snapshots are kept on a rolling 30-day cycle inside `/data/backups/`.
- **Whole-Store Export & Import (`.JSON` & `.CSV`):** Download or upload a full snapshot (user password hashes and secret reset tokens are excluded for security).
- **Granular Compare & Restore Wizard:**
  - Choose **Whole Database** or a **Single Table**.
  - Choose **Replace**, **Merge**, or **Add as New Query** (position: Start / Middle / End).
  - Previews diffs before writing and automatically saves a `pre_restore` safety backup first.
- **Auto-Failover & Recovery Sync:** Monitors active database health; if an external database goes down, traffic automatically falls back to the local store and resyncs when the repaired database returns.
- **Hosting Setup Guides & PHP Bundle:** Includes step-by-step `.env` procedures for cPanel, DirectAdmin, CWP7, aaPanel, Docker Compose, Plesk/VPS, and Railway/Render/Coolify, plus downloadable Complete ZIP and Illustrated Manual PDF.

---

## Monetization, Multi-Currency, Ads.txt & Admin Notes

- **Default Currency Switching & Automatic Price Conversion:**
  - Change the default currency **only** in **Admin → E-commerce → Currencies** by clicking **Set Default** (the currency code and symbol fields in the Rules tab are read-only to prevent drift).
  - The confirmation modal previews real conversions from your store's first paid plan and first product, converts all subscription plans, shop products, compare prices, per-product subscription overrides, and one-time unlock prices when confirmed, and syncs the storefront/top bar immediately.
  - Supports daily live FX rate sync (ExchangeRate-API Open Access with jsDelivr fallback) plus manual per-currency activation/deactivation and rate overrides.
- **E-Commerce & Download Gate:** Supports free daily/weekly/monthly download quotas (1–5+), low-size/KB downloads vs. HD/high-compression paid unlocks, subscription plans, **per-product subscription overrides**, and an isolated **Admin Customer Order Sandbox**.
- **Google AdSense (`ads.txt`):** Manage and verify your publisher entry under **Admin → Ads.txt** so Google AdSense and other ad networks can validate `/ads.txt`.
- **Storefront Bar, Translator & Popup Builder:** Top bar with welcome/offer text, Google Translate switcher, sign-in, cart button, and currency switcher; popup builder with editor options and 200 styles.
- **Admin Refresh Control:** Manual refresh plus optional 1-hour auto-refresh toggle (ON/OFF) to prevent continuous re-fetching.
- **Legal Pages:** Includes India & GDPR-aware Privacy Policy, Terms & Conditions, **no-refund policy**, **30-day file auto-deletion** (no recovery once deleted), and copyright/piracy takedown rights upon complaint.

---

## Syncing Updates to GitHub

1. Commit all source files (including `README.md`, `.gitignore`, `.dockerignore`, and `src/data/`). Never commit `.env` or `/data/`.
2. Use the GitHub panel in AI Studio to push/sync changes, then pull on your server and run `Auto-Backup & Safe Upgrade / Sync DB` if upgrading an existing deployment.

