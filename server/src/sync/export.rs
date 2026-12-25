//! Everything about a person in one file. It leaves while it is being read: neither the server
//! nor the database holds more than a piece of it at a time.

use axum::{
    body::Body,
    extract::State,
    http::header,
    response::{IntoResponse, Response},
};
use futures_util::{StreamExt as _, stream};
use rusqlite::Connection;

use super::check::unpack;
use crate::{
    app::{App, DAY_OF, now},
    error::Answer,
    guard::Signed,
};

/// Runs read in one go, and about how many bytes.
const PIECE: u32 = if cfg!(test) { 3 } else { 500 };
const PIECE_BYTES: usize = 1 << 20;

/// One JSON object for each row.
const LISTS: [(&str, &str); 7] = [
    (
        "sessions",
        "SELECT json_object('device', device, 'created_at', created_at, 'seen_at', seen_at,
             'expires_at', expires_at)
         FROM session WHERE user = ?1 ORDER BY created_at",
    ),
    (
        "passkeys",
        "SELECT json_object('name', name, 'created_at', created_at, 'used_at', used_at)
         FROM passkey WHERE user = ?1 ORDER BY created_at",
    ),
    (
        "reminders",
        "SELECT json_object('time', time, 'next', json(next)) FROM reminder
         WHERE user = ?1 AND next <> '[]'",
    ),
    (
        "settings",
        "SELECT json_object('key', key, 'value', json(value), 'at', at)
         FROM setting WHERE user = ?1 ORDER BY key",
    ),
    (
        "events",
        "SELECT json_object('id', id, 'at', at, 'day', day, 'kind', kind, 'data', json(data))
         FROM event WHERE user = ?1 ORDER BY id",
    ),
    (
        "exams",
        "SELECT json_object('id', id, 'at', coalesce(at, given_at), 'day', day,
             'language', language, 'layout', layout, 'passage', json(iif(passage, 'true', 'false')),
             'season', season, 'speed', speed, 'accuracy', accuracy, 'run', run,
             'lines', json(lines))
         FROM exam WHERE user = ?1 ORDER BY coalesce(at, given_at)",
    ),
    (
        // The ghost of somebody else is how they type: theirs to take away.
        "duels",
        "SELECT json_object('code', code, 'at', at, 'language', language,
             'mine', json(iif(maker = ?1, 'true', 'false')),
             'from', (SELECT name FROM user WHERE id = maker),
             'to', (SELECT name FROM user WHERE id = rival),
             'speed', speed, 'answer', answer, 'lines', json(lines),
             'ghost', iif(maker = ?1, json(ghost), NULL))
         FROM duel WHERE maker = ?1 OR rival = ?1 ORDER BY at",
    ),
];

pub async fn export(State(app): State<App>, signed: Signed) -> Answer<Response> {
    let user = signed.id;
    let (day, head) = app
        .db
        .read(move |connection| head(connection, user))
        .await?;
    let runs = stream::try_unfold(Some(String::new()), move |after| {
        let db = app.db.clone();
        async move {
            let Some(after) = after else {
                return Ok(None);
            };
            db.read(move |connection| runs(connection, user, &after))
                .await
                .map(Some)
        }
    });
    let disposition = format!("attachment; filename=\"battuta-{day}.json\"");
    Ok((
        [
            (header::CONTENT_TYPE, "application/json".to_owned()),
            (header::CONTENT_DISPOSITION, disposition),
        ],
        Body::from_stream(stream::iter([Ok(head)]).chain(runs)),
    )
        .into_response())
}

/// The day, and everything that comes before the runs.
fn head(connection: &Connection, user: i64) -> rusqlite::Result<(String, String)> {
    let at = now();
    let day = connection.query_row(&format!("SELECT {DAY_OF}"), [at], |row| row.get(0))?;
    let person: String = connection.query_row(
        "SELECT json_object('name', name, 'role', role, 'created_at', created_at,
             'seen_day', seen_day, 'runs', runs)
         FROM user WHERE id = ?1",
        [user],
        |row| row.get(0),
    )?;
    let version = env!("CARGO_PKG_VERSION");
    let mut text = format!(
        "{{\n\"app\": \"battuta\",\n\"format\": 1,\n\"version\": \"{version}\",\n\"at\": {at},\n\
         \"person\": {person},\n"
    );
    for (name, query) in LISTS {
        let rows = connection
            .prepare(query)?
            .query_map([user], |row| row.get(0))?
            .collect::<rusqlite::Result<Vec<String>>>()?;
        text.extend(["\"", name, "\": [\n", &rows.join(",\n"), "\n],\n"]);
    }
    text += "\"runs\": [";
    Ok((day, text))
}

/// The runs after an id, and the id to go on from, unless they are finished.
fn runs(
    connection: &Connection,
    user: i64,
    after: &str,
) -> rusqlite::Result<(String, Option<String>)> {
    let mut statement = connection.prepare_cached(
        "SELECT id, keys, json_patch(json_object('id', id, 'at', at, 'day', day, 'place', place,
             'language', language, 'layout', layout, 'points', points), body)
         FROM run WHERE user = ?1 AND id > ?2 ORDER BY id LIMIT ?3",
    )?;
    let mut rows = statement.query((user, after, PIECE))?;
    let (mut text, mut last) = (String::new(), None);
    while text.len() < PIECE_BYTES {
        let Some(row) = rows.next()? else {
            break;
        };
        let (run, keys): (String, Option<Vec<u8>>) = (row.get(2)?, row.get(1)?);
        text += if after.is_empty() && last.is_none() {
            "\n"
        } else {
            ",\n"
        };
        // The key log is JSON already: it goes in as it is.
        let log = keys.and_then(|keys| String::from_utf8(unpack(&keys)?).ok());
        match (log, run.strip_suffix('}')) {
            (Some(log), Some(open)) => text.extend([open, ",\"keys\":", &log, "}"]),
            _ => text += &run,
        }
        last = Some(row.get(0)?);
    }
    if last.is_none() {
        text += "\n]\n}\n";
    }
    Ok((text, last))
}
