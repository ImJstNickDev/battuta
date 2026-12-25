//! Browsers that are signed in.

use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse as _, Response},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rusqlite::{Connection, Transaction};
use sha2::{Digest as _, Sha256};

use super::limits::Client;
use crate::{
    app::{App, DAY_OF, now, random_text, sha256},
    error::Answer,
    guard::{Signed, cookie_name},
    wire::{ErrorCode, Me, SessionRow},
};

/// Milliseconds without use after which a session is over.
pub const LASTS: i64 = 90 * 86_400_000;
const COOKIE_SECONDS: i64 = 365 * 86_400;

/// A new session, in place of the one that the same browser had. What comes back is the secret
/// of its cookie.
pub fn open(change: &Transaction<'_>, user: i64, client: &Client) -> rusqlite::Result<String> {
    let (secret, at) = (random_text::<32>(), now());
    change.execute(
        "DELETE FROM session WHERE expires_at <= ?1 OR hash = ?2",
        (at, client.session),
    )?;
    change.execute(
        "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?4, ?5)",
        (sha256(&secret), user, device(&client.agent), at, at + LASTS),
    )?;
    change.execute(
        &format!("UPDATE user SET seen_day = {DAY_OF} WHERE id = ?2"),
        (at, user),
    )?;
    Ok(secret)
}

pub fn me(connection: &Connection, user: i64) -> rusqlite::Result<Me> {
    connection.query_row(
        "SELECT id, name, role, (SELECT count(*) FROM passkey WHERE user = ?1)
         FROM user WHERE id = ?1",
        [user],
        |row| {
            Ok(Me {
                id: row.get(0)?,
                name: row.get(1)?,
                role: row.get(2)?,
                passkeys: row.get(3)?,
            })
        },
    )
}

/// The answer that signs a browser in.
pub fn welcome(app: &App, (secret, me): (String, Me)) -> Response {
    with_cookie(app, &secret, COOKIE_SECONDS, Json(me).into_response())
}

pub fn goodbye(app: &App) -> Response {
    with_cookie(app, "", 0, StatusCode::NO_CONTENT.into_response())
}

fn with_cookie(app: &App, secret: &str, seconds: i64, mut response: Response) -> Response {
    let name = cookie_name(app);
    let secure = if app.config.public_url.scheme() == "https" {
        "; Secure"
    } else {
        ""
    };
    let cookie =
        format!("{name}={secret}; Path=/; Max-Age={seconds}; HttpOnly; SameSite=Lax{secure}");
    let cookie = HeaderValue::try_from(cookie).expect("only ASCII letters");
    response.headers_mut().insert(header::SET_COOKIE, cookie);
    response
}

/// What the page calls a session. Not its hash, which stays between us and the database.
fn public_id(hash: &[u8; 32]) -> String {
    let digest = Sha256::new().chain_update(b"session").chain_update(hash);
    URL_SAFE_NO_PAD.encode(&digest.finalize()[..12])
}

pub async fn list(State(app): State<App>, signed: Signed) -> Answer<Json<Vec<SessionRow>>> {
    let rows = app
        .db
        .read(move |connection| {
            connection
                .prepare(
                    "SELECT hash, device, seen_at FROM session
                     WHERE user = ?1 AND expires_at > ?2 ORDER BY seen_at DESC, created_at DESC",
                )?
                .query_map((signed.id, now()), |row| {
                    let hash: [u8; 32] = row.get(0)?;
                    Ok(SessionRow {
                        id: public_id(&hash),
                        device: row.get(1)?,
                        seen_at: row.get(2)?,
                        current: hash == signed.session,
                    })
                })?
                .collect()
        })
        .await?;
    Ok(Json(rows))
}

pub async fn close(
    State(app): State<App>,
    signed: Signed,
    Path(id): Path<String>,
) -> Answer<Response> {
    let closed = app
        .db
        .write(move |change| {
            let hashes: Vec<[u8; 32]> = change
                .prepare("SELECT hash FROM session WHERE user = ?1")?
                .query_map([signed.id], |row| row.get(0))?
                .collect::<Result<_, _>>()?;
            let found = hashes.into_iter().find(|hash| public_id(hash) == id);
            change.execute("DELETE FROM session WHERE hash = ?1", [found])?;
            Ok(found)
        })
        .await?
        .ok_or(ErrorCode::NotFound)?;
    Ok(if closed == signed.session {
        goodbye(&app)
    } else {
        StatusCode::NO_CONTENT.into_response()
    })
}

/// A few words that tell one's own browsers apart, such as "Firefox, Linux". Empty when the
/// browser says nothing that we know.
pub fn device(agent: &str) -> String {
    // The order matters: most browsers also claim to be Chrome and Safari, Android to be Linux.
    const BROWSERS: [(&str, &str); 10] = [
        ("Edg", "Edge"),
        ("OPR/", "Opera"),
        ("Vivaldi/", "Vivaldi"),
        ("SamsungBrowser/", "Samsung Internet"),
        ("FxiOS/", "Firefox"),
        ("Firefox/", "Firefox"),
        ("CriOS/", "Chrome"),
        ("Chromium/", "Chromium"),
        ("Chrome/", "Chrome"),
        ("Safari/", "Safari"),
    ];
    const SYSTEMS: [(&str, &str); 7] = [
        ("iPhone", "iPhone"),
        ("iPad", "iPad"),
        ("Android", "Android"),
        ("Windows", "Windows"),
        ("CrOS", "ChromeOS"),
        ("Mac OS X", "macOS"),
        ("Linux", "Linux"),
    ];
    let find = |known: &[(&str, &'static str)]| {
        let found = known.iter().find(|(mark, _)| agent.contains(mark));
        found.map(|(_, name)| *name)
    };
    let words: Vec<_> = [find(&BROWSERS), find(&SYSTEMS)]
        .into_iter()
        .flatten()
        .collect();
    words.join(", ")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn devices_have_short_names() {
        for (agent, name) in [
            (
                "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0",
                "Firefox, Linux",
            ),
            (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) \
                 Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
                "Edge, Windows",
            ),
            (
                "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) \
                 Chrome/143.0.0.0 Mobile Safari/537.36",
                "Chrome, Android",
            ),
            (
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 \
                 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
                "Safari, iPhone",
            ),
            ("curl/8.17.0", ""),
        ] {
            assert_eq!(device(agent), name);
        }
    }
}
