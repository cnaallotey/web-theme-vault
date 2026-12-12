-- Click reports: counts per campaign, UTC day and event. Nothing about visitors
-- is stored. Written only by the Delivery Worker, one upsert per counted event.
CREATE TABLE campaign_stats (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,  -- YYYY-MM-DD, UTC
  event       TEXT NOT NULL CHECK (event IN ('banner_click', 'popup_view', 'popup_click', 'promo_copy')),
  count       INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  PRIMARY KEY (campaign_id, day, event)
);
