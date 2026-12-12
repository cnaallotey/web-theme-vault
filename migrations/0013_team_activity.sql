-- Team members, roles and the activity log (Dec 11).
-- Raw tokens are never stored: only their SHA-256 hashes, as for sign-in.

-- What a person may do in their agency's account:
--   owner     everything, including the team
--   publisher everything except the team: publishes, switches off, manages sites and clients
--   editor    edits themes and draft campaigns, previews, uploads, makes approval links
-- users.role (0001) was never used and stays unused: SQLite cannot widen its CHECK
-- without rebuilding the table, which would sign everyone out. Existing people are owners.
ALTER TABLE users ADD COLUMN team_role TEXT NOT NULL DEFAULT 'owner' CHECK (team_role IN ('owner', 'publisher', 'editor'));

-- Invitations to join an account. The emailed link opens /join/<token>; joining needs a click.
CREATE TABLE team_invites (
  id            TEXT PRIMARY KEY,            -- SHA-256 hex of the token in the emailed link
  account_id    TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  email         TEXT NOT NULL COLLATE NOCASE,
  team_role     TEXT NOT NULL CHECK (team_role IN ('owner', 'publisher', 'editor')),
  invited_by    TEXT NOT NULL,               -- inviter's email, as text, so it survives them leaving
  created_at    TEXT NOT NULL,
  expires_at    TEXT NOT NULL,
  used_at       TEXT,
  cancelled_at  TEXT
);
CREATE INDEX team_invites_account ON team_invites(account_id, created_at);

-- Who did what. Names are copied as text when written, so the history still reads
-- the same after a person leaves or a file is deleted. No foreign keys on the subjects.
CREATE TABLE activity (
  id           TEXT PRIMARY KEY,
  account_id   TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  actor        TEXT NOT NULL,                -- a team member's email, a client member's email, or the name typed on an approval link
  actor_kind   TEXT NOT NULL CHECK (actor_kind IN ('team', 'client', 'link')),
  action       TEXT NOT NULL,                -- e.g. campaign.published; see lib/server/activity.ts
  target       TEXT NOT NULL DEFAULT '',     -- what it was done to, as the person saw it
  site_id      TEXT,
  campaign_id  TEXT,
  detail       TEXT,                         -- a role, a note: short text, shown as text
  created_at   TEXT NOT NULL
);
CREATE INDEX activity_account ON activity(account_id, created_at);
CREATE INDEX activity_campaign ON activity(campaign_id, created_at);
