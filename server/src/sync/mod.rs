//! Takes in what people typed, and gives back what a browser does not have yet.
//! `docs/architecture.md` explains the protocol.

pub mod check;
mod export;
mod mark;
pub mod store;
#[cfg(test)]
mod tests;

use std::time::{Duration, Instant};

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, State, rejection::BytesRejection},
    http::{HeaderMap, StatusCode, header},
    routing::{get, post},
};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use miniz_oxide::inflate::decompress_to_vec_zlib_with_limit;
use rusqlite::{OptionalExtension as _, Row, Transaction, types::Type};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::value::RawValue;

use crate::{
    app::{App, now},
    engine::{
        check::{check as retype, judge},
        replay::Score,
    },
    error::{Answer, ApiError},
    guard::Signed,
    wire::{
        ErrorCode, EventRecord, ExamRecord, RunKeys, RunRecord, SettingRecord, SyncReply,
        SyncRequest,
    },
};

pub use mark::mark;

const BODY: usize = 8 << 20;
/// Facts in one request.
const FACTS: usize = 1000;
/// How long the runs of one request are typed again. Those of an honest browser take a fraction of
/// a second. With logs made to be slow, a request could keep a processor busy for minutes: what
/// comes after this time is worth nothing.
const PATIENCE: Duration = Duration::from_secs(5);
/// Facts in one answer, and about how many bytes. The tests have to turn pages too.
const PAGE: u32 = if cfg!(test) { 7 } else { 500 };
const PAGE_BYTES: usize = 1 << 20;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/sync", post(sync).layer(DefaultBodyLimit::max(BODY)))
        .route("/runs/{id}/keys", get(keys))
        .route("/export", get(export::export))
}

async fn sync(
    State(app): State<App>,
    signed: Signed,
    headers: HeaderMap,
    body: Result<Bytes, BytesRejection>,
) -> Answer<Json<SyncReply>> {
    let body = body.map_err(|rejection| match rejection.status() {
        StatusCode::PAYLOAD_TOO_LARGE => ErrorCode::TooLarge,
        _ => ErrorCode::BadRequest,
    })?;
    // A task of its own: when the browser leaves, what it erased has to go all the same.
    tokio::spawn(async move {
        let at = now();
        let mut batch =
            tokio::task::spawn_blocking(move || match headers.get(header::CONTENT_ENCODING) {
                None => Batch::read(&body, at),
                Some(kind) if kind == "deflate" => {
                    let body = decompress_to_vec_zlib_with_limit(&body, BODY)
                        .map_err(|_| ErrorCode::BadRequest)?;
                    Batch::read(&body, at)
                }
                Some(_) => Err(ErrorCode::BadRequest),
            })
            .await
            .map_err(|error| ApiError::Internal(error.to_string()))??;
        if batch.request.user != signed.id {
            return Err(ErrorCode::Unauthorized.into());
        }
        let (reply, erased) = app
            .db
            .write(move |change| {
                let erased = store::store(change, signed.id, &mut batch, at)?;
                Ok((answer(change, signed.id, batch)?, erased))
            })
            .await?;
        if erased {
            app.db.forget_deleted().await?;
        }
        Ok(Json(reply))
    })
    .await
    .map_err(|error| ApiError::Internal(error.to_string()))?
}

/// `SyncRequest` with its facts still closed, so that a broken one does not spoil the others.
#[derive(Deserialize)]
struct Closed<'a> {
    user: i64,
    cursor: i64,
    count: u32,
    digest: u32,
    #[serde(borrow)]
    runs: Vec<&'a RawValue>,
    #[serde(borrow)]
    events: Vec<&'a RawValue>,
    #[serde(borrow)]
    settings: Vec<&'a RawValue>,
}

/// The key log of a run, and what it is worth once it is typed again: nothing if no hand could
/// have typed it.
#[derive(Default)]
pub struct Log {
    pub keys: Option<Vec<u8>>,
    pub worth: Option<Score>,
}

/// What passed the checks.
struct Batch {
    /// Its runs have lost their `keys`: they are in `logs`, one for each run.
    request: SyncRequest,
    logs: Vec<Log>,
    refused: Vec<String>,
}

