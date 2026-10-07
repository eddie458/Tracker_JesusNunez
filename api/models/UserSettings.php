<?php
declare(strict_types=1);

// Profile, credentials, role, and viewer permissions are saved as a single unit.
class UserSettings {
    public static function save(array $current, int $id, array $body): array {
        $isAdmin = $current['role'] === 'admin';
        $isSelf = (int) $current['id'] === $id;
        if (!$isAdmin && !$isSelf) throw new ApiException('Forbidden', 403);
        $allowed = ['name', 'email', 'role', 'is_active', 'password', 'viewer_target_ids'];
        foreach (array_keys($body) as $key) {
            if (!in_array($key, $allowed, true)) throw new ApiException("Unknown user setting: $key", 422);
            if (!$isAdmin && !in_array($key, ['name', 'email'], true)) throw new ApiException('Only administrators can edit roles, access, or reset passwords here', 403);
        }

        return Database::transaction(function() use ($current, $id, $body, $isAdmin, $isSelf) {
            // Serialize admin changes, and recheck authority after taking locks.
            if (db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') {
                Database::all('SELECT id FROM users ORDER BY id FOR UPDATE');
            }
            $actor = User::find((int) $current['id']);
            if (!$actor || !(int) $actor['is_active'] || ($isAdmin && $actor['role'] !== 'admin')) throw new ApiException('Forbidden', 403);
            $user = User::find($id);
            if (!$user) throw new ApiException('User not found', 404);
            $fields = [];
            if (array_key_exists('name', $body)) $fields['name'] = v_string($body['name'], 'name', 1, 120);
            if (array_key_exists('email', $body)) {
                $fields['email'] = v_email($body['email']);
                $existing = User::findByEmail($fields['email']);
                if ($existing && (int) $existing['id'] !== $id) throw new ApiException('Email already in use', 409);
            }
            if (array_key_exists('role', $body)) $fields['role'] = v_role($body['role']);
            if (array_key_exists('is_active', $body)) {
                if (!in_array($body['is_active'], [true, false, 0, 1], true)) throw new ApiException('is_active must be a boolean', 422);
                $fields['is_active'] = $body['is_active'] ? 1 : 0;
            }
            $role = $fields['role'] ?? $user['role'];
            $active = $fields['is_active'] ?? (int) $user['is_active'];
            if ($isSelf && $isAdmin && ($role !== 'admin' || !$active)) throw new ApiException('You cannot remove your own administrator access or deactivate yourself', 422);
            if ($user['role'] === 'admin' && (int) $user['is_active'] && ($role !== 'admin' || !$active)) {
                $count = Database::one("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND is_active = 1");
                if ((int) $count['total'] <= 1) throw new ApiException('Keep at least one active administrator', 422);
            }
            $password = null;
            if (array_key_exists('password', $body)) $password = v_password($body['password']);

            $targets = null;
            if (array_key_exists('viewer_target_ids', $body)) {
                if ($role !== 'viewer') throw new ApiException('Only viewer accounts can have viewing assignments', 422);
                $targets = ViewerAssignment::validateTargets($id, $body['viewer_target_ids']);
            }
            User::update($id, $fields);
            if ($password !== null) User::setPassword($id, $password);
            if ($role !== 'viewer') {
                Database::exec('DELETE FROM viewer_assignments WHERE viewer_id = ?', [$id]);
            } elseif ($user['role'] !== 'viewer') {
                // Old incoming grants should not become latent access to a viewer's account.
                Database::exec('DELETE FROM viewer_assignments WHERE target_user_id = ? OR viewer_id = ?', [$id, $id]);
            }
            if ($targets !== null) ViewerAssignment::replaceTargets($id, $targets);
            return User::find($id);
        });
    }
}
