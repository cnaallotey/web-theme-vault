-- Banner views (Dec 12, 2026): a fifth counted event. SQLite cannot change a
-- CHECK, so the table is rebuilt with the same columns and its counts copied.
CREATE TABLE campaign_stats_new (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,  -- YYYY-MM-DD, UTC
  event       TEXT NOT NULL CHECK (event IN ('banner_view', 'banner_click', 'popup_view', 'popup_click', 'promo_copy')),
  count       INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (campaign_id, day, event)
);
INSERT INTO campaign_stats_new (campaign_id, day, event, count) SELECT campaign_id, day, event, count FROM campaign_stats;
DROP TABLE campaign_stats;
ALTER TABLE campaign_stats_new RENAME TO campaign_stats;
-- Reports across campaigns read by day.
CREATE INDEX campaign_stats_day ON campaign_stats (day);
