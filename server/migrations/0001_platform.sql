-- Settings of this installation: always exactly one row.
CREATE TABLE platform (
    id         INTEGER PRIMARY KEY CHECK (id = 1),
    created_at INTEGER NOT NULL, -- Unix time in milliseconds
    guests     INTEGER NOT NULL DEFAULT 0 CHECK (guests IN (0, 1))
) STRICT;

INSERT INTO platform (id, created_at)
VALUES (1, CAST(unixepoch('subsec') * 1000 AS INTEGER));
