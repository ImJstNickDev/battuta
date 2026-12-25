-- How many runs a person has and the digest of their ids, so that a sync does not read them all.
-- The database keeps both itself: whoever adds or removes a run cannot forget them.
-- `run_mark` comes from src/sync/mark.rs.
ALTER TABLE user ADD COLUMN runs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user ADD COLUMN digest INTEGER NOT NULL DEFAULT 0;
UPDATE user SET
    runs = (SELECT count(*) FROM run WHERE run.user = user.id),
    digest = (SELECT coalesce(sum(run_mark(run.id)), 0) & 0xFFFFFFFF FROM run WHERE run.user = user.id);

CREATE TRIGGER run_added AFTER INSERT ON run BEGIN
    UPDATE user SET runs = runs + 1, digest = (digest + run_mark(new.id)) & 0xFFFFFFFF
    WHERE id = new.user;
END;
CREATE TRIGGER run_removed AFTER DELETE ON run BEGIN
    UPDATE user SET runs = runs - 1, digest = (digest - run_mark(old.id)) & 0xFFFFFFFF
    WHERE id = old.user;
END;

-- For the limits that `erase` and `reset` have set.
CREATE INDEX event_kind ON event (user, kind);

-- The places that a setting has left. A cursor that is not here, nor in any fact, was never given
-- by this file: a backup was restored.
CREATE TABLE moved (
    user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    seq  INTEGER NOT NULL,
    PRIMARY KEY (user, seq)
) STRICT, WITHOUT ROWID;
CREATE TRIGGER setting_moved AFTER UPDATE OF seq ON setting BEGIN
    INSERT INTO moved (user, seq) VALUES (old.user, old.seq);
END;
