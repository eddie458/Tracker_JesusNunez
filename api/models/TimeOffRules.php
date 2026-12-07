<?php
declare(strict_types=1);

// Mexico's Ley Federal del Trabajo as Tracker applies it: vacation days by years of service
// (article 76), the six months to take them (article 81), the official rest days (article 74)
// and overtime (articles 66 to 68). Plain functions of YYYY-MM-DD dates, so the tests cover them
// without a database.
final class TimeOffRules {
    // after_year is the law: a year's days arrive when it's complete. from_start puts each
    // year's days at its beginning, so a new person can use 12 days straight away.
    public const RULES = ['after_year', 'from_start'];
    public const DEFAULT_RULE = 'after_year';
    // How overtime saved as time off adds to someone's banked time: at the pay rate, 2 hours
    // off for each double-rate hour and 3 for each triple-rate one; hour for hour; or not at
    // all, when the company pays every hour. The law only knows pay, so saving is the company's
    // arrangement.
    public const SAVING = ['pay_rate', 'hour_for_hour', 'off'];
    public const DEFAULT_SAVING = 'pay_rate';
    // When the vacation premium of article 80, at least 25% of the wages for the vacation days,
    // is paid: as the days are taken, which follows the article's words, or for the whole year's
    // days on the date they arrive. The premium's amount is a payroll matter; Tracker counts the
    // days it applies to.
    public const PREMIUM = ['when_taken', 'on_anniversary'];
    public const DEFAULT_PREMIUM = 'when_taken';
    // Ordinary and overtime hours together can't pass 12 in a day (article 68).
    public const MAX_DAY_MINUTES = 720;
    // The limits the reform of 1 May 2026 set for that year, for when none are kept.
    public const DEFAULT_LIMITS = ['starts_on' => '2026-05-01', 'week_hours' => 48, 'double_hours' => 9, 'triple_hours' => 4, 'day_hours' => 4, 'week_days' => 4];
    // Dates are counted in Mexico City, whatever the server's clock.
    public const TIMEZONE = 'America/Mexico_City';
    // The tests fix today's date and the time here; they stay null everywhere else.
    public static ?string $today = null;
    public static ?string $now = null;

    public static function today(): string {
        return self::$today ?? substr(self::now(), 0, 10);
    }

