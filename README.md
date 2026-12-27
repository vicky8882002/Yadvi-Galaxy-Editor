# Yadvi / FolioMint — Full-Stack Document, Image & CMS Suite

All-in-one Node.js + React/Vite platform featuring a PDF editor, Word studio, 72-format converter, background remover, image resizer, CMS pages & blog posts, drag-and-drop navigation menu builder, 7-day vault, optional PHP/MySQL export bundle, and multi-database sync (MySQL/MariaDB, PostgreSQL, and Node.js local JSON/CSV/SQL backups).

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

### Core & Persistence

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | HTTP server port |
| `HOST_PORT` | No | `3000` | Host port mapped to container port `3000` in `compose.yml` |
| `APP_URL` | Recommended | — | Public origin URL (used for OAuth callbacks and links) |
| `SESSION_SECRET` | Strongly recommended | random per boot | Min 16 characters. Enables HMAC-signed sessions that survive server restarts and Git redeploys without logging users out |
| `YADVI_DATA_DIR` | Recommended in Git deploys | `./data` | Persistent directory for users, sessions, site config, CMS, error logs, and `db_sync_config.json` |
| `YADVI_VAULT_DIR` | Recommended in Git deploys | `./tmp_vault` | Persistent directory for 7-day vault uploads |
| `ADMIN_EMAIL` | No | — | Optional env-based admin login email |
| `ADMIN_PASSCODE` | No | — | Optional env-based admin passcode |
| `GEMINI_API_KEY` | Optional | — | Server-side key for AI features (if enabled) |

### Databases & Docker Profiles

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DB_HOST` | For env MySQL | `mysql` (in Compose) | MySQL/MariaDB hostname |
| `DB_PORT` | No | `3306` | MySQL/MariaDB TCP port |
| `DB_NAME` | For MySQL | `yadvi_galaxy` | Database name (must exist before connecting) |
| `DB_USER` | For MySQL | `yadvi` | MySQL username |
| `DB_PASS` | For MySQL | — | MySQL password (used as fallback when a sync target leaves password blank) |
| `DB_ROOT_PASS` | Only for `--profile mysql` / `all-db` | — | MariaDB root password on container init |
| `DB_HOST_PORT` | No | `3306` | Host port exposed for Compose MariaDB |
| `PG_HOST` | For env PostgreSQL | `postgres` (in Compose) | PostgreSQL hostname |
| `PG_PORT` | No | `5432` | PostgreSQL TCP port |
| `PG_DATABASE` | For PostgreSQL | `yadvi_galaxy` | PostgreSQL database name |
| `PG_USER` | For PostgreSQL | `yadvi` | PostgreSQL username |
| `PG_PASSWORD` | For PostgreSQL | — | PostgreSQL password (used as fallback when a sync target leaves password blank) |
| `PG_HOST_PORT` | No | `5432` | Host port exposed for Compose PostgreSQL |

### OAuth & Email (Optional)

- **OAuth 2.0 callback path:** `/auth/callback`
  - Supported env pairs: `GOOGLE_CLIENT_ID`/`SECRET`, `MICROSOFT_CLIENT_ID`/`SECRET`, `GITHUB_CLIENT_ID`/`SECRET`, `APPLE_CLIENT_ID`/`SECRET`, `FACEBOOK_CLIENT_ID`/`SECRET`, `DISCORD_CLIENT_ID`/`SECRET`, `TWITTER_CLIENT_ID`/`SECRET`, `LINKEDIN_CLIENT_ID`/`SECRET`, `YAHOO_CLIENT_ID`/`SECRET`, `SLACK_CLIENT_ID`/`SECRET`.
- **SMTP:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, or provider-specific presets (`GMAIL_*`, `OUTLOOK_*`, `YAHOO_*`, `ZOHO_*`, `ICLOUD_*`, `AWS_SES_SMTP_*`).
- **REST Email APIs:** `RESEND_API_KEY`, `SENDGRID_API_KEY`, `MAILGUN_API_KEY`/`DOMAIN`, `BREVO_API_KEY`, `POSTMARK_SERVER_TOKEN`, `MAILJET_API_KEY`/`SECRET_KEY`, `OUTLOOK_GRAPH_*`.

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
| `ER_NOT_SUPPORTED_AUTH_MODE` | Incompatible MySQL password plugin | Use MariaDB 11 or switch user to a compatible password auth plugin |
| SSL / TLS errors | SSL enabled on non-TLS local DB, or disabled on TLS-required cloud DB | Toggle **Require SSL/TLS** in the target form |

### Compose `DB_HOST` override note

In `compose.yml`, `DB_HOST: ${DB_HOST:-mysql}` ensures `--profile mysql` works out of the box. If you specify an external MySQL host, place `DB_HOST=your-host` inside the `.env` file next to `compose.yml` (or set it in your deployment platform's environment variables) so Compose interpolates it properly.

---

## Security Notes

- Keep all secrets (`SESSION_SECRET`, `DB_PASS`, `PG_PASSWORD`, SMTP keys, OAuth secrets) in server-side `.env` or host environment variables — never commit `.env` or prefix secrets with `VITE_`.
- Saved database target passwords stay exclusively on the server and are never returned in API responses or error diagnostics.
- SQL sync operations use parameterized queries, and admin routes require authenticated administrator sessions.
- Mount `./data` and `./tmp_vault` as persistent volumes (or set `YADVI_DATA_DIR` / `YADVI_VAULT_DIR` outside the Git directory) so deployments never erase accounts, sessions, settings, or backups.
