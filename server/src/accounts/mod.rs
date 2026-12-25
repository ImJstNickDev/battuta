//! Accounts: first start, sign in, invites, passwords, passkeys, sessions.

pub mod browsers;
mod limits;
pub mod names;
mod passkeys;
pub mod passwords;
pub mod sessions;
pub mod setup;
#[cfg(test)]
mod tests;
pub mod tokens;

use std::{error::Error, sync::Once};

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, State},
    http::StatusCode,
    response::{IntoResponse as _, Response},
    routing::{delete, get, post},
};
use rusqlite::{Connection, OptionalExtension as _, Transaction, TransactionBehavior};
use webauthn_rs::Webauthn;

use self::{
    browsers::Mark,
    limits::{Brake, Client, Try},
    names::Name,
    passwords::{Check, Hasher},
    tokens::Kind,
};
use crate::{
    admin::audit,
    app::{App, Body, now, random, random_text, sha256, to_the_end},
    config::Config,
    db,
    error::{Answer, ApiError},
    guard::Signed,
    wire::{
        ErrorCode, JoinRequest, LeaveRequest, LoginRequest, NameRequest, PasswordRequest,
        ResetRequest, Role, SetupRequest, TokenInfo, TokenKind, TokenRequest,
    },
};

/// Failures before the first wait. A whole class can share one address.
const FREE_FOR_NAME: u32 = 5;
const FREE_FOR_ADDRESS: u32 = 20;

/// Nothing sent here is long, and most of it comes from people who are not signed in.
const LONGEST_BODY: usize = 64 * 1024;

/// What accounts keep in memory.
pub struct Accounts {
    names: Brake,
    addresses: Brake,
    hasher: Hasher,
    questions: passkeys::Questions<passkeys::SignIn>,
    /// Apart from the others, so that no stranger can push them out.
    new_passkeys: passkeys::Questions<passkeys::Add>,
    webauthn: Option<Webauthn>,
}

pub fn routes() -> Router<App> {
    Router::new()
        .route("/setup", post(set_up))
        .route("/login", post(login))
        .route("/logout", post(logout))
        .route("/token", post(token))
        .route("/join", post(join))
        .route("/reset", post(reset))
        .route("/name", post(rename))
        .route("/password", post(password))
        .route("/leave", post(leave))
        .route("/sessions", get(sessions::list))
        .route("/sessions/{id}", delete(sessions::close))
        .route("/passkeys", get(passkeys::list).post(passkeys::ask_new))
        .route(
            "/passkeys/{id}",
            post(passkeys::add).delete(passkeys::remove),
        )
        .route("/passkeys/login", post(passkeys::ask_sign_in))
        .route("/passkeys/login/{id}", post(passkeys::sign_in))
        .layer(DefaultBodyLimit::max(LONGEST_BODY))
}

impl Accounts {
    pub fn new(config: &Config, clock: fn() -> i64) -> Self {
        Self {
            names: Brake::new(FREE_FOR_NAME, clock),
            addresses: Brake::new(FREE_FOR_ADDRESS, clock),
            hasher: Hasher::default(),
            questions: passkeys::Questions::default(),
            new_passkeys: passkeys::Questions::default(),
            webauthn: passkeys::relying_party(&config.public_url),
        }
    }

    /// Before looking for the name or the code that somebody has written.
    pub fn guess(&self, what: &str, user: i64) -> Answer<Guess<'_>> {
        // No name has a line feed.
        let made = self.names.count(&format!("\n{what} {user}"));
        Ok(Guess(&self.names, made.map_err(ApiError::Wait)?))
    }

    /// Compares a password with a hash, or with nothing if nobody has that name: the answer takes
    /// as long. A try counts for all of `whose` before it is made, and is taken back if it was no
    /// failure. What comes back is a newer hash, if there has to be one.
    async fn prove(
        &self,
        client: &Client,
        whose: &[(&Brake, &str)],
        password: &str,
        stored: Option<String>,
    ) -> Answer<Option<String>> {
        let mut tries = Vec::new();
        let forgive = |tries: &[(&Brake, Try)]| {
            for (brake, made) in tries {
                brake.forgive(made);
            }
        };
        for (brake, key) in whose {
            match brake.count(key) {
                Ok(made) => tries.push((*brake, made)),
                Err(wait) => {
                    forgive(&tries);
                    return Err(ApiError::Wait(wait));
                }
            }
        }
        let check = self.hasher.check(&client.network, password, stored).await;
        if !matches!(check, Ok(Check::Wrong)) {
            forgive(&tries);
        }
        match check? {
            Check::Wrong => Err(ErrorCode::WrongCredentials.into()),
            Check::Right => Ok(None),
            Check::Renewed(hash) => Ok(Some(hash)),
        }
    }
}

