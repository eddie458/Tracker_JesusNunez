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
