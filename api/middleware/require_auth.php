<?php
// Middleware helper: returns the current user or throws 401.
declare(strict_types=1);

function require_auth(): array {
    return Auth::require();
}
