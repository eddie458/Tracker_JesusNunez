<?php
declare(strict_types=1);
// Stage 4 of time off: the policy's vacation premium and employer, banked time adjusted by hand,
// the yearly statement (article 81) and the payroll export, over the API with a disposable SQLite
// database and today fixed at Thursday 3 December 2026. Never loads api/.env or touches a real
// database. Everyone is fictional.
require __DIR__ . '/time_off_fixture.php';

function overtime(string $date, string $start, string $end, string $compensation = 'paid'): array {
    return ['date' => $date, 'start_time' => $start, 'end_time' => $end, 'compensation' => $compensation];
}
// Logs overtime as $client and, unless it should wait, has the administrator approve it.
function logged(string $client, array $fields, bool $approve = true): array {
    $entry = expect(201, call('POST', '/api/time-off/overtime', $client, $fields), "$client logs overtime on {$fields['date']}")['overtime'];
    if ($approve) expect(200, call('POST', "/api/time-off/overtime/{$entry['id']}/approve", 'admin', []), "the administrator approves it");
    return $entry;
}
// Sends a request as $client and, unless it should wait, has the administrator approve it.
function requested(string $client, array $fields, bool $approve = true): array {
    $request = expect(201, call('POST', '/api/time-off/requests', $client, $fields), "$client asks for time off from {$fields['start_date']}")['request'];
    if ($approve) expect(200, call('POST', "/api/time-off/requests/{$request['id']}/approve", 'admin', []), 'the administrator approves it');
    return $request;
}
// Time off from before today, which the API no longer takes, written straight to the database.
function approvedVacation(int $userId, string $from, string $to): void {
    global $pdo;
    $pdo->prepare("INSERT INTO time_off_requests (user_id, type, start_date, end_date, status, decided_by, decided_at, created_at)
        VALUES (?, 'vacation', ?, ?, 'approved', 1, '2026-11-01 10:00:00', '2026-11-01 09:00:00')")->execute([$userId, $from, $to]);
}
function task(int $userId, string $name, string $start, string $end): void {
    global $pdo;
    $minutes = intdiv(strtotime("$end UTC") - strtotime("$start UTC"), 60);
    $pdo->prepare('INSERT INTO tasks (user_id, name, start_datetime, end_datetime, duration_minutes) VALUES (?, ?, ?, ?, ?)')
        ->execute([$userId, $name, "$start:00", "$end:00", $minutes]);
    $pdo->prepare('INSERT INTO task_day_hours (task_id, user_id, work_date, minutes) VALUES (?, ?, ?, ?)')
        ->execute([(int) $pdo->lastInsertId(), $userId, substr($start, 0, 10), $minutes]);
}
function payroll(string $client, string $from, string $to): array {
    return call('GET', '/api/time-off/payroll?' . http_build_query(['from' => $from, 'to' => $to]), $client);
}
function adjustBank(int $userId, array $fields): array {
    return call('POST', "/api/time-off/people/$userId/bank-adjustments", 'admin', $fields + ['effective_date' => '2026-12-03', 'reason' => 'Counted again']);
}

startTimeOff();
try {
    foreach (['admin', 'ana', 'luis', 'viewer', 'sofia'] as $client) {
        expect(200, call('POST', '/api/auth/login', $client, ['email' => "$client@example.com", 'password' => 'TestOnly123!']), "$client signs in");
    }
    // Ana started in October 2023 under the law's rule; Luis in February 2025; Sofía on 16
    // November 2026 on a 7-hour shift, with her days a year ahead.
    expect(200, call('PUT', '/api/time-off/people/2', 'admin', ['start_date' => '2023-10-14', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null]), 'Ana’s start date');
    expect(200, call('PUT', '/api/time-off/people/3', 'admin', ['start_date' => '2025-02-03', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => null]), 'Luis’s');
    expect(200, call('PUT', '/api/time-off/people/6', 'admin', ['start_date' => '2026-11-16', 'work_days' => [1, 2, 3, 4, 5], 'vacation_rule' => 'from_start',
        'day_minutes' => 420]), 'Sofía’s, from the first day');

    // The policy: when the vacation premium is paid, and the employer's name for statements.
    $people = expect(200, call('GET', '/api/time-off/people', 'admin'), 'an administrator lists everyone');
    check($people['vacation_premium'] === 'when_taken' && $people['employer'] === null, 'the premium is paid as days are taken until the company says otherwise, and there’s no employer’s name yet', $people);
    expect(403, call('PUT', '/api/time-off/policy', 'ana', ['vacation_premium' => 'on_anniversary']), 'an employee can’t change the policy');
    expect(403, call('PUT', '/api/time-off/policy', 'viewer', ['employer' => 'Someone']), 'nor can a viewer');
    foreach ([[['vacation_premium' => 'yearly'], 'an unknown premium timing'], [['vacation_premium' => null], 'no premium timing'],
        [['employer' => str_repeat('a', 121)], 'an employer’s name over 120 characters'], [['employer' => 12], 'an employer’s name that isn’t text'],
        [['employer' => 'Fictional', 'currency' => 'MXN'], 'a field it doesn’t know'], [[], 'nothing']] as [$body, $what]) {
        expect(422, call('PUT', '/api/time-off/policy', 'admin', $body), "the policy refuses $what");
    }
    $policy = expect(200, call('PUT', '/api/time-off/policy', 'admin', ['employer' => '  Compañía Ficticia S.A. de C.V.  ']), 'the administrator adds the employer’s name');
    check($policy === ['company_rule' => 'after_year', 'overtime_saving' => 'pay_rate', 'vacation_premium' => 'when_taken', 'employer' => 'Compañía Ficticia S.A. de C.V.'],
        'trimmed, beside the rest of the policy', $policy);

    // Banked time adjusted by hand, for hours saved before Tracker: added, set, taken away.
    $added = expect(201, adjustBank(2, ['minutes' => 150, 'effective_date' => '2026-11-02', 'reason' => 'Hours saved before Tracker']), 'the administrator adds 2½ hours to Ana’s banked time');
    check($added['adjustment']['minutes'] === 150 && $added['summary']['bank']['adjusted'] === 150 && $added['summary']['bank']['left'] === 150, 'they’re hers to spend', $added);
    $set = expect(201, adjustBank(2, ['left' => 600]), 'and sets what she has left to 10 hours');
    check($set['adjustment']['minutes'] === 450 && $set['summary']['bank']['left'] === 600, 'which adds the difference, 7½ hours', $set['adjustment']);
    $again = expect(422, adjustBank(2, ['left' => 600]), 'setting the same again');
    check($again['error'] === 'Banked time left is already 10h', 'says there’s nothing to change', $again);
    expect(201, adjustBank(2, ['minutes' => -120, 'reason' => 'An afternoon off before Tracker']), 'two hours are taken away');
    foreach ([[['minutes' => 0], 'nothing to add'], [['minutes' => 59941], 'more than 999 hours'], [['minutes' => '60'], 'minutes that aren’t a number'],
        [['left' => -60], 'less than nothing left'], [['minutes' => 60, 'left' => 60], 'both minutes and what’s left'], [['reason' => 'Neither'], 'neither'],
        [['minutes' => 60, 'effective_date' => '2026-12-04'], 'a date after today'], [['minutes' => 60, 'reason' => ' '], 'no reason']] as [$fields, $what]) {
        expect(422, adjustBank(2, $fields), "an adjustment with $what is refused");
    }
    expect(422, adjustBank(5, ['minutes' => 60]), 'Diego has left, so his banked time can’t change');
    expect(404, adjustBank(99, ['minutes' => 60]), 'nor can that of someone who doesn’t exist');
    expect(403, call('POST', '/api/time-off/people/2/bank-adjustments', 'ana', ['minutes' => 60, 'effective_date' => '2026-12-03', 'reason' => 'Mine']), 'Ana can’t add to her own');
    expect(403, call('POST', '/api/time-off/people/2/bank-adjustments', 'viewer', ['minutes' => 60, 'effective_date' => '2026-12-03', 'reason' => 'Hers']), 'nor can a viewer');
    expect(419, call('POST', '/api/time-off/people/2/bank-adjustments', 'admin', ['minutes' => 60, 'effective_date' => '2026-12-03', 'reason' => 'Hers'], 'wrong'), 'adjusting needs the CSRF token');
    $summary = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana reads her summary');
    check($summary['bank'] === ['saved' => 0, 'adjusted' => 480, 'waiting' => 0, 'used' => 0, 'requested' => 0, 'left' => 480], 'she has 8 hours of banked time', $summary['bank']);
    check(array_map(fn($row) => [$row['effective_date'], $row['minutes'], $row['reason'], $row['created_by']], $summary['bank_adjustments']) === [
        ['2026-12-03', -120, 'An afternoon off before Tracker', 'Elena García'], ['2026-12-03', 450, 'Counted again', 'Elena García'],
        ['2026-11-02', 150, 'Hours saved before Tracker', 'Elena García']], 'and sees each adjustment, newest first, with its reason', $summary['bank_adjustments']);
    $seen = expect(200, call('GET', '/api/time-off/summary?user_id=2', 'viewer'), 'her viewer reads her summary');
    check(array_column($seen['bank_adjustments'], 'reason') === [null, null, null] && $seen['bank']['left'] === 480, 'without the reasons', $seen['bank_adjustments']);
    $people = expect(200, call('GET', '/api/time-off/people', 'admin'), 'the administrator lists everyone');
    check(array_column($people['people'], 'bank', 'name')['Ana Torres']['adjusted'] === 480, 'with Ana’s adjustments in her banked time');

    // The yearly statement: service and the year's vacation days, with the dates to take them.
    $statement = expect(200, call('GET', '/api/time-off/statement', 'ana'), 'Ana opens her statement');
    check($statement === [
        'employer' => 'Compañía Ficticia S.A. de C.V.',
        'person' => ['id' => 2, 'name' => 'Ana Torres', 'role' => 'employee'],
        'start_date' => '2023-10-14', 'rule' => 'after_year', 'service' => ['years' => 3, 'months' => 1], 'year' => 3, 'years' => 4,
        'anniversary' => '2026-10-14', 'days' => 16, 'arrives' => '2026-10-14', 'use_by' => '2027-04-14', 'left' => 16,
        'earlier' => [['year' => 1, 'days' => 12, 'use_by' => '2025-04-14'], ['year' => 2, 'days' => 14, 'use_by' => '2026-04-14']],
        'vacation_premium' => 'when_taken', 'issued' => '2026-12-03',
    ], 'it’s for her third year: 16 days from 14 October, to take by 14 April, and 26 days left from before', $statement);
    $next = expect(200, call('GET', '/api/time-off/statement?year=4', 'ana'), 'next year’s can be printed ahead');
    check([$next['anniversary'], $next['days'], $next['arrives'], $next['use_by'], $next['left']] === ['2027-10-14', 18, '2027-10-14', '2028-04-14', null],
        '18 days on her fourth anniversary, none of them here yet', $next);
    $first = expect(200, call('GET', '/api/time-off/statement?year=1', 'ana'), 'and her first year’s again');
    check([$first['days'], $first['use_by'], $first['left'], $first['earlier']] === [12, '2025-04-14', 12, []], 'with nothing before it', $first);
    foreach ([['year=5', 'a year that hasn’t a statement yet'], ['year=0', 'year 0'], ['year=two', 'a year that isn’t a number']] as [$query, $what]) {
        expect(422, call('GET', "/api/time-off/statement?$query", 'ana'), "a statement for $what is refused");
    }
    expect(403, call('GET', '/api/time-off/statement?user_id=3', 'ana'), 'Ana can’t open Luis’s');
    expect(403, call('GET', '/api/time-off/statement?user_id=2', 'viewer'), 'nor can her viewer open hers');
    $luis = expect(200, call('GET', '/api/time-off/statement?user_id=3', 'admin'), 'the administrator opens Luis’s');
    check([$luis['year'], $luis['years'], $luis['days'], $luis['arrives'], $luis['use_by'], $luis['earlier']] === [1, 2, 12, '2026-02-03', '2026-08-03', []],
        'his first year: 12 days, to take by 3 August', $luis);
    $sofia = expect(200, call('GET', '/api/time-off/statement?user_id=6', 'admin'), 'and Sofía’s');
    check([$sofia['rule'], $sofia['service'], $sofia['year'], $sofia['anniversary'], $sofia['arrives'], $sofia['use_by'], $sofia['left']]
        === ['from_start', ['years' => 0, 'months' => 0], 1, '2027-11-16', '2026-11-16', '2028-05-16', 12],
        'her first year’s days came on her first day, and are due six months after it’s complete', $sofia);
    $own = expect(422, call('GET', '/api/time-off/statement', 'admin'), 'the administrator has no start date in Tracker');
    check($own['error'] === 'Add a start date before printing a statement', 'so there’s no statement for her', $own);
    expect(404, call('GET', '/api/time-off/statement?user_id=4', 'admin'), 'viewers have no statement');
    expect(404, call('GET', '/api/time-off/statement?user_id=5', 'admin'), 'nor does someone who has left');

    // The payroll export for the second half of November.
    $kinds = array_column(expect(200, call('GET', '/api/time-off/kinds', 'ana'), 'the kinds of permission')['kinds'], 'id', 'name');
    task(2, 'Store opening', '2026-11-16 10:00', '2026-11-16 13:00');
    requested('ana', ['type' => 'permission', 'kind_id' => $kinds['Personal'], 'start_date' => '2026-11-17']);
    requested('ana', ['type' => 'permission', 'kind_id' => $kinds['Medical appointment'], 'start_date' => '2026-11-18', 'start_time' => '10:00', 'end_time' => '12:00']);
    approvedVacation(2, '2026-11-19', '2026-11-20');
    // Monday's early hours wait; payroll pays the week's approved overtime only, so the rest of
    // the double-rate hours go to Monday evening, Tuesday and an hour of Wednesday.
    $early = logged('ana', overtime('2026-11-23', '07:00', '09:00'), false);
    logged('ana', overtime('2026-11-23', '18:00', '22:00'));
    logged('ana', overtime('2026-11-24', '18:00', '22:00'));
    logged('ana', overtime('2026-11-25', '18:00', '21:00'));
    logged('ana', overtime('2026-11-26', '18:00', '20:00', 'saved'));
    logged('ana', overtime('2026-11-13', '18:00', '20:00'));
    requested('ana', ['type' => 'banked', 'start_date' => '2026-11-27', 'start_time' => '14:00', 'end_time' => '18:00']);
    approvedVacation(2, '2026-11-30', '2026-12-02');
    logged('luis', overtime('2026-11-30', '18:00', '19:30'));
    requested('luis', ['type' => 'permission', 'kind_id' => $kinds['Personal'], 'start_date' => '2026-11-25'], false);
    global $pdo;
    $pdo->exec("INSERT INTO overtime_entries (user_id, date, start_time, end_time, compensation, status, decided_by, decided_at, created_at)
        VALUES (5, '2026-11-20', '18:00', '20:00', 'paid', 'approved', 1, '2026-11-21 09:00:00', '2026-11-20 21:00:00')");

    expect(403, payroll('ana', '2026-11-16', '2026-11-30'), 'an employee can’t export payroll');
    expect(403, payroll('viewer', '2026-11-16', '2026-11-30'), 'nor can a viewer');
    foreach ([['2026-11-30', '2026-11-16', 'that ends before it starts'], ['2026-01-01', '2027-01-02', 'longer than a year'],
        ['2026-11-16', '', 'with no end']] as [$from, $to, $what]) {
        expect(422, payroll('admin', $from, $to), "a pay period $what is refused");
    }
    $export = expect(200, payroll('admin', '2026-11-16', '2026-11-30'), 'the administrator exports the second half of November');
    check([$export['from'], $export['to'], $export['vacation_premium']] === ['2026-11-16', '2026-11-30', 'when_taken'], 'for those dates, with the premium paid as days are taken', $export);
    check(array_map(fn($person) => [$person['name'], $person['active']], $export['people']) === [['Ana Torres', true], ['Diego Herrera', false],
        ['Elena García', true], ['Luis Ramírez', true], ['Sofía Méndez', true]], 'everyone active, and Diego, who has left but has approved overtime in it', $export['people']);
    $byName = array_column($export['people'], null, 'name');
    $ana = $byName['Ana Torres'];
    check($ana['start_date'] === '2023-10-14' && $ana['overtime'] === ['double' => 540, 'double_days' => 3, 'triple' => 120, 'triple_days' => 1, 'saved' => 120, 'banked' => 360],
        'Ana: 9 hours at double pay over three days and 2 at triple, and 2 hours saved that bank 6', $ana['overtime']);
    check($ana['rest_day_work'] === ['days' => 1, 'minutes' => 180], 'she worked 3 hours on Revolution Day', $ana['rest_day_work']);
    check($ana['vacation'] === ['days' => 3, 'premium_days' => 3], 'took 3 vacation days in these dates, each with the premium', $ana['vacation']);
    check($ana['permissions'] === ['paid_days' => 0, 'paid_minutes' => 120, 'unpaid_days' => 1, 'unpaid_minutes' => 0], 'a paid medical appointment and an unpaid personal day', $ana['permissions']);
    check($ana['banked'] === ['days' => 0, 'minutes' => 240], 'and 4 hours of banked time', $ana['banked']);
    check($byName['Luis Ramírez']['overtime']['double'] === 90 && $byName['Luis Ramírez']['overtime']['double_days'] === 1, 'Luis: an hour and a half at double pay', $byName['Luis Ramírez']);
    check($byName['Diego Herrera']['overtime']['double'] === 120 && $byName['Diego Herrera']['start_date'] === null, 'Diego: 2 hours at double pay');
    check($byName['Sofía Méndez']['overtime']['double'] === 0 && $byName['Sofía Méndez']['vacation'] === ['days' => 0, 'premium_days' => 0], 'Sofía has nothing in these dates');
    check($export['waiting'] === ['requests' => 1, 'overtime' => 1], 'Luis’s request and Ana’s early hours still wait, and aren’t counted', $export['waiting']);

    $anaLines = array_values(array_filter($export['lines'], fn($line) => $line['person'] === 'Ana Torres'));
    check(array_map(fn($line) => [$line['kind'], $line['from'], $line['to'], $line['name'], $line['days'], $line['minutes'], $line['double'], $line['triple']], $anaLines) === [
        ['rest_day_work', '2026-11-16', '2026-11-16', 'Revolution Day', null, 180, null, null],
        ['permission', '2026-11-17', '2026-11-17', 'Personal', 1, null, null, null],
        ['permission', '2026-11-18', '2026-11-18', 'Medical appointment', null, 120, null, null],
        ['vacation', '2026-11-19', '2026-11-20', null, 2, null, null, null],
        ['overtime', '2026-11-23', '2026-11-23', null, null, 240, 240, 0],
        ['overtime', '2026-11-24', '2026-11-24', null, null, 240, 240, 0],
        ['overtime', '2026-11-25', '2026-11-25', null, null, 180, 60, 120],
        ['overtime', '2026-11-26', '2026-11-26', null, null, 120, 0, 120],
        ['banked', '2026-11-27', '2026-11-27', null, null, 240, null, null],
        ['vacation', '2026-11-30', '2026-11-30', null, 1, null, null, null],
    ], 'each of Ana’s items, in date order, with vacation that runs past the end cut at it', $anaLines);
    check($anaLines[2]['paid'] === true && $anaLines[1]['paid'] === false && $anaLines[7]['compensation'] === 'saved' && $anaLines[7]['banked'] === 360
        && $anaLines[3]['premium_days'] === 2 && $anaLines[4]['start_time'] === '18:00' && $anaLines[4]['end_time'] === '22:00',
        'with whether permissions are paid, what saved overtime banks, the premium days and the times');
    check(!in_array('note', array_keys($anaLines[1]), true) && !str_contains(json_encode($export), 'reason'), 'and never a reason');
    $listed = expect(200, call('GET', '/api/time-off/summary', 'ana'), 'Ana’s own list, meanwhile');
    $tuesday = array_values(array_filter($listed['overtime'], fn($entry) => $entry['date'] === '2026-11-24'))[0];
    check([$tuesday['double'], $tuesday['triple']] === [180, 60], 'counts Monday’s early hours that wait, so its split differs until they’re decided', $tuesday);
    expect(200, call('POST', "/api/time-off/overtime/{$early['id']}/decline", 'admin', []), 'the administrator declines them');
    $after = expect(200, payroll('admin', '2026-11-16', '2026-11-30'), 'and exports again');
    check(array_column($after['people'], 'overtime', 'name')['Ana Torres'] === $ana['overtime'] && $after['waiting']['overtime'] === 0,
        'payroll is unchanged, and nothing of Ana’s waits', $after['waiting']);

    // Paid on the anniversary instead, the premium covers the year's days on the day they arrive.
    expect(200, call('PUT', '/api/time-off/policy', 'admin', ['vacation_premium' => 'on_anniversary']), 'the company pays the premium on anniversaries');
    $yearly = expect(200, payroll('admin', '2026-11-16', '2026-11-30'), 'the export again');
    $byName = array_column($yearly['people'], null, 'name');
    check($byName['Ana Torres']['vacation'] === ['days' => 3, 'premium_days' => 0], 'Ana’s anniversary isn’t in these dates, so her vacation days have no premium days now', $byName['Ana Torres']);
    check($byName['Sofía Méndez']['vacation'] === ['days' => 0, 'premium_days' => 12], 'Sofía’s first 12 days arrived on 16 November, with their premium', $byName['Sofía Méndez']);
    $premium = array_values(array_filter($yearly['lines'], fn($line) => $line['kind'] === 'premium'));
    check(count($premium) === 1 && [$premium[0]['person'], $premium[0]['from'], $premium[0]['name'], $premium[0]['premium_days']] === ['Sofía Méndez', '2026-11-16', 'Year 1', 12],
        'as one line', $premium);
    $october = expect(200, payroll('admin', '2026-10-01', '2026-10-31'), 'October’s export');
    check(array_column($october['people'], 'vacation', 'name')['Ana Torres'] === ['days' => 0, 'premium_days' => 16], 'has Ana’s 16 days from her third anniversary', $october['people']);
    $statement = expect(200, call('GET', '/api/time-off/statement', 'ana'), 'Ana’s statement');
    check($statement['vacation_premium'] === 'on_anniversary' && $statement['left'] === 16 && $statement['earlier'][0]['days'] === 7,
        'says when the premium is paid, and her vacation came off her oldest days first', $statement);

    echo "All $checks payroll checks passed.\n";
} finally {
    stopTimeOff();
}
