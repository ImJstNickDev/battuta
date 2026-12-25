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

use super::{browsers::Mark, limits::Client};
use crate::{
    app::{App, now, random_text, sha256},
    engine::calendar::{DAY, Day},
    error::Answer,
    guard::{Signed, cookie_name, mark_name},
    races::DUEL_LASTS,
    wire::{ErrorCode, Me, ResetNote, SessionRow},
};

/// Milliseconds without use after which a session is over.
pub const LASTS: i64 = 90 * DAY;
const COOKIE_SECONDS: i64 = 365 * DAY / 1000;
/// How long people are told that a link gave them a new password.
const TOLD: i64 = 30 * DAY;

/// Sessions of one person: the ones used last.
const MOST: i64 = 50;

/// What a browser gets when somebody signs in: the secrets of its two cookies, and who they are.
pub struct Entered {
    secret: String,
    mark: Mark,
    me: Me,
}

/// A new session, in place of the one that the same browser had.
pub fn enter(change: &Transaction<'_>, user: i64, client: &Client) -> rusqlite::Result<Entered> {
    let (secret, at) = (random_text::<32>(), now());
    // What is over opens nothing. It stays for a while, because the clock may be wrong today.
    change.execute(
        "DELETE FROM session WHERE expires_at <= ?1 OR hash = ?2",
        (at - LASTS, client.session),
    )?;
    change.execute(
        "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?4, ?5)",
        (sha256(&secret), user, device(&client.agent), at, at + LASTS),
    )?;
    change.execute(
        "DELETE FROM session WHERE hash IN (
             SELECT hash FROM session WHERE user = ?1
             ORDER BY hash = ?2 DESC, seen_at DESC, created_at DESC LIMIT -1 OFFSET ?3
         )",
        (user, sha256(&secret), MOST),
    )?;
    change.execute(
        "UPDATE user SET seen_day = ?1 WHERE id = ?2",
        (Day::of(at).to_string(), user),
    )?;
    let stored: String =
        change.query_row("SELECT hash FROM password WHERE user = ?1", [user], |row| {
            row.get(0)
        })?;
    // A computer that many use must not collect marks: each one can guess a little.
    let known = client.mark.clone().filter(|mark| mark.fits(&stored));
    Ok(Entered {
        secret,
        mark: known.unwrap_or_else(|| Mark::new(&stored)),
        me: me(change, user)?,
    })
}

pub fn me(connection: &Connection, user: i64) -> rusqlite::Result<Me> {
    connection.query_row(
        "SELECT id, name, role, (SELECT count(*) FROM passkey WHERE user = ?1), given_at, given_by,
             (SELECT count(*) FROM duel WHERE rival = ?1 AND answer IS NULL AND at > ?3),
             (SELECT count(*) FROM token
              WHERE user = ?1 AND kind = 'reset' AND uses > 0 AND created_at > ?2)
         FROM user LEFT JOIN password ON password.user = id AND given_at > ?2 WHERE id = ?1",
        (user, now() - TOLD, now() - DUEL_LASTS),
        |row| {
            let at: Option<i64> = row.get(4)?;
            let by = row.get(5)?;
            let count = row.get(7)?;
            Ok(Me {
                id: row.get(0)?,
                name: row.get(1)?,
                role: row.get(2)?,
                passkeys: row.get(3)?,
                duels: row.get(6)?,
                reset: at.map(|at| ResetNote { by, at, count }),
            })
        },
    )
}

/// The answer that signs a browser in.
pub fn welcome(app: &App, entered: Entered) -> Response {
    let mut response = Json(entered.me).into_response();
    renew(app, &entered.secret, &mut response);
    remember(app, &entered.mark, &mut response);
    response
}

pub fn goodbye(app: &App) -> Response {
    let mut response = StatusCode::NO_CONTENT.into_response();
    set_cookie(app, cookie_name(app), "", 0, &mut response);
    response
}

/// Gives a browser the cookie of its session, for another year.
pub fn renew(app: &App, secret: &str, response: &mut Response) {
    set_cookie(app, cookie_name(app), secret, COOKIE_SECONDS, response);
}

pub fn remember(app: &App, mark: &Mark, response: &mut Response) {
    let name = mark_name(app);
    set_cookie(app, &name, &mark.write(), COOKIE_SECONDS, response);
}

fn set_cookie(app: &App, name: &str, secret: &str, seconds: i64, response: &mut Response) {
    let secure = if app.config.public_url.scheme() == "https" {
        "; Secure"
    } else {
        ""
    };
    let cookie =
        format!("{name}={secret}; Path=/; Max-Age={seconds}; HttpOnly; SameSite=Lax{secure}");
    let cookie = HeaderValue::try_from(cookie).expect("only ASCII letters");
    response.headers_mut().append(header::SET_COOKIE, cookie);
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
    let closed = signed
        .write(&app, move |change| {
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
