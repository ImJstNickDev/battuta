//! People: their role, whether they may come in, a new password, the way out.

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use rusqlite::{Connection, OptionalExtension as _, Transaction};

use super::{Stop, audit, link, number};
use crate::{
    accounts::tokens::{self, Kind, RESET_LASTS},
    app::{App, Body, now, to_the_end},
    error::Answer,
    guard::{Admin, Signed},
    wire::{ErrorCode, Link, Role, UserChange, UserRow},
};

const ROW: &str = "SELECT id, name, role, suspended, unlisted, created_at, seen_day FROM user";

fn row(row: &rusqlite::Row<'_>) -> rusqlite::Result<UserRow> {
    Ok(UserRow {
        id: row.get(0)?,
        name: row.get(1)?,
        role: row.get(2)?,
        suspended: row.get(3)?,
        unlisted: row.get(4)?,
        created_at: row.get(5)?,
        seen_day: row.get(6)?,
    })
}

pub async fn list(State(app): State<App>, _: Admin) -> Answer<Json<Vec<UserRow>>> {
    let users = app
        .db
        .read(|connection| {
            connection
                .prepare(&format!("{ROW} ORDER BY folded"))?
                .query_map([], row)?
                .collect()
        })
        .await?;
    Ok(Json(users))
}

/// The person that `actor` wants to change. Nobody touches the owner, and only the owner touches
/// administrators: this also keeps everybody away from themselves.
fn reach(connection: &Connection, actor: &Signed, id: i64) -> Result<UserRow, Stop> {
    let user = connection
        .query_row(&format!("{ROW} WHERE id = ?1"), [id], row)
        .optional()?
        .ok_or(ErrorCode::NotFound)?;
    match user.role {
        Role::User => Ok(user),
        Role::Admin if actor.role == Role::Owner => Ok(user),
        Role::Admin | Role::Owner => Err(ErrorCode::Forbidden.into()),
    }
}

pub async fn change(
    State(app): State<App>,
    admin: Admin,
    Path(id): Path<String>,
    Body(wanted): Body<UserChange>,
) -> Answer<Json<UserRow>> {
    let id = number(&id)?;
    let user = super::change(&app, admin, move |change, actor| {
        let mut user = reach(change, actor, id)?;
        if let Some(role) = wanted.role
            && role != user.role
        {
            let action = match role {
                // There is one owner, and only the owner chooses who helps.
                Role::Owner => return Err(ErrorCode::Forbidden.into()),
                Role::Admin if actor.role != Role::Owner => return Err(ErrorCode::Forbidden.into()),
                // Whoever made a link for a user must not enter with it as an administrator, nor
                // stay inside with one that they have used themselves.
                Role::Admin if is_given(change, actor, id)? => {
                    return Err(ErrorCode::GivenPassword.into());
                }
                Role::Admin => "made_admin",
                Role::User => "made_user",
            };
            change.execute("UPDATE user SET role = ?2 WHERE id = ?1", (id, role))?;
            if role == Role::User {
                tokens::revoke_made_by(change, id)?;
            } else {
                tokens::revoke_resets(change, id)?;
                change.execute("DELETE FROM session WHERE user = ?1", [id])?;
            }
            audit(change, &actor.name, action, &user.name)?;
            user.role = role;
        }
        if let Some(suspended) = wanted.suspended
            && suspended != user.suspended
        {
            change.execute(
                "UPDATE user SET suspended = ?2 WHERE id = ?1",
                (id, suspended),
            )?;
            if suspended {
                change.execute("DELETE FROM session WHERE user = ?1", [id])?;
                tokens::revoke_made_by(change, id)?;
            }
            let action = if suspended {
                "user_suspended"
            } else {
                "user_restored"
            };
            audit(change, &actor.name, action, &user.name)?;
            user.suspended = suspended;
        }
        if let Some(unlisted) = wanted.unlisted
            && unlisted != user.unlisted
        {
            change.execute(
                "UPDATE user SET unlisted = ?2 WHERE id = ?1",
                (id, unlisted),
            )?;
            let action = if unlisted {
                "user_unlisted"
            } else {
                "user_listed"
            };
            audit(change, &actor.name, action, &user.name)?;
            user.unlisted = unlisted;
        }
        Ok(user)
    })
    .await?;
    Ok(Json(user))
}

/// Whether another administrator made the link that last gave this person a password: they could
/// know it, also if it has changed since.
fn is_given(change: &Transaction<'_>, owner: &Signed, user: i64) -> rusqlite::Result<bool> {
    change.query_row(
        "SELECT EXISTS (SELECT 1 FROM password WHERE user = ?1 AND given_by <> ?2)",
        (user, &owner.name),
        |row| row.get(0),
    )
}

pub async fn erase(
    State(app): State<App>,
    admin: Admin,
    Path(id): Path<String>,
) -> Answer<StatusCode> {
    let id = number(&id)?;
    to_the_end(async move {
        super::change(&app, admin, move |change, actor| {
            let user = reach(change, actor, id)?;
            tokens::revoke_made_by(change, id)?;
            // Everything else about them goes with this row.
            change.execute("DELETE FROM user WHERE id = ?1", [id])?;
            Ok(audit(change, &actor.name, "user_erased", &user.name)?)
        })
        .await?;
        app.db.forget_deleted().await?;
        Ok(StatusCode::NO_CONTENT)
    })
    .await
}

pub async fn reset(
    State(app): State<App>,
    admin: Admin,
    Path(id): Path<String>,
) -> Answer<Json<Link>> {
    let id = number(&id)?;
    let secret = super::change(&app, admin, move |change, actor| {
        let user = reach(change, actor, id)?;
        audit(change, &actor.name, "reset_link", &user.name)?;
        Ok(tokens::create_reset(change, id, Some(actor.id))?)
    })
    .await?;
    Ok(Json(link(
        &app.config,
        Kind::Reset,
        &secret,
        now() + RESET_LASTS,
    )))
}
