<?php
// Middleware helper: current user must hold one of the given roles, else 403.
declare(strict_types=1);

function require_role(string ...$roles): array {
    return Auth::requireRole($roles);
}
