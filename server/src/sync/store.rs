//! Puts what a browser sent into the database, in the transaction of its request.

use rusqlite::{OptionalExtension as _, Transaction};

use super::{Batch, Log, RunBody, json};
use crate::{
    app::now,
    engine::calendar::Day,
    wire::{EventRecord, RunRecord, SettingRecord},
};

/// Different settings of one person.
const SETTINGS: i64 = 500;
/// Texts of one's own that one person keeps.
pub(super) const TEXTS: i64 = 20;
/// Bytes that the facts of one person can take: about twelve years, at an hour a day. More than
/// that, and one person fills the disk of everybody.
pub(super) const ROOM: i64 = 500_000_000;
/// And more, for what erases.
pub(super) const MARGIN: i64 = ROOM / 10;

/// Stores what is new. True when something has to disappear from the disk too: also when it was
/// erased before, because the first request may still be waiting for that.
pub(super) fn store(
    change: &Transaction<'_>,
    user: i64,
    batch: &mut Batch,
    now: i64,
) -> rusqlite::Result<bool> {
    let clock = change.query_row("SELECT clock FROM user WHERE id = ?1", [user], |row| {
        row.get(0)
    })?;
    let mut writer = Writer {
        change,
        user,
        now,
        clock,
    };
    // First what erases: it holds for the facts that come with it as well.
    let (limits, events): (Vec<_>, Vec<_>) = std::mem::take(&mut batch.request.events)
        .into_iter()
        .zip(std::mem::take(&mut batch.texts))
        .partition(|(event, _)| matches!(event.kind.as_str(), "erase" | "reset"));
    let has_margin = room(change, user)? > -MARGIN;
    let (mut no_keys, mut nothing) = (None, None);
    for (limit, _) in &limits {
        if !has_margin {
            if !writer.has("event", &limit.id)? {
                batch.refused.push(limit.id.clone());
            }
        } else if writer.event(limit)? {
            let last = match limit.kind.as_str() {
                "erase" => &mut no_keys,
                _ => &mut nothing,
            };
            *last = limit.data["before"].as_i64().max(*last);
        }
    }
    // Only the last of each: the others are in it, and each reads every run of the person.
    if let Some(before) = no_keys {
        writer.erase_keys(before)?;
    }
    if let Some(before) = nothing {
        writer.reset(before)?;
    }
    let (no_keys, nothing) = bounds(change, user)?;
    let left = room(change, user)?;
    let mut dropped = false;
    let stays = |event: &EventRecord| event.at >= nothing || event.kind == "drop";
    for (event, text) in events.iter().filter(|(event, _)| stays(event)) {
        if event.kind == "text"
            && let Some(text) = event.data["id"].as_str()
            && writer.is_dropped(text)?
        {
            continue;
        }
        if left <= if event.kind == "drop" { -MARGIN } else { 0 } {
            if !writer.has("event", &event.id)? {
                batch.refused.push(event.id.clone());
            }
            continue;
        }
        if let Some(text) = text
            && !writer.text(event, text)?
        {
            batch.refused.push(event.id.clone());
            continue;
        }
        if writer.event(event)? && event.kind == "drop" {
            writer.drop_text(event)?;
            dropped = true;
        }
    }
    if dropped {
        writer.empty_runs()?;
    }
    let runs = std::mem::take(&mut batch.request.runs).into_iter();
    for (mut run, mut log) in runs.zip(std::mem::take(&mut batch.logs)) {
        if run.at < nothing {
            continue;
        }
        if left <= 0 {
            if !writer.has("run", &run.id)? {
                batch.refused.push(run.id);
            }
            continue;
        }
        let own = run.place.strip_prefix("text:");
        if let Some(text) = own.and_then(|place| place.split('.').next())
            && writer.is_dropped(text)?
        {
            run.lines.clear();
            log.keys = None;
        }
        log.keys = log.keys.filter(|_| run.at >= no_keys);
        writer.run(run, log)?;
    }
    for setting in &batch.request.settings {
        if left <= 0 || !writer.setting(setting, batch.request.cursor)? {
            batch.refused.push(setting.key.clone());
        }
    }
    change.execute(
        "UPDATE user SET clock = ?2, seen_day = ?1
         WHERE id = ?3 AND (clock != ?2 OR seen_day IS NOT ?1)",
        (Day::of(now).to_string(), writer.clock, user),
    )?;
    Ok(!limits.is_empty() || events.iter().any(|(event, _)| event.kind == "drop"))
}

/// The times before which a person has no key logs, and nothing at all.
///
/// They can be hours ahead, if the clock of a browser is. A fact that is born on the server has to
/// be at least as late as the second one, or the browsers drop it when they see it.
pub fn bounds(change: &Transaction<'_>, user: i64) -> rusqlite::Result<(i64, i64)> {
    change
        .prepare_cached(
            "SELECT
                 (SELECT coalesce(max(data ->> 'before'), 0) FROM event
                  WHERE user = ?1 AND kind = 'erase'),
                 (SELECT coalesce(max(data ->> 'before'), 0) FROM event
                  WHERE user = ?1 AND kind = 'reset')",
        )?
        .query_row([user], |row| Ok((row.get(0)?, row.get(1)?)))
}

