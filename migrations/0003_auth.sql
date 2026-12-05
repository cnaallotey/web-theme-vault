-- Email sign-in links and sessions (Phase 4, approved Dec 5, 2026).
-- Raw tokens are never stored: only their SHA-256 hashes.

CREATE TABLE login_tokens (
  id            TEXT PRIMARY KEY,            -- SHA-256 hex of the token in the emailed link
  email         TEXT NOT NULL COLLATE NOCASE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('signin', 'signup')),
  account_name  TEXT,                        -- for sign-up only
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  used_at       TEXT
);
CREATE INDEX login_tokens_email ON login_tokens(email, created_at);

CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,            -- SHA-256 hex of the session cookie value
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- Fixed-window counters for sign-in link requests (per email and per IP).
CREATE TABLE rate_limits (
  key           TEXT PRIMARY KEY,
  window_start  TEXT NOT NULL,
  count         INTEGER NOT NULL
);
