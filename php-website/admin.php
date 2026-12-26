<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$msg = '';
$err = '';
$tab = (string)($_GET['tab'] ?? 'dashboard');
$isAdmin = (($_SESSION['user']['role'] ?? '') === 'admin');

if (isset($_GET['logout'])) {
    unset($_SESSION['user']);
    header('Location: admin.php');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verifyCsrf($_POST['_csrf'] ?? null)) {
        $err = 'Invalid CSRF token.';
    } else {
        $action = (string)($_POST['action'] ?? '');
        try {
            $db = getDb();
            if ($action === 'admin_login') {
                $email = strtolower(trim((string)($_POST['email'] ?? '')));
                $pass = (string)($_POST['password'] ?? '');
                $stmt = $db->prepare('SELECT * FROM customers WHERE email = ? AND role = ? LIMIT 1');
                $stmt->execute([$email, 'admin']);
                $u = $stmt->fetch();
                if ($u && password_verify($pass, (string)$u['password_hash'])) {
                    session_regenerate_id(true);
                    $_SESSION['user'] = ['id' => $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'role' => 'admin'];
                    $isAdmin = true;
                } else {
                    $err = 'Invalid admin email or password.';
                }
            } elseif ($action === 'bootstrap_admin') {
                $count = (int)$db->query("SELECT COUNT(*) FROM customers WHERE role = 'admin'")->fetchColumn();
                if ($count > 0) {
                    $err = 'An admin already exists.';
                } else {
                    $name = trim((string)($_POST['name'] ?? 'Admin'));
                    $email = strtolower(trim((string)($_POST['email'] ?? '')));
                    $pass = (string)($_POST['password'] ?? '');
                    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) {
                        $err = 'Provide valid email and 8+ character password.';
                    } else {
                        $id = uuidV4();
                        $db->prepare('INSERT INTO customers (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')->execute([$id, $name, $email, password_hash($pass, PASSWORD_DEFAULT), 'admin']);
                        $_SESSION['user'] = ['id' => $id, 'name' => $name, 'email' => $email, 'role' => 'admin'];
                        $isAdmin = true;
                        $msg = 'Initial admin created!';
                    }
                }
            } elseif ($isAdmin && $action === 'save_product') {
                $title = trim((string)($_POST['title'] ?? ''));
                $cat = trim((string)($_POST['category'] ?? 'General'));
                $price = (float)($_POST['price'] ?? 0);
                $desc = trim((string)($_POST['description'] ?? ''));
                $img = trim((string)($_POST['image_url'] ?? ''));
                $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $title), '-')) . '-' . substr(uuidV4(), 0, 4);
                $db->prepare('INSERT INTO products (id, slug, title, category, description, price, image_url, is_featured, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)')->execute([uuidV4(), $slug, $title, $cat, $desc, $price, $img]);
                $msg = 'Product saved.';
            } elseif ($isAdmin && $action === 'delete_product') {
                $db->prepare('DELETE FROM products WHERE id = ?')->execute([(string)($_POST['id'] ?? '')]);
                $msg = 'Product deleted.';
            } elseif ($isAdmin && $action === 'update_order') {
                $db->prepare('UPDATE orders SET order_status = ?, courier_name = ?, tracking_number = ? WHERE id = ?')->execute([
                    (string)($_POST['order_status'] ?? 'processing'),
                    trim((string)($_POST['courier_name'] ?? '')),
                    trim((string)($_POST['tracking_number'] ?? '')),
                    (string)($_POST['id'] ?? ''),
                ]);
                $msg = 'Order updated.';
            } elseif ($isAdmin && $action === 'save_shipping') {
                $db->prepare('INSERT INTO shipping_methods (id, name, carrier, rate, estimated_days, cod_allowed, is_active) VALUES (?, ?, ?, ?, ?, 1, 1)')->execute([
                    uuidV4(),
                    trim((string)($_POST['name'] ?? 'Standard')),
                    trim((string)($_POST['carrier'] ?? 'Standard')),
                    (float)($_POST['rate'] ?? 0),
                    trim((string)($_POST['estimated_days'] ?? '3-5 business days')),
                ]);
                $msg = 'Shipping method added.';
            } elseif ($isAdmin && $action === 'save_settings') {
                foreach (['brand_name', 'footer_tagline', 'contact_email', 'invoice_prefix', 'invoice_suffix', 'currency_symbol'] as $k) {
                    if (isset($_POST[$k])) {
                        $val = trim((string)$_POST[$k]);
                        $db->prepare('INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)')->execute([$k, $val]);
                    }
                }
                $msg = 'Settings saved.';
            }
        } catch (Throwable $e) {
            $err = 'Database error: ' . $e->getMessage();
        }
    }
}

$hasAdmin = true;
try {
    $hasAdmin = ((int)getDb()->query("SELECT COUNT(*) FROM customers WHERE role = 'admin'")->fetchColumn()) > 0;
} catch (Throwable $e) {
    $err = $err ?: 'Database not connected yet. Copy .env.example to .env and import database-dump.sql.';
}

