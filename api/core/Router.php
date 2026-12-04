<?php
// Maps METHOD + path pattern to a [Controller::class, 'method'] handler.

declare(strict_types=1);

class Router {
    private array $routes = [];   // [method => [ [regex, keys, handler], ... ]]

    public function get(string $p, array $h): void    { $this->add('GET', $p, $h); }
    public function post(string $p, array $h): void   { $this->add('POST', $p, $h); }
    public function put(string $p, array $h): void     { $this->add('PUT', $p, $h); }
    public function patch(string $p, array $h): void   { $this->add('PATCH', $p, $h); }
    public function del(string $p, array $h): void     { $this->add('DELETE', $p, $h); }

    private function add(string $method, string $pattern, array $handler): void {
        $keys = [];
        $regex = preg_replace_callback('/\{(\w+)\}/', function ($m) use (&$keys) {
            $keys[] = $m[1];
            return '([^/]+)';
        }, $pattern);
        $regex = '#^' . rtrim($regex, '/') . '$#';
        $this->routes[$method][] = [$regex, $keys, $handler];
    }

    public function dispatch(Request $req): void {
        foreach ($this->routes[$req->method] ?? [] as [$regex, $keys, $handler]) {
            if (preg_match($regex, $req->path, $m)) {
                array_shift($m);
                $req->params = array_combine($keys, $m) ?: [];
                [$class, $action] = $handler;
                (new $class())->$action($req);
                return;
            }
        }
        Response::error('Not found', 404);
    }
}
