<?php
declare(strict_types=1);

class ViewerAssignment {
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
