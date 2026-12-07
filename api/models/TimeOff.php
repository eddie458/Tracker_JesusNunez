<?php
declare(strict_types=1);

// Each person's employment details, the company's settings and the balance adjustments, and
// the summaries built from them. TimeOffRules does the arithmetic; Overtime keeps overtime and
// banked time.
final class TimeOff {
    // Time off is kept for the people who use the workspace.
    public const ROLES = ['admin', 'employee'];
    // The working days and the day's length of someone whose details aren't in Tracker yet.
    public const WEEKDAYS = [1, 2, 3, 4, 5];
    public const DAY_MINUTES = 480;
    private const RULE_SETTING = 'time_off.vacation_rule';

    // An active administrator or employee, or a 404.
    public static function person(int $id): array {
        $row = Database::one('SELECT id, name, role FROM users WHERE id = ? AND is_active = 1', [$id]);
        if (!$row || !in_array($row['role'], self::ROLES, true)) {
            throw new ApiException('Time off is kept for active administrators and employees', 404);
        }
        return ['id' => (int) $row['id'], 'name' => $row['name'], 'role' => $row['role']];
    }

    public static function companyRule(): string {
        $rule = self::setting(self::RULE_SETTING);
        return in_array($rule, TimeOffRules::RULES, true) ? $rule : TimeOffRules::DEFAULT_RULE;
    }

    public static function setCompanyRule(string $rule): void {
        self::saveSetting(self::RULE_SETTING, $rule);
    }

    // A company setting from app_settings, or null when it has never been set.
    public static function setting(string $name): ?string {
        return Database::one('SELECT value FROM app_settings WHERE name = ?', [$name])['value'] ?? null;
    }

    public static function saveSetting(string $name, string $value): void {
        $now = gmdate('Y-m-d H:i:s');
        Database::exec('INSERT INTO app_settings (name, value, updated_at) VALUES (?, ?, ?) '
            . self::onConflict('name') . ' value = ?, updated_at = ?', [$name, $value, $now, $value, $now]);
    }

    public static function employment(int $userId): ?array {
        $row = Database::one('SELECT start_date, work_days, day_minutes, vacation_rule FROM employment_details WHERE user_id = ?', [$userId]);
        return $row ? self::employmentRow($row) : null;
    }

    // $rule null follows the company's rule. $dayMinutes is the length of the working day.
    public static function saveEmployment(int $userId, string $start, array $workDays, ?string $rule, int $dayMinutes = self::DAY_MINUTES): void {
        Database::transaction(function () use ($userId, $start, $workDays, $rule, $dayMinutes) {
            self::lockPerson($userId);
            $now = gmdate('Y-m-d H:i:s');
            $days = implode(',', $workDays);
            Database::exec('INSERT INTO employment_details (user_id, start_date, work_days, day_minutes, vacation_rule, updated_at) VALUES (?, ?, ?, ?, ?, ?) '
                . self::onConflict('user_id') . ' start_date = ?, work_days = ?, day_minutes = ?, vacation_rule = ?, updated_at = ?',
                [$userId, $start, $days, $dayMinutes, $rule, $now, $start, $days, $dayMinutes, $rule, $now]);
        });
    }

