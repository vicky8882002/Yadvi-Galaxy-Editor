<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$q = trim((string)($_GET['q'] ?? ''));
$cat = trim((string)($_GET['cat'] ?? ''));
$sort = (string)($_GET['sort'] ?? 'newest');

$orderSql = match ($sort) {
    'price_asc' => 'price ASC',
    'price_desc' => 'price DESC',
    default => 'created_at DESC',
};

$items = [];
$categories = [];
try {
    $categories = getDb()->query('SELECT DISTINCT category FROM products WHERE is_active = 1 ORDER BY category ASC')->fetchAll(PDO::FETCH_COLUMN);
    $sql = 'SELECT * FROM products WHERE is_active = 1';
    $params = [];
    if ($cat !== '') {
        $sql .= ' AND category = ?';
        $params[] = $cat;
    }
    if ($q !== '') {
        $sql .= ' AND (title LIKE ? OR description LIKE ?)';
        $params[] = "%$q%";
        $params[] = "%$q%";
    }
    $sql .= " ORDER BY $orderSql";
    $stmt = getDb()->prepare($sql);
    $stmt->execute($params);
    $items = $stmt->fetchAll();
} catch (Throwable $e) {
    $items = [];
}

siteHeader('Catalog');
?>
<h1 style="margin:0 0 16px;">Catalog &amp; Archive</h1>

<form method="get" action="category.php" class="card" style="margin-bottom:24px;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));align-items:end;">
  <div class="form-group" style="margin:0;">
    <label for="q">Search</label>
    <input id="q" type="text" name="q" value="<?= e($q) ?>" placeholder="Search title or details...">
  </div>
  <div class="form-group" style="margin:0;">
    <label for="cat">Category</label>
    <select id="cat" name="cat">
      <option value="">All Categories</option>
      <?php foreach ($categories as $c): ?>
        <option value="<?= e((string)$c) ?>" <?= $cat === (string)$c ? 'selected' : '' ?>><?= e((string)$c) ?></option>
      <?php endforeach; ?>
    </select>
  </div>
  <div class="form-group" style="margin:0;">
    <label for="sort">Sort By</label>
    <select id="sort" name="sort">
      <option value="newest" <?= $sort === 'newest' ? 'selected' : '' ?>>Newest</option>
      <option value="price_asc" <?= $sort === 'price_asc' ? 'selected' : '' ?>>Price: Low to High</option>
      <option value="price_desc" <?= $sort === 'price_desc' ? 'selected' : '' ?>>Price: High to Low</option>
    </select>
  </div>
  <button type="submit" class="btn btn-primary">Apply Filters</button>
</form>

<?php if (empty($items)): ?>
  <div class="card"><p class="muted" style="margin:0;">No matching items found.</p></div>
<?php else: ?>
  <div class="grid grid-3">
    <?php foreach ($items as $item): ?>
      <article class="card product-card">
        <?php if (!empty($item['image_url'])): ?>
          <img class="product-thumb" src="<?= e((string)$item['image_url']) ?>" alt="<?= e((string)$item['title']) ?>">
        <?php else: ?>
          <div class="product-thumb"><?= e((string)$item['category']) ?></div>
        <?php endif; ?>
        <div class="product-body">
          <span class="badge" style="align-self:flex-start;margin-bottom:8px;"><?= e((string)$item['category']) ?></span>
          <h3 class="product-title"><?= e((string)$item['title']) ?></h3>
          <p class="muted" style="margin:0 0 12px;flex:1;"><?= e(mb_strimwidth((string)($item['description'] ?? ''), 0, 100, '...')) ?></p>
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="price"><?= e(formatMoney((float)$item['price'])) ?></span>
            <a class="btn btn-outline" href="product.php?id=<?= urlencode((string)$item['id']) ?>">Details</a>
          </div>
        </div>
      </article>
    <?php endforeach; ?>
  </div>
<?php endif; ?>
<?php siteFooter(); ?>
