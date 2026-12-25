-- Whoever an administrator has taken out of the leaderboards.
ALTER TABLE user ADD COLUMN unlisted INTEGER NOT NULL DEFAULT 0 CHECK (unlisted IN (0, 1));