impl Batch {
    fn read(body: &[u8], now: i64) -> Result<Self, ErrorCode> {
        let closed: Closed<'_> = serde_json::from_slice(body).map_err(|_| ErrorCode::BadRequest)?;
        if closed.runs.len() + closed.events.len() + closed.settings.len() > FACTS {
            return Err(ErrorCode::TooLarge);
        }
        let mut refused = Vec::new();
        let start = Instant::now();
        let (runs, logs) = sift(&closed.runs, &mut refused, |mut run: RunRecord| {
            let keys = check::run(&run, now)?;
            let worth = (start.elapsed() < PATIENCE)
                .then(|| retype(&run, &run.lines).ok())
                .flatten()
                .map(|checked| checked.replay.score);
            run.keys = None;
            Some((run, Log { keys, worth }))
        })
        .into_iter()
        .unzip();
        let events = sift(&closed.events, &mut refused, |event| {
            check::event(&event, now).then_some(event)
        });
        let settings = sift(&closed.settings, &mut refused, |setting| {
            check::setting(&setting).then_some(setting)
        });
        Ok(Self {
            request: SyncRequest {
                user: closed.user,
                cursor: closed.cursor.max(0),
                count: closed.count,
                digest: closed.digest,
                runs,
                events,
                settings,
            },
            logs,
            refused,
        })
    }
}

/// Opens facts and keeps the ones that are `fit`. Of the others it notes the name.
fn sift<T: DeserializeOwned, U>(
    closed: &[&RawValue],
    refused: &mut Vec<String>,
    fit: impl Fn(T) -> Option<U>,
) -> Vec<U> {
    #[derive(Deserialize)]
    struct Named {
        id: Option<String>,
        key: Option<String>,
    }
    let name = |fact: &RawValue| {
        let Named { id, key } = serde_json::from_str(fact.get()).ok()?;
        id.or(key)
    };
    let mut kept = Vec::with_capacity(closed.len());
    for fact in closed {
        match serde_json::from_str(fact.get()).ok().and_then(&fit) {
            Some(fact) => kept.push(fact),
            None => refused.extend(name(fact)),
        }
    }
    kept
}

/// The part of a run that the database keeps as JSON.
#[derive(Serialize, Deserialize)]
struct RunBody {
    lines: Vec<String>,
    glue: String,
    manner: String,
    score: serde_json::Value,
    grain: f64,
}

/// Points, letters and time of a run that the database already has, for `0007_points.sql`.
pub fn worth(body: &str, keys: &[u8]) -> Option<String> {
    let body: RunBody = serde_json::from_str(body).ok()?;
    let checked = judge(&body.lines, &body.glue, &body.manner, &body.score, keys).ok()?;
    let Score {
        right, typed, time, ..
    } = checked.replay.score;
    Some(format!("[{right},{typed},{time}]"))
}

fn json<T: Serialize>(value: &T) -> rusqlite::Result<String> {
    serde_json::to_string(value)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(error.into()))
}

fn from_json<T: DeserializeOwned>(row: &Row<'_>, column: usize) -> rusqlite::Result<T> {
    serde_json::from_str(row.get_ref(column)?.as_str()?).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(column, Type::Text, error.into())
    })
}

/// Everything after a cursor, in order. Every part has an index on `seq`: the database merges
/// them as it goes, and stops when nobody asks for more.
const AFTER: &str = "
    SELECT seq, 'run' AS part, id, at, day, place, language, layout, body,
        NULL AS speed, NULL AS accuracy, NULL AS passage
    FROM run WHERE user = ?1 AND seq > ?2
    UNION ALL
    SELECT seq, 'event', id, at, day, kind, NULL, NULL, data, NULL, NULL, NULL
    FROM event WHERE user = ?1 AND seq > ?2
    UNION ALL
    SELECT seq, 'setting', key, at, NULL, NULL, NULL, NULL, value, NULL, NULL, NULL
    FROM setting WHERE user = ?1 AND seq > ?2
    UNION ALL
    SELECT seq, 'exam', id, at, day, NULL, language, layout, NULL, speed, accuracy, passage
    FROM exam WHERE user = ?1 AND seq > ?2
    ORDER BY seq";

