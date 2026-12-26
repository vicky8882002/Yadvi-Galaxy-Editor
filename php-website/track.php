<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$orderNo = trim((string)($_GET['order'] ?? $_POST['order_number'] ?? ''));
$contact = trim((string)($_POST['contact'] ?? ''));
$order = null;
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $orderNo !== '' && $contact !== '') {
    try {
        $stmt = getDb()->prepare('SELECT * FROM orders WHERE order_number = ? AND (customer_email = ? OR customer_phone = ?) LIMIT 1');
        $stmt->execute([$orderNo, strtolower($contact), $contact]);
        $order = $stmt->fetch() ?: null;
        if (!$order) $err = 'No matching order found. Verify your Order ID and email/phone.';
    } catch (Throwable $e) {
        $err = 'Database connection unavailable.';
    }
}

siteHeader('Track Order');
?>
<div class="card" style="max-width:600px;margin:0 auto;">
  <h1 style="margin-top:0;">Track Your Order</h1>
  <form method="post">
    <div class="form-group">
      <label>Order ID</label>
      <input type="text" name="order_number" required value="<?= e($orderNo) ?>" placeholder="YG-00001">
    </div>
    <div class="form-group">
      <label>Email or Phone Number</label>
      <input type="text" name="contact" required value="<?= e($contact) ?>" placeholder="you@example.com">
    </div>
    <button type="submit" class="btn btn-primary">Track Status</button>
  </form>

  <?php if ($err): ?><div class="alert alert-err" style="margin-top:16px;"><?= e($err) ?></div><?php endif; ?>

  <?php if ($order): ?>
    <div style="margin-top:20px;border-top:1px solid var(--border);padding-top:16px;">
      <p><strong>Order:</strong> <?= e((string)$order['order_number']) ?></p>
      <p><strong>Status:</strong> <span class="badge badge-primary"><?= e((string)$order['order_status']) ?></span></p>
      <p><strong>Payment:</strong> <?= e((string)$order['payment_status']) ?> (<?= e((string)$order['payment_method']) ?>)</p>
      <p><strong>Courier:</strong> <?= e((string)($order['courier_name'] ?? 'Standard')) ?></p>
      <?php if (!empty($order['tracking_number'])): ?><p><strong>Tracking #:</strong> <?= e((string)$order['tracking_number']) ?></p><?php endif; ?>
      <p><strong>Total:</strong> <?= e(formatMoney((float)$order['total'])) ?></p>
    </div>
  <?php endif; ?>
</div>
<?php siteFooter(); ?>
