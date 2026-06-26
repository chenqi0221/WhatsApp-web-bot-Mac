-- UP: Add skipped_count to broadcast_records if missing
ALTER TABLE broadcast_records ADD COLUMN skipped_count INTEGER DEFAULT 0;

-- DOWN
-- Cannot remove column in SQLite easily, skip
