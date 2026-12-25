//! Settings of the installation, and the sentences that nobody wants to see.

use axum::{Json, extract::State, http::StatusCode};
use rusqlite::Connection;

use super::audit;
use crate::{
    accounts::is_language,
    app::{App, Body},
    error::Answer,
    guard::Admin,
    wire::{ErrorCode, HiddenChange, Platform},
};

/// A name, an address, and a line about when to write.
const LONGEST_CONTACT: usize = 300;

/// Hidden sentences in one language. Every page gets all of them when it opens.
const MOST_HIDDEN: i64 = 2000;

fn stored(connection: &Connection) -> rusqlite::Result<Platform> {
    connection.query_row(
        "SELECT guests, boards, language, password, contact FROM platform",
        [],
        |row| {
            Ok(Platform {
                guests: row.get(0)?,
                boards: row.get(1)?,
                language: row.get(2)?,
                password: row.get(3)?,
                contact: row.get(4)?,
            })
        },
    )
}

pub async fn read(State(app): State<App>, _: Admin) -> Answer<Json<Platform>> {
    Ok(Json(app.db.read(stored).await?))
}

pub async fn change(
    State(app): State<App>,
    admin: Admin,
    Body(mut wanted): Body<Platform>,
) -> Answer<Json<Platform>> {
    wanted.contact = wanted.contact.trim().into();
    if wanted.contact.chars().count() > LONGEST_CONTACT {
        return Err(ErrorCode::BadRequest.into());
    }
    if !(8..=64).contains(&wanted.password) || !is_language(&wanted.language) {
        return Err(ErrorCode::BadRequest.into());
    }
    let platform = super::change(&app, admin, move |change, actor| {
        let now = stored(change)?;
        let note = |action, subject: &str| audit(change, &actor.name, action, subject);
        if wanted.guests != now.guests {
            note(
                if wanted.guests {
                    "guests_on"
                } else {
                    "guests_off"
                },
                "",
            )?;
        }
        if wanted.boards != now.boards {
            note(
                if wanted.boards {
                    "boards_on"
                } else {
                    "boards_off"
                },
                "",
            )?;
        }
        if wanted.language != now.language {
            note("language", &wanted.language)?;
        }
        if wanted.password != now.password {
            note("password", &wanted.password.to_string())?;
        }
        if wanted.contact != now.contact {
            note("contact", &wanted.contact)?;
        }
        change.execute(
            "UPDATE platform
             SET guests = ?1, boards = ?2, language = ?3, password = ?4, contact = ?5",
            (
                wanted.guests,
                wanted.boards,
                &wanted.language,
                wanted.password,
                &wanted.contact,
            ),
        )?;
        Ok(wanted)
    })
    .await?;
    Ok(Json(platform))
}

pub async fn hide(
    State(app): State<App>,
    admin: Admin,
    Body(wanted): Body<HiddenChange>,
) -> Answer<StatusCode> {
    let sound = (1..=64).contains(&wanted.code.len())
        && wanted.code.bytes().all(|byte| byte.is_ascii_graphic());
    if !sound || !is_language(&wanted.language) {
        return Err(ErrorCode::BadRequest.into());
    }
    super::change(&app, admin, move |change, actor| {
        let (sql, action) = if wanted.hidden {
            (
                "INSERT OR IGNORE INTO hidden (language, code) VALUES (?1, ?2)",
                "sentence_hidden",
            )
        } else {
            (
                "DELETE FROM hidden WHERE language = ?1 AND code = ?2",
                "sentence_shown",
            )
        };
        let hidden: i64 = change.query_row(
            "SELECT count(*) FROM hidden WHERE language = ?1",
            [&wanted.language],
            |row| row.get(0),
        )?;
        if wanted.hidden && hidden >= MOST_HIDDEN {
            return Err(ErrorCode::Full.into());
        }
        if change.execute(sql, (&wanted.language, &wanted.code))? > 0 {
            let subject = format!("{} {}", wanted.language, wanted.code);
            audit(change, &actor.name, action, &subject)?;
        }
        Ok(())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}
