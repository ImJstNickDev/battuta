//! Official tests and leaderboards. `docs/architecture.md` tells the rules.

mod boards;
mod paper;
#[cfg(test)]
mod tests;

use std::collections::HashSet;

use axum::{
    Json, Router,
    extract::{Path, State},
    routing::{get, post},
};
use rusqlite::{Connection, OptionalExtension as _, Row, Transaction};
use uuid::Uuid;

pub use boards::Streaks;

use self::paper::{FASTEST, Shelf};
use crate::{
    app::{App, Body, in_turn, now, random, read_in_turn},
    content,
    engine::{
        check::{Checked, check as retype},
        params::PARAMS,
        replay::replay,
        typing::{Glue, Manner},
    },
    error::Answer,
    guard::Signed,
    sync::{Log, check, store},
    wire::{ErrorCode, ExamPaper, ExamRecord, ExamRequest, RunRecord},
};

/// How long a text waits for its run.
const VALID: i64 = 10 * 60 * 1000;
/// The clocks of two computers do not run at the same speed.
const DRIFT: i64 = 5000;
/// Texts in which to look for sentences already typed: about a year of practice.
const MEMORY: u32 = 3000;
/// How long they can be, all together. A few runs of the longest kind would keep everybody waiting.
const MEMORY_BYTES: usize = 2 << 20;
/// Texts never handed in that are remembered, so that nobody finds the same one again.
const UNUSED: u32 = 20;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/exams", post(give))
        .route("/exams/{id}", post(take))
        .route("/boards", get(boards::read))
}

async fn give(
    State(app): State<App>,
    signed: Signed,
    Body(wanted): Body<ExamRequest>,
) -> Answer<Json<ExamPaper>> {
    let user = signed.id;
    let seconds = PARAMS.exam.seconds;
    let ExamRequest {
        language, layout, ..
    } = wanted;
    let seed = u64::from_le_bytes(random());
    // It reads a year of texts.
    let (language, layout, lines) = read_in_turn(&app, user, move |connection| {
        let shelf = shelf(connection, user, &language, &layout)?;
        let letters = usize::try_from(seconds * FASTEST).unwrap_or(usize::MAX);
        let lines = shelf.map(|shelf| shelf.text(letters, seed));
        Ok((language, layout, lines))
    })
    .await?;
    let lines = lines.ok_or(ErrorCode::BadRequest)?;
    let id = Uuid::now_v7().to_string();
    let given_at = now();
    let paper = ExamPaper {
        id,
        lines,
        seconds,
        expires_at: given_at + VALID,
    };
    let given = paper.clone();
    signed
        .write(&app, move |change| {
            // The one before is over, in whatever window it is open.
            change.execute(
                "UPDATE exam SET expires_at = min(expires_at, ?2) WHERE user = ?1 AND at IS NULL",
                (user, given_at),
            )?;
            change.execute(
                "INSERT INTO exam (id, user, language, layout, passage, lines, given_at, expires_at)
                 VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7)",
                (
                    given.id,
                    user,
                    language,
                    layout,
                    serde_json::json!(given.lines).to_string(),
                    given_at,
                    given.expires_at,
                ),
            )?;
            change.execute(
                "DELETE FROM exam WHERE id IN (
                     SELECT id FROM exam WHERE user = ?1 AND at IS NULL
                     ORDER BY given_at DESC LIMIT -1 OFFSET ?2
                 )",
                (user, UNUSED),
            )
        })
        .await?;
    Ok(Json(paper))
}

