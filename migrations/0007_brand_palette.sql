-- Brand colours an account keeps for the theme builder: a JSON list of up to 8 hex colours.
ALTER TABLE accounts ADD COLUMN palette TEXT NOT NULL DEFAULT '[]';
