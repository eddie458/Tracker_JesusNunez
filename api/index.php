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

$request = new Request();
$agentRoute = $request->path === '/api/mcp' || str_starts_with($request->path, '/api/v1/');
$tokenSettings = $request->path === '/api/integrations/tokens'
    || str_starts_with($request->path, '/api/integrations/tokens/');

if ($agentRoute || $tokenSettings || $request->path === '/api/notes') {
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
}
if (($agentRoute || $tokenSettings) && !$https && PHP_SAPI !== 'cli-server') {
    Response::error('HTTPS is required', 403);
}

// The agent routes authenticate only with bearer tokens and never open a session.
if (!$agentRoute) {
    session_start();
    try {
        if (!($request->method === 'POST' && $request->path === '/api/auth/login')) {
            Auth::verifyCsrf($request);
        }
    } catch (ApiException $e) {
        Response::error($e->getMessage(), $e->status);
    }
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

// Signed-in account settings and notes
$router->get('/api/integrations/tokens', [IntegrationController::class, 'index']);
$router->post('/api/integrations/tokens', [IntegrationController::class, 'store']);
$router->del('/api/integrations/tokens/{id}', [IntegrationController::class, 'destroy']);
$router->get('/api/notes', [WorkNoteController::class, 'index']);
$router->post('/api/notes', [WorkNoteController::class, 'store']);

// External integrations
$router->get('/api/v1/openapi[.]json', [AgentController::class, 'openApi']);
$router->get('/api/v1/projects', [AgentController::class, 'projects']);
$router->get('/api/v1/notes', [AgentController::class, 'notes']);
$router->get('/api/v1/tasks', [AgentController::class, 'tasks']);
$router->post('/api/v1/tasks', [AgentController::class, 'createTask']);
$router->patch('/api/v1/tasks/{task_id}', [AgentController::class, 'updateTask']);
$router->post('/api/v1/notes', [AgentController::class, 'createNote']);
$router->get('/api/v1/time-off', [AgentController::class, 'timeOff']);
$router->post('/api/v1/overtime', [AgentController::class, 'logOvertime']);
$router->post('/api/mcp', [McpController::class, 'post']);
$router->get('/api/mcp', [McpController::class, 'unsupported']);
$router->del('/api/mcp', [McpController::class, 'unsupported']);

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

// Time off
$router->get ('/api/time-off/summary',  [TimeOffController::class, 'summary']);
$router->get ('/api/time-off/calendar', [TimeOffController::class, 'calendar']);
$router->get ('/api/time-off/people',   [TimeOffController::class, 'people']);
$router->put ('/api/time-off/people/{id}', [TimeOffController::class, 'saveEmployment']);
$router->post('/api/time-off/people/{id}/adjustments', [TimeOffController::class, 'adjust']);
$router->post('/api/time-off/people/{id}/bank-adjustments', [TimeOffController::class, 'adjustBank']);
$router->put ('/api/time-off/policy',   [TimeOffController::class, 'savePolicy']);
$router->get ('/api/time-off/team',     [TimeOffController::class, 'team']);
$router->get ('/api/time-off/requests/preview', [TimeOffController::class, 'preview']);
$router->get ('/api/time-off/requests', [TimeOffController::class, 'waiting']);
$router->post('/api/time-off/requests', [TimeOffController::class, 'createRequest']);
$router->post('/api/time-off/requests/{id}/cancel',  [TimeOffController::class, 'cancel']);
$router->post('/api/time-off/requests/{id}/approve', [TimeOffController::class, 'approve']);
$router->post('/api/time-off/requests/{id}/decline', [TimeOffController::class, 'decline']);
$router->get ('/api/time-off/kinds',    [TimeOffController::class, 'kinds']);
$router->post('/api/time-off/kinds',    [TimeOffController::class, 'createKind']);
$router->put ('/api/time-off/kinds/{id}', [TimeOffController::class, 'updateKind']);
$router->get ('/api/time-off/days-off', [TimeOffController::class, 'daysOff']);
$router->post('/api/time-off/days-off', [TimeOffController::class, 'addDaysOff']);
$router->del ('/api/time-off/days-off/{id}', [TimeOffController::class, 'removeDayOff']);
$router->get ('/api/time-off/overtime/preview', [TimeOffController::class, 'previewOvertime']);
$router->post('/api/time-off/overtime', [TimeOffController::class, 'logOvertime']);
$router->post('/api/time-off/overtime/{id}/cancel',  [TimeOffController::class, 'cancelOvertime']);
$router->post('/api/time-off/overtime/{id}/approve', [TimeOffController::class, 'approveOvertime']);
$router->post('/api/time-off/overtime/{id}/decline', [TimeOffController::class, 'declineOvertime']);
$router->post('/api/time-off/overtime-limits', [TimeOffController::class, 'addLimits']);
$router->put ('/api/time-off/overtime-limits/{id}', [TimeOffController::class, 'saveLimits']);
$router->get ('/api/time-off/statement', [TimeOffController::class, 'statement']);
$router->get ('/api/time-off/payroll',   [TimeOffController::class, 'payroll']);

// Dispatch with a uniform error envelope.
try {
    $router->dispatch($request);
} catch (ApiException $e) {
    if ($agentRoute && $e->status === 401) header('WWW-Authenticate: Bearer realm="Time Tracker"');
    if ($agentRoute && $e->status === 429) header('Retry-After: 60');
    Response::error($e->getMessage(), $e->status);
} catch (Throwable $e) {
    // Keep diagnostics on the server, never in production JSON responses.
    error_log(sprintf('Time Tracker %s %s: %s (%s:%d)', $request->method, $request->path,
        $e->getMessage(), $e->getFile(), $e->getLine()));
    $debug = !$agentRoute && !$tokenSettings && env('APP_DEBUG', 'false') === 'true';
    Response::error($debug ? $e->getMessage() : 'Server error', 500,
        $debug ? ['trace' => $e->getTraceAsString()] : []);
}
