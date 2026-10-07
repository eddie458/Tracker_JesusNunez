<?php
declare(strict_types=1);

class User {
    private const PUBLIC_COLS = 'id, name, email, role, is_active, created_at, updated_at';

    public static function all(): array {
        return Database::all(
            'SELECT ' . self::PUBLIC_COLS . ',
             (SELECT logged_in_at FROM user_login_events WHERE user_id = users.id ORDER BY id DESC LIMIT 1) AS last_login_at,
             (SELECT COUNT(*) FROM user_login_events WHERE user_id = users.id) AS login_count
             FROM users ORDER BY name, id'
        );
    }

    public static function find(int $id): ?array {
        return Database::one(
            'SELECT ' . self::PUBLIC_COLS . ' FROM users WHERE id = ?', [$id]
        );
    }

    public static function findByEmail(string $email): ?array {
        return Database::one('SELECT * FROM users WHERE email = ?', [$email]);
    }

    public static function create(string $name, string $email, string $password, string $role): int {
        return Database::insert(
            'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
            [$name, $email, password_hash($password, PASSWORD_BCRYPT), $role]
        );
    }

    public static function update(int $id, array $fields): void {
        $allowed = ['name', 'email', 'role', 'is_active'];
        $sets = []; $params = [];
        foreach ($allowed as $col) {
            if (array_key_exists($col, $fields)) {
                $sets[] = "$col = ?";
                $params[] = $fields[$col];
            }
        }
        if (!$sets) return;
        $params[] = $id;
        Database::exec('UPDATE users SET ' . implode(', ', $sets) . ' WHERE id = ?', $params);
    }

    public static function setPassword(int $id, string $password): void {
        Database::exec(
            'UPDATE users SET password_hash = ? WHERE id = ?',
            [password_hash($password, PASSWORD_BCRYPT), $id]
        );
    }

    public static function deactivate(int $id): void {
        Database::exec('UPDATE users SET is_active = 0 WHERE id = ?', [$id]);
    }
}
