//! Secret links: first start, invites, new passwords. The database only knows their hash.

use rusqlite::{Connection, OptionalExtension as _, Transaction};

use crate::{
    app::{now, random_text, sha256},
    wire::Role,
};

/// How many times a link without a limit can be used.
pub const ANY: i64 = i64::MAX;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Setup,
    Invite,
    Reset,
}

impl Kind {
    pub const fn name(self) -> &'static str {
        match self {
            Self::Setup => "setup",
            Self::Invite => "invite",
            Self::Reset => "reset",
        }
    }
}

pub struct New<'a> {
    pub kind: Kind,
    /// Of who joins with it.
    pub role: Option<Role>,
    /// Whose password it changes.
    pub user: Option<i64>,
    pub note: &'a str,
    pub uses: i64,
    pub by: Option<i64>,
    /// Milliseconds.
    pub lasts: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Token {
    pub id: i64,
    pub role: Option<Role>,
    pub user: Option<i64>,
}

/// Makes a link. What comes back is its secret: nobody can read it again.
pub fn create(change: &Transaction<'_>, new: &New<'_>) -> rusqlite::Result<String> {
    let secret = random_text::<32>();
    let at = now();
    change.execute(
        "INSERT INTO token (hash, kind, role, user, note, max_uses, created_by, created_at, expires_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        (
            sha256(&secret),
            new.kind.name(),
            new.role,
            new.user,
            new.note,
            new.uses,
            new.by,
            at,
            at + new.lasts,
        ),
    )?;
    Ok(secret)
}

const VALID: &str =
    "hash = ?1 AND kind = ?2 AND revoked_at IS NULL AND expires_at > ?3 AND uses < max_uses";

/// Reads a link that can still be used, without using it.
pub fn find(connection: &Connection, kind: Kind, secret: &str) -> rusqlite::Result<Option<Token>> {
    connection
        .query_row(
            &format!("SELECT id, role, user FROM token WHERE {VALID}"),
            (sha256(secret), kind.name(), now()),
            token,
        )
        .optional()
}

/// Uses a link once. Nothing comes back when it is wrong, expired, revoked or used up: check and
/// use are one statement, so two people cannot share the last use.
pub fn redeem(
    change: &Transaction<'_>,
    kind: Kind,
    secret: &str,
) -> rusqlite::Result<Option<Token>> {
    change
        .query_row(
            &format!("UPDATE token SET uses = uses + 1 WHERE {VALID} RETURNING id, role, user"),
            (sha256(secret), kind.name(), now()),
            token,
        )
        .optional()
}

fn token(row: &rusqlite::Row<'_>) -> rusqlite::Result<Token> {
    Ok(Token {
        id: row.get(0)?,
        role: row.get(1)?,
        user: row.get(2)?,
    })
}
