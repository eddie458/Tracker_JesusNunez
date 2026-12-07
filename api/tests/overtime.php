<?php
declare(strict_types=1);
// Overtime and banked time: the article 66 to 68 rules, then the API over disposable SQLite and
// real HTTP. Never loads api/.env or touches a real database.
require __DIR__ . '/time_off_fixture.php';

// The reform's limits, as migration 007 adds them.
$limits = [
    ['starts_on' => '2026-05-01', 'week_hours' => 48, 'double_hours' => 9, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4],
    ['starts_on' => '2027-01-01', 'week_hours' => 46, 'double_hours' => 9, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4],
    ['starts_on' => '2028-01-01', 'week_hours' => 44, 'double_hours' => 10, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4],
    ['starts_on' => '2029-01-01', 'week_hours' => 42, 'double_hours' => 11, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4],
    ['starts_on' => '2030-01-01', 'week_hours' => 40, 'double_hours' => 12, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4],
];
function entry(int $id, string $date, string $start, string $end): array {
    return ['id' => $id, 'date' => $date, 'start_time' => $start, 'end_time' => $end];
}

// Weeks run from Monday to Sunday.
check(TimeOffRules::weekStart('2026-12-03') === '2026-11-30' && TimeOffRules::weekStart('2026-11-30') === '2026-11-30'
    && TimeOffRules::weekStart('2026-12-06') === '2026-11-30' && TimeOffRules::weekStart('2027-01-01') === '2026-12-28',
    'a week starts on its Monday, across months and years');

// The limits in force on a date: the latest set that has started.
check(TimeOffRules::limitsOn($limits, '2026-12-03')['double_hours'] === 9 && TimeOffRules::limitsOn($limits, '2027-06-07')['week_hours'] === 46
    && TimeOffRules::limitsOn($limits, '2028-01-03')['double_hours'] === 10 && TimeOffRules::limitsOn($limits, '2031-03-03')['double_hours'] === 12,
    'the limits in force are the latest set to have started: 9 double-rate hours in 2026 and 2027, 10 in 2028, 12 from 2030');
check(TimeOffRules::limitsOn($limits, '2026-01-05')['starts_on'] === '2026-05-01' && TimeOffRules::limitsOn([], '2026-12-03') === TimeOffRules::DEFAULT_LIMITS,
    'before the first set, the first applies, and with none, the reform’s');

// The week's split: the first 9 hours double, the rest triple, in date and time order.
$week = [entry(1, '2026-11-30', '18:00', '21:00'), entry(2, '2026-12-01', '18:00', '21:00'), entry(3, '2026-12-02', '18:00', '21:00'), entry(4, '2026-12-03', '17:00', '19:00')];
$split = TimeOffRules::splitWeek($week, $limits);
check($split === [1 => ['double' => 180, 'triple' => 0], 2 => ['double' => 180, 'triple' => 0], 3 => ['double' => 180, 'triple' => 0], 4 => ['double' => 0, 'triple' => 120]],
    'a week with 11 overtime hours has 9 at double pay and 2 at triple', $split);
$split = TimeOffRules::splitWeek([entry(5, '2026-11-30', '17:00', '21:00'), entry(6, '2026-12-01', '17:00', '21:00'), entry(7, '2026-12-02', '18:00', '21:00')], $limits);
check($split[7] === ['double' => 60, 'triple' => 120], 'an entry that crosses the ninth hour splits between the two', $split);
check(TimeOffRules::splitWeek([entry(8, '2028-01-03', '17:00', '21:00'), entry(9, '2028-01-04', '17:00', '21:00'), entry(10, '2028-01-05', '18:00', '21:00')], $limits)[10]
    === ['double' => 120, 'triple' => 60], 'in 2028 the tenth hour is still double');