/// Bytes that a person can still fill: less than nothing when there are too many.
pub fn room(change: &Transaction<'_>, user: i64) -> rusqlite::Result<i64> {
    change
        .prepare_cached("SELECT ?2 - bytes FROM user WHERE id = ?1")?
        .query_row([user, ROOM], |row| row.get(0))
}

/// The next value of the clock of a person, for a fact that is born on the server. It follows the
/// time, or after a restored backup the values that browsers know already would come again.
pub fn tick(change: &Transaction<'_>, user: i64) -> rusqlite::Result<i64> {
    change.query_row(
        "UPDATE user SET clock = max(clock + 1, ?2) WHERE id = ?1 RETURNING clock",
        [user, now()],
        |row| row.get(0),
    )
}

/// Stores the run of an official test, by the same rules as one that comes with a sync.
pub fn keep(
    change: &Transaction<'_>,
    user: i64,
    run: RunRecord,
    mut log: Log,
) -> rusqlite::Result<()> {
    let (no_keys, nothing) = bounds(change, user)?;
    if run.at < nothing {
        return Ok(());
    }
    log.keys = log.keys.filter(|_| run.at >= no_keys);
    let clock = change.query_row("SELECT clock FROM user WHERE id = ?1", [user], |row| {
        row.get(0)
    })?;
    let mut writer = Writer {
        change,
        user,
        now: now(),
        clock,
    };
    writer.run(run, log)?;
    change.execute(
        "UPDATE user SET clock = ?2 WHERE id = ?1",
        [user, writer.clock],
    )?;
    Ok(())
}

/// Every fact takes a value of the clock of its person, later than the ones before.
struct Writer<'a> {
    change: &'a Transaction<'a>,
    user: i64,
    now: i64,
    clock: i64,
}

