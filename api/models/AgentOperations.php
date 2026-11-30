<?php
declare(strict_types=1);

// Called inside the authenticated integration token transaction by REST and MCP.
class AgentOperations {
    public static function listProjects(array $token): array {
        self::requireScope($token, 'projects:read');
        $projects = Project::activeForOwner($token['user_id']);
        if ($token['project_ids'] !== null) {
            $projects = array_values(array_filter($projects, fn($project) => in_array($project['id'], $token['project_ids'], true)));
        }
        return ['projects' => $projects];
    }

    public static function listNotes(array $token, array $query): array {
        self::requireScope($token, 'notes:read');
        v_allowed_fields($query, ['before']);
        $before = v_id_cursor($query['before'] ?? null, 'note');
        return WorkNote::page($token['user_id'], $before, $token['project_ids']);
    }

    public static function listTasks(array $token, array $query): array {
        self::requireScope($token, 'tasks:read');
        v_allowed_fields($query, ['before']);
        $before = v_id_cursor($query['before'] ?? null, 'task');
        return Task::pageForOwner($token['user_id'], $before, $token['project_ids']);
    }

    public static function createTask(array $token, array $body): array {
        self::requireScope($token, 'tasks:create');
        v_allowed_fields($body, ['name', 'date', 'start_time', 'end_time', 'project_id', 'notes', 'request_id']);
        $task = v_task_entry($body);
        return self::write($token, 'create_task', $body, $task, function (?int $projectId) use ($token, $task) {
            return Task::create($token['user_id'], $projectId, $task['name'], $task['start'], $task['end'], $task['minutes'], $task['notes']);
        });
    }

    public static function createNote(array $token, array $body): array {
        self::requireScope($token, 'notes:create');
        v_allowed_fields($body, ['title', 'date', 'body', 'project_id', 'request_id']);
        ['date' => $date, 'title' => $title, 'body' => $text] = v_work_note($body);
        return self::write($token, 'create_note', $body, [$date, $title, $text], function (?int $projectId) use ($token, $date, $title, $text) {
            return WorkNote::create($token['user_id'], $token['id'], $projectId, $date, $title, $text);
        });
    }

    private static function requireScope(array $token, string $scope): void {
        if (!in_array($scope, $token['scopes'], true)) throw new ApiException('Token lacks permission: ' . $scope, 403);
    }

    private static function write(array $token, string $operation, array $body, array $fields, callable $create): array {
        $requestId = $body['request_id'] ?? null;
        if (!is_string($requestId) || !preg_match('/^[a-zA-Z0-9._-]{8,100}$/D', $requestId)) {
            throw new ApiException('request_id must be 8–100 letters, digits, dots, underscores, or hyphens', 422);
        }
        $projectId = v_optional_project_id($body['project_id'] ?? null);

        $hash = hash('sha256', json_encode([$projectId, $fields], JSON_THROW_ON_ERROR));
        $prior = Database::one('SELECT operation, payload_hash, record_id FROM integration_writes WHERE token_id = ? AND request_id = ?',
            [$token['id'], $requestId]);
        if ($prior !== null) {
            if ($prior['operation'] !== $operation || !hash_equals($prior['payload_hash'], $hash)) {
                throw new ApiException('This request_id was used for a different write', 409);
            }
            return ['id' => (int) $prior['record_id'], 'replayed' => true];
        }

        self::assertProject($token, $projectId);
        $id = $create($projectId);
        Database::exec(
            'INSERT INTO integration_writes (token_id, request_id, operation, payload_hash, record_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?)', [$token['id'], $requestId, $operation, $hash, $id, gmdate('Y-m-d H:i:s')]
        );
        return ['id' => $id, 'replayed' => false];
    }

    private static function assertProject(array $token, ?int $projectId): void {
        $allowed = $token['project_ids'];
        if ($allowed !== null && !in_array($projectId, $allowed, true)) {
            throw new ApiException('Choose a project allowed by this token', 403);
        }
        if ($projectId !== null && !Project::lockActiveForOwner($projectId, $token['user_id'])) {
            throw new ApiException('Project is unavailable for this token', 403);
        }
    }
}
