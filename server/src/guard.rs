//! Who is asking, and whether they may.

use std::sync::Arc;

use axum::{
    extract::{FromRequestParts, Request, State},
    http::{HeaderMap, Method, header, request::Parts},
    middleware::Next,
    response::Response,
};
use rusqlite::{Connection, OptionalExtension as _, Transaction};
use tokio::sync::OwnedSemaphorePermit;

use crate::{
    accounts::{browsers::Mark, sessions},
    app::{App, DAY_OF, now, sha256},
    db::DbError,
    error::{Answer, ApiError},
    wire::{ErrorCode, Role},
};

/// Whoever is signed in.
#[derive(Debug, Clone)]
pub struct Signed {
    pub id: i64,
    pub name: String,
    pub role: Role,
    /// Hash of the cookie: names this session in the database.
    pub session: [u8; 32],
    /// This is the first request of the session today.
    pub first_today: bool,
    /// Its place among the requests of this person, until all the copies are gone.
    pub place: Option<Arc<OwnedSemaphorePermit>>,
}

/// Whoever is signed in, if they administer this installation.
#[derive(Debug, Clone)]
pub struct Admin(pub Signed);

/// The `__Host-` prefix asks for HTTPS. On `http://localhost` not every browser agrees.
pub fn cookie_name(app: &App) -> &'static str {
    if app.config.public_url.scheme() == "https" {
        "__Host-battuta"
    } else {
        "battuta"
    }
}

fn cookie<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find_map(|(key, value)| (key == name).then_some(value))
}

pub fn secret<'a>(app: &App, headers: &'a HeaderMap) -> Option<&'a str> {
    cookie(headers, cookie_name(app))
}

/// The session that the cookie names, which may be over, or never have been.
pub fn session(app: &App, headers: &HeaderMap) -> Option<[u8; 32]> {
    secret(app, headers).map(sha256)
}

/// The cookie that says who has signed in here before.
pub fn mark_name(app: &App) -> String {
    format!("{}-known", cookie_name(app))
}

pub fn mark(app: &App, headers: &HeaderMap) -> Option<Mark> {
    cookie(headers, &mark_name(app)).and_then(Mark::read)
}

/// Who is signed in, or nobody.
pub async fn signed(app: &App, headers: &HeaderMap) -> Result<Option<Signed>, ApiError> {
    let Some(hash) = session(app, headers) else {
        return Ok(None);
    };
    let at = now();
    let found = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    &format!(
                        "SELECT user.id, user.name, user.role,
                             strftime('%Y-%m-%d', session.seen_at / 1000, 'unixepoch') <> {DAY_OF}
                         FROM session JOIN user ON user.id = session.user
                         WHERE session.hash = ?2 AND session.expires_at > ?1 AND user.suspended = 0"
                    ),
                    (at, hash),
                    |row| {
                        Ok(Signed {
                            id: row.get(0)?,
                            name: row.get(1)?,
                            role: row.get(2)?,
                            session: hash,
                            first_today: row.get(3)?,
                            place: None,
                        })
                    },
                )
                .optional()
        })
        .await?;
    if let Some(signed) = &found
        && signed.first_today
        && let Err(error) = seen(app, signed, at).await
    {
        // Whoever only reads must not be stopped by a disk that is full.
        tracing::warn!(%error, "cannot record that a session was used");
    }
    Ok(found)
}

/// Whether the session is still open, for whoever stays connected for long.
pub async fn still_signed(app: &App, signed: &Signed) -> Result<bool, DbError> {
    let signed = signed.clone();
    let role = app.db.read(move |connection| signed.still(connection));
    Ok(role.await?.is_some())
}

