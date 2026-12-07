-- Time off, stage 2: kinds of permission, requests for time off, and the company's days off.
-- How many days a request uses is worked out by the API from its dates, never stored, so a
-- day off added later inside an approved vacation gives that day back.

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

-- A request for vacation or a permission: whole days from start_date to end_date, or part of
-- one day, from start_time to end_time. The note is the person's reason: only they and
-- administrators see it.
CREATE TABLE IF NOT EXISTS time_off_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type ENUM('vacation','permission') NOT NULL,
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
