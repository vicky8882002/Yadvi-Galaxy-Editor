<?php
declare(strict_types=1);
require_once __DIR__ . '/config.php';

$msg = '';
$err = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verifyCsrf($_POST['_csrf'] ?? null)) {
        $err = 'Invalid session token.';
    } else {
        $name = trim((string)($_POST['name'] ?? ''));
        $email = filter_var(trim((string)($_POST['email'] ?? '')), FILTER_VALIDATE_EMAIL);
        $phone = trim((string)($_POST['phone'] ?? ''));
        $subject = trim((string)($_POST['subject'] ?? 'General Inquiry'));
        $body = trim((string)($_POST['message'] ?? ''));
        if (!$name || !$email || !$body) {
            $err = 'Please fill in your name, email, and message.';
        } else {
            try {
                $stmt = getDb()->prepare('INSERT INTO inquiries (id, name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?, ?)');
                $stmt->execute([uuidV4(), $name, strtolower((string)$email), $phone, $subject, $body]);
                $adminMail = envVal('ADMIN_EMAIL', getSetting('contact_email', ''));
                if ($adminMail) {
                    sendAppEmail($adminMail, "Inquiry: $subject", '<p><strong>' . e($name) . '</strong> (' . e((string)$email) . ')</p><p>' . nl2br(e($body)) . '</p>');
                }
                $msg = 'Thank you! Your message has been received.';
            } catch (Throwable $e) {
                $err = 'Could not save message right now.';
            }
        }
    }
}

siteHeader('Contact');
?>
<div class="card" style="max-width:640px;margin:0 auto;">
  <h1 style="margin-top:0;">Contact Us</h1>
  <?php if ($msg): ?><div class="alert alert-ok"><?= e($msg) ?></div><?php endif; ?>
  <?php if ($err): ?><div class="alert alert-err"><?= e($err) ?></div><?php endif; ?>
  <form method="post">
    <?= csrfField() ?>
    <div class="form-group"><label>Name</label><input type="text" name="name" required></div>
    <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
    <div class="form-group"><label>Phone (optional)</label><input type="text" name="phone"></div>
    <div class="form-group"><label>Subject</label><input type="text" name="subject" required></div>
    <div class="form-group"><label>Message</label><textarea name="message" rows="5" required></textarea></div>
    <button type="submit" class="btn btn-primary">Send Message</button>
  </form>
</div>
<?php siteFooter(); ?>
