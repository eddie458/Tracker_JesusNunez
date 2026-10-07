<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';
db()->exec(file_get_contents(__DIR__ . '/migrations/002_user_login_events.sql'));
echo "Login history table is ready. No existing accounts or passwords were changed.\n";
