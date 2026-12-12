-- Moving holidays and the holiday planner (Dec 12).

-- A yearly campaign can follow a holiday that moves (Easter, Eid, Mother's Day):
-- each year's run moves by as many days as the holiday does. Only with repeat = 'yearly'
-- (checked in code). starts_at and ends_at still hold the first run.
ALTER TABLE campaigns ADD COLUMN holiday TEXT CHECK (holiday IS NULL OR holiday IN (
  'mothering-sunday', 'easter', 'eid-al-fitr', 'mothers-day', 'eid-al-adha', 'fathers-day', 'black-friday', 'ghana-farmers-day'));

-- Which holidays each site plans for: a JSON array of holiday keys. NULL means all
-- of them (a placeholder default: see the open questions in spec.md).
ALTER TABLE sites ADD COLUMN holidays TEXT;

-- A fourth alert: a holiday is near and some of the account's sites have nothing planned.
ALTER TABLE users ADD COLUMN alert_nudges INTEGER NOT NULL DEFAULT 1 CHECK (alert_nudges IN (0, 1));

-- One row per nudge sent: each holiday day is nudged once per account.
CREATE TABLE nudges_sent (
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  holiday     TEXT NOT NULL,
  day         TEXT NOT NULL,             -- the holiday's day, YYYY-MM-DD
  sent_at     TEXT NOT NULL,
  PRIMARY KEY (account_id, holiday, day)
);

-- A holiday campaign's config holds only its current or next run. The timed job
-- rewrites the site's config once for each new run, recorded here.
CREATE TABLE holiday_runs_written (
  campaign_id  TEXT NOT NULL,
  run_start    TEXT NOT NULL,
  written_at   TEXT NOT NULL,
  PRIMARY KEY (campaign_id, run_start)
);
