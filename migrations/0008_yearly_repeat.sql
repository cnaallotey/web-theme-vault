-- Yearly repeat: a published campaign with repeat = 'yearly' comes back every
-- year on the same UTC dates (see packages/shared/src/schedule.ts). Its
-- starts_at and ends_at hold the first run. NULL means it runs once.
ALTER TABLE campaigns ADD COLUMN repeat TEXT CHECK (repeat IS NULL OR repeat = 'yearly');