/// The sentences for this person, who remembers the ones typed lately.
fn shelf(
    connection: &Connection,
    user: i64,
    language: &str,
    layout: &str,
) -> rusqlite::Result<Option<Shelf>> {
    let hidden = connection
        .prepare("SELECT code FROM hidden WHERE language = ?1")?
        .query_map([language], |row| row.get(0))?
        .collect::<rusqlite::Result<HashSet<String>>>()?;
    let Some(mut shelf) = Shelf::new(language, layout, &hidden) else {
        return Ok(None);
    };
    // Of a text left halfway, only the part that was typed. Of one never handed in nobody knows.
    // The runs outside the tests have nothing of a reserve: if they were read, whoever says to have
    // typed all of it but a few sentences would choose their own text.
    let mut seen = connection.prepare(
        "SELECT * FROM (
             SELECT lines, run.typed, coalesce(exam.at, given_at)
             FROM exam LEFT JOIN run ON run.user = exam.user AND run.id = exam.run
             WHERE exam.user = ?1 AND exam.language = ?2 ORDER BY given_at DESC LIMIT ?3
         )
         UNION ALL
         SELECT * FROM (
             SELECT body -> 'lines', body ->> '$.score.typed', at
             FROM run WHERE user = ?1 AND language = ?2 AND ?4 ORDER BY seq DESC LIMIT ?3
         )",
    )?;
    let everywhere = content::kept(language).is_none();
    let mut rows = seen.query((user, language, MEMORY, everywhere))?;
    let mut read = 0;
    while let Some(row) = rows.next()? {
        let lines = row.get_ref(0)?.as_str()?;
        read += lines.len();
        if read > MEMORY_BYTES {
            break;
        }
        let lines = serde_json::from_str::<Vec<String>>(lines);
        let typed: Option<u32> = row.get(1)?;
        let typed = typed.and_then(|typed| usize::try_from(typed).ok());
        let text = lines.unwrap_or_default().join(" ");
        let end = text.char_indices().nth(typed.unwrap_or(usize::MAX));
        shelf.see(&text[..end.map_or(text.len(), |(end, _)| end)], row.get(2)?);
    }
    Ok(Some(shelf))
}

/// A text that was given, as the server remembers it.
struct Paper {
    language: String,
    layout: String,
    lines: String,
    given_at: i64,
    expires_at: i64,
    /// The run that was handed in, and how it was judged.
    done: Option<(String, ExamRecord)>,
}

fn paper(connection: &Connection, user: i64, id: &str) -> rusqlite::Result<Option<Paper>> {
    connection
        .query_row(
            "SELECT id, at, day, language, layout, speed, accuracy, passage, seq IS NOT NULL,
                 lines, given_at, expires_at, run
             FROM exam WHERE id = ?1 AND user = ?2",
            (id, user),
            |row| {
                let run: Option<String> = row.get(12)?;
                Ok(Paper {
                    language: row.get(3)?,
                    layout: row.get(4)?,
                    lines: row.get(9)?,
                    given_at: row.get(10)?,
                    expires_at: row.get(11)?,
                    done: match run {
                        Some(run) => Some((run, record(row)?)),
                        None => None,
                    },
                })
            },
        )
        .optional()
}

fn record(row: &Row<'_>) -> rusqlite::Result<ExamRecord> {
    Ok(ExamRecord {
        id: row.get(0)?,
        at: row.get(1)?,
        day: row.get(2)?,
        language: row.get(3)?,
        layout: row.get(4)?,
        speed: row.get(5)?,
        accuracy: row.get(6)?,
        passage: row.get(7)?,
        counts: row.get(8)?,
    })
}

/// Somebody hands in a test. Asking twice with the same run gives the same answer: the first one
/// may have been lost on the way.
async fn take(
    State(app): State<App>,
    signed: Signed,
    Path(id): Path<String>,
    Body(run): Body<RunRecord>,
) -> Answer<Json<ExamRecord>> {
    let (user, at) = (signed.id, now());
    let wanted = id.clone();
    let paper = app
        .db
        .read(move |connection| paper(connection, user, &wanted))
        .await?
        .ok_or(ErrorCode::NotFound)?;
    if let Some(record) = answered(&paper, &run.id, at)? {
        return Ok(Json(record));
    }
    let judged = in_turn(&app, user, move || judged(&id, &paper, run, at)).await?;
    let (record, run, log) = judged.ok_or(ErrorCode::Inconsistent)?;
    let record = signed
        .write(&app, move |change| file(change, user, record, run, log))
        .await??;
    Ok(Json(record))
}

/// What there is to say of a test without looking at its run: nothing, if it is still open.
fn answered(paper: &Paper, run: &str, now: i64) -> Result<Option<ExamRecord>, ErrorCode> {
    match &paper.done {
        Some((known, record)) if known == run => Ok(Some(record.clone())),
        None if now < paper.expires_at => Ok(None),
        _ => Err(ErrorCode::Expired),
    }
}

