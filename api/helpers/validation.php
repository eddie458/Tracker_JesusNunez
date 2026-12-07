<?php
// Small validation helpers. Throw ApiException(422) on failure.

declare(strict_types=1);

function v_string($value, string $field, int $min = 1, int $max = 255): string {
    if (!is_string($value)) throw new ApiException("$field must be a string", 422);
    $value = trim($value);
    $len = mb_strlen($value);
    if ($len < $min) throw new ApiException("$field is required", 422);
    if ($len > $max) throw new ApiException("$field is too long (max $max)", 422);
    return $value;
}

function v_email($value): string {
    if (!is_string($value) || strlen(trim($value)) > 190) throw new ApiException('A valid email of at most 190 bytes is required', 422);
    $email = filter_var(trim($value), FILTER_VALIDATE_EMAIL);
    if (!$email) throw new ApiException('A valid email is required', 422);
    return strtolower($email);
}

function v_role($value): string {
    $allowed = ['admin', 'employee', 'viewer'];
    if (!in_array($value, $allowed, true)) {
        throw new ApiException('Invalid role', 422);
    }
    return $value;
}

function v_password($value): string {
    if (!is_string($value) || mb_strlen($value) < 8) throw new ApiException('Password must be at least 8 characters', 422);
    if (strlen($value) > 72 || str_contains($value, "\0")) throw new ApiException('Password must be at most 72 bytes and cannot contain null characters', 422);
    return $value;
}

function v_int($value, string $field): int {
    if (!is_numeric($value) || (int) $value != $value) {
        throw new ApiException("$field must be an integer", 422);
    }
    return (int) $value;
}

function v_date($value, string $field): string {
    if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) {
        throw new ApiException("$field must be a YYYY-MM-DD date", 422);
    }
    $date = DateTime::createFromFormat('!Y-m-d', $value);
    if (!$date || $date->format('Y-m-d') !== $value) {
        throw new ApiException("$field must be a YYYY-MM-DD date", 422);
    }
    return $value;
}

function v_time($value, string $field): string {
    if (!is_string($value) || !preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/D', $value)) {
        throw new ApiException("$field must be a HH:MM time", 422);
    }
    return $value;
}

function v_color($value): string {
    $v = (string) $value;
    if (!preg_match('/^#[0-9a-fA-F]{6}$/', $v)) {
        throw new ApiException('Color must be a hex value like #4f46e5', 422);
    }
    return $v;
}

function v_task_notes($value): ?string {
    return ($value === null || $value === '') ? null : v_string($value, 'notes', 1, 5000);
}

function v_task_entry(array $body): array {
    $name = v_string($body['name'] ?? null, 'name', 1, 200);
    $date = v_date($body['date'] ?? null, 'date');
    $start = v_time($body['start_time'] ?? null, 'start_time');
    $end = v_time($body['end_time'] ?? null, 'end_time');
    $notes = v_task_notes($body['notes'] ?? null);

    $times = Task::buildDatetimes($date, $start, $end);
    if ($times['minutes'] <= 0) throw new ApiException('Task duration must be greater than zero', 422);
    return $times + ['name' => $name, 'notes' => $notes];
}

// The fields a task edit sends, checked as for a new task, in a fixed order. Fields left out
// keep their saved values; a null project_id removes the project and null notes clear them.
function v_task_changes(array $body): array {
    $checks = [
        'name' => fn($value) => v_string($value, 'name', 1, 200),
        'date' => fn($value) => v_date($value, 'date'),
        'start_time' => fn($value) => v_time($value, 'start_time'),
        'end_time' => fn($value) => v_time($value, 'end_time'),
        'project_id' => 'v_optional_project_id',
        'notes' => 'v_task_notes',
    ];
    $changes = [];
    foreach ($checks as $field => $check) {
        if (array_key_exists($field, $body)) $changes[$field] = $check($body[$field]);
    }
    if (!$changes) throw new ApiException('Send at least one field to change', 422);
    return $changes;
}

// A record ID from a JSON number or, for a URL path, its digits.
function v_record_id($value, string $field): int {
    if (is_string($value) && preg_match('/^[1-9]\d{0,17}$/D', $value)) $value = (int) $value;
    if (!is_int($value) || $value < 1) throw new ApiException("$field must be a positive integer", 422);
    return $value;
}

function v_work_note(array $body): array {
    return [
        'date' => v_date($body['date'] ?? null, 'date'),
        'title' => v_string($body['title'] ?? null, 'title', 1, 200),
        'body' => v_string($body['body'] ?? null, 'body', 1, 10000),
    ];
}

function v_id_cursor($value, string $record): ?int {
    if ($value === null) return null;
    $before = v_int($value, 'before');
    if ($before < 1) throw new ApiException("before must be a positive $record ID", 422);
    return $before;
}

