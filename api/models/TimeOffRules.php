<?php
declare(strict_types=1);

// Mexico's Ley Federal del Trabajo as Tracker applies it: vacation days by years of service
// (article 76), the six months to take them (article 81) and the official rest days (article 74).
// Plain functions of YYYY-MM-DD dates, so the tests cover them without a database.
final class TimeOffRules {
    // after_year is the law: a year's days arrive when it's complete. from_start puts each
    // year's days at its beginning, so a new person can use 12 days straight away.
    public const RULES = ['after_year', 'from_start'];
    public const DEFAULT_RULE = 'after_year';
    // Dates are counted in Mexico City, whatever the server's clock.
    public const TIMEZONE = 'America/Mexico_City';
    // The tests fix today's date here; it stays null everywhere else.
    public static ?string $today = null;

    public static function today(): string {
        return self::$today ?? (new DateTimeImmutable('now', new DateTimeZone(self::TIMEZONE)))->format('Y-m-d');
    }

    // Article 76 as amended from 1 January 2023: 12 days after the first year, 2 more a year
    // up to 20 after the fifth, then 2 more for every five years.
    public static function vacationDays(int $years): int {
        if ($years < 1) return 0;
        return $years <= 5 ? 10 + 2 * $years : 22 + 2 * intdiv($years - 6, 5);
    }

    // The date $months after $date. A day the month doesn't have becomes its last day, so a
    // start on 29 February has its anniversary on 28 February in other years.
    public static function addMonths(string $date, int $months): string {
        [$year, $month, $day] = self::parts($date);
        $index = $year * 12 + $month - 1 + $months;
        $year = intdiv($index, 12);
        $month = $index % 12 + 1;
        return sprintf('%04d-%02d-%02d', $year, $month, min($day, self::daysInMonth($year, $month)));
    }

    public static function anniversary(string $start, int $years): string {
        return self::addMonths($start, 12 * $years);
    }

    // Completed years and months of service on $date.
    public static function service(string $start, string $date): array {
        if ($date < $start) return ['years' => 0, 'months' => 0];
        [$startYear, $startMonth] = self::parts($start);
        [$year, $month] = self::parts($date);
        $months = ($year - $startYear) * 12 + $month - $startMonth;
        if (self::addMonths($start, $months) > $date) $months--;
        return ['years' => intdiv($months, 12), 'months' => $months % 12];
    }

    // Year $year's vacation days: when they arrive and the use-by date six months after the
    // year is complete (article 81). With from_start they arrive a year earlier, on the start
    // date for the first year, but the use-by date stays the same.
    public static function grant(string $start, string $rule, int $year): array {
        $complete = self::anniversary($start, $year);
        return [
            'year' => $year,
            'date' => $rule === 'from_start' ? self::anniversary($start, $year - 1) : $complete,
            'days' => self::vacationDays($year),
            'use_by' => self::addMonths($complete, 6),
        ];
    }

    // Every year's days that have arrived by $date, oldest first.
    public static function grants(string $start, string $rule, string $date): array {
        $grants = [];
        for ($year = 1; ($grant = self::grant($start, $rule, $year))['date'] <= $date; $year++) $grants[] = $grant;
        return $grants;
    }

    // What's left of the grants after the adjustments, which count by their total, so one that
    // undoes a mistake cancels it out. Days taken away use the oldest year's days first; days
    // added have no use-by date. 'due' lists each year that still has days, with its use-by
    // date. The total can go below zero.
    public static function balance(array $grants, array $adjustments): array {
        $granted = array_sum(array_column($grants, 'days'));
        $adjusted = array_sum(array_map(fn($adjustment) => (int) $adjustment['days'], $adjustments));
        $toUse = max(0, -$adjusted);
        $due = [];
        foreach ($grants as $grant) {
            $used = min($grant['days'], $toUse);
            $toUse -= $used;
            if ($grant['days'] > $used) {
                $due[] = ['year' => $grant['year'], 'days' => $grant['days'] - $used, 'use_by' => $grant['use_by']];
            }
        }
        return ['granted' => $granted, 'adjusted' => $adjusted, 'left' => $granted + $adjusted, 'due' => $due];
    }

    // Article 74's official rest days in $year, in date order. Three of them have moved to a
    // Monday since 2006. The day the presidency changes hands counts every six years: 1 October
    // from 2024, 1 December before. Election days aren't here: electoral law sets each one, so
    // an administrator adds it.
    public static function restDays(int $year): array {
        $monday = $year >= 2006;
        $days = [
            self::restDay("$year-01-01", "New Year's Day"),
            self::restDay($monday ? self::nthMonday($year, 2, 1) : "$year-02-05", 'Constitution Day', "$year-02-05"),
            self::restDay($monday ? self::nthMonday($year, 3, 3) : "$year-03-21", "Benito Juárez's birthday", "$year-03-21"),
            self::restDay("$year-05-01", 'Labour Day'),
            self::restDay("$year-09-16", 'Independence Day'),
        ];
        if ($year >= 2024 && ($year - 2024) % 6 === 0) $days[] = self::restDay("$year-10-01", 'Presidential inauguration');
        $days[] = self::restDay($monday ? self::nthMonday($year, 11, 3) : "$year-11-20", 'Revolution Day', "$year-11-20");
        if ($year < 2024 && (2018 - $year) % 6 === 0) $days[] = self::restDay("$year-12-01", 'Presidential inauguration');
        $days[] = self::restDay("$year-12-25", 'Christmas Day');
        return $days;
    }

    public static function restDaysBetween(string $from, string $to): array {
        $days = [];
        for ($year = (int) substr($from, 0, 4); $year <= (int) substr($to, 0, 4); $year++) {
            foreach (self::restDays($year) as $day) {
                if ($day['date'] >= $from && $day['date'] <= $to) $days[] = $day;
            }
        }
        return $days;
    }

    // The date of the $n-th Monday of a month.
    public static function nthMonday(int $year, int $month, int $n): string {
        $weekday = self::weekday(sprintf('%04d-%02d-01', $year, $month));
        return sprintf('%04d-%02d-%02d', $year, $month, 1 + (8 - $weekday) % 7 + 7 * ($n - 1));
    }

    // ISO weekday: Monday is 1 and Sunday 7.
    public static function weekday(string $date): int {
        [$year, $month, $day] = self::parts($date);
        return (int) gmdate('N', gmmktime(0, 0, 0, $month, $day, $year));
    }

    private static function restDay(string $date, string $name, ?string $for = null): array {
        // 'for' is the date a moved rest day commemorates, when that isn't the day off.
        return ['date' => $date, 'name' => $name, 'for' => $for === $date ? null : $for];
    }

    private static function parts(string $date): array {
        return array_map('intval', explode('-', $date));
    }

    private static function daysInMonth(int $year, int $month): int {
        if ($month === 2) return ($year % 4 === 0 && $year % 100 !== 0) || $year % 400 === 0 ? 29 : 28;
        return in_array($month, [4, 6, 9, 11], true) ? 30 : 31;
    }
}
