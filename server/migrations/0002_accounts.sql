-- Settings of this installation that came with accounts.
ALTER TABLE platform ADD COLUMN boards INTEGER NOT NULL DEFAULT 1 CHECK (boards IN (0, 1));
-- Language of the interface for whoever has not chosen one.
ALTER TABLE platform ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
-- Shortest password.
ALTER TABLE platform ADD COLUMN password INTEGER NOT NULL DEFAULT 15
    CHECK (password BETWEEN 8 AND 64);

CREATE TABLE user (
    id         INTEGER PRIMARY KEY,
    -- Random: what a passkey knows a person by.
    handle     BLOB NOT NULL UNIQUE CHECK (length(handle) = 16),
    name       TEXT NOT NULL,
    -- The name as it is compared, so that "Nico" and "nico" are the same person.
    folded     TEXT NOT NULL UNIQUE,
    role       TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'user')),
    suspended  INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0, 1)),
    created_at INTEGER NOT NULL, -- Unix time in milliseconds, like every "at"
    seen_day   TEXT,             -- a day is all that administrators see
    -- Moves forward at every fact stored, with the time: the cursor of the sync.
    clock      INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE UNIQUE INDEX one_owner ON user (role) WHERE role = 'owner';

CREATE TABLE password (
    user       INTEGER PRIMARY KEY REFERENCES user ON DELETE CASCADE,
    hash       TEXT NOT NULL, -- argon2id, in PHC format
    changed_at INTEGER NOT NULL
) STRICT;

CREATE TABLE passkey (
    id         BLOB PRIMARY KEY,
    user       INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    name       TEXT NOT NULL,
    credential TEXT NOT NULL, -- JSON of the library
    created_at INTEGER NOT NULL,
    used_at    INTEGER
) STRICT, WITHOUT ROWID;
CREATE INDEX passkey_user ON passkey (user);

-- Only the hash of the cookie is here: a stolen backup signs nobody in.
CREATE TABLE session (
    hash       BLOB PRIMARY KEY CHECK (length(hash) = 32),
    user       INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    device     TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    seen_at    INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX session_user ON session (user);

-- First start, invites and reset links. Only the hash of the secret is here.
CREATE TABLE token (
    id         INTEGER PRIMARY KEY,
    hash       BLOB NOT NULL UNIQUE CHECK (length(hash) = 32),
    kind       TEXT NOT NULL CHECK (kind IN ('setup', 'invite', 'reset')),
    role       TEXT CHECK (role IN ('admin', 'user')),               -- of who joins
    user       INTEGER REFERENCES user ON DELETE CASCADE,            -- whose password
    note       TEXT NOT NULL DEFAULT '',
    uses       INTEGER NOT NULL DEFAULT 0,
    max_uses   INTEGER NOT NULL,          -- 9223372036854775807 means no limit
    created_by INTEGER REFERENCES user ON DELETE SET NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER
) STRICT;

-- Who joined with which invite.
CREATE TABLE joined (
    user  INTEGER PRIMARY KEY REFERENCES user ON DELETE CASCADE,
    token INTEGER NOT NULL REFERENCES token ON DELETE CASCADE
) STRICT;

-- What administrators did. The names stay when the people leave.
CREATE TABLE audit (
    id      INTEGER PRIMARY KEY,
    at      INTEGER NOT NULL,
    actor   TEXT NOT NULL,
    action  TEXT NOT NULL,
    subject TEXT NOT NULL
) STRICT;

-- Sentences that the administrators do not want to see.
CREATE TABLE hidden (
    language TEXT NOT NULL,
    code     TEXT NOT NULL,
    PRIMARY KEY (language, code)
) STRICT, WITHOUT ROWID;
