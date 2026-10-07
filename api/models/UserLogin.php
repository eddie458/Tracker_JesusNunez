<?php
declare(strict_types=1);

class UserLogin {
    public static function record(int $userId): void {
        Database::insert('INSERT INTO user_login_events (user_id, logged_in_at) VALUES (?, ?)', [$userId, gmdate('Y-m-d H:i:s')]);
    }

    public static function page(int $userId, ?int $beforeId = null): array {
        $where = 'user_id = ?';
        $params = [$userId];
        if ($beforeId !== null) { $where .= ' AND id < ?'; $params[] = $beforeId; }
        $rows = Database::all("SELECT id, logged_in_at FROM user_login_events WHERE $where ORDER BY id DESC LIMIT 51", $params);
        $hasMore = count($rows) > 50;
        $rows = array_slice($rows, 0, 50);
        return ['logins' => $rows, 'next_cursor' => $hasMore ? (int) end($rows)['id'] : null];
    }
}
