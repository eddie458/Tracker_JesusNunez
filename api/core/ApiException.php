<?php
// Base exception carrying an HTTP status code. Kept in its own file (rather
// than bundled into Response.php) so the class-name-matches-filename
// autoloader in index.php can find it — this class is thrown from deep in
// controllers/models before Response.php has necessarily been loaded.

declare(strict_types=1);

class ApiException extends Exception {
    public int $status;
    public function __construct(string $message, int $status = 400) {
        parent::__construct($message);
        $this->status = $status;
    }
}
