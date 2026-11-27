-- Integration data and work notes. Apply to the existing Tracker database.
CREATE TABLE IF NOT EXISTS integration_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  label VARCHAR(80) NOT NULL,
  secret_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  scopes VARCHAR(80) CHARACTER SET ascii NOT NULL,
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
  token_id INT NOT NULL,
  work_date DATE NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
  FOREIGN KEY (token_id) REFERENCES integration_tokens(id) ON DELETE CASCADE,
  INDEX idx_work_note_owner (user_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A successful agent write and its retry record commit together.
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
