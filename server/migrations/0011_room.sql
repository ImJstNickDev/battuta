-- About how much of the disk the facts of a person take, so that nobody fills it for everybody. The
-- database keeps it itself, as it does with `runs` and `digest`. The round numbers are for the
-- indexes, and for the rows themselves.
ALTER TABLE user ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
UPDATE user SET bytes =
    (SELECT coalesce(sum(300 + octet_length(body) + coalesce(octet_length(keys), 0)), 0)
     FROM run WHERE run.user = user.id)
    + (SELECT coalesce(sum(200 + octet_length(data)), 0) FROM event WHERE event.user = user.id)
    + (SELECT coalesce(sum(300 + octet_length(lines)), 0) FROM exam WHERE exam.user = user.id)
    + (SELECT 30 * count(*) FROM moved WHERE moved.user = user.id);

DROP TRIGGER run_added;
CREATE TRIGGER run_added AFTER INSERT ON run BEGIN
    UPDATE user SET runs = runs + 1, digest = (digest + run_mark(new.id)) & 0xFFFFFFFF,
        bytes = bytes + 300 + octet_length(new.body) + coalesce(octet_length(new.keys), 0)
    WHERE id = new.user;
END;
DROP TRIGGER run_removed;
CREATE TRIGGER run_removed AFTER DELETE ON run BEGIN
    UPDATE user SET runs = runs - 1, digest = (digest - run_mark(old.id)) & 0xFFFFFFFF,
        bytes = bytes - 300 - octet_length(old.body) - coalesce(octet_length(old.keys), 0)
    WHERE id = old.user;
END;
CREATE TRIGGER run_keys AFTER UPDATE OF keys ON run BEGIN
    UPDATE user SET bytes = bytes + coalesce(octet_length(new.keys), 0)
        - coalesce(octet_length(old.keys), 0)
    WHERE id = new.user;
END;
CREATE TRIGGER event_added AFTER INSERT ON event BEGIN
    UPDATE user SET bytes = bytes + 200 + octet_length(new.data) WHERE id = new.user;
END;
CREATE TRIGGER event_removed AFTER DELETE ON event BEGIN
    UPDATE user SET bytes = bytes - 200 - octet_length(old.data) WHERE id = old.user;
END;
CREATE TRIGGER exam_added AFTER INSERT ON exam BEGIN
    UPDATE user SET bytes = bytes + 300 + octet_length(new.lines) WHERE id = new.user;
END;
CREATE TRIGGER exam_removed AFTER DELETE ON exam BEGIN
    UPDATE user SET bytes = bytes - 300 - octet_length(old.lines) WHERE id = old.user;
END;
CREATE TRIGGER moved_added AFTER INSERT ON moved BEGIN
    UPDATE user SET bytes = bytes + 30 WHERE id = new.user;
END;

-- The names of a text, its end, and the latest limit are found at once, however many events there
-- are. Without them a request with a thousand events read all those of the person a thousand times.
DROP INDEX event_kind;
CREATE INDEX event_named ON event (user, kind, data ->> 'id');
CREATE INDEX event_before ON event (user, kind, data ->> 'before');
