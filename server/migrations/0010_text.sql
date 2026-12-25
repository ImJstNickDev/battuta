-- The texts that people bring themselves, each under the id of the event that brought it. Apart from
-- the events, so that reading those stays quick.
CREATE TABLE text (
    user INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
    id   TEXT NOT NULL,
    body BLOB NOT NULL, -- raw deflate
    PRIMARY KEY (user, id)
) STRICT;
