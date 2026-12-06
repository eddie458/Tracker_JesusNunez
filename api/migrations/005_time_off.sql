-- Time off, stage 1: start dates, working days, the vacation start rule and balance adjustments.
-- Balances and official rest days are worked out by the API, never stored.
CREATE TABLE IF NOT EXISTS employment_details (
  user_id INT NOT NULL PRIMARY KEY,
  start_date DATE NOT NULL,
  -- ISO weekdays the person works, Monday = 1 to Sunday = 7, such as '1,2,3,4,5'.
  work_days VARCHAR(13) CHARACTER SET ascii NOT NULL DEFAULT '1,2,3,4,5',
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

-- Days added (positive) or taken away (negative), with a reason. Never edited or deleted:
-- a mistake is undone with an opposite adjustment, so every balance can be explained.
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
