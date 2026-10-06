<?php
// CLI script: creates (or updates) the admin account from api/.env.
//
// Usage:
//   php api/seed_admin.php
//
// Reads ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from api/.env. The password
// is hashed at runtime with password_hash() — it is never written to disk in
// plaintext and never committed to schema.sql or version control.
//
// Safe to re-run: if the email already exists, its name/role/password are
// synced to match .env and the account is reactivated if it was deactivated.
// This is the only supported way to create the first admin — there is no
// public registration endpoint.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("This script may only be run from the command line.\n");
}

require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';

spl_autoload_register(function (string $class): void {
    foreach (['core', 'models'] as $dir) {
        $file = __DIR__ . "/$dir/$class.php";
        if (is_file($file)) { require $file; return; }
    }
});

function fail(string $message): void {
    fwrite(STDERR, "✗ $message\n");
    exit(1);
}

$name     = trim((string) env('ADMIN_NAME', 'Administrator'));
$email    = trim((string) env('ADMIN_EMAIL', ''));
$password = (string) env('ADMIN_PASSWORD', '');

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    fail('ADMIN_EMAIL is missing or invalid in api/.env');
}
if (mb_strlen($password) < 8) {
    fail('ADMIN_PASSWORD must be at least 8 characters in api/.env');
}
if ($name === '') $name = 'Administrator';

$email = strtolower($email);

try {
    $existing = User::findByEmail($email);

    if ($existing) {
        Database::exec(
            'UPDATE users SET name = ?, role = ?, is_active = 1, password_hash = ? WHERE id = ?',
            [$name, 'admin', password_hash($password, PASSWORD_BCRYPT), $existing['id']]
        );
        echo "✓ Existing user updated and promoted to admin: $email\n";
    } else {
        User::create($name, $email, $password, 'admin');
        echo "✓ Admin account created: $email\n";
    }
} catch (Throwable $e) {
    fail('Could not seed the admin account: ' . $e->getMessage());
}
