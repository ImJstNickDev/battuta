//! Backups: one every night, one whenever somebody asks, and the way to take them home.

use std::{fs, io::Read as _, time::Duration};

use axum::{
    Json,
    body::{Body, Bytes},
    extract::{Path, State},
    http::header,
    response::{IntoResponse, Response},
};
use http_body_util::channel::{Channel, Sender};
use tokio::time;

use super::audit;
use crate::{
    app::{App, now},
    db::{self, Db, DbError},
    error::{Answer, ApiError},
    guard::Admin,
    races,
    wire::{BackupKind, BackupRow, Backups, ErrorCode, Role},
};

const HOUR: i64 = 60 * 60 * 1000;
/// Three in the morning in UTC. It stops nobody who is typing, so it does not have to be night
/// everywhere.
const QUIET: i64 = 3 * HOUR;
const PIECE: usize = 64 * 1024;

pub async fn list(State(app): State<App>, _: Admin) -> Answer<Json<Backups>> {
    Ok(Json(app.db.backups().await?))
}

pub async fn make(State(app): State<App>, Admin(actor): Admin) -> Answer<Json<BackupRow>> {
    let made = app.db.backup(BackupKind::Hand).await?;
    let name = made.name.clone();
    app.db
        .write(move |change| audit(change, &actor.name, "backup_made", &name))
        .await?;
    Ok(Json(made))
}

/// For the owner alone: it holds everything about everybody.
pub async fn download(
    State(app): State<App>,
    Admin(actor): Admin,
    Path(name): Path<String>,
) -> Answer<Response> {
    if actor.role != Role::Owner {
        return Err(ErrorCode::Forbidden.into());
    }
    let file = app
        .db
        .open_backup(name.clone())
        .await?
        .ok_or(ErrorCode::NotFound)?;
    let size = file
        .metadata()
        .map_err(|error| ApiError::Internal(error.to_string()))?
        .len();
    let headers = [
        (header::CONTENT_TYPE, "application/vnd.sqlite3".to_owned()),
        (header::CONTENT_LENGTH, size.to_string()),
        (
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"{name}\""),
        ),
    ];
    app.db
        .write(move |change| audit(change, &actor.name, "backup_downloaded", &name))
        .await?;
    // A piece at a time: the file can be larger than the memory.
    let (sender, body) = Channel::new(2);
    tokio::spawn(send(file, sender));
    Ok((headers, Body::new(body)).into_response())
}

async fn send(mut file: fs::File, mut to: Sender<Bytes, DbError>) {
    loop {
        let read = db::blocking(move || {
            let mut piece = Vec::with_capacity(PIECE);
            (&file).take(PIECE as u64).read_to_end(&mut piece)?;
            Ok((file, piece))
        });
        match read.await {
            Ok((_, piece)) if piece.is_empty() => return,
            Ok((rest, piece)) => {
                file = rest;
                if to.send_data(piece.into()).await.is_err() {
                    return;
                }
            }
            Err(error) => {
                tracing::error!(%error, "a backup could not be sent");
                to.abort(error);
                return;
            }
        }
    }
}

/// Makes the backup of every night, or as soon as it can when the server was off. What has grown
/// too old goes away first.
pub async fn every_night(db: Db) {
    // Looking every hour rather than sleeping until the time comes: a computer that was asleep, or
    // whose clock has changed, gets its backup too, and a failure is tried again.
    let mut hours = time::interval_at(
        // The first requests after a start have the disk for themselves.
        time::Instant::now() + Duration::from_mins(1),
        Duration::from_hours(1),
    );
    loop {
        hours.tick().await;
        if let Err(error) = races::forget_old(&db).await {
            tracing::error!(%error, "old challenges could not be erased");
        }
        // In case the server that erased something stopped before the log was empty.
        if let Err(error) = db.forget_deleted().await {
            tracing::error!(%error, "the log of the database could not be emptied");
        }
        let made = async {
            let rows = db.backups().await?.rows;
            if due(&rows, now()) {
                db.backup(BackupKind::Night).await?;
            }
            Ok::<_, DbError>(())
        };
        if let Err(error) = made.await {
            tracing::error!(%error, "the backup of this night failed: trying again in an hour");
        }
    }
}

/// Whether no night has made a copy since the last quiet hour.
fn due(rows: &[BackupRow], now: i64) -> bool {
    let quiet = (now - QUIET).div_euclid(24 * HOUR) * 24 * HOUR + QUIET;
    !rows
        .iter()
        .any(|row| row.kind == BackupKind::Night && (quiet..=now).contains(&row.at))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_backup_for_each_night() {
        let row = |kind, at| BackupRow {
            name: String::new(),
            kind,
            size: 0,
            at,
        };
        let day = 24 * HOUR;
        let three = 20_000 * day + QUIET;
        let night = |at| row(BackupKind::Night, at);
        assert!(due(&[], three));
        assert!(due(&[night(three - 1)], three));
        assert!(!due(&[night(three - 1)], three - 1));
        assert!(!due(&[night(three)], three + day - 1));
        assert!(due(&[night(three)], three + day));
        // One made by hand does not count, nor one from a clock that was wrong.
        assert!(due(&[row(BackupKind::Hand, three)], three));
        assert!(due(&[night(three + 30 * day)], three));
    }
}
