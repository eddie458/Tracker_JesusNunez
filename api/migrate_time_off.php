<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }

require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';

// Every time-off migration, in order. Each one can run again safely.
foreach (['005_time_off.sql', '006_time_off_requests.sql', '007_overtime.sql', '008_payroll.sql'] as $file) {
    db()->exec(file_get_contents(__DIR__ . '/migrations/' . $file));
    echo "Applied $file.\n";
}
echo "Time off tables are ready.\n";
