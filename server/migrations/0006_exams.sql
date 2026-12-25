-- With `points`, all that the leaderboards need to know of a run: nobody replays a key log for
-- them. Worked out by the server, and nothing for a run that no hand could have typed.
ALTER TABLE run ADD COLUMN typed INTEGER; -- letters met
ALTER TABLE run ADD COLUMN time INTEGER;  -- tenths of a millisecond

-- The days of a streak, and the points of a week.
CREATE INDEX run_judged ON run (user, day, points, time) WHERE points IS NOT NULL;
-- The runs that win a pause, or save a day.
CREATE INDEX run_special ON run (user) WHERE place GLOB 'hard:*' OR place GLOB 'repair:*';

-- What somebody has been given lately.
CREATE INDEX exam_given ON exam (user, given_at);
-- Everything that a rank needs, without reading the texts.
DROP INDEX exam_season;
CREATE INDEX exam_rank ON exam (season, language, user, layout, at, day, speed, accuracy, passage)
    WHERE seq IS NOT NULL;
