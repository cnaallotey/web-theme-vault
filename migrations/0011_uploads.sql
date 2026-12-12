-- Uploaded pictures and fonts (Dec 7). The file itself is in R2 under `key`
-- (u/<id>.<ext>); this row says which account owns it.
CREATE TABLE uploads (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'font')),
  name TEXT NOT NULL,
  key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  created_at TEXT NOT NULL
);
CREATE INDEX uploads_by_account ON uploads (account_id, created_at);
