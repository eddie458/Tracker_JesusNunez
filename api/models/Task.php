<?php
declare(strict_types=1);

class Task {
    private const PAGE_SIZE = 25;

    // What integrations see of a task.
    private const OWNER_FIELDS = 't.id, t.name, t.project_id, p.name AS project_name,
        t.start_datetime, t.end_datetime, t.duration_minutes, t.notes';

    // Build start/end DATETIME from a date + start time + end time.
    // If end <= start, the task is treated as ending the next day.
    public static function buildDatetimes(string $date, string $startTime, string $endTime): array {
        $start = new DateTime("$date $startTime:00");
        $end   = new DateTime("$date $endTime:00");
        if ($end <= $start) {
            $end->modify('+1 day');
        }
        $minutes = (int) round(($end->getTimestamp() - $start->getTimestamp()) / 60);
        return [
            'start' => $start->format('Y-m-d H:i:s'),
            'end'   => $end->format('Y-m-d H:i:s'),
            'minutes' => $minutes,
        ];
    }

    // The midnight-split algorithm: one row per calendar day the task touches.
    public static function splitByDay(string $startDt, string $endDt): array {
        $cursor = new DateTime($startDt);
        $end    = new DateTime($endDt);
        $rows = [];
        while ($cursor < $end) {
            $endOfDay = (clone $cursor)->modify('tomorrow')->setTime(0, 0, 0);
            $segmentEnd = $endOfDay < $end ? $endOfDay : $end;
            $minutes = (int) round(($segmentEnd->getTimestamp() - $cursor->getTimestamp()) / 60);
            $rows[] = ['work_date' => $cursor->format('Y-m-d'), 'minutes' => $minutes];
            $cursor = $segmentEnd;
        }
        return $rows;
    }

    public static function find(int $id): ?array {
        return Database::one(
            'SELECT t.*, p.name AS project_name, p.color AS project_color,
                    (SELECT COUNT(*) FROM task_attachments a WHERE a.task_id = t.id) AS attachment_count
               FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
              WHERE t.id = ?', [$id]
        );
    }

    // Filtered list. $userIds is an array of allowed ids or the string 'any'.
    public static function query($userIds, ?int $filterUser, ?string $from, ?string $to, ?int $projectId): array {
        $where = []; $params = [];

        if ($userIds !== 'any') {
            if (empty($userIds)) return [];
            $ph = implode(',', array_fill(0, count($userIds), '?'));
            $where[] = "t.user_id IN ($ph)";
            $params = array_merge($params, $userIds);
        }
        if ($filterUser !== null) { $where[] = 't.user_id = ?'; $params[] = $filterUser; }
        if ($projectId !== null)  { $where[] = 't.project_id = ?'; $params[] = $projectId; }
        if ($from !== null) { $where[] = 'DATE(t.start_datetime) >= ?'; $params[] = $from; }
        if ($to !== null)   { $where[] = 'DATE(t.start_datetime) <= ?'; $params[] = $to; }

        $sql = 'SELECT t.*, p.name AS project_name, p.color AS project_color, u.name AS user_name, u.email AS user_email, pu.email AS project_owner_email,
                       (SELECT COUNT(*) FROM task_attachments a WHERE a.task_id = t.id) AS attachment_count
                  FROM tasks t
                  LEFT JOIN projects p ON p.id = t.project_id
                  JOIN users u ON u.id = t.user_id
                  LEFT JOIN users pu ON pu.id = p.created_by';
        if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
        $sql .= ' ORDER BY t.start_datetime DESC';
        return Database::all($sql, $params);
    }

    public static function pageForOwner(int $userId, ?int $before, ?array $projectIds): array {
        if ($projectIds === []) return ['tasks' => [], 'next_cursor' => null];

        [$where, $params] = self::ownerScope($userId, $projectIds);
        if ($before !== null) {
            $where[] = 't.id < ?';
            $params[] = $before;
        }

        $conditions = implode(' AND ', $where);
        $limit = self::PAGE_SIZE + 1;
        $tasks = Database::all(
            'SELECT ' . self::OWNER_FIELDS . " FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
              WHERE $conditions ORDER BY t.id DESC LIMIT $limit", $params
        );
        $hasMore = count($tasks) > self::PAGE_SIZE;
        $tasks = array_slice($tasks, 0, self::PAGE_SIZE);
        return ['tasks' => $tasks, 'next_cursor' => $hasMore ? (int) end($tasks)['id'] : null];
    }

    // One task, if pageForOwner could list it. Lock it to edit it: the row stays as read until commit.
    public static function findForOwner(int $id, int $userId, ?array $projectIds, bool $lock = false): ?array {
        if ($projectIds === []) return null;
        [$where, $params] = self::ownerScope($userId, $projectIds);
        $suffix = $lock && db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
        return Database::one(
            'SELECT ' . self::OWNER_FIELDS . ' FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
              WHERE t.id = ? AND ' . implode(' AND ', $where) . $suffix, array_merge([$id], $params)
        );
    }

    // An account's own tasks, in its own projects or none, and in $projectIds when given (not empty).
    // Administrators can assign tasks to projects owned by another account; those stay out.
    private static function ownerScope(int $userId, ?array $projectIds): array {
        $where = ['t.user_id = ?', '(t.project_id IS NULL OR p.created_by = t.user_id)'];
        $params = [$userId];
        if ($projectIds !== null) {
            $placeholders = implode(', ', array_fill(0, count($projectIds), '?'));
            $where[] = "t.project_id IN ($placeholders)";
            $params = array_merge($params, $projectIds);
        }
        return [$where, $params];
    }

    // Create task + regenerate its per-day rows, atomically.
    public static function create(int $userId, ?int $projectId, string $name, string $startDt, string $endDt, int $minutes, ?string $notes): int {
        return Database::transaction(function () use ($userId, $projectId, $name, $startDt, $endDt, $minutes, $notes) {
            $id = Database::insert(
                'INSERT INTO tasks (user_id, project_id, name, start_datetime, end_datetime, duration_minutes, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?)',
                [$userId, $projectId, $name, $startDt, $endDt, $minutes, $notes]
            );
            self::writeDayHours($id, $userId, $projectId, $startDt, $endDt);
            return $id;
        });
    }

    public static function update(int $id, int $userId, ?int $projectId, string $name, string $startDt, string $endDt, int $minutes, ?string $notes): void {
        Database::transaction(function () use ($id, $userId, $projectId, $name, $startDt, $endDt, $minutes, $notes) {
            Database::exec(
                'UPDATE tasks SET project_id = ?, name = ?, start_datetime = ?, end_datetime = ?, duration_minutes = ?, notes = ?
                  WHERE id = ?',
                [$projectId, $name, $startDt, $endDt, $minutes, $notes, $id]
            );
            Database::exec('DELETE FROM task_day_hours WHERE task_id = ?', [$id]);
            self::writeDayHours($id, $userId, $projectId, $startDt, $endDt);
        });
    }

    public static function delete(int $id): void {
        Database::exec('DELETE FROM tasks WHERE id = ?', [$id]); // cascades day rows
    }

    private static function writeDayHours(int $taskId, int $userId, ?int $projectId, string $startDt, string $endDt): void {
        foreach (self::splitByDay($startDt, $endDt) as $seg) {
            Database::insert(
                'INSERT INTO task_day_hours (task_id, user_id, project_id, work_date, minutes)
                 VALUES (?, ?, ?, ?, ?)',
                [$taskId, $userId, $projectId, $seg['work_date'], $seg['minutes']]
            );
        }
    }
}
