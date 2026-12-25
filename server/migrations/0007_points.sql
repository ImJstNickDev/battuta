-- The runs stored before the server could type them again. `run_worth` comes from src/sync/mod.rs.
UPDATE run SET (points, typed, time) = (
    SELECT worth ->> 0, worth ->> 1, worth ->> 2
    FROM (SELECT run_worth(run.body, run.keys) AS worth)
)
WHERE points IS NULL AND keys IS NOT NULL;
