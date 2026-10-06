<?php
declare(strict_types=1);

class TaskController {
    public function index(Request $req): void {
        $user = Auth::require();
        $allowed = Auth::allowedUserIds($user);

        $filterUser = $req->queryParam('user_id') !== null
            ? v_int($req->queryParam('user_id'), 'user_id') : null;
        if ($filterUser !== null) Auth::assertCanRead($user, $filterUser);

        $from = $req->queryParam('from') ? v_date($req->queryParam('from'), 'from') : null;
        $to   = $req->queryParam('to')   ? v_date($req->queryParam('to'), 'to') : null;
        $projectId = $req->queryParam('project_id') !== null
            ? v_int($req->queryParam('project_id'), 'project_id') : null;

        $tasks = Task::query($allowed, $filterUser, $from, $to, $projectId);
        Response::json(['tasks' => array_map([$this, 'shape'], $tasks)]);
    }

    public function show(Request $req): void {
        $user = Auth::require();
        $task = Task::find((int) $req->params['id']);
        if (!$task) throw new ApiException('Task not found', 404);
        Auth::assertCanRead($user, (int) $task['user_id']);
        Response::json(['task' => $this->shape($task)]);
    }

    public function previewImport(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $plan = TaskImport::plan($user, $req->input('tasks'));
        Response::json(TaskImport::summary($plan));
    }

    public function importTasks(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $result = TaskImport::save($user, $req->input('tasks'));
        if (isset($result['invalid'])) {
            Response::json(['error' => 'Fix the listed rows before importing. No tasks were saved.', 'preview' => $result['invalid']], 422);
        }
        Response::json($result, 201);
    }

    public function store(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $data = $this->validateBody($req);

        // Admins may log time for another user; employees only for themselves.
        $targetUser = $req->input('user_id') !== null
            ? v_int($req->input('user_id'), 'user_id') : (int) $user['id'];
        Auth::assertCanWrite($user, $targetUser);

        $projectId = $this->resolveProject($req, $user, $targetUser);

        $id = Task::create($targetUser, $projectId, $data['name'],
            $data['start'], $data['end'], $data['minutes'], $data['notes']);
        Response::json(['task' => $this->shape(Task::find($id))], 201);
    }

    public function update(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $task = Task::find((int) $req->params['id']);
        if (!$task) throw new ApiException('Task not found', 404);
        Auth::assertCanWrite($user, (int) $task['user_id']);

        $data = $this->validateBody($req);
        $projectId = $this->resolveProject($req, $user, (int) $task['user_id']);

        Task::update((int) $task['id'], (int) $task['user_id'], $projectId,
            $data['name'], $data['start'], $data['end'], $data['minutes'], $data['notes']);
        Response::json(['task' => $this->shape(Task::find((int) $task['id']))]);
    }

    public function destroy(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $task = Task::find((int) $req->params['id']);
        if (!$task) throw new ApiException('Task not found', 404);
        Auth::assertCanWrite($user, (int) $task['user_id']);
        Task::delete((int) $task['id']);
        Response::noContent();
    }

    // ---- helpers ----

    private function validateBody(Request $req): array {
        $name  = v_string($req->input('name'), 'name', 1, 200);
        $date  = v_date($req->input('date'), 'date');
        $start = v_time($req->input('start_time'), 'start_time');
        $end   = v_time($req->input('end_time'), 'end_time');
        $notes = $req->input('notes');
        $notes = ($notes === null || $notes === '') ? null : v_string($notes, 'notes', 1, 5000);

        $dt = Task::buildDatetimes($date, $start, $end);
        if ($dt['minutes'] <= 0) {
            throw new ApiException('Task duration must be greater than zero', 422);
        }
        return ['name' => $name, 'start' => $dt['start'], 'end' => $dt['end'],
                'minutes' => $dt['minutes'], 'notes' => $notes];
    }

    // Validates project ownership; null means "no project".
    private function resolveProject(Request $req, array $user, int $targetUser): ?int {
        $pid = $req->input('project_id');
        if ($pid === null || $pid === '') return null;
        $pid = v_int($pid, 'project_id');
        $project = Project::find($pid);
        if (!$project) throw new ApiException('Project not found', 422);
        // The project must belong to the task's owner or to an admin.
        if ($user['role'] !== 'admin' && (int) $project['created_by'] !== $targetUser) {
            throw new ApiException('Project does not belong to this user', 422);
        }
        return $pid;
    }

    private function shape(array $t): array {
        return [
            'id' => (int) $t['id'],
            'user_id' => (int) $t['user_id'],
            'user_name' => $t['user_name'] ?? null,
            'user_email' => $t['user_email'] ?? null,
            'project_id' => $t['project_id'] !== null ? (int) $t['project_id'] : null,
            'project_name' => $t['project_name'] ?? null,
            'project_color' => $t['project_color'] ?? null,
            'project_owner_email' => $t['project_owner_email'] ?? null,
            'name' => $t['name'],
            'start_datetime' => $t['start_datetime'],
            'end_datetime' => $t['end_datetime'],
            'duration_minutes' => (int) $t['duration_minutes'],
            'notes' => $t['notes'],
            'attachment_count' => (int) ($t['attachment_count'] ?? 0),
        ];
    }
}
