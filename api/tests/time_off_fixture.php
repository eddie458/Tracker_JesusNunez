<?php
declare(strict_types=1);
// What the time-off tests share: check(), and the API over real HTTP and sessions, served by
// user_fixture.php from a disposable SQLite database with the time-off tables, today fixed at 3
// December 2026 and fictional people. Never loads api/.env or touches a real database.
require_once __DIR__ . '/../models/TimeOffRules.php';

$checks = 0;
function check(bool $ok, string $message, $detail = null): void {
    global $checks;
    if (!$ok) throw new RuntimeException($message . ($detail === null ? '' : "\n" . json_encode($detail, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)));
    $checks++;
    echo "PASS: $message\n";
}

// A new database and the server over it. The people: Elena García (1, admin), Ana Torres (2),
// Luis Ramírez (3) and Sofía Méndez (6), employees; Vera Viewer (4), a viewer assigned to Ana;
// and Diego Herrera (5), deactivated. Each signs in with TestOnly123! and their name's login.
function startTimeOff(): void {
    global $directory, $pdo, $port, $token, $server;
    $directory = sys_get_temp_dir() . '/tracker-time-off-test-' . bin2hex(random_bytes(8));
    mkdir($directory, 0700); mkdir($directory . '/sessions', 0700);
    $pdo = new PDO('sqlite:' . $directory . '/fixture.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec("PRAGMA foreign_keys = ON;
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE COLLATE NOCASE, password_hash TEXT, role TEXT, is_active INTEGER DEFAULT 1);
CREATE TABLE user_login_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, logged_in_at TEXT);
CREATE TABLE viewer_assignments (id INTEGER PRIMARY KEY AUTOINCREMENT, viewer_id INTEGER, target_user_id INTEGER);
CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, project_id INTEGER NULL,
  name TEXT NOT NULL, start_datetime TEXT NOT NULL, end_datetime TEXT NOT NULL, duration_minutes INTEGER NOT NULL, notes TEXT NULL);
CREATE TABLE task_day_hours (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL, project_id INTEGER NULL, work_date TEXT NOT NULL, minutes INTEGER NOT NULL);
CREATE TABLE employment_details (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, start_date TEXT NOT NULL,
  work_days TEXT NOT NULL DEFAULT '1,2,3,4,5', day_minutes INTEGER NOT NULL DEFAULT 480,
  vacation_rule TEXT NULL CHECK (vacation_rule IN ('after_year', 'from_start')), updated_at TEXT NOT NULL);
CREATE TABLE app_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  days INTEGER NOT NULL, effective_date TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE time_off_kinds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, paid INTEGER NOT NULL,
  uses TEXT NOT NULL DEFAULT 'none' CHECK (uses IN ('none', 'vacation')), days INTEGER NULL, day_unit TEXT NULL CHECK (day_unit IN ('working', 'calendar')),
  note TEXT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('vacation', 'permission', 'banked')), kind_id INTEGER NULL REFERENCES time_off_kinds(id),
  start_date TEXT NOT NULL, end_date TEXT NOT NULL, start_time TEXT NULL, end_time TEXT NULL, note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decided_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, decided_at TEXT NULL,
  cancelled_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, cancelled_at TEXT NULL, created_at TEXT NOT NULL);