siteHeader('Admin Dashboard');
if (!$isAdmin): ?>
  <div class="card" style="max-width:440px;margin:0 auto;">
    <h1 style="margin-top:0;"><?= $hasAdmin ? 'Admin Sign In' : 'First-Run Admin Setup' ?></h1>
    <?php if ($err): ?><div class="alert alert-err"><?= e($err) ?></div><?php endif; ?>
    <form method="post">
      <?= csrfField() ?>
      <input type="hidden" name="action" value="<?= $hasAdmin ? 'admin_login' : 'bootstrap_admin' ?>">
      <?php if (!$hasAdmin): ?><div class="form-group"><label>Admin Name</label><input type="text" name="name" required></div><?php endif; ?>
      <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
      <div class="form-group"><label>Password</label><input type="password" name="password" required <?= $hasAdmin ? '' : 'minlength="8"' ?>></div>
      <button type="submit" class="btn btn-primary" style="width:100%;"><?= $hasAdmin ? 'Sign In' : 'Create Admin Account' ?></button>
    </form>
    <?php if ($hasAdmin): ?>
      <p class="muted" style="margin-top:12px;"><a href="account.php?mode=forgot" style="color:var(--primary);">Forgot password?</a></p>
    <?php endif; ?>
  </div>
<?php else: ?>
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
    <h1 style="margin:0;">PHP Admin Dashboard</h1>
    <div class="btn-row">
      <a href="admin.php?tab=dashboard" class="btn <?= $tab === 'dashboard' ? 'btn-primary' : 'btn-outline' ?>">Dashboard</a>
      <a href="admin.php?tab=products" class="btn <?= $tab === 'products' ? 'btn-primary' : 'btn-outline' ?>">Products</a>
      <a href="admin.php?tab=orders" class="btn <?= $tab === 'orders' ? 'btn-primary' : 'btn-outline' ?>">Orders</a>
      <a href="admin.php?tab=shipping" class="btn <?= $tab === 'shipping' ? 'btn-primary' : 'btn-outline' ?>">Shipping</a>
      <a href="admin.php?tab=settings" class="btn <?= $tab === 'settings' ? 'btn-primary' : 'btn-outline' ?>">Settings</a>
      <a href="admin.php?logout=1" class="btn btn-outline">Logout</a>
    </div>
  </div>
  <?php if ($msg): ?><div class="alert alert-ok"><?= e($msg) ?></div><?php endif; ?>
  <?php if ($err): ?><div class="alert alert-err"><?= e($err) ?></div><?php endif; ?>

  <?php if ($tab === 'products'):
    $products = getDb()->query('SELECT * FROM products ORDER BY created_at DESC')->fetchAll(); ?>
    <div class="grid grid-2">
      <form method="post" class="card">
        <?= csrfField() ?><input type="hidden" name="action" value="save_product">
        <h2 style="margin-top:0;">Add Product / Item</h2>
        <div class="form-group"><label>Title</label><input type="text" name="title" required></div>
        <div class="form-group"><label>Category</label><input type="text" name="category" value="Studio Tools"></div>
        <div class="form-group"><label>Price</label><input type="number" step="0.01" name="price" value="0.00"></div>
        <div class="form-group"><label>Image URL</label><input type="text" name="image_url" placeholder="uploads/sample.png"></div>
        <div class="form-group"><label>Description</label><textarea name="description" rows="3"></textarea></div>
        <button type="submit" class="btn btn-primary">Save Item</button>
      </form>
      <div class="card" style="overflow-x:auto;">
        <h2 style="margin-top:0;">Catalog (<?= count($products) ?>)</h2>
        <table>
          <thead><tr><th>Title</th><th>Price</th><th></th></tr></thead>
          <tbody>
            <?php foreach ($products as $p): ?>
              <tr>
                <td><?= e((string)$p['title']) ?></td>
                <td><?= e(formatMoney((float)$p['price'])) ?></td>
                <td>
                  <form method="post" style="margin:0;"><?= csrfField() ?><input type="hidden" name="action" value="delete_product"><input type="hidden" name="id" value="<?= e((string)$p['id']) ?>"><button class="btn btn-outline" style="padding:4px 8px;font-size:0.78rem;">Delete</button></form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  <?php elseif ($tab === 'orders'):
    $orders = getDb()->query('SELECT * FROM orders ORDER BY created_at DESC')->fetchAll(); ?>
    <div class="card" style="overflow-x:auto;">
      <h2 style="margin-top:0;">Orders (<?= count($orders) ?>)</h2>
      <table>
        <thead><tr><th>Order ID</th><th>Customer</th><th>Total</th><th>Status / Courier</th></tr></thead>
        <tbody>
          <?php foreach ($orders as $o): ?>
            <tr>
              <td><?= e((string)$o['order_number']) ?></td>
              <td><?= e((string)$o['customer_name']) ?><br><span class="muted"><?= e((string)$o['customer_email']) ?></span></td>
              <td><?= e(formatMoney((float)$o['total'])) ?></td>
              <td>
                <form method="post" style="display:flex;gap:6px;flex-wrap:wrap;margin:0;">
                  <?= csrfField() ?><input type="hidden" name="action" value="update_order"><input type="hidden" name="id" value="<?= e((string)$o['id']) ?>">
                  <select name="order_status" style="width:auto;">
                    <?php foreach (['processing','shipped','delivered','cancelled'] as $st): ?>
                      <option value="<?= $st ?>" <?= $o['order_status'] === $st ? 'selected' : '' ?>><?= $st ?></option>
                    <?php endforeach; ?>
                  </select>
                  <input type="text" name="courier_name" value="<?= e((string)($o['courier_name'] ?? '')) ?>" placeholder="Courier" style="width:120px;">
                  <input type="text" name="tracking_number" value="<?= e((string)($o['tracking_number'] ?? '')) ?>" placeholder="Tracking #" style="width:120px;">
                  <button class="btn btn-outline" style="padding:6px 10px;">Save</button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php elseif ($tab === 'shipping'):
    $methods = getDb()->query('SELECT * FROM shipping_methods ORDER BY rate ASC')->fetchAll(); ?>
    <div class="grid grid-2">
      <form method="post" class="card">
        <?= csrfField() ?><input type="hidden" name="action" value="save_shipping">
        <h2 style="margin-top:0;">Add Shipping Method</h2>
        <div class="form-group"><label>Name</label><input type="text" name="name" required></div>
        <div class="form-group"><label>Carrier</label><input type="text" name="carrier" value="Standard"></div>
        <div class="form-group"><label>Rate</label><input type="number" step="0.01" name="rate" value="0"></div>
        <div class="form-group"><label>Estimated Days</label><input type="text" name="estimated_days" value="3-5 business days"></div>
        <button type="submit" class="btn btn-primary">Add Method</button>
      </form>
      <div class="card">
        <h2 style="margin-top:0;">Active Methods</h2>
        <?php foreach ($methods as $m): ?>
          <p><strong><?= e((string)$m['name']) ?></strong> — <?= e(formatMoney((float)$m['rate'])) ?> (<?= e((string)$m['carrier']) ?>)</p>
        <?php endforeach; ?>
      </div>
    </div>
  <?php elseif ($tab === 'settings'): ?>
    <form method="post" class="card" style="max-width:600px;">
      <?= csrfField() ?><input type="hidden" name="action" value="save_settings">
      <h2 style="margin-top:0;">Site &amp; Invoice Settings</h2>
      <div class="form-group"><label>Brand Name</label><input type="text" name="brand_name" value="<?= e(getSetting('brand_name', 'Yadvi Galaxy')) ?>"></div>
      <div class="form-group"><label>Footer Tagline</label><input type="text" name="footer_tagline" value="<?= e(getSetting('footer_tagline', '')) ?>"></div>
      <div class="form-group"><label>Contact Email</label><input type="email" name="contact_email" value="<?= e(getSetting('contact_email', '')) ?>"></div>
      <div class="form-group"><label>Currency Symbol</label><input type="text" name="currency_symbol" value="<?= e(getSetting('currency_symbol', '$')) ?>"></div>
      <div class="form-group"><label>Invoice Prefix</label><input type="text" name="invoice_prefix" value="<?= e(getSetting('invoice_prefix', 'YG-')) ?>"></div>
      <div class="form-group"><label>Invoice Suffix</label><input type="text" name="invoice_suffix" value="<?= e(getSetting('invoice_suffix', '')) ?>"></div>
      <button type="submit" class="btn btn-primary">Save Settings</button>
    </form>
  <?php else:
    $db = getDb();
    $pCount = (int)$db->query('SELECT COUNT(*) FROM products')->fetchColumn();
    $oCount = (int)$db->query('SELECT COUNT(*) FROM orders')->fetchColumn();
    $cCount = (int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn();
    $iCount = (int)$db->query('SELECT COUNT(*) FROM inquiries')->fetchColumn(); ?>
    <div class="grid grid-3">
      <div class="card"><div class="muted">Products</div><div style="font-size:2rem;font-weight:800;"><?= $pCount ?></div></div>
      <div class="card"><div class="muted">Orders</div><div style="font-size:2rem;font-weight:800;"><?= $oCount ?></div></div>
      <div class="card"><div class="muted">Customers</div><div style="font-size:2rem;font-weight:800;"><?= $cCount ?></div></div>
      <div class="card"><div class="muted">Inquiries</div><div style="font-size:2rem;font-weight:800;"><?= $iCount ?></div></div>
    </div>
  <?php endif; ?>
<?php endif; siteFooter(); ?>
