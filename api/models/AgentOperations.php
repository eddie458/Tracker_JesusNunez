<?php
declare(strict_types=1);

// Called inside the authenticated integration token transaction by REST and MCP.
class AgentOperations {
    // What a client may send to log or edit a task.
    public const TASK_FIELDS = ['name', 'date', 'start_time', 'end_time', 'project_id', 'notes', 'request_id'];
    // What a client may send to log overtime.
    public const OVERTIME_FIELDS = ['date', 'start_time', 'end_time', 'compensation', 'task_id', 'request_id'];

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
        v_allowed_fields($body, self::TASK_FIELDS);
        $task = v_task_entry($body);
        return self::write($token, 'create_task', $body, $task, function (?int $projectId) use ($token, $task) {
            return Task::create($token['user_id'], $projectId, $task['name'], $task['start'], $task['end'], $task['minutes'], $task['notes']);
        });
    }

    // Changes the fields sent and keeps the rest. A token can edit the tasks it could list, and
    // move one only to a project it could log time on. The reply has the task as it now is.
    public static function updateTask(array $token, $taskId, array $body): array {
        self::requireScope($token, 'tasks:update');
        $taskId = v_record_id($taskId, 'task_id');
        v_allowed_fields($body, self::TASK_FIELDS);
        $requestId = self::requestId($body);
        $changes = v_task_changes($body);
        $hash = self::payloadHash([$taskId, $changes]);
        $replayed = self::priorWrite($token, $requestId, 'update_task', $hash) !== null;

        $task = Task::findForOwner($taskId, $token['user_id'], $token['project_ids'], !$replayed);
        if ($task === null) throw new ApiException('Task not found', 404);
        if ($replayed) return ['id' => $taskId, 'replayed' => true, 'task' => $task];

        $current = $task['project_id'] === null ? null : (int) $task['project_id'];
        $projectId = array_key_exists('project_id', $changes) ? $changes['project_id'] : $current;
        if ($projectId !== $current) self::assertProject($token, $projectId);

        // A new date keeps the task's times, and new times keep its date; an end at or before the
        // start still means the next day.
        $times = ['start' => $task['start_datetime'], 'end' => $task['end_datetime'], 'minutes' => (int) $task['duration_minutes']];
        if (array_intersect_key($changes, array_flip(['date', 'start_time', 'end_time']))) {
            $times = Task::buildDatetimes(
                $changes['date'] ?? substr($task['start_datetime'], 0, 10),
                $changes['start_time'] ?? substr($task['start_datetime'], 11, 5),
                $changes['end_time'] ?? substr($task['end_datetime'], 11, 5)
            );
        }
        $notes = array_key_exists('notes', $changes) ? $changes['notes'] : $task['notes'];

        Task::update($taskId, $token['user_id'], $projectId, $changes['name'] ?? $task['name'],
            $times['start'], $times['end'], $times['minutes'], $notes);
        self::recordWrite($token, $requestId, 'update_task', $hash, $taskId);
        return ['id' => $taskId, 'replayed' => false, 'task' => Task::findForOwner($taskId, $token['user_id'], $token['project_ids'])];
    }

    public static function createNote(array $token, array $body): array {
        self::requireScope($token, 'notes:create');
        v_allowed_fields($body, ['title', 'date', 'body', 'project_id', 'request_id']);
        ['date' => $date, 'title' => $title, 'body' => $text] = v_work_note($body);
        return self::write($token, 'create_note', $body, [$date, $title, $text], function (?int $projectId) use ($token, $date, $title, $text) {
            return WorkNote::create($token['user_id'], $token['id'], $projectId, $date, $title, $text);
        });
    }

    // The token owner's own time off today: their vacation days left and when each year's run
    // out, their banked time in minutes, their requests that wait or are approved from today on,
    // their overtime from the last 30 days on, and the next official rest day. Never the notes
    // on requests, and never anyone else's.
    public static function timeOff(array $token, array $query): array {
        self::requireScope($token, 'time-off:read');
        v_allowed_fields($query, []);
        $userId = $token['user_id'];
        $today = TimeOffRules::today();
        $employment = TimeOff::employment($userId);
        $vacation = $employment ? TimeOff::vacationFor($userId, $employment, $today) : null;
        $bank = Overtime::bank($userId);
        $requests = array_filter(TimeOffRequests::forPerson($userId, $today),
            fn($request) => $request['end_date'] >= $today && in_array($request['status'], ['pending', 'approved'], true));
        usort($requests, fn($a, $b) => [$a['start_date'], $a['id']] <=> [$b['start_date'], $b['id']]);
        $since = TimeOffRules::addDays($today, -30);
        $overtime = array_filter(Overtime::forPerson($userId, $since), fn($entry) => $entry['date'] >= $since);
        usort($overtime, fn($a, $b) => [$a['date'], $a['start_time'], $a['id']] <=> [$b['date'], $b['start_time'], $b['id']]);
        return [
            'today' => $today,
            'start_date' => $employment['start_date'] ?? null,
            'vacation' => $vacation === null ? null : ['left' => $vacation['left'], 'due' => $vacation['due'], 'next' => $vacation['next']],
            'banked' => ['left' => $bank['left'], 'waiting' => $bank['waiting'], 'requested' => $bank['requested']],
            'requests' => array_map(fn($request) => [
                'id' => $request['id'],
                'type' => $request['type'],
                'kind' => $request['kind']['name'] ?? null,
                'start_date' => $request['start_date'],
                'end_date' => $request['end_date'],
                'start_time' => $request['start_time'],
                'end_time' => $request['end_time'],
                'days' => $request['days'],
                'minutes' => $request['minutes'],
                'bank_minutes' => $request['bank_minutes'],
                'status' => $request['status'],
            ], $requests),
            'overtime' => array_map([self::class, 'shownOvertime'], $overtime),
            'next_rest_day' => TimeOffRules::restDaysBetween($today, TimeOffRules::addMonths($today, 13))[0] ?? null,
        ];
    }

    // Logs overtime of the token owner's own, which waits for an administrator's approval as it
    // does from the Time off page. A task it's linked to must be one the token could list. The
    // reply has the overtime as it now is.
    public static function logOvertime(array $token, array $body): array {
        self::requireScope($token, 'overtime:create');
        v_allowed_fields($body, self::OVERTIME_FIELDS);
        $requestId = self::requestId($body);
        $today = TimeOffRules::today();
        $input = v_overtime_entry($body, $today);
        $hash = self::payloadHash($input);
        $prior = self::priorWrite($token, $requestId, 'log_overtime', $hash);
        if ($prior !== null) return ['id' => $prior, 'replayed' => true, 'overtime' => self::shownOvertime(Overtime::find($prior))];

        if ($input['task_id'] !== null && Task::findForOwner($input['task_id'], $token['user_id'], $token['project_ids']) === null) {
            throw new ApiException('task_id must be one of your tasks this token can list', 422);
        }
        $entry = Overtime::create($token['user_id'], $input, $today);
        self::recordWrite($token, $requestId, 'log_overtime', $hash, $entry['id']);
        return ['id' => $entry['id'], 'replayed' => false, 'overtime' => self::shownOvertime($entry)];
    }

    // Overtime as integrations see it: its minutes at double and triple pay and what it adds to
    // banked time, while it waits or is approved, and where its week goes past the law's limits.
    private static function shownOvertime(array $entry): array {
        return [
            'id' => $entry['id'],
            'date' => $entry['date'],
            'start_time' => $entry['start_time'],
            'end_time' => $entry['end_time'],
            'minutes' => $entry['minutes'],
            'compensation' => $entry['compensation'],
            'status' => $entry['status'],
            'double' => $entry['double'],
            'triple' => $entry['triple'],
            'banked' => $entry['banked'],
            'task_id' => $entry['task']['id'] ?? null,
            'task_name' => $entry['task']['name'] ?? null,
            'warnings' => $entry['warnings'],
        ];
    }

    private static function requireScope(array $token, string $scope): void {
        if (!in_array($scope, $token['scopes'], true)) throw new ApiException('Token lacks permission: ' . $scope, 403);
    }

    private static function write(array $token, string $operation, array $body, array $fields, callable $create): array {
        $requestId = self::requestId($body);
        $projectId = v_optional_project_id($body['project_id'] ?? null);

        $hash = self::payloadHash([$projectId, $fields]);
        $prior = self::priorWrite($token, $requestId, $operation, $hash);
        if ($prior !== null) return ['id' => $prior, 'replayed' => true];

        self::assertProject($token, $projectId);
        $id = $create($projectId);
        self::recordWrite($token, $requestId, $operation, $hash, $id);
        return ['id' => $id, 'replayed' => false];
    }

    private static function requestId(array $body): string {
        $requestId = $body['request_id'] ?? null;
        if (!is_string($requestId) || !preg_match('/^[a-zA-Z0-9._-]{8,100}$/D', $requestId)) {
            throw new ApiException('request_id must be 8–100 letters, digits, dots, underscores, or hyphens', 422);
        }
        return $requestId;
    }

    private static function payloadHash(array $payload): string {
        return hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR));
    }

    // The record an earlier write with this request ID saved, or null when the ID is new. A write
    // and its retry record commit together, so a retry never repeats a write.
    private static function priorWrite(array $token, string $requestId, string $operation, string $hash): ?int {
        $prior = Database::one('SELECT operation, payload_hash, record_id FROM integration_writes WHERE token_id = ? AND request_id = ?',
            [$token['id'], $requestId]);
        if ($prior === null) return null;
        if ($prior['operation'] !== $operation || !hash_equals($prior['payload_hash'], $hash)) {
            throw new ApiException('This request_id was used for a different write', 409);
        }
        return (int) $prior['record_id'];
    }

    private static function recordWrite(array $token, string $requestId, string $operation, string $hash, int $id): void {
        Database::exec(
            'INSERT INTO integration_writes (token_id, request_id, operation, payload_hash, record_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?)', [$token['id'], $requestId, $operation, $hash, $id, gmdate('Y-m-d H:i:s')]
        );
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
