-- When a link last gave this person a password, and who had made the link: nobody for one made on
-- the server. A password chosen later leaves both, because it may not be the person who chose it.
ALTER TABLE password ADD COLUMN given_at INTEGER;
ALTER TABLE password ADD COLUMN given_by TEXT;
