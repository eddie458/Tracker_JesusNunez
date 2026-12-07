<?php
declare(strict_types=1);
// Time off: the article 76, 81 and 74 rules, then the API over disposable SQLite and real HTTP.
// Never loads api/.env or touches a real database.
require __DIR__ . '/../models/TimeOffRules.php';

$checks = 0;
function check(bool $ok, string $message, $detail = null): void {
    global $checks;
    if (!$ok) throw new RuntimeException($message . ($detail === null ? '' : "\n" . json_encode($detail, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)));
    $checks++;
    echo "PASS: $message\n";
}

// Article 76: vacation days by completed years of service.
$table = [1 => 12, 2 => 14, 3 => 16, 4 => 18, 5 => 20, 6 => 22, 10 => 22, 11 => 24, 15 => 24, 16 => 26, 20 => 26,
    21 => 28, 25 => 28, 26 => 30, 30 => 30, 31 => 32, 35 => 32];
$wrong = array_filter($table, fn($days, $years) => TimeOffRules::vacationDays($years) !== $days, ARRAY_FILTER_USE_BOTH);
check(!$wrong, 'article 76 gives 12 to 20 days for the first five years, then 2 more every five years', $wrong);
check(TimeOffRules::vacationDays(0) === 0, 'no vacation days before a year of service');

// Anniversaries and months, including starts on 29 February and at a month's end.
check(TimeOffRules::anniversary('2023-10-14', 3) === '2026-10-14', 'an anniversary falls on the start date');
check(TimeOffRules::anniversary('2024-02-29', 1) === '2025-02-28' && TimeOffRules::anniversary('2024-02-29', 4) === '2028-02-29',
    'a start on 29 February has its anniversary on 28 February, except in leap years');
check(TimeOffRules::addMonths('2026-10-14', 6) === '2027-04-14' && TimeOffRules::addMonths('2026-08-31', 6) === '2027-02-28',
    'six months later keeps the day, or takes the last day of a shorter month');
check(TimeOffRules::service('2023-10-14', '2026-12-03') === ['years' => 3, 'months' => 1], 'service counts completed years and months');
check(TimeOffRules::service('2023-10-14', '2026-10-13') === ['years' => 2, 'months' => 11]
    && TimeOffRules::service('2023-10-14', '2026-10-14') === ['years' => 3, 'months' => 0], 'a year of service is complete on the anniversary');
check(TimeOffRules::service('2024-02-29', '2025-02-27') === ['years' => 0, 'months' => 11]
    && TimeOffRules::service('2024-02-29', '2025-02-28') === ['years' => 1, 'months' => 0], 'a 29 February start completes its first year on 28 February');
check(TimeOffRules::service('2026-01-31', '2026-02-28') === ['years' => 0, 'months' => 1], 'a month from 31 January ends on the last day of February');
check(TimeOffRules::service('2027-01-04', '2026-12-03') === ['years' => 0, 'months' => 0], 'there is no service before the start date');

// After one year, the law: a start on 14 October 2023, seen on 3 December 2026.
$grants = TimeOffRules::grants('2023-10-14', 'after_year', '2026-12-03');
check(array_column($grants, 'days') === [12, 14, 16] && array_column($grants, 'date') === ['2024-10-14', '2025-10-14', '2026-10-14'],
    'after one year, each year’s days arrive on its anniversary', $grants);
check(array_column($grants, 'use_by') === ['2025-04-14', '2026-04-14', '2027-04-14'], 'each year’s days are due six months after the anniversary (article 81)');
check(TimeOffRules::grants('2026-02-02', 'after_year', '2027-02-01') === [] && count(TimeOffRules::grants('2026-02-02', 'after_year', '2027-02-02')) === 1,
    'after one year, nothing arrives before the first anniversary');

// From the first day, a year ahead: the proposal's start on 2 February 2026.
$ahead = TimeOffRules::grants('2026-02-02', 'from_start', '2029-02-02');
check(array_column($ahead, 'days') === [12, 14, 16, 18] && array_column($ahead, 'date') === ['2026-02-02', '2027-02-02', '2028-02-02', '2029-02-02'],
    'from the first day, 12 days arrive on the start date and each later year a year early', $ahead);
check(array_sum(array_column($ahead, 'days')) === 60 && array_sum(array_column(TimeOffRules::grants('2026-02-02', 'after_year', '2029-02-02'), 'days')) === 42,
    'by the third anniversary that is 60 days, against 42 after one year');
check($ahead[0]['use_by'] === '2027-08-02', 'days that arrive early keep the use-by date of the year they belong to');
check(TimeOffRules::grants('2024-02-29', 'after_year', '2026-03-01')[1]['date'] === '2026-02-28', 'a 29 February start gets its days on 28 February');

// Balances: the adjustments count by their total, and days taken away use the oldest years first.
$balance = TimeOffRules::balance($grants, [['days' => -36, 'effective_date' => '2026-12-01']]);
check($balance === ['granted' => 42, 'adjusted' => -36, 'used' => 0, 'left' => 6, 'due' => [['year' => 3, 'days' => 6, 'use_by' => '2027-04-14']]],
    'days taken before Tracker use the oldest years first', $balance);
$balance = TimeOffRules::balance($grants, [['days' => -20, 'effective_date' => '2025-12-01']]);
check($balance['due'] === [['year' => 2, 'days' => 6, 'use_by' => '2026-04-14'], ['year' => 3, 'days' => 16, 'use_by' => '2027-04-14']],
    'a year with days still left keeps its own use-by date, even when it has passed', $balance);
$balance = TimeOffRules::balance($grants, [['days' => -5, 'effective_date' => '2026-11-02'], ['days' => 5, 'effective_date' => '2026-11-03']]);
check($balance['left'] === 42 && count($balance['due']) === 3 && $balance['due'][0]['days'] === 12, 'an adjustment that undoes a mistake cancels it out');
$balance = TimeOffRules::balance($grants, [['days' => 2, 'effective_date' => '2026-11-03']]);
check($balance['left'] === 44 && array_sum(array_column($balance['due'], 'days')) === 42, 'days added count, with no use-by date');
$balance = TimeOffRules::balance($grants, [['days' => -50, 'effective_date' => '2026-11-03']]);
check($balance['left'] === -8 && $balance['due'] === [], 'a balance can go below zero');
check(TimeOffRules::balance([], []) === ['granted' => 0, 'adjusted' => 0, 'used' => 0, 'left' => 0, 'due' => []], 'no grants and no adjustments leave nothing');

// Article 74: official rest days, worked out for any year.
$dates = fn(int $year) => array_column(TimeOffRules::restDays($year), 'date');
check($dates(2026) === ['2026-01-01', '2026-02-02', '2026-03-16', '2026-05-01', '2026-09-16', '2026-11-16', '2026-12-25'], 'the 2026 rest days', $dates(2026));
check($dates(2027) === ['2027-01-01', '2027-02-01', '2027-03-15', '2027-05-01', '2027-09-16', '2027-11-15', '2027-12-25'], 'the 2027 rest days', $dates(2027));
check(TimeOffRules::restDays(2027)[1] === ['date' => '2027-02-01', 'name' => 'Constitution Day', 'for' => '2027-02-05']
    && TimeOffRules::restDays(2027)[0]['for'] === null, 'a rest day moved to a Monday names the date it stands for');
