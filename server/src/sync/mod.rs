//! Takes in what people typed, and gives back what a browser does not have yet.
//! `docs/architecture.md` explains the protocol.

pub mod check;
mod export;
mod mark;
pub mod store;
#[cfg(test)]
mod tests;

use std::{
    cell::Cell,
    fmt,
    time::{Duration, Instant},
};

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, FromRequest as _, Path, Request, State},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse as _, Response},
    routing::{get, post},
};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use miniz_oxide::{deflate::compress_to_vec_zlib, inflate::decompress_to_vec_zlib_with_limit};
use rusqlite::{OptionalExtension as _, Row, Transaction};
use serde::{
    Deserialize, Deserializer, Serialize,
    de::{DeserializeOwned, SeqAccess, Visitor},
};
use serde_json::value::RawValue;
use tokio::time::timeout;

use crate::{
    app::{App, now, to_the_end},
    db::from_json,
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
/// Bytes that the key logs of one request take once unpacked, all together. What comes after is
/// refused. Hands need less, because their logs shrink to a quarter and a body is 8 MB: but three
/// kilobytes can hold two megabytes, and a thousand of those are twenty seconds of work.
const LOGS: usize = 32 << 20;
/// How long a request waits for the ones before it.
const LINE: Duration = Duration::from_secs(3);
/// How long its body can take. A connection can also be gone without a word, and the next request
/// of the same person waits for it.
const ARRIVAL: Duration = Duration::from_secs(60);
/// Requests open at the same time, from everybody: each can take fifty megabytes for a moment.
pub const AT_ONCE: usize = 8;
/// Bytes of one fact before it is opened, with room for a text written as `\u00e8`. Opened, a list
/// of nothing takes twenty times its text.
const LONGEST_RUN: usize = 3 << 20;
const LONGEST_EVENT: usize = 32 << 10;
/// The body of a text of one's own, which is a string: opened, it takes no more than it took.
const LONGEST_BODY: usize = 3 << 20;
const LONGEST_SETTING: usize = 512 << 10;
/// Facts in one answer, and about how many bytes. The tests have to turn pages too.
const PAGE: u32 = if cfg!(test) { 7 } else { 2000 };
const PAGE_BYTES: usize = 1 << 20;
/// Bytes of an answer that are worth compressing.
const LONG: usize = 1 << 10;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/sync", post(sync).layer(DefaultBodyLimit::max(BODY)))
        .route("/runs/{id}/keys", get(keys))
        .route("/export", get(export::export))
}

async fn sync(State(app): State<App>, signed: Signed, request: Request) -> Answer<Response> {
    let squeeze = (request.headers().get(header::ACCEPT_ENCODING))
        .and_then(|kinds| kinds.to_str().ok())
        .is_some_and(|kinds| kinds.contains("deflate"));
    to_the_end(async move {
        let late = |_| ApiError::Wait(2);
        let encoding = request.headers().get(header::CONTENT_ENCODING).cloned();
        // The body is read when its turn comes: until then it takes no room here.
        let turn = app.turns.sync(signed.id).acquire_owned();
        let turn = timeout(LINE, turn).await.map_err(late)?;
        let body = timeout(ARRIVAL, Bytes::from_request(request, &app))
            .await
            .map_err(late)?
            .map_err(|rejection| match rejection.status() {
                StatusCode::PAYLOAD_TOO_LARGE => ErrorCode::TooLarge,
                _ => ErrorCode::BadRequest,
            })?;
        let heavy = app.turns.of(signed.id).acquire_owned();
        let heavy = timeout(LINE, heavy).await.map_err(late)?;
        let open = timeout(LINE, app.opening.acquire()).await.map_err(late)?;
        let at = now();
        let mut batch = tokio::task::spawn_blocking(move || match encoding {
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
        let user = signed.id;
        let (reply, erased) = signed
            .write(&app, move |change| {
                let erased = store::store(change, user, &mut batch, at)?;
                Ok((answer(change, user, batch)?, erased))
            })
            .await?;
        drop((open, heavy, turn));
        if erased {
            app.db.forget_deleted().await?;
        }
        written(&reply, squeeze)
    })
    .await
}

/// Years of runs reach a new computer in one go, and their texts are a tenth when compressed.
fn written(reply: &SyncReply, squeeze: bool) -> Answer<Response> {
    let json = serde_json::to_vec(reply).map_err(|error| ApiError::Internal(error.to_string()))?;
    let squeeze = squeeze && json.len() > LONG;
    let body = if squeeze {
        compress_to_vec_zlib(&json, 1)
    } else {
        json
    };
    let mut response = ([(header::CONTENT_TYPE, "application/json")], body).into_response();
    if squeeze {
        let deflate = HeaderValue::from_static("deflate");
        response
            .headers_mut()
            .insert(header::CONTENT_ENCODING, deflate);
    }
    Ok(response)
}

/// `SyncRequest` with its facts still closed, so that a broken one does not spoil the others.
#[derive(Deserialize)]
struct Closed<'a> {
    user: i64,
    cursor: i64,
    #[serde(default)]
    latest: Option<i64>,
    count: u32,
    digest: u32,
    #[serde(borrow, deserialize_with = "few")]
    runs: Vec<&'a RawValue>,
    #[serde(borrow, deserialize_with = "few")]
    events: Vec<&'a RawValue>,
    #[serde(borrow, deserialize_with = "few")]
    settings: Vec<&'a RawValue>,
}

/// A list of facts, or the beginning of one that is too long: a body of 8 MB can name millions.
fn few<'de, D: Deserializer<'de>>(list: D) -> Result<Vec<&'de RawValue>, D::Error> {
    struct Few;
    impl<'de> Visitor<'de> for Few {
        type Value = Vec<&'de RawValue>;

        fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
            formatter.write_str("a list of facts")
        }

        fn visit_seq<A: SeqAccess<'de>>(self, mut list: A) -> Result<Self::Value, A::Error> {
            let mut facts = Vec::new();
            while let Some(fact) = list.next_element()? {
                // One too many is enough to refuse them all.
                if facts.len() <= FACTS {
                    facts.push(fact);
                }
            }
            Ok(facts)
        }
    }
    list.deserialize_seq(Few)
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
    /// The bodies that its events have lost, one for each event.
    texts: Vec<Option<Vec<u8>>>,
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
        let room = Cell::new(LOGS);
        let (runs, logs) = sift(
            &closed.runs,
            |fact| fact.len() <= LONGEST_RUN,
            &mut refused,
            |mut run: RunRecord| {
                let keys = check::one_of(&run, now, &room)?;
                let worth = (start.elapsed() < PATIENCE)
                    .then(|| retype(&run, &run.lines).ok())
                    .flatten()
                    .map(|checked| checked.replay.score);
                run.keys = None;
                Some((run, Log { keys, worth }))
            },
        )
        .into_iter()
        .unzip();
        // An honest browser never has more texts than a person can keep.
        let opened = Cell::new(0);
        let (events, texts) = sift(
            &closed.events,
            is_small_event,
            &mut refused,
            |mut event: EventRecord| {
                if event.kind == "text" && event.data.get("body").is_some() {
                    opened.set(opened.get() + 1);
                    if opened.get() > store::TEXTS {
                        return None;
                    }
                }
                let text = check::event(&mut event, now)?;
                Some((event, text))
            },
        )
        .into_iter()
        .unzip();
        let settings = sift(
            &closed.settings,
            |fact| fact.len() <= LONGEST_SETTING,
            &mut refused,
            |setting| check::setting(&setting).then_some(setting),
        );
        Ok(Self {
            request: SyncRequest {
                user: closed.user,
                cursor: closed.cursor.max(0),
                latest: closed.latest,
                count: closed.count,
                digest: closed.digest,
                runs,
                events,
                settings,
            },
            logs,
            texts,
            refused,
        })
    }
}

