<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$msg = '';
$err = '';
$orderCreated = null;
$cart = $_SESSION['cart'] ?? [];
$shippingMethods = getShippingMethods();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verifyCsrf($_POST['_csrf'] ?? null)) {
        $err = 'Invalid session token. Refresh and try again.';
    } elseif (($_POST['action'] ?? '') === 'clear') {
        $_SESSION['cart'] = [];
        $cart = [];
    } elseif (($_POST['action'] ?? '') === 'remove') {
        $rid = (string)($_POST['product_id'] ?? '');
        unset($_SESSION['cart'][$rid]);
        $cart = $_SESSION['cart'] ?? [];
    } elseif (($_POST['action'] ?? '') === 'checkout' && !empty($cart)) {
        $name = trim((string)($_POST['name'] ?? ''));
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        $phone = trim((string)($_POST['phone'] ?? ''));
        $address = trim((string)($_POST['address'] ?? ''));
        $paymentMethod = in_array($_POST['payment_method'] ?? 'cod', ['cod', 'prepaid_stripe', 'prepaid_razorpay', 'prepaid_paypal'], true)
            ? (string)$_POST['payment_method']
            : 'cod';
        $shippingId = (string)($_POST['shipping_method'] ?? '');

        if (!$name || !$email || !$address) {
            $err = 'Please fill in your name, valid email, and shipping address.';
        } else {
            try {
                $db = getDb();
                $ids = array_keys($cart);
                $placeholders = implode(',', array_fill(0, count($ids), '?'));
                $stmt = $db->prepare("SELECT * FROM products WHERE id IN ($placeholders)");
                $stmt->execute($ids);
                $rows = $stmt->fetchAll();

                $items = [];
                $subtotal = 0.0;
                foreach ($rows as $row) {
                    $qty = max(1, (int)($cart[$row['id']] ?? 1));
                    $line = (float)$row['price'] * $qty;
                    $subtotal += $line;
                    $items[] = [
                        'id' => $row['id'],
                        'title' => $row['title'],
                        'price' => (float)$row['price'],
                        'qty' => $qty,
                    ];
                }

                $shippingCost = 0.0;
                $carrier = 'Standard';
                foreach ($shippingMethods as $sm) {
                    if ($sm['id'] === $shippingId) {
                        $shippingCost = ($sm['free_over'] !== null && $subtotal >= (float)$sm['free_over']) ? 0.0 : (float)$sm['rate'];
                        $carrier = (string)$sm['carrier'];
                        break;
                    }
                }

                $seq = (int)$db->query('SELECT COUNT(*) FROM orders')->fetchColumn() + 1;
                $orderNo = formatOrderNumber($seq);
                $total = $subtotal + $shippingCost;

                $ins = $db->prepare('INSERT INTO orders (id, order_number, customer_id, customer_name, customer_email, customer_phone, shipping_address, items_json, subtotal, shipping_cost, total, payment_method, payment_status, order_status, courier_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
                $ins->execute([
                    uuidV4(),
                    $orderNo,
                    $_SESSION['user']['id'] ?? null,
                    $name,
                    strtolower((string)$email),
                    $phone,
                    $address,
                    json_encode($items),
                    $subtotal,
                    $shippingCost,
                    $total,
                    $paymentMethod,
                    $paymentMethod === 'cod' ? 'cod_pending' : 'awaiting_payment',
                    'processing',
                    $carrier,
                ]);

                $_SESSION['cart'] = [];
                $cart = [];
                $orderCreated = $orderNo;
                $msg = "Order $orderNo placed successfully!";
            } catch (Throwable $e) {
                $err = 'Could not complete order. Confirm your MySQL database is connected.';
            }
        }
    }
}

$cartItems = [];
$subtotal = 0.0;
if (!empty($cart)) {
    try {
        $ids = array_keys($cart);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $stmt = getDb()->prepare("SELECT * FROM products WHERE id IN ($ph)");
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $row) {
            $qty = max(1, (int)($cart[$row['id']] ?? 1));
            $cartItems[] = ['row' => $row, 'qty' => $qty, 'line' => (float)$row['price'] * $qty];
            $subtotal += (float)$row['price'] * $qty;
        }
    } catch (Throwable $e) {
        $cartItems = [];
    }
}

siteHeader('Cart & Checkout');
?>
<h1>Cart &amp; Checkout</h1>
<?php if ($msg): ?><div class="alert alert-ok"><?= e($msg) ?> <?php if ($orderCreated): ?><a href="track.php?order=<?= urlencode($orderCreated) ?>" style="font-weight:700;text-decoration:underline;">Track Order</a><?php endif; ?></div><?php endif; ?>
<?php if ($err): ?><div class="alert alert-err"><?= e($err) ?></div><?php endif; ?>

<?php if (empty($cartItems)): ?>
  <div class="card"><p class="muted" style="margin:0;">Your cart is empty. <a href="category.php" style="color:var(--primary);font-weight:600;">Browse catalog</a>.</p></div>
<?php else: ?>
  <div class="grid grid-2">
    <div class="card">
      <h2 style="margin-top:0;">Items</h2>
      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Total</th><th></th></tr></thead>
        <tbody>
          <?php foreach ($cartItems as $ci): ?>
            <tr>
              <td><?= e((string)$ci['row']['title']) ?></td>
              <td><?= (int)$ci['qty'] ?></td>
              <td><?= e(formatMoney($ci['line'])) ?></td>
              <td>
                <form method="post" style="margin:0;">
                  <?= csrfField() ?>
                  <input type="hidden" name="action" value="remove">
                  <input type="hidden" name="product_id" value="<?= e((string)$ci['row']['id']) ?>">
                  <button type="submit" class="btn btn-outline" style="padding:4px 9px;font-size:0.78rem;">Remove</button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
      <p style="text-align:right;font-weight:800;">Subtotal: <?= e(formatMoney($subtotal)) ?></p>
    </div>

    <form method="post" class="card">
      <?= csrfField() ?>
      <input type="hidden" name="action" value="checkout">
      <h2 style="margin-top:0;">Delivery &amp; Payment</h2>
      <div class="form-group"><label>Full Name</label><input type="text" name="name" required></div>
      <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
      <div class="form-group"><label>Phone</label><input type="text" name="phone"></div>
      <div class="form-group"><label>Shipping Address</label><textarea name="address" rows="3" required></textarea></div>
      <?php if (!empty($shippingMethods)): ?>
      <div class="form-group">
        <label>Shipping Method</label>
        <select name="shipping_method">
          <?php foreach ($shippingMethods as $sm): ?>
            <option value="<?= e((string)$sm['id']) ?>"><?= e((string)$sm['name']) ?> — <?= e(formatMoney((float)$sm['rate'])) ?> (<?= e((string)$sm['estimated_days']) ?>)</option>
          <?php endforeach; ?>
        </select>
      </div>
      <?php endif; ?>
      <div class="form-group">
        <label>Payment Option</label>
        <select name="payment_method">
          <option value="cod">Cash on Delivery (COD)</option>
          <option value="prepaid_stripe">Prepaid — Stripe (configured via .env)</option>
          <option value="prepaid_razorpay">Prepaid — Razorpay (configured via .env)</option>
          <option value="prepaid_paypal">Prepaid — PayPal (configured via .env)</option>
        </select>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%;">Place Order</button>
    </form>
  </div>
<?php endif; siteFooter(); ?>