check(TimeOffRules::splitWeek([entry(11, '2026-12-31', '18:00', '21:00')], [$limits[0], ['starts_on' => '2026-12-30', 'week_hours' => 48, 'double_hours' => 1,
    'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4]])[11] === ['double' => 180, 'triple' => 0], 'a week keeps the limits in force on its Monday');
check(TimeOffRules::splitWeek([], $limits) === [], 'a week with no overtime splits into nothing');

// Banked time from the split: 2 hours off for each double-rate hour and 3 for each triple-rate
// one, or hour for hour.
check(TimeOffRules::banked(['double' => 180, 'triple' => 0], 'pay_rate') === 360 && TimeOffRules::banked(['double' => 60, 'triple' => 120], 'pay_rate') === 480
    && TimeOffRules::banked(['double' => 60, 'triple' => 120], 'hour_for_hour') === 180, 'saved overtime banks at the pay rate, or hour for hour');

// Warnings where a week goes past the law.
$long = [entry(1, '2026-11-30', '17:00', '22:00')];
check(TimeOffRules::overtimeWarnings($long[0], $long, $limits, 480) === ['More than the 4 hours of overtime a day the law allows',
    'More than the 12 hours of work a day the law allows, counting the working day'], 'five hours after an 8-hour day passes both daily limits');
$four = [entry(1, '2026-11-30', '17:00', '21:00')];
check(TimeOffRules::overtimeWarnings($four[0], $four, $limits, 480) === [], 'four hours after an 8-hour day is within the law');
check(TimeOffRules::overtimeWarnings($four[0], $four, $limits, 540) === ['More than the 12 hours of work a day the law allows, counting the working day'],
    'but not after a 9-hour day');
$five = array_map(fn($day) => entry($day, "2026-12-0$day", '18:00', '19:00'), [1, 2, 3, 4, 5]);
check(TimeOffRules::overtimeWarnings($five[3], $five, $limits, 480) === [] && TimeOffRules::overtimeWarnings($five[4], $five, $limits, 480)
    === ['Overtime on more than the 4 days a week the law allows'], 'a fifth day of overtime in a week is flagged, the first four not');
$many = [entry(1, '2026-11-30', '17:00', '21:00'), entry(2, '2026-12-01', '17:00', '21:00'), entry(3, '2026-12-02', '17:00', '21:00'), entry(4, '2026-12-03', '17:00', '19:00')];
check(TimeOffRules::overtimeWarnings($many[3], $many, $limits, 480) === ['More than the 13 hours of overtime a week the law allows']
    && TimeOffRules::overtimeWarnings($many[2], $many, $limits, 480) === [], 'more than 13 hours of overtime in a week is flagged from the entry that passes them');

// Durations as the app writes them.
check(TimeOffRules::duration(480) === '8h' && TimeOffRules::duration(90) === '1h 30m' && TimeOffRules::duration(65) === '1h 05m'
    && TimeOffRules::duration(45) === '45m' && TimeOffRules::duration(-240) === '−4h' && TimeOffRules::duration(0) === '0m', 'durations read 8h, 1h 30m, 45m and −4h');

echo "Rules: $checks checks passed.\n";

// The API, over real HTTP and sessions, with a disposable SQLite database and today fixed at
// Thursday 3 December 2026. Everyone is fictional.
startTimeOff();
$empty = ['saved' => 0, 'adjusted' => 0, 'waiting' => 0, 'used' => 0, 'requested' => 0, 'left' => 0];
// Overtime's fields, for a preview's query string or an entry's body.
function overtime(string $date, string $start, string $end, string $compensation = 'paid', ?int $task = null): array {
    return ['date' => $date, 'start_time' => $start, 'end_time' => $end, 'compensation' => $compensation] + ($task === null ? [] : ['task_id' => $task]);
}
function previewOvertime(string $client, array $fields): array {
    return call('GET', '/api/time-off/overtime/preview?' . http_build_query($fields), $client);
}
function logOvertime(string $client, array $fields, string $message): array {
    return expect(201, call('POST', '/api/time-off/overtime', $client, $fields), $message)['overtime'];
}
// A task someone logged, and its minutes on each day.
function task(int $userId, string $name, string $start, string $end): int {
    global $pdo;
    $minutes = intdiv(strtotime("$end UTC") - strtotime("$start UTC"), 60);
    $pdo->prepare('INSERT INTO tasks (user_id, name, start_datetime, end_datetime, duration_minutes) VALUES (?, ?, ?, ?, ?)')
        ->execute([$userId, $name, "$start:00", "$end:00", $minutes]);
    $id = (int) $pdo->lastInsertId();
    for ($from = strtotime("$start UTC"), $to = strtotime("$end UTC"); $from < $to; $from = $next) {
        $next = min($to, strtotime(gmdate('Y-m-d', $from) . ' UTC +1 day'));
        $pdo->prepare('INSERT INTO task_day_hours (task_id, user_id, work_date, minutes) VALUES (?, ?, ?, ?)')
            ->execute([$id, $userId, gmdate('Y-m-d', $from), intdiv($next - $from, 60)]);
    }
    return $id;
}
function limits(string $start, int $week, int $double, int $triple = 4, int $day = 4, int $days = 4): array {
    return ['starts_on' => $start, 'week_hours' => $week, 'double_hours' => $double, 'triple_hours' => $triple, 'day_hours' => $day, 'week_days' => $days];
}
function shown(array $entries): array {
    return array_map(fn($entry) => [$entry['date'], $entry['double'], $entry['triple'], $entry['banked'], $entry['status']], $entries);
}

try {
    foreach (['admin', 'ana', 'luis', 'viewer', 'sofia'] as $client) {
        expect(200, call('POST', '/api/auth/login', $client, ['email' => "$client@example.com", 'password' => 'TestOnly123!']), "$client signs in");
    }
    expect(401, call('GET', '/api/time-off/overtime/preview?' . http_build_query(overtime('2026-12-01', '18:00', '20:00')), 'anonymous'), 'signed-out visitors preview no overtime');

    // The reform's limits, added once though migration 007 ran twice.
    $people = expect(200, call('GET', '/api/time-off/people', 'admin'), 'an administrator lists everyone');
    check(array_map(fn($set) => array_diff_key($set, ['id' => 0]), $people['overtime_limits']) === $limits, 'the reform’s five sets of limits are there once', $people['overtime_limits']);
    check($people['overtime_saving'] === 'pay_rate', 'overtime is saved as time off at the pay rate until the company changes it');
    check(array_column($people['people'], 'bank', 'name')['Ana Torres'] === $empty, 'nobody has banked time yet');

    // The details: Ana started in 2023 on an 8-hour day; Sofía works a 7-hour night shift.
    $ana = expect(200, call('PUT', '/api/time-off/people/2', 'admin', ['start_date' => '2023-10-14', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null]),
        'an administrator sets Ana’s start date');
    check($ana['employment']['day_minutes'] === 480, 'a working day is 8 hours unless set');
    expect(200, call('PUT', '/api/time-off/people/3', 'admin', ['start_date' => '2025-02-03', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null]), 'and Luis’s');
    $sofia = expect(200, call('PUT', '/api/time-off/people/6', 'admin', ['start_date' => '2026-11-16', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null, 'day_minutes' => 420]),
        'and Sofía’s, with a 7-hour night shift');
    check($sofia['employment']['day_minutes'] === 420, 'a working day can be shorter');
    foreach ([[50, 'under an hour'], [735, 'over 12 hours'], [430, 'not in quarter hours'], ['420', 'not a number']] as [$value, $why]) {
        expect(422, call('PUT', '/api/time-off/people/6', 'admin', ['start_date' => '2026-11-16', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null,
            'day_minutes' => $value]), "a working day $why is refused");
    }
    $kept = expect(200, call('PUT', '/api/time-off/people/6', 'admin', ['start_date' => '2026-11-16', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null]),
        'saving details without the working day’s length');
    check($kept['employment']['day_minutes'] === 420, 'keeps the length set before');

    // Who can log overtime: administrators and employees, for themselves.
    expect(403, previewOvertime('viewer', overtime('2026-12-01', '18:00', '20:00')), 'a viewer has no overtime to preview');
    expect(403, call('POST', '/api/time-off/overtime', 'viewer', overtime('2026-12-01', '18:00', '20:00')), 'or to log');
    expect(419, call('POST', '/api/time-off/overtime', 'ana', overtime('2026-12-01', '18:00', '20:00'), 'wrong'), 'logging overtime needs the CSRF token');
    $lunch = task(3, 'Inventory count', '2026-12-01 09:00', '2026-12-01 18:00');
    foreach ([[overtime('2026-11-02', '18:00', '20:00'), 'more than 30 days ago'], [overtime('2027-01-03', '18:00', '20:00'), 'more than 30 days ahead'],
        [overtime('2026-12-01', '20:00', '18:00'), 'that ends before it starts'], [overtime('2026-12-01', '18:00', '18:00'), 'that ends as it starts'],
        [overtime('2026-12-01', '18:00', '20:00', 'cash'), 'paid in cash'], [overtime('2026-12-01', '18:00', '20:00', 'paid', $lunch), 'from someone else’s task'],
        [['date' => '2026-12-01', 'start_time' => '18:00', 'end_time' => '20:00'], 'with no compensation']] as [$fields, $what]) {
        expect(422, previewOvertime('ana', $fields), "a preview refuses overtime $what");
    }
    expect(422, call('POST', '/api/time-off/overtime', 'ana', overtime('2026-12-01', '18:00', '20:00') + ['status' => 'approved']), 'an entry can’t set its own status');

    // The done-when case: Ana's 11 hours in the week of 30 November split into 9 double and 2
    // triple, and what she saves goes to her banked time.
    $first = expect(200, previewOvertime('ana', overtime('2026-11-30', '18:00', '21:00')), 'Ana previews three hours on Monday');
    check($first === ['minutes' => 180, 'double' => 180, 'triple' => 0, 'banked' => 360, 'saving' => 'pay_rate',
        'week' => ['from' => '2026-11-30', 'to' => '2026-12-06', 'double' => 180, 'triple' => 0, 'double_limit' => 540], 'warnings' => [], 'problem' => null],
        'paid at double, with the week so far and what saving it would bank instead', $first);
    $report = task(2, 'Quarterly report', '2026-11-30 09:00', '2026-11-30 21:30');
    $monday = logOvertime('ana', overtime('2026-11-30', '18:00', '21:00', 'paid', $report), 'Ana logs it from her task');
    check($monday['status'] === 'pending' && $monday['task'] === ['id' => $report, 'name' => 'Quarterly report'] && $monday['double'] === 180
        && $monday['person'] === 'Ana Torres' && $monday['banked'] === null && $monday['decided_by'] === null, 'it waits for approval, linked to the task', $monday);
    $saved = expect(200, previewOvertime('ana', overtime('2026-12-01', '18:00', '21:00', 'saved')), 'she previews saving Tuesday’s three hours');
    check($saved['banked'] === 360 && $saved['week']['double'] === 360, 'saved at double pay, three hours add six to her banked time', $saved);
    $tuesday = logOvertime('ana', overtime('2026-12-01', '18:00', '21:00', 'saved'), 'Ana saves Tuesday’s');
    $wednesday = logOvertime('ana', overtime('2026-12-02', '18:00', '21:00'), 'and is paid Wednesday’s');
    $last = expect(200, previewOvertime('ana', overtime('2026-12-03', '17:00', '19:00', 'saved')), 'she previews two more hours today');
    check($last['double'] === 0 && $last['triple'] === 120 && $last['banked'] === 360 && $last['week'] === ['from' => '2026-11-30', 'to' => '2026-12-06',
        'double' => 540, 'triple' => 120, 'double_limit' => 540] && $last['warnings'] === [], 'past nine hours they’re at triple pay, and add six hours saved', $last);
    $thursday = logOvertime('ana', overtime('2026-12-03', '17:00', '19:00', 'saved'), 'Ana saves them');
    $overlap = expect(422, call('POST', '/api/time-off/overtime', 'ana', overtime('2026-11-30', '20:00', '22:00')), 'overtime can’t overlap overtime');
    check($overlap['error'] === 'You’ve already logged overtime from 18:00 to 21:00 that day.', 'and says which', $overlap);
    $before = expect(200, previewOvertime('sofia', overtime('2026-11-13', '18:00', '20:00')), 'Sofía previews overtime before she started');
    check($before['problem'] === 'That’s before your start date, Monday 16 November 2026.', 'which she can’t log', $before);

    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her summary');
    check(shown($summary['overtime']) === [['2026-12-03', 0, 120, 360, 'pending'], ['2026-12-02', 180, 0, null, 'pending'],
        ['2026-12-01', 180, 0, 360, 'pending'], ['2026-11-30', 180, 0, null, 'pending']], 'her week: 9 hours at double, 2 at triple, newest first', $summary['overtime']);
    check($summary['bank'] === ['saved' => 0, 'adjusted' => 0, 'waiting' => 720, 'used' => 0, 'requested' => 0, 'left' => 0], 'saved overtime waiting for approval isn’t banked yet', $summary['bank']);

    // Approval: administrators only.
    expect(403, call('POST', "/api/time-off/overtime/{$monday['id']}/approve", 'ana', []), 'Ana can’t approve her own overtime');
    expect(403, call('POST', "/api/time-off/overtime/{$monday['id']}/approve", 'viewer', []), 'nor can a viewer');
    expect(419, call('POST', "/api/time-off/overtime/{$monday['id']}/approve", 'admin', [], 'wrong'), 'approving needs the CSRF token');
    $waiting = expect(200, call('GET', '/api/time-off/requests', 'admin'), 'the administrator lists what waits');
    check(array_column($waiting['overtime'], 'id') === [$monday['id'], $tuesday['id'], $wednesday['id'], $thursday['id']] && $waiting['requests'] === [],
        'Ana’s four entries wait, earliest first', $waiting);
    check($waiting['overtime'][3]['warnings'] === [] && $waiting['overtime'][3]['triple'] === 120, 'with their split', $waiting['overtime'][3]);
    expect(403, call('GET', '/api/time-off/requests', 'ana'), 'only administrators see what waits');
    foreach ([$monday, $tuesday, $wednesday, $thursday] as $entry) {
        $approved = expect(200, call('POST', "/api/time-off/overtime/{$entry['id']}/approve", 'admin', []), "the administrator approves {$entry['date']}");
    }
    check($approved['overtime']['status'] === 'approved' && $approved['overtime']['decided_by'] === 'Elena García' && $approved['overtime']['decided_at'] !== null,
        'approval records who and when', $approved);
    expect(422, call('POST', "/api/time-off/overtime/{$monday['id']}/decline", 'admin', []), 'approved overtime can’t then be declined');
    expect(404, call('POST', '/api/time-off/overtime/999/approve', 'admin', []), 'missing overtime can’t be approved');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her summary again');
    check($summary['bank'] === ['saved' => 720, 'adjusted' => 0, 'waiting' => 0, 'used' => 0, 'requested' => 0, 'left' => 720], 'the saved hours are in her banked time: 12 hours', $summary['bank']);
    check(array_sum(array_column($summary['overtime'], 'double')) === 540 && array_sum(array_column($summary['overtime'], 'triple')) === 120,
        'the 11-hour week shows 9 double and 2 triple');

    // A fifth day goes past the law; Ana cancels it while it waits, but not once it's approved.
    $friday = expect(200, previewOvertime('ana', overtime('2026-12-04', '18:00', '19:00', 'saved')), 'Ana previews a fifth day');
    check($friday['triple'] === 60 && $friday['banked'] === 180 && $friday['warnings'] === ['Overtime on more than the 4 days a week the law allows'],
        'which is flagged', $friday);
    $fifth = logOvertime('ana', overtime('2026-12-04', '18:00', '19:00', 'saved'), 'she logs it anyway');
    check($fifth['warnings'] === ['Overtime on more than the 4 days a week the law allows'], 'and it keeps its warning for the administrator', $fifth);
    check(expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her summary')['bank']['waiting'] === 180, 'its banked time waits');
    expect(404, call('POST', "/api/time-off/overtime/{$fifth['id']}/cancel", 'luis', []), 'Luis can’t cancel Ana’s overtime');
    $cancelled = expect(200, call('POST', "/api/time-off/overtime/{$fifth['id']}/cancel", 'ana', []), 'Ana cancels it');
    check($cancelled['overtime']['status'] === 'cancelled' && $cancelled['overtime']['double'] === null && $cancelled['overtime']['banked'] === null
        && $cancelled['overtime']['cancelled_at'] !== null, 'cancelled overtime counts for nothing', $cancelled);
    expect(422, call('POST', "/api/time-off/overtime/{$fifth['id']}/cancel", 'ana', []), 'and can’t be cancelled twice');
    $approvedOnly = expect(422, call('POST', "/api/time-off/overtime/{$tuesday['id']}/cancel", 'ana', []), 'Ana can’t cancel approved overtime');
    check($approvedOnly['error'] === 'This overtime is approved, so only an administrator can cancel it', 'and is told who can', $approvedOnly);
    $luis = logOvertime('luis', overtime('2026-12-01', '18:00', '20:00', 'saved'), 'Luis saves two hours');
    $declined = expect(200, call('POST', "/api/time-off/overtime/{$luis['id']}/decline", 'admin', []), 'the administrator declines them');
    check($declined['overtime']['status'] === 'declined' && $declined['overtime']['banked'] === null, 'declined overtime banks nothing', $declined);
    expect(422, call('POST', "/api/time-off/overtime/{$luis['id']}/approve", 'admin', []), 'nor can it then be approved');
    check(expect(200, call('GET', '/api/time-off/summary', 'luis'), 'Luis reads his summary')['bank'] === $empty, 'so Luis has no banked time');

    // Spending banked time, in hours or whole days of Ana's 8 hours.
    $hours = expect(200, call('GET', '/api/time-off/requests/preview?' . http_build_query(['type' => 'banked', 'start_date' => '2026-12-07', 'start_time' => '09:00', 'end_time' => '13:00']), 'ana'),
        'Ana previews four hours of banked time');
    check($hours['minutes'] === 240 && $hours['bank_minutes'] === 240 && $hours['bank_left'] === 720 && $hours['bank_left_after'] === 480 && $hours['problem'] === null
        && $hours['uses_vacation'] === false, 'it leaves her 8 hours', $hours);
    $day = expect(200, call('GET', '/api/time-off/requests/preview?' . http_build_query(['type' => 'banked', 'start_date' => '2026-12-08']), 'ana'), 'and a whole day');
    check($day['days'] === 1 && $day['bank_minutes'] === 480, 'a whole day is her 8-hour working day', $day);
    $two = expect(200, call('GET', '/api/time-off/requests/preview?' . http_build_query(['type' => 'banked', 'start_date' => '2026-12-14', 'end_date' => '2026-12-15']), 'ana'),
        'and two days');
    check($two['bank_minutes'] === 960 && $two['problem'] === 'That’s 16h, and you have 12h of banked time left.', 'more than she has saved', $two);
    expect(422, call('GET', '/api/time-off/requests/preview?' . http_build_query(['type' => 'banked', 'kind_id' => 1, 'start_date' => '2026-12-08']), 'ana'),
        'banked time has no kind of permission');
    $request = expect(201, call('POST', '/api/time-off/requests', 'ana', ['type' => 'banked', 'start_date' => '2026-12-07', 'start_time' => '09:00', 'end_time' => '13:00',
        'note' => 'Dentist']), 'Ana asks for four hours of banked time')['request'];
    check($request['type'] === 'banked' && $request['bank_minutes'] === 240 && $request['status'] === 'pending', 'the request spends 4 hours', $request);
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her summary');
    check($summary['bank'] === ['saved' => 720, 'adjusted' => 0, 'waiting' => 0, 'used' => 0, 'requested' => 240, 'left' => 480], 'requested hours come off what’s left', $summary['bank']);
    $waiting = expect(200, call('GET', '/api/time-off/requests', 'admin'), 'the administrator sees the request');
    check($waiting['requests'][0]['bank_left'] === 480 && $waiting['requests'][0]['left'] === null, 'with the banked time she’d have left', $waiting['requests'][0]);
    expect(200, call('POST', "/api/time-off/requests/{$request['id']}/approve", 'admin', []), 'and approves it');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her summary once approved');
    check($summary['bank'] === ['saved' => 720, 'adjusted' => 0, 'waiting' => 0, 'used' => 240, 'requested' => 0, 'left' => 480], 'approved hours are used', $summary['bank']);
    check($summary['requests'][0]['type'] === 'banked', 'and the request is listed');
    $team = expect(200, call('GET', '/api/time-off/team?from=2026-12-01&to=2026-12-31', 'luis'), 'Luis reads who’s away');
    check(array_column(array_column($team['people'], 'requests', 'name')['Ana Torres'], 'type') === ['banked']
        && !isset(array_column($team['people'], 'requests', 'name')['Ana Torres'][0]['note']), 'Ana is away on banked time, without the reason', $team['people']);
    $sofiaDay = expect(200, call('GET', '/api/time-off/requests/preview?' . http_build_query(['type' => 'banked', 'start_date' => '2026-12-08']), 'sofia'),
        'Sofía previews a day of banked time');
    check($sofiaDay['bank_minutes'] === 420 && $sofiaDay['problem'] === 'That’s 7h, and you have no banked time left.', 'her day is 7 hours, and she has none', $sofiaDay);

    // How the company saves overtime: at the pay rate, hour for hour, or not at all.
    expect(403, call('PUT', '/api/time-off/policy', 'ana', ['overtime_saving' => 'hour_for_hour']), 'only administrators change how overtime is saved');
    expect(422, call('PUT', '/api/time-off/policy', 'admin', []), 'the policy needs something to change');
    expect(422, call('PUT', '/api/time-off/policy', 'admin', ['overtime_saving' => 'cash']), 'and a way the app knows');
    $policy = expect(200, call('PUT', '/api/time-off/policy', 'admin', ['overtime_saving' => 'hour_for_hour']), 'the administrator saves hour for hour');
    check($policy === ['company_rule' => 'after_year', 'overtime_saving' => 'hour_for_hour', 'vacation_premium' => 'when_taken', 'employer' => null], 'the policy comes back whole', $policy);
    $hourly = logOvertime('ana', overtime('2026-11-24', '18:00', '20:00', 'saved'), 'Ana saves two hours from the week before');
    check($hourly['banked'] === 120, 'now two hours add two', $hourly);
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her summary');
    check($summary['overtime_saving'] === 'hour_for_hour' && $summary['bank']['saved'] === 720 && $summary['bank']['waiting'] === 120,
        'what was saved before keeps its rate', $summary['bank']);
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['overtime_saving' => 'off']), 'the administrator stops saving overtime');
    $off = expect(200, previewOvertime('ana', overtime('2026-11-25', '18:00', '20:00', 'saved')), 'Ana previews saving more');
    check($off['problem'] === 'The company pays all overtime, so it can’t be saved as time off.' && $off['banked'] === null, 'which she can’t', $off);
    expect(422, call('POST', '/api/time-off/overtime', 'ana', overtime('2026-11-25', '18:00', '20:00', 'saved')), 'nor send');
    logOvertime('ana', overtime('2026-11-25', '18:00', '20:00'), 'paid overtime still goes');
    $policy = expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'from_start', 'overtime_saving' => 'pay_rate']), 'both rules change together');
    check($policy === ['company_rule' => 'from_start', 'overtime_saving' => 'pay_rate', 'vacation_premium' => 'when_taken', 'employer' => null], 'and come back', $policy);
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_rule' => 'after_year']), 'the vacation rule changes on its own');
    check(expect(200, call('GET', '/api/time-off/people', 'admin'), 'the people')['overtime_saving'] === 'pay_rate', 'leaving how overtime is saved');

    // The limits: administrators add a set from a date, or correct one.
    expect(403, call('POST', '/api/time-off/overtime-limits', 'ana', limits('2031-01-01', 40, 12)), 'only administrators add limits');
    $added = expect(201, call('POST', '/api/time-off/overtime-limits', 'admin', limits('2031-01-01', 40, 12)), 'the administrator adds limits for 2031');
    check(array_diff_key($added['limits'], ['id' => 0]) === limits('2031-01-01', 40, 12) && is_int($added['limits']['id']), 'they come back with an id', $added);
    $twice = expect(422, call('POST', '/api/time-off/overtime-limits', 'admin', limits('2031-01-01', 40, 11)), 'two sets can’t start on one date');
    check($twice['error'] === 'There are limits from Wednesday 1 January 2031 already', 'and the date is named', $twice);
    $fixed = expect(200, call('PUT', "/api/time-off/overtime-limits/{$added['limits']['id']}", 'admin', limits('2031-01-01', 40, 11)), 'the administrator corrects them');
    check($fixed['limits']['double_hours'] === 11, 'a set changes whole', $fixed);
    expect(422, call('PUT', "/api/time-off/overtime-limits/{$added['limits']['id']}", 'admin', limits('2030-01-01', 40, 11)), 'nor move onto another’s date');
    expect(404, call('PUT', '/api/time-off/overtime-limits/999', 'admin', limits('2032-01-01', 40, 12)), 'missing limits can’t be corrected');
    foreach ([['week_hours' => 0], ['double_hours' => -1], ['day_hours' => 13], ['week_days' => 8], ['week_hours' => '40'], ['starts_on' => '1999-12-31'], ['extra' => 1]] as $change) {
        expect(422, call('POST', '/api/time-off/overtime-limits', 'admin', array_merge(limits('2032-01-01', 40, 12), $change)), 'limits refuse ' . json_encode($change));
    }
    $first = array_values(array_filter(expect(200, call('GET', '/api/time-off/people', 'admin'), 'the people')['overtime_limits'], fn($set) => $set['starts_on'] === '2026-05-01'))[0];
    expect(200, call('PUT', "/api/time-off/overtime-limits/{$first['id']}", 'admin', limits('2026-05-01', 48, 8)), 'an administrator lowers 2026’s double-rate hours to 8');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s summary');
    $week = array_values(array_filter($summary['overtime'], fn($entry) => $entry['date'] >= '2026-11-30' && $entry['status'] === 'approved'));
    check(array_sum(array_column($week, 'double')) === 480 && array_sum(array_column($week, 'triple')) === 180 && $summary['bank']['saved'] === 720,
        'the week splits again at the new limit', shown($week));
    expect(200, call('PUT', "/api/time-off/overtime-limits/{$first['id']}", 'admin', limits('2026-05-01', 48, 9)), 'and puts it back');

    // Suggestions from logged tasks, over the last two weeks: Monday's 12½ hours are 4½ more
    // than Ana's day, of which 3 are logged, so the free half hour at the end is suggested.
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s summary with her tasks');
    check($summary['suggestions'] === [['date' => '2026-11-30', 'logged' => 750, 'working_day' => 480, 'overtime' => 180, 'minutes' => 30,
        'start_time' => '21:00', 'end_time' => '21:30', 'task' => ['id' => $report, 'name' => 'Quarterly report']]], 'the rest of Monday is suggested', $summary['suggestions']);
    logOvertime('ana', overtime('2026-11-30', '21:00', '21:30', 'paid', $report), 'Ana logs it');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'her summary');
    check(array_map(fn($s) => [$s['minutes'], $s['start_time'], $s['end_time']], $summary['suggestions']) === [[60, '17:00', '18:00']],
        'then the hour before her overtime', $summary['suggestions']);
    logOvertime('ana', overtime('2026-11-30', '17:00', '18:00', 'paid', $report), 'she logs that too');
    task(2, 'Stocktake', '2026-11-27 09:00', '2026-11-27 19:30');
    task(2, 'Client visit', '2026-11-28 10:00', '2026-11-28 13:00');
    task(2, 'Short day', '2026-11-26 09:00', '2026-11-26 16:00');
    task(2, 'Almost overtime', '2026-11-23 09:00', '2026-11-23 17:10');
    task(2, 'Old task', '2026-11-18 09:00', '2026-11-18 20:00');
    task(2, 'Late finish', '2026-11-19 14:00', '2026-11-20 00:00');
    $pdo->exec("INSERT INTO time_off_requests (user_id, type, kind_id, start_date, end_date, start_time, end_time, status, created_at)
        VALUES (2, 'permission', 2, '2026-11-26', '2026-11-26', '16:00', '18:00', 'approved', '2026-11-20 00:00:00')");
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s summary with more tasks');
    check(array_map(fn($s) => [$s['date'], $s['logged'], $s['working_day'], $s['minutes'], $s['start_time'], $s['end_time']], $summary['suggestions']) === [
        ['2026-11-28', 180, 0, 180, '10:00', '13:00'], ['2026-11-27', 630, 480, 150, '17:00', '19:30'], ['2026-11-26', 420, 360, 60, '15:00', '16:00']],
        'a Saturday is all overtime, a long Friday the end of it, and time off shortens the working day; 10 minutes over and days before the last two weeks aren’t suggested',
        $summary['suggestions']);
    $viewed = expect(200, call('GET', '/api/time-off/summary?user_id=2', 'viewer'), 'a viewer reads Ana’s summary');
    check($viewed['suggestions'] === [] && count($viewed['overtime']) === count($summary['overtime']), 'with her overtime but no suggestions, which are hers alone');
    $admin = expect(200, call('GET', '/api/time-off/summary?user_id=2', 'admin'), 'so does the administrator');
    check($admin['suggestions'] === [], 'without suggestions');

    // Work on official rest days and election days, flagged for article 75's double pay.
    task(2, 'Holiday cover', '2026-11-16 09:00', '2026-11-16 13:00');
    task(3, 'Holiday cover', '2026-11-16 10:00', '2026-11-16 12:00');
    task(4, 'A viewer’s task', '2026-11-16 10:00', '2026-11-16 12:00');
    expect(201, call('POST', '/api/time-off/days-off', 'admin', ['start_date' => '2026-11-29', 'name' => 'Local election', 'kind' => 'election']), 'an administrator adds an election day');
    task(2, 'Polling station', '2026-11-29 08:00', '2026-11-29 10:00');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s summary');
    check($summary['rest_day_work'] === [['user_id' => 2, 'person' => 'Ana Torres', 'date' => '2026-11-29', 'name' => 'Local election', 'minutes' => 120],
        ['user_id' => 2, 'person' => 'Ana Torres', 'date' => '2026-11-16', 'name' => 'Revolution Day', 'minutes' => 240]], 'her work on rest days is flagged', $summary['rest_day_work']);
    check(!in_array('2026-11-29', array_column($summary['suggestions'], 'date'), true), 'and not suggested as overtime');
    $people = expect(200, call('GET', '/api/time-off/people', 'admin'), 'the administrator lists everyone');
    check(array_map(fn($row) => [$row['person'], $row['date']], $people['rest_day_work']) === [['Ana Torres', '2026-11-29'], ['Ana Torres', '2026-11-16'], ['Luis Ramírez', '2026-11-16']],
        'the administrator sees everyone’s, but not a viewer’s', $people['rest_day_work']);
    check(array_column($people['people'], 'bank', 'name')['Ana Torres']['left'] === 480 && array_column($people['people'], 'bank', 'name')['Sofía Méndez'] === $empty,
        'and everyone’s banked time', array_column($people['people'], 'bank', 'name'));
    check(array_column($people['people'], 'employment', 'name')['Sofía Méndez']['day_minutes'] === 420, 'and working day');

    // The calendar shows a person's overtime and work on rest days.
    $calendar = expect(200, call('GET', '/api/time-off/calendar?from=2026-11-01&to=2026-11-30', 'ana'), 'Ana reads November');
    check(array_column($calendar['overtime'], 'date') === ['2026-11-24', '2026-11-25', '2026-11-30', '2026-11-30', '2026-11-30']
        && array_column($calendar['rest_day_work'], 'date') === ['2026-11-29', '2026-11-16'], 'with her overtime and work on rest days', $calendar);
    $viewerCalendar = expect(200, call('GET', '/api/time-off/calendar?from=2026-11-01&to=2026-11-30', 'viewer'), 'a viewer reads November');
    check($viewerCalendar['overtime'] === [] && $viewerCalendar['rest_day_work'] === [], 'with nobody’s overtime unless they name someone');
    expect(403, call('GET', '/api/time-off/calendar?from=2026-11-01&to=2026-11-30&user_id=3', 'viewer'), 'and only someone assigned to them');

    // Overtime from someone deactivated doesn't wait for anyone.
    $pdo->exec("INSERT INTO overtime_entries (user_id, date, start_time, end_time, compensation, status, created_at)
        VALUES (5, '2026-12-01', '18:00', '20:00', 'paid', 'pending', '2026-12-01 20:00:00')");
    $waiting = expect(200, call('GET', '/api/time-off/requests', 'admin'), 'the administrator lists what waits');
    check(!in_array('Diego Herrera', array_column($waiting['overtime'], 'person'), true), 'without Diego’s, who has left', $waiting['overtime']);

    // An administrator can cancel approved overtime, and the bank follows.
    $undone = expect(200, call('POST', "/api/time-off/overtime/{$thursday['id']}/cancel", 'admin', []), 'the administrator cancels Thursday’s approved overtime');
    check($undone['overtime']['status'] === 'cancelled', 'it’s cancelled');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s summary');
    check($summary['bank']['saved'] === 360 && $summary['bank']['left'] === 120, 'and its six hours leave her banked time', $summary['bank']);

    echo "All $checks overtime checks passed.\n";
} finally {
    stopTimeOff();
}
