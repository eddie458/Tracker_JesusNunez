<?php
declare(strict_types=1);

// Requests for vacation, permissions and banked time, the kinds of permission, and the
// company's days off. A request waits for an administrator to approve or decline it, and the
// person can cancel it until it starts. The days a request uses are worked out from its dates
// every time, so they follow the days off as administrators change them; a whole day of banked
// time is the length of the person's working day.
final class TimeOffRequests {
    public const TYPES = ['vacation', 'permission', 'banked'];
    public const DAY_OFF_KINDS = ['company', 'election'];
    public const USES = ['none', 'vacation'];
    public const DAY_UNITS = ['working', 'calendar'];
    // What the calendar and the team view show of a request.
    private const SHOWN = ['id', 'user_id', 'type', 'kind', 'start_date', 'end_date', 'start_time', 'end_time', 'status', 'days', 'minutes', 'dates'];
    private const SELECT = 'SELECT r.id, r.user_id, u.name AS person, r.type, r.kind_id, k.name AS kind_name, k.paid, k.uses,
            k.days AS kind_days, k.day_unit, r.start_date, r.end_date, r.start_time, r.end_time, r.note, r.status,
            d.name AS decided_by, r.decided_at, r.cancelled_at, r.created_at
        FROM time_off_requests r JOIN users u ON u.id = r.user_id
        LEFT JOIN time_off_kinds k ON k.id = r.kind_id LEFT JOIN users d ON d.id = r.decided_by';

    // Kinds of permission, by name: those on offer, or all of them.
    public static function kinds(bool $all = false): array {
        $rows = Database::all('SELECT id, name, paid, uses, days, day_unit, note, active FROM time_off_kinds'
            . ($all ? '' : ' WHERE active = 1') . ' ORDER BY name, id');
        return array_map([self::class, 'kindRow'], $rows);
    }

    public static function kind(int $id): ?array {
        $row = Database::one('SELECT id, name, paid, uses, days, day_unit, note, active FROM time_off_kinds WHERE id = ?', [$id]);
        return $row ? self::kindRow($row) : null;
    }

