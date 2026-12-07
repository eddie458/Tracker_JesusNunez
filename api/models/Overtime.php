<?php
declare(strict_types=1);

// Overtime and banked time. Someone logs overtime, often from what Tracker spots in their logged
// tasks, and an administrator approves it, since the employer has to authorise overtime. Each
// week's overtime splits into double and triple pay at the limits in force (articles 66 to 68),
// and overtime saved as time off adds to the person's banked time, which requests for banked time
// spend. Like the days a request uses, the split and the banked time are worked out from the
// entries every time, never stored. Work logged on official rest days is flagged, since article
// 75 pays it double on top of the day's pay.
final class Overtime {
    public const COMPENSATIONS = ['paid', 'saved'];
    public const LIMIT_FIELDS = ['week_hours', 'double_hours', 'triple_hours', 'day_hours', 'week_days'];
    public const EMPTY_BANK = ['saved' => 0, 'adjusted' => 0, 'waiting' => 0, 'used' => 0, 'requested' => 0, 'left' => 0];
    // The most an adjustment of banked time can add or take away: 999 hours.
    private const MOST_ADJUSTED = 59940;
    // How many days back Tracker looks for overtime in logged tasks, today included.
    public const SUGGESTION_DAYS = 14;
    // Less than this over the working day isn't worth suggesting, in minutes.
    private const SMALLEST_SUGGESTION = 15;
    private const SAVING_SETTING = 'time_off.overtime_saving';
    private const SELECT = 'SELECT o.id, o.user_id, u.name AS person, o.date, o.start_time, o.end_time, o.task_id, t.name AS task,
            o.compensation, o.bank_rate, o.status, d.name AS decided_by, o.decided_at, o.cancelled_at, o.created_at
        FROM overtime_entries o JOIN users u ON u.id = o.user_id
        LEFT JOIN tasks t ON t.id = o.task_id LEFT JOIN users d ON d.id = o.decided_by';

    // How the company saves overtime as time off: pay_rate, hour_for_hour, or off.
    public static function saving(): string {
        $saving = TimeOff::setting(self::SAVING_SETTING);
        return in_array($saving, TimeOffRules::SAVING, true) ? $saving : TimeOffRules::DEFAULT_SAVING;
    }

    public static function setSaving(string $saving): void {
        TimeOff::saveSetting(self::SAVING_SETTING, $saving);
    }

    // The law's overtime limits, by the date each set starts, oldest first.
    public static function limits(): array {
        $rows = Database::all('SELECT id, starts_on, week_hours, double_hours, triple_hours, day_hours, week_days FROM overtime_limits ORDER BY starts_on');
        return array_map(fn($row) => ['id' => (int) $row['id'], 'starts_on' => $row['starts_on']]
            + array_map('intval', array_intersect_key($row, array_flip(self::LIMIT_FIELDS))), $rows);
    }

