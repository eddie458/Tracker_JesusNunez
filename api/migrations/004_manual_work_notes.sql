-- A work note can be saved directly by its owner without an integration token.
ALTER TABLE work_notes MODIFY COLUMN token_id INT NULL;
