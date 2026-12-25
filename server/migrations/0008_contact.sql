-- Who runs this installation and how to reach them, in their own words. Everybody reads it.
ALTER TABLE platform ADD COLUMN contact TEXT NOT NULL DEFAULT '';
