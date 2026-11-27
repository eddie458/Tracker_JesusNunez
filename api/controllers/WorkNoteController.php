<?php
declare(strict_types=1);

class WorkNoteController {
    public function index(Request $req): void {
        $user = Auth::requireRole(IntegrationToken::OWNER_ROLES);
        $userId = (int) $user['id'];
        $before = $req->queryParam('before');
        if ($before !== null) {
            $before = v_int($before, 'before');
            if ($before < 1) throw new ApiException('before must be a positive note ID', 422);
        }
        $page = WorkNote::page($userId, $before);
        if ($before === null) $page['projects'] = Project::activeForOwner($userId);
        Response::json($page);
    }

    public function store(Request $req): void {
        $user = Auth::requireRole(IntegrationToken::OWNER_ROLES);
        $userId = (int) $user['id'];
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['title', 'date', 'body', 'project_id']);
        ['date' => $date, 'title' => $title, 'body' => $text] = v_work_note($body);
        $projectId = v_optional_project_id($body['project_id'] ?? null);

        $id = Database::transaction(function () use ($userId, $projectId, $date, $title, $text) {
            // Agent writes lock the owner first, then the project.
            $lock = db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
            $owner = Database::one('SELECT role, is_active FROM users WHERE id = ?' . $lock, [$userId]);
            if (!$owner || !$owner['is_active'] || !in_array($owner['role'], IntegrationToken::OWNER_ROLES, true)) {
                throw new ApiException('Forbidden', 403);
            }
            if ($projectId !== null && !Project::lockActiveForOwner($projectId, $userId)) {
                throw new ApiException('Choose an active project owned by your account', 403);
            }
            return WorkNote::create($userId, null, $projectId, $date, $title, $text);
        });
        Response::json(['id' => $id], 201);
    }
}