/// Whether an event may be opened. A long one is a text of one's own: then its body is a string,
/// which is found without opening it.
fn is_small_event(event: &str) -> bool {
    #[derive(Deserialize)]
    struct Text<'a> {
        #[serde(borrow)]
        data: Data<'a>,
    }
    #[derive(Deserialize)]
    struct Data<'a> {
        #[serde(borrow)]
        body: &'a RawValue,
    }
    event.len() <= LONGEST_EVENT
        || serde_json::from_str(event).is_ok_and(
            |Text {
                 data: Data { body },
             }| {
                let body = body.get();
                body.starts_with('"')
                    && body.len() <= LONGEST_BODY
                    && event.len() - body.len() <= LONGEST_EVENT
            },
        )
}

/// Opens facts and keeps the ones that are `fit`, unless they are too long to be opened. Of the
/// others it notes the name.
fn sift<T: DeserializeOwned, U>(
    closed: &[&RawValue],
    is_small: impl Fn(&str) -> bool,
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
        let open = || serde_json::from_str(fact.get()).ok().and_then(&fit);
        match is_small(fact.get()).then(open).flatten() {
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

/// Whether the clock of a person has stood there: a fact has that place, or had it. If not, it was
/// given by a database that is no longer here.
fn was_given(change: &Transaction<'_>, user: i64, place: i64) -> rusqlite::Result<bool> {
    change
        .prepare_cached(
            "SELECT ?2 IN (0, clock)
                 OR EXISTS (SELECT 1 FROM run WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM event WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM setting WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM exam WHERE user = ?1 AND seq = ?2)
                 OR EXISTS (SELECT 1 FROM moved WHERE user = ?1 AND seq = ?2)
             FROM user WHERE id = ?1",
        )?
        .query_row([user, place], |row| row.get(0))
}

fn answer(change: &Transaction<'_>, user: i64, batch: Batch) -> rusqlite::Result<SyncReply> {
    let SyncRequest {
        cursor,
        latest,
        count,
        digest,
        ..
    } = batch.request;
    let empty = |cursor, again, refused| SyncReply {
        cursor,
        latest: cursor,
        runs: Vec::new(),
        events: Vec::new(),
        settings: Vec::new(),
        exams: Vec::new(),
        more: false,
        again,
        refused,
    };
    let mut reply = empty(cursor, false, batch.refused);
    let latest = latest.unwrap_or(cursor);
    if !was_given(change, user, cursor)? || !was_given(change, user, latest)? {
        return Ok(empty(0, true, reply.refused));
    }
    let (clock, mut runs, mut sum): (i64, u32, u32) = change
        .prepare_cached("SELECT clock, runs, digest FROM user WHERE id = ?1")?
        .query_row([user], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?;
    reply.latest = clock;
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
            "event" => {
                let mut event = event_record(row)?;
                if event.kind == "text" {
                    let text: Option<Vec<u8>> = change
                        .prepare_cached("SELECT body FROM text WHERE user = ?1 AND id = ?2")?
                        .query_row((user, &event.id), |row| row.get(0))
                        .optional()?;
                    if let Some(text) = text {
                        bytes += text.len();
                        event.data["body"] = STANDARD.encode(text).into();
                    }
                }
                reply.events.push(event);
            }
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
