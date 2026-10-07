<?php
declare(strict_types=1);

class ViewerController {
    // GET /api/users/{id}/viewers  — who can see this user (admin)
    public function forUser(Request $req): void {
        Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if (!User::find($id)) throw new ApiException('User not found', 404);
        Response::json(['viewers' => ViewerAssignment::forTarget($id)]);
    }

    // Admin-only: accounts this viewer can read, for the user settings editor.
    public function targets(Request $req): void {
        Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if (!User::find($id)) throw new ApiException('User not found', 404);
        Response::json(['targets' => ViewerAssignment::forViewer($id)]);
    }

    // POST /api/viewer-assignments  {viewer_id, target_user_id} (admin)
    public function store(Request $req): void {
        $current = Auth::requireRole(['admin']);
        $viewerId = v_int($req->input('viewer_id'), 'viewer_id');
        $targetId = v_int($req->input('target_user_id'), 'target_user_id');

        $assignment = Database::transaction(function() use ($current, $viewerId, $targetId) {
            if (db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') Database::all('SELECT id FROM users ORDER BY id FOR UPDATE');
            $actor = User::find((int) $current['id']);
            if (!$actor || $actor['role'] !== 'admin' || !(int) $actor['is_active']) throw new ApiException('Forbidden', 403);
            $viewer = User::find($viewerId);
            if (!$viewer) throw new ApiException('User not found', 404);
            if ($viewer['role'] !== 'viewer') throw new ApiException('Assigned account must have the viewer role', 422);
            if (!(int) $viewer['is_active']) throw new ApiException('Viewer account must be active', 422);
            ViewerAssignment::validateTargets($viewerId, [$targetId]);
            try {
                $id = ViewerAssignment::create($viewerId, $targetId);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') throw new ApiException('That assignment already exists', 409);
                throw $e;
            }
            return ViewerAssignment::find($id);
        });
        Response::json(['assignment' => $assignment], 201);
    }

    // DELETE /api/viewer-assignments/{id} (admin)
    public function destroy(Request $req): void {
        Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if (!ViewerAssignment::find($id)) throw new ApiException('Assignment not found', 404);
        ViewerAssignment::delete($id);
        Response::noContent();
    }

    // GET /api/viewer-assignments/mine  — targets the current viewer may see
    public function mine(Request $req): void {
        $user = Auth::require();
        Response::json(['targets' => ViewerAssignment::forViewer((int) $user['id'])]);
    }
}
