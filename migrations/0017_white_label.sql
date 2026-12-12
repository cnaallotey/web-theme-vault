-- White label (Dec 12, 2026): how an agency appears to its clients on the
-- client pages, approval links and client emails. Empty means the default:
-- the account's name, no logo, the standard colours, and "made with themejs".
ALTER TABLE accounts ADD COLUMN brand_name TEXT;
ALTER TABLE accounts ADD COLUMN brand_logo TEXT;        -- an image key from the account's uploads, u/<random>.<ext>
ALTER TABLE accounts ADD COLUMN brand_colour TEXT CHECK (brand_colour IS NULL OR brand_colour GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]');
ALTER TABLE accounts ADD COLUMN brand_contact TEXT;     -- an email address or an https address
ALTER TABLE accounts ADD COLUMN brand_hide_platform INTEGER NOT NULL DEFAULT 0 CHECK (brand_hide_platform IN (0, 1));