/// Types the test again. Nothing if it is not the one that was given, or no hand has typed it.
fn judged(
    id: &str,
    paper: &Paper,
    mut run: RunRecord,
    at: i64,
) -> Option<(ExamRecord, RunRecord, Log)> {
    let rules = &PARAMS.exam;
    let same = run.place == format!("exam:{id}")
        && run.language == paper.language
        && run.layout == paper.layout
        && serde_json::from_str(&paper.lines).is_ok_and(|lines: Vec<String>| lines == run.lines)
        && run.glue == " "
        && run.manner == "flow"
        // The season follows the day of the run: nobody types in the one before.
        && check::is_day_of(&run.day, at);
    let keys = same.then(|| check::run(&run, at)).flatten()??;
    let Checked {
        strokes,
        replay: all,
    } = retype(&run, &run.lines).ok()?;
    // Nobody can have typed for longer than they had the text.
    let last = strokes.last().map_or(0, |stroke| stroke.at / 10);
    if i64::try_from(last).unwrap_or(i64::MAX) > at - paper.given_at + DRIFT {
        return None;
    }
    // A slow browser stops a little late: what comes after the end was not in the test.
    let score =
        match strokes.partition_point(|stroke| stroke.at <= u64::from(rules.seconds) * 10_000) {
            end if end == strokes.len() => all.score,
            end => {
                replay(
                    &run.lines.join(" "),
                    Manner::Flow,
                    &strokes[..end],
                    Glue::Space,
                )
                .score
            }
        };
    run.keys = None;
    let record = ExamRecord {
        id: id.to_owned(),
        at,
        day: run.day.clone(),
        language: run.language.clone(),
        layout: run.layout.clone(),
        // Over the whole time: whoever stops while they are ahead gains nothing.
        speed: f64::from(score.kept) * 60.0 / f64::from(rules.seconds),
        accuracy: score.accuracy(),
        passage: false,
        counts: score.kept >= rules.letters && score.accuracy() >= rules.accuracy,
    };
    let log = Log {
        keys: Some(keys),
        worth: Some(all.score),
    };
    Some((record, run, log))
}

/// Stores a test and its run.
fn file(
    change: &Transaction<'_>,
    user: i64,
    mut record: ExamRecord,
    run: RunRecord,
    log: Log,
) -> rusqlite::Result<Result<ExamRecord, ErrorCode>> {
    // Another request may have been faster, with the same test or with a new text.
    let Some(paper) = paper(change, user, &record.id)? else {
        return Ok(Err(ErrorCode::NotFound));
    };
    match answered(&paper, &run.id, record.at) {
        Ok(None) => {}
        Ok(Some(record)) => return Ok(Ok(record)),
        Err(code) => return Ok(Err(code)),
    }
    // A run is stored once: with the id of another one, this would not be.
    let taken = change.query_row(
        "SELECT EXISTS (SELECT 1 FROM run WHERE user = ?1 AND id = ?2 AND place <> ?3)",
        (user, &run.id, &run.place),
        |row| row.get(0),
    )?;
    if taken {
        return Ok(Err(ErrorCode::Inconsistent));
    }
    if store::room(change, user)? <= 0 {
        return Ok(Err(ErrorCode::Full));
    }
    // Somebody has erased everything with a clock that runs ahead: see `bounds`.
    let (_, nothing) = store::bounds(change, user)?;
    record.at = record.at.max(nothing);
    record.passage = boards::is_passage(change, user, &record)?;
    // Without a place in the sync a test counts nowhere, in no browser.
    let seq = record
        .counts
        .then(|| store::tick(change, user))
        .transpose()?;
    change.execute(
        "UPDATE exam SET seq = ?2, at = ?3, day = ?4, season = ?5, speed = ?6, accuracy = ?7,
             passage = ?8, run = ?9
         WHERE id = ?1",
        (
            &record.id,
            seq,
            record.at,
            &record.day,
            boards::season_of(&record.day),
            record.speed,
            record.accuracy,
            record.passage,
            &run.id,
        ),
    )?;
    store::keep(change, user, run, log)?;
    Ok(Ok(record))
}
