-- Email alerts and campaign groups (Dec 11).

-- Which alert emails each person gets. Each one is on until the person turns it off
-- (the default is a placeholder: see the open questions in spec.md).
--   alert_answers   a client approved a campaign or asked for changes
--   alert_starting  a published campaign starts within a day
--   alert_ending    a published campaign ends within a day
ALTER TABLE users ADD COLUMN alert_answers  INTEGER NOT NULL DEFAULT 1 CHECK (alert_answers IN (0, 1));
ALTER TABLE users ADD COLUMN alert_starting INTEGER NOT NULL DEFAULT 1 CHECK (alert_starting IN (0, 1));
ALTER TABLE users ADD COLUMN alert_ending   INTEGER NOT NULL DEFAULT 1 CHECK (alert_ending IN (0, 1));

-- One row per alert already sent, so the timed job sends each one once.
-- run_start is the run's start for that year, so a yearly campaign is announced every year.
CREATE TABLE alerts_sent (
  kind         TEXT NOT NULL CHECK (kind IN ('starting', 'ending')),
  campaign_id  TEXT NOT NULL,
  run_start    TEXT NOT NULL,
  sent_at      TEXT NOT NULL,
  PRIMARY KEY (kind, campaign_id, run_start)
);
CREATE INDEX alerts_sent_at ON alerts_sent(sent_at);

-- One theme put on several sites at once, with the same dates. Each site still has
-- its own campaign, which can be changed on its own; the group publishes or switches
-- them off together. The name is the owner's own text, shown as text.
CREATE TABLE campaign_groups (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  theme_id    TEXT NOT NULL,
  created_by  TEXT NOT NULL,                 -- creator's email, as text
  created_at  TEXT NOT NULL
);
CREATE INDEX campaign_groups_account ON campaign_groups(account_id, created_at);

ALTER TABLE campaigns ADD COLUMN group_id TEXT REFERENCES campaign_groups(id) ON DELETE SET NULL;
CREATE INDEX campaigns_group ON campaigns(group_id);
