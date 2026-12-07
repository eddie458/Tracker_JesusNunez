-- Time off, stage 3: overtime, banked time, the law's overtime limits by date, and the length of
-- each person's working day. How an entry of overtime splits into double and triple pay, and
-- what it adds to banked time, is worked out by the API from the entries of its week, never
-- stored.

-- The length of each person's working day, in minutes: 8 hours for a day shift, 7 for a night
-- shift and 7½ for a mixed one (article 61). Overtime is what someone logs beyond it, and a
-- whole day of banked time uses it. MySQL can't add a column only when it's missing, so the
-- statement checks first, and running this again changes nothing.
SET @tracker_add_day_minutes = (SELECT IF(COUNT(*) = 0,
    'ALTER TABLE employment_details ADD COLUMN day_minutes SMALLINT NOT NULL DEFAULT 480 AFTER work_days',
    'DO 0')
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'employment_details' AND COLUMN_NAME = 'day_minutes');
PREPARE tracker_add_day_minutes FROM @tracker_add_day_minutes;
EXECUTE tracker_add_day_minutes;
DEALLOCATE PREPARE tracker_add_day_minutes;

-- Requests can spend banked time, in whole days or part of a day.
ALTER TABLE time_off_requests MODIFY type ENUM('vacation','permission','banked') NOT NULL;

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
