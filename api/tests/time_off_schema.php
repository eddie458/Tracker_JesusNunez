<?php
declare(strict_types=1);
// The time-off tables in SQLite, as schema.sql and migrations 005 to 008 make them in MySQL, for
// the tests: they need users and tasks tables already. Shared by the time-off fixture and the
// integrations test.
function createTimeOffTables(PDO $pdo): void {
    $pdo->exec("CREATE TABLE employment_details (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, start_date TEXT NOT NULL,
  work_days TEXT NOT NULL DEFAULT '1,2,3,4,5', day_minutes INTEGER NOT NULL DEFAULT 480,
  vacation_rule TEXT NULL CHECK (vacation_rule IN ('after_year', 'from_start')), updated_at TEXT NOT NULL);
CREATE TABLE app_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  days INTEGER NOT NULL, effective_date TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE time_off_kinds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, paid INTEGER NOT NULL,
  uses TEXT NOT NULL DEFAULT 'none' CHECK (uses IN ('none', 'vacation')), days INTEGER NULL, day_unit TEXT NULL CHECK (day_unit IN ('working', 'calendar')),
  note TEXT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE time_off_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('vacation', 'permission', 'banked')), kind_id INTEGER NULL REFERENCES time_off_kinds(id),
  start_date TEXT NOT NULL, end_date TEXT NOT NULL, start_time TEXT NULL, end_time TEXT NULL, note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decided_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, decided_at TEXT NULL,
  cancelled_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, cancelled_at TEXT NULL, created_at TEXT NOT NULL);
CREATE TABLE company_days_off (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('company', 'election')), created_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE overtime_limits (id INTEGER PRIMARY KEY AUTOINCREMENT, starts_on TEXT NOT NULL UNIQUE, week_hours INTEGER NOT NULL,
  double_hours INTEGER NOT NULL, triple_hours INTEGER NOT NULL, day_hours INTEGER NOT NULL, week_days INTEGER NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE overtime_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, task_id INTEGER NULL REFERENCES tasks(id) ON DELETE SET NULL,
  compensation TEXT NOT NULL CHECK (compensation IN ('paid', 'saved')), bank_rate TEXT NULL CHECK (bank_rate IN ('pay_rate', 'hour_for_hour')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  decided_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, decided_at TEXT NULL,
  cancelled_by INTEGER NULL REFERENCES users(id) ON DELETE SET NULL, cancelled_at TEXT NULL, created_at TEXT NOT NULL);
CREATE TABLE banked_time_adjustments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  minutes INTEGER NOT NULL, effective_date TEXT NOT NULL, reason TEXT NOT NULL, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);");
    // The starting kinds of permission and the reform's overtime limits come from migrations 006
    // and 007's own statements, each run twice: the second run must add nothing.
    foreach (['006_time_off_requests.sql' => 'INSERT INTO time_off_kinds', '007_overtime.sql' => 'INSERT INTO overtime_limits'] as $file => $statement) {
        $migration = file_get_contents(__DIR__ . "/../migrations/$file");
        $seed = str_replace('UTC_TIMESTAMP()', "datetime('now')", substr($migration, strpos($migration, $statement)));
        $pdo->exec($seed);
        $pdo->exec($seed);
    }
}
