<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$tab = (string)($_GET['tab'] ?? 'privacy');
$brand = getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy'));

siteHeader('Policies');
?>
<div class="btn-row" style="margin-bottom:20px;">
  <a href="policies.php?tab=privacy" class="btn <?= $tab === 'privacy' ? 'btn-primary' : 'btn-outline' ?>">Privacy Policy</a>
  <a href="policies.php?tab=terms" class="btn <?= $tab === 'terms' ? 'btn-primary' : 'btn-outline' ?>">Terms of Service</a>
  <a href="policies.php?tab=shipping" class="btn <?= $tab === 'shipping' ? 'btn-primary' : 'btn-outline' ?>">Shipping &amp; Returns</a>
</div>

<article class="card">
  <?php if ($tab === 'terms'): ?>
    <h1 style="margin-top:0;">Terms of Service</h1>
    <p>By using <?= e($brand) ?>, you agree to provide accurate account and order details and to use the services lawfully.</p>
  <?php elseif ($tab === 'shipping'): ?>
    <h1 style="margin-top:0;">Shipping &amp; Return Policy</h1>
    <p>Orders are processed within 1–2 business days. Digital assets are delivered immediately after confirmation; physical items follow your selected courier timeline.</p>
  <?php else: ?>
    <h1 style="margin-top:0;">Privacy Policy</h1>
    <p><?= e($brand) ?> stores only the account and order records required to deliver your services. Passwords are encrypted with PHP <code>password_hash</code>, and temporary uploaded files follow a Wallet auto-delete retention policy.</p>
  <?php endif; ?>
</article>
<?php siteFooter(); ?>