    // Adds a set of limits from a date, or corrects the set with $id. No two start on one date.
    public static function saveLimits(?int $id, array $set): array {
        return Database::transaction(function () use ($id, $set) {
            if ($id !== null && !Database::one('SELECT id FROM overtime_limits WHERE id = ?', [$id])) throw new ApiException('Overtime limits not found', 404);
            if (Database::one('SELECT id FROM overtime_limits WHERE starts_on = ? AND id <> ?', [$set['starts_on'], $id ?? 0])) {
                throw new ApiException('There are limits from ' . TimeOffRules::longDate($set['starts_on']) . ' already', 422);
            }
            $values = [$set['starts_on'], ...array_map(fn($field) => $set[$field], self::LIMIT_FIELDS), gmdate('Y-m-d H:i:s')];
            if ($id === null) {
                $id = Database::insert('INSERT INTO overtime_limits (starts_on, week_hours, double_hours, triple_hours, day_hours, week_days, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)', $values);
            } else {
                Database::exec('UPDATE overtime_limits SET starts_on = ?, week_hours = ?, double_hours = ?, triple_hours = ?, day_hours = ?, week_days = ?,
                    updated_at = ? WHERE id = ?', [...$values, $id]);
            }
            return array_values(array_filter(self::limits(), fn($row) => $row['id'] === $id))[0];
        });
    }

    public static function find(int $id): ?array {
        return self::describe(Database::all(self::SELECT . ' WHERE o.id = ?', [$id]))[0] ?? null;
    }

    // Someone's overtime on or after $since, and every earlier entry saved as time off and
    // approved, since their banked time counts it. Newest first.
    public static function forPerson(int $userId, string $since): array {
        return self::describe(Database::all(self::SELECT . " WHERE o.user_id = ? AND (o.date >= ? OR (o.compensation = 'saved' AND o.status = 'approved'))
            ORDER BY o.date DESC, o.start_time DESC, o.id DESC", [$userId, $since]));
    }

    // The overtime of $userIds that waits or is approved, between two dates, in order.
    public static function holding(array $userIds, string $from, string $to): array {
        if (!$userIds) return [];
        $marks = implode(', ', array_fill(0, count($userIds), '?'));
        return self::describe(Database::all(self::SELECT . " WHERE o.user_id IN ($marks) AND o.status IN ('pending', 'approved')
            AND o.date BETWEEN ? AND ? ORDER BY o.date, o.start_time, o.id", [...$userIds, $from, $to]));
    }

    // What waits for an administrator, earliest first, from people still active.
    public static function waiting(): array {
        return self::describe(Database::all(self::SELECT . " WHERE o.status = 'pending' AND u.is_active = 1 ORDER BY o.date, o.start_time, o.id"));
    }

    // How many entries from people still active wait for approval between two dates.
    public static function waitingBetween(string $from, string $to): int {
        return (int) Database::one("SELECT COUNT(*) AS n FROM overtime_entries o JOIN users u ON u.id = o.user_id
            WHERE o.status = 'pending' AND u.is_active = 1 AND o.date BETWEEN ? AND ?", [$from, $to])['n'];
    }

    // Everyone's approved overtime between two dates, for payroll, in date and time order: each
    // entry's minutes at double and triple pay, and what saved ones add to banked time. Only
    // approved overtime is paid, so each week splits among its approved entries alone, including
    // those just outside the dates; while some of a week still waits for approval, that can differ
    // from the split the lists show, which counts what waits too.
    public static function approvedBetween(string $from, string $to): array {
        $rows = Database::all(self::SELECT . " WHERE o.status = 'approved' AND o.date BETWEEN ? AND ? ORDER BY o.date, o.start_time, o.id",
            [TimeOffRules::weekStart($from), TimeOffRules::addDays(TimeOffRules::weekStart($to), 6)]);
        $limits = self::limits();
        $weeks = [];
        foreach ($rows as $row) $weeks[(int) $row['user_id'] . ' ' . TimeOffRules::weekStart($row['date'])][] = self::times($row);
        $split = [];
        foreach ($weeks as $week) $split += TimeOffRules::splitWeek($week, $limits);
        $entries = [];
        foreach ($rows as $row) {
            if ($row['date'] < $from || $row['date'] > $to) continue;
            $entry = self::times($row);
            $part = $split[$entry['id']];
            $entries[] = [
                'id' => $entry['id'],
                'user_id' => (int) $row['user_id'],
                'person' => $row['person'],
                'date' => $row['date'],
                'start_time' => $entry['start_time'],
                'end_time' => $entry['end_time'],
                'minutes' => TimeOffRules::minutes($entry['start_time'], $entry['end_time']),
                'task' => $row['task_id'] === null ? null : ['id' => (int) $row['task_id'], 'name' => $row['task']],
                'compensation' => $row['compensation'],
                'double' => $part['double'],
                'triple' => $part['triple'],
                'banked' => $row['compensation'] === 'saved' ? TimeOffRules::banked($part, $row['bank_rate'] ?? TimeOffRules::DEFAULT_SAVING) : null,
            ];
        }
        return $entries;
    }

    // What overtime would be, as the panel's fields change: its minutes at double and triple pay,
    // its week's totals, what it would add to banked time if it's saved ('banked', null when the
    // company doesn't save overtime), where it goes past the law's limits, and why it can't be
    // sent, if it can't. $input has been through v_overtime_entry.
    public static function preview(int $userId, array $input, string $today): array {
        if ($input['task_id'] !== null && !Database::one('SELECT id FROM tasks WHERE id = ? AND user_id = ?', [$input['task_id'], $userId])) {
            throw new ApiException('task_id must be one of your own tasks', 422);
        }
        $saving = self::saving();
        $limits = self::limits();
        $monday = TimeOffRules::weekStart($input['date']);
        $sunday = TimeOffRules::addDays($monday, 6);
        $entry = ['id' => 0, 'date' => $input['date'], 'start_time' => $input['start_time'], 'end_time' => $input['end_time']];
        // The new entry takes its place by date and time, after any that start at the same moment.
        $week = [...self::weekEntries($userId, $monday), $entry];
        usort($week, fn($a, $b) => [$a['date'], $a['start_time']] <=> [$b['date'], $b['start_time']]);
        $split = TimeOffRules::splitWeek($week, $limits);
        $employment = TimeOff::employment($userId);
        return [
            'minutes' => TimeOffRules::minutes($input['start_time'], $input['end_time']),
            'double' => $split[0]['double'],
            'triple' => $split[0]['triple'],
            'banked' => $saving === 'off' ? null : TimeOffRules::banked($split[0], $saving),
            'saving' => $saving,
            'week' => [
                'from' => $monday,
                'to' => $sunday,
                'double' => array_sum(array_column($split, 'double')),
                'triple' => array_sum(array_column($split, 'triple')),
                'double_limit' => TimeOffRules::limitsOn($limits, $monday)['double_hours'] * 60,
            ],
            'warnings' => TimeOffRules::overtimeWarnings($entry, $week, $limits, self::ordinary($employment, $input['date'], self::daysOff($input['date'], $input['date']))),
            'problem' => self::problem($userId, $input, $saving, $employment),
        ];
    }

    // Saves overtime of $userId's own, waiting for approval. Overtime saved as time off keeps how
    // the company saved it at the time.
    public static function create(int $userId, array $input, string $today): array {
        return Database::transaction(function () use ($userId, $input, $today) {
            // One person's entries wait for each other, so two can't overlap.
            TimeOff::lockPerson($userId);
            $preview = self::preview($userId, $input, $today);
            if ($preview['problem'] !== null) throw new ApiException($preview['problem'], 422);
            $id = Database::insert('INSERT INTO overtime_entries (user_id, date, start_time, end_time, task_id, compensation, bank_rate, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$userId, $input['date'], $input['start_time'], $input['end_time'], $input['task_id'],
                $input['compensation'], $input['compensation'] === 'saved' ? $preview['saving'] : null, 'pending', gmdate('Y-m-d H:i:s')]);
            return self::find($id);
        });
    }

    // The person can cancel their overtime while it waits for approval; an administrator can
    // cancel any that waits or is approved.
    public static function cancel(int $id, array $user): array {
        return Database::transaction(function () use ($id, $user) {
            $row = self::lock($id);
            $admin = $user['role'] === 'admin';
            if (!$row || (!$admin && (int) $row['user_id'] !== (int) $user['id'])) throw new ApiException('Overtime not found', 404);
            if (!in_array($row['status'], ['pending', 'approved'], true)) throw new ApiException("This overtime is already {$row['status']}", 422);
            if (!$admin && $row['status'] === 'approved') throw new ApiException('This overtime is approved, so only an administrator can cancel it', 422);
            Database::exec("UPDATE overtime_entries SET status = 'cancelled', cancelled_by = ?, cancelled_at = ? WHERE id = ?",
                [(int) $user['id'], gmdate('Y-m-d H:i:s'), $id]);
            return self::find($id);
        });
    }

    // An administrator approves or declines overtime waiting for approval.
    public static function decide(int $id, int $adminId, string $status): array {
        return Database::transaction(function () use ($id, $adminId, $status) {
            $row = self::lock($id);
            if (!$row) throw new ApiException('Overtime not found', 404);
            if ($row['status'] !== 'pending') throw new ApiException("This overtime is already {$row['status']}", 422);
            Database::exec('UPDATE overtime_entries SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?',
                [$status, $adminId, gmdate('Y-m-d H:i:s'), $id]);
            return self::find($id);
        });
    }

    // Someone's banked time, in minutes: what approved overtime saved as time off added ('saved'),
    // what administrators added or took away by hand ('adjusted'), what saved overtime waiting
    // for approval would add ('waiting'), what approved requests for banked time used and what
    // those waiting for approval ask for ('requested'). What's left counts both kinds of request,
    // as vacation does, but only approved overtime.
    public static function bank(int $userId): array {
        return self::banks($userId)[$userId] ?? self::EMPTY_BANK;
    }

    // Banked time by person: everyone's, or one person's.
    public static function banks(?int $userId = null): array {
        $rows = Database::all(self::SELECT . " WHERE o.compensation = 'saved' AND o.status IN ('pending', 'approved')"
            . ($userId === null ? '' : ' AND o.user_id = ?'), $userId === null ? [] : [$userId]);
        $banks = [];
        foreach (self::describe($rows) as $entry) {
            $banks[$entry['user_id']] ??= self::EMPTY_BANK;
            $banks[$entry['user_id']][$entry['status'] === 'approved' ? 'saved' : 'waiting'] += $entry['banked'];
        }
        foreach (Database::all('SELECT user_id, SUM(minutes) AS minutes FROM banked_time_adjustments'
                . ($userId === null ? '' : ' WHERE user_id = ?') . ' GROUP BY user_id', $userId === null ? [] : [$userId]) as $row) {
            $banks[(int) $row['user_id']] ??= self::EMPTY_BANK;
            $banks[(int) $row['user_id']]['adjusted'] = (int) $row['minutes'];
        }
        foreach (TimeOffRequests::bankUsed($userId) as $id => $used) $banks[$id] = array_merge($banks[$id] ?? self::EMPTY_BANK, $used);
        return array_map(fn($bank) => array_merge($bank, ['left' => $bank['saved'] + $bank['adjusted'] - $bank['used'] - $bank['requested']]), $banks);
    }

    // Someone's adjustments of banked time, newest first, with the name of the administrator who
    // added each one.
    public static function bankAdjustments(int $userId): array {
        $rows = Database::all(
            'SELECT a.id, a.minutes, a.effective_date, a.reason, a.created_at, u.name AS created_by
               FROM banked_time_adjustments a LEFT JOIN users u ON u.id = a.created_by
              WHERE a.user_id = ? ORDER BY a.effective_date DESC, a.id DESC', [$userId]);
        return array_map(fn($row) => ['id' => (int) $row['id'], 'minutes' => (int) $row['minutes']] + $row, $rows);
    }

    // Adds $minutes of banked time, negative to take some away, or whatever leaves $left, and
    // returns the adjustment's id and minutes.
    public static function adjustBank(int $userId, int $adminId, ?int $minutes, ?int $left, string $date, string $reason): array {
        return Database::transaction(function () use ($userId, $adminId, $minutes, $left, $date, $reason) {
            // Adjustments to one person's banked time wait for each other, so "set what's left"
            // sees the last one.
            TimeOff::lockPerson($userId);
            if ($left !== null) {
                $minutes = $left - self::bank($userId)['left'];
                if ($minutes === 0) throw new ApiException('Banked time left is already ' . TimeOffRules::duration($left), 422);
                if (abs($minutes) > self::MOST_ADJUSTED) throw new ApiException('An adjustment can add or take away at most 999 hours', 422);
            }
            $id = Database::insert('INSERT INTO banked_time_adjustments (user_id, minutes, effective_date, reason, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?)', [$userId, $minutes, $date, $reason, $adminId, gmdate('Y-m-d H:i:s')]);
            return ['id' => $id, 'minutes' => $minutes];
        });
    }

    // Days in the last two weeks when someone logged more than their working day and hasn't yet
    // logged the difference as overtime: the minutes logged ('logged'), the working day's
    // ('working_day'), the overtime already logged that day ('overtime'), and the overtime
    // suggested ('minutes', 'start_time', 'end_time'), with the day's last task. A day they don't
    // work, or have off, has a working day of nothing. Official rest days are left out, since
    // work on them is flagged instead (restDayWork). Newest first.
    public static function suggestions(int $userId, string $today): array {
        $from = TimeOffRules::addDays($today, 1 - self::SUGGESTION_DAYS);
        $logged = [];
        foreach (Database::all('SELECT work_date, SUM(minutes) AS minutes FROM task_day_hours WHERE user_id = ? AND work_date BETWEEN ? AND ?
                GROUP BY work_date', [$userId, $from, $today]) as $row) {
            $logged[$row['work_date']] = (int) $row['minutes'];
        }
        if (!$logged) return [];
        $employment = TimeOff::employment($userId);
        $off = self::daysOff($from, $today);
        $rest = array_column(TimeOffRules::restDaysBetween($from, $today), 'name', 'date');
        foreach (TimeOffRequests::daysOff($from, $today) as $day) {
            if ($day['kind'] === 'election') $rest[$day['date']] = $day['name'];
        }
        // Time off taken from each date's working day: all of it for whole days.
        $away = [];
        foreach (TimeOffRequests::holding([$userId], $from, $today) as $request) {
            foreach ($request['dates'] as $date) $away[$date] = ($away[$date] ?? 0) + ($request['minutes'] ?? TimeOffRules::MAX_DAY_MINUTES);
        }
        // Overtime already logged, as minutes since midnight.
        $done = [];
        foreach (self::holding([$userId], $from, $today) as $entry) {
            $done[$entry['date']][] = [TimeOffRules::minutes('00:00', $entry['start_time']), TimeOffRules::minutes('00:00', $entry['end_time'])];
        }
        $last = self::lastTasks($userId, $from, $today);
        $suggestions = [];
        foreach ($logged as $date => $minutes) {
            if (isset($rest[$date]) || !isset($last[$date])) continue;
            $working = max(0, self::ordinary($employment, $date, $off) - ($away[$date] ?? 0));
            $over = $minutes - $working;
            $already = array_sum(array_map(fn($span) => $span[1] - $span[0], $done[$date] ?? []));
            if ($over - $already < self::SMALLEST_SUGGESTION) continue;
            // The overtime is taken to be the day's last minutes, up to the end of its last task.
            // Less what's already logged, the latest free stretch is suggested, so a suggestion
            // never overlaps overtime already logged; once that's logged, the next comes.
            $end = TimeOffRules::minutes('00:00', min($last[$date]['end'], '23:59'));
            $free = [[max(0, $end - $over), $end]];
            foreach ($done[$date] ?? [] as [$spanStart, $spanEnd]) {
                $left = [];
                foreach ($free as [$freeStart, $freeEnd]) {
                    if ($spanEnd <= $freeStart || $spanStart >= $freeEnd) { $left[] = [$freeStart, $freeEnd]; continue; }
                    if ($freeStart < $spanStart) $left[] = [$freeStart, $spanStart];
                    if ($spanEnd < $freeEnd) $left[] = [$spanEnd, $freeEnd];
                }
                $free = $left;
            }
            $stretch = null;
            foreach ($free as [$freeStart, $freeEnd]) {
                if ($freeEnd - $freeStart >= self::SMALLEST_SUGGESTION && ($stretch === null || $freeEnd > $stretch[1])) $stretch = [$freeStart, $freeEnd];
            }
            if ($stretch === null) continue;
            $length = min($over - $already, $stretch[1] - $stretch[0]);
            $suggestions[] = [
                'date' => $date,
                'logged' => $minutes,
                'working_day' => $working,
                'overtime' => $already,
                'minutes' => $length,
                'start_time' => self::clock($stretch[1] - $length),
                'end_time' => self::clock($stretch[1]),
                'task' => ['id' => $last[$date]['id'], 'name' => $last[$date]['name']],
            ];
        }
        usort($suggestions, fn($a, $b) => strcmp($b['date'], $a['date']));
        return $suggestions;
    }

    // Work logged on official rest days, which article 75 pays double on top of the day's pay:
    // each date someone logged time on one, between two dates, with the rest day's name and the
    // minutes, newest first. Election days count, since article 74 makes them official rest days.
    // $userIds null means every active administrator and employee.
    public static function restDayWork(?array $userIds, string $from, string $to): array {
        $days = array_column(TimeOffRules::restDaysBetween($from, $to), 'name', 'date');
        foreach (TimeOffRequests::daysOff($from, $to) as $day) {
            if ($day['kind'] === 'election') $days[$day['date']] = $day['name'];
        }
        if (!$days || $userIds === []) return [];
        $dates = array_keys($days);
        $params = $dates;
        $who = '';
        if ($userIds !== null) {
            $who = ' AND h.user_id IN (' . implode(', ', array_fill(0, count($userIds), '?')) . ')';
            $params = [...$params, ...$userIds];
        }
        $rows = Database::all('SELECT h.user_id, u.name, h.work_date, SUM(h.minutes) AS minutes FROM task_day_hours h JOIN users u ON u.id = h.user_id
            WHERE h.work_date IN (' . implode(', ', array_fill(0, count($dates), '?')) . ")$who AND u.is_active = 1 AND u.role IN ('admin', 'employee')
            GROUP BY h.user_id, u.name, h.work_date ORDER BY h.work_date DESC, u.name", $params);
        return array_map(fn($row) => ['user_id' => (int) $row['user_id'], 'person' => $row['name'], 'date' => $row['work_date'],
            'name' => $days[$row['work_date']], 'minutes' => (int) $row['minutes']], $rows);
    }

    // Entries as the API returns them, with what each comes to: its minutes and, for those that
    // wait or are approved, their week's split into 'double' and 'triple' minutes, what saved ones
    // add to banked time ('banked'), and where their week goes past the law's limits ('warnings').
    private static function describe(array $rows): array {
        if (!$rows) return [];
        $limits = self::limits();
        $weeks = [];
        foreach ($rows as $row) $weeks[(int) $row['user_id']][TimeOffRules::weekStart($row['date'])] = true;
        $split = [];
        $warnings = [];
        foreach ($weeks as $userId => $mondays) {
            $employment = TimeOff::employment($userId);
            foreach (array_keys($mondays) as $monday) {
                $week = self::weekEntries($userId, $monday);
                $off = self::daysOff($monday, TimeOffRules::addDays($monday, 6));
                $split += TimeOffRules::splitWeek($week, $limits);
                foreach ($week as $entry) {
                    $warnings[$entry['id']] = TimeOffRules::overtimeWarnings($entry, $week, $limits, self::ordinary($employment, $entry['date'], $off));
                }
            }
        }
        return array_map(function ($row) use ($split, $warnings) {
            $entry = self::times($row);
            $part = $split[$entry['id']] ?? null;
            return [
                'id' => $entry['id'],
                'user_id' => (int) $row['user_id'],
                'person' => $row['person'],
                'date' => $row['date'],
                'start_time' => $entry['start_time'],
                'end_time' => $entry['end_time'],
                'minutes' => TimeOffRules::minutes($entry['start_time'], $entry['end_time']),
                'task' => $row['task_id'] === null ? null : ['id' => (int) $row['task_id'], 'name' => $row['task']],
                'compensation' => $row['compensation'],
                'status' => $row['status'],
                'double' => $part['double'] ?? null,
                'triple' => $part['triple'] ?? null,
                'banked' => $part !== null && $row['compensation'] === 'saved' ? TimeOffRules::banked($part, $row['bank_rate'] ?? TimeOffRules::DEFAULT_SAVING) : null,
                'warnings' => $warnings[$entry['id']] ?? [],
                'decided_by' => $row['decided_by'],
                'decided_at' => $row['decided_at'],
                'cancelled_at' => $row['cancelled_at'],
                'created_at' => $row['created_at'],
            ];
        }, $rows);
    }

    // Someone's entries that wait or are approved in the week from $monday, in order, as the
    // rules take them.
    private static function weekEntries(int $userId, string $monday): array {
        return array_map([self::class, 'times'], Database::all("SELECT id, date, start_time, end_time FROM overtime_entries
            WHERE user_id = ? AND status IN ('pending', 'approved') AND date BETWEEN ? AND ? ORDER BY date, start_time, id",
            [$userId, $monday, TimeOffRules::addDays($monday, 6)]));
    }

    // An entry's id, date and times as HH:MM; MySQL gives times with seconds.
    private static function times(array $row): array {
        return ['id' => (int) $row['id'], 'date' => $row['date'], 'start_time' => substr($row['start_time'], 0, 5), 'end_time' => substr($row['end_time'], 0, 5)];
    }

    // Minutes since midnight as HH:MM.
    private static function clock(int $minutes): string {
        return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
    }

    // The dates between two dates that nobody works: official rest days and the company's days off.
    private static function daysOff(string $from, string $to): array {
        $dates = array_fill_keys(array_column(TimeOffRules::restDaysBetween($from, $to), 'date'), true);
        foreach (TimeOffRequests::daysOff($from, $to) as $day) $dates[$day['date']] = true;
        return $dates;
    }

    // The minutes of someone's working day on $date: none on the days they don't work or in $off,
    // the dates nobody works.
    private static function ordinary(?array $employment, string $date, array $off): int {
        if (isset($off[$date]) || !in_array(TimeOffRules::weekday($date), $employment['work_days'] ?? TimeOff::WEEKDAYS, true)) return 0;
        return $employment['day_minutes'] ?? TimeOff::DAY_MINUTES;
    }

    // When each date's last task ends between two dates, as HH:MM (24:00 for one that runs past
    // midnight), with the task. A task that ends at midnight belongs to the day before.
    private static function lastTasks(int $userId, string $from, string $to): array {
        $last = [];
        foreach (Database::all('SELECT id, name, start_datetime, end_datetime FROM tasks WHERE user_id = ? AND start_datetime < ? AND end_datetime > ?',
                [$userId, TimeOffRules::addDays($to, 1) . ' 00:00:00', "$from 00:00:00"]) as $task) {
            $endDate = substr($task['end_datetime'], 0, 10);
            for ($date = max($from, substr($task['start_datetime'], 0, 10)); $date <= min($to, $endDate); $date = TimeOffRules::addDays($date, 1)) {
                $end = $date === $endDate ? substr($task['end_datetime'], 11, 5) : '24:00';
                if ($end === '00:00' || (isset($last[$date]) && $last[$date]['end'] >= $end)) continue;
                $last[$date] = ['end' => $end, 'id' => (int) $task['id'], 'name' => $task['name']];
            }
        }
        return $last;
    }

    // Why overtime can't be sent, or null.
    private static function problem(int $userId, array $input, string $saving, ?array $employment): ?string {
        if ($input['compensation'] === 'saved' && $saving === 'off') return 'The company pays all overtime, so it can’t be saved as time off.';
        if ($employment && $input['date'] < $employment['start_date']) return 'That’s before your start date, ' . TimeOffRules::longDate($employment['start_date']) . '.';
        foreach (self::weekEntries($userId, TimeOffRules::weekStart($input['date'])) as $other) {
            if ($other['date'] === $input['date'] && $input['start_time'] < $other['end_time'] && $other['start_time'] < $input['end_time']) {
                return "You’ve already logged overtime from {$other['start_time']} to {$other['end_time']} that day.";
            }
        }
        return null;
    }

    private static function lock(int $id): ?array {
        return Database::one('SELECT id, user_id, status FROM overtime_entries WHERE id = ?' . (TimeOff::mysql() ? ' FOR UPDATE' : ''), [$id]);
    }
}
