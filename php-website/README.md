# Yadvi Galaxy — Standalone PHP 8+ & MySQL Deployment Guide

This bundle runs cleanly on any shared hosting panel supporting **PHP 8.0+ with PDO MySQL** and **MySQL 5.7+ / MariaDB 10.3+**, plus GitHub Actions FTP auto-sync.

## Quick Setup (All Panels)
1. **Create a MySQL database & user** in your hosting panel and note `DB_HOST`, `DB_NAME`, `DB_USER`, and `DB_PASS`.
2. **Import `database-dump.sql`** (or `schema.sql` for a blank install) using **phpMyAdmin** or Adminer.
3. **Upload & extract** this bundle inside your web root:
   - **cPanel / Hostinger / CWP7:** `public_html/`
   - **DirectAdmin:** `domains/yourdomain.com/public_html/`
   - **CloudPanel / aaPanel:** `/home/<site>/htdocs/yourdomain.com/` or `/www/wwwroot/yourdomain.com/`
   - **XAMPP:** `C:\xampp\htdocs\yadvi-galaxy\`
4. **Copy `.env.example` to `.env`** and fill in your real database, SMTP, payment, and shipping keys. Keep `.env` private (the included `.htaccess` blocks HTTP access on Apache/LiteSpeed).
5. **Open the site:**
   - Homepage: `https://yourdomain.com/index.php`
   - Admin Dashboard: `https://yourdomain.com/admin.php`

## Hosting Panel Notes
- **cPanel:** Use *MySQL Database Wizard* → *phpMyAdmin* → *File Manager* (extract ZIP in `public_html/`). For Node.js version instead of PHP, use *Setup Node.js App* (`server.ts` / `npm run build` + `npm start`).
- **DirectAdmin:** Use *MySQL Management* → *phpMyAdmin* → *File Manager*. Add GitHub Secrets (`FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`) to use `.github/workflows/sync-to-directadmin.yml` automatically on every push to `main`.
- **CWP7 (CentOS Web Panel):** Use *SQL Services → MySQL Manager* and upload to `/home/<user>/public_html/`.
- **CloudPanel:** Create a PHP site, configure Nginx to deny `/.env` and `/backups/`, import SQL via phpMyAdmin, and upload to `htdocs/yourdomain.com/`.
- **aaPanel:** Create a PHP website, add a MySQL database, extract inside `/www/wwwroot/yourdomain.com/`, and set PHP 8.1+.
- **Docker:** Mount this folder into `/var/www/html` using `php:8.2-apache` with `pdo_mysql` enabled, linked to a `mysql:8` or `mariadb:11` container.
- **XAMPP:** Start Apache & MySQL, create DB in `http://localhost/phpmyadmin`, import `database-dump.sql`, and visit `http://localhost/yadvi-galaxy/`.
