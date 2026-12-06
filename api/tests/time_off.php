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
check($balance === ['granted' => 42, 'adjusted' => -36, 'left' => 6, 'due' => [['year' => 3, 'days' => 6, 'use_by' => '2027-04-14']]],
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
check(TimeOffRules::balance([], []) === ['granted' => 0, 'adjusted' => 0, 'left' => 0, 'due' => []], 'no grants and no adjustments leave nothing');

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
  days INTEGER NOT NULL, effective_date TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);");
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
    array_merge(getenv(), ['TRACKER_USER_TEST_DIR' => $directory, 'TRACKER_USER_TEST_TOKEN' => $token, 'TRACKER_TEST_TODAY' => '2026-12-03']));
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

    echo "All $checks time-off checks passed.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($directory . '/sessions/*') as $file) unlink($file);
    rmdir($directory . '/sessions');
    foreach (glob($directory . '/*') as $file) unlink($file);
    rmdir($directory);
}