check(TimeOffRules::restDays(2024)[1] === ['date' => '2024-02-05', 'name' => 'Constitution Day', 'for' => null], 'a rest day whose date is already the Monday stands for itself');
$mondays = [];
foreach (range(2006, 2060) as $year) {
    foreach (TimeOffRules::restDays($year) as $day) if (in_array($day['name'], ['Constitution Day', "Benito Juárez's birthday", 'Revolution Day'], true)) $mondays[] = TimeOffRules::weekday($day['date']);
}
check(count($mondays) === 165 && array_unique($mondays) === [1], 'from 2006 those three are always on a Monday');
check(in_array('2005-02-05', $dates(2005), true) && in_array('2005-03-21', $dates(2005), true) && in_array('2005-11-20', $dates(2005), true),
    'before 2006 they stayed on their own dates');
check(in_array('2024-10-01', $dates(2024), true) && in_array('2030-10-01', $dates(2030), true) && !in_array('2027-10-01', $dates(2027), true)
    && !in_array('2024-12-01', $dates(2024), true), 'the presidency changes hands on 1 October every six years from 2024');
check(in_array('2018-12-01', $dates(2018), true) && in_array('2012-12-01', $dates(2012), true) && !in_array('2018-10-01', $dates(2018), true)
    && !in_array('2019-12-01', $dates(2019), true), 'and on 1 December before 2024');
check(array_column(TimeOffRules::restDaysBetween('2026-11-30', '2027-01-10'), 'date') === ['2026-12-25', '2027-01-01'], 'rest days in a range that crosses a year end');
check(TimeOffRules::weekday('2026-12-03') === 4 && TimeOffRules::nthMonday(2026, 3, 3) === '2026-03-16', 'weekdays and Mondays are counted from the calendar');

// Requests use working days: not the person's rest days, article 74's or the company's days off.
$weekdays = [1, 2, 3, 4, 5];
$december = TimeOffRules::requestDays('2026-12-21', '2026-12-31', $weekdays, []);
check($december['dates'] === ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']
    && $december['skipped'] === [['date' => '2026-12-25', 'why' => 'official', 'name' => 'Christmas Day'],
        ['date' => '2026-12-26', 'why' => 'rest', 'name' => null], ['date' => '2026-12-27', 'why' => 'rest', 'name' => null]],
    'a vacation from 21 to 31 December uses 8 days, leaving out Christmas Day and the weekend', $december);
$eve = TimeOffRules::requestDays('2026-12-21', '2026-12-31', $weekdays, ['2026-12-24' => ['name' => 'Christmas Eve', 'kind' => 'company']]);
check(count($eve['dates']) === 7 && in_array(['date' => '2026-12-24', 'why' => 'company', 'name' => 'Christmas Eve'], $eve['skipped'], true),
    'a company day off inside it gives that day back', $eve);
check(count(TimeOffRules::requestDays('2026-12-21', '2026-12-31', [1, 2, 3, 4, 5, 6], [])['dates']) === 9, 'someone who works Saturdays uses 9');
check(TimeOffRules::requestDays('2027-04-30', '2027-05-03', $weekdays, [])['skipped'] === [['date' => '2027-05-01', 'why' => 'rest', 'name' => null],
    ['date' => '2027-05-02', 'why' => 'rest', 'name' => null]], 'an official rest day on a rest day is just a rest day');
check(TimeOffRules::requestDays('2027-06-06', '2027-06-06', [7], ['2027-06-06' => ['name' => 'Federal elections', 'kind' => 'election']])
    === ['dates' => [], 'skipped' => [['date' => '2027-06-06', 'why' => 'election', 'name' => 'Federal elections']]], 'election days are days off too');
check(TimeOffRules::minutes('10:00', '12:00') === 120 && TimeOffRules::minutes('09:15', '13:45') === 270, 'part of a day is counted in minutes');
$part = fn($date, $from, $to) => ['start_date' => $date, 'end_date' => $date, 'start_time' => $from, 'end_time' => $to];
$days = fn($from, $to) => ['start_date' => $from, 'end_date' => $to, 'start_time' => null, 'end_time' => null];
check(TimeOffRules::overlaps($days('2026-12-21', '2026-12-31'), $part('2026-12-31', '10:00', '12:00'))
    && TimeOffRules::overlaps($part('2026-12-09', '10:00', '12:00'), $part('2026-12-09', '11:30', '13:00'))
    && !TimeOffRules::overlaps($part('2026-12-09', '10:00', '12:00'), $part('2026-12-09', '12:00', '14:00'))
    && !TimeOffRules::overlaps($days('2026-12-21', '2026-12-23'), $days('2026-12-24', '2026-12-24')), 'requests overlap when they share time');
check(TimeOffRules::balance([['year' => 1, 'days' => 12, 'use_by' => 'a'], ['year' => 2, 'days' => 14, 'use_by' => 'b'], ['year' => 3, 'days' => 16, 'use_by' => 'c']],
    [['days' => -36]], 2) === ['granted' => 42, 'adjusted' => -36, 'used' => 2, 'left' => 4, 'due' => [['year' => 3, 'days' => 4, 'use_by' => 'c']]],
    'requested days come off the balance and the oldest year first');
check(TimeOffRules::balance([['year' => 1, 'days' => 12, 'use_by' => 'a']], [['days' => 3]], 13)['due'] === [], 'and use a year’s days before days added by hand');
check(TimeOffRules::addDays('2026-12-31', 1) === '2027-01-01' && TimeOffRules::addDays('2028-02-28', 1) === '2028-02-29'
    && TimeOffRules::daysBetween('2026-12-21', '2026-12-31') === 11 && TimeOffRules::longDate('2026-12-25') === 'Friday 25 December 2026',
    'dates move across months, years and leap days');

echo "Rules: $checks checks passed.\n";

// The API, over real HTTP and sessions, with a disposable SQLite database and today fixed at
// 3 December 2026. Everyone is fictional.
$directory = sys_get_temp_dir() . '/tracker-time-off-test-' . bin2hex(random_bytes(8));
mkdir($directory, 0700); mkdir($directory . '/sessions', 0700);
$pdo = new PDO('sqlite:' . $directory . '/fixture.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$pdo->exec("PRAGMA foreign_keys = ON;
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE COLLATE NOCASE, password_hash TEXT, role TEXT, is_active INTEGER DEFAULT 1);
CREATE TABLE user_login_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, logged_in_at TEXT);
CREATE TABLE viewer_assignments (id INTEGER PRIMARY KEY AUTOINCREMENT, viewer_id INTEGER, target_user_id INTEGER);
CREATE TABLE employment_details (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, start_date TEXT NOT NULL,
  work_days TEXT NOT NULL DEFAULT '1,2,3,4,5', vacation_rule TEXT NULL CHECK (vacation_rule IN ('after_year', 'from_start')), updated_at TEXT NOT NULL);
CREATE TABLE app_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  days INTEGER NOT NULL, effective_date TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE time_off_kinds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, paid INTEGER NOT NULL,
  uses TEXT NOT NULL DEFAULT 'none' CHECK (uses IN ('none', 'vacation')), days INTEGER NULL, day_unit TEXT NULL CHECK (day_unit IN ('working', 'calendar')),
  note TEXT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('vacation', 'permission')), kind_id INTEGER NULL REFERENCES time_off_kinds(id),
  start_date TEXT NOT NULL, end_date TEXT NOT NULL, start_time TEXT NULL, end_time TEXT NULL, note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decided_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, decided_at TEXT NULL,
  cancelled_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, cancelled_at TEXT NULL, created_at TEXT NOT NULL);