    // The date and time in Mexico City, as 'YYYY-MM-DD HH:MM'.
    public static function now(): string {
        if (self::$now !== null) return self::$now;
        if (self::$today !== null) return self::$today . ' 12:00';
        return (new DateTimeImmutable('now', new DateTimeZone(self::TIMEZONE)))->format('Y-m-d H:i');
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

    // What's left of the grants after the adjustments and the $used days of vacation requests
    // waiting for approval or approved. Adjustments count by their total, so one that undoes a
    // mistake cancels it out. Days taken away or requested use the oldest year's days first;
    // days added have no use-by date. 'due' lists each year that still has days, with its
    // use-by date. The total can go below zero.
    public static function balance(array $grants, array $adjustments, int $used = 0): array {
        $granted = array_sum(array_column($grants, 'days'));
        $adjusted = array_sum(array_map(fn($adjustment) => (int) $adjustment['days'], $adjustments));
        $toUse = max(0, -$adjusted) + $used;
        $due = [];
        foreach ($grants as $grant) {
            $spent = min($grant['days'], $toUse);
            $toUse -= $spent;
            if ($grant['days'] > $spent) {
                $due[] = ['year' => $grant['year'], 'days' => $grant['days'] - $spent, 'use_by' => $grant['use_by']];
            }
        }
        return ['granted' => $granted, 'adjusted' => $adjusted, 'used' => $used, 'left' => $granted + $adjusted - $used, 'due' => $due];
    }

    // The days a request for whole days uses, from $from to $to: each of the person's working
    // days that isn't an official rest day or a day off the company added. 'skipped' lists the
    // other dates with why: 'rest' for the person's rest days, 'official' for article 74's,
    // and 'company' or 'election' for the days off in $daysOff, which maps a date to its
    // ['name' => …, 'kind' => 'company' or 'election'].
    public static function requestDays(string $from, string $to, array $workDays, array $daysOff): array {
        $official = array_column(self::restDaysBetween($from, $to), 'name', 'date');
        $dates = [];
        $skipped = [];
        for ($date = $from; $date <= $to; $date = self::addDays($date, 1)) {
            if (!in_array(self::weekday($date), $workDays, true)) $skipped[] = ['date' => $date, 'why' => 'rest', 'name' => null];
            elseif (isset($official[$date])) $skipped[] = ['date' => $date, 'why' => 'official', 'name' => $official[$date]];
            elseif (isset($daysOff[$date])) $skipped[] = ['date' => $date, 'why' => $daysOff[$date]['kind'], 'name' => $daysOff[$date]['name']];
            else $dates[] = $date;
        }
        return ['dates' => $dates, 'skipped' => $skipped];
    }

    // Minutes from $start to $end, two HH:MM times on one day.
    public static function minutes(string $start, string $end): int {
        [$startHour, $startMinute] = array_map('intval', explode(':', $start));
        [$endHour, $endMinute] = array_map('intval', explode(':', $end));
        return $endHour * 60 + $endMinute - $startHour * 60 - $startMinute;
    }

    // Whether two requests share time: their dates overlap, and they're not parts of one day
    // that keep apart. Each has start_date, end_date and, for part of a day, HH:MM start_time
    // and end_time, or nulls.
    public static function overlaps(array $a, array $b): bool {
        if ($a['start_date'] > $b['end_date'] || $b['start_date'] > $a['end_date']) return false;
        if ($a['start_time'] === null || $b['start_time'] === null) return true;
        return $a['start_time'] < $b['end_time'] && $b['start_time'] < $a['end_time'];
    }

    // The Monday of $date's week. Overtime is counted by week, from Monday to Sunday.
    public static function weekStart(string $date): string {
        return self::addDays($date, 1 - self::weekday($date));
    }

    // The overtime limits in force on $date: the latest set that starts on or before it, or the
    // earliest. $limits is in starts_on order. Each set has starts_on, week_hours (the ordinary
    // week, article 59), double_hours and triple_hours (overtime a week at double pay, then at
    // triple), day_hours (overtime a day) and week_days (days a week with overtime).
    public static function limitsOn(array $limits, string $date): array {
        $found = $limits[0] ?? self::DEFAULT_LIMITS;
        foreach ($limits as $set) {
            if ($set['starts_on'] <= $date) $found = $set;
        }
        return $found;
    }

    // One person's overtime in one week, split at the limits in force on its Monday: in date and
    // time order, the first double_hours are paid double (article 66) and the rest triple
    // (article 68). Each entry has id, date, start_time and end_time, and they come in order.
    // Returns each entry's minutes at each rate, by id.
    public static function splitWeek(array $entries, array $limits): array {
        if (!$entries) return [];
        $left = self::limitsOn($limits, self::weekStart($entries[0]['date']))['double_hours'] * 60;
        $split = [];
        foreach ($entries as $entry) {
            $minutes = self::minutes($entry['start_time'], $entry['end_time']);
            $double = min($minutes, $left);
            $left -= $double;
            $split[$entry['id']] = ['double' => $double, 'triple' => $minutes - $double];
        }
        return $split;
    }

    // The banked minutes that overtime saved as time off adds, from its split: at the pay rate,
    // 2 minutes off for each double-rate minute and 3 for each triple-rate one, or hour for hour.
    public static function banked(array $split, string $saving): int {
        [$double, $triple] = $saving === 'hour_for_hour' ? [1, 1] : [2, 3];
        return $split['double'] * $double + $split['triple'] * $triple;
    }

    // Where $entry's week goes past the law's limits: more overtime on its date than a day
    // allows, overtime on more days than a week allows (from the first date past them), more
    // overtime in the week than double and triple pay together allow (from the entry that passes
    // them), or more than 12 hours of work on its date, counting $ordinary, the minutes of the
    // person's working day then. $week is every entry of the week that waits or is approved, in
    // order, $entry included.
    public static function overtimeWarnings(array $entry, array $week, array $limits, int $ordinary): array {
        $set = self::limitsOn($limits, self::weekStart($entry['date']));
        $day = 0;
        $total = 0;
        $through = 0;
        $dates = [];
        foreach ($week as $other) {
            $minutes = self::minutes($other['start_time'], $other['end_time']);
            $total += $minutes;
            if ($other['id'] === $entry['id']) $through = $total;
            if ($other['date'] === $entry['date']) $day += $minutes;
            $dates[$other['date']] = true;
        }
        ksort($dates);
        $most = $set['double_hours'] + $set['triple_hours'];
        $warnings = [];
        if ($day > $set['day_hours'] * 60) $warnings[] = "More than the {$set['day_hours']} hours of overtime a day the law allows";
        if (array_search($entry['date'], array_keys($dates), true) >= $set['week_days']) {
            $warnings[] = "Overtime on more than the {$set['week_days']} days a week the law allows";
        }
        if ($through > $most * 60) $warnings[] = "More than the $most hours of overtime a week the law allows";
        if ($ordinary + $day > self::MAX_DAY_MINUTES) $warnings[] = 'More than the 12 hours of work a day the law allows, counting the working day';
        return $warnings;
    }

    // Minutes as the app writes them: 8h, 1h 30m, 45m, with a minus sign below zero.
    public static function duration(int $minutes): string {
        $sign = $minutes < 0 ? '−' : '';
        $minutes = abs($minutes);
        $hours = intdiv($minutes, 60);
        $rest = $minutes % 60;
        if (!$hours) return "$sign{$rest}m";
        return $sign . ($rest ? sprintf('%dh %02dm', $hours, $rest) : "{$hours}h");
    }

    public static function addDays(string $date, int $days): string {
        [$year, $month, $day] = self::parts($date);
        return gmdate('Y-m-d', gmmktime(0, 0, 0, $month, $day + $days, $year));
    }

    // Days from $from to $to, counting both.
    public static function daysBetween(string $from, string $to): int {
        [$fromYear, $fromMonth, $fromDay] = self::parts($from);
        [$toYear, $toMonth, $toDay] = self::parts($to);
        return intdiv(gmmktime(0, 0, 0, $toMonth, $toDay, $toYear) - gmmktime(0, 0, 0, $fromMonth, $fromDay, $fromYear), 86400) + 1;
    }

    // 'Friday 25 December 2026', for messages.
    public static function longDate(string $date): string {
        [$year, $month, $day] = self::parts($date);
        return gmdate('l j F Y', gmmktime(0, 0, 0, $month, $day, $year));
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
