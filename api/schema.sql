-- Time Tracker — MySQL schema
-- Run: mysql -u root -p < api/schema.sql

CREATE DATABASE IF NOT EXISTS time_tracker
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE time_tracker;

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(120)  NOT NULL,
  email         VARCHAR(190)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NOT NULL,
  role          ENUM('admin','employee','viewer') NOT NULL DEFAULT 'employee',
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS projects (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  color       VARCHAR(7)   DEFAULT '#4f46e5',
  created_by  INT NOT NULL,
  is_archived TINYINT(1)   NOT NULL DEFAULT 0,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_owner_name (created_by, name)
);

-- Successful sign-ins from the login-history update onward (UTC timestamps).
CREATE TABLE IF NOT EXISTS user_login_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  logged_in_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_login_user_id (user_id, id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  project_id       INT NULL,
  name             VARCHAR(200) NOT NULL,
  start_datetime   DATETIME NOT NULL,
  end_datetime     DATETIME NOT NULL,
  duration_minutes INT NOT NULL,
  notes            TEXT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  INDEX idx_user_start (user_id, start_datetime)
);

CREATE TABLE IF NOT EXISTS task_day_hours (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  task_id    INT NOT NULL,
  user_id    INT NOT NULL,
  project_id INT NULL,
  work_date  DATE NOT NULL,
  minutes    INT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_date (user_id, work_date),
  INDEX idx_task (task_id)
);

CREATE TABLE IF NOT EXISTS viewer_assignments (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  viewer_id      INT NOT NULL,
  target_user_id INT NOT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (viewer_id)      REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_viewer_target (viewer_id, target_user_id)
);

-- Evidence is private database content, served only by authenticated API routes.
CREATE TABLE IF NOT EXISTS task_attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  uploaded_by INT NOT NULL,
  original_name VARCHAR(200) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  content MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id),
  INDEX idx_attachment_task (task_id)
);

