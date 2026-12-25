//! Administration: people, invites, settings, hidden sentences, backups. No practice data.

mod backups;
mod invites;
mod platform;
mod users;

#[cfg(test)]
mod tests;

use axum::{
    Json, Router,
    extract::{RawQuery, State},
    routing::{delete, get, patch, post},
};
use rusqlite::Connection;

pub use self::backups::every_night;
use crate::{
    app::{App, now},
    config::Config,
    error::Answer,
    guard::{Admin, Signed},
    wire::{AuditRow, ErrorCode, Link},
};

const PAGE: i64 = 50;

/// What the audit can say: the pages translate each of them. The last four come from `accounts`,
/// where people do them to their own account.
pub const ACTIONS: [&str; 24] = [
    "made_admin",
    "made_user",
    "user_suspended",
    "user_restored",
    "user_erased",
    "reset_link",
    "invite_user",
    "invite_admin",
    "invite_revoked",
    "guests_on",
    "guests_off",
    "boards_on",
    "boards_off",
    "language",
    "password",
    "sentence_hidden",
    "sentence_shown",
    "backup_made",
    "backup_downloaded",
    "backup_restored",
    "setup",
    "join",
    "reset",
    "leave",
];

pub fn routes() -> Router<App> {
    Router::new()
        .route("/admin/users", get(users::list))
        .route(
            "/admin/users/{id}",
            patch(users::change).delete(users::erase),
        )
        .route("/admin/users/{id}/reset", post(users::reset))
        .route("/admin/invites", get(invites::list).post(invites::make))
        .route("/admin/invites/{id}", delete(invites::revoke))
        .route(
            "/admin/platform",
            get(platform::read).patch(platform::change),
        )
        .route("/admin/hidden", post(platform::hide))
        .route("/admin/audit", get(page))
        .route("/admin/backups", get(backups::list).post(backups::make))
        .route("/admin/backups/{name}", get(backups::download))
}

/// Writes down what somebody did: in the same transaction, so that neither happens alone.
pub fn audit(
    connection: &Connection,
    actor: &str,
    action: &str,
    subject: &str,
) -> rusqlite::Result<()> {
    debug_assert!(ACTIONS.contains(&action), "{action}");
    connection.execute(
        "INSERT INTO audit (at, actor, action, subject) VALUES (?1, ?2, ?3, ?4)",
        (now(), actor, action, subject),
    )?;
    Ok(())
}

/// The latest actions, or those before the one named by `?before=`. An empty page is the end.
async fn page(
    State(app): State<App>,
    _: Admin,
    RawQuery(query): RawQuery,
) -> Answer<Json<Vec<AuditRow>>> {
    let before = match query
        .as_deref()
        .and_then(|text| text.strip_prefix("before="))
    {
        Some(id) => id.parse().map_err(|_| ErrorCode::BadRequest)?,
        None => i64::MAX,
    };
    let rows = app
        .db
        .read(move |connection| {
            connection
                .prepare(
                    "SELECT id, at, actor, action, subject FROM audit
                     WHERE id < ?1 ORDER BY id DESC LIMIT ?2",
                )?
                .query_map((before, PAGE), |row| {
                    Ok(AuditRow {
                        id: row.get(0)?,
                        at: row.get(1)?,
                        actor: row.get(2)?,
                        action: row.get(3)?,
                        subject: row.get(4)?,
                    })
                })?
                .collect()
        })
        .await?;
    Ok(Json(rows))
}

/// A change that the rules can refuse. Refused, it leaves nothing behind.
enum Stop {
    Refused(ErrorCode),
    Failed(rusqlite::Error),
}

impl From<ErrorCode> for Stop {
    fn from(code: ErrorCode) -> Self {
        Self::Refused(code)
    }
}

impl From<rusqlite::Error> for Stop {
    fn from(error: rusqlite::Error) -> Self {
        Self::Failed(error)
    }
}

/// Every change passes here, and gets who asked for it, if they still may.
async fn change<T: Send + 'static>(
    app: &App,
    admin: Admin,
    change: impl FnOnce(&rusqlite::Transaction<'_>, &Signed) -> Result<T, Stop> + Send + 'static,
) -> Answer<T> {
    let done = app
        .db
        .write(move |transaction| {
            if let Err(code) = admin.still(transaction)? {
                return Ok(Err(code));
            }
            match change(transaction, &admin.0) {
                Ok(value) => Ok(Ok(value)),
                Err(Stop::Failed(error)) => Err(error),
                Err(Stop::Refused(code)) => Ok(Err(code)),
            }
        })
        .await?;
    Ok(done?)
}

/// The number in an address. Anything else is an address that does not exist.
fn number(id: &str) -> Result<i64, ErrorCode> {
    id.parse().map_err(|_| ErrorCode::NotFound)
}

/// The secret stands after `#`, which browsers never send: no log on the way can keep it.
fn link(config: &Config, page: &str, secret: &str, expires_at: i64) -> Link {
    let mut url = config.public_url.clone();
    url.set_path(page);
    url.set_fragment(Some(secret));
    Link {
        url: url.into(),
        expires_at,
    }
}
