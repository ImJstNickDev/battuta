-- When the maker of a challenge began to type it, by the clock of their browser. Erasing goes by that
-- time, and the challenge can be made days later. Nobody knows it of the older ones: every erasure
-- takes those.
ALTER TABLE duel ADD COLUMN typed_at INTEGER NOT NULL DEFAULT 0;

-- A run loses its lines too, when the text of a person that it typed is removed.
DROP TRIGGER run_keys;
CREATE TRIGGER run_emptied AFTER UPDATE OF keys, body ON run BEGIN
    UPDATE user SET bytes = bytes
        + octet_length(new.body) + coalesce(octet_length(new.keys), 0)
        - octet_length(old.body) - coalesce(octet_length(old.keys), 0)
    WHERE id = new.user;
END;
