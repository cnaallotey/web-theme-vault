-- Billing (Dec 12): an account's subscription, through Stripe in test mode
-- only, or "local" for trying it on localhost without Stripe. accounts.plan
-- stays the plan the rest of the app reads; this table records where it came from.
CREATE TABLE subscriptions (
  account_id            TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  provider              TEXT NOT NULL CHECK (provider IN ('stripe', 'local')),
  customer_id           TEXT,
  subscription_id       TEXT UNIQUE,
  plan                  TEXT NOT NULL CHECK (plan IN ('shop', 'agency')),
  -- Stripe's subscription status, e.g. active, past_due, canceled.
  status                TEXT NOT NULL,
  current_period_end    TEXT,
  cancel_at_period_end  INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  -- Stripe event time (seconds) of the last change applied, so older events arriving late are ignored.
  event_at              INTEGER NOT NULL DEFAULT 0,
  updated_at            TEXT NOT NULL
);
CREATE INDEX subscriptions_customer ON subscriptions (customer_id);

-- Stripe events already handled, so a retried webhook changes nothing.
CREATE TABLE billing_events (
  id           TEXT PRIMARY KEY,
  type         TEXT NOT NULL,
  received_at  TEXT NOT NULL
);