impl Writer<'_> {
    /// Like `tick`, for many facts at once.
    fn next(&self) -> i64 {
        self.now.max(self.clock + 1)
    }

    /// The fact has taken `next`.
    fn tick(&mut self, taken: bool) {
        if taken {
            self.clock = self.next();
        }
    }

    /// False when it was already there.
    fn event(&mut self, event: &EventRecord) -> rusqlite::Result<bool> {
        let new = self
            .change
            .prepare_cached(
                "INSERT INTO event (user, id, seq, at, day, kind, data)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (user, id) DO NOTHING",
            )?
            .execute((
                self.user,
                &event.id,
                self.next(),
                event.at,
                &event.day,
                &event.kind,
                event.data.to_string(),
            ))?
            == 1;
        self.tick(new);
        Ok(new)
    }

    /// Whether this fact is stored already.
    fn has(&self, table: &'static str, id: &str) -> rusqlite::Result<bool> {
        self.change
            .prepare_cached(&format!(
                "SELECT EXISTS (SELECT 1 FROM {table} WHERE user = ?1 AND id = ?2)"
            ))?
            .query_row((self.user, id), |row| row.get(0))
    }

    /// Does what an `erase` asks for.
    fn erase_keys(&self, before: i64) -> rusqlite::Result<()> {
        self.each(
            before,
            &[
                "UPDATE run SET keys = NULL WHERE user = ?1 AND at < ?2 AND keys IS NOT NULL",
                // A challenge has the times of its maker too. It goes on, with nobody to chase.
                "UPDATE duel SET ghost = '[]' WHERE maker = ?1 AND typed_at < ?2",
            ],
        )
    }

    /// Does what a `reset` asks for. What erases stays: it holds for what arrives later too.
    fn reset(&self, before: i64) -> rusqlite::Result<()> {
        self.each(
            before,
            &[
                "DELETE FROM run WHERE user = ?1 AND at < ?2",
                "DELETE FROM text WHERE user = ?1
                     AND id IN (SELECT id FROM event WHERE user = ?1 AND at < ?2)",
                "DELETE FROM event WHERE user = ?1 AND at < ?2
                     AND kind NOT IN ('erase', 'reset', 'drop')",
                "DELETE FROM exam WHERE user = ?1 AND coalesce(at, given_at) < ?2",
                "DELETE FROM duel WHERE (maker = ?1 AND typed_at < ?2) OR (rival = ?1 AND at < ?2)",
            ],
        )
    }

    fn each(&self, before: i64, changes: &[&str]) -> rusqlite::Result<()> {
        for change in changes {
            self.change.execute(change, [self.user, before])?;
        }
        Ok(())
    }

    /// Whether this text is gone already, from another device: nothing brings it back.
    fn is_dropped(&self, text: &str) -> rusqlite::Result<bool> {
        self.change
            .prepare_cached(
                "SELECT EXISTS (SELECT 1 FROM event
                 WHERE user = ?1 AND kind = 'drop' AND data ->> 'id' = ?2)",
            )?
            .query_row((self.user, text), |row| row.get(0))
    }

    /// Keeps the body of a text. False when there is no room for another one.
    fn text(&self, event: &EventRecord, text: &[u8]) -> rusqlite::Result<bool> {
        let kept = self
            .change
            .prepare_cached(
                "INSERT INTO text (user, id, body) SELECT ?1, ?2, ?3
                 WHERE (SELECT count(*) FROM text WHERE user = ?1 AND id != ?2) < ?4
                 ON CONFLICT (user, id) DO UPDATE SET body = excluded.body",
            )?
            .execute((self.user, &event.id, text, TEXTS))?;
        Ok(kept == 1)
    }

    /// Erases a text and its names. Their places are noted, or the browsers that have got as far
    /// as there would have to begin again.
    fn drop_text(&self, event: &EventRecord) -> rusqlite::Result<()> {
        for change in [
            // Left to itself, SQLite reads all the events of the person.
            "INSERT OR IGNORE INTO moved (user, seq)
             SELECT user, seq FROM event INDEXED BY event_named
             WHERE user = ?1 AND kind = 'text' AND data ->> 'id' = ?2",
            "DELETE FROM event INDEXED BY event_named
             WHERE user = ?1 AND kind = 'text' AND data ->> 'id' = ?2",
            "DELETE FROM text WHERE user = ?1 AND id = ?2",
        ] {
            self.change
                .execute(change, (self.user, event.data["id"].as_str()))?;
        }
        Ok(())
    }

    /// Takes the words of the texts that are gone from the runs that typed them: they are in the
    /// lines and in the keys. Once for all of them, because it reads every run of the person.
    fn empty_runs(&self) -> rusqlite::Result<()> {
        self.change.execute(
            "UPDATE run SET keys = NULL, body = json_set(body, '$.lines', json('[]'))
             WHERE user = ?1 AND place GLOB 'text:*' AND body ->> '$.lines' <> '[]'
                 AND EXISTS (SELECT 1 FROM event INDEXED BY event_named WHERE event.user = ?1
                     AND kind = 'drop' AND data ->> 'id' = substr(place, 6, 36))",
            [self.user],
        )?;
        Ok(())
    }

    fn run(&mut self, run: RunRecord, log: Log) -> rusqlite::Result<()> {
        let Log { keys, worth } = log;
        let points = worth.map(|score| score.right);
        let typed = worth.map(|score| score.typed);
        let time = worth.map(|score| score.time);
        let body = json(&RunBody {
            lines: run.lines,
            glue: run.glue,
            manner: run.manner,
            score: run.score,
            grain: run.grain,
        })?;
        let new = self
            .change
            .prepare_cached(
                "INSERT INTO run (user, id, seq, at, day, place, language, layout, body, keys,
                     points, typed, time)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
                 ON CONFLICT (user, id) DO NOTHING",
            )?
            .execute((
                self.user,
                &run.id,
                self.next(),
                run.at,
                run.day,
                run.place,
                run.language,
                run.layout,
                body,
                &keys,
                points,
                typed,
                time,
            ))?
            == 1;
        self.tick(new);
        if !new && keys.is_some() {
            // After a restored backup, a browser without the key log may have sent the run first.
            self.change
                .prepare_cached(
                    "UPDATE run SET keys = ?3, points = ?5, typed = ?6, time = ?7
                     WHERE user = ?1 AND id = ?2 AND keys IS NULL AND at = ?4",
                )?
                .execute((self.user, run.id, keys, run.at, points, typed, time))?;
        }
        Ok(())
    }

    /// The latest change wins. False when there is no room for a new setting.
    fn setting(&mut self, setting: &SettingRecord, cursor: i64) -> rusqlite::Result<bool> {
        let SettingRecord { key, value, at } = setting;
        let known: Option<(i64, i64)> = self
            .change
            .prepare_cached("SELECT at, seq FROM setting WHERE user = ?1 AND key = ?2")?
            .query_row((self.user, key), |row| Ok((row.get(0)?, row.get(1)?)))
            .optional()?;
        let at = match known {
            Some((known, seq)) if *at <= known => {
                // The browser thinks otherwise: it has to see again who won.
                if seq <= cursor {
                    self.tick(true);
                    self.change.execute(
                        "UPDATE setting SET seq = ?3 WHERE user = ?1 AND key = ?2",
                        (self.user, key, self.clock),
                    )?;
                }
                return Ok(true);
            }
            // Two changes in the same millisecond keep their order.
            Some((known, _)) => (*at).min(self.now.max(known + 1)),
            None => (*at).min(self.now),
        };
        let stored = self
            .change
            .prepare_cached(
                "INSERT INTO setting (user, key, seq, at, value)
                 SELECT ?1, ?2, ?3, ?4, ?5
                 WHERE ?6 OR (SELECT count(*) FROM setting WHERE user = ?1) < ?7
                 ON CONFLICT (user, key) DO UPDATE SET
                     seq = excluded.seq, at = excluded.at, value = excluded.value",
            )?
            .execute((
                self.user,
                key,
                self.next(),
                at,
                value.to_string(),
                known.is_some(),
                SETTINGS,
            ))?
            == 1;
        self.tick(stored);
        Ok(stored)
    }
}
