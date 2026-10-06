<?php
declare(strict_types=1);

class Project {
    // Admin sees all projects; everyone else sees their own.
    public static function listFor(array $user): array {
        if ($user['role'] === 'admin') {
            return Database::all(
                'SELECT p.*, u.name AS owner_name
                   FROM projects p JOIN users u ON u.id = p.created_by
                  ORDER BY p.name'
            );
        }
        return Database::all(
            'SELECT * FROM projects WHERE created_by = ? ORDER BY name',
            [(int) $user['id']]
        );
    }

    public static function find(int $id): ?array {
        return Database::one('SELECT * FROM projects WHERE id = ?', [$id]);
    }

    public static function create(int $ownerId, string $name, string $color): int {
        return Database::insert(
            'INSERT INTO projects (name, color, created_by) VALUES (?, ?, ?)',
            [$name, $color, $ownerId]
        );
    }

    public static function update(int $id, array $fields): void {
        $allowed = ['name', 'color', 'is_archived'];
        $sets = []; $params = [];
        foreach ($allowed as $col) {
            if (array_key_exists($col, $fields)) {
                $sets[] = "$col = ?";
                $params[] = $fields[$col];
            }
        }
        if (!$sets) return;
        $params[] = $id;
        Database::exec('UPDATE projects SET ' . implode(', ', $sets) . ' WHERE id = ?', $params);
    }

    public static function delete(int $id): void {
        Database::exec('DELETE FROM projects WHERE id = ?', [$id]);
    }
}