    // Adds a kind of permission, or replaces the one with $id. Once someone has asked for a
    // kind, what it uses can't change, since that would change balances already counted.
    public static function saveKind(?int $id, array $kind): array {
        return Database::transaction(function () use ($id, $kind) {
            $saved = $id === null ? null : self::kind($id);
            if ($id !== null && !$saved) throw new ApiException('Kind of permission not found', 404);
            if (Database::one('SELECT id FROM time_off_kinds WHERE name = ? AND id <> ?', [$kind['name'], $id ?? 0])) {
                throw new ApiException("There’s already a kind of permission called {$kind['name']}", 422);
            }
            if ($saved && $saved['uses'] !== $kind['uses'] && Database::one('SELECT id FROM time_off_requests WHERE kind_id = ? LIMIT 1', [$id])) {
                throw new ApiException("People have asked for {$saved['name']} already, so what it uses can’t change. Retire it and add a new kind instead.", 422);
            }
            $now = gmdate('Y-m-d H:i:s');
            $values = [$kind['name'], (int) $kind['paid'], $kind['uses'], $kind['days'], $kind['day_unit'], $kind['note'], (int) $kind['active']];
            if ($id === null) {
                $id = Database::insert('INSERT INTO time_off_kinds (name, paid, uses, days, day_unit, note, active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [...$values, $now, $now]);
            } else {
                Database::exec('UPDATE time_off_kinds SET name = ?, paid = ?, uses = ?, days = ?, day_unit = ?, note = ?, active = ?, updated_at = ?
                    WHERE id = ?', [...$values, $now, $id]);
            }
            return self::kind($id);
        });
    }

    // The days off administrators added between two dates, in date order.
    public static function daysOff(string $from, string $to): array {
        $rows = Database::all('SELECT id, date, name, kind FROM company_days_off WHERE date BETWEEN ? AND ? ORDER BY date', [$from, $to]);
        return array_map(fn($row) => ['id' => (int) $row['id'], 'date' => $row['date'], 'name' => $row['name'], 'kind' => $row['kind']], $rows);
    }

    // Makes each date from $from to $to a day off, leaving out the official rest days and the
    // days off already there, and returns the days added.
    public static function addDaysOff(string $from, string $to, string $name, string $kind, int $adminId): array {
        return Database::transaction(function () use ($from, $to, $name, $kind, $adminId) {
            $official = array_column(TimeOffRules::restDaysBetween($from, $to), 'name', 'date');
            $existing = array_column(self::daysOff($from, $to), 'name', 'date');
            $now = gmdate('Y-m-d H:i:s');
            $added = [];
            for ($date = $from; $date <= $to; $date = TimeOffRules::addDays($date, 1)) {
                if (isset($official[$date]) || isset($existing[$date])) continue;
                $id = Database::insert('INSERT INTO company_days_off (date, name, kind, created_by, created_at) VALUES (?, ?, ?, ?, ?)',
                    [$date, $name, $kind, $adminId, $now]);
                $added[] = ['id' => $id, 'date' => $date, 'name' => $name, 'kind' => $kind];
            }
            if (!$added && $from !== $to) throw new ApiException('Every date in that range is already a day off', 422);
            if (!$added) {
                $day = TimeOffRules::longDate($from);
                throw new ApiException(isset($official[$from]) ? "$day is already an official rest day: {$official[$from]}" : "$day is already a day off: {$existing[$from]}", 422);
            }
            return $added;
        });
    }

    public static function removeDayOff(int $id): void {
        if (!Database::exec('DELETE FROM company_days_off WHERE id = ?', [$id])) throw new ApiException('Day off not found', 404);
    }

    public static function find(int $id): ?array {
        return self::describe(Database::all(self::SELECT . ' WHERE r.id = ?', [$id]))[0] ?? null;
    }

    // Someone's requests that end on or after $since, and every earlier one that holds vacation
    // days or banked time, so their balances can be explained line by line. Newest first.
    public static function forPerson(int $userId, string $since): array {
        return self::describe(Database::all(self::SELECT . " WHERE r.user_id = ? AND (r.end_date >= ?
            OR (r.status IN ('pending', 'approved') AND (r.type IN ('vacation', 'banked') OR k.uses = 'vacation')))
            ORDER BY r.start_date DESC, r.id DESC", [$userId, $since]));
    }

    // The requests of $userIds that hold time between two dates, in date order.
    public static function holding(array $userIds, string $from, string $to): array {
        if (!$userIds) return [];
        $marks = implode(', ', array_fill(0, count($userIds), '?'));
        return self::describe(Database::all(self::SELECT . " WHERE r.user_id IN ($marks) AND r.status IN ('pending', 'approved')
            AND r.start_date <= ? AND r.end_date >= ? ORDER BY r.start_date, r.id", [...$userIds, $to, $from]));
    }

    // Everyone's approved requests that share a date with $from to $to, in date order, for
    // payroll. Each lists the working days it covers in 'dates', whatever its period.
    public static function approvedBetween(string $from, string $to): array {
        return self::describe(Database::all(self::SELECT . " WHERE r.status = 'approved' AND r.start_date <= ? AND r.end_date >= ?
            ORDER BY r.start_date, r.id", [$to, $from]));
    }

    // How many requests from people still active wait for approval and share a date with $from
    // to $to.
    public static function waitingBetween(string $from, string $to): int {
        return (int) Database::one("SELECT COUNT(*) AS n FROM time_off_requests r JOIN users u ON u.id = r.user_id
            WHERE r.status = 'pending' AND u.is_active = 1 AND r.start_date <= ? AND r.end_date >= ?", [$to, $from])['n'];
    }

    // What waits for an administrator, earliest first, from people still active. Requests that
    // use vacation days say how many the person has left, and requests for banked time how much
    // of it, counting every request that holds time, this one included.
    public static function waiting(string $today): array {
        $requests = self::describe(Database::all(self::SELECT . " WHERE r.status = 'pending' AND u.is_active = 1 ORDER BY r.start_date, r.id"));
        $left = [];
        $banks = [];
        return array_map(function ($request) use ($today, &$left, &$banks) {
            $id = $request['user_id'];
            $uses = self::usesVacation($request);
            if ($uses && !array_key_exists($id, $left)) {
                $employment = TimeOff::employment($id);
                $left[$id] = $employment ? TimeOff::vacationFor($id, $employment, $today)['left'] : null;
            }
            $banked = $request['type'] === 'banked';
            if ($banked && !array_key_exists($id, $banks)) $banks[$id] = Overtime::bank($id)['left'];
            return $request + ['left' => $uses ? $left[$id] : null, 'bank_left' => $banked ? $banks[$id] : null,
                'warning' => self::warning($request['kind'], $request, $request)];
        }, $requests);
    }

    // Banked time that requests hold, in minutes, by person: 'used' by approved ones and
    // 'requested' by those waiting for approval.
    public static function bankUsed(?int $userId = null): array {
        $rows = Database::all(self::SELECT . " WHERE r.status IN ('pending', 'approved') AND r.type = 'banked'"
            . ($userId === null ? '' : ' AND r.user_id = ?'), $userId === null ? [] : [$userId]);
        $used = [];
        foreach (self::describe($rows) as $request) {
            $used[$request['user_id']] ??= ['used' => 0, 'requested' => 0];
            $used[$request['user_id']][$request['status'] === 'approved' ? 'used' : 'requested'] += $request['bank_minutes'];
        }
        return $used;
    }

    // Vacation days held by requests waiting for approval or approved, by person.
    public static function vacationUsed(?int $userId = null): array {
        $rows = Database::all(self::SELECT . " WHERE r.status IN ('pending', 'approved') AND (r.type = 'vacation' OR k.uses = 'vacation')"
            . ($userId === null ? '' : ' AND r.user_id = ?'), $userId === null ? [] : [$userId]);
        $used = [];
        foreach (self::describe($rows) as $request) $used[$request['user_id']] = ($used[$request['user_id']] ?? 0) + $request['days'];
        return $used;
    }

    // What a request would use, and why it can't be sent, if it can't: what the request panel
    // shows as the dates change. $input has been through v_time_off_request.
    public static function preview(int $userId, array $input, string $today): array {
        $employment = TimeOff::employment($userId);
        $kind = $input['kind_id'] === null ? null : self::kind($input['kind_id']);
        if ($input['type'] === 'permission' && (!$kind || !$kind['active'])) {
            throw new ApiException('Choose one of the kinds of permission on offer', 422);
        }
        if ($kind && $kind['uses'] === 'vacation' && $input['start_time'] !== null) {
            throw new ApiException("{$kind['name']} uses vacation days, so it’s taken in whole days", 422);
        }
        $daysOff = array_column(self::daysOff($input['start_date'], $input['end_date']), null, 'date');
        $count = self::count($input, $employment['work_days'] ?? TimeOff::WEEKDAYS, $daysOff);
        $usesVacation = self::usesVacation($input + ['kind' => $kind]);
        $vacation = $usesVacation && $employment ? TimeOff::vacationFor($userId, $employment, $today) : null;
        $after = $vacation && $count['days'] ? TimeOff::vacationFor($userId, $employment, $today, $count['days']) : $vacation;
        // Banked time is spent in hours: a whole day is the length of the person's working day.
        $bank = $input['type'] === 'banked' ? Overtime::bank($userId) : null;
        $bankMinutes = $bank === null ? null : self::bankMinutes($count, $employment['day_minutes'] ?? TimeOff::DAY_MINUTES);
        return $count + [
            'uses_vacation' => $usesVacation,
            'left' => $vacation['left'] ?? null,
            'left_after' => $after['left'] ?? null,
            'due_after' => $after['due'][0] ?? null,
            'bank_minutes' => $bankMinutes,
            'bank_left' => $bank['left'] ?? null,
            'bank_left_after' => $bank === null ? null : $bank['left'] - $bankMinutes,
            'warning' => self::warning($kind, $input, $count),
            'problem' => self::problem($userId, $input, $count, $usesVacation, $employment, $vacation, $bank, $bankMinutes),
        ];
    }

    // Saves a request for $userId's own time off, waiting for approval.
    public static function create(int $userId, array $input, string $today): array {
        return Database::transaction(function () use ($userId, $input, $today) {
            // One person's requests wait for each other, so two can't spend the same days.
            TimeOff::lockPerson($userId);
            $preview = self::preview($userId, $input, $today);
            if ($preview['problem'] !== null) throw new ApiException($preview['problem'], 422);
            $id = Database::insert('INSERT INTO time_off_requests (user_id, type, kind_id, start_date, end_date, start_time, end_time, note, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [$userId, $input['type'], $input['kind_id'], $input['start_date'], $input['end_date'],
                $input['start_time'], $input['end_time'], $input['note'], 'pending', gmdate('Y-m-d H:i:s')]);
            return self::find($id);
        });
    }

    // The person can cancel a request waiting for approval or approved until it starts, at
    // $now in Mexico City; an administrator can cancel one at any time.
    public static function cancel(int $id, array $user, string $now): array {
        return Database::transaction(function () use ($id, $user, $now) {
            $row = self::lock($id);
            $admin = $user['role'] === 'admin';
            if (!$row || (!$admin && (int) $row['user_id'] !== (int) $user['id'])) throw new ApiException('Request not found', 404);
            if (!in_array($row['status'], ['pending', 'approved'], true)) throw new ApiException("This request is already {$row['status']}", 422);
            $starts = $row['start_date'] . ' ' . ($row['start_time'] === null ? '00:00' : substr($row['start_time'], 0, 5));
            if (!$admin && $starts <= $now) throw new ApiException('This request has started, so only an administrator can cancel it', 422);
            Database::exec("UPDATE time_off_requests SET status = 'cancelled', cancelled_by = ?, cancelled_at = ? WHERE id = ?",
                [(int) $user['id'], gmdate('Y-m-d H:i:s'), $id]);
            return self::find($id);
        });
    }

    // An administrator approves or declines a request waiting for approval.
    public static function decide(int $id, int $adminId, string $status): array {
        return Database::transaction(function () use ($id, $adminId, $status) {
            $row = self::lock($id);
            if (!$row) throw new ApiException('Request not found', 404);
            if ($row['status'] !== 'pending') throw new ApiException("This request is already {$row['status']}", 422);
            Database::exec('UPDATE time_off_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?',
                [$status, $adminId, gmdate('Y-m-d H:i:s'), $id]);
            return self::find($id);
        });
    }

    // Who's away between two dates: the active administrators and employees, or for a viewer
    // the people assigned to them, with their working days and the requests that hold time.
    // Never the reasons, and the kind of permission only for administrators, or your own.
    public static function team(string $from, string $to, array $viewer): array {
        $only = $viewer['role'] === 'viewer' ? Auth::allowedUserIds($viewer) : null;
        $people = [];
        foreach (Database::all("SELECT u.id, u.name, e.work_days FROM users u LEFT JOIN employment_details e ON e.user_id = u.id
                WHERE u.is_active = 1 AND u.role IN ('admin', 'employee') ORDER BY u.name, u.id") as $row) {
            $id = (int) $row['id'];
            if ($only !== null && !in_array($id, $only, true)) continue;
            $workDays = $row['work_days'] === null ? TimeOff::WEEKDAYS : array_map('intval', explode(',', $row['work_days']));
            $people[$id] = ['id' => $id, 'name' => $row['name'], 'work_days' => $workDays, 'requests' => []];
        }
        foreach (self::holding(array_keys($people), $from, $to) as $request) {
            $known = $viewer['role'] === 'admin' || $request['user_id'] === (int) $viewer['id'];
            $people[$request['user_id']]['requests'][] = self::shown($request, $known);
        }
        return array_values($people);
    }

    // What the calendar and the team view show of a request: never the reason, and the kind of
    // permission only when $withKind.
    public static function shown(array $request, bool $withKind): array {
        $shown = array_intersect_key($request, array_flip(self::SHOWN));
        if (!$withKind) $shown['kind'] = null;
        return $shown;
    }

    // Request rows as the API returns them, with the days each one uses worked out: 'days' for
    // whole days, 'minutes' for part of a day, and 'dates', the working days it covers.
    private static function describe(array $rows): array {
        if (!$rows) return [];
        $userIds = array_values(array_unique(array_map(fn($row) => (int) $row['user_id'], $rows)));
        $marks = implode(', ', array_fill(0, count($userIds), '?'));
        $workDays = [];
        $dayMinutes = [];
        foreach (Database::all("SELECT user_id, work_days, day_minutes FROM employment_details WHERE user_id IN ($marks)", $userIds) as $row) {
            $workDays[(int) $row['user_id']] = array_map('intval', explode(',', $row['work_days']));
            $dayMinutes[(int) $row['user_id']] = (int) $row['day_minutes'];
        }
        $daysOff = array_column(self::daysOff(min(array_column($rows, 'start_date')), max(array_column($rows, 'end_date'))), null, 'date');
        return array_map(function ($row) use ($workDays, $dayMinutes, $daysOff) {
            $request = [
                'id' => (int) $row['id'],
                'user_id' => (int) $row['user_id'],
                'person' => $row['person'],
                'type' => $row['type'],
                'kind' => $row['kind_id'] === null ? null : [
                    'id' => (int) $row['kind_id'], 'name' => $row['kind_name'], 'paid' => (bool) (int) $row['paid'], 'uses' => $row['uses'],
                    'days' => $row['kind_days'] === null ? null : (int) $row['kind_days'], 'day_unit' => $row['day_unit'],
                ],
                'start_date' => $row['start_date'],
                'end_date' => $row['end_date'],
                'start_time' => $row['start_time'] === null ? null : substr($row['start_time'], 0, 5),
                'end_time' => $row['end_time'] === null ? null : substr($row['end_time'], 0, 5),
                'note' => $row['note'],
                'status' => $row['status'],
                'decided_by' => $row['decided_by'],
                'decided_at' => $row['decided_at'],
                'cancelled_at' => $row['cancelled_at'],
                'created_at' => $row['created_at'],
            ];
            $count = self::count($request, $workDays[$request['user_id']] ?? TimeOff::WEEKDAYS, $daysOff);
            unset($count['skipped']);
            $bank = $request['type'] === 'banked' ? self::bankMinutes($count, $dayMinutes[$request['user_id']] ?? TimeOff::DAY_MINUTES) : null;
            return $request + $count + ['bank_minutes' => $bank];
        }, $rows);
    }

    // The banked minutes a request for banked time spends: its minutes for part of a day, or a
    // working day's length for each day.
    private static function bankMinutes(array $count, int $dayMinutes): int {
        return $count['minutes'] ?? $count['days'] * $dayMinutes;
    }

    // The working days a request covers, and how much it uses: days, or minutes for part of a day.
    private static function count(array $request, array $workDays, array $daysOff): array {
        $use = TimeOffRules::requestDays($request['start_date'], $request['end_date'], $workDays, $daysOff);
        if ($request['start_time'] !== null) {
            return ['days' => null, 'minutes' => TimeOffRules::minutes($request['start_time'], $request['end_time'])] + $use;
        }
        return ['days' => count($use['dates']), 'minutes' => null] + $use;
    }

    private static function usesVacation(array $request): bool {
        return $request['type'] === 'vacation' || ($request['kind']['uses'] ?? 'none') === 'vacation';
    }

    // Why a request can't be sent, or null.
    private static function problem(int $userId, array $input, array $count, bool $usesVacation, ?array $employment, ?array $vacation,
            ?array $bank = null, ?int $bankMinutes = null): ?string {
        if ($usesVacation && !$employment) return 'Your start date isn’t in Tracker yet, so there are no vacation days to use.';
        if (!$count['dates']) {
            if ($input['start_date'] !== $input['end_date']) return 'Those dates are all rest days or days off, so there’s nothing to ask for.';
            $skipped = $count['skipped'][0];
            $day = TimeOffRules::longDate($skipped['date']);
            if ($skipped['why'] === 'rest') return "$day isn’t one of your working days.";
            return $skipped['why'] === 'official' ? "$day is an official rest day: {$skipped['name']}." : "$day is a day off: {$skipped['name']}.";
        }
        foreach (self::holding([$userId], $input['start_date'], $input['end_date']) as $other) {
            if (TimeOffRules::overlaps($input, $other)) {
                return 'You’ve already asked for time off on ' . TimeOffRules::longDate(max($input['start_date'], $other['start_date'])) . '.';
            }
        }
        if ($usesVacation && $count['days'] > $vacation['left']) {
            return 'That’s ' . self::days($count['days']) . ', and you have ' . self::days(max(0, $vacation['left'])) . ' left.';
        }
        if ($bank !== null && $bankMinutes > $bank['left']) {
            return 'That’s ' . TimeOffRules::duration($bankMinutes) . ', and you have ' . ($bank['left'] > 0 ? TimeOffRules::duration($bank['left']) . ' of' : 'no') . ' banked time left.';
        }
        return null;
    }

    // A note when a request runs longer than its kind of permission usually does.
    private static function warning(?array $kind, array $request, array $count): ?string {
        if (!$kind || $kind['days'] === null || $request['start_time'] !== null) return null;
        $calendar = $kind['day_unit'] === 'calendar';
        $length = $calendar ? TimeOffRules::daysBetween($request['start_date'], $request['end_date']) : $count['days'];
        if ($length <= $kind['days']) return null;
        $usual = $kind['days'] . ($calendar ? ' day' : ' working day') . ($kind['days'] === 1 ? '' : 's');
        return "{$kind['name']} is usually $usual, and this is $length.";
    }

    private static function days(int $days): string {
        return $days === 1 ? '1 day' : "$days days";
    }

    private static function lock(int $id): ?array {
        return Database::one('SELECT id, user_id, status, start_date, start_time FROM time_off_requests WHERE id = ?'
            . (TimeOff::mysql() ? ' FOR UPDATE' : ''), [$id]);
    }

    private static function kindRow(array $row): array {
        return [
            'id' => (int) $row['id'],
            'name' => $row['name'],
            'paid' => (bool) (int) $row['paid'],
            'uses' => $row['uses'],
            'days' => $row['days'] === null ? null : (int) $row['days'],
            'day_unit' => $row['day_unit'],
            'note' => $row['note'],
            'active' => (bool) (int) $row['active'],
        ];
    }
}
