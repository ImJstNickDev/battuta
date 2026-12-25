//! Passkeys: a way in without a name and a password. Never the only one, because they stop
//! working when the address of the installation changes.

use std::{
    collections::{HashMap, VecDeque},
    sync::{Mutex, PoisonError},
};

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
    response::Response,
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rusqlite::OptionalExtension as _;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::Value;
use url::Url;
use webauthn_rs::{
    Webauthn, WebauthnBuilder,
    prelude::{DiscoverableAuthentication, DiscoverableKey, Passkey, PasskeyRegistration, Uuid},
};

use super::{
    limits::Client,
    prove_again,
    sessions::{self, device},
};
use crate::{
    app::{App, Body, now, random_text},
    error::{Answer, ApiError},
    guard::Signed,
    wire::{ErrorCode, PasskeyAnswer, PasskeyQuestion, PasskeyRequest, PasskeyRow},
};

/// Milliseconds to answer a question.
const LASTS: i64 = 5 * 60_000;
/// Questions open at the same time. The page asks for one as soon as it opens, and a whole school
/// can stand behind one address.
const OPEN: usize = 3000;
const LONGEST_NAME: usize = 40;
/// For one person.
const MOST: u8 = 20;

/// Nothing when the installation has a number for an address: passkeys want a name.
pub fn relying_party(address: &Url) -> Option<Webauthn> {
    let builder = WebauthnBuilder::new(address.domain()?, address).ok()?;
    builder.rp_name("Battuta").build().ok()
}

pub type SignIn = DiscoverableAuthentication;
/// Whose passkey it is going to be.
pub type Add = (i64, PasskeyRegistration);

struct Open<T> {
    id: String,
    from: String,
    until: i64,
    question: T,
}

/// Questions without an answer, the oldest first. When there are too many, whoever has the most
/// loses the oldest of theirs.
pub struct Questions<T>(Mutex<VecDeque<Open<T>>>);

impl<T> Default for Questions<T> {
    fn default() -> Self {
        Self(Mutex::default())
    }
}

impl<T> Questions<T> {
    fn ask(&self, from: &str, question: T, now: i64) -> String {
        let id = random_text::<16>();
        let mut open = self.lock();
        open.retain(|open| open.until > now);
        if open.len() >= OPEN {
            let mut each = HashMap::<_, usize>::new();
            for open in &*open {
                *each.entry(&open.from).or_default() += 1;
            }
            let most = each.values().max();
            let oldest = open.iter().position(|open| each.get(&open.from) == most);
            oldest.and_then(|oldest| open.remove(oldest));
        }
        open.push_back(Open {
            id: id.clone(),
            from: from.to_owned(),
            until: now + LASTS,
            question,
        });
        id
    }