CREATE TABLE company_days_off (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('company', 'election')), created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE overtime_limits (id INTEGER PRIMARY KEY AUTOINCREMENT, starts_on TEXT NOT NULL UNIQUE, week_hours INTEGER NOT NULL,
  double_hours INTEGER NOT NULL, triple_hours INTEGER NOT NULL, day_hours INTEGER NOT NULL, week_days INTEGER NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE overtime_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, task_id INTEGER NULL REFERENCES tasks(id) ON DELETE SET NULL,
  compensation TEXT NOT NULL CHECK (compensation IN ('paid', 'saved')), bank_rate TEXT NULL CHECK (bank_rate IN ('pay_rate', 'hour_for_hour')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decided_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, decided_at TEXT NULL,
  cancelled_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, cancelled_at TEXT NULL, created_at TEXT NOT NULL);");
    // The starting kinds of permission and the reform's overtime limits come from migrations 006
    // and 007's own statements, each run twice: the second run must add nothing.
    foreach (['006_time_off_requests.sql' => 'INSERT INTO time_off_kinds', '007_overtime.sql' => 'INSERT INTO overtime_limits'] as $file => $statement) {
        $migration = file_get_contents(__DIR__ . "/../migrations/$file");
        $seed = str_replace('UTC_TIMESTAMP()', "datetime('now')", substr($migration, strpos($migration, $statement)));
        $pdo->exec($seed);
        $pdo->exec($seed);
    }
    $insert = $pdo->prepare('INSERT INTO users (id, name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?)');
    $password = password_hash('TestOnly123!', PASSWORD_BCRYPT);
    foreach ([[1, 'Elena García', 'admin', 'admin', 1], [2, 'Ana Torres', 'ana', 'employee', 1], [3, 'Luis Ramírez', 'luis', 'employee', 1],
        [4, 'Vera Viewer', 'viewer', 'viewer', 1], [5, 'Diego Herrera', 'diego', 'employee', 0], [6, 'Sofía Méndez', 'sofia', 'employee', 1]] as [$id, $name, $login, $role, $active]) {
        $insert->execute([$id, $name, "$login@example.com", $password, $role, $active]);
    }
    $pdo->exec('INSERT INTO viewer_assignments (viewer_id, target_user_id) VALUES (4, 2)');
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if (!$socket) throw new RuntimeException($errstr);
    $port = (int) substr(strrchr(stream_socket_get_name($socket, false), ':'), 1); fclose($socket);
    $token = bin2hex(random_bytes(24));
    $server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", __DIR__ . '/user_fixture.php'],
        [['pipe', 'r'], ['file', $directory . '/server.log', 'a'], ['file', $directory . '/server.log', 'a']], $pipes, __DIR__,
        array_merge(getenv(), ['TRACKER_USER_TEST_DIR' => $directory, 'TRACKER_USER_TEST_TOKEN' => $token, 'TRACKER_TEST_TODAY' => '2026-12-03',
            'TRACKER_TEST_NOW' => '2026-12-03 14:10']));
    for ($i = 0; $i < 50; $i++) { $ready = @fsockopen('127.0.0.1', $port); if ($ready) { fclose($ready); break; } usleep(100000); }
}

// Stops the server and removes the database and sessions.
function stopTimeOff(): void {
    global $directory, $server;
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($directory . '/sessions/*') as $file) unlink($file);
    rmdir($directory . '/sessions');
    foreach (glob($directory . '/*') as $file) unlink($file);
    rmdir($directory);
}

$csrf = [];
function call(string $method, string $path, string $client, ?array $body = null, ?string $csrfOverride = null): array {
    global $port, $token, $directory, $csrf;
    $curl = curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15,
        CURLOPT_COOKIEJAR => "$directory/$client.cookies", CURLOPT_COOKIEFILE => "$directory/$client.cookies",
        CURLOPT_HTTPHEADER => ["X-Test-Token: $token", 'Content-Type: application/json', 'X-CSRF-Token: ' . ($csrfOverride ?? $csrf[$client] ?? '')]]);
    if ($body !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, $body === [] ? '{}' : json_encode($body));
    $raw = curl_exec($curl);
    if ($raw === false) throw new RuntimeException(curl_error($curl));
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE); $curl = null;
    $json = json_decode($raw, true);
    if (isset($json['csrf_token'])) $csrf[$client] = $json['csrf_token'];
    return ['status' => $status, 'json' => $json, 'raw' => $raw];
}

function expect(int $status, array $response, string $message): array {
    check($response['status'] === $status, $message, "Expected $status, got {$response['status']}: {$response['raw']}");
    return $response['json'] ?? [];
}
