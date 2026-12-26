<?php
declare(strict_types=1);

/**
 * Yadvi Galaxy — Standalone PHP 8+ Core Configuration & Security Helpers
 * Compatible with cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Hostinger, Docker & XAMPP.
 * Zero secrets are hardcoded — all sensitive values load from server-side .env.
 */

if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'secure' => $isHttps,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/**
 * Lightweight .env loader (no Composer dependency required)
 */
function loadEnvFile(string $path): void {
    if (!is_readable($path)) {
        return;
    }
    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!$lines) return;
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) continue;
        $pos = strpos($trimmed, '=');
        if ($pos === false) continue;
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));
        if ((str_starts_with($val, '"') && str_ends_with($val, '"')) ||
            (str_starts_with($val, "'") && str_ends_with($val, "'"))) {
            $val = substr($val, 1, -1);
        }
        if ($key !== '' && getenv($key) === false) {
            putenv("$key=$val");
            $_ENV[$key] = $val;
        }
    }
}

loadEnvFile(__DIR__ . '/.env');

function envVal(string $key, string $default = ''): string {
    $v = $_ENV[$key] ?? getenv($key);
    return ($v !== false && $v !== null && $v !== '') ? (string)$v : $default;
}

/**
 * PDO MySQL Connection (singleton)
 */
function getDb(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $host = envVal('DB_HOST', '127.0.0.1');
    $port = envVal('DB_PORT', '3306');
    $name = envVal('DB_NAME', 'yadvi_galaxy');
    $user = envVal('DB_USER', '');
    $pass = envVal('DB_PASS', '');
    $ssl  = strtolower(envVal('DB_SSL', 'false')) === 'true';

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name);
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    if ($ssl && defined('PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT')) {
        $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = false;
    }
    $pdo = new PDO($dsn, $user, $pass, $options);
    return $pdo;
}

function e(?string $value): string {
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrfToken(): string {
    if (empty($_SESSION['_csrf_token'])) {
        $_SESSION['_csrf_token'] = bin2hex(random_bytes(32));
    }
    return (string)$_SESSION['_csrf_token'];
}

function verifyCsrf(?string $token): bool {
    if (empty($_SESSION['_csrf_token']) || empty($token)) return false;
    return hash_equals((string)$_SESSION['_csrf_token'], (string)$token);
}

function csrfField(): string {
    return '<input type="hidden" name="_csrf" value="' . e(csrfToken()) . '">';
}

function uuidV4(): string {
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function formatMoney(float $amount): string {
    $symbol = getSetting('currency_symbol', envVal('APP_CURRENCY_SYMBOL', '$'));
    return $symbol . number_format($amount, 2);
}

function getSetting(string $key, string $default = ''): string {
    static $cache = null;
    if ($cache === null) {
        $cache = [];
        try {
            $rows = getDb()->query('SELECT setting_key, setting_value FROM admin_settings')->fetchAll();
            foreach ($rows as $row) {
                $cache[$row['setting_key']] = (string)($row['setting_value'] ?? '');
            }
        } catch (Throwable $e) {
            // Fallback to defaults if DB is not yet initialized
        }
    }
    return $cache[$key] ?? $default;
}

function getCmsSection(string $sectionKey, array $fallback = []): array {
    try {
        $stmt = getDb()->prepare('SELECT title, subtitle, content_json FROM homepage_cms WHERE section_key = ? AND is_active = 1 LIMIT 1');
        $stmt->execute([$sectionKey]);
        $row = $stmt->fetch();
        if ($row) {
            $decoded = json_decode((string)$row['content_json'], true);
            return array_merge($fallback, [
                'title' => $row['title'] ?? ($fallback['title'] ?? ''),
                'subtitle' => $row['subtitle'] ?? ($fallback['subtitle'] ?? ''),
            ], is_array($decoded) ? $decoded : []);
        }
    } catch (Throwable $e) {
        // Ignore if table not imported yet
    }
    return $fallback;
}

function getShippingMethods(): array {
    try {
        return getDb()->query('SELECT * FROM shipping_methods WHERE is_active = 1 ORDER BY rate ASC')->fetchAll();
    } catch (Throwable $e) {
        return [];
    }
}

function formatOrderNumber(int $seq): string {
    $prefix = getSetting('invoice_prefix', envVal('INVOICE_PREFIX', 'YG-'));
    $suffix = getSetting('invoice_suffix', envVal('INVOICE_SUFFIX', ''));
    return $prefix . str_pad((string)$seq, 5, '0', STR_PAD_LEFT) . $suffix;
}

function sendAppEmail(string $to, string $subject, string $htmlBody): bool {
    $from = envVal('MAIL_FROM', 'no-reply@localhost');
    $fromName = envVal('MAIL_FROM_NAME', getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy')));
    $headers = [
        'MIME-Version: 1.0',
        'Content-type: text/html; charset=UTF-8',
        sprintf('From: %s <%s>', $fromName, $from),
    ];
    return @mail($to, $subject, $htmlBody, implode("\r\n", $headers));
}

function siteHeader(string $pageTitle = ''): void {
    $brand = getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy'));
    $fullTitle = $pageTitle ? "$pageTitle — $brand" : $brand;
    $cartCount = array_sum(array_map('intval', $_SESSION['cart'] ?? []));
    ?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title><?= e($fullTitle) ?></title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
<header class="site-header">
  <div class="container header-inner">
    <a href="index.php" class="brand"><?= e($brand) ?></a>
    <nav class="nav">
      <a href="index.php">Home</a>
      <a href="category.php">Catalog</a>
      <a href="track.php">Track Order</a>
      <a href="about.php">About</a>
      <a href="contact.php">Contact</a>
      <a href="account.php">Account</a>
      <a href="cart.php" class="nav-cta">Cart (<?= (int)$cartCount ?>)</a>
      <a href="admin.php" class="nav-muted">Admin</a>
    </nav>
  </div>
</header>
<main class="container main-content">
    <?php
}

function siteFooter(): void {
    $brand = getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy'));
    $tagline = getSetting('footer_tagline', 'Fast document tools, templates & cloud-ready studio utilities.');
    $email = getSetting('contact_email', envVal('MAIL_FROM', ''));
    ?>
</main>
<footer class="site-footer">
  <div class="container footer-inner">
    <div>
      <strong><?= e($brand) ?></strong>
      <p class="muted"><?= e($tagline) ?></p>
      <?php if ($email): ?><p class="muted"><?= e($email) ?></p><?php endif; ?>
    </div>
    <div class="footer-links">
      <a href="about.php">About</a>
      <a href="contact.php">Contact</a>
      <a href="policies.php?tab=privacy">Privacy</a>
      <a href="policies.php?tab=terms">Terms</a>
      <a href="policies.php?tab=shipping">Shipping &amp; Returns</a>
      <a href="admin.php">Admin</a>
    </div>
  </div>
  <div class="container footer-copy">&copy; <?= date('Y') ?> <?= e($brand) ?>. All rights reserved.</div>
</footer>
</body>
</html>
    <?php
}
