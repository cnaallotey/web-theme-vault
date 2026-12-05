-- Initial schema (spec: Data model). D1 is the source of truth; KV holds
-- rebuildable copies of each site's published config.
-- All timestamps are ISO 8601 UTC strings from Date.prototype.toISOString(),
-- so they compare correctly as text.

PRAGMA foreign_keys = ON;

CREATE TABLE accounts (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  -- Placeholder plan names; limits are stored, not enforced (docs/decisions.md #11).
  plan        TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial', 'shop', 'agency')),
  created_at  TEXT NOT NULL
);

CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  email       TEXT NOT NULL COLLATE NOCASE UNIQUE,
  -- Kept for later; not enforced in the first release (docs/decisions.md #10).
  role        TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'member')),
  created_at  TEXT NOT NULL
);
CREATE INDEX users_account ON users(account_id);

CREATE TABLE sites (
  id            TEXT PRIMARY KEY,           -- public site ID used in the script tag
  account_id    TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  domain        TEXT NOT NULL,              -- lower-case host name, no scheme or path
  exclude_paths TEXT NOT NULL DEFAULT '[]', -- JSON array of path prefixes (decision #6)
  last_seen_at  TEXT,                       -- written only by the Delivery Worker (Phase 5)
  created_at    TEXT NOT NULL,
  UNIQUE (account_id, domain)
);
CREATE INDEX sites_account ON sites(account_id);

CREATE TABLE themes (
  id               TEXT PRIMARY KEY,
  account_id       TEXT REFERENCES accounts(id) ON DELETE CASCADE, -- NULL for built-in themes
  name             TEXT NOT NULL,
  -- 'listed' is reserved for the marketplace and not used yet.
  visibility       TEXT NOT NULL CHECK (visibility IN ('builtin', 'private', 'listed')),
  default_settings TEXT NOT NULL,           -- JSON ThemeDocument
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  CHECK ((visibility = 'builtin') = (account_id IS NULL))
);
CREATE INDEX themes_account ON themes(account_id);

CREATE TABLE campaigns (
  id          TEXT PRIMARY KEY,
  site_id     TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  theme_id    TEXT NOT NULL REFERENCES themes(id),
  settings    TEXT NOT NULL,                -- JSON ThemeDocument, copied from the theme and then edited
  starts_at   TEXT,                         -- NULL until scheduled
  ends_at     TEXT,
  -- Whether it is live is worked out from the dates; status only records intent.
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'off')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX campaigns_site ON campaigns(site_id, status, starts_at);