    // Newest first, with the name of the administrator who added each one.
    public static function adjustments(int $userId): array {
        $rows = Database::all(
            'SELECT a.id, a.days, a.effective_date, a.reason, a.created_at, u.name AS created_by
               FROM time_off_adjustments a LEFT JOIN users u ON u.id = a.created_by
              WHERE a.user_id = ? ORDER BY a.effective_date DESC, a.id DESC', [$userId]);
        return array_map(fn($row) => ['id' => (int) $row['id'], 'days' => (int) $row['days']] + $row, $rows);
    }

    // Adds $days, or whatever makes the balance $left, and returns the adjustment's id and days.
    public static function adjust(int $userId, int $adminId, ?int $days, ?int $left, string $date, string $reason, string $today): array {
        return Database::transaction(function () use ($userId, $adminId, $days, $left, $date, $reason, $today) {
            // Adjustments to one balance wait for each other, so "set the balance" sees the last one.
            self::lockPerson($userId);
            $employment = self::employment($userId);
            if (!$employment) throw new ApiException('Add a start date before adjusting the balance', 422);
            if ($left !== null) {
                $days = $left - self::vacationFor($userId, $employment, $today)['left'];
                if ($days === 0) throw new ApiException("The balance is already $left days", 422);
                if (abs($days) > 999) throw new ApiException('An adjustment can add or take away at most 999 days', 422);
            }
            $id = Database::insert('INSERT INTO time_off_adjustments (user_id, days, effective_date, reason, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?)', [$userId, $days, $date, $reason, $adminId, gmdate('Y-m-d H:i:s')]);
            return ['id' => $id, 'days' => $days];
        });
    }

    // The vacation figures on $today: the latest and next year's days, the balance and when
    // the days left are due. $used is the vacation days that requests hold.
    public static function vacation(array $employment, string $companyRule, array $adjustments, string $today, int $used = 0): array {
        $start = $employment['start_date'];
        $rule = $employment['vacation_rule'] ?? $companyRule;
        $grants = TimeOffRules::grants($start, $rule, $today);
        return [
            'current' => $grants ? end($grants) : null,
            'next' => TimeOffRules::grant($start, $rule, count($grants) + 1),
        ] + TimeOffRules::balance($grants, $adjustments, $used) + ['grants' => $grants];
    }

    // Someone's vacation figures, counting the days held by their requests waiting for
    // approval or approved, and $extra more for a request not sent yet.
    public static function vacationFor(int $userId, array $employment, string $today, int $extra = 0): array {
        $used = (TimeOffRequests::vacationUsed($userId)[$userId] ?? 0) + $extra;
        return self::vacation($employment, self::companyRule(), self::adjustments($userId), $today, $used);
    }

    // Everything the Time off page shows for one person, with their requests and overtime from
    // the last year, any earlier requests that hold vacation days, and their banked time. Viewers
    // see neither the reasons nor the kinds of permission. Only the person themselves ($own) get
    // the overtime Tracker spots in their logged tasks.
    public static function summary(int $userId, string $today, bool $withReasons, bool $own = false): array {
        $person = self::person($userId);
        $companyRule = self::companyRule();
        $employment = self::employment($userId);
        $adjustments = self::adjustments($userId);
        $since = TimeOffRules::addMonths($today, -12);
        $requests = TimeOffRequests::forPerson($userId, $since);
        $used = TimeOffRequests::vacationUsed($userId)[$userId] ?? 0;
        return [
            'today' => $today,
            'person' => $person,
            'company_rule' => $companyRule,
            'employment' => $employment ? self::describe($employment, $companyRule, $today) : null,
            'vacation' => $employment ? self::vacation($employment, $companyRule, $adjustments, $today, $used) : null,
            'adjustments' => $withReasons ? $adjustments : array_map(fn($row) => ['reason' => null] + $row, $adjustments),
            'requests' => $withReasons ? $requests : array_map(fn($row) => ['kind' => null, 'note' => null] + $row, $requests),
            'next_rest_day' => TimeOffRules::restDaysBetween($today, TimeOffRules::addMonths($today, 13))[0] ?? null,
            'overtime_saving' => Overtime::saving(),
            'overtime' => Overtime::forPerson($userId, $since),
            'bank' => Overtime::bank($userId),
            'suggestions' => $own ? Overtime::suggestions($userId, $today) : [],
            'rest_day_work' => Overtime::restDayWork([$userId], $since, $today),
        ];
    }

    // Someone's dates between $from and $to, for the calendar: the start date, each
    // anniversary with the vacation days that arrive on it, and the use-by date of each year
    // that still has days.
    public static function events(int $userId, string $from, string $to, string $today): array {
        $employment = self::employment($userId);
        if (!$employment) return [];
        $companyRule = self::companyRule();
        $start = $employment['start_date'];
        $ahead = ($employment['vacation_rule'] ?? $companyRule) === 'from_start';
        $events = [];
        if ($start >= $from && $start <= $to) {
            $events[] = ['date' => $start, 'kind' => 'start', 'days' => $ahead ? TimeOffRules::vacationDays(1) : 0];
        }
        for ($years = max(1, TimeOffRules::service($start, $from)['years']); ($date = TimeOffRules::anniversary($start, $years)) <= $to; $years++) {
            if ($date >= $from) {
                $events[] = ['date' => $date, 'kind' => 'anniversary', 'years' => $years, 'days' => TimeOffRules::vacationDays($ahead ? $years + 1 : $years)];
            }
        }
        foreach (self::vacationFor($userId, $employment, $today)['due'] as $due) {
            if ($due['use_by'] >= $from && $due['use_by'] <= $to) $events[] = ['date' => $due['use_by'], 'kind' => 'due', 'year' => $due['year'], 'days' => $due['days']];
        }
        usort($events, fn($a, $b) => $a['date'] <=> $b['date']);
        return $events;
    }

    // The Administration tab: the company's rule, how it saves overtime and the law's overtime
    // limits, every active administrator and employee with their details, vacation and banked
    // time, and the work logged on official rest days in the last year.
    public static function people(string $today): array {
        $companyRule = self::companyRule();
        $used = TimeOffRequests::vacationUsed();
        $banks = Overtime::banks();
        $totals = [];
        foreach (Database::all('SELECT user_id, SUM(days) AS days FROM time_off_adjustments GROUP BY user_id') as $row) {
            $totals[(int) $row['user_id']] = [['days' => (int) $row['days']]];
        }
        $rows = Database::all(
            "SELECT u.id, u.name, u.role, e.start_date, e.work_days, e.day_minutes, e.vacation_rule
               FROM users u LEFT JOIN employment_details e ON e.user_id = u.id
              WHERE u.is_active = 1 AND u.role IN ('admin', 'employee') ORDER BY u.name, u.id");
        $people = [];
        foreach ($rows as $row) {
            $id = (int) $row['id'];
            $person = ['id' => $id, 'name' => $row['name'], 'role' => $row['role'], 'employment' => null, 'vacation' => null,
                'bank' => $banks[$id] ?? Overtime::EMPTY_BANK];
            if ($row['start_date'] !== null) {
                $employment = self::employmentRow($row);
                $vacation = self::vacation($employment, $companyRule, $totals[$id] ?? [], $today, $used[$id] ?? 0);
                unset($vacation['grants']);
                $person = array_merge($person, ['employment' => self::describe($employment, $companyRule, $today), 'vacation' => $vacation]);
            }
            $people[] = $person;
        }
        return [
            'today' => $today,
            'company_rule' => $companyRule,
            'overtime_saving' => Overtime::saving(),
            'overtime_limits' => Overtime::limits(),
            'people' => $people,
            'rest_day_work' => Overtime::restDayWork(null, TimeOffRules::addMonths($today, -12), $today),
        ];
    }

    private static function describe(array $employment, string $companyRule, string $today): array {
        return $employment + [
            'rule' => $employment['vacation_rule'] ?? $companyRule,
            'service' => TimeOffRules::service($employment['start_date'], $today),
        ];
    }

    private static function employmentRow(array $row): array {
        return [
            'start_date' => $row['start_date'],
            'work_days' => array_map('intval', explode(',', $row['work_days'])),
            'day_minutes' => (int) $row['day_minutes'],
            'vacation_rule' => $row['vacation_rule'],
        ];
    }

    // Locks the person's account row, inside a transaction, and checks time off applies to them.
    public static function lockPerson(int $userId): void {
        $lock = self::mysql() ? ' FOR UPDATE' : '';
        $row = Database::one('SELECT role, is_active FROM users WHERE id = ?' . $lock, [$userId]);
        if (!$row) throw new ApiException('User not found', 404);
        if (!(int) $row['is_active'] || !in_array($row['role'], self::ROLES, true)) {
            throw new ApiException('Time off is kept for active administrators and employees', 422);
        }
    }

    // The start of an upsert's update clause, in MySQL's words or SQLite's for the tests.
    private static function onConflict(string $key): string {
        return self::mysql() ? 'ON DUPLICATE KEY UPDATE' : "ON CONFLICT($key) DO UPDATE SET";
    }

    public static function mysql(): bool {
        return db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    }
}
