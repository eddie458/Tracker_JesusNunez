<?php
declare(strict_types=1);

class IntegrationToken {
    public const OWNER_ROLES = ['admin', 'employee'];
    public const SCOPES = ['notes:create', 'notes:read', 'tasks:create', 'tasks:read', 'tasks:update', 'projects:read',
        'time-off:read', 'overtime:create'];
    private const REQUESTS_PER_MINUTE = 60;

    public static function listFor(int $userId): array {
        $tokens = Database::all(
            'SELECT id, label, scopes, projects_restricted, created_at, expires_at, last_used_at, revoked_at
               FROM integration_tokens WHERE user_id = ? ORDER BY id DESC', [$userId]
        );
        $projects = Database::all(
            'SELECT tp.token_id, p.id, p.name, p.is_archived
               FROM integration_token_projects tp
               JOIN integration_tokens t ON t.id = tp.token_id
               JOIN projects p ON p.id = tp.project_id
              WHERE t.user_id = ? ORDER BY p.name, p.id', [$userId]
        );
        $byToken = [];
        foreach ($projects as $project) {
            $byToken[$project['token_id']][] = [
                'id' => (int) $project['id'],
                'name' => $project['name'],
                'is_archived' => (bool) $project['is_archived'],
            ];
        }
        $now = gmdate('Y-m-d H:i:s');
        foreach ($tokens as &$token) {
            $token['id'] = (int) $token['id'];
            $token['scopes'] = explode(',', $token['scopes']);
            $token['status'] = 'active';
            if ($token['expires_at'] <= $now) $token['status'] = 'expired';
            if ($token['revoked_at'] !== null) $token['status'] = 'revoked';
            $token['projects_restricted'] = (bool) $token['projects_restricted'];
            $token['projects'] = $byToken[$token['id']] ?? [];
            foreach (['created_at', 'expires_at', 'last_used_at', 'revoked_at'] as $field) {
                if ($token[$field] !== null) $token[$field] = str_replace(' ', 'T', $token[$field]) . 'Z';
            }
        }
        return $tokens;
    }

    public static function issue(int $userId, string $label, array $scopes, ?array $projectIds, int $days): array {
        return Database::transaction(function () use ($userId, $label, $scopes, $projectIds, $days) {
            if ($projectIds !== null) {
                $available = array_column(Project::activeForOwner($userId), 'id');
                if (array_diff($projectIds, $available)) {
                    throw new ApiException('Choose active projects owned by your account', 422);
                }
            }
            $secret = 'tt_' . bin2hex(random_bytes(32));
            $now = time();
            $id = Database::insert(
                'INSERT INTO integration_tokens (user_id, label, secret_hash, scopes, projects_restricted, created_at, expires_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$userId, $label, hash('sha256', $secret), implode(',', $scopes), (int) ($projectIds !== null),
                    gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now + $days * 86400)]
            );
            foreach ($projectIds ?? [] as $projectId) {
                Database::exec('INSERT INTO integration_token_projects (token_id, project_id) VALUES (?, ?)', [$id, $projectId]);
            }
            return ['id' => $id, 'secret' => $secret];
        });
    }

    public static function revoke(int $userId, int $id): void {
        $changed = Database::exec(
            'UPDATE integration_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
            [gmdate('Y-m-d H:i:s'), $id, $userId]
        );
        if (!$changed && !Database::one('SELECT id FROM integration_tokens WHERE id = ? AND user_id = ?', [$id, $userId])) {
            throw new ApiException('Integration token not found', 404);
        }
    }

    public static function using(?string $authorization, callable $perform) {
        if ($authorization === null || !preg_match('/^Bearer (tt_[a-f0-9]{64})$/iD', $authorization, $matches)) {
            throw new ApiException('A valid integration bearer token is required', 401);
        }
        $secretHash = hash('sha256', $matches[1]);

        return Database::transaction(function () use ($secretHash, $perform) {
            // A token lock serializes retries and makes revocation effective as soon as it returns.
            $lock = db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
            $token = Database::one(
                'SELECT t.id, t.user_id, t.scopes, t.projects_restricted, t.expires_at, t.revoked_at,
                        t.rate_window, t.rate_count, u.role, u.is_active
                   FROM integration_tokens t JOIN users u ON u.id = t.user_id WHERE t.secret_hash = ?' . $lock,
                [$secretHash]
            );
            $now = time();
            $timestamp = gmdate('Y-m-d H:i:s', $now);
            if (!$token || $token['revoked_at'] !== null || $token['expires_at'] <= $timestamp
                || !(bool) $token['is_active'] || !in_array($token['role'], self::OWNER_ROLES, true)) {
                throw new ApiException('A valid integration bearer token is required', 401);
            }

            $window = intdiv($now, 60);
            $count = (int) $token['rate_window'] === $window ? (int) $token['rate_count'] : 0;
            if ($count >= self::REQUESTS_PER_MINUTE) throw new ApiException('Integration rate limit exceeded. Try again in a minute.', 429);

            $token['id'] = (int) $token['id'];
            $token['user_id'] = (int) $token['user_id'];
            $token['scopes'] = explode(',', $token['scopes']);
            $token['project_ids'] = null;
            if ($token['projects_restricted']) {
                $allowed = Database::all('SELECT project_id FROM integration_token_projects WHERE token_id = ?', [$token['id']]);
                $token['project_ids'] = array_map('intval', array_column($allowed, 'project_id'));
            }

            $result = $perform($token);
            Database::exec('UPDATE integration_tokens SET last_used_at = ?, rate_window = ?, rate_count = ? WHERE id = ?',
                [$timestamp, $window, $count + 1, $token['id']]);
            return $result;
        });
    }
}