-- Integration data and work notes (also in migrations 003 and 004, and 008 widens scopes).
CREATE TABLE IF NOT EXISTS integration_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  label VARCHAR(80) NOT NULL,
  secret_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  scopes VARCHAR(255) CHARACTER SET ascii NOT NULL,
  projects_restricted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  last_used_at DATETIME NULL,
  revoked_at DATETIME NULL,
  rate_window BIGINT NOT NULL DEFAULT 0,
  rate_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_integration_token_owner (user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_token_projects (
  token_id INT NOT NULL,
  project_id INT NOT NULL,
  PRIMARY KEY (token_id, project_id),
  FOREIGN KEY (token_id) REFERENCES integration_tokens(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS work_notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  project_id INT NULL,
  token_id INT NULL,
  work_date DATE NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (token_id) REFERENCES integration_tokens(id) ON DELETE CASCADE,
  INDEX idx_work_note_owner (user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_writes (
  token_id INT NOT NULL,
  request_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  operation VARCHAR(20) CHARACTER SET ascii NOT NULL,
  payload_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  record_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (token_id, request_id),
  FOREIGN KEY (token_id) REFERENCES integration_tokens(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Time off (also in migration 005). Balances and official rest days are worked out, never stored.
CREATE TABLE IF NOT EXISTS employment_details (
  user_id INT NOT NULL PRIMARY KEY,
  start_date DATE NOT NULL,
  -- ISO weekdays the person works, Monday = 1 to Sunday = 7, such as '1,2,3,4,5'.
  work_days VARCHAR(13) CHARACTER SET ascii NOT NULL DEFAULT '1,2,3,4,5',
  -- The working day's length in minutes: 8 hours by day, 7 by night, 7½ mixed (article 61).
  day_minutes SMALLINT NOT NULL DEFAULT 480,
  -- NULL follows the company's rule in app_settings.
  vacation_rule ENUM('after_year','from_start') NULL,
  updated_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  name VARCHAR(60) CHARACTER SET ascii NOT NULL PRIMARY KEY,
  value VARCHAR(200) NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Never edited or deleted: a mistake is undone with an opposite adjustment.
CREATE TABLE IF NOT EXISTS time_off_adjustments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  days SMALLINT NOT NULL,
  effective_date DATE NOT NULL,
  reason VARCHAR(200) NOT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_time_off_adjustment_user (user_id, effective_date, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- How many days a time-off request uses is worked out by the API from its dates, never
-- stored, so a day off added later inside an approved vacation gives that day back.

-- The kinds of permission people can ask for. Each says whether it's paid, whether it uses
-- vacation days, and its usual length when the law or the company sets one. A kind that's
-- no longer offered is retired, not deleted, so the requests made under it keep their name.
CREATE TABLE IF NOT EXISTS time_off_kinds (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  paid TINYINT(1) NOT NULL,
  uses ENUM('none','vacation') NOT NULL DEFAULT 'none',
  days SMALLINT NULL,
  day_unit ENUM('working','calendar') NULL,
  note VARCHAR(200) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_time_off_kind_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A request for vacation, a permission or banked time: whole days from start_date to end_date,
-- or part of one day, from start_time to end_time. The note is the person's reason: only they
-- and administrators see it.
CREATE TABLE IF NOT EXISTS time_off_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type ENUM('vacation','permission','banked') NOT NULL,
  kind_id INT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  note VARCHAR(200) NULL,
  status ENUM('pending','approved','declined','cancelled') NOT NULL DEFAULT 'pending',
  decided_by INT NULL,
  decided_at DATETIME NULL,
  cancelled_by INT NULL,
  cancelled_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (kind_id) REFERENCES time_off_kinds(id),
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_time_off_request_user (user_id, start_date),
  INDEX idx_time_off_request_dates (start_date, end_date),
  INDEX idx_time_off_request_status (status, start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Days the whole company has off besides article 74's fixed list: its own days off, and
-- election days, which electoral law sets each time.
CREATE TABLE IF NOT EXISTS company_days_off (
  id INT AUTO_INCREMENT PRIMARY KEY,
  date DATE NOT NULL,
  name VARCHAR(80) NOT NULL,
  kind ENUM('company','election') NOT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uq_company_day_off_date (date),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The starting kinds of permission, added only while there are none, so running this again
-- keeps an administrator's changes.
INSERT INTO time_off_kinds (name, paid, uses, days, day_unit, note, created_at, updated_at)
SELECT seed.name, seed.paid, 'none', seed.days, seed.day_unit, seed.note, UTC_TIMESTAMP(), UTC_TIMESTAMP()
  FROM (
    SELECT 'Personal' AS name, 0 AS paid, NULL AS days, NULL AS day_unit, NULL AS note
    UNION ALL SELECT 'Medical appointment', 1, NULL, NULL, NULL
    UNION ALL SELECT 'Bereavement', 1, NULL, NULL, 'A company benefit'
    UNION ALL SELECT 'Paternity', 1, 5, 'working', 'Article 132 of the Ley Federal del Trabajo'
    UNION ALL SELECT 'Maternity', 1, 84, 'calendar', 'Six weeks before the birth and six after, article 170'
    UNION ALL SELECT 'Sick leave', 0, NULL, NULL, 'With an IMSS certificate (incapacidad)'
  ) AS seed
 WHERE NOT EXISTS (SELECT 1 FROM time_off_kinds);

-- The law's limits, from the date each set takes effect. The reform of 1 May 2026 shortens the
-- ordinary week by 2 hours every 1 January to 40 in 2030 (article 59), and raises the overtime
-- paid double from 9 hours a week to 12 (article 66). Up to 4 more are paid triple (article 68),
-- with at most 4 hours of overtime a day on 4 days a week (article 66). Administrators can
-- correct a set or add one when the law changes again.
CREATE TABLE IF NOT EXISTS overtime_limits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  starts_on DATE NOT NULL,
  week_hours SMALLINT NOT NULL,
  double_hours SMALLINT NOT NULL,
  triple_hours SMALLINT NOT NULL,
  day_hours SMALLINT NOT NULL,
  week_days SMALLINT NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_overtime_limits_start (starts_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Overtime someone worked or will work: a date, start and end times on it, the task it was
-- for, and whether it's paid or saved as time off. bank_rate keeps how the company saved
-- overtime when the entry was made, so changing that later doesn't change banked time already
-- earned. An administrator approves it, since the employer has to authorise overtime.
CREATE TABLE IF NOT EXISTS overtime_entries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  task_id INT NULL,
  compensation ENUM('paid','saved') NOT NULL,
  bank_rate ENUM('pay_rate','hour_for_hour') NULL,
  status ENUM('pending','approved','declined','cancelled') NOT NULL DEFAULT 'pending',
  decided_by INT NULL,
  decided_at DATETIME NULL,
  cancelled_by INT NULL,
  cancelled_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_overtime_user_date (user_id, date),
  INDEX idx_overtime_status (status, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The reform's limits, added only while there are none, so running this again keeps an
-- administrator's changes.
INSERT INTO overtime_limits (starts_on, week_hours, double_hours, triple_hours, day_hours, week_days, updated_at)
SELECT seed.starts_on, seed.week_hours, seed.double_hours, 4, 4, 4, UTC_TIMESTAMP()
  FROM (
    SELECT '2026-05-01' AS starts_on, 48 AS week_hours, 9 AS double_hours
    UNION ALL SELECT '2027-01-01', 46, 9
    UNION ALL SELECT '2028-01-01', 44, 10
    UNION ALL SELECT '2029-01-01', 42, 11
    UNION ALL SELECT '2030-01-01', 40, 12
  ) AS seed
 WHERE NOT EXISTS (SELECT 1 FROM overtime_limits);

-- Banked time added (positive minutes) or taken away (negative), with a reason, for example
-- hours saved before Tracker (also in migration 008). Like vacation adjustments, never edited
-- or deleted: a mistake is undone with an opposite adjustment.
CREATE TABLE IF NOT EXISTS banked_time_adjustments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  minutes INT NOT NULL,
  effective_date DATE NOT NULL,
  reason VARCHAR(200) NOT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_banked_adjustment_user (user_id, effective_date, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- No accounts here on purpose. The admin account is created by
-- `php api/seed_admin.php`, which reads ADMIN_NAME / ADMIN_EMAIL /
-- ADMIN_PASSWORD from api/.env and hashes the password at runtime — so no
-- password or hash ever needs to live in this file or in version control.
