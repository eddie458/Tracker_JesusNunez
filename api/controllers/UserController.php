<?php
declare(strict_types=1);

class UserController {
    public function index(Request $req): void {
        Auth::requireRole(['admin']);
        Response::json(['users' => User::all()]);
    }

    public function store(Request $req): void {
        Auth::requireRole(['admin']);   // no registration surface — admin only
        $name  = v_string($req->input('name'), 'name', 1, 120);
        $email = v_email($req->input('email'));
        $role  = v_role($req->input('role', 'employee'));
        $password = v_password($req->input('password', ''));
        if (User::findByEmail($email)) {
            throw new ApiException('Email already in use', 409);
        }
        $id = User::create($name, $email, $password, $role);
        Response::json(['user' => User::find($id)], 201);
    }

    public function show(Request $req): void {
        $current = Auth::require();
        $id = (int) $req->params['id'];
        // admin, self, or an assigned viewer may read.
        if ($current['role'] !== 'admin' && (int) $current['id'] !== $id) {
            Auth::assertCanRead($current, $id);
        }
        $user = User::find($id);
        if (!$user) throw new ApiException('User not found', 404);
        Response::json(['user' => $user]);
    }

    public function update(Request $req): void {
        $current = Auth::require();
        $id = (int) $req->params['id'];
        $user = UserSettings::save($current, $id, $req->body());
        if (array_key_exists('password', $req->body())) Auth::refreshCredentialVersion($id);
        Response::json(['user' => $user]);
    }

    public function logins(Request $req): void {
        Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if (!User::find($id)) throw new ApiException('User not found', 404);
        $cursor = $req->queryParam('before');
        if ($cursor !== null) {
            $cursor = v_int($cursor, 'before');
            if ($cursor < 1) throw new ApiException('before must be a positive login ID', 422);
        }
        Response::json(UserLogin::page($id, $cursor));
    }

    public function updatePassword(Request $req): void {
        $current = Auth::require();
        $id = (int) $req->params['id'];
        $isSelf = (int) $current['id'] === $id;
        if ($current['role'] !== 'admin' && !$isSelf) {
            throw new ApiException('Forbidden', 403);
        }
        if (!User::find($id)) throw new ApiException('User not found', 404);
        $new = v_password($req->input('password', ''));
        // Non-admins changing their own password must supply the current one.
        if ($current['role'] !== 'admin' || $isSelf) {
            $full = User::findByEmail($current['email']);
            $curPass = (string) $req->input('current_password', '');
            if ($current['role'] !== 'admin') {
                if (!$full || !password_verify($curPass, $full['password_hash'])) {
                    throw new ApiException('Current password is incorrect', 422);
                }
            }
        }
        User::setPassword($id, $new);
        Auth::refreshCredentialVersion($id);
        Response::json(['ok' => true]);
    }

    public function destroy(Request $req): void {
        $current = Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if ((int) $current['id'] === $id) {
            throw new ApiException('You cannot deactivate your own account', 422);
        }
        UserSettings::save($current, $id, ['is_active' => false]);
        Response::json(['ok' => true]);
    }
}
