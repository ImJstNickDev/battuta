//! Passkeys: a way in without a name and a password. Never the only one, because they stop
//! working when the address of the installation changes.

use std::{
    collections::VecDeque,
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
/// Questions open at the same time: from everybody, and from one address.
const OPEN: usize = 300;
const OPEN_EACH: usize = 30;
const LONGEST_NAME: usize = 40;
/// For one person.
const MOST: usize = 20;

/// Nothing when the installation has a number for an address: passkeys want a name.
pub fn relying_party(address: &Url) -> Option<Webauthn> {
    let builder = WebauthnBuilder::new(address.domain()?, address).ok()?;
    builder.rp_name("Battuta").build().ok()
}

enum Question {
    SignIn(DiscoverableAuthentication),
    Add(i64, PasskeyRegistration),
}

struct Open {
    id: String,
    address: String,
    until: i64,
    question: Question,
}

/// Questions without an answer, the oldest first. When there are too many, the oldest goes.
#[derive(Default)]
pub struct Questions(Mutex<VecDeque<Open>>);

impl Questions {
    fn ask(&self, address: &str, question: Question, now: i64) -> String {
        let id = random_text::<16>();
        let mut open = self.lock();
        open.retain(|open| open.until > now);
        if open.iter().filter(|open| open.address == address).count() >= OPEN_EACH {
            let oldest = open.iter().position(|open| open.address == address);
            oldest.and_then(|oldest| open.remove(oldest));
        } else if open.len() >= OPEN {
            open.pop_front();
        }
        open.push_back(Open {
            id: id.clone(),
            address: address.to_owned(),
            until: now + LASTS,
            question,
        });
        id
    }

    /// Each question can be answered once.
    fn take(&self, id: &str, now: i64) -> Option<Question> {
        let mut open = self.lock();
        let place = open.iter().position(|open| open.id == id)?;
        let found = open.remove(place)?;
        (found.until > now).then_some(found.question)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, VecDeque<Open>> {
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
    let question = Question::SignIn(state);
    let id = app.accounts.questions.ask(&client.address, question, now());
    asked(id, options)
}

pub async fn sign_in(
    State(app): State<App>,
    client: Client,
    Path(id): Path<String>,
    Body(answer): Body<PasskeyAnswer>,
) -> Answer<Response> {
    app.accounts.count_address(&client)?;
    let webauthn = webauthn(&app)?;
    let answer = credential(answer.credential)?;
    let Some(Question::SignIn(state)) = app.accounts.questions.take(&id, now()) else {
        return Err(ErrorCode::Expired.into());
    };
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
    app.accounts.addresses.forgive(&client.address);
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
            let secret = sessions::open(change, user, &client)?;
            Ok(Some((secret, sessions::me(change, user)?)))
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
    if known.len() >= MOST {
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
    let question = Question::Add(signed.id, state);
    let id = app.accounts.questions.ask(&client.address, question, now());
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
    let state = match app.accounts.questions.take(&id, now()) {
        Some(Question::Add(user, state)) if user == signed.id => state,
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
    let added = app
        .db
        .write(move |change| {
            change.execute(
                "INSERT INTO passkey (id, user, name, credential, created_at)
                 SELECT ?1, user, ?2, ?3, ?4 FROM session WHERE hash = ?5
                 ON CONFLICT DO NOTHING",
                (key, new.name, stored, new.created_at, signed.session),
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
    let removed = app
        .db
        .write(move |change| {
            change.execute(
                "DELETE FROM passkey WHERE id = ?1 AND user = ?2",
                (key, signed.id),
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

    fn question() -> Question {
        let address = "https://battuta.example.com".parse().expect("an address");
        let webauthn = relying_party(&address).expect("a name");
        let (_, state) = webauthn
            .start_discoverable_authentication()
            .expect("a question");
        Question::SignIn(state)
    }

    #[test]
    fn questions_expire_and_are_answered_once() {
        let questions = Questions::default();
        let id = questions.ask("a", question(), 0);
        assert!(questions.take(&id, LASTS - 1).is_some());
        assert!(questions.take(&id, LASTS - 1).is_none());
        let id = questions.ask("a", question(), 0);
        assert!(questions.take(&id, LASTS).is_none());
    }

    #[test]
    fn one_address_does_not_push_out_the_others() {
        let questions = Questions::default();
        let first = questions.ask("a", question(), 0);
        for _ in 0..OPEN * 2 {
            questions.ask("b", question(), 0);
        }
        assert_eq!(questions.lock().len(), OPEN_EACH + 1);
        assert!(questions.take(&first, 0).is_some());
        for number in 0..OPEN * 2 {
            questions.ask(&number.to_string(), question(), 0);
        }
        assert_eq!(questions.lock().len(), OPEN);
    }

    #[test]
    fn a_number_for_an_address_has_no_passkeys() {
        let address = "http://127.0.0.1:8420".parse().expect("an address");
        assert!(relying_party(&address).is_none());
    }
}
