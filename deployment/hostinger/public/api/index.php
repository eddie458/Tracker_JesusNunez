<?php
declare(strict_types=1);

// This website's document root is public_html/tracker; backend is outside
// public_html, so neither this subdomain nor the parent domain can serve it.
$backend = dirname(__DIR__, 3) . '/tracker_api';
$envFile = $backend . '/.env';
if (!is_file($backend . '/index.php') || !is_file($envFile)
    || preg_match('/^DB_PASS=YOUR_HOSTINGER_DATABASE_PASSWORD\s*$/m', (string) file_get_contents($envFile))) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['error' => 'Deployment configuration is pending.']);
    exit;
}

require $backend . '/index.php';
