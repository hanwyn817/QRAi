ALTER TABLE projects ADD COLUMN is_example INTEGER NOT NULL DEFAULT 0;

-- Only registrations after this migration qualify, even after a sample is deleted.
ALTER TABLE users ADD COLUMN example_pending INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER queue_example AFTER INSERT ON users
BEGIN
  UPDATE users SET example_pending = 1 WHERE id = NEW.id;
END;
