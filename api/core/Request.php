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

    public function header(string $name): ?string {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return $_SERVER[$key] ?? null;
    }
}
