<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$id = trim((string)($_GET['id'] ?? ''));
$product = null;
try {
    $stmt = getDb()->prepare('SELECT * FROM products WHERE id = ? OR slug = ? LIMIT 1');
    $stmt->execute([$id, $id]);
    $product = $stmt->fetch() ?: null;
} catch (Throwable $e) {
    $product = null;
}

$msg = '';
$pinMsg = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $product) {
    if (!verifyCsrf($_POST['_csrf'] ?? null)) {
        $msg = 'Invalid session token. Please refresh and try again.';
    } elseif (($_POST['action'] ?? '') === 'add_to_cart') {
        $qty = max(1, min(99, (int)($_POST['qty'] ?? 1)));
        $_SESSION['cart'][$product['id']] = ($_SESSION['cart'][$product['id']] ?? 0) + $qty;
        $msg = 'Added to cart.';
    } elseif (($_POST['action'] ?? '') === 'check_pin') {
        $pin = preg_replace('/[^0-9A-Za-z-]/', '', (string)($_POST['pin'] ?? ''));
        $pinMsg = strlen($pin) >= 4
            ? "Delivery available to $pin (estimated 3–5 business days)."
            : 'Please enter a valid postal / PIN code.';
    } elseif (($_POST['action'] ?? '') === 'stock_alert') {
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        if ($email) {
            try {
                $stmt = getDb()->prepare('INSERT IGNORE INTO subscribers (id, email, source) VALUES (?, ?, ?)');
                $stmt->execute([uuidV4(), strtolower($email), 'stock_alert:' . $product['id']]);
            } catch (Throwable $e) {
                // ignore
            }
            $msg = 'We will notify you when updates are available.';
        }
    }
}

siteHeader($product ? (string)$product['title'] : 'Product');
if (!$product): ?>
  <div class="card">
    <h1>Item not found</h1>
    <p class="muted">Return to the <a href="category.php" style="color:var(--primary);font-weight:600;">catalog</a>.</p>
  </div>
<?php else:
  $variants = json_decode((string)($product['variants_json'] ?? '[]'), true) ?: [];
  $gallery = json_decode((string)($product['gallery_json'] ?? '[]'), true) ?: [];
?>
  <?php if ($msg): ?><div class="alert alert-ok"><?= e($msg) ?></div><?php endif; ?>
  <div class="grid grid-2">
    <div class="card">
      <?php if (!empty($product['image_url'])): ?>
        <img src="<?= e((string)$product['image_url']) ?>" alt="<?= e((string)$product['title']) ?>" style="border-radius:12px;width:100%;">
      <?php else: ?>
        <div class="product-thumb" style="height:280px;border-radius:12px;"><?= e((string)$product['category']) ?></div>
      <?php endif; ?>
      <?php if (is_array($gallery) && !empty($gallery)): ?>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <?php foreach ($gallery as $gUrl): ?>
            <img src="<?= e((string)$gUrl) ?>" alt="" style="width:68px;height:68px;object-fit:cover;border-radius:8px;border:1px solid var(--border);">
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
    <div class="card">
      <span class="badge badge-primary"><?= e((string)$product['category']) ?></span>
      <h1 style="margin:10px 0 8px;font-size:1.8rem;"><?= e((string)$product['title']) ?></h1>
      <div class="price" style="font-size:1.4rem;margin-bottom:12px;"><?= e(formatMoney((float)$product['price'])) ?></div>
      <p class="muted"><?= nl2br(e((string)($product['description'] ?? ''))) ?></p>
      <p class="muted">Stock: <strong><?= (int)$product['stock'] > 0 ? (int)$product['stock'] . ' available' : 'Out of stock' ?></strong></p>

      <?php if (is_array($variants) && !empty($variants)): ?>
        <div style="margin-bottom:14px;">
          <div style="font-size:0.85rem;font-weight:600;margin-bottom:6px;">Options / Variants</div>
          <div class="btn-row">
            <?php foreach ($variants as $v): ?>
              <span class="badge"><?= e(is_array($v) ? (string)($v['label'] ?? $v['name'] ?? '') : (string)$v) ?></span>
            <?php endforeach; ?>
          </div>
        </div>
      <?php endif; ?>

      <form method="post" style="display:flex;gap:10px;align-items:center;margin-bottom:18px;">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="add_to_cart">
        <input type="number" name="qty" value="1" min="1" max="99" style="width:84px;">
        <button type="submit" class="btn btn-primary" style="flex:1;">Add to Cart</button>
      </form>

      <form method="post" style="border-top:1px solid var(--border);padding-top:14px;margin-bottom:14px;">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="check_pin">
        <label style="font-size:0.85rem;font-weight:600;display:block;margin-bottom:6px;">Check Delivery / PIN Code</label>
        <div style="display:flex;gap:8px;">
          <input type="text" name="pin" placeholder="Enter PIN / ZIP code">
          <button type="submit" class="btn btn-outline">Check</button>
        </div>
        <?php if ($pinMsg): ?><p class="muted" style="margin:6px 0 0;"><?= e($pinMsg) ?></p><?php endif; ?>
      </form>

      <?php if ((int)$product['stock'] <= 0): ?>
        <form method="post" style="border-top:1px solid var(--border);padding-top:14px;">
          <?= csrfField() ?>
          <input type="hidden" name="action" value="stock_alert">
          <label style="font-size:0.85rem;font-weight:600;display:block;margin-bottom:6px;">Notify me when back in stock</label>
          <div style="display:flex;gap:8px;">
            <input type="email" name="email" required placeholder="you@example.com">
            <button type="submit" class="btn btn-outline">Notify</button>
          </div>
        </form>
      <?php endif; ?>
    </div>
  </div>
<?php endif; siteFooter(); ?>
