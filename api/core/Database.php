<?php
// Thin PDO wrapper — every query goes through a prepared statement.

declare(strict_types=1);

class Database {
    public static function query(string $sql, array $params = []): PDOStatement {
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    }

    public static function all(string $sql, array $params = []): array {
        return self::query($sql, $params)->fetchAll();
    }

    public static function one(string $sql, array $params = []): ?array {
        $row = self::query($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function insert(string $sql, array $params = []): int {
        self::query($sql, $params);
        return (int) db()->lastInsertId();
    }

    public static function exec(string $sql, array $params = []): int {
        return self::query($sql, $params)->rowCount();
    }

    public static function transaction(callable $fn) {
        $pdo = db();
        // Model writes join an enclosing batch transaction.
        if ($pdo->inTransaction()) return $fn();
        $pdo->beginTransaction();
        try {
            $result = $fn();
            $pdo->commit();
            return $result;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }
}