/// Something that a person can ask again and again, to find out by trying what nobody tells them:
/// who is here, or where a race is. Only a "there is none" counts.
pub struct Guess<'a>(&'a Brake, Try);

impl Guess<'_> {
    pub fn was_right(self) {
        self.0.forgive(&self.1);
    }
}

async fn set_up(
    State(app): State<App>,
    client: Client,
    Body(request): Body<SetupRequest>,
) -> Answer<Response> {
    if app.db.read(setup::has_owner).await? {
        return Err(ErrorCode::NotFound.into());
    }
    known(&app, &[Kind::Setup], &request.token).await?;
    if !is_language(&request.language) {
        return Err(ErrorCode::BadRequest.into());
    }
    let name = free_name(&app, &request.name).await?;
    let hash = new_password(&app, &client, &request.password, &name.shown).await?;
    let folder = app.config.data.clone();
    let entered = app
        .db
        .write(move |change| {
            if setup::has_owner(change)? {
                return Ok(Err(ErrorCode::NotFound));
            }
            if tokens::redeem(change, Kind::Setup, &request.token)?.is_none() {
                return Ok(Err(ErrorCode::BadToken));
            }
            change.execute("DELETE FROM token WHERE kind = 'setup'", [])?;
            change.execute("UPDATE platform SET language = ?1", [&request.language])?;
            let user = insert(change, &name, Role::Owner, &hash)?;
            audit(change, &name.shown, "setup", &name.shown)?;
            let entered = sessions::enter(change, user, &client)?;
            // In here, because whoever asked may be gone before the answer.
            setup::forget(&folder);
            Ok(Ok(entered))
        })
        .await??;
    Ok(sessions::welcome(&app, entered))
}

async fn login(
    State(app): State<App>,
    client: Client,
    Body(request): Body<LoginRequest>,
) -> Answer<Response> {
    let folded = names::fold(&request.name);
    let wanted = folded.clone();
    let found = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    "SELECT user.id, user.suspended, password.changed_at, password.hash FROM user
                     JOIN password ON password.user = user.id WHERE user.folded = ?1",
                    [wanted],
                    |row| {
                        let person: (i64, bool, i64) = (row.get(0)?, row.get(1)?, row.get(2)?);
                        Ok((person, row.get(3)?))
                    },
                )
                .optional()
        })
        .await?;
    let (person, stored): (_, Option<String>) = found.unzip();
    let accounts = &app.accounts;
    let mark = client.mark.as_ref().zip(stored.as_ref());
    let known = mark.and_then(|(mark, stored)| mark.fits(stored).then(|| mark.key()));
    let whose = match &known {
        Some(browser) => vec![(&accounts.names, browser.as_str())],
        None => vec![
            (&accounts.addresses, client.address.as_str()),
            (&accounts.names, folded.as_str()),
        ],
    };
    let renewed = accounts
        .prove(&client, &whose, &request.password, stored)
        .await;
    if known.is_none() && client.hidden && matches!(renewed, Err(ApiError::Wait(_))) {
        static ONCE: Once = Once::new();
        ONCE.call_once(|| {
            tracing::warn!(
                "sign-in attempts from a private address are being slowed down. If they come from \
                 the internet, the proxy hides their real addresses and they all share one limit: \
                 see \"Visitors over IPv6\" in docs/install.md"
            );
        });
    }
    let renewed = renewed?;
    let (user, suspended, changed_at) = person.ok_or(ErrorCode::WrongCredentials)?;
    if suspended {
        return Err(ErrorCode::Suspended.into());
    }
    let entered = app
        .db
        .write(move |change| {
            // The password may have changed while this one was compared: then it is too late.
            let known = change.execute(
                "UPDATE password SET hash = coalesce(?1, hash) WHERE user = ?2 AND changed_at = ?3",
                (renewed, user, changed_at),
            )?;
            if known == 0 {
                return Ok(None);
            }
            sessions::enter(change, user, &client).map(Some)
        })
        .await?
        .ok_or(ErrorCode::WrongCredentials)?;
    Ok(sessions::welcome(&app, entered))
}

/// Works for whoever is not signed in too: the cookie goes away in any case.
async fn logout(State(app): State<App>, client: Client) -> Answer<Response> {
    if let Some(session) = client.session {
        app.db
            .write(move |change| change.execute("DELETE FROM session WHERE hash = ?1", [session]))
            .await?;
    }
    Ok(sessions::goodbye(&app))
}

