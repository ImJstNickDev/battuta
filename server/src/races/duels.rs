//! Challenges at a distance: two people type the same text, each in their own time.

use axum::{
    Json,
    extract::{Path, State},
};
use rusqlite::{Connection, OptionalExtension as _, Row};

use super::{
    judge::{judge, judge_on},
    letters,
};
use crate::{
    accounts::names,
    app::{App, Body, in_turn, now},
    content,
    db::{Db, DbError},
    error::Answer,
    guard::Signed,
    person::person,
    sync::store::bounds,
    wire::{Duel, DuelRequest, DuelRow, ErrorCode, RunRecord},
};

/// Milliseconds after which a challenge goes away, answered or not.
const LASTS: i64 = 60 * 24 * 60 * 60 * 1000;
/// Letters: a shorter text says nothing about speed, a longer one is a book.
const TEXT: std::ops::RangeInclusive<usize> = 40..=5000;
/// Challenges of one person that wait for an answer, and those that wait for the same person.
const OPEN: u32 = 50;
const OPEN_FOR_ONE: u32 = 5;
/// Challenges of one person that have not gone away yet, answered ones too: each has a text.
const MOST: u32 = 500;
const LIST: u32 = 200;

/// Milliseconds between two looks of the page at a ghost: `OFTEN` in web/src/pages/rivals/Duel.svelte.
const LOOK: u32 = 250;

const COLUMNS: &str = "code, at, language, maker, rival, speed, answer";

pub async fn list(State(app): State<App>, signed: Signed) -> Answer<Json<Vec<DuelRow>>> {
    let me = signed.id;
    let rows = app
        .db
        .read(move |connection| {
            let mut duels = connection.prepare_cached(&format!(
                "SELECT {COLUMNS} FROM duel WHERE (maker = ?1 OR rival = ?1) AND at > ?2
                 ORDER BY at DESC LIMIT {LIST}"
            ))?;
            duels
                .query_and_then((me, now() - LASTS), |row| {
                    Known::read(row)?.row(connection, me)
                })?
                .collect()
        })
        .await?;
    Ok(Json(rows))
}

pub async fn make(
    State(app): State<App>,
    signed: Signed,
    Body(request): Body<DuelRequest>,
) -> Answer<Json<DuelRow>> {
    let to = request.to.as_deref().map(names::fold);
    let run = request.run;
    // A text that somebody brought is seen by nobody else.
    if run.place.starts_with("text:") {
        return Err(ErrorCode::BadRequest.into());
    }
    let language = run.language.clone();
    // The page of the other would look for its keyboard and its words.
    content::sentences(&language).ok_or(ErrorCode::BadRequest)?;
    let typed_at = run.at;
    let judged = in_turn(&app, signed.id, move || judge(&run, now())).await??;
    if !TEXT.contains(&judged.ghost.len()) {
        return Err(ErrorCode::BadRequest.into());
    }
    let (me, speed) = (signed.id, judged.score.speed());
    let lines = serde_json::to_string(&judged.lines).expect("text is JSON");
    let ghost = blurred(&judged.ghost);
    let ghost = serde_json::to_string(&ghost).expect("numbers are JSON");
    let row = signed
        .write(&app, move |change| {
            let at = now();
            let open = |rival: Option<i64>| -> rusqlite::Result<u32> {
                change.query_row(
                    "SELECT count(*) FROM duel
                     WHERE maker = ?1 AND answer IS NULL AND at > ?2 AND (?3 IS NULL OR rival = ?3)",
                    (me, at - LASTS, rival),
                    |row| row.get(0),
                )
            };
            let all: u32 = change.query_row(
                "SELECT count(*) FROM duel WHERE maker = ?1",
                [me],
                |row| row.get(0),
            )?;
            // Before the name: or whoever has no challenges left could go on asking who is here.
            if all >= MOST || open(None)? >= OPEN {
                return Ok(Err(ErrorCode::Full));
            }
            let rival = match to {
                None => None,
                // Nobody learns who is here, nor who wants to be left alone.
                Some(name) => match rival(change, &name)? {
                    None => return Ok(Err(ErrorCode::NotFound)),
                    Some(rival) if rival == me => return Ok(Err(ErrorCode::BadRequest)),
                    rival => rival,
                },
            };
            if rival.is_some() && open(rival)? >= OPEN_FOR_ONE {
                return Ok(Err(ErrorCode::Full));
            }
            // Another device may have erased the times, and this one does not know yet.
            let (no_keys, nothing) = bounds(change, me)?;
            if typed_at < no_keys.max(nothing) {
                return Ok(Err(ErrorCode::BadRequest));
            }
            let known = Known {
                code: letters::<10>(),
                at,
                language,
                maker: me,
                rival,
                speed,
                answer: None,
            };
            change.execute(
                "INSERT INTO duel (code, at, language, maker, rival, lines, ghost, speed, typed_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                (
                    &known.code,
                    known.at,
                    &known.language,
                    known.maker,
                    known.rival,
                    &lines,
                    &ghost,
                    known.speed,
                    typed_at,
                ),
            )?;
            known.row(change, me).map(Ok)
        })
        .await??;
    Ok(Json(row))
}

