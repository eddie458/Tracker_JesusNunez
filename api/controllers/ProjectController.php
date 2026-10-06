<?php
declare(strict_types=1);

class ProjectController {
    public function index(Request $req): void {
        $user = Auth::require();
        Response::json(['projects' => Project::listFor($user)]);
    }

    public function store(Request $req): void {
        $user = Auth::requireRole(['admin', 'employee']);
        $name  = v_string($req->input('name'), 'name', 1, 120);
        $color = $req->input('color') ? v_color($req->input('color')) : '#4f46e5';
        try {
            $id = Project::create((int) $user['id'], $name, $color);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                throw new ApiException('You already have a project with that name', 409);
            }
            throw $e;
        }
        Response::json(['project' => Project::find($id)], 201);
    }

    public function update(Request $req): void {
        $user = Auth::require();
        $project = $this->ownedOr404($req, $user);

        $fields = [];
        $body = $req->body();
        if (array_key_exists('name', $body))  $fields['name'] = v_string($body['name'], 'name', 1, 120);
        if (array_key_exists('color', $body)) $fields['color'] = v_color($body['color']);
        if (array_key_exists('is_archived', $body)) $fields['is_archived'] = $body['is_archived'] ? 1 : 0;
        Project::update((int) $project['id'], $fields);
        Response::json(['project' => Project::find((int) $project['id'])]);
    }

    public function destroy(Request $req): void {
        $user = Auth::require();
        $project = $this->ownedOr404($req, $user);
        Project::delete((int) $project['id']);
        Response::json(['ok' => true]);
    }

    // Project must exist and be owned by the caller (or caller is admin).
    private function ownedOr404(Request $req, array $user): array {
        $id = (int) $req->params['id'];
        $project = Project::find($id);
        if (!$project) throw new ApiException('Project not found', 404);
        if ($user['role'] !== 'admin' && (int) $project['created_by'] !== (int) $user['id']) {
            throw new ApiException('Forbidden', 403);
        }
        return $project;
    }
}
