-- Time off, stage 4: banked time adjusted by hand, and room for the integration permissions for
-- time off. The payroll export and the yearly statement need no tables of their own: the API
-- works them out from requests, overtime and start dates, and the vacation premium's timing and
-- the employer's name are settings in app_settings.

-- Banked time added (positive minutes) or taken away (negative), with a reason, for example hours
-- saved before Tracker. Like vacation adjustments, never edited or deleted: a mistake is undone
-- with an opposite adjustment, so banked time can always be explained line by line.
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

-- An integration token keeps its permissions in one column, which had room for only 6 more
-- characters, too few for reading time off and logging overtime. Running this again changes
-- nothing.
ALTER TABLE integration_tokens MODIFY scopes VARCHAR(255) CHARACTER SET ascii NOT NULL;