    /// Each question can be answered once.
    fn take(&self, id: &str, now: i64) -> Option<T> {
        let mut open = self.lock();
        let place = open.iter().position(|open| open.id == id)?;
        let found = open.remove(place)?;
        (found.until > now).then_some(found.question)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, VecDeque<Open<T>>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn webauthn(app: &App) -> Result<&Webauthn, ErrorCode> {
    app.accounts.webauthn.as_ref().ok_or(ErrorCode::NotFound)
}

fn broken(error: impl std::fmt::Display) -> ApiError {
    ApiError::Internal(error.to_string())
}

fn asked(id: String, options: impl Serialize) -> Answer<Json<PasskeyQuestion>> {
    let options = serde_json::to_value(options).map_err(broken)?;
    Ok(Json(PasskeyQuestion { id, options }))
}

fn credential<T: DeserializeOwned>(answer: Value) -> Result<T, ErrorCode> {
    serde_json::from_value(answer).map_err(|_| ErrorCode::BadRequest)
}

pub async fn ask_sign_in(State(app): State<App>, client: Client) -> Answer<Json<PasskeyQuestion>> {
    let (mut options, state) = webauthn(&app)?
        .start_discoverable_authentication()
        .map_err(broken)?;
    // The library thinks of suggestions below a field; the page decides how it asks.
    options.mediation = None;
    let id = app.accounts.questions.ask(&client.network, state, now());
    asked(id, options)
}

pub async fn sign_in(
    State(app): State<App>,
    client: Client,
    Path(id): Path<String>,
    Body(answer): Body<PasskeyAnswer>,
) -> Answer<Response> {
    let webauthn = webauthn(&app)?;
    let answer = credential(answer.credential)?;
    let state = app.accounts.questions.take(&id, now());
    let state = state.ok_or(ErrorCode::Expired)?;
    let (person, key) = webauthn
        .identify_discoverable_authentication(&answer)
        .map_err(|_| ErrorCode::WrongCredentials)?;
    let (person, key) = (person.into_bytes(), key.to_vec());
    let wanted = key.clone();
    let (user, suspended, stored) = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    "SELECT user.id, user.suspended, passkey.credential FROM passkey
                     JOIN user ON user.id = passkey.user
                     WHERE passkey.id = ?1 AND user.handle = ?2",
                    (wanted, person),
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get::<_, bool>(1)?,
                            row.get::<_, String>(2)?,
                        ))
                    },
                )
                .optional()
        })
        .await?
        .ok_or(ErrorCode::WrongCredentials)?;
    let mut passkey: Passkey = serde_json::from_str(&stored).map_err(broken)?;
    let result = webauthn
        .finish_discoverable_authentication_v2(&answer, state, DiscoverableKey::from(&passkey))
        .map_err(|error| {
            tracing::debug!(%error, "passkey refused");
            ErrorCode::WrongCredentials
        })?;
    if suspended {
        return Err(ErrorCode::Suspended.into());
    }
    passkey.update_credential(&result);
    let updated = serde_json::to_string(&passkey).map_err(broken)?;
    let entered = app
        .db
        .write(move |change| {
            // Removed in the meantime, it opens nothing.
            let known = change.execute(
                "UPDATE passkey SET credential = ?2, used_at = ?3 WHERE id = ?1",
                (key, updated, now()),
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

pub async fn list(State(app): State<App>, signed: Signed) -> Answer<Json<Vec<PasskeyRow>>> {
    let rows = app
        .db
        .read(move |connection| {
            connection
                .prepare(
                    "SELECT id, name, created_at, used_at FROM passkey
                     WHERE user = ?1 ORDER BY created_at",
                )?
                .query_map([signed.id], |row| {
                    Ok(PasskeyRow {
                        id: URL_SAFE_NO_PAD.encode(row.get::<_, Vec<u8>>(0)?),
                        name: row.get(1)?,
                        created_at: row.get(2)?,
                        used_at: row.get(3)?,
                    })
                })?
                .collect()
        })
        .await?;
    Ok(Json(rows))
}

pub async fn ask_new(
    State(app): State<App>,
    signed: Signed,
    client: Client,
    Body(request): Body<PasskeyRequest>,
) -> Answer<Json<PasskeyQuestion>> {
    let webauthn = webauthn(&app)?;
    // It opens the account for good, also after the password has changed.
    prove_again(&app, &signed, &client, &request.password).await?;
    let (handle, known) = app
        .db
        .read(move |connection| {
            let handle: [u8; 16] = connection.query_row(
                "SELECT handle FROM user WHERE id = ?1",
                [signed.id],
                |row| row.get(0),
            )?;
            let known: Vec<Vec<u8>> = connection
                .prepare("SELECT id FROM passkey WHERE user = ?1")?
                .query_map([signed.id], |row| row.get(0))?
                .collect::<Result<_, _>>()?;
            Ok((handle, known))
        })
        .await?;
    if known.len() >= usize::from(MOST) {
        return Err(ErrorCode::Full.into());
    }
    let (options, state) = webauthn
        .start_passkey_registration(
            Uuid::from_bytes(handle),
            &signed.name,
            &signed.name,
            Some(known),
        )
        .map_err(broken)?;
    let from = signed.id.to_string();
    let question = (signed.id, state);
    let id = app.accounts.new_passkeys.ask(&from, question, now());
    let mut asked = asked(id, options)?;
    // Only a passkey that keeps the person with it can sign in without a name.
    let wanted = &mut asked.options["publicKey"]["authenticatorSelection"];
    wanted["residentKey"] = "required".into();
    wanted["requireResidentKey"] = true.into();
    Ok(asked)
}

pub async fn add(
    State(app): State<App>,
    signed: Signed,
    client: Client,
    Path(id): Path<String>,
    Body(answer): Body<PasskeyAnswer>,
) -> Answer<Json<PasskeyRow>> {
    let webauthn = webauthn(&app)?;
    let name = label(answer.name.as_deref(), &client.agent);
    let answer = credential(answer.credential)?;
    let state = match app.accounts.new_passkeys.take(&id, now()) {
        Some((user, state)) if user == signed.id => state,
        _ => return Err(ErrorCode::Expired.into()),
    };
    let passkey = webauthn
        .finish_passkey_registration(&answer, &state)
        .map_err(|error| {
            tracing::debug!(%error, "new passkey refused");
            ErrorCode::BadRequest
        })?;
    let stored = serde_json::to_string(&passkey).map_err(broken)?;
    let key = passkey.cred_id().clone();
    let row = PasskeyRow {
        id: URL_SAFE_NO_PAD.encode(&key),
        name,
        created_at: now(),
        used_at: None,
    };
    let new = row.clone();
    let user = signed.id;
    let added = signed
        .write(&app, move |change| {
            // Counted again: many questions can be open at once.
            change.execute(
                "INSERT INTO passkey (id, user, name, credential, created_at)
                 SELECT ?1, ?2, ?3, ?4, ?5
                 WHERE (SELECT count(*) FROM passkey WHERE user = ?2) < ?6
                 ON CONFLICT DO NOTHING",
                (key, user, new.name, stored, new.created_at, MOST),
            )
        })
        .await?;
    if added == 0 {
        return Err(ErrorCode::BadRequest.into());
    }
    Ok(Json(row))
}

pub async fn remove(
    State(app): State<App>,
    signed: Signed,
    Path(id): Path<String>,
) -> Answer<StatusCode> {
    let key = URL_SAFE_NO_PAD
        .decode(id)
        .map_err(|_| ErrorCode::NotFound)?;
    let user = signed.id;
    let removed = signed
        .write(&app, move |change| {
            change.execute(
                "DELETE FROM passkey WHERE id = ?1 AND user = ?2",
                (key, user),
            )
        })
        .await?;
    if removed == 0 {
        return Err(ErrorCode::NotFound.into());
    }
    Ok(StatusCode::NO_CONTENT)
}

/// What its person calls a passkey, or else the browser that made it.
fn label(name: Option<&str>, agent: &str) -> String {
    let words: Vec<_> = name.unwrap_or_default().split_whitespace().collect();
    let own: String = words
        .join(" ")
        .chars()
        .filter(|letter| !letter.is_control())
        .take(LONGEST_NAME)
        .collect();
    [own, device(agent)]
        .into_iter()
        .find(|name| !name.is_empty())
        .unwrap_or_else(|| "Passkey".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn questions_expire_and_are_answered_once() {
        let questions = Questions::default();
        let id = questions.ask("a", (), 0);
        assert!(questions.take(&id, LASTS - 1).is_some());
        assert!(questions.take(&id, LASTS - 1).is_none());
        let id = questions.ask("a", (), 0);
        assert!(questions.take(&id, LASTS).is_none());
    }

    #[test]
    fn one_network_does_not_push_out_the_others() {
        let questions = Questions::default();
        let first = questions.ask("a", (), 0);
        for _ in 0..OPEN * 2 {
            questions.ask("b", (), 0);
        }
        assert_eq!(questions.lock().len(), OPEN);
        // Not even from as many networks as somebody can get hold of.
        for number in 0..OPEN * 2 {
            questions.ask(&(number % 500).to_string(), (), 0);
        }
        assert!(questions.take(&first, 0).is_some());
        for number in 0..OPEN * 2 {
            questions.ask(&number.to_string(), (), 0);
        }
        assert_eq!(questions.lock().len(), OPEN);
    }

    #[test]
    fn a_number_for_an_address_has_no_passkeys() {
        let address = "http://127.0.0.1:8420".parse().expect("an address");
        assert!(relying_party(&address).is_none());
    }
}
