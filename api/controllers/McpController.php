<?php
declare(strict_types=1);

// Streamable HTTP using one JSON response per request and no server sessions.
class McpController {
    private const CURRENT = '2026-07-28';
    private const VERSIONS = [self::CURRENT, '2025-11-25', '2025-06-18', '2025-03-26'];
    private const SERVER = ['name' => 'time-tracker', 'title' => 'Time Tracker', 'version' => '1.2.0'];
    private const TOOLS = [
        'list_projects' => ['projects:read', '/api/v1/projects', 'get', null, 'listProjects'],
        'list_notes' => ['notes:read', '/api/v1/notes', 'get', 'ListNotes', 'listNotes'],
        'list_tasks' => ['tasks:read', '/api/v1/tasks', 'get', 'ListTasks', 'listTasks'],
        'create_note' => ['notes:create', '/api/v1/notes', 'post', 'NewNote', 'createNote'],
        'create_task' => ['tasks:create', '/api/v1/tasks', 'post', 'NewTask', 'createTask'],
        'update_task' => ['tasks:update', '/api/v1/tasks/{task_id}', 'patch', 'TaskChanges', 'updateTask'],
        'get_time_off' => ['time-off:read', '/api/v1/time-off', 'get', null, 'timeOff'],
        'log_overtime' => ['overtime:create', '/api/v1/overtime', 'post', 'NewOvertime', 'logOvertime'],
    ];

    public function unsupported(Request $req): void {
        $this->checkOrigin($req);
        header('Allow: POST');
        Response::error('Use POST for MCP requests', 405);
    }

    public function post(Request $req): void {
        $this->checkOrigin($req);
        $toolCall = false;
        $id = null;
        $modern = false;
        try {
            [$status, $body] = IntegrationToken::using($req->header('Authorization'), function (array $token) use ($req, &$toolCall, &$id, &$modern) {
                try {
                    $message = $req->jsonObject();
                } catch (ApiException $e) {
                    return $this->error(null, -32700, $e->getMessage(), $e->status);
                }
                $id = $message->id ?? null;
                $method = $message->method ?? null;
                $params = $message->params ?? new stdClass();
                if (($message->jsonrpc ?? null) !== '2.0' || !is_string($method) || !$params instanceof stdClass
                    || (property_exists($message, 'id') && !is_int($id) && !is_string($id))) {
                    return $this->error(null, -32600, 'Invalid JSON-RPC request', 400);
                }
                if ($id === null) return [202, null];

                $version = $req->header('MCP-Protocol-Version');
                $bodyVersion = $params->_meta->{'io.modelcontextprotocol/protocolVersion'} ?? null;
                $modern = $bodyVersion !== null || $version === self::CURRENT || $method === 'server/discover';
                if ($version !== null && !in_array($version, self::VERSIONS, true)) {
                    return $this->error($id, -32022, 'Unsupported protocol version', 400,
                        ['supported' => self::VERSIONS, 'requested' => $version]);
                }
                if ($modern && ($version !== self::CURRENT || $version !== $bodyVersion
                    || $req->header('Mcp-Method') !== $method
                    || ($method === 'tools/call' && $req->header('Mcp-Name') !== ($params->name ?? null)))) {
                    return $this->error($id, -32020, 'MCP headers must match the request', 400);
                }

                $capabilities = ['tools' => new stdClass()];
                switch ($method) {
                    case 'initialize':
                        if ($modern) break;
                        $requested = $params->protocolVersion ?? null;
                        $chosen = in_array($requested, array_slice(self::VERSIONS, 1), true) ? $requested : self::VERSIONS[1];
                        return $this->result($id, ['protocolVersion' => $chosen, 'capabilities' => $capabilities, 'serverInfo' => self::SERVER]);
                    case 'server/discover':
                        return $this->result($id, ['supportedVersions' => self::VERSIONS, 'capabilities' => $capabilities,
                            '_meta' => ['io.modelcontextprotocol/serverInfo' => self::SERVER]], $modern);
                    case 'ping':
                        return $this->result($id, [], $modern);
                    case 'tools/list':
                        return $this->result($id, ['tools' => $this->tools($token)], $modern);
                    case 'tools/call':
                        $name = $params->name ?? null;
                        $arguments = $params->arguments ?? new stdClass();
                        if (!is_string($name) || !isset(self::TOOLS[$name]) || !$arguments instanceof stdClass) {
                            return $this->error($id, -32602, 'Choose a Tracker tool and pass its arguments as an object');
                        }
                        $toolCall = true;
                        $result = $this->callTool($token, $name, get_object_vars($arguments));
                        return $this->result($id, [
                            'content' => [['type' => 'text', 'text' => json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]],
                            'structuredContent' => $result,
                        ], $modern);
                }
                return $this->error($id, -32601, 'Method not found', $modern ? 404 : 200);
            });
        } catch (ApiException $e) {
            if (!$toolCall) throw $e;
            [$status, $body] = $this->result($id, ['isError' => true, 'content' => [['type' => 'text', 'text' => $e->getMessage()]]], $modern);
        }
        if ($status === 202) Response::noContent(202);
        Response::json($body, $status);
    }

    private function tools(array $token): array {
        $spec = AgentController::specification();
        $tools = [];
        foreach (self::TOOLS as $name => [$scope, $path, $method, $schema]) {
            if (!in_array($scope, $token['scopes'], true)) continue;
            $operation = $spec->paths->{$path}->{$method};
            $input = $schema === null ? (object) ['type' => 'object', 'additionalProperties' => false] : clone $spec->components->schemas->{$schema};
            // A REST path parameter, such as the task to edit, is one more argument for MCP.
            foreach ($operation->parameters ?? [] as $parameter) {
                if ($parameter->in !== 'path') continue;
                $argument = get_object_vars($parameter->schema) + ['description' => $parameter->description];
                $input->properties = (object) ([$parameter->name => $argument] + get_object_vars($input->properties));
                $input->required = [$parameter->name, ...($input->required ?? [])];
            }
            $tools[] = [
                'name' => $name,
                'description' => $operation->description,
                'inputSchema' => $input,
                // An edit overwrites saved values; every write replays safely with its request_id.
                'annotations' => ['readOnlyHint' => $method === 'get', 'destructiveHint' => $method === 'patch', 'idempotentHint' => true, 'openWorldHint' => false],
            ];
        }
        return $tools;
    }

    private function callTool(array $token, string $name, array $arguments): array {
        if ($name === 'list_projects') {
            v_allowed_fields($arguments, []);
            return AgentOperations::listProjects($token);
        }
        if ($name === 'update_task') {
            $taskId = $arguments['task_id'] ?? null;
            unset($arguments['task_id']);
            return AgentOperations::updateTask($token, $taskId, $arguments);
        }
        return call_user_func([AgentOperations::class, self::TOOLS[$name][4]], $token, $arguments);
    }

    private function checkOrigin(Request $req): void {
        $origin = $req->header('Origin');
        if ($origin !== null && $origin !== AgentController::specification()->servers[0]->url) {
            throw new ApiException('MCP request origin is not allowed', 403);
        }
    }

    private function result($id, array $result, bool $modern = false): array {
        if ($modern) $result['resultType'] = 'complete';
        return [200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => (object) $result]];
    }

    private function error($id, int $code, string $message, int $status = 200, array $data = []): array {
        $error = ['code' => $code, 'message' => $message];
        if ($data) $error['data'] = $data;
        return [$status, ['jsonrpc' => '2.0', 'id' => $id, 'error' => $error]];
    }
}
