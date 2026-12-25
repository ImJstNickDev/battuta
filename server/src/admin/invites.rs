//! Invites: the only way in, apart from the first start.

use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use rusqlite::OptionalExtension as _;

use super::{audit, link, number};
use crate::{
    accounts::tokens::{self, ANY, Kind, New},
    app::{App, Body, now},
    error::Answer,
    guard::{Admin, Signed},
    wire::{ErrorCode, InviteRequest, InviteRow, Link, Role},
};

const DAY: i64 = 24 * 60 * 60 * 1000;
/// Letters.
const LONGEST_NOTE: usize = 200;

pub async fn list(State(app): State<App>, _: Admin) -> Answer<Json<Vec<InviteRow>>> {
    let invites = app
        .db
        .read(|connection| {
            let mut joined = HashMap::<i64, Vec<String>>::new();
            let mut rows = connection.prepare(
                "SELECT joined.token, user.name FROM joined JOIN user ON user.id = joined.user
                 ORDER BY user.folded",
            )?;
            for row in rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))? {
                let (token, name) = row?;
                joined.entry(token).or_default().push(name);
            }
            connection
                .prepare(
                    "SELECT id, role, note, uses, max_uses, created_at, expires_at,
                         revoked_at IS NOT NULL
                     FROM token WHERE kind = 'invite' ORDER BY id DESC",
                )?
                .query_map([], |row| {
                    let id = row.get(0)?;
                    Ok(InviteRow {
                        id,
                        role: row.get(1)?,
                        note: row.get(2)?,
                        uses: row.get(3)?,
                        // No request can ask for a limit this high.
                        max_uses: u32::try_from(row.get::<_, i64>(4)?).ok(),
                        created_at: row.get(5)?,
                        expires_at: row.get(6)?,
                        revoked: row.get(7)?,
                        joined: joined.remove(&id).unwrap_or_default(),
                    })
                })?
                .collect()
        })
        .await?;
    Ok(Json(invites))
}

/// Administrators invite users, the owner administrators too.
fn may_invite(actor: &Signed, role: Role) -> Result<&'static str, ErrorCode> {
    match role {
        Role::User => Ok("invite_user"),
        Role::Admin if actor.role == Role::Owner => Ok("invite_admin"),
        Role::Admin | Role::Owner => Err(ErrorCode::Forbidden),
    }
}

pub async fn make(
    State(app): State<App>,
    admin: Admin,
    Body(wanted): Body<InviteRequest>,
) -> Answer<Json<Link>> {
    let action = may_invite(&admin.0, wanted.role)?;
    let note = wanted.note.trim().to_owned();
    if !(1..=365).contains(&wanted.days)
        || wanted.uses == Some(0)
        || note.chars().count() > LONGEST_NOTE
    {
        return Err(ErrorCode::BadRequest.into());
    }
    let lasts = i64::from(wanted.days) * DAY;
    let secret = super::change(&app, admin, move |change, actor| {
        audit(change, &actor.name, action, &note)?;
        Ok(tokens::create(
            change,
            &New {
                kind: Kind::Invite,
                role: Some(wanted.role),
                user: None,
                note: &note,
                uses: wanted.uses.map_or(ANY, i64::from),
                by: Some(actor.id),
                lasts,
            },
        )?)
    })
    .await?;
    Ok(Json(link(
        &app.config,
        Kind::Invite,
        &secret,
        now() + lasts,
    )))
}

pub async fn revoke(
    State(app): State<App>,
    admin: Admin,
    Path(id): Path<String>,
) -> Answer<StatusCode> {
    let id = number(&id)?;
    super::change(&app, admin, move |change, actor| {
        let (role, note, revoked): (Role, String, bool) = change
            .query_row(
                "SELECT role, note, revoked_at IS NOT NULL FROM token
                 WHERE id = ?1 AND kind = 'invite'",
                [id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()?
            .ok_or(ErrorCode::NotFound)?;
        may_invite(actor, role)?;
        if !revoked {
            change.execute(
                "UPDATE token SET revoked_at = ?2 WHERE id = ?1",
                (id, now()),
            )?;
            audit(change, &actor.name, "invite_revoked", &note)?;
        }
        Ok(())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}