function v_optional_project_id($value): ?int {
    if ($value !== null && (!is_int($value) || $value < 1)) {
        throw new ApiException('project_id must be a positive integer or null', 422);
    }
    return $value;
}

function v_allowed_fields(array $body, array $allowed): void {
    foreach (array_keys($body) as $field) {
        if (!in_array($field, $allowed, true)) throw new ApiException("Unexpected field: $field", 422);
    }
}

// Working days as ISO weekdays, from 1 (Monday) to 7 (Sunday): at least one, each once. In order.
function v_work_days($value): array {
    if (!is_array($value) || !array_is_list($value) || !$value) {
        throw new ApiException('work_days must list the weekdays worked, from 1 (Monday) to 7 (Sunday)', 422);
    }
    foreach ($value as $day) {
        if (!is_int($day) || $day < 1 || $day > 7) throw new ApiException('work_days must list the weekdays worked, from 1 (Monday) to 7 (Sunday)', 422);
    }
    if (count(array_unique($value)) !== count($value)) throw new ApiException('work_days cannot list a day twice', 422);
    sort($value);
    return $value;
}

function v_vacation_rule($value): string {
    if (!in_array($value, TimeOffRules::RULES, true)) throw new ApiException('vacation_rule must be after_year or from_start', 422);
    return $value;
}

// A whole number of days, from -999 to 999.
function v_day_count($value, string $field): int {
    if (!is_int($value) || $value < -999 || $value > 999) throw new ApiException("$field must be a whole number of days from -999 to 999", 422);
    return $value;
}

// Optional text: null, or blank, is no text.
function v_optional_text($value, string $field, int $max): ?string {
    if ($value === null || (is_string($value) && trim($value) === '')) return null;
    return v_string($value, $field, 1, $max);
}

// A request for time off: vacation, a permission of kind_id, or banked time, from start_date
// to end_date (the same day when left out), or part of one day from start_time to end_time.
// Vacation is whole days from today on; a permission or banked time can start up to 30 days
// back, for a sick day or an early finish reported afterwards. A request covers at most 366
// days and ends at most two years ahead.
function v_time_off_request(array $body, string $today): array {
    $type = $body['type'] ?? null;
    if (!in_array($type, TimeOffRequests::TYPES, true)) throw new ApiException('type must be vacation, permission or banked', 422);
    $kind = $body['kind_id'] ?? null;
    if ($type === 'permission') $kind = v_record_id($kind, 'kind_id');
    elseif ($kind !== null) throw new ApiException('Only a permission has a kind_id', 422);
    $start = v_date($body['start_date'] ?? null, 'start_date');
    $end = ($body['end_date'] ?? null) === null ? $start : v_date($body['end_date'], 'end_date');
    if ($end < $start) throw new ApiException('end_date must be on or after start_date', 422);
    $from = $body['start_time'] ?? null;
    $to = $body['end_time'] ?? null;
    if (($from === null) !== ($to === null)) throw new ApiException('Send both start_time and end_time for part of a day, or neither', 422);
    if ($from !== null) {
        $from = v_time($from, 'start_time');
        $to = v_time($to, 'end_time');
        if ($type === 'vacation') throw new ApiException('Vacation is taken in whole days', 422);
        if ($end !== $start) throw new ApiException('Part of a day starts and ends on one date', 422);
        if ($to <= $from) throw new ApiException('end_time must be after start_time', 422);
    }
    if ($type === 'vacation' && $start < $today) throw new ApiException('Vacation can’t start before today', 422);
    if ($start < TimeOffRules::addDays($today, -30)) {
        throw new ApiException($type === 'banked' ? 'Banked time can start at most 30 days ago' : 'A permission can start at most 30 days ago', 422);
    }
    if ($end > TimeOffRules::addMonths($today, 24)) throw new ApiException('Time off can be asked for at most two years ahead', 422);
    if (TimeOffRules::daysBetween($start, $end) > 366) throw new ApiException('A request can cover at most 366 days', 422);
    return ['type' => $type, 'kind_id' => $kind, 'start_date' => $start, 'end_date' => $end, 'start_time' => $from, 'end_time' => $to,
        'note' => v_optional_text($body['note'] ?? null, 'note', 200)];
}

