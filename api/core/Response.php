<?php
// Response helpers.

declare(strict_types=1);

class Response {
    public static function json($data, int $status = 200): void {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function error(string $message, int $status = 400, array $extra = []): void {
        self::json(array_merge(['error' => $message], $extra), $status);
    }

    public static function text(string $body, int $status = 200, array $headers = []): void {
        http_response_code($status);
        header('Content-Type: text/plain; charset=utf-8');
        foreach ($headers as $k => $v) header("$k: $v");
        echo $body;
        exit;
    }

    public static function noContent(int $status = 204): void {
        http_response_code($status);
        exit;
    }
}
