<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$about = getCmsSection('about', [
    'title' => 'About ' . getSetting('brand_name', envVal('APP_NAME', 'Yadvi Galaxy')),
    'subtitle' => 'Built for speed, privacy, and universal hosting portability.',
    'body' => 'We build practical document editors, converters, media utilities, and self-hosted packages designed to run reliably on any shared hosting panel including cPanel, DirectAdmin, CWP7, CloudPanel, aaPanel, Docker, and XAMPP.',
]);

siteHeader('About');
?>
<article class="card" style="max-width:820px;margin:0 auto;">
  <h1 style="margin-top:0;"><?= e((string)$about['title']) ?></h1>
  <p class="muted" style="font-size:1.05rem;"><?= e((string)$about['subtitle']) ?></p>
  <p><?= nl2br(e((string)$about['body'])) ?></p>
</article>
<?php siteFooter(); ?>