// A kind of permission, whole: its name, whether it's paid, what it uses (none, or vacation
// days), how long it usually lasts (days, counted as working or calendar days, or null), a note
// people see when they choose it, and whether it's on offer.
function v_time_off_kind(array $body): array {
    v_allowed_fields($body, ['name', 'paid', 'uses', 'days', 'day_unit', 'note', 'active']);
    $paid = $body['paid'] ?? null;
    $active = $body['active'] ?? true;
    if (!is_bool($paid)) throw new ApiException('paid must be true or false', 422);
    if (!is_bool($active)) throw new ApiException('active must be true or false', 422);
    $uses = $body['uses'] ?? 'none';
    if (!in_array($uses, TimeOffRequests::USES, true)) throw new ApiException('uses must be none or vacation', 422);
    $days = $body['days'] ?? null;
    $unit = $body['day_unit'] ?? null;
    if ($days !== null && (!is_int($days) || $days < 1 || $days > 366)) throw new ApiException('days must be a whole number from 1 to 366, or null', 422);
    if ($days === null ? $unit !== null : !in_array($unit, TimeOffRequests::DAY_UNITS, true)) {
        throw new ApiException('day_unit must be working or calendar when days is set, and null when it isn’t', 422);
    }
    return ['name' => v_string($body['name'] ?? null, 'name', 1, 60), 'paid' => $paid, 'uses' => $uses, 'days' => $days, 'day_unit' => $unit,
        'note' => v_optional_text($body['note'] ?? null, 'note', 200), 'active' => $active];
}

// The length of a working day in minutes: from 1 hour to 12, in quarter hours.
function v_day_minutes($value): int {
    if (!is_int($value) || $value < 60 || $value > 720 || $value % 15) {
        throw new ApiException('day_minutes must be from 60 to 720, in steps of 15', 422);
    }
    return $value;
}

// Banked time in minutes, to add or take away (from -999 hours to 999) or to leave (from none to
// 999 hours).
function v_bank_minutes($value, string $field, bool $signed): int {
    $least = $signed ? -59940 : 0;
    if (!is_int($value) || $value < $least || $value > 59940) {
        throw new ApiException("$field must be a whole number of minutes from $least to 59940", 422);
    }
    return $value;
}

function v_vacation_premium($value): string {
    if (!in_array($value, TimeOffRules::PREMIUM, true)) throw new ApiException('vacation_premium must be when_taken or on_anniversary', 422);
    return $value;
}

// The employer's name for the yearly statements: up to 120 characters, or empty to remove it.
function v_employer($value): string {
    if (!is_string($value)) throw new ApiException('employer must be a string', 422);
    $name = trim($value);
    if (mb_strlen($name) > 120) throw new ApiException('employer is too long (max 120)', 422);
    return $name;
}

function v_overtime_saving($value): string {
    if (!in_array($value, TimeOffRules::SAVING, true)) throw new ApiException('overtime_saving must be pay_rate, hour_for_hour or off', 422);
    return $value;
}

// Overtime: a date from 30 days ago to 30 days ahead, start and end times on it, whether it's
// paid or saved as time off, and the task it was for, if any.
function v_overtime_entry(array $body, string $today): array {
    $date = v_date($body['date'] ?? null, 'date');
    if ($date < TimeOffRules::addDays($today, -30) || $date > TimeOffRules::addDays($today, 30)) {
        throw new ApiException('Overtime can be logged from 30 days ago to 30 days ahead', 422);
    }
    $start = v_time($body['start_time'] ?? null, 'start_time');
    $end = v_time($body['end_time'] ?? null, 'end_time');
    if ($end <= $start) throw new ApiException('end_time must be after start_time', 422);
    $compensation = $body['compensation'] ?? null;
    if (!in_array($compensation, Overtime::COMPENSATIONS, true)) throw new ApiException('compensation must be paid or saved', 422);
    $task = $body['task_id'] ?? null;
    return ['date' => $date, 'start_time' => $start, 'end_time' => $end, 'compensation' => $compensation,
        'task_id' => $task === null ? null : v_record_id($task, 'task_id')];
}

// A set of the law's overtime limits and the date it starts: the ordinary week's hours, the
// overtime hours a week paid double and then triple, and the overtime hours a day and days a
// week allowed. Whole numbers in sensible ranges.
function v_overtime_limits(array $body): array {
    v_allowed_fields($body, ['starts_on', ...Overtime::LIMIT_FIELDS]);
    $start = v_date($body['starts_on'] ?? null, 'starts_on');
    if ($start < '2000-01-01' || $start > '2100-12-31') throw new ApiException('starts_on must be from 2000 to 2100', 422);
    $set = ['starts_on' => $start];
    foreach (['week_hours' => [1, 72], 'double_hours' => [0, 40], 'triple_hours' => [0, 40], 'day_hours' => [1, 12], 'week_days' => [1, 7]] as $field => [$least, $most]) {
        $value = $body[$field] ?? null;
        if (!is_int($value) || $value < $least || $value > $most) throw new ApiException("$field must be a whole number from $least to $most", 422);
        $set[$field] = $value;
    }
    return $set;
}
