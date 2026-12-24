CREATE TABLE reports (code TEXT PRIMARY KEY, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, submitter TEXT, error TEXT);
CREATE INDEX reports_queue ON reports(status,created_at);
