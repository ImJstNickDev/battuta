//! Who is asking, and whether they may.

use axum::{
    extract::{FromRequestParts, Request, State},
    http::{HeaderMap, Method, header, request::Parts},
    middleware::Next,
    response::Response,
};
use rusqlite::{Connection, OptionalExtension as _};

use crate::{
    accounts::sessions,
    app::{App, DAY_OF, now, sha256},
    db::DbError,
    error::ApiError,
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

/// The session that the cookie names, which may be over, or never have been.
pub fn session(app: &App, headers: &HeaderMap) -> Option<[u8; 32]> {
    cookie(headers, cookie_name(app)).map(sha256)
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
                        let signed = Signed {
                            id: row.get(0)?,
                            name: row.get(1)?,
                            role: row.get(2)?,
                            session: hash,
                        };
                        Ok((signed, row.get(3)?))
                    },
                )
                .optional()
        })
        .await?;
    let Some((signed, first_today)) = found else {
        return Ok(None);
    };
    if first_today && let Err(error) = seen(app, &signed, at).await {
        // Whoever only reads must not be stopped by a disk that is full.
        tracing::warn!(%error, "cannot write that a session was used");
    }
    Ok(Some(signed))
}

/// Whether the session is still open, for whoever stays connected for long.
pub async fn still_signed(app: &App, signed: &Signed) -> Result<bool, DbError> {
    let session = signed.session;
    app.db
        .read(move |connection| {
            connection.query_row(
                "SELECT EXISTS (SELECT 1 FROM session JOIN user ON user.id = session.user
                 WHERE session.hash = ?1 AND session.expires_at > ?2 AND user.suspended = 0)",
                (session, now()),
                |row| row.get(0),
            )
        })
        .await
}

/// A session lasts while it is used. Written once a day, for the session and for its person: a
/// request that only reads should not have to wait for the disk.
async fn seen(app: &App, signed: &Signed, at: i64) -> Result<(), DbError> {
    let (user, session) = (signed.id, signed.session);
    app.db
        .write(move |change| {
            change.execute(
                "UPDATE session SET seen_at = ?1, expires_at = ?1 + ?2 WHERE hash = ?3",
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
        signed(app, &parts.headers)
            .await?
            .ok_or_else(|| ErrorCode::Unauthorized.into())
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

impl Admin {
    /// Asks again, inside the transaction that changes something. A request can take its time to
    /// send its body, or wait for others to write, and meanwhile the owner may have closed the door.
    pub fn still(&self, connection: &Connection) -> rusqlite::Result<Result<(), ErrorCode>> {
        let role: Option<Role> = connection
            .query_row(
                "SELECT user.role FROM session JOIN user ON user.id = session.user
                 WHERE session.hash = ?1 AND user.suspended = 0",
                [self.0.session],
                |row| row.get(0),
            )
            .optional()?;
        Ok(match role {
            None => Err(ErrorCode::Unauthorized),
            // The rules were read with the old role: whoever has a new one asks again.
            Some(role) if role != self.0.role => Err(ErrorCode::Forbidden),
            Some(_) => Ok(()),
        })
    }
}

/// Another site must not be able to change anything in the name of whoever visits it.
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
    if matches!(*request.method(), Method::GET | Method::HEAD) && !socket {
        return Ok(next.run(request).await);
    }
    let text = |name| headers.get(name).and_then(|value| value.to_str().ok());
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
