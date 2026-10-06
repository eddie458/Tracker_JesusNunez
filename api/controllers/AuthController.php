<?php
declare(strict_types=1);

class AuthController {
    public function login(Request $req): void {
        $email = v_email($req->input('email'));
        $password = (string) $req->input('password', '');
        if ($password === '') throw new ApiException('Password is required', 422);

        $user = Auth::attempt($email, $password);
        if (!$user) throw new ApiException('Invalid credentials', 401);

        Response::json([
            'user' => [
                'id' => (int) $user['id'],
                'name' => $user['name'],
                'email' => $user['email'],
                'role' => $user['role'],
            ],
            'csrf_token' => Auth::csrfToken(),
        ]);
    }

    public function logout(Request $req): void {
        Auth::require();
        Auth::logout();
        Response::json(['ok' => true]);
    }

    public function me(Request $req): void {
        $user = Auth::require();
        Response::json([
            'user' => [
                'id' => (int) $user['id'],
                'name' => $user['name'],
                'email' => $user['email'],
                'role' => $user['role'],
            ],
            'csrf_token' => Auth::csrfToken(),
        ]);
    }
}
