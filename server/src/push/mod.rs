//! Reminders through the notification service of the browser.
//!
//! Nothing about the person passes through those services: a reminder is an empty message,
//! signed with the key of this installation.

mod service;
#[cfg(test)]
mod tests;
mod vapid;

use std::{error::Error, sync::Arc, time::Duration};

use axum::{Json, Router, extract::State, http::StatusCode, routing::get};
use p256::ecdsa::SigningKey;
use rusqlite::{OptionalExtension as _, Transaction};
use serde_json::Value;
use tokio::{sync::Semaphore, task, task::JoinSet, time};
use url::Url;

use self::service::Outcome;
use crate::{
    app::{App, Body, now},
    db::DbError,
    engine::calendar::DAY,
    error::Answer,
    guard::Signed,
    sync::check::is_day_of,
    wire::{ErrorCode, PushInfo, Reminder, ReminderStop},
};

const EVERY: Duration = Duration::from_secs(60);
/// After a restart, when a service asks to wait, or when a device is off: a later reminder only
/// annoys. The end of the day comes first.
const LATEST: Duration = Duration::from_hours(1);
const MOST_MOMENTS: usize = 30;
/// Browsers of one person: the ones used last.
const MOST_BROWSERS: i64 = 10;
/// Thirty days, and some room for a browser with a wrong clock.
const FURTHEST: i64 = 32 * DAY;
/// Requests to the services at the same time.
const AT_ONCE: usize = 4;
/// Before trying again.
const WAITS: &[Duration] = &[
    Duration::from_secs(10),
    Duration::from_secs(60),
    Duration::from_secs(300),
];

pub fn routes() -> Router<App> {
    Router::new().route("/push", get(info).post(remind).delete(stop))
}

async fn info(State(app): State<App>, signed: Signed) -> Answer<Json<PushInfo>> {
    let key = vapid::public(&vapid::key(&app).await?);
    let time = app
        .db
        .read(move |connection| {
            connection
                .query_row(
                    "SELECT time FROM reminder WHERE user = ?1 AND next <> '[]'",
                    [signed.id],
                    |row| row.get(0),
                )
                .optional()
        })
        .await?;
    Ok(Json(PushInfo { key, time }))
}

/// Takes this browser in, and the hours of the person for all their browsers. Without a
/// subscription it only renews the hours of the other ones, if there are any.
async fn remind(
    State(app): State<App>,
    signed: Signed,
    Body(reminder): Body<Reminder>,
) -> Answer<StatusCode> {
    let latest = now() + FURTHEST;
    let endpoint = match &reminder.subscription {
        Value::Null => None,
        subscription => Some(
            subscription["endpoint"]
                .as_str()
                .and_then(service::known)
                .ok_or(ErrorCode::BadRequest)?,
        ),
    };
    if !is_time(&reminder.time)
        || reminder.next.len() > MOST_MOMENTS
        || !reminder
            .next
            .iter()
            .all(|moment| moment.at <= latest && is_day_of(&moment.day, moment.at))
    {
        return Err(ErrorCode::BadRequest.into());
    }
    let next = serde_json::json!(reminder.next).to_string();
    let person = signed.clone();
    person
        .write(&app, move |change| {
            let Some(endpoint) = endpoint else {
                return change.execute(
                    "UPDATE reminder SET time = ?2, next = ?3 WHERE user = ?1 AND next <> '[]'",
                    (signed.id, reminder.time, next),
                );
            };
            change.execute(
                "INSERT INTO reminder (user, time, next) VALUES (?1, ?2, ?3)
                 ON CONFLICT (user) DO UPDATE SET time = excluded.time, next = excluded.next",
                (signed.id, reminder.time, next),
            )?;
            change.execute(
                "INSERT OR REPLACE INTO reminder_browser (session, endpoint) VALUES (?1, ?2)",
                (signed.session, endpoint),
            )?;
            change.execute(
                "DELETE FROM reminder_browser WHERE session IN (
                     SELECT hash FROM session JOIN reminder_browser ON session = hash
                     WHERE user = ?1 ORDER BY hash = ?2 DESC, seen_at DESC LIMIT -1 OFFSET ?3
                 )",
                (signed.id, signed.session, MOST_BROWSERS),
            )
        })
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn stop(
    State(app): State<App>,
    signed: Signed,
    Body(ReminderStop { all }): Body<ReminderStop>,
) -> Answer<StatusCode> {
    let person = signed.clone();
    person
        .write(&app, move |change| {
            change.execute(
                "DELETE FROM reminder_browser WHERE session = ?1
                 OR ?2 AND session IN (SELECT hash FROM session WHERE user = ?3)",
                (signed.session, all, signed.id),
            )?;
            // The day of the last one stays: whoever stops and starts again gets no second one.
            change.execute(
                "UPDATE reminder SET next = '[]' WHERE user = ?1 AND NOT EXISTS (
                     SELECT 1 FROM reminder_browser
                     JOIN session ON session.hash = reminder_browser.session
                     WHERE session.user = ?1
                 )",
                [signed.id],
            )
        })
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Whether the text has digits where the example has digits, and is the same elsewhere.
fn is_like(text: &str, example: &str) -> bool {
    text.len() == example.len()
        && text
            .bytes()
            .zip(example.bytes())
            .all(|(byte, like)| byte == like || (byte.is_ascii_digit() && like.is_ascii_digit()))
}

fn is_time(text: &str) -> bool {
    is_like(text, "19:30") && text < "24:00" && &text[3..] < "60"
}

