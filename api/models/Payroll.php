<?php
declare(strict_types=1);

// What payroll needs from Tracker for a pay period, by person, so it can be prepared without
// retyping anything: overtime paid at double and triple pay, with the days worked at each rate
// (articles 66 to 68); work on official rest days (article 75); vacation days and the days the
// vacation premium applies to (article 80); permissions, paid and unpaid; and banked time taken.
// Only what's approved counts, and every item is listed too, for checking. Never the reasons.
final class Payroll {
    private const KINDS = ['overtime', 'rest_day_work', 'vacation', 'premium', 'permission', 'banked'];

    // The pay period from $from to $to: 'people', everyone active and anyone else with something
    // approved in it, with their totals; 'lines', each item; and how many requests and entries of
    // overtime in it still wait for approval, which the totals leave out.
    public static function between(string $from, string $to): array {
        $premium = TimeOff::premium();
        $companyRule = TimeOff::companyRule();
        $rows = [];
        foreach (Database::all("SELECT u.id, u.name, u.is_active, e.start_date, e.day_minutes, e.vacation_rule
                FROM users u LEFT JOIN employment_details e ON e.user_id = u.id
                WHERE u.role IN ('admin', 'employee') ORDER BY u.name, u.id") as $row) {
            $rows[(int) $row['id']] = $row;
        }
        $lines = [];

        foreach (Overtime::approvedBetween($from, $to) as $entry) {
            $lines[] = array_merge(self::line($entry['user_id'], $entry['person'], 'overtime', $entry['date'], $entry['date']), [
                'name' => $entry['task']['name'] ?? null,
                'start_time' => $entry['start_time'],
                'end_time' => $entry['end_time'],
                'minutes' => $entry['minutes'],
                'double' => $entry['double'],
                'triple' => $entry['triple'],
                'compensation' => $entry['compensation'],
                'banked' => $entry['banked'],
            ]);
        }

        foreach (Overtime::restDayWork(null, $from, $to) as $day) {
            $lines[] = array_merge(self::line($day['user_id'], $day['person'], 'rest_day_work', $day['date'], $day['date']), [
                'name' => $day['name'],
                'minutes' => $day['minutes'],
            ]);
        }

        foreach (TimeOffRequests::approvedBetween($from, $to) as $request) {
            $dates = array_values(array_filter($request['dates'], fn($date) => $date >= $from && $date <= $to));
            if (!$dates) continue;
            $line = array_merge(self::line($request['user_id'], $request['person'], self::requestKind($request), $dates[0], end($dates)), [
                'name' => $request['kind']['name'] ?? null,
                'start_time' => $request['start_time'],
                'end_time' => $request['end_time'],
            ]);
            $whole = $request['start_time'] === null;
            if ($line['kind'] === 'vacation') {
                $line['days'] = count($dates);
                if ($premium === 'when_taken') $line['premium_days'] = count($dates);
            } elseif ($line['kind'] === 'banked') {
                $dayMinutes = (int) ($rows[$request['user_id']]['day_minutes'] ?? TimeOff::DAY_MINUTES);
                $line['days'] = $whole ? count($dates) : null;
                $line['minutes'] = $whole ? count($dates) * $dayMinutes : $request['minutes'];
            } else {
                $line['paid'] = $request['kind']['paid'];
                $line['days'] = $whole ? count($dates) : null;
                $line['minutes'] = $whole ? null : $request['minutes'];
            }
            $lines[] = $line;
        }

        // Paid on the anniversary, the premium covers the whole year's days on the date they arrive,
        // for the people still active.
        if ($premium === 'on_anniversary') {
            foreach ($rows as $id => $row) {
                if ($row['start_date'] === null || !(int) $row['is_active']) continue;
                foreach (TimeOffRules::grants($row['start_date'], $row['vacation_rule'] ?? $companyRule, $to) as $grant) {
                    if ($grant['date'] < $from) continue;
                    $lines[] = array_merge(self::line($id, $row['name'], 'premium', $grant['date'], $grant['date']), [
                        'name' => "Year {$grant['year']}",
                        'days' => $grant['days'],
                        'premium_days' => $grant['days'],
                    ]);
                }
            }
        }

        $order = array_flip(self::KINDS);
        usort($lines, fn($a, $b) => [$a['person'], $a['user_id'], $a['from'], $order[$a['kind']], $a['start_time'] ?? '']
            <=> [$b['person'], $b['user_id'], $b['from'], $order[$b['kind']], $b['start_time'] ?? '']);

        $people = [];
        foreach ($rows as $id => $row) {
            if ((int) $row['is_active']) $people[$id] = self::person($row);
        }
        foreach ($lines as $line) {
            $id = $line['user_id'];
            $people[$id] ??= self::person($rows[$id] ?? ['id' => $id, 'name' => $line['person'], 'is_active' => 0, 'start_date' => null]);
            self::count($people[$id], $line);
        }
        foreach ($people as &$person) {
            $person['overtime']['double_days'] = count($person['overtime']['double_days']);
            $person['overtime']['triple_days'] = count($person['overtime']['triple_days']);
        }
        unset($person);
        usort($people, fn($a, $b) => [$a['name'], $a['id']] <=> [$b['name'], $b['id']]);

        return [
            'from' => $from,
            'to' => $to,
            'vacation_premium' => $premium,
            'people' => $people,
            'lines' => $lines,
            'waiting' => ['requests' => TimeOffRequests::waitingBetween($from, $to), 'overtime' => Overtime::waitingBetween($from, $to)],
        ];
    }

    // A line with every field, so each item has the same shape whatever it is.
    private static function line(int $userId, string $person, string $kind, string $from, string $to): array {
        return [
            'user_id' => $userId, 'person' => $person, 'kind' => $kind, 'from' => $from, 'to' => $to, 'name' => null,
            'start_time' => null, 'end_time' => null, 'days' => null, 'minutes' => null, 'double' => null, 'triple' => null,
            'compensation' => null, 'banked' => null, 'paid' => null, 'premium_days' => null,
        ];
    }

    // Vacation, a permission, or banked time. A permission that uses vacation days is vacation,
    // with its kind's name.
    private static function requestKind(array $request): string {
        if ($request['type'] === 'banked') return 'banked';
        if ($request['type'] === 'vacation' || ($request['kind']['uses'] ?? 'none') === 'vacation') return 'vacation';
        return 'permission';
    }

    // Someone's totals before anything is counted. The days with overtime at each rate are
    // gathered as dates first, and counted at the end.
    private static function person(array $row): array {
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'active' => (bool) (int) $row['is_active'],
            'start_date' => $row['start_date'],
            'overtime' => ['double' => 0, 'double_days' => [], 'triple' => 0, 'triple_days' => [], 'saved' => 0, 'banked' => 0],
            'rest_day_work' => ['days' => 0, 'minutes' => 0],
            'vacation' => ['days' => 0, 'premium_days' => 0],
            'permissions' => ['paid_days' => 0, 'paid_minutes' => 0, 'unpaid_days' => 0, 'unpaid_minutes' => 0],
            'banked' => ['days' => 0, 'minutes' => 0],
        ];
    }

