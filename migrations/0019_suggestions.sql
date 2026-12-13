-- Theme suggestions from a page scan (Dec 12): one row for each suggestion
-- that was made, so each account's monthly limit can be counted. It records
-- who asked, when, how it was made and the tokens used. Not the outline or the
-- suggestion itself.
CREATE TABLE theme_suggestions (
  id             TEXT PRIMARY KEY,
  account_id     TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id        TEXT REFERENCES users(id) ON DELETE SET NULL,
  -- "claude", or "local" for trying the flow on localhost without AI.
  mode           TEXT NOT NULL CHECK (mode IN ('claude', 'local')),
  model          TEXT,
  input_tokens   INTEGER NOT NULL DEFAULT 0,
  output_tokens  INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL
);
CREATE INDEX theme_suggestions_account ON theme_suggestions (account_id, created_at);
