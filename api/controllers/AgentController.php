<?php
declare(strict_types=1);

class AgentController {
    public function projects(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'), [AgentOperations::class, 'listProjects']);
        Response::json($result);
    }

    public function notes(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::listNotes($token, $req->query));
        Response::json($result);
    }

    public function tasks(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::listTasks($token, $req->query));
        Response::json($result);
    }

    public function createTask(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::createTask($token, get_object_vars($req->jsonObject())));
        Response::json($result, $result['replayed'] ? 200 : 201);
    }

    public function updateTask(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::updateTask($token, $req->params['task_id'], get_object_vars($req->jsonObject())));
        Response::json($result);
    }

    public function createNote(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::createNote($token, get_object_vars($req->jsonObject())));
        Response::json($result, $result['replayed'] ? 200 : 201);
    }

    public function timeOff(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::timeOff($token, $req->query));
        Response::json($result);
    }

    public function logOvertime(Request $req): void {
        $result = IntegrationToken::using($req->header('Authorization'),
            fn($token) => AgentOperations::logOvertime($token, get_object_vars($req->jsonObject())));
        Response::json($result, $result['replayed'] ? 200 : 201);
    }

    public function openApi(Request $req): void {
        Response::json(self::specification());
    }

    public static function specification(): stdClass {
        return json_decode(file_get_contents(__DIR__ . '/../config/agent-openapi.json'), false, 32, JSON_THROW_ON_ERROR);
    }
}