/// Sends what is due, every minute, for as long as the server runs.
pub async fn run(app: App) {
    let post = Arc::new(Post {
        agent: service::agent(),
        turns: Semaphore::new(AT_ONCE),
        waits: WAITS,
    });
    let mut minute = time::interval(EVERY);
    // After the computer has slept, once is enough.
    minute.set_missed_tick_behavior(time::MissedTickBehavior::Delay);
    loop {
        minute.tick().await;
        match send_due(&app, &post, now()).await {
            Ok(mut sending) => sending.detach_all(),
            Err(error) => tracing::error!(%error, "reminders failed"),
        }
    }
}

struct Post {
    agent: ureq::Agent,
    turns: Semaphore,
    waits: &'static [Duration],
}

/// Starts to send what is due at `now`, and does not wait for the services.
async fn send_due(app: &App, post: &Arc<Post>, now: i64) -> Result<JoinSet<()>, DbError> {
    let mut sending = JoinSet::new();
    let due = app.db.write(move |change| take_due(change, now)).await?;
    if !due.is_empty() {
        let key = Arc::new(vapid::key(app).await?);
        for (endpoint, until) in due {
            let (app, post, key) = (app.clone(), Arc::clone(post), Arc::clone(&key));
            sending.spawn(async move {
                if let Err(error) = deliver(&app, &post, &key, endpoint.into(), until).await {
                    tracing::error!(%error, "reminder failed");
                }
            });
        }
    }
    Ok(sending)
}

/// The browsers to call now, and until when it makes sense. Each person is marked before
/// anything is sent: after a crash a lost reminder is better than two.
fn take_due(change: &Transaction<'_>, now: i64) -> rusqlite::Result<Vec<(String, i64)>> {
    let due: Vec<(i64, String, String, i64)> = change
        .prepare(
            "SELECT reminder.user, moment.value ->> 'day', reminder_browser.endpoint,
                    moment.value ->> 'at'
                        + min(?2, ?3 - 1000 * unixepoch('1970-01-01 ' || time)) AS until
             FROM reminder
             JOIN json_each(reminder.next) AS moment
             JOIN user ON user.id = reminder.user AND user.suspended = 0
             JOIN session ON session.user = user.id AND session.expires_at > ?1
             JOIN reminder_browser ON reminder_browser.session = session.hash
             WHERE moment.value ->> 'at' <= ?1 AND until > ?1
               AND (sent_day IS NULL OR moment.value ->> 'day' > sent_day)
               AND NOT EXISTS (
                   SELECT 1 FROM run
                   WHERE run.user = user.id AND run.day = moment.value ->> 'day'
               )
             GROUP BY reminder_browser.endpoint",
        )?
        .query_map((now, millis(LATEST), DAY), |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
        })?
        .collect::<Result<_, _>>()?;
    due.into_iter()
        .map(|(user, day, endpoint, until)| {
            change.execute(
                "UPDATE reminder SET sent_day = ?2 WHERE user = ?1",
                (user, day),
            )?;
            Ok((endpoint, until))
        })
        .collect()
}

fn millis(time: Duration) -> i64 {
    i64::try_from(time.as_millis()).unwrap_or(i64::MAX)
}

/// Calls one browser, and tries again while its service is busy.
async fn deliver(
    app: &App,
    post: &Arc<Post>,
    key: &SigningKey,
    endpoint: Arc<str>,
    until: i64,
) -> Result<(), Box<dyn Error + Send + Sync>> {
    let service = Url::parse(&endpoint)?.origin().ascii_serialization();
    let subject = app.config.public_url.origin().ascii_serialization();
    let mut waits = post.waits.iter();
    loop {
        let turn = post.turns.acquire().await;
        let left = until - now();
        if !is_wanted(app, &endpoint).await? {
            return Ok(());
        }
        if left <= 0 {
            tracing::warn!(%service, "reminder not sent: there was no time left");
            return Ok(());
        }
        let authorization = vapid::authorization(key, &service, &subject, now());
        let (caller, address) = (Arc::clone(post), Arc::clone(&endpoint));
        let outcome = task::spawn_blocking(move || {
            service::send(&caller.agent, &address, &authorization, left / 1000)
        })
        .await?;
        drop(turn);
        match outcome {
            Outcome::Taken => return Ok(()),
            Outcome::Gone => {
                app.db
                    .write(move |change| {
                        change.execute(
                            "DELETE FROM reminder_browser WHERE endpoint = ?1",
                            [&*endpoint],
                        )
                    })
                    .await?;
                return Ok(());
            }
            Outcome::Later(asked, why) => {
                let wait = waits.next().map(|wait| asked.max(*wait));
                let Some(wait) = wait.filter(|wait| millis(*wait) < until - now()) else {
                    tracing::warn!(%service, %why, "reminder not sent");
                    return Ok(());
                };
                time::sleep(wait).await;
            }
            Outcome::Refused(status) => {
                tracing::warn!(%service, status, "reminder refused");
                return Ok(());
            }
        }
    }
}

/// Between the minute it was due and now, somebody may have typed, or have had enough of it.
async fn is_wanted(app: &App, endpoint: &Arc<str>) -> Result<bool, DbError> {
    let endpoint = Arc::clone(endpoint);
    app.db
        .read(move |connection| {
            connection.query_row(
                "SELECT EXISTS (
                     SELECT 1 FROM reminder_browser
                     JOIN session ON session.hash = reminder_browser.session
                     JOIN reminder ON reminder.user = session.user
                     WHERE reminder_browser.endpoint = ?1 AND NOT EXISTS (
                         SELECT 1 FROM run
                         WHERE run.user = reminder.user AND run.day = reminder.sent_day
                     )
                 )",
                [&*endpoint],
                |row| row.get(0),
            )
        })
        .await
}
