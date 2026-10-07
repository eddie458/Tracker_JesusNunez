<?php
declare(strict_types=1);
// Isolated HTTP test router. Disabled unless explicitly started by attachments.php.
$fixtureToken = getenv('TRACKER_EVIDENCE_TEST_TOKEN');
$fixtureDb = getenv('TRACKER_EVIDENCE_TEST_DB');
if (!$fixtureToken || !$fixtureDb || !hash_equals($fixtureToken, $_SERVER['HTTP_X_TEST_TOKEN'] ?? '')) { http_response_code(403); exit; }
function db(): PDO {
    static $pdo;
    if (!$pdo) {
        $pdo = new PDO('sqlite:' . getenv('TRACKER_EVIDENCE_TEST_DB'));
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA foreign_keys=ON');
    }
    return $pdo;
}
spl_autoload_register(function($class) { foreach (['core','models','controllers'] as $dir) { $path=__DIR__."/../$dir/$class.php"; if (is_file($path)) { require $path; return; } } });
require __DIR__.'/../helpers/validation.php';
session_start();
$_SESSION['user_id'] = (int)($_SERVER['HTTP_X_TEST_USER'] ?? 0);
$_SESSION['csrf'] = $fixtureToken;
$_SESSION['credential_version'] = hash('sha256', 'fixture');
$request = new Request();
$router = new Router();
$router->get('/api/attachments/limits', [AttachmentController::class,'limits']);
$router->get('/api/tasks/{id}/attachments', [AttachmentController::class,'index']);
$router->post('/api/tasks/{id}/attachments', [AttachmentController::class,'store']);
$router->get('/api/attachments/{id}/download', [AttachmentController::class,'download']);
$router->get('/api/attachments/{id}/preview', [AttachmentController::class,'preview']);
$router->del('/api/attachments/{id}', [AttachmentController::class,'destroy']);
$router->del('/api/tasks/{id}', [TaskController::class,'destroy']);
try { Auth::verifyCsrf($request); $router->dispatch($request); }
catch(ApiException $e) { Response::error($e->getMessage(),$e->status); }
catch(Throwable $e) { Response::error($e->getMessage(),500); }
