//! Everything about a person in one file. It leaves while it is being read: neither the server
//! nor the database holds more than a piece of it at a time.

use axum::{
    body::Body,
    extract::State,
    http::header,
    response::{IntoResponse, Response},
};
use futures_util::{Stream, StreamExt as _, stream};
use rusqlite::{Connection, OptionalExtension as _};
use serde_json::json;

use super::check::{unpack, unpack_text};
use crate::{
    app::{App, DAY_OF, now, read_in_turn},
    db::DbError,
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
    let (day, head) = read_in_turn(&app, user, move |connection| head(connection, user)).await?;
    let texts = pieces(app.clone(), &signed, texts);
    let runs = pieces(app, &signed, runs);
    let disposition = format!("attachment; filename=\"battuta-{day}.json\"");
    Ok((
        [
            (header::CONTENT_TYPE, "application/json".to_owned()),
            (header::CONTENT_DISPOSITION, disposition),
        ],
        Body::from_stream(stream::iter([Ok(head)]).chain(texts).chain(runs)),
    )
        .into_response())
}

/// Rows of a list, and the id to go on from, unless they are finished.
type Piece = (String, Option<String>);

/// A long list, piece after piece. `read` gives the rows after an id. It keeps the place of its
/// request: whoever asks again and again must not have hundreds of files on their way.
fn pieces(
    app: App,
    signed: &Signed,
    read: fn(&Connection, i64, &str) -> rusqlite::Result<Piece>,
) -> impl Stream<Item = Result<String, DbError>> + use<> {
    let (user, place) = (signed.id, signed.place.clone());
    stream::try_unfold((Some(String::new()), place), move |(after, place)| {
        let app = app.clone();
        async move {
            let Some(after) = after else {
                return Ok(None);
            };
            let piece = read_in_turn(&app, user, move |connection| read(connection, user, &after));
            let (text, last) = piece.await?;
            Ok(Some((text, (last, place))))
        }
    })
}

/// The day, and everything that comes before the texts.
fn head(connection: &Connection, user: i64) -> rusqlite::Result<(String, String)> {
    let at = now();
    let day = connection.query_row(&format!("SELECT {DAY_OF}"), [at], |row| row.get(0))?;
    let person: String = connection.query_row(
        "SELECT json_object('name', name, 'role', role, 'created_at', created_at,
             'seen_day', seen_day, 'runs', runs, 'password', json((
             SELECT json_object('changed_at', changed_at, 'given_at', given_at, 'given_by', given_by)
             FROM password WHERE user = id)))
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
    text += "\"texts\": [";
    Ok((day, text))
}

/// One text of the person's own at a time: their titles are in `events`.
fn texts(connection: &Connection, user: i64, after: &str) -> rusqlite::Result<Piece> {
    let row: Option<(String, Vec<u8>)> = connection
        .prepare_cached(
            "SELECT id, body FROM text WHERE user = ?1 AND id > ?2 ORDER BY id LIMIT 1",
        )?
        .query_row((user, after), |row| Ok((row.get(0)?, row.get(1)?)))
        .optional()?;
    let Some((id, body)) = row else {
        return Ok(("\n],\n\"runs\": [".to_owned(), None));
    };
    let text = json!({"id": id, "text": unpack_text(&body)});
    let comma = if after.is_empty() { "" } else { "," };
    Ok((format!("{comma}\n{text}"), Some(id)))
}

/// The runs after an id.
fn runs(connection: &Connection, user: i64, after: &str) -> rusqlite::Result<Piece> {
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
