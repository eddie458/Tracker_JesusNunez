<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }

require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';

$pdo = db();
$pdo->exec(file_get_contents(__DIR__ . '/migrations/003_agent_integrations.sql'));
$nullable = $pdo->query("SELECT IS_NULLABLE FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'work_notes' AND COLUMN_NAME = 'token_id'")->fetchColumn();
if ($nullable !== 'YES') {
    $pdo->exec(file_get_contents(__DIR__ . '/migrations/004_manual_work_notes.sql'));
}
echo "Integration and work note tables are ready.\n";