/// A session lasts while it is used. Written once a day, for the session and for its person: a
/// request that only reads should not have to wait for the disk.
async fn seen(app: &App, signed: &Signed, at: i64) -> Result<(), DbError> {
    let (user, session) = (signed.id, signed.session);
    app.db
        .write(move |change| {
            // A clock that is behind must not shorten anything.
            change.execute(
                "UPDATE session SET seen_at = ?1, expires_at = max(expires_at, ?1 + ?2)
                 WHERE hash = ?3",
                (at, sessions::LASTS, session),
            )?;
            change.execute(
                &format!("UPDATE user SET seen_day = {DAY_OF} WHERE id = ?2"),
                (at, user),
            )?;
            Ok(())
        })
        .await
}

impl FromRequestParts<App> for Signed {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, ApiError> {
        let signed = signed(app, &parts.headers).await?;
        let mut signed = signed.ok_or(ErrorCode::Unauthorized)?;
        signed.place = Some(Arc::new(app.turns.place(signed.id).await?));
        Ok(signed)
    }
}

impl FromRequestParts<App> for Admin {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self, ApiError> {
        let signed = Signed::from_request_parts(parts, app).await?;
        if signed.role == Role::User {
            return Err(ErrorCode::Forbidden.into());
        }
        Ok(Self(signed))
    }
}

impl Signed {
    /// Every change to one's own things passes here, or through something that asks the same.
    pub async fn write<T: Send + 'static>(
        &self,
        app: &App,
        change: impl FnOnce(&Transaction<'_>) -> rusqlite::Result<T> + Send + 'static,
    ) -> Answer<T> {
        let signed = self.clone();
        let done = app.db.write(move |transaction| {
            let role = signed.still(transaction)?;
            role.map(|_| change(transaction)).transpose()
        });
        done.await?.ok_or_else(|| ErrorCode::Unauthorized.into())
    }

    /// Asks again, inside the transaction that changes something. A request can take its time to
    /// send its body, or wait for others to write, and meanwhile somebody may have closed the door.
    /// What comes back is the role of now.
    pub fn still(&self, connection: &Connection) -> rusqlite::Result<Option<Role>> {
        connection
            .query_row(
                "SELECT user.role FROM session JOIN user ON user.id = session.user
                 WHERE session.hash = ?1 AND user.suspended = 0",
                [self.session],
                |row| row.get(0),
            )
            .optional()
    }
}

impl Admin {
    pub fn still(&self, connection: &Connection) -> rusqlite::Result<Result<(), ErrorCode>> {
        Ok(match self.0.still(connection)? {
            None => Err(ErrorCode::Unauthorized),
            // The rules were read with the old role: whoever has a new one asks again.
            Some(role) if role != self.0.role => Err(ErrorCode::Forbidden),
            Some(_) => Ok(()),
        })
    }
}

/// Another site must not be able to change anything in the name of whoever visits it, nor to ask
/// for something and see from outside whether there was an answer.
///
/// Browsers say where a request comes from. JSON is asked for too, because a form of another
/// site cannot send it without asking first.
pub async fn same_origin(
    State(app): State<App>,
    request: Request,
    next: Next,
) -> Result<Response, ApiError> {
    let headers = request.headers();
    let socket = headers.contains_key(header::UPGRADE);
    let text = |name| headers.get(name).and_then(|value| value.to_str().ok());
    if matches!(*request.method(), Method::GET | Method::HEAD) && !socket {
        // An address that somebody writes, or a bookmark, says `none`.
        if matches!(text("sec-fetch-site"), Some("cross-site" | "same-site")) {
            return Err(ErrorCode::Forbidden.into());
        }
        return Ok(next.run(request).await);
    }
    let ours = app.config.public_url.origin().ascii_serialization();
    let known = match (text("origin"), text("sec-fetch-site")) {
        (Some(origin), _) => origin == ours,
        (None, Some(site)) => site == "same-origin",
        // Not a browser: there are no cookies of a victim to use.
        (None, None) => true,
    };
    let json = text("content-type").is_some_and(|kind| kind.starts_with("application/json"));
    if !known {
        return Err(ErrorCode::Forbidden.into());
    }
    if !json && !socket {
        return Err(ErrorCode::BadRequest.into());
    }
    Ok(next.run(request).await)
}
