<?php
// Parses the incoming request: JSON body, query params, route params.

declare(strict_types=1);

class Request {
    public string $method;
    public string $path;
    public array $query = [];
    public array $params = [];   // route params, e.g. {id}
    private ?array $body = null;

    public function __construct() {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        // Method override for clients that can't send PUT/DELETE.
        if ($this->method === 'POST' && isset($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
            $this->method = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']);
        }
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $this->path = rtrim($uri, '/') ?: '/';
        parse_str($_SERVER['QUERY_STRING'] ?? '', $this->query);
    }

    public function body(): array {
        if ($this->body === null) {
            $raw = file_get_contents('php://input') ?: '';
            $decoded = json_decode($raw, true);
            $this->body = is_array($decoded) ? $decoded : [];
        }
        return $this->body;
    }

    public function input(string $key, $default = null) {
        $body = $this->body();
        return array_key_exists($key, $body) ? $body[$key] : $default;
    }

    public function queryParam(string $key, $default = null) {
        return $this->query[$key] ?? $default;
    }

    public function jsonObject(): stdClass {
        $type = strtolower(trim(explode(';', $this->header('Content-Type') ?? '', 2)[0]));
        if ($type !== 'application/json') {
            throw new ApiException('Content-Type must be application/json', 415);
        }

        $limit = 64 * 1024;
        $raw = file_get_contents('php://input', false, null, 0, $limit + 1);
        if ($raw === false) throw new ApiException('Could not read request body', 400);
        if (strlen($raw) > $limit) throw new ApiException('Request body exceeds 64 KB', 413);

        try {
            $body = json_decode($raw, false, 32, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new ApiException('Request body must be valid JSON', 400);
        }
        if (!$body instanceof stdClass) throw new ApiException('Request body must be a JSON object', 400);
        return $body;
    }

    public function header(string $name): ?string {
        $key = strtoupper(str_replace('-', '_', $name));
        return $_SERVER['HTTP_' . $key] ?? match ($key) {
            'AUTHORIZATION' => $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null,
            'CONTENT_TYPE' => $_SERVER['CONTENT_TYPE'] ?? null,
            default => null,
        };
    }
}
