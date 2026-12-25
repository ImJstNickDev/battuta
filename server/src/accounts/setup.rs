//! First start: whoever can read the log, or enter the container, creates the owner.

use std::{error::Error, fs, io, io::Write as _, os::unix::fs::OpenOptionsExt as _, path::Path};

use rusqlite::Connection;
use url::Url;

use super::tokens::{self, Kind};
use crate::{
    app::{App, now},
    config::Config,
    error::ApiError,
};

const FILE: &str = "setup-token";

pub fn has_owner(connection: &Connection) -> rusqlite::Result<bool> {
    connection.query_row(
        "SELECT EXISTS (SELECT 1 FROM user WHERE role = 'owner')",
        [],
        |row| row.get(0),
    )
}

/// Before the server answers anybody: without an owner there has to be a token, and it stays the
/// same from one start to the next. What comes back is what the log should say.
pub async fn prepare(app: &App) -> Result<Option<String>, ApiError> {
    let folder = app.config.data.clone();
    let kept = kept(&folder);
    let secret = app
        .db
        .write(move |change| {
            if has_owner(change)? {
                return Ok(None);
            }
            if let Some(kept) = kept
                && tokens::find(change, Kind::Setup, &kept)?.is_some()
            {
                return Ok(Some(kept));
            }
            change.execute("DELETE FROM token WHERE kind = 'setup'", [])?;
            tokens::create(
                change,
                &tokens::New {
                    kind: Kind::Setup,
                    role: None,
                    user: None,
                    note: "",
                    uses: 1,
                    by: None,
                    // It lasts until it is used. The margin is for the clock, read again there.
                    lasts: i64::MAX / 2 - now(),
                },
            )
            .map(Some)
        })
        .await?;
    let Some(secret) = secret else {
        forget(&folder);
        return Ok(None);
    };
    keep(&folder, &secret).map_err(|error| ApiError::Internal(format!("{FILE}: {error}")))?;
    Ok(Some(invitation(&app.config.public_url, &secret)))
}

fn invitation(base: &Url, secret: &str) -> String {
    format!("to create the owner's account, open {base}setup and paste this token: {secret}")
}

fn kept(folder: &Path) -> Option<String> {
    let text = fs::read_to_string(folder.join(FILE)).ok()?;
    Some(text.trim().to_owned())
}

/// Written anew each time, so that only the server can read it whatever was there before.
fn keep(folder: &Path, secret: &str) -> io::Result<()> {
    forget(folder);
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(folder.join(FILE))?
        .write_all(secret.as_bytes())
}

/// Without its row in the database the file opens nothing: one that stays does no harm.
pub fn forget(folder: &Path) {
    if let Err(error) = fs::remove_file(folder.join(FILE))
        && error.kind() != io::ErrorKind::NotFound
    {
        tracing::warn!(%error, "cannot delete the file {FILE}");
    }
}

/// `battuta setup-token`
pub fn command(config: &Config) -> Result<String, Box<dyn Error>> {
    kept(&config.data)
        .map(|secret| invitation(&config.public_url, &secret))
        .ok_or_else(|| {
            let data = config.data.display();
            format!("no token in {data}: either the owner already exists or the server has never started")
                .into()
        })
}
