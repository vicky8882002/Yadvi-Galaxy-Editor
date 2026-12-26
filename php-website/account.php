<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$msg = '';
$err = '';
$mode = (string)($_GET['mode'] ?? 'login');

if (isset($_GET['logout'])) {
    unset($_SESSION['user']);
    header('Location: account.php');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verifyCsrf($_POST['_csrf'] ?? null)) {
        $err = 'Invalid session token.';
    } else {
        $action = (string)($_POST['action'] ?? '');
        try {
            $db = getDb();
            if ($action === 'login') {
                $email = strtolower(trim((string)($_POST['email'] ?? '')));
                $pass = (string)($_POST['password'] ?? '');
                $stmt = $db->prepare('SELECT * FROM customers WHERE email = ? LIMIT 1');
                $stmt->execute([$email]);
                $u = $stmt->fetch();
                if ($u && password_verify($pass, (string)$u['password_hash'])) {
                    session_regenerate_id(true);
                    $_SESSION['user'] = ['id' => $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'role' => $u['role']];
                    $msg = 'Welcome back, ' . $u['name'] . '!';
                } else {
                    $err = 'Invalid email or password.';
                }
            } elseif ($action === 'register') {
                $name = trim((string)($_POST['name'] ?? ''));
                $email = strtolower(trim((string)($_POST['email'] ?? '')));
                $pass = (string)($_POST['password'] ?? '');
                if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 8) {
                    $err = 'Enter your name, a valid email, and a password of at least 8 characters.';
                } else {
                    $id = uuidV4();
                    $stmt = $db->prepare('INSERT INTO customers (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)');
                    $stmt->execute([$id, $name, $email, password_hash($pass, PASSWORD_DEFAULT), 'customer']);
                    $_SESSION['user'] = ['id' => $id, 'name' => $name, 'email' => $email, 'role' => 'customer'];
                    $msg = 'Account created!';
                }
            } elseif ($action === 'forgot') {
                $email = strtolower(trim((string)($_POST['email'] ?? '')));
                if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    $token = bin2hex(random_bytes(24));
                    $hash = hash('sha256', $token);
                    $exp = date('Y-m-d H:i:s', time() + 1800);
                    $db->prepare('UPDATE customers SET reset_token_hash = ?, reset_expires_at = ? WHERE email = ?')->execute([$hash, $exp, $email]);
                    $link = rtrim(envVal('APP_URL', ''), '/') . '/account.php?mode=reset&token=' . urlencode($token);
                    sendAppEmail($email, 'Password Reset', '<p>Reset your password: <a href="' . e($link) . '">' . e($link) . '</a></p>');
                }
                $msg = 'If that email exists, a reset link has been sent.';
            } elseif ($action === 'reset') {
                $token = trim((string)($_POST['token'] ?? ''));
                $pass = (string)($_POST['password'] ?? '');
                if (strlen($pass) < 8 || !$token) {
                    $err = 'Provide a valid token and password (min 8 characters).';
                } else {
                    $hash = hash('sha256', $token);
                    $stmt = $db->prepare('SELECT id FROM customers WHERE reset_token_hash = ? AND reset_expires_at > NOW() LIMIT 1');
                    $stmt->execute([$hash]);
                    $u = $stmt->fetch();
                    if ($u) {
                        $db->prepare('UPDATE customers SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE id = ?')->execute([password_hash($pass, PASSWORD_DEFAULT), $u['id']]);
                        $msg = 'Password updated. You can now sign in.';
                        $mode = 'login';
                    } else {
                        $err = 'Reset link is invalid or expired.';
                    }
                }
            }
        } catch (Throwable $e) {
            $err = 'Could not complete request. Check database settings in .env.';
        }
    }
}

siteHeader('Account');
?>
<div class="card" style="max-width:460px;margin:0 auto;">
  <?php if (!empty($_SESSION['user'])): ?>
    <h1 style="margin-top:0;">My Account</h1>
    <p><strong><?= e((string)$_SESSION['user']['name']) ?></strong> (<?= e((string)$_SESSION['user']['email']) ?>)</p>
    <div class="btn-row">
      <?php if (($_SESSION['user']['role'] ?? '') === 'admin'): ?><a href="admin.php" class="btn btn-primary">Open Admin</a><?php endif; ?>
      <a href="track.php" class="btn btn-outline">Track Orders</a>
      <a href="account.php?logout=1" class="btn btn-outline">Sign Out</a>
    </div>
  <?php else: ?>
    <div class="btn-row" style="margin-bottom:16px;">
      <a href="account.php?mode=login" class="btn <?= $mode === 'login' ? 'btn-primary' : 'btn-outline' ?>">Sign In</a>
      <a href="account.php?mode=register" class="btn <?= $mode === 'register' ? 'btn-primary' : 'btn-outline' ?>">Sign Up</a>
      <a href="account.php?mode=forgot" class="btn <?= $mode === 'forgot' ? 'btn-primary' : 'btn-outline' ?>">Forgot</a>
    </div>
    <?php if ($msg): ?><div class="alert alert-ok"><?= e($msg) ?></div><?php endif; ?>
    <?php if ($err): ?><div class="alert alert-err"><?= e($err) ?></div><?php endif; ?>

    <?php if ($mode === 'register'): ?>
      <form method="post">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="register">
        <div class="form-group"><label>Full Name</label><input type="text" name="name" required></div>
        <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
        <div class="form-group"><label>Password (min 8 chars)</label><input type="password" name="password" minlength="8" required></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Create Account</button>
      </form>
    <?php elseif ($mode === 'forgot'): ?>
      <form method="post">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="forgot">
        <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Send Reset Link</button>
      </form>
    <?php elseif ($mode === 'reset'): ?>
      <form method="post">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="reset">
        <input type="hidden" name="token" value="<?= e((string)($_GET['token'] ?? '')) ?>">
        <div class="form-group"><label>New Password (min 8 chars)</label><input type="password" name="password" minlength="8" required></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Update Password</button>
      </form>
    <?php else: ?>
      <form method="post">
        <?= csrfField() ?>
        <input type="hidden" name="action" value="login">
        <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
        <div class="form-group"><label>Password</label><input type="password" name="password" required></div>
        <button type="submit" class="btn btn-primary" style="width:100%;">Sign In</button>
      </form>
    <?php endif; ?>
  <?php endif; ?>
</div>
<?php siteFooter(); ?>
