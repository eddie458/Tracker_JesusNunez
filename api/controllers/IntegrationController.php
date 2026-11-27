<?php
declare(strict_types=1);

class IntegrationController {
    public function index(Request $req): void {
        $user = Auth::requireRole(IntegrationToken::OWNER_ROLES);
        $userId = (int) $user['id'];
        Response::json(['tokens' => IntegrationToken::listFor($userId), 'projects' => Project::activeForOwner($userId)]);
    }

    public function store(Request $req): void {
        $user = Auth::requireRole(IntegrationToken::OWNER_ROLES);
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['label', 'scopes', 'project_ids', 'expires_in_days']);

        $label = v_string($body['label'] ?? null, 'label', 1, 80);
        $scopes = $body['scopes'] ?? null;
        if (!is_array($scopes) || !$scopes) throw new ApiException('Choose at least one permission', 422);
        foreach ($scopes as $scope) {
            if (!in_array($scope, IntegrationToken::SCOPES, true)) throw new ApiException('Invalid integration permission', 422);
        }
        $scopes = array_values(array_intersect(IntegrationToken::SCOPES, $scopes));

        $days = $body['expires_in_days'] ?? 30;
        if (!is_int($days) || $days < 1 || $days > 365) throw new ApiException('Token lifetime must be 1 to 365 days', 422);

        $projectIds = $body['project_ids'] ?? null;
        if ($projectIds !== null) {
            if (!is_array($projectIds) || !$projectIds) throw new ApiException('Choose at least one allowed project', 422);
            foreach ($projectIds as $id) {
                if (!is_int($id) || $id < 1) throw new ApiException('Invalid project ID', 422);
            }
            $projectIds = array_unique($projectIds);
        }

        $issued = IntegrationToken::issue((int) $user['id'], $label, $scopes, $projectIds, $days);
        Response::json($issued, 201);
    }

    public function destroy(Request $req): void {
        $user = Auth::requireRole(IntegrationToken::OWNER_ROLES);
        $id = v_int($req->params['id'], 'id');
        IntegrationToken::revoke((int) $user['id'], $id);
        Response::noContent();
    }
}
