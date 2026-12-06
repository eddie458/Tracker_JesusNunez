<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }

require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';

db()->exec(file_get_contents(__DIR__ . '/migrations/005_time_off.sql'));
echo "Time off tables are ready.\n";
