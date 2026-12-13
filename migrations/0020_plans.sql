-- Plans (Dec 13): a 14-day trial, and themes that stop showing when a trial
-- or a paid plan ends. Existing accounts get a fresh 14 days from this migration.
ALTER TABLE accounts ADD COLUMN trial_ends_at TEXT;
-- Set while the account's themes are not shown on its sites (no plan in force).
-- The site configs are rewritten with no campaigns while this is set.
ALTER TABLE accounts ADD COLUMN themes_off_at TEXT;
UPDATE accounts SET trial_ends_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+14 days');
CREATE INDEX accounts_trial_end ON accounts (plan, trial_ends_at) WHERE themes_off_at IS NULL;

-- Billing moves from Stripe to Chargebee with Paystack (Dec 13). Stripe ran in
-- test mode only, so its rows are dropped; local test plans are kept. The new
-- table also records whether a plan is paid monthly or yearly, and orders changes
-- by Chargebee's resource_version (milliseconds) in event_at.
CREATE TABLE subscriptions_new (
  account_id            TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  provider              TEXT NOT NULL CHECK (provider IN ('chargebee', 'local')),
  customer_id           TEXT,
  subscription_id       TEXT UNIQUE,
  plan                  TEXT NOT NULL CHECK (plan IN ('shop', 'agency')),
  billing_interval      TEXT NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month', 'year')),
  -- Chargebee's subscription status: future, in_trial, active, non_renewing, paused, cancelled.
  status                TEXT NOT NULL,
  current_period_end    TEXT,
  cancel_at_period_end  INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  event_at              INTEGER NOT NULL DEFAULT 0,
  updated_at            TEXT NOT NULL
);
INSERT INTO subscriptions_new (account_id, provider, customer_id, subscription_id, plan, status, current_period_end, cancel_at_period_end, event_at, updated_at)
  SELECT account_id, provider, customer_id, subscription_id, plan, status, current_period_end, cancel_at_period_end, event_at * 1000, updated_at
  FROM subscriptions WHERE provider = 'local';
DROP TABLE subscriptions;
ALTER TABLE subscriptions_new RENAME TO subscriptions;
CREATE INDEX subscriptions_customer ON subscriptions (customer_id);

-- Theme suggestions (Dec 13): the one-time agreement before an account's first
-- scan that page outlines, with a few of their words, are sent to Anthropic.
ALTER TABLE accounts ADD COLUMN suggest_agreed_at TEXT;
ALTER TABLE accounts ADD COLUMN suggest_agreed_by TEXT;