    // Adds a line to its person's totals. Overtime saved as time off isn't paid: it shows as saved
    // hours and what they add to banked time.
    private static function count(array &$person, array $line): void {
        switch ($line['kind']) {
            case 'overtime':
                if ($line['compensation'] === 'saved') {
                    $person['overtime']['saved'] += $line['minutes'];
                    $person['overtime']['banked'] += $line['banked'];
                    break;
                }
                $person['overtime']['double'] += $line['double'];
                $person['overtime']['triple'] += $line['triple'];
                if ($line['double'] > 0) $person['overtime']['double_days'][$line['from']] = true;
                if ($line['triple'] > 0) $person['overtime']['triple_days'][$line['from']] = true;
                break;
            case 'rest_day_work':
                $person['rest_day_work']['days']++;
                $person['rest_day_work']['minutes'] += $line['minutes'];
                break;
            case 'vacation':
                $person['vacation']['days'] += $line['days'];
                $person['vacation']['premium_days'] += $line['premium_days'] ?? 0;
                break;
            case 'premium':
                $person['vacation']['premium_days'] += $line['premium_days'];
                break;
            case 'permission':
                $paid = $line['paid'] ? 'paid' : 'unpaid';
                $person['permissions']["{$paid}_days"] += $line['days'] ?? 0;
                $person['permissions']["{$paid}_minutes"] += $line['minutes'] ?? 0;
                break;
            case 'banked':
                $person['banked']['days'] += $line['days'] ?? 0;
                $person['banked']['minutes'] += $line['minutes'];
                break;
        }
    }
}
