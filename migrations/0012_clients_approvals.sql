-- Client workspaces and approval links (Dec 7).
-- Raw tokens are never stored: only their SHA-256 hashes, as for sign-in.

-- An agency's client. Sites can belong to one client of the same account.
CREATE TABLE clients (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  UNIQUE (account_id, name)
);
CREATE INDEX clients_account ON clients(account_id);

-- Which client a site belongs to. The app checks the client is in the site's account.
ALTER TABLE sites ADD COLUMN client_id TEXT REFERENCES clients(id) ON DELETE SET NULL;
CREATE INDEX sites_client ON sites(client_id);

-- People the agency invited to see a client's sites. They view and approve; they never edit.
-- Not users: they have no account of their own and sign in on the client pages.
CREATE TABLE client_members (
  id          TEXT PRIMARY KEY,
  client_id   TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  email       TEXT NOT NULL COLLATE NOCASE,
  created_at  TEXT NOT NULL,
  UNIQUE (client_id, email)
);
CREATE INDEX client_members_email ON client_members(email);

-- Sign-in links now say who they are for: the agency dashboard or the client pages.
ALTER TABLE login_tokens ADD COLUMN audience TEXT NOT NULL DEFAULT 'account' CHECK (audience IN ('account', 'client'));

-- Client sessions are by email: what they can see is worked out from client_members on every request,
-- so removing a member takes effect at once.
CREATE TABLE client_sessions (
  id            TEXT PRIMARY KEY,            -- SHA-256 hex of the cookie value
  email         TEXT NOT NULL COLLATE NOCASE,
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL
);
CREATE INDEX client_sessions_email ON client_sessions(email);

-- A link the agency sends so someone can preview a campaign and approve it, without signing in.
-- One open link per campaign: making a new one cancels the old.
CREATE TABLE approval_links (
  id            TEXT PRIMARY KEY,            -- SHA-256 hex of the token in the link
  campaign_id   TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  cancelled_at  TEXT
);
CREATE INDEX approval_links_campaign ON approval_links(campaign_id, created_at);

-- Every decision, newest last. `version` is a hash of the campaign's design and dates as shown,
-- so an approval covers exactly that version and no later change.
CREATE TABLE approval_decisions (
  id           TEXT PRIMARY KEY,
  campaign_id  TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  decision     TEXT NOT NULL CHECK (decision IN ('approved', 'changes')),
  version      TEXT NOT NULL,
  name         TEXT NOT NULL,                -- typed on the link, or the signed-in member's email
  via          TEXT NOT NULL CHECK (via IN ('link', 'member')),
  note         TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX approval_decisions_campaign ON approval_decisions(campaign_id, created_at);
