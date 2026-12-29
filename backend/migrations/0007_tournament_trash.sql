ALTER TABLE tournaments ADD COLUMN deleted_at TEXT;
CREATE INDEX tournament_trash_time ON tournaments(deleted_at);