pub async fn read(
    State(app): State<App>,
    signed: Signed,
    Path(code): Path<String>,
) -> Answer<Json<Duel>> {
    let me = signed.id;
    let duel = app
        .db
        .read(move |connection| {
            let Some(known) = Known::find(connection, &code, me)? else {
                return Ok(None);
            };
            let (lines, ghost) = text(connection, &code)?;
            Ok(Some(Duel {
                row: known.row(connection, me)?,
                lines,
                ghost,
            }))
        })
        .await?
        .ok_or(ErrorCode::NotFound)?;
    Ok(Json(duel))
}

pub async fn answer(
    State(app): State<App>,
    signed: Signed,
    Path(code): Path<String>,
    Body(run): Body<RunRecord>,
) -> Answer<Json<DuelRow>> {
    let me = signed.id;
    let asked = code.clone();
    let lines = app
        .db
        .read(move |connection| {
            let Some(known) = Known::find(connection, &asked, me)? else {
                return Ok(Err(ErrorCode::NotFound));
            };
            if known.maker == me {
                return Ok(Err(ErrorCode::Forbidden));
            }
            text(connection, &asked).map(|(lines, _)| Ok(lines))
        })
        .await??;
    let judged = in_turn(&app, me, move || judge_on(&lines, &run, now())).await??;
    let row = signed
        .write(&app, move |change| {
            // Somebody else may have been faster, meanwhile.
            let Some(mut known) = Known::find(change, &code, me)? else {
                return Ok(Err(ErrorCode::NotFound));
            };
            // The first answer counts. Sent twice, because the network was gone before it was
            // confirmed, it gets the same reply.
            if known.answer.is_none() {
                known.rival = Some(me);
                known.answer = Some(judged.score.speed());
                change.execute(
                    "UPDATE duel SET rival = ?1, answer = ?2 WHERE code = ?3",
                    (known.rival, known.answer, &code),
                )?;
            }
            known.row(change, me).map(Ok)
        })
        .await??;
    Ok(Json(row))
}

/// Erases what nobody can see any more.
pub async fn forget_old(db: &Db) -> Result<(), DbError> {
    db.write(|change| change.execute("DELETE FROM duel WHERE at <= ?1", [now() - LASTS]))
        .await
        .map(drop)
}

/// Who has this name and can be challenged.
fn rival(connection: &Connection, folded: &str) -> rusqlite::Result<Option<i64>> {
    connection
        .query_row(
            "SELECT id FROM user WHERE folded = ?1 AND suspended = 0 AND NOT EXISTS
                 (SELECT 1 FROM setting WHERE user = id AND key = 'duels' AND value = 'false')",
            [folded],
            |row| row.get(0),
        )
        .optional()
}

/// In milliseconds, and no finer than the page looks: the exact time of every key would tell the other
/// person how somebody types. The last one stays as it is, because the speed comes from it.
fn blurred(ghost: &[u32]) -> Vec<u32> {
    let last = ghost.last().map_or(0, |at| at / 10);
    ghost
        .iter()
        .map(|at| (at / 10).next_multiple_of(LOOK).min(last))
        .collect()
}

/// The lines, and when the ghost reached every letter.
fn text(connection: &Connection, code: &str) -> rusqlite::Result<(Vec<String>, Vec<u32>)> {
    connection.query_row(
        "SELECT lines, ghost FROM duel WHERE code = ?1",
        [code],
        |row| Ok((json(row, 0)?, json(row, 1)?)),
    )
}

fn json<T: serde::de::DeserializeOwned>(row: &Row<'_>, index: usize) -> rusqlite::Result<T> {
    serde_json::from_str(row.get_ref(index)?.as_str()?).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(index, rusqlite::types::Type::Text, error.into())
    })
}

/// A challenge as the database has it, without its text.
struct Known {
    code: String,
    at: i64,
    language: String,
    maker: i64,
    rival: Option<i64>,
    speed: f64,
    answer: Option<f64>,
}

impl Known {
    fn read(row: &Row<'_>) -> rusqlite::Result<Self> {
        Ok(Self {
            code: row.get(0)?,
            at: row.get(1)?,
            language: row.get(2)?,
            maker: row.get(3)?,
            rival: row.get(4)?,
            speed: row.get(5)?,
            answer: row.get(6)?,
        })
    }

    /// Only for the two people of it, or for anybody while it waits for whoever has the link.
    fn find(connection: &Connection, code: &str, me: i64) -> rusqlite::Result<Option<Self>> {
        connection
            .query_row(
                &format!(
                    "SELECT {COLUMNS} FROM duel
                     WHERE code = ?1 AND at > ?2 AND (rival IS NULL OR rival = ?3 OR maker = ?3)"
                ),
                (code, now() - LASTS, me),
                Self::read,
            )
            .optional()
    }

    fn row(self, connection: &Connection, me: i64) -> rusqlite::Result<DuelRow> {
        Ok(DuelRow {
            from: person(connection, self.maker)?,
            to: self
                .rival
                .map(|rival| person(connection, rival))
                .transpose()?,
            mine: self.maker == me,
            code: self.code,
            at: self.at,
            language: self.language,
            speeds: self.answer.map(|answer| (self.speed, answer)),
        })
    }
}
