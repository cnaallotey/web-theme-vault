-- Waitlist from the landing page. One row per email; signing up twice changes nothing.
CREATE TABLE waitlist (
  email TEXT PRIMARY KEY,          -- lower-cased
  role TEXT CHECK (role IN ('store', 'agency', 'other')),
  created_at TEXT NOT NULL
);
