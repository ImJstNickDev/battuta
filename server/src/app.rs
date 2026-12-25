//! What every part of the API shares.

use std::{
    collections::HashMap,
    future::Future,
    sync::{Arc, Mutex, PoisonError},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use axum::extract::{FromRequest, Json, Request, rejection::JsonRejection};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use rusqlite::Connection;
use sha2::{Digest, Sha256};
use tokio::{
    sync::{OwnedSemaphorePermit, Semaphore},
    time::timeout,
};

use crate::{
    accounts::Accounts,
    config::Config,
    db::{Db, DbError, blocking},
    error::{Answer, ApiError},
    exams::Streaks,
    races::Races,
    sync,
};

#[derive(Clone)]
pub struct App {
    pub db: Db,
    pub config: Arc<Config>,
    pub accounts: Arc<Accounts>,
    pub races: Arc<Races>,
    pub streaks: Arc<Streaks>,
    pub turns: Arc<Turns>,
    /// Requests to `/sync` that are open at the same time.
    pub opening: Arc<Semaphore>,
}

impl App {
    pub fn new(db: Db, config: Config) -> Self {
        Self {
            db,
            accounts: Arc::new(Accounts::new(&config)),
            config: Arc::new(config),
            races: Arc::default(),
            streaks: Arc::default(),
            turns: Arc::default(),
            opening: Arc::new(Semaphore::new(sync::AT_ONCE)),
        }
    }
}

/// Requests of one person at the same time, and how long one more waits for a place. A few windows
/// on a few devices need less. Without a limit one person takes every connection to the database.
pub const PLACES: usize = 16;
const PATIENCE: Duration = Duration::from_millis(if cfg!(test) { 300 } else { 3_000 });

/// What one person can ask for at the same time.
#[derive(Default)]
pub struct Turns(Mutex<HashMap<i64, Turn>>);

struct Turn {
    places: Arc<Semaphore>,
    syncs: Arc<Semaphore>,
    heavy: Arc<Semaphore>,
}

impl Turns {
    /// Heavy work, one at a time for each person: a run made to be slow keeps a processor and tens
    /// of megabytes busy, and nothing stops somebody from sending hundreds together.
    pub fn of(&self, user: i64) -> Arc<Semaphore> {
        self.find(user, |turn| &turn.heavy)
    }

    /// One sync at a time, from the first byte of its body. Apart from the heavy work: a body can be a
    /// minute on its way, and an official test must not wait for it.
    pub fn sync(&self, user: i64) -> Arc<Semaphore> {
        self.find(user, |turn| &turn.syncs)
    }

    /// A place for a request, before anybody reads its body.
    pub async fn place(&self, user: i64) -> Answer<OwnedSemaphorePermit> {
        let place = self.find(user, |turn| &turn.places).acquire_owned();
        let place = timeout(PATIENCE, place).await;
        place
            .map_err(|_| ApiError::Wait(2))?
            .map_err(|error| ApiError::Internal(error.to_string()))
    }

    fn find(&self, user: i64, which: impl Fn(&Turn) -> &Arc<Semaphore>) -> Arc<Semaphore> {
        let mut people = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        Arc::clone(which(people.entry(user).or_insert_with(|| Turn {
            places: Arc::new(Semaphore::new(PLACES)),
            syncs: Arc::new(Semaphore::new(1)),
            heavy: Arc::new(Semaphore::new(1)),
        })))
    }
}

/// Does heavy work when the one before of the same person is done.
pub async fn in_turn<T: Send + 'static>(
    app: &App,
    user: i64,
    work: impl FnOnce() -> T + Send + 'static,
) -> Answer<T> {
    let turn = app.turns.of(user).acquire_owned().await;
    Ok(blocking(move || {
        // Kept here: whoever hangs up does not stop the work, and must not start another.
        let _turn = turn;
        Ok(work())
    })
    .await?)
}

/// Reads a lot when the work before of the same person is done. Whoever asks for sixteen files at
/// once would keep every connection busy: this way they have one.
pub async fn read_in_turn<T: Send + 'static>(
    app: &App,
    user: i64,
    query: impl FnOnce(&Connection) -> rusqlite::Result<T> + Send + 'static,
) -> Result<T, DbError> {
    let turn = app.turns.of(user).acquire_owned().await;
    let read = app.db.read(move |connection| {
        let _turn = turn;
        query(connection)
    });
    read.await
}

/// Does all of `work`, also when the browser that asked for it leaves in the middle.
pub async fn to_the_end<T: Send + 'static>(
    work: impl Future<Output = Answer<T>> + Send + 'static,
) -> Answer<T> {
    tokio::spawn(work)
        .await
        .map_err(|error| ApiError::Internal(error.to_string()))?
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
