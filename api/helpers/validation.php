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
    $d = DateTime::createFromFormat('Y-m-d', (string) $value);
    if (!$d || $d->format('Y-m-d') !== $value) {
        throw new ApiException("$field must be a YYYY-MM-DD date", 422);
    }
    return $value;
}

function v_time($value, string $field): string {
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/', (string) $value)) {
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
