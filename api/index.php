<?php
// Front controller — every /api request routes through here.

declare(strict_types=1);

require __DIR__ . '/config/config.php';
require __DIR__ . '/config/database.php';

// Autoload core / models / controllers.
spl_autoload_register(function (string $class): void {
    foreach (['core', 'models', 'controllers'] as $dir) {
        $file = __DIR__ . "/$dir/$class.php";
        if (is_file($file)) { require $file; return; }
    }
});

require __DIR__ . '/helpers/validation.php';
require __DIR__ . '/middleware/require_auth.php';
require __DIR__ . '/middleware/require_role.php';

session_start();

$request = new Request();

// CSRF protection for state-changing verbs (skip login, which mints the token).
try {
    if (!($request->method === 'POST' && $request->path === '/api/auth/login')) {
        Auth::verifyCsrf($request);
    }
} catch (ApiException $e) {
    Response::error($e->getMessage(), $e->status);
}

$router = new Router();

// Auth
$router->post('/api/auth/login',  [AuthController::class, 'login']);
$router->post('/api/auth/logout', [AuthController::class, 'logout']);
$router->get ('/api/auth/me',     [AuthController::class, 'me']);

// Users
$router->get ('/api/users',                 [UserController::class, 'index']);
$router->post('/api/users',                 [UserController::class, 'store']);
$router->get ('/api/users/{id}',            [UserController::class, 'show']);
$router->get ('/api/users/{id}/logins',     [UserController::class, 'logins']);
$router->put ('/api/users/{id}',            [UserController::class, 'update']);
$router->put ('/api/users/{id}/password',   [UserController::class, 'updatePassword']);
$router->del ('/api/users/{id}',            [UserController::class, 'destroy']);

// Viewer assignments
$router->get ('/api/users/{id}/viewers',       [ViewerController::class, 'forUser']);
$router->get ('/api/users/{id}/viewer-targets', [ViewerController::class, 'targets']);
$router->get ('/api/viewer-assignments/mine',  [ViewerController::class, 'mine']);
$router->post('/api/viewer-assignments',       [ViewerController::class, 'store']);
$router->del ('/api/viewer-assignments/{id}',  [ViewerController::class, 'destroy']);

// Projects
$router->get ('/api/projects',       [ProjectController::class, 'index']);
$router->post('/api/projects',       [ProjectController::class, 'store']);
$router->put ('/api/projects/{id}',  [ProjectController::class, 'update']);
$router->del ('/api/projects/{id}',  [ProjectController::class, 'destroy']);

// Tasks
$router->get ('/api/tasks',       [TaskController::class, 'index']);
$router->post('/api/tasks',       [TaskController::class, 'store']);
$router->post('/api/tasks/import/preview', [TaskController::class, 'previewImport']);
$router->post('/api/tasks/import', [TaskController::class, 'importTasks']);
$router->get ('/api/tasks/{id}',  [TaskController::class, 'show']);
$router->put ('/api/tasks/{id}',  [TaskController::class, 'update']);
$router->del ('/api/tasks/{id}',  [TaskController::class, 'destroy']);

// Evidence files are always served through authorization checks, never a public URL.
$router->get('/api/attachments/limits', [AttachmentController::class, 'limits']);
$router->get('/api/tasks/{id}/attachments', [AttachmentController::class, 'index']);
$router->post('/api/tasks/{id}/attachments', [AttachmentController::class, 'store']);
$router->get('/api/attachments/{id}/download', [AttachmentController::class, 'download']);
$router->get('/api/attachments/{id}/preview', [AttachmentController::class, 'preview']);
$router->del('/api/attachments/{id}', [AttachmentController::class, 'destroy']);

// Stats + reports
$router->get ('/api/stats/summary',   [StatsController::class, 'summary']);
$router->get ('/api/reports/weekly',  [ReportController::class, 'weekly']);

// Dispatch with a uniform error envelope.
try {
    $router->dispatch($request);
} catch (ApiException $e) {
    Response::error($e->getMessage(), $e->status);
} catch (Throwable $e) {
    // Keep diagnostics on the server, never in production JSON responses.
    error_log(sprintf('Time Tracker %s %s: %s (%s:%d)', $request->method, $request->path,
        $e->getMessage(), $e->getFile(), $e->getLine()));
    $debug = env('APP_DEBUG', 'false') === 'true';
    Response::error($debug ? $e->getMessage() : 'Server error', 500,
        $debug ? ['trace' => $e->getTraceAsString()] : []);
}