CREATE TABLE company_days_off (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('company', 'election')), created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);");
// The starting kinds of permission come from migration 006's own statement, run twice: the
// second run must add nothing.
$migration = file_get_contents(__DIR__ . '/../migrations/006_time_off_requests.sql');
$seed = str_replace('UTC_TIMESTAMP()', "datetime('now')", substr($migration, strpos($migration, 'INSERT INTO time_off_kinds')));
$pdo->exec($seed);
$pdo->exec($seed);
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
$csrf = [];
function call(string $method, string $path, string $client, ?array $body = null, ?string $csrfOverride = null): array {
    global $port, $token, $directory, $csrf;
    $curl = curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15,
        CURLOPT_COOKIEJAR => "$directory/$client.cookies", CURLOPT_COOKIEFILE => "$directory/$client.cookies",
        CURLOPT_HTTPHEADER => ["X-Test-Token: $token", 'Content-Type: application/json', 'X-CSRF-Token: ' . ($csrfOverride ?? $csrf[$client] ?? '')]]);
    if ($body !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($body));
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
function details(string $start, array $days = [1, 2, 3, 4, 5], ?string $rule = null): array {
    return ['start_date' => $start, 'work_days' => $days, 'vacation_rule' => $rule];
}
function adjustment(array $change, string $date = '2026-12-01', string $reason = 'Days taken before Tracker'): array {
    return $change + ['effective_date' => $date, 'reason' => $reason];
}
// A request's fields, for a preview's query string or a request's body.
function vacation(string $from, ?string $to = null): array {
    return ['type' => 'vacation', 'start_date' => $from] + ($to === null ? [] : ['end_date' => $to]);
}
function permission(int $kind, string $from, ?string $to = null, ?string $start = null, ?string $end = null): array {
    return ['type' => 'permission', 'kind_id' => $kind, 'start_date' => $from] + ($to === null ? [] : ['end_date' => $to])
        + ($start === null ? [] : ['start_time' => $start, 'end_time' => $end]);
}
function preview(string $client, array $fields): array {
    return call('GET', '/api/time-off/requests/preview?' . http_build_query($fields), $client);
}
function kind(string $name, bool $paid, string $uses = 'none', ?int $days = null, ?string $unit = null, bool $active = true): array {
    return ['name' => $name, 'paid' => $paid, 'uses' => $uses, 'days' => $days, 'day_unit' => $unit, 'note' => 'A company benefit', 'active' => $active];
}