async fn token(
    State(app): State<App>,
    Body(request): Body<TokenRequest>,
) -> Answer<Json<TokenInfo>> {
    let kinds = &[Kind::Invite, Kind::Reset, Kind::Setup];
    let (kind, name) = known(&app, kinds, &request.token).await?;
    let kind = match kind {
        Kind::Setup => TokenKind::Setup,
        Kind::Invite => TokenKind::Invite,
        Kind::Reset => TokenKind::Reset,
    };
    Ok(Json(TokenInfo { kind, name }))
}

async fn join(
    State(app): State<App>,
    client: Client,
    Body(request): Body<JoinRequest>,
) -> Answer<Response> {
    known(&app, &[Kind::Invite], &request.token).await?;
    // Or one invite would be enough to find out who is here, name by name.
    let guess = format!("\njoin {}", client.address);
    let guess = app.accounts.addresses.count(&guess);
    let guess = guess.map_err(ApiError::Wait)?;
    let name = free_name(&app, &request.name).await;
    if !matches!(name, Err(ApiError::Refused(ErrorCode::NameTaken))) {
        app.accounts.addresses.forgive(&guess);
    }
    let name = name?;
    let hash = new_password(&app, &client, &request.password, &name.shown).await?;
    let entered = app
        .db
        .write(move |change| {
            // Again, now that nobody else can write: two people may want the same name.
            if is_taken(change, &name, None)? {
                return Ok(Err(ErrorCode::NameTaken));
            }
            let Some(invite) = tokens::redeem(change, Kind::Invite, &request.token)? else {
                return Ok(Err(ErrorCode::BadToken));
            };
            let user = insert(change, &name, invite.role.unwrap_or(Role::User), &hash)?;
            change.execute(
                "INSERT INTO joined (user, token) VALUES (?1, ?2)",
                (user, invite.id),
            )?;
            audit(change, &name.shown, "join", &name.shown)?;
            sessions::enter(change, user, &client).map(Ok)
        })
        .await??;
    Ok(sessions::welcome(&app, entered))
}

async fn reset(
    State(app): State<App>,
    client: Client,
    Body(request): Body<ResetRequest>,
) -> Answer<Response> {
    let (_, name) = known(&app, &[Kind::Reset], &request.token).await?;
    let name = name.ok_or(ErrorCode::BadToken)?;
    let hash = new_password(&app, &client, &request.password, &name).await?;
    // Whoever has the link gets in from here, also while strangers guess.
    let mark = Mark::new(&hash);
    app.db
        .write(move |change| {
            let link = tokens::redeem(change, Kind::Reset, &request.token)?;
            let Some((link, user)) = link.and_then(|link| Some((link.id, link.user?))) else {
                return Ok(Err(ErrorCode::BadToken));
            };
            change_password(change, user, &hash, None)?;
            // Whoever had a link before this one may have left a passkey behind.
            change.execute("DELETE FROM passkey WHERE user = ?1", [user])?;
            change.execute(
                "UPDATE password SET given_at = ?2, given_by = (
                     SELECT user.name FROM token JOIN user ON user.id = token.created_by
                     WHERE token.id = ?3
                 ) WHERE user = ?1",
                (user, now(), link),
            )?;
            audit(change, &name, "reset", &name)?;
            Ok(Ok(()))
        })
        .await??;
    let mut response = StatusCode::NO_CONTENT.into_response();
    sessions::remember(&app, &mark, &mut response);
    Ok(response)
}

/// The old name is free again at once. The answer is the new one, as it was kept.
async fn rename(
    State(app): State<App>,
    signed: Signed,
    client: Client,
    Body(request): Body<NameRequest>,
) -> Answer<Json<String>> {
    let name = names::read(&request.name).ok_or(ErrorCode::BadName)?;
    let changed_at = prove_again(&app, &signed, &client, &request.password).await?;
    // Counted also when it works: it must not say who is here, name by name, nor fill the audit.
    let whose = format!("\nname {}", signed.id);
    let counted = app.accounts.names.count(&whose);
    counted.map_err(ApiError::Wait)?;
    let shown = name.shown.clone();
    app.db
        .write(move |change| {
            if !still(change, &signed, changed_at)? {
                return Ok(Err(ErrorCode::WrongCredentials));
            }
            if name.shown == signed.name {
                return Ok(Ok(()));
            }
            // One's own name, only written in another way, is not taken.
            if is_taken(change, &name, Some(signed.id))? {
                return Ok(Err(ErrorCode::NameTaken));
            }
            change.execute(
                "UPDATE user SET name = ?2, folded = ?3 WHERE id = ?1",
                (signed.id, &name.shown, &name.folded),
            )?;
            audit(change, &signed.name, "renamed", &name.shown).map(Ok)
        })
        .await??;
    Ok(Json(shown))
}

