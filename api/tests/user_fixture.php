<?php
declare(strict_types=1);
$fixtureToken = getenv('TRACKER_USER_TEST_TOKEN');
$fixtureDirectory = getenv('TRACKER_USER_TEST_DIR');
if (!$fixtureToken || !$fixtureDirectory || !hash_equals($fixtureToken, $_SERVER['HTTP_X_TEST_TOKEN'] ?? '')) { http_response_code(403); exit; }
function db(): PDO {
    static $pdo;
    if (!$pdo) {
        $dsn = 'sqlite:' . getenv('TRACKER_USER_TEST_DIR') . '/fixture.sqlite';
        $pdo = class_exists(Pdo\Sqlite::class) ? new Pdo\Sqlite($dsn) : new PDO($dsn);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA foreign_keys=ON');
        // The MySQL date functions the stats queries use. YEARWEEK covers mode 3 only: ISO weeks, from Monday.
        $functions = [
            'CURDATE' => fn() => date('Y-m-d'),
            'YEAR' => fn($date) => (int) substr((string) $date, 0, 4),
            'MONTH' => fn($date) => (int) substr((string) $date, 5, 2),
            'YEARWEEK' => fn($date, $mode = 3) => (int) date('oW', strtotime((string) $date)),
        ];
        foreach ($functions as $name => $function) {
            // PHP 8.5 deprecates PDO::sqliteCreateFunction() in favour of Pdo\Sqlite, new in 8.4.
            $pdo instanceof Pdo\Sqlite ? $pdo->createFunction($name, $function) : $pdo->sqliteCreateFunction($name, $function);
        }
    }
    return $pdo;
}
spl_autoload_register(function($class) { foreach (['core','models','controllers'] as $dir) { $path=__DIR__."/../$dir/$class.php"; if (is_file($path)) { require $path; return; } } });
require __DIR__.'/../helpers/validation.php';
session_save_path($fixtureDirectory.'/sessions');
session_name('TRACKER_TEST_SESSION');
session_start();
if (($_SERVER['HTTP_X_TEST_LEGACY'] ?? '') === '1') unset($_SESSION['credential_version']);
$request = new Request();
$router = new Router();
$router->post('/api/auth/login', [AuthController::class,'login']);
$router->get('/api/auth/me', [AuthController::class,'me']);
$router->get('/api/users', [UserController::class,'index']);
$router->get('/api/users/{id}', [UserController::class,'show']);
$router->get('/api/users/{id}/logins', [UserController::class,'logins']);
$router->put('/api/users/{id}', [UserController::class,'update']);
$router->put('/api/users/{id}/password', [UserController::class,'updatePassword']);
$router->del('/api/users/{id}', [UserController::class,'destroy']);
$router->get('/api/users/{id}/viewer-targets', [ViewerController::class,'targets']);
$router->get('/api/users/{id}/viewers', [ViewerController::class,'forUser']);
$router->get('/api/viewer-assignments/mine', [ViewerController::class,'mine']);
$router->post('/api/viewer-assignments', [ViewerController::class,'store']);
$router->del('/api/viewer-assignments/{id}', [ViewerController::class,'destroy']);
$router->get('/api/projects', [ProjectController::class,'index']);
$router->post('/api/projects', [ProjectController::class,'store']);
$router->put('/api/projects/{id}', [ProjectController::class,'update']);
$router->del('/api/projects/{id}', [ProjectController::class,'destroy']);
$router->get('/api/stats/summary', [StatsController::class,'summary']);
// The time-off tests fix today's date and the time.
if (getenv('TRACKER_TEST_TODAY')) TimeOffRules::$today = getenv('TRACKER_TEST_TODAY');
if (getenv('TRACKER_TEST_NOW')) TimeOffRules::$now = getenv('TRACKER_TEST_NOW');
$router->get('/api/time-off/summary', [TimeOffController::class,'summary']);
$router->get('/api/time-off/calendar', [TimeOffController::class,'calendar']);
$router->get('/api/time-off/people', [TimeOffController::class,'people']);
$router->put('/api/time-off/people/{id}', [TimeOffController::class,'saveEmployment']);
$router->post('/api/time-off/people/{id}/adjustments', [TimeOffController::class,'adjust']);
$router->post('/api/time-off/people/{id}/bank-adjustments', [TimeOffController::class,'adjustBank']);
$router->put('/api/time-off/policy', [TimeOffController::class,'savePolicy']);
$router->get('/api/time-off/team', [TimeOffController::class,'team']);
$router->get('/api/time-off/requests/preview', [TimeOffController::class,'preview']);
$router->get('/api/time-off/requests', [TimeOffController::class,'waiting']);
$router->post('/api/time-off/requests', [TimeOffController::class,'createRequest']);
$router->post('/api/time-off/requests/{id}/cancel', [TimeOffController::class,'cancel']);
$router->post('/api/time-off/requests/{id}/approve', [TimeOffController::class,'approve']);
$router->post('/api/time-off/requests/{id}/decline', [TimeOffController::class,'decline']);
$router->get('/api/time-off/kinds', [TimeOffController::class,'kinds']);
$router->post('/api/time-off/kinds', [TimeOffController::class,'createKind']);
$router->put('/api/time-off/kinds/{id}', [TimeOffController::class,'updateKind']);
$router->get('/api/time-off/days-off', [TimeOffController::class,'daysOff']);
$router->post('/api/time-off/days-off', [TimeOffController::class,'addDaysOff']);
$router->del('/api/time-off/days-off/{id}', [TimeOffController::class,'removeDayOff']);
$router->get('/api/time-off/overtime/preview', [TimeOffController::class,'previewOvertime']);
$router->post('/api/time-off/overtime', [TimeOffController::class,'logOvertime']);
$router->post('/api/time-off/overtime/{id}/cancel', [TimeOffController::class,'cancelOvertime']);
$router->post('/api/time-off/overtime/{id}/approve', [TimeOffController::class,'approveOvertime']);
$router->post('/api/time-off/overtime/{id}/decline', [TimeOffController::class,'declineOvertime']);
$router->post('/api/time-off/overtime-limits', [TimeOffController::class,'addLimits']);
$router->put('/api/time-off/overtime-limits/{id}', [TimeOffController::class,'saveLimits']);
$router->get('/api/time-off/statement', [TimeOffController::class,'statement']);
$router->get('/api/time-off/payroll', [TimeOffController::class,'payroll']);
try {
    if (!($request->method === 'POST' && $request->path === '/api/auth/login')) Auth::verifyCsrf($request);
    $router->dispatch($request);
} catch(ApiException $e) { Response::error($e->getMessage(), $e->status); }
catch(Throwable $e) { Response::error('Server error', 500); }
