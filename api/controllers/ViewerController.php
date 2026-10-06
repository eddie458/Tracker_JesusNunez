<?php
declare(strict_types=1);

class ViewerController {
    // GET /api/users/{id}/viewers  — who can see this user (admin)
    public function forUser(Request $req): void {
        Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        Response::json(['viewers' => ViewerAssignment::forTarget($id)]);
    }

    // POST /api/viewer-assignments  {viewer_id, target_user_id} (admin)
    public function store(Request $req): void {
        Auth::requireRole(['admin']);
        $viewerId = v_int($req->input('viewer_id'), 'viewer_id');
        $targetId = v_int($req->input('target_user_id'), 'target_user_id');

        $viewer = User::find($viewerId);
        $target = User::find($targetId);
        if (!$viewer || !$target) throw new ApiException('User not found', 404);
        if ($viewer['role'] !== 'viewer') {
            throw new ApiException('Assigned account must have the viewer role', 422);
        }
        if ($viewerId === $targetId) {
            throw new ApiException('A viewer cannot be assigned to themselves', 422);
        }
        try {
            $id = ViewerAssignment::create($viewerId, $targetId);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                throw new ApiException('That assignment already exists', 409);
            }
            throw $e;
        }
        Response::json(['assignment' => ViewerAssignment::find($id)], 201);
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
