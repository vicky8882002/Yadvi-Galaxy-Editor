<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$hero = getCmsSection('hero', [
    'badge' => 'Shared Hosting Ready',
    'title' => getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy')),
    'subtitle' => 'Fast document utilities, digital templates, and ready-to-deploy studio resources powered by PHP 8+ and MySQL.',
    'primary_cta' => 'Browse Catalog',
    'secondary_cta' => 'Track Order',
]);

$featured = [];
try {
    $stmt = getDb()->query('SELECT * FROM products WHERE is_active = 1 ORDER BY is_featured DESC, created_at DESC LIMIT 9');
    $featured = $stmt->fetchAll();
} catch (Throwable $e) {
    $featured = [];
}

$categories = [];
try {
    $categories = getDb()->query('SELECT DISTINCT category FROM products WHERE is_active = 1 ORDER BY category ASC')->fetchAll(PDO::FETCH_COLUMN);
} catch (Throwable $e) {
    $categories = [];
}

siteHeader('Home');
?>
<section class="hero">
  <span class="hero-badge"><?= e((string)($hero['badge'] ?? 'Yadvi Galaxy')) ?></span>
  <h1><?= e((string)($hero['title'] ?? 'Yadvi Galaxy')) ?></h1>
  <p><?= e((string)($hero['subtitle'] ?? '')) ?></p>
  <div class="btn-row">
    <a href="category.php" class="btn btn-primary"><?= e((string)($hero['primary_cta'] ?? 'Browse Catalog')) ?></a>
    <a href="track.php" class="btn btn-outline"><?= e((string)($hero['secondary_cta'] ?? 'Track Order')) ?></a>
  </div>
</section>

<?php if (!empty($categories)): ?>
<section style="margin-bottom: 28px;">
  <h2 style="font-size:1.25rem;margin:0 0 12px;">Categories</h2>
  <div class="btn-row">
    <a href="category.php" class="badge badge-primary">All</a>
    <?php foreach ($categories as $cat): ?>
      <a href="category.php?cat=<?= urlencode((string)$cat) ?>" class="badge"><?= e((string)$cat) ?></a>
    <?php endforeach; ?>
  </div>
</section>
<?php endif; ?>

<section>
  <h2 style="font-size:1.35rem;margin:0 0 14px;">Featured Items</h2>
  <?php if (empty($featured)): ?>
    <div class="card">
      <p class="muted" style="margin:0;">No items published yet. Import <code>database-dump.sql</code> or add items from <a href="admin.php" style="color:var(--primary);font-weight:600;">admin.php</a>.</p>
    </div>
  <?php else: ?>
    <div class="grid grid-3">
      <?php foreach ($featured as $item): ?>
        <article class="card product-card">
          <?php if (!empty($item['image_url'])): ?>
            <img class="product-thumb" src="<?= e((string)$item['image_url']) ?>" alt="<?= e((string)$item['title']) ?>">
          <?php else: ?>
            <div class="product-thumb"><?= e((string)$item['category']) ?></div>
          <?php endif; ?>
          <div class="product-body">
            <span class="badge" style="align-self:flex-start;margin-bottom:8px;"><?= e((string)$item['category']) ?></span>
            <h3 class="product-title"><?= e((string)$item['title']) ?></h3>
            <p class="muted" style="margin:0 0 12px;flex:1;"><?= e(mb_strimwidth((string)($item['description'] ?? ''), 0, 110, '...')) ?></p>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span class="price"><?= e(formatMoney((float)$item['price'])) ?></span>
              <a class="btn btn-outline" href="product.php?id=<?= urlencode((string)$item['id']) ?>">View</a>
            </div>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</section>
<?php siteFooter(); ?>