try {
    for ($i = 0; $i < 50; $i++) { $ready = @fsockopen('127.0.0.1', $port); if ($ready) { fclose($ready); break; } usleep(100000); }
    foreach (['admin', 'ana', 'luis', 'viewer'] as $client) {
        expect(200, call('POST', '/api/auth/login', $client, ['email' => "$client@example.com", 'password' => 'TestOnly123!']), "$client signs in");
    }
    expect(401, call('GET', '/api/time-off/summary', 'anonymous'), 'signed-out visitors get no summary');
    expect(401, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31', 'anonymous'), 'or calendar');

    // The calendar: official rest days for any range up to two years, to anyone signed in.
    $calendar = expect(200, call('GET', '/api/time-off/calendar?from=2026-11-30&to=2027-01-10', 'ana'), 'an employee reads the calendar');
    check($calendar['rest_days'] === [['date' => '2026-12-25', 'name' => 'Christmas Day', 'for' => null], ['date' => '2027-01-01', 'name' => "New Year's Day", 'for' => null]],
        'the calendar lists the rest days in its range', $calendar);
    $year = expect(200, call('GET', '/api/time-off/calendar?from=2027-01-01&to=2027-12-31', 'viewer'), 'a viewer reads the calendar');
    check(count($year['rest_days']) === 7 && $year['rest_days'][2] === ['date' => '2027-03-15', 'name' => "Benito Juárez's birthday", 'for' => '2027-03-21'],
        'a year of the calendar has its seven rest days', $year);
    foreach (['from=2026-12-31&to=2026-12-01' => 'a range that ends before it starts', 'from=1999-12-01&to=2000-01-31' => 'a range before 2000',
        'from=2026-01-01&to=2028-01-02' => 'a range over two years', 'from=2026-02-30&to=2026-03-31' => 'a date that does not exist',
        'from=2026-12-01' => 'a range with no end'] as $query => $what) {
        expect(422, call('GET', "/api/time-off/calendar?$query", 'ana'), "the calendar refuses $what");
    }

    // Before an administrator adds the details, the page has nothing to count.
    $empty = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'an employee reads their summary');
    check($empty['person'] === ['id' => 2, 'name' => 'Ana Torres', 'role' => 'employee'] && $empty['employment'] === null && $empty['vacation'] === null
        && $empty['today'] === '2026-12-03' && $empty['company_rule'] === 'after_year', 'with no start date there is no balance, and the company rule is the law', $empty);

    // Only administrators change details, rules and balances.
    foreach (['ana', 'viewer'] as $client) {
        expect(403, call('PUT', '/api/time-off/people/2', $client, details('2023-10-14')), "the $client cannot set a start date");
        expect(403, call('POST', '/api/time-off/people/2/adjustments', $client, adjustment(['days' => 5])), "the $client cannot adjust a balance");
        expect(403, call('PUT', '/api/time-off/policy', $client, ['vacation_rule' => 'from_start']), "the $client cannot change the company rule");
        expect(403, call('GET', '/api/time-off/people', $client), "the $client cannot list everyone's balances");
    }
    expect(419, call('PUT', '/api/time-off/people/2', 'admin', details('2023-10-14'), 'wrong'), 'saving details needs the CSRF token');
    expect(419, call('POST', '/api/time-off/people/2/adjustments', 'admin', adjustment(['days' => 5]), 'wrong'), 'and so does adjusting a balance');

    // Details: Ana started on 14 October 2023 and follows the company rule.
    $ana = expect(200, call('PUT', '/api/time-off/people/2', 'admin', details('2023-10-14', [5, 1, 3, 2, 4])), 'an administrator sets a start date');
    check($ana['employment'] === ['start_date' => '2023-10-14', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null, 'rule' => 'after_year', 'service' => ['years' => 3, 'months' => 1]],
        'the details come back with the working days in order, the rule in force and the service', $ana['employment']);
    check($ana['vacation']['current'] === ['year' => 3, 'date' => '2026-10-14', 'days' => 16, 'use_by' => '2027-04-14']
        && $ana['vacation']['next'] === ['year' => 4, 'date' => '2027-10-14', 'days' => 18, 'use_by' => '2028-04-14']
        && $ana['vacation']['granted'] === 42 && $ana['vacation']['left'] === 42 && count($ana['vacation']['grants']) === 3,
        'three years of service give 12, 14 and 16 days, and 18 more come on the next anniversary', $ana['vacation']);
    $invalid = [
        'a start date more than a year ahead' => details('2027-12-04'), 'a date that does not exist' => details('2023-02-30'),
        'no working days' => details('2023-10-14', []), 'a weekday out of range' => details('2023-10-14', [0, 1]),
        'a day listed twice' => details('2023-10-14', [1, 1]), 'weekdays sent as text' => details('2023-10-14', ['1']),
        'an unknown rule' => details('2023-10-14', [1], 'sometimes'), 'a missing rule' => ['start_date' => '2023-10-14', 'work_days' => [1]],
        'an unknown field' => details('2023-10-14') + ['salary' => 1],
    ];
    foreach ($invalid as $what => $body) expect(422, call('PUT', '/api/time-off/people/2', 'admin', $body), "saving details refuses $what");
    expect(422, call('PUT', '/api/time-off/people/4', 'admin', details('2023-10-14')), 'viewers have no time off');
    expect(422, call('PUT', '/api/time-off/people/5', 'admin', details('2023-10-14')), 'nor do deactivated people');
    expect(404, call('PUT', '/api/time-off/people/999', 'admin', details('2023-10-14')), 'nor someone who does not exist');
    expect(422, call('PUT', '/api/time-off/people/abc', 'admin', details('2023-10-14')), 'a person is named by number');

    // Adjustments: the days Ana took before Tracker, then a balance agreed with payroll.
    $taken = expect(201, call('POST', '/api/time-off/people/2/adjustments', 'admin', adjustment(['days' => -36])), 'an administrator takes away days already used');
    check($taken['adjustment']['days'] === -36 && $taken['summary']['vacation']['left'] === 6
        && $taken['summary']['vacation']['due'] === [['year' => 3, 'days' => 6, 'use_by' => '2027-04-14']],
        'the days left come from the latest year, due by 14 April 2027', $taken['summary']['vacation']);
    $set = expect(201, call('POST', '/api/time-off/people/2/adjustments', 'admin', adjustment(['left' => 10], '2026-12-03', 'Balance agreed with payroll')),
        'an administrator sets the balance');
    check($set['adjustment']['days'] === 4 && $set['summary']['vacation']['left'] === 10, 'setting the balance records the difference', $set['adjustment']);
    expect(422, call('POST', '/api/time-off/people/2/adjustments', 'admin', adjustment(['left' => 10])), 'setting the balance it already has changes nothing');
    $invalid = [
        'both a change and a balance' => adjustment(['days' => 1, 'left' => 3]), 'neither' => adjustment([]),
        'no change' => adjustment(['days' => 0]), 'part of a day' => adjustment(['days' => 1.5]), 'a number as text' => adjustment(['days' => '2']),
        'over 999 days' => adjustment(['days' => 1000]), 'a date after today' => adjustment(['days' => 1], '2026-12-04'),
        'no reason' => adjustment(['days' => 1], '2026-12-01', '  '), 'a reason over 200 characters' => adjustment(['days' => 1], '2026-12-01', str_repeat('a', 201)),
    ];
    foreach ($invalid as $what => $body) expect(422, call('POST', '/api/time-off/people/2/adjustments', 'admin', $body), "an adjustment refuses $what");
    expect(422, call('POST', '/api/time-off/people/3/adjustments', 'admin', adjustment(['days' => 2])), 'a balance needs a start date first');

    // The calendar has Ana's dates too: her anniversary, and when the days she has left are due.
    $dates = expect(200, call('GET', '/api/time-off/calendar?from=2026-10-01&to=2027-10-31', 'ana'), 'Ana reads her calendar');
    check($dates['events'] === [['date' => '2026-10-14', 'kind' => 'anniversary', 'years' => 3, 'days' => 16],
        ['date' => '2027-04-14', 'kind' => 'due', 'year' => 3, 'days' => 10], ['date' => '2027-10-14', 'kind' => 'anniversary', 'years' => 4, 'days' => 18]],
        'the calendar shows each anniversary with its days, and the use-by date of the days left', $dates['events']);
    $start = expect(200, call('GET', '/api/time-off/calendar?from=2023-10-01&to=2024-10-31&user_id=2', 'admin'), 'an administrator reads her first year');
    check(array_column($start['events'], 'kind') === ['start', 'anniversary'] && $start['events'][0] === ['date' => '2023-10-14', 'kind' => 'start', 'days' => 0],
        'her start date brings no days under the law, and her first anniversary 12', $start['events']);
    check(expect(200, call('GET', '/api/time-off/calendar?from=2027-01-01&to=2027-01-31&user_id=2', 'viewer'), 'a viewer reads her calendar')['events'] === [],
        'a month with nothing of hers has no dates');
    check(expect(200, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31', 'viewer'), 'a viewer reads the plain calendar')['events'] === [],
        'a viewer who names no one gets only the rest days');
    expect(403, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31&user_id=3', 'viewer'), 'a viewer cannot read the dates of someone else');
    expect(403, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31&user_id=3', 'ana'), 'nor can an employee');
    check(expect(200, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31', 'luis'), 'Luis reads his calendar before he has a start date')['events'] === [],
        'with no start date there are no dates');
    check(expect(200, call('GET', '/api/time-off/summary', 'luis'), 'Luis reads his summary')['next_rest_day'] === ['date' => '2026-12-25', 'name' => 'Christmas Day', 'for' => null],
        'the summary names the next official rest day');

    // Who sees what.
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her balance');
    check(array_map(fn($row) => [$row['days'], $row['effective_date'], $row['reason'], $row['created_by']], $own['adjustments'])
        === [[4, '2026-12-03', 'Balance agreed with payroll', 'Elena García'], [-36, '2026-12-01', 'Days taken before Tracker', 'Elena García']],
        'she sees each adjustment, newest first, with its reason and who added it', $own['adjustments']);
    check($own['vacation']['left'] === 10, 'and the balance they explain');
    expect(200, call('GET', '/api/time-off/summary?user_id=2', 'ana'), 'asking for herself by number works too');
    $viewed = expect(200, call('GET', '/api/time-off/summary?user_id=2', 'viewer'), 'a viewer reads an assigned person');
    check($viewed['vacation']['left'] === 10 && array_column($viewed['adjustments'], 'reason') === [null, null], 'but not the reasons', $viewed['adjustments']);
    expect(403, call('GET', '/api/time-off/summary?user_id=3', 'viewer'), 'a viewer cannot read someone else');
    expect(403, call('GET', '/api/time-off/summary?user_id=3', 'ana'), 'nor can an employee');
    expect(403, call('GET', '/api/time-off/summary', 'viewer'), 'a viewer has no time off of their own');
    expect(422, call('GET', '/api/time-off/summary?user_id=two', 'admin'), 'a person is named by number in a summary too');

    // From the first day: Luis's exception gives him 12 days on his start date.
    $luis = expect(200, call('PUT', '/api/time-off/people/3', 'admin', details('2026-02-02', [1, 2, 3, 4, 5], 'from_start')), 'an administrator gives Luis his own rule');
    check($luis['employment']['rule'] === 'from_start' && $luis['employment']['service'] === ['years' => 0, 'months' => 10]
        && $luis['vacation']['current'] === ['year' => 1, 'date' => '2026-02-02', 'days' => 12, 'use_by' => '2027-08-02']
        && $luis['vacation']['next']['date'] === '2027-02-02' && $luis['vacation']['left'] === 12,
        'from the first day, the first 12 days arrive on the start date', $luis);
    $ahead = expect(200, call('GET', '/api/time-off/calendar?from=2026-01-01&to=2027-12-31', 'luis'), 'Luis reads two years of his calendar');
    check($ahead['events'] === [['date' => '2026-02-02', 'kind' => 'start', 'days' => 12], ['date' => '2027-02-02', 'kind' => 'anniversary', 'years' => 1, 'days' => 14],
        ['date' => '2027-08-02', 'kind' => 'due', 'year' => 1, 'days' => 12]], 'from the first day, each anniversary brings the next year’s days', $ahead['events']);

    // The company rule: switching it moves everyone who follows it, not Luis.
    expect(422, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'never']), 'the company rule must be one of the two');
    expect(422, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'from_start', 'note' => 'x']), 'and comes alone');
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'from_start']), 'an administrator changes the company rule');
    $ahead = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her balance under the new rule');
    check($ahead['company_rule'] === 'from_start' && $ahead['employment']['rule'] === 'from_start' && $ahead['vacation']['granted'] === 60
        && $ahead['vacation']['current']['days'] === 18 && $ahead['vacation']['left'] === 28, 'someone who follows the company rule moves with it', $ahead['vacation']);
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'after_year']), 'and changes it back');
    expect(200, call('PUT', '/api/time-off/people/3', 'admin', details('2026-02-02', [1, 2, 3, 4, 5], 'after_year')), 'a person can be pinned to the law');
    $pinned = expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'from_start']), 'with the company a year ahead');
    $luis = expect(200, call('GET', '/api/time-off/summary?user_id=3', 'admin'), 'an administrator reads Luis');
    check($luis['employment']['rule'] === 'after_year' && $luis['vacation']['current'] === null && $luis['vacation']['left'] === 0
        && $luis['vacation']['next']['days'] === 12, 'someone with their own rule keeps it', $luis['vacation']);
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'after_year']), 'the company goes back to the law');

    // A start on 29 February, working Monday to Saturday.
    $sofia = expect(200, call('PUT', '/api/time-off/people/6', 'admin', details('2024-02-29', [1, 2, 3, 4, 5, 6])), 'an administrator sets a 29 February start');
    check($sofia['vacation']['current'] === ['year' => 2, 'date' => '2026-02-28', 'days' => 14, 'use_by' => '2026-08-28'] && $sofia['vacation']['left'] === 26
        && $sofia['employment']['work_days'] === [1, 2, 3, 4, 5, 6], 'her days arrive on 28 February', $sofia['vacation']);

    // The Administration tab.
    $people = expect(200, call('GET', '/api/time-off/people', 'admin'), 'an administrator lists everyone');
    check(array_column($people['people'], 'name') === ['Ana Torres', 'Elena García', 'Luis Ramírez', 'Sofía Méndez'],
        'the list has the active administrators and employees, by name', array_column($people['people'], 'name'));
    $rows = array_column($people['people'], null, 'id');
    check($rows[2]['vacation']['left'] === 10 && $rows[2]['vacation']['current']['days'] === 16 && !isset($rows[2]['vacation']['grants'])
        && $rows[1]['employment'] === null && $rows[3]['employment']['vacation_rule'] === 'after_year' && $people['company_rule'] === 'after_year',
        'each row has the details and balance, or nothing yet', $people);

    // Someone deactivated drops out.
    $pdo->exec('UPDATE users SET is_active = 0 WHERE id = 6');
    expect(404, call('GET', '/api/time-off/summary?user_id=6', 'admin'), 'a deactivated person has no summary');
    check(!in_array(6, array_column(expect(200, call('GET', '/api/time-off/people', 'admin'), 'the list reloads')['people'], 'id'), true), 'and leaves the list');

    // Stage 2. The kinds of permission: the starting list, on offer to everyone signed in.
    $kinds = expect(200, call('GET', '/api/time-off/kinds', 'ana'), 'an employee lists the kinds of permission');
    check(array_column($kinds['kinds'], 'name') === ['Bereavement', 'Maternity', 'Medical appointment', 'Paternity', 'Personal', 'Sick leave'],
        'the starting kinds come from the migration, once, by name', $kinds);
    $kindIds = array_column($kinds['kinds'], 'id', 'name');
    check(array_column($kinds['kinds'], null, 'name')['Paternity'] === ['id' => $kindIds['Paternity'], 'name' => 'Paternity', 'paid' => true, 'uses' => 'none',
        'days' => 5, 'day_unit' => 'working', 'note' => 'Article 132 of the Ley Federal del Trabajo', 'active' => true], 'each kind says whether it’s paid, what it uses and how long it lasts');
    expect(403, call('GET', '/api/time-off/kinds?all=1', 'ana'), 'only administrators see retired kinds');
    expect(403, call('POST', '/api/time-off/kinds', 'ana', kind('Wedding', true)), 'only administrators add kinds');
    expect(419, call('POST', '/api/time-off/kinds', 'admin', kind('Wedding', true), 'wrong'), 'adding a kind needs the CSRF token');
    $moving = expect(201, call('POST', '/api/time-off/kinds', 'admin', kind('Moving house', false, 'vacation', 1, 'working')), 'an administrator adds a kind that uses vacation days')['kind'];
    check($moving === ['id' => $moving['id'], 'name' => 'Moving house', 'paid' => false, 'uses' => 'vacation', 'days' => 1, 'day_unit' => 'working',
        'note' => 'A company benefit', 'active' => true], 'the new kind comes back whole', $moving);
    $invalid = [
        'a name in use' => kind('Personal', false), 'no name' => kind(' ', false), 'a name over 60 characters' => kind(str_repeat('a', 61), false),
        'paid as a number' => ['paid' => 1] + kind('Wedding', true), 'an unknown use' => kind('Wedding', true, 'banked'),
        'no days' => kind('Wedding', true, 'none', 0, 'working'), 'over a year' => kind('Wedding', true, 'none', 367, 'working'),
        'days with no unit' => kind('Wedding', true, 'none', 3), 'a unit with no days' => kind('Wedding', true, 'none', null, 'calendar'),
        'active as text' => ['active' => 'yes'] + kind('Wedding', true), 'an unknown field' => kind('Wedding', true) + ['color' => 'red'],
    ];
    foreach ($invalid as $what => $body) expect(422, call('POST', '/api/time-off/kinds', 'admin', $body), "a kind refuses $what");
    expect(404, call('PUT', '/api/time-off/kinds/999', 'admin', kind('Wedding', true)), 'changing a kind that does not exist');

    // The count before sending: Ana has 10 days, and 21 to 31 December uses 8 of them.
    $count = expect(200, preview('ana', vacation('2026-12-21', '2026-12-31')), 'Ana previews her December vacation');
    check($count['days'] === 8 && $count['minutes'] === null && count($count['dates']) === 8 && $count['uses_vacation'] === true
        && array_column($count['skipped'], 'why') === ['official', 'rest', 'rest'] && $count['skipped'][0]['name'] === 'Christmas Day'
        && $count['left'] === 10 && $count['left_after'] === 2 && $count['due_after'] === ['year' => 3, 'days' => 2, 'use_by' => '2027-04-14']
        && $count['warning'] === null && $count['problem'] === null, 'the preview counts 8 days, names what it skips and leaves 2', $count);
    $problems = [
        "Saturday 5 December 2026 isn’t one of your working days." => vacation('2026-12-05'),
        'Friday 25 December 2026 is an official rest day: Christmas Day.' => vacation('2026-12-25'),
        'Those dates are all rest days or days off, so there’s nothing to ask for.' => vacation('2026-12-26', '2026-12-27'),
        'That’s 11 days, and you have 10 days left.' => vacation('2027-01-04', '2027-01-18'),
    ];
    foreach ($problems as $problem => $fields) {
        $said = expect(200, preview('ana', $fields), "Ana previews {$fields['start_date']}")['problem'];
        check($said === $problem, "the preview says: $problem", $said);
    }
    check(expect(200, preview('luis', vacation('2027-01-04')), 'Luis previews a day')['problem'] === 'That’s 1 day, and you have 0 days left.', 'Luis has no days yet');
    check(expect(200, preview('admin', vacation('2027-01-04')), 'Elena previews a day')['problem'] === 'Your start date isn’t in Tracker yet, so there are no vacation days to use.',
        'without a start date there is no vacation to use');
    $invalid = [
        'vacation before today' => vacation('2026-12-02'), 'vacation for part of a day' => vacation('2026-12-09') + ['start_time' => '10:00', 'end_time' => '12:00'],
        'a permission with no kind' => ['type' => 'permission', 'start_date' => '2026-12-09'], 'vacation with a kind' => vacation('2026-12-09') + ['kind_id' => 1],
        'a kind that does not exist' => permission(999, '2026-12-09'), 'an end before the start' => vacation('2026-12-10', '2026-12-09'),
        'a permission over 30 days ago' => permission($kindIds['Personal'], '2026-11-02'), 'more than two years ahead' => vacation('2028-12-01', '2028-12-04'),
        'over 366 days' => permission($kindIds['Maternity'], '2027-01-01', '2028-01-02'), 'one time only' => ['start_time' => '10:00'] + permission($kindIds['Personal'], '2026-12-09'),
        'an end time before the start' => permission($kindIds['Personal'], '2026-12-09', null, '12:00', '10:00'),
        'part of a day over two dates' => permission($kindIds['Personal'], '2026-12-09', '2026-12-10', '10:00', '12:00'),
        'an unknown type' => ['type' => 'holiday', 'start_date' => '2026-12-09'], 'a date that does not exist' => vacation('2026-12-32'),
    ];
    foreach ($invalid as $what => $fields) expect(422, preview('ana', $fields), "the preview refuses $what");
    check(expect(200, preview('ana', permission($kindIds['Personal'], '2026-11-03')), 'a permission 30 days back')['problem'] === null, 'a permission can be up to 30 days back');
    expect(403, preview('viewer', vacation('2026-12-21')), 'viewers have no time off to ask for');

    // Sending it: the request waits for approval, and its days come off the balance at once.
    expect(403, call('POST', '/api/time-off/requests', 'viewer', vacation('2026-12-21', '2026-12-31')), 'a viewer cannot send a request');
    expect(419, call('POST', '/api/time-off/requests', 'ana', vacation('2026-12-21', '2026-12-31'), 'wrong'), 'sending a request needs the CSRF token');
    expect(422, call('POST', '/api/time-off/requests', 'ana', vacation('2026-12-21', '2026-12-31') + ['user_id' => 3]), 'a request is always for yourself');
    expect(422, call('POST', '/api/time-off/requests', 'ana', vacation('2026-12-21', '2026-12-31') + ['note' => str_repeat('a', 201)]), 'a reason has at most 200 characters');
    expect(422, call('POST', '/api/time-off/requests', 'luis', vacation('2027-01-04')), 'a request over the balance is refused');
    $december = expect(201, call('POST', '/api/time-off/requests', 'ana', vacation('2026-12-21', '2026-12-31') + ['note' => 'Family trip']), 'Ana sends her request')['request'];
    check($december['user_id'] === 2 && $december['type'] === 'vacation' && $december['kind'] === null && $december['status'] === 'pending'
        && $december['days'] === 8 && $december['note'] === 'Family trip' && $december['decided_by'] === null && !isset($december['skipped']),
        'it waits for approval, with its days counted', $december);
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her balance');
    check($own['vacation']['used'] === 8 && $own['vacation']['left'] === 2 && array_column($own['requests'], 'id') === [$december['id']],
        'the days come off her balance while it waits', $own['vacation']);
    $again = expect(422, call('POST', '/api/time-off/requests', 'ana', vacation('2026-12-28', '2027-01-04')), 'asking for the same days twice');
    check($again['error'] === 'You’ve already asked for time off on Monday 28 December 2026.', 'is refused, naming the first day they share', $again);

    // Approval: only administrators, once.
    expect(403, call('GET', '/api/time-off/requests', 'ana'), 'an employee cannot list what waits for approval');
    expect(403, call('POST', "/api/time-off/requests/{$december['id']}/approve", 'ana'), 'nor approve her own request');
    $waiting = expect(200, call('GET', '/api/time-off/requests', 'admin'), 'an administrator lists what waits');
    check(array_column($waiting['requests'], 'id') === [$december['id']] && $waiting['requests'][0]['left'] === 2 && $waiting['requests'][0]['note'] === 'Family trip'
        && $waiting['requests'][0]['person'] === 'Ana Torres', 'each request shows who sent it, the reason and what she will have left', $waiting);
    $approved = expect(200, call('POST', "/api/time-off/requests/{$december['id']}/approve", 'admin'), 'an administrator approves it')['request'];
    check($approved['status'] === 'approved' && $approved['decided_by'] === 'Elena García' && $approved['decided_at'] !== null, 'the request is approved, by her', $approved);
    check(expect(422, call('POST', "/api/time-off/requests/{$december['id']}/decline", 'admin'), 'deciding twice')['error'] === 'This request is already approved', 'is refused');
    expect(404, call('POST', '/api/time-off/requests/999/approve', 'admin'), 'approving a request that does not exist');
    check(expect(200, call('GET', '/api/time-off/requests', 'admin'), 'the list reloads')['requests'] === [], 'and nothing waits now');
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her balance again');
    check($own['vacation']['left'] === 2 && $own['requests'][0]['status'] === 'approved', 'the balance stays as it was, and her request shows approved');
    $month = expect(200, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31', 'ana'), 'Ana reads December');
    check(count($month['requests']) === 1 && $month['requests'][0]['status'] === 'approved' && $month['requests'][0]['dates'] === $count['dates']
        && $month['days_off'] === [] && !array_key_exists('note', $month['requests'][0]), 'the calendar shows the approved days, without the reason', $month);

    // A company day off inside the approved vacation gives that day back.
    expect(403, call('POST', '/api/time-off/days-off', 'ana', ['start_date' => '2026-12-24', 'name' => 'Christmas Eve', 'kind' => 'company']), 'only administrators add days off');
    $eve = expect(201, call('POST', '/api/time-off/days-off', 'admin', ['start_date' => '2026-12-24', 'name' => 'Christmas Eve', 'kind' => 'company']), 'an administrator adds Christmas Eve');
    check(count($eve['days_off']) === 1 && $eve['days_off'][0]['date'] === '2026-12-24' && $eve['days_off'][0]['kind'] === 'company', 'the day off comes back', $eve);
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her balance after the day off');
    check($own['vacation']['used'] === 7 && $own['vacation']['left'] === 3 && $own['requests'][0]['days'] === 7, 'her vacation now uses 7 days, and she has 3', $own['vacation']);
    $month = expect(200, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31', 'ana'), 'Ana reads December again');
    check(array_column($month['days_off'], 'name') === ['Christmas Eve'] && !in_array('2026-12-24', $month['requests'][0]['dates'], true), 'the calendar shows the day off', $month);
    $refusals = [
        'Friday 25 December 2026 is already an official rest day: Christmas Day' => ['start_date' => '2026-12-25', 'name' => 'Christmas', 'kind' => 'company'],
        'Thursday 24 December 2026 is already a day off: Christmas Eve' => ['start_date' => '2026-12-24', 'name' => 'Eve', 'kind' => 'company'],
        'Every date in that range is already a day off' => ['start_date' => '2026-12-24', 'end_date' => '2026-12-25', 'name' => 'Eve', 'kind' => 'company'],
    ];
    foreach ($refusals as $error => $body) check(expect(422, call('POST', '/api/time-off/days-off', 'admin', $body), "adding $error")['error'] === $error, "a day off is refused: $error");
    $invalid = [
        'an unknown kind' => ['start_date' => '2027-01-04', 'name' => 'Day', 'kind' => 'holiday'], 'no name' => ['start_date' => '2027-01-04', 'name' => '', 'kind' => 'company'],
        'over 31 days' => ['start_date' => '2027-01-01', 'end_date' => '2027-02-01', 'name' => 'Day', 'kind' => 'company'],
        'an end before the start' => ['start_date' => '2027-01-04', 'end_date' => '2027-01-03', 'name' => 'Day', 'kind' => 'company'],
        'an unknown field' => ['start_date' => '2027-01-04', 'name' => 'Day', 'kind' => 'company', 'paid' => true],
    ];
    foreach ($invalid as $what => $body) expect(422, call('POST', '/api/time-off/days-off', 'admin', $body), "a day off refuses $what");
    $holy = expect(201, call('POST', '/api/time-off/days-off', 'admin', ['start_date' => '2027-03-25', 'end_date' => '2027-03-26', 'name' => 'Holy Thursday and Good Friday', 'kind' => 'company']), 'two days off at once');
    check(array_column($holy['days_off'], 'date') === ['2027-03-25', '2027-03-26'], 'a range adds each date', $holy);
    expect(201, call('POST', '/api/time-off/days-off', 'admin', ['start_date' => '2027-06-06', 'name' => 'Federal elections', 'kind' => 'election']), 'an election day');
    $year = expect(200, call('GET', '/api/time-off/days-off?year=2027', 'viewer'), 'anyone signed in lists a year’s days off');
    check(array_column($year['days_off'], 'kind') === ['company', 'company', 'election'] && $year['year'] === 2027, 'the year has its days off in order', $year);
    expect(422, call('GET', '/api/time-off/days-off?year=1999', 'ana'), 'days off cover 2000 to 2100');
    expect(422, call('GET', '/api/time-off/days-off', 'ana'), 'and need a year');

    // Permissions: part of a day, and the kinds' rules.
    $part = expect(200, preview('ana', permission($kindIds['Medical appointment'], '2026-12-09', null, '10:00', '12:00')), 'Ana previews two hours off');
    check($part['days'] === null && $part['minutes'] === 120 && $part['dates'] === ['2026-12-09'] && $part['uses_vacation'] === false
        && $part['left'] === null && $part['problem'] === null, 'part of a day counts minutes and uses no vacation days', $part);
    $dentist = expect(201, call('POST', '/api/time-off/requests', 'ana', permission($kindIds['Medical appointment'], '2026-12-09', null, '10:00', '12:00') + ['note' => 'Dentist']),
        'Ana asks for two hours')['request'];
    check($dentist['kind']['name'] === 'Medical appointment' && $dentist['kind']['paid'] === true && $dentist['start_time'] === '10:00' && $dentist['minutes'] === 120,
        'the request names its kind and times', $dentist);
    check(expect(200, preview('ana', permission($kindIds['Personal'], '2026-12-09', null, '11:00', '13:00')), 'an overlapping time')['problem']
        === 'You’ve already asked for time off on Wednesday 9 December 2026.', 'times that overlap are refused');
    check(expect(200, preview('ana', permission($kindIds['Personal'], '2026-12-09', null, '12:00', '14:00')), 'the next two hours')['problem'] === null, 'times that only touch are fine');
    $error = expect(422, preview('ana', permission($moving['id'], '2026-12-11', null, '10:00', '12:00')), 'part of a day of a kind that uses vacation')['error'];
    check($error === 'Moving house uses vacation days, so it’s taken in whole days', 'is refused', $error);
    $two = expect(200, preview('ana', permission($moving['id'], '2026-12-10', '2026-12-11')), 'two days of moving house');
    check($two['uses_vacation'] === true && $two['left'] === 3 && $two['left_after'] === 1 && $two['warning'] === 'Moving house is usually 1 working day, and this is 2.',
        'a kind that uses vacation days counts them, and warns when it runs long', $two);
    check(expect(200, preview('luis', permission($kindIds['Paternity'], '2027-01-04', '2027-01-11')), 'six days of paternity')['warning']
        === 'Paternity is usually 5 working days, and this is 6.', 'the usual length is in working days');
    check(expect(200, preview('luis', permission($kindIds['Maternity'], '2027-01-04', '2027-03-29')), 'maternity')['warning']
        === 'Maternity is usually 84 days, and this is 85.', 'or in calendar days');

    // Cancelling: yours until it starts; an administrator's at any time.
    $move = expect(201, call('POST', '/api/time-off/requests', 'ana', permission($moving['id'], '2026-12-11')), 'Ana asks for a day to move house')['request'];
    check(expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her balance')['vacation']['left'] === 2, 'it takes a vacation day');
    expect(404, call('POST', "/api/time-off/requests/{$move['id']}/cancel", 'luis'), 'someone else cannot cancel it');
    expect(403, call('POST', "/api/time-off/requests/{$move['id']}/cancel", 'viewer'), 'nor can a viewer');
    $cancelled = expect(200, call('POST', "/api/time-off/requests/{$move['id']}/cancel", 'ana'), 'Ana cancels it before it starts')['request'];
    check($cancelled['status'] === 'cancelled' && $cancelled['cancelled_at'] !== null, 'the request is cancelled', $cancelled);
    check(expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her balance again')['vacation']['left'] === 3, 'and the day comes back');
    check(expect(422, call('POST', "/api/time-off/requests/{$move['id']}/cancel", 'ana'), 'cancelling twice')['error'] === 'This request is already cancelled', 'is refused');
    expect(422, call('POST', "/api/time-off/requests/{$move['id']}/approve", 'admin'), 'a cancelled request cannot be approved');
    $sick = expect(201, call('POST', '/api/time-off/requests', 'ana', permission($kindIds['Sick leave'], '2026-12-01')), 'Ana reports a sick day afterwards')['request'];
    check(expect(422, call('POST', "/api/time-off/requests/{$sick['id']}/cancel", 'ana'), 'cancelling a day that has passed')['error']
        === 'This request has started, so only an administrator can cancel it', 'is for administrators');
    expect(200, call('POST', "/api/time-off/requests/{$sick['id']}/decline", 'admin'), 'an administrator declines it');
    check(expect(422, call('POST', "/api/time-off/requests/{$sick['id']}/cancel", 'ana'), 'cancelling a declined request')['error'] === 'This request is already declined', 'is refused');
    $later = expect(201, call('POST', '/api/time-off/requests', 'ana', permission($kindIds['Personal'], '2026-12-03', null, '16:00', '17:00')), 'an hour later today')['request'];
    expect(200, call('POST', "/api/time-off/requests/{$later['id']}/cancel", 'ana'), 'can be cancelled at 14:10');
    $morning = expect(201, call('POST', '/api/time-off/requests', 'ana', permission($kindIds['Personal'], '2026-12-03', null, '09:00', '10:00')), 'an hour this morning')['request'];
    expect(422, call('POST', "/api/time-off/requests/{$morning['id']}/cancel", 'ana'), 'cannot, once it has started');
    expect(200, call('POST', "/api/time-off/requests/{$morning['id']}/cancel", 'admin'), 'but an administrator can');
    $personal = expect(201, call('POST', '/api/time-off/requests', 'luis', permission($kindIds['Personal'], '2027-01-08')), 'Luis asks for a day')['request'];
    check(expect(200, call('POST', "/api/time-off/requests/{$personal['id']}/decline", 'admin'), 'an administrator declines it')['request']['status'] === 'declined', 'it is declined');

    // Who sees what: the reason only the person and administrators, the kind of permission too.
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her requests');
    check(array_column($own['requests'], 'status') === ['approved', 'cancelled', 'pending', 'cancelled', 'cancelled', 'declined']
        && $own['requests'][2]['note'] === 'Dentist' && $own['requests'][2]['kind']['name'] === 'Medical appointment', 'she sees all her requests, newest first, with reasons', $own['requests']);
    $viewed = expect(200, call('GET', '/api/time-off/summary?user_id=2', 'viewer'), 'a viewer reads her requests');
    check(array_unique(array_column($viewed['requests'], 'note')) === [null] && array_unique(array_column($viewed['requests'], 'kind')) === [null]
        && $viewed['vacation']['left'] === 3, 'a viewer sees neither the reasons nor the kinds', $viewed['requests']);
    $month = expect(200, call('GET', '/api/time-off/calendar?from=2026-12-01&to=2026-12-31&user_id=2', 'viewer'), 'a viewer reads her December');
    check(array_column($month['requests'], 'type') === ['permission', 'vacation'] && $month['requests'][0]['kind'] === null, 'the calendar shows only what holds time', $month['requests']);
    $team = expect(200, call('GET', '/api/time-off/team?from=2026-12-01&to=2026-12-31', 'luis'), 'Luis reads who’s away');
    $people = array_column($team['people'], null, 'name');
    check(array_keys($people) === ['Ana Torres', 'Elena García', 'Luis Ramírez'] && $people['Elena García']['work_days'] === [1, 2, 3, 4, 5]
        && array_column($people['Ana Torres']['requests'], 'status') === ['pending', 'approved'] && $people['Ana Torres']['requests'][0]['kind'] === null
        && array_keys($people['Ana Torres']['requests'][0]) === ['id', 'user_id', 'type', 'kind', 'start_date', 'end_date', 'start_time', 'end_time', 'status', 'days', 'minutes', 'dates']
        && array_column($team['days_off'], 'name') === ['Christmas Eve'] && count($team['rest_days']) === 1,
        'the team view shows who’s away and the kind of time off, never the reason or the kind of permission', $team);
    $team = expect(200, call('GET', '/api/time-off/team?from=2026-12-01&to=2026-12-31', 'admin'), 'an administrator reads who’s away');
    check(array_column($team['people'], null, 'name')['Ana Torres']['requests'][0]['kind']['name'] === 'Medical appointment', 'administrators see the kind');
    $team = expect(200, call('GET', '/api/time-off/team?from=2026-12-01&to=2026-12-31', 'ana'), 'Ana reads who’s away');
    check(array_column($team['people'], null, 'name')['Ana Torres']['requests'][0]['kind']['name'] === 'Medical appointment', 'and so does she, for her own');
    $team = expect(200, call('GET', '/api/time-off/team?from=2026-12-01&to=2026-12-31', 'viewer'), 'a viewer reads who’s away');
    check(array_column($team['people'], 'name') === ['Ana Torres'], 'a viewer sees the people assigned to them', $team);
    expect(422, call('GET', '/api/time-off/team?from=2026-12-01&to=2027-03-02', 'ana'), 'the team view covers at most three months');

    // Retiring a kind keeps its requests, and what a kind uses can't change once it's been asked for.
    $retired = expect(200, call('PUT', "/api/time-off/kinds/{$moving['id']}", 'admin', kind('Moving house', false, 'vacation', 1, 'working', false)), 'an administrator retires a kind');
    check($retired['kind']['active'] === false, 'the kind is retired');
    check(!in_array('Moving house', array_column(expect(200, call('GET', '/api/time-off/kinds', 'ana'), 'the kinds on offer')['kinds'], 'name'), true), 'and is no longer offered');
    check(count(expect(200, call('GET', '/api/time-off/kinds?all=1', 'admin'), 'every kind')['kinds']) === 7, 'administrators still see it');
    expect(422, preview('ana', permission($moving['id'], '2026-12-14')), 'a retired kind cannot be asked for');
    check(expect(422, call('PUT', "/api/time-off/kinds/{$moving['id']}", 'admin', kind('Moving house', false)), 'changing what it uses')['error']
        === 'People have asked for Moving house already, so what it uses can’t change. Retire it and add a new kind instead.', 'is refused once someone has asked for it');
    expect(422, call('PUT', "/api/time-off/kinds/{$moving['id']}", 'admin', kind('Personal', false, 'vacation', 1, 'working', false)), 'a kind cannot take another’s name');

    // Removing a day off takes the day again; someone deactivated leaves the approvals.
    expect(403, call('DELETE', "/api/time-off/days-off/{$eve['days_off'][0]['id']}", 'ana'), 'only administrators remove days off');
    check(expect(200, call('DELETE', "/api/time-off/days-off/{$eve['days_off'][0]['id']}", 'admin'), 'an administrator removes Christmas Eve') === ['ok' => true], 'the day off is gone');
    expect(404, call('DELETE', "/api/time-off/days-off/{$eve['days_off'][0]['id']}", 'admin'), 'removing it twice');
    $rows = array_column(expect(200, call('GET', '/api/time-off/people', 'admin'), 'everyone’s balances')['people'], null, 'id');
    check($rows[2]['vacation']['used'] === 8 && $rows[2]['vacation']['left'] === 2, 'Ana’s vacation uses 8 days again, in Administration too', $rows[2]['vacation']);
    $pdo->exec("INSERT INTO time_off_requests (user_id, type, start_date, end_date, status, created_at) VALUES (5, 'vacation', '2027-01-04', '2027-01-04', 'pending', '2026-12-01 00:00:00')");
    check(array_column(expect(200, call('GET', '/api/time-off/requests', 'admin'), 'what waits')['requests'], 'id') === [$dentist['id']],
        'only active people’s requests wait for approval');

    // Vacation taken more than a year ago stays in the summary, since the balance counts it.
    $pdo->exec("INSERT INTO time_off_requests (user_id, type, start_date, end_date, status, created_at) VALUES
        (2, 'vacation', '2025-11-12', '2025-11-13', 'approved', '2025-11-01 00:00:00'), (2, 'vacation', '2025-06-02', '2025-06-02', 'declined', '2025-05-20 00:00:00')");
    $own = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her requests with an old vacation');
    check($own['vacation']['used'] === 10 && array_column($own['requests'], 'start_date')[count($own['requests']) - 1] === '2025-11-12'
        && !in_array('2025-06-02', array_column($own['requests'], 'start_date'), true),
        'an old vacation still listed with the days it uses, an old declined request not', array_column($own['requests'], 'start_date'));

    echo "All $checks time-off checks passed.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($directory . '/sessions/*') as $file) unlink($file);
    rmdir($directory . '/sessions');
    foreach (glob($directory . '/*') as $file) unlink($file);
    rmdir($directory);
}
