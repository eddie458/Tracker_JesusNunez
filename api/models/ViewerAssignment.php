<?php
declare(strict_types=1);

class ViewerAssignment {
    public static function validateTargets(int $viewerId, $input): array {
        if (!is_array($input) || !array_is_list($input)) throw new ApiException('viewer_target_ids must be an array of user IDs', 422);
        $ids = [];
        foreach ($input as $value) {
            if (!is_int($value) || $value < 1) throw new ApiException('Viewer target IDs must be positive integers', 422);
            if ($value === $viewerId) throw new ApiException('A viewer cannot be assigned to themselves', 422);
            $target = User::find($value);
            if (!$target) throw new ApiException('Target user not found', 404);
            if ($target['role'] === 'viewer' || !(int) $target['is_active']) throw new ApiException('Viewer targets must be active employee or administrator accounts', 422);
            $ids[$value] = $value;
        }
        return array_values($ids);
    }

    public static function replaceTargets(int $viewerId, array $ids): void {
        Database::exec('DELETE FROM viewer_assignments WHERE viewer_id = ?', [$viewerId]);
        foreach ($ids as $id) self::create($viewerId, $id);
    }

    public static function forTarget(int $targetUserId): array {
        return Database::all(
            'SELECT va.id, va.viewer_id, u.name AS viewer_name, u.email AS viewer_email
               FROM viewer_assignments va JOIN users u ON u.id = va.viewer_id
              WHERE va.target_user_id = ? ORDER BY u.name',
            [$targetUserId]
        );
    }

    public static function forViewer(int $viewerId): array {
        return Database::all(
            'SELECT va.id, va.target_user_id, u.name AS target_name, u.email AS target_email
               FROM viewer_assignments va JOIN users u ON u.id = va.target_user_id
              WHERE va.viewer_id = ? ORDER BY u.name',
            [$viewerId]
        );
    }

    public static function find(int $id): ?array {
        return Database::one('SELECT * FROM viewer_assignments WHERE id = ?', [$id]);
    }

    public static function create(int $viewerId, int $targetUserId): int {
        return Database::insert(
            'INSERT INTO viewer_assignments (viewer_id, target_user_id) VALUES (?, ?)',
            [$viewerId, $targetUserId]
        );
    }

    public static function delete(int $id): void {
        Database::exec('DELETE FROM viewer_assignments WHERE id = ?', [$id]);
    }
}
