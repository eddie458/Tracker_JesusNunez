<?php
// Session-backed auth: login, logout, current user, CSRF, role guards.

declare(strict_types=1);

class Auth {
    public static function attempt(string $email, string $password): ?array {
        $user = Database::one(
            'SELECT * FROM users WHERE email = ? AND is_active = 1',
            [$email]
        );
        if (!$user || !password_verify($password, $user['password_hash'])) {
            return null;
        }
        UserLogin::record((int) $user['id']);
        // Prevent session fixation.
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['csrf']    = bin2hex(random_bytes(32));
        $_SESSION['credential_version'] = hash('sha256', $user['password_hash']);
        unset($user['password_hash']);
        return $user;
    }

    public static function logout(): void {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000,
                $p['path'], $p['domain'], $p['secure'], $p['httponly']);
        }
        session_destroy();
    }

    public static function id(): ?int {
        return isset($_SESSION['user_id']) ? (int) $_SESSION['user_id'] : null;
    }

    public static function user(): ?array {
        $id = self::id();
        if ($id === null) return null;
        $user = Database::one(
            'SELECT id, name, email, role, is_active, password_hash FROM users WHERE id = ? AND is_active = 1',
            [$id]
        );
        if (!$user) return null;
        $version = hash('sha256', $user['password_hash']);
        // Legacy sessions reauthenticate once; they cannot silently adopt a reset password.
        if (!isset($_SESSION['credential_version']) || !is_string($_SESSION['credential_version']) || !hash_equals($_SESSION['credential_version'], $version)) {
            unset($_SESSION['user_id'], $_SESSION['csrf'], $_SESSION['credential_version']);
            return null;
        }
        $_SESSION['credential_version'] = $version;
        unset($user['password_hash']);
        return $user;
    }

    public static function refreshCredentialVersion(int $userId): void {
        if (self::id() !== $userId) return;
        $row = Database::one('SELECT password_hash FROM users WHERE id = ?', [$userId]);
        if ($row) $_SESSION['credential_version'] = hash('sha256', $row['password_hash']);
    }

    // Returns the authenticated user or throws 401.
    public static function require(): array {
        $user = self::user();
        if (!$user) throw new ApiException('Unauthenticated', 401);
        return $user;
    }

    // Ensures the current user has one of the allowed roles, else 403.
    public static function requireRole(array $roles): array {
        $user = self::require();
        if (!in_array($user['role'], $roles, true)) {
            throw new ApiException('Forbidden', 403);
        }
        return $user;
    }

    public static function csrfToken(): ?string {
        return $_SESSION['csrf'] ?? null;
    }

    // Validates the CSRF header on state-changing requests.
    public static function verifyCsrf(Request $req): void {
        if (in_array($req->method, ['POST', 'PUT', 'DELETE'], true)) {
            $sent = $req->header('X-CSRF-Token');
            $expected = self::csrfToken();
            if (!$expected || !is_string($sent) || !hash_equals($expected, $sent)) {
                throw new ApiException('Invalid CSRF token', 419);
            }
        }
    }

    // The set of user_ids the current user may read, or 'any' for admin.
    // employee -> [own id]; viewer -> assigned targets; admin -> 'any'.
    public static function allowedUserIds(array $user) {
        if ($user['role'] === 'admin') return 'any';
        if ($user['role'] === 'employee') return [(int) $user['id']];
        // viewer
        $rows = Database::all(
            'SELECT target_user_id FROM viewer_assignments WHERE viewer_id = ?',
            [(int) $user['id']]
        );
        return array_map(fn($r) => (int) $r['target_user_id'], $rows);
    }

    // Throws 403 unless the current user may read $targetId's data.
    public static function assertCanRead(array $user, int $targetId): void {
        $allowed = self::allowedUserIds($user);
        if ($allowed === 'any') return;
        if (!in_array($targetId, $allowed, true)) {
            throw new ApiException('Forbidden', 403);
        }
    }

    // Throws 403 unless the current user may write $targetId's data
    // (only the owner or an admin — viewers never write).
    public static function assertCanWrite(array $user, int $targetId): void {
        if ($user['role'] === 'admin') return;
        if ($user['role'] === 'employee' && (int) $user['id'] === $targetId) return;
        throw new ApiException('Forbidden', 403);
    }
}