fn answer(change: &Transaction<'_>, user: i64, batch: Batch) -> rusqlite::Result<SyncReply> {
    let SyncRequest {
        cursor,
        count,
        digest,
        ..
    } = batch.request;
    let empty = |cursor, again, refused| SyncReply {
        cursor,
        runs: Vec::new(),
        events: Vec::new(),
        settings: Vec::new(),
        exams: Vec::new(),
        more: false,
        again,
        refused,
    };
    let mut reply = empty(cursor, false, batch.refused);
    let (clock, mut runs, mut sum, given): (i64, u32, u32, bool) = change
        .prepare_cached(
            "SELECT clock, runs, digest, ?2 IN (0, clock)
                 OR EXISTS (SELECT 1 FROM run WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM event WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM setting WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM exam WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM moved WHERE user = ?1 AND seq = ?2)
             FROM user WHERE id = ?1",
        )?
        .query_row((user, cursor), |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
        })?;
    if !given {
        return Ok(empty(0, true, reply.refused));
    }
    let (mut facts, mut bytes) = (0, 0);
    let mut statement = change.prepare_cached(AFTER)?;
    let mut rows = statement.query((user, cursor))?;
    while let Some(row) = rows.next()? {
        if facts == PAGE || bytes >= PAGE_BYTES {
            reply.more = true;
            break;
        }
        facts += 1;
        bytes += row.get_ref("body")?.as_str_or_null()?.map_or(0, str::len);
        reply.cursor = row.get("seq")?;
        match row.get_ref("part")?.as_str()? {
            "run" => {
                let run = run_record(row)?;
                runs -= 1;
                sum = sum.wrapping_sub(mark(&run.id));
                reply.runs.push(run);
            }
            "event" => reply.events.push(event_record(row)?),
            "setting" => reply.settings.push(SettingRecord {
                key: row.get("id")?,
                value: from_json(row, 8)?,
                at: row.get("at")?,
            }),
            _ => reply.exams.push(ExamRecord {
                id: row.get("id")?,
                at: row.get("at")?,
                day: row.get("day")?,
                language: row.get("language")?,
                layout: row.get("layout")?,
                speed: row.get("speed")?,
                accuracy: row.get("accuracy")?,
                passage: row.get("passage")?,
                counts: true,
            }),
        }
    }
    if !reply.more {
        reply.cursor = clock;
    }
    // What is left are the runs up to the cursor: the browser has to have the same. It cannot yet
    // when a reset is on its way, and with more pages to come nobody has counted them.
    let settled = !reply.more && reply.events.iter().all(|event| event.kind != "reset");
    if cursor > 0 && settled && (runs, sum) != (count, digest) {
        return Ok(empty(0, true, reply.refused));
    }
    Ok(reply)
}

fn run_record(row: &Row<'_>) -> rusqlite::Result<RunRecord> {
    let RunBody {
        lines,
        glue,
        manner,
        score,
        grain,
    } = from_json(row, 8)?;
    Ok(RunRecord {
        id: row.get("id")?,
        at: row.get("at")?,
        day: row.get("day")?,
        place: row.get("place")?,
        language: row.get("language")?,
        layout: row.get("layout")?,
        lines,
        glue,
        manner,
        score,
        grain,
        keys: None,
    })
}

fn event_record(row: &Row<'_>) -> rusqlite::Result<EventRecord> {
    Ok(EventRecord {
        id: row.get("id")?,
        at: row.get("at")?,
        day: row.get("day")?,
        kind: row.get("place")?,
        data: from_json(row, 8)?,
    })
}

/// The key log of a run made on another device.
async fn keys(
    State(app): State<App>,
    signed: Signed,
    Path(id): Path<String>,
) -> Answer<Json<RunKeys>> {
    let keys = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    "SELECT keys FROM run WHERE user = ?1 AND id = ?2",
                    (signed.id, id),
                    |row| row.get::<_, Option<Vec<u8>>>(0),
                )
                .optional()
        })
        .await?
        .ok_or(ErrorCode::NotFound)?;
    Ok(Json(RunKeys {
        keys: keys.map(|keys| STANDARD.encode(keys)),
    }))
}
