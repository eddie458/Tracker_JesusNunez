<?php
declare(strict_types=1);

class WorkNote {
    private const PAGE_SIZE = 25;

    public static function create(int $userId, ?int $tokenId, ?int $projectId, string $date, string $title, string $body): int {
        return Database::insert(
            'INSERT INTO work_notes (user_id, token_id, project_id, work_date, title, body, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)', [$userId, $tokenId, $projectId, $date, $title, $body, gmdate('Y-m-d H:i:s')]
        );
    }

    public static function page(int $userId, ?int $before, ?array $projectIds = null): array {
        if ($projectIds === []) return ['notes' => [], 'next_cursor' => null];

        $where = 'n.user_id = ?';
        $params = [$userId];
        if ($before !== null) {
            $where .= ' AND n.id < ?';
            $params[] = $before;
        }
        if ($projectIds !== null) {
            $placeholders = implode(', ', array_fill(0, count($projectIds), '?'));
            $where .= " AND n.project_id IN ($placeholders)";
            $params = array_merge($params, $projectIds);
        }
        $limit = self::PAGE_SIZE + 1;
        $notes = Database::all(
            "SELECT n.id, n.work_date AS date, n.title, n.body, p.name AS project_name, t.label AS source
               FROM work_notes n LEFT JOIN integration_tokens t ON t.id = n.token_id
               LEFT JOIN projects p ON p.id = n.project_id
              WHERE $where ORDER BY n.id DESC LIMIT $limit", $params
        );
        $hasMore = count($notes) > self::PAGE_SIZE;
        $notes = array_slice($notes, 0, self::PAGE_SIZE);
        return ['notes' => $notes, 'next_cursor' => $hasMore ? (int) end($notes)['id'] : null];
    }
}
