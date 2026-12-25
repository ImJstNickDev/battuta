-- Official tests: first a text given, then its result.
CREATE TABLE exam (
    id         TEXT PRIMARY KEY,
    user       INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    language   TEXT NOT NULL,
    layout     TEXT NOT NULL,
    passage    INTEGER NOT NULL CHECK (passage IN (0, 1)),
    lines      TEXT NOT NULL,    -- JSON
    given_at   INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    -- Nothing until the run has been handed in and judged.
    seq        INTEGER,
    at         INTEGER,
    day        TEXT,
    season     TEXT,             -- such as 2027-1
    speed      REAL,             -- letters a minute
    accuracy   INTEGER,
    run        TEXT
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX exam_seq ON exam (user, seq) WHERE seq IS NOT NULL;
CREATE INDEX exam_season ON exam (season, language) WHERE season IS NOT NULL;

-- Challenges at a distance: the second person types against the ghost of the first.
CREATE TABLE duel (
    code     TEXT PRIMARY KEY,
    at       INTEGER NOT NULL,
    language TEXT NOT NULL,
    maker    INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    rival    INTEGER REFERENCES user ON DELETE CASCADE,
    lines    TEXT NOT NULL, -- JSON
    ghost    TEXT NOT NULL, -- JSON: when the maker reached every letter
    speed    REAL NOT NULL,
    answer   REAL           -- speed of the rival
) STRICT, WITHOUT ROWID;
CREATE INDEX duel_maker ON duel (maker);
CREATE INDEX duel_rival ON duel (rival);

-- One browser of a person who wants to be reminded.
CREATE TABLE reminder (
    user         INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    endpoint     TEXT NOT NULL,
    subscription TEXT NOT NULL, -- JSON
    time         TEXT NOT NULL, -- 19:30
    zone         TEXT NOT NULL, -- Europe/Rome
    sent_day     TEXT,
    PRIMARY KEY (user, endpoint)
) STRICT, WITHOUT ROWID;

-- The key that signs the reminders of this installation.
CREATE TABLE push_key (
    id     INTEGER PRIMARY KEY CHECK (id = 1),
    secret BLOB NOT NULL
) STRICT;
