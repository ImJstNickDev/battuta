-- What people typed. A row never changes, except for its key log, which can be erased.
CREATE TABLE run (
    user     INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    id       TEXT NOT NULL,    -- UUID version 7 made by the browser
    seq      INTEGER NOT NULL, -- value of user.clock when it was stored
    at       INTEGER NOT NULL,
    day      TEXT NOT NULL,
    place    TEXT NOT NULL,
    language TEXT NOT NULL,
    layout   TEXT NOT NULL,
    body     TEXT NOT NULL,    -- the rest of the run, as JSON
    keys     BLOB,             -- raw deflate
    -- Worked out by the server from the key log; nothing if it has none.
    points   INTEGER,
    PRIMARY KEY (user, id)
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX run_seq ON run (user, seq);
CREATE INDEX run_day ON run (user, day);

CREATE TABLE event (
    user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    id   TEXT NOT NULL,
    seq  INTEGER NOT NULL,
    at   INTEGER NOT NULL,
    day  TEXT NOT NULL,
    kind TEXT NOT NULL,
    data TEXT NOT NULL, -- JSON
    PRIMARY KEY (user, id)
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX event_seq ON event (user, seq);

CREATE TABLE setting (
    user  INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    key   TEXT NOT NULL,
    seq   INTEGER NOT NULL,
    at    INTEGER NOT NULL,
    value TEXT NOT NULL, -- JSON
    PRIMARY KEY (user, key)
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX setting_seq ON setting (user, seq);