async fn password(
    State(app): State<App>,
    signed: Signed,
    client: Client,
    Body(request): Body<PasswordRequest>,
) -> Answer<Response> {
    let changed_at = prove_again(&app, &signed, &client, &request.current).await?;
    let hash = new_password(&app, &client, &request.password, &signed.name).await?;
    let mark = Mark::new(&hash);
    // Somebody may have a copy of the cookie of this browser too.
    let secret = random_text::<32>();
    let session = sha256(&secret);
    let changed = app
        .db
        .write(move |change| {
            let still = still(change, &signed, changed_at)?;
            if still {
                change_password(change, signed.id, &hash, Some(signed.session))?;
                move_session(change, signed.session, session)?;
            }
            Ok(still)
        })
        .await?;
    if !changed {
        return Err(ErrorCode::WrongCredentials.into());
    }
    let mut response = StatusCode::NO_CONTENT.into_response();
    sessions::renew(&app, &secret, &mut response);
    sessions::remember(&app, &mark, &mut response);
    Ok(response)
}

async fn leave(
    State(app): State<App>,
    signed: Signed,
    client: Client,
    Body(request): Body<LeaveRequest>,
) -> Answer<Response> {
    if signed.role == Role::Owner {
        return Err(ErrorCode::OwnerStays.into());
    }
    let changed_at = prove_again(&app, &signed, &client, &request.password).await?;
    to_the_end(async move {
        let left = app
            .db
            .write(move |change| erase(change, &signed, changed_at))
            .await?;
        if !left {
            return Err(ErrorCode::WrongCredentials.into());
        }
        app.db.forget_deleted().await?;
        Ok(sessions::goodbye(&app))
    })
    .await
}

/// Everything about a person, except their name in the audit, where it stays for half a year.
fn erase(change: &Transaction<'_>, signed: &Signed, changed_at: i64) -> rusqlite::Result<bool> {
    if !still(change, signed, changed_at)? {
        return Ok(false);
    }
    // An administrator who has left lets nobody in any more.
    tokens::revoke_made_by(change, signed.id)?;
    // Everything else hangs from this row, and goes with it.
    change.execute("DELETE FROM user WHERE id = ?1", [signed.id])?;
    audit(change, &signed.name, "leave", &signed.name)?;
    Ok(true)
}

/// `battuta reset-link <name>`
pub fn reset_link(config: &Config, name: &str) -> Result<String, Box<dyn Error>> {
    if name.is_empty() {
        return Err("missing name: battuta reset-link <name>".into());
    }
    let mut connection = db::beside(&config.data)?;
    let change = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let (user, shown) = change
        .query_row(
            "SELECT id, name FROM user WHERE folded = ?1",
            [names::fold(name)],
            |row| Ok((row.get(0)?, row.get::<_, String>(1)?)),
        )
        .optional()?
        .ok_or_else(|| format!("no account is called \"{name}\""))?;
    let secret = tokens::create_reset(&change, user, None)?;
    audit(&change, "$ battuta reset-link", "reset_link", &shown)?;
    change.commit()?;
    Ok(tokens::address(&config.public_url, Kind::Reset, &secret))
}

/// What a link is for, and a name: whose password it changes, or who invites. Nobody can guess one,
/// so nothing is counted.
async fn known(app: &App, kinds: &'static [Kind], secret: &str) -> Answer<(Kind, Option<String>)> {
    let secret = secret.to_owned();
    app.db
        .read(move |connection| {
            for kind in kinds {
                let Some(token) = tokens::find(connection, *kind, &secret)? else {
                    continue;
                };
                let name = connection
                    .query_row(
                        "SELECT user.name FROM token
                         JOIN user ON user.id = coalesce(token.user, token.created_by)
                         WHERE token.id = ?1",
                        [token.id],
                        |row| row.get(0),
                    )
                    .optional()?;
                return Ok(Some((*kind, name)));
            }
            Ok(None)
        })
        .await?
        .ok_or_else(|| ErrorCode::BadToken.into())
}

/// Checks a name before anything is written.
async fn free_name(app: &App, name: &str) -> Answer<Name> {
    let name = names::read(name).ok_or(ErrorCode::BadName)?;
    let wanted = name.clone();
    if app
        .db
        .read(move |connection| is_taken(connection, &wanted, None))
        .await?
    {
        return Err(ErrorCode::NameTaken.into());
    }
    Ok(name)
}

