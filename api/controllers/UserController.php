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
        $password = (string) $req->input('password', '');
        if (mb_strlen($password) < 8) {
            throw new ApiException('Password must be at least 8 characters', 422);
        }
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
        $isSelf = (int) $current['id'] === $id;
        if ($current['role'] !== 'admin' && !$isSelf) {
            throw new ApiException('Forbidden', 403);
        }

        $fields = [];
        $body = $req->body();
        if (array_key_exists('name', $body))  $fields['name']  = v_string($body['name'], 'name', 1, 120);
        if (array_key_exists('email', $body)) {
            $email = v_email($body['email']);
            $existing = User::findByEmail($email);
            if ($existing && (int) $existing['id'] !== $id) {
                throw new ApiException('Email already in use', 409);
            }
            $fields['email'] = $email;
        }
        // Only admins may change role / active status.
        if ($current['role'] === 'admin') {
            if (array_key_exists('role', $body))      $fields['role'] = v_role($body['role']);
            if (array_key_exists('is_active', $body)) $fields['is_active'] = $body['is_active'] ? 1 : 0;
        }
        User::update($id, $fields);
        Response::json(['user' => User::find($id)]);
    }

    public function updatePassword(Request $req): void {
        $current = Auth::require();
        $id = (int) $req->params['id'];
        $isSelf = (int) $current['id'] === $id;
        if ($current['role'] !== 'admin' && !$isSelf) {
            throw new ApiException('Forbidden', 403);
        }
        $new = (string) $req->input('password', '');
        if (mb_strlen($new) < 8) {
            throw new ApiException('Password must be at least 8 characters', 422);
        }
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
        Response::json(['ok' => true]);
    }

    public function destroy(Request $req): void {
        $current = Auth::requireRole(['admin']);
        $id = (int) $req->params['id'];
        if ((int) $current['id'] === $id) {
            throw new ApiException('You cannot deactivate your own account', 422);
        }
        User::deactivate($id);
        Response::json(['ok' => true]);
    }
}
