//! What every part of the API shares.

use std::{
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use axum::extract::{FromRequest, Json, Request, rejection::JsonRejection};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use sha2::{Digest, Sha256};

use crate::{
    accounts::Accounts, config::Config, db::Db, error::ApiError, exams::Streaks, races::Races,
};

#[derive(Clone)]
pub struct App {
    pub db: Db,
    pub config: Arc<Config>,
    pub accounts: Arc<Accounts>,
    pub races: Arc<Races>,
    pub streaks: Arc<Streaks>,
}

impl App {
    pub fn new(db: Db, config: Config) -> Self {
        Self {
            db,
            accounts: Arc::new(Accounts::new(&config)),
            config: Arc::new(config),
            races: Arc::default(),
            streaks: Arc::default(),
        }
    }
}

/// Unix time in milliseconds.
pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| {
            i64::try_from(time.as_millis()).unwrap_or(i64::MAX)
        })
}

/// The day of a time in UTC, such as `2026-12-25`. `SQLite` does the calendar.
pub const DAY_OF: &str = "strftime('%Y-%m-%d', ?1 / 1000, 'unixepoch')";

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).expect("the system has randomness to give");
    bytes
}

/// Random bytes as text that fits in a link or in a cookie.
pub fn random_text<const N: usize>() -> String {
    URL_SAFE_NO_PAD.encode(random::<N>())
}

pub fn sha256(text: &str) -> [u8; 32] {
    Sha256::digest(text.as_bytes()).into()
}

/// A JSON body. What is wrong with it is answered in our own shape.
pub struct Body<T>(pub T);

impl<T, S> FromRequest<S> for Body<T>
where
    Json<T>: FromRequest<S, Rejection = JsonRejection>,
    S: Send + Sync,
{
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self, ApiError> {
        let Json(body) = Json::<T>::from_request(request, state).await?;
        Ok(Self(body))
    }
}