async fn new_password(app: &App, client: &Client, password: &str, name: &str) -> Answer<String> {
    let shortest = app
        .db
        .read(|connection| {
            connection.query_row("SELECT password FROM platform", [], |row| row.get(0))
        })
        .await?;
    passwords::allowed(password, name, shortest)?;
    app.accounts.hasher.hash(&client.network, password).await
}

/// Whoever finds a browser left open must not be able to take the account. What comes back is for
/// `still`.
async fn prove_again(app: &App, signed: &Signed, client: &Client, password: &str) -> Answer<i64> {
    let user = signed.id;
    let stored = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    "SELECT hash, changed_at FROM password WHERE user = ?1",
                    [user],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
        })
        .await?;
    let (stored, changed_at) = stored.ok_or(ErrorCode::Unauthorized)?;
    // Apart from the failures of whoever signs in: a stranger who guesses must not keep this
    // person from changing the password. No name has a line feed.
    let whose = format!("\n{user}");
    app.accounts
        .prove(
            client,
            &[(&app.accounts.names, &whose)],
            password,
            Some(stored),
        )
        .await?;
    Ok(changed_at)
}

/// Comparing takes a while: a reset link, or another browser, may have shut this one out since.
fn still(change: &Transaction<'_>, signed: &Signed, changed_at: i64) -> rusqlite::Result<bool> {
    change.query_row(
        "SELECT EXISTS (SELECT 1 FROM session JOIN password ON password.user = session.user
         WHERE session.hash = ?1 AND password.changed_at = ?2)",
        (signed.session, changed_at),
        |row| row.get(0),
    )
}

/// Whether somebody else has this name, or one that looks like it.
fn is_taken(connection: &Connection, name: &Name, me: Option<i64>) -> rusqlite::Result<bool> {
    let mut others =
        connection.prepare_cached("SELECT folded, name FROM user WHERE id IS NOT ?1")?;
    let mut others = others.query([me])?;
    while let Some(other) = others.next()? {
        if other.get_ref(0)?.as_str()? == name.folded
            || names::outline(other.get_ref(1)?.as_str()?) == name.outline
        {
            return Ok(true);
        }
    }
    Ok(false)
}

/// The number is chosen at random, and never the one of somebody who has left: browsers, and pages
/// that are still open, know people by it. SQLite would give the last one again.
fn insert(change: &Transaction<'_>, name: &Name, role: Role, hash: &str) -> rusqlite::Result<i64> {
    let at = now();
    // JavaScript is exact up to 53 bits, and 0 is the guest.
    let user = (i64::from_le_bytes(random()) & ((1 << 53) - 1)).max(1);
    change.execute(
        "INSERT INTO user (id, handle, name, folded, role, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (user, random::<16>(), &name.shown, &name.folded, role, at),
    )?;
    change.execute(
        "INSERT INTO password (user, hash, changed_at) VALUES (?1, ?2, ?3)",
        (user, hash, at),
    )?;
    Ok(user)
}

/// Closes every session but one. A reset link still works afterwards: it is the way back for
/// somebody whose password was stolen, and the thief can change that password too.
fn change_password(
    change: &Transaction<'_>,
    user: i64,
    hash: &str,
    except: Option<[u8; 32]>,
) -> rusqlite::Result<()> {
    change.execute(
        "UPDATE password SET hash = ?1, changed_at = ?2 WHERE user = ?3",
        (hash, now(), user),
    )?;
    change.execute(
        "DELETE FROM session WHERE user = ?1 AND hash IS NOT ?2",
        (user, except),
    )?;
    Ok(())
}

/// Gives a session another cookie, with everything that hangs from it.
fn move_session(change: &Transaction<'_>, from: [u8; 32], to: [u8; 32]) -> rusqlite::Result<()> {
    change.execute(
        "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at)
         SELECT ?2, user, device, created_at, seen_at, expires_at FROM session WHERE hash = ?1",
        (from, to),
    )?;
    change.execute(
        "UPDATE reminder_browser SET session = ?2 WHERE session = ?1",
        (from, to),
    )?;
    change.execute("DELETE FROM session WHERE hash = ?1", [from])?;
    Ok(())
}

/// The code of a language, such as `it` or `pt-BR`. The page knows which ones it has.
pub fn is_language(code: &str) -> bool {
    let mut parts = code.split('-');
    let first = parts.next().unwrap_or_default();
    code.len() <= 16
        && matches!(first.len(), 2..=3)
        && first.bytes().all(|byte| byte.is_ascii_lowercase())
        && parts.all(|part| {
            matches!(part.len(), 2..=8) && part.bytes().all(|byte| byte.is_ascii_alphanumeric())
        })
}
