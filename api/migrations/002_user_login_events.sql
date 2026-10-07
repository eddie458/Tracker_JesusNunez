-- Successful sign-ins only; timestamps are explicitly written in UTC by PHP.
CREATE TABLE IF NOT EXISTS user_login_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  logged_in_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_login_user_id (user_id, id)
);
