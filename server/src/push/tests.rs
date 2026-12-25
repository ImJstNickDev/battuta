use std::sync::{LazyLock, Mutex, PoisonError};

use axum::{
    http::{HeaderMap, Method, Uri, header},
    response::{IntoResponse as _, Response},
};
use serde_json::{Value, json};

use super::*;
use crate::{
    app::DAY_OF,
    testing::{self, ask, person},
    wire::Role,
};

const MINUTE: i64 = 60_000;
const DAY: i64 = 24 * 60 * MINUTE;
/// The day of now, and the one after: the server refuses a day that is far from its moment.
static DAYS: LazyLock<[String; 2]> = LazyLock::new(|| [now(), now() + DAY].map(day));

fn day(at: i64) -> String {
    rusqlite::Connection::open_in_memory()
        .and_then(|calendar| {
            calendar.query_row(&format!("SELECT {DAY_OF}"), [at], |row| row.get(0))
        })
        .expect("a day")
}

fn today() -> &'static str {
    &DAYS[0]
}

fn tomorrow() -> &'static str {
    &DAYS[1]
}

type Calls = Arc<Mutex<Vec<(String, HeaderMap)>>>;

/// A service whose address says what it answers: `/503/201` is busy once, then takes it, and
/// `/429/after=60` asks to wait for a minute.
async fn fake_service() -> (String, Calls) {
    let calls = Calls::default();
    let seen = Arc::clone(&calls);
    let answer = async move |uri: Uri, headers: HeaderMap| -> Response {
        let mut seen = seen.lock().unwrap_or_else(PoisonError::into_inner);
        let path = uri.path().to_owned();
        let before = seen.iter().filter(|(called, _)| *called == path).count();
        let answers: Vec<u16> = path
            .split('/')
            .filter_map(|part| part.parse().ok())
            .collect();
        let after = path.split_once("after=").map_or("0", |(_, after)| after);
        let after = after.to_owned();
        seen.push((path, headers));
        let status = answers.get(before).or(answers.last()).expect("a status");
        (
            StatusCode::from_u16(*status).expect("a status"),
            [
                (header::LOCATION, "/201/followed".to_owned()),
                (header::RETRY_AFTER, after),
            ],
        )
            .into_response()
    };
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("a port");
    let address = listener.local_addr().expect("an address");
    tokio::spawn(async { axum::serve(listener, Router::new().fallback(answer)).await });
    (format!("http://{address}"), calls)
}

fn paths(calls: &Calls) -> Vec<String> {
    let mut paths: Vec<_> = calls
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .drain(..)
        .map(|(path, _)| path)
        .collect();
    paths.sort();
    paths
}

async fn send_at(app: &App, now: i64) {
    start_at(app, now).await.join_all().await;
}

/// Leaves the caller the time to change something before the second try.
async fn start_at(app: &App, now: i64) -> JoinSet<()> {
    let post = Arc::new(Post {
        agent: service::local_agent(),
        turns: Semaphore::new(AT_ONCE),
        waits: &[const { Duration::from_millis(100) }; 2],
    });
    send_due(app, &post, now).await.expect("a database")
}

fn reminder(endpoint: &str, next: &[(&str, i64)]) -> Value {
    let next: Vec<_> = next
        .iter()
        .map(|(day, at)| json!({ "day": day, "at": at }))
        .collect();
    json!({ "time": "19:30", "subscription": { "endpoint": endpoint }, "next": next })
}

/// Asks for reminders with a true address, then puts the one of the fake service there.
async fn subscribe(app: &App, cookie: &str, endpoint: &str, next: &[(&str, i64)]) {
    let known = format!(
        "https://fcm.googleapis.com/fcm/send/{}",
        cookie.replace(' ', "-")
    );
    let body = reminder(&known, next);
    let (status, ..) = ask(app, Method::POST, "/api/push", cookie, Some(body)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let changed = change(
        app,
        "UPDATE reminder_browser SET endpoint = ?1 WHERE endpoint = ?2",
        (endpoint.to_owned(), known),
    )
    .await;
    assert_eq!(changed, 1, "no test calls a true service");
    // The tests look at tomorrow too.
    change(app, "UPDATE session SET expires_at = 9e15", []).await;
}

/// Another browser of somebody who is already signed in.
async fn second_browser(app: &App, name: &'static str) -> String {
    let secret = format!("second secret of {name}");
    let hash = crate::app::sha256(&secret);
    change(
        app,
        "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at)
         SELECT ?1, id, 'Test', 0, 0, 9e15 FROM user WHERE name = ?2",
        (hash, name),
    )
    .await;
    format!("{}={secret}", crate::guard::cookie_name(app))
}

async fn change<P: rusqlite::Params + Send + 'static>(
    app: &App,
    sql: &'static str,
    with: P,
) -> usize {
    app.db
        .write(move |change| change.execute(sql, with))
        .await
        .expect("a change")
}

/// Until the service has been called.
async fn first_try(calls: &Calls) {
    let called = async {
        while calls
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .is_empty()
        {
            time::sleep(Duration::from_millis(1)).await;
        }
    };
    time::timeout(Duration::from_secs(5), called)
        .await
        .expect("a call");
}

async fn typed(app: &App, name: &'static str, day: &'static str) {
    change(
        app,
        "INSERT INTO run (user, id, seq, at, day, place, language, layout, body)
         SELECT id, ?2, 1, 0, ?2, '', '', '', '' FROM user WHERE name = ?1",
        (name, day),
    )
    .await;
}

async fn count(app: &App, sql: &'static str) -> i64 {
    app.db
        .read(|connection| connection.query_row(sql, [], |row| row.get(0)))
        .await
        .expect("a number")
}

#[tokio::test]
async fn one_reminder_a_day_for_whoever_has_not_typed() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let bruno = person(&app, "Bruno", Role::User).await;
    let at = now();
    let next = [(today(), at), (tomorrow(), at + DAY)];
    subscribe(&app, &anna, &format!("{service}/201/anna"), &next).await;
    subscribe(&app, &bruno, &format!("{service}/201/bruno"), &next).await;
    typed(&app, "Bruno", today()).await;

    send_at(&app, at - 1).await;
    assert!(paths(&calls).is_empty(), "too early");
    send_at(&app, at + MINUTE).await;
    assert_eq!(paths(&calls), ["/201/anna"]);
    send_at(&app, at + 2 * MINUTE).await;
    assert!(paths(&calls).is_empty(), "already sent");

    // A later hour on the same day does not bring a second one.
    let later = [(today(), at + 30 * MINUTE), (tomorrow(), at + DAY)];
    subscribe(&app, &anna, &format!("{service}/201/anna"), &later).await;
    send_at(&app, at + 30 * MINUTE).await;
    assert!(paths(&calls).is_empty(), "one a day");

    send_at(&app, at + DAY).await;
    assert_eq!(paths(&calls), ["/201/anna", "/201/bruno"]);
    send_at(&app, at + 2 * DAY).await;
    assert!(paths(&calls).is_empty(), "the moments are over");
}

/// Nobody can use this server to disturb somebody who has left their browser signed in.
#[tokio::test]
async fn one_reminder_a_day_whatever_a_browser_asks_for() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let endpoint = format!("{service}/201");
    let at = now();
    // Somewhere in the world it is one of them, and elsewhere the other.
    let (before, day) = (day(at - DAY / 2), day(at + DAY / 2));
    subscribe(&app, &anna, &endpoint, &[(&day, at)]).await;
    send_at(&app, at).await;
    assert_eq!(paths(&calls).len(), 1);
    // A day before the last one, or the same one after a stop.
    subscribe(&app, &anna, &endpoint, &[(&before, at)]).await;
    send_at(&app, at).await;
    let body = Some(json!({ "all": true }));
    ask(&app, Method::DELETE, "/api/push", &anna, body).await;
    subscribe(&app, &anna, &endpoint, &[(&day, at)]).await;
    send_at(&app, at).await;
    assert!(paths(&calls).is_empty(), "already sent");
}

#[tokio::test]
async fn ten_browsers_of_one_person_at_most() {
    let (app, _folder) = testing::app();
    let anna = person(&app, "Anna", Role::User).await;
    let bruno = person(&app, "Bruno", Role::User).await;
    subscribe(&app, &bruno, "bruno", &[(today(), now())]).await;
    change(
        &app,
        "WITH RECURSIVE number (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM number WHERE n < 12)
         INSERT INTO session SELECT randomblob(32), 1, '', n, 8e15 + n, 9e15 FROM number",
        [],
    )
    .await;
    change(
        &app,
        "INSERT INTO reminder_browser SELECT hash, created_at FROM session WHERE seen_at > 8e15",
        [],
    )
    .await;
    subscribe(&app, &anna, "anna", &[(today(), now())]).await;
    assert_eq!(
        count(&app, "SELECT count(*) FROM reminder_browser").await,
        11
    );
    let kept = "SELECT count(*) FROM reminder_browser WHERE endpoint IN ('anna', 'bruno', '12')";
    assert_eq!(count(&app, kept).await, 3);
}

#[tokio::test]
async fn a_late_start_sends_only_what_is_still_of_use() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let at = now();
    subscribe(&app, &anna, &format!("{service}/201"), &[(today(), at)]).await;
    send_at(&app, at + 61 * MINUTE).await;
    assert!(paths(&calls).is_empty(), "too late");
    send_at(&app, at + 59 * MINUTE).await;
    assert_eq!(paths(&calls), ["/201"]);
}

#[tokio::test]
async fn nothing_about_a_day_that_is_over() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let at = now();
    subscribe(&app, &anna, &format!("{service}/201"), &[(today(), at)]).await;
    change(&app, "UPDATE reminder SET time = '23:50'", []).await;
    send_at(&app, at + 10 * MINUTE).await;
    assert!(paths(&calls).is_empty(), "it is midnight");
    send_at(&app, at + 9 * MINUTE).await;
    let calls = calls.lock().unwrap_or_else(PoisonError::into_inner);
    let keep = calls[0].1["ttl"].to_str().expect("text");
    let keep: i64 = keep.parse().expect("seconds");
    assert!((590..=600).contains(&keep), "{keep}");
}

#[tokio::test]
async fn a_second_try_only_for_whoever_still_wants_it() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let at = now();
    let endpoint = format!("{service}/503/201");
    subscribe(
        &app,
        &anna,
        &endpoint,
        &[(today(), at), (tomorrow(), at + DAY)],
    )
    .await;

    let sending = start_at(&app, at).await;
    first_try(&calls).await;
    typed(&app, "Anna", today()).await;
    sending.join_all().await;
    assert_eq!(paths(&calls).len(), 1, "typed meanwhile");

    let sending = start_at(&app, at + DAY).await;
    first_try(&calls).await;
    let body = Some(json!({ "all": false }));
    ask(&app, Method::DELETE, "/api/push", &anna, body).await;
    sending.join_all().await;
    assert_eq!(paths(&calls).len(), 1, "stopped meanwhile");
}

#[tokio::test]
async fn a_visit_from_another_browser_renews_the_hours() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let phone = person(&app, "Anna", Role::User).await;
    let desk = second_browser(&app, "Anna").await;
    let at = now();
    let mut renewal = reminder("", &[(tomorrow(), at + DAY)]);
    renewal["subscription"] = Value::Null;
    let renew = async || {
        let body = Some(renewal.clone());
        let (status, ..) = ask(&app, Method::POST, "/api/push", &desk, body).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    };
    renew().await;
    assert_eq!(count(&app, "SELECT count(*) FROM reminder").await, 0);

    subscribe(&app, &phone, &format!("{service}/201"), &[(today(), at)]).await;
    renew().await;
    send_at(&app, at + DAY).await;
    assert_eq!(paths(&calls), ["/201"]);
}

#[tokio::test]
async fn every_browser_that_is_signed_in_once() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let phone = second_browser(&app, "Anna").await;
    let bruno = person(&app, "Bruno", Role::User).await;
    let at = now();
    let next = [(today(), at), (tomorrow(), at + DAY)];
    subscribe(&app, &anna, &format!("{service}/201/desk"), &next).await;
    subscribe(&app, &phone, &format!("{service}/201/phone"), &next).await;
    // The browser has a new address, and forgets the old one.
    subscribe(&app, &phone, &format!("{service}/201/new"), &next).await;
    subscribe(&app, &bruno, &format!("{service}/201/bruno"), &next).await;
    change(
        &app,
        "UPDATE user SET suspended = 1 WHERE name = 'Bruno'",
        [],
    )
    .await;
    send_at(&app, at).await;
    assert_eq!(paths(&calls), ["/201/desk", "/201/new"]);

    let hash = crate::app::sha256("second secret of Anna");
    change(&app, "DELETE FROM session WHERE hash = ?1", [hash]).await;
    send_at(&app, at + DAY).await;
    assert_eq!(paths(&calls), ["/201/desk"], "the phone signed out");
}

#[tokio::test]
async fn every_answer_of_a_service() {
    // Path, how often it is called, whether the browser is still known afterwards.
    let cases = [
        ("/201", 1, 1),
        ("/404", 1, 0),
        ("/410", 1, 0),
        ("/429/201", 2, 1),
        ("/503/410", 2, 0),
        ("/500", 3, 1),
        // It asks for longer than a reminder is of use.
        ("/429/after=3600", 1, 1),
        ("/503/after=18446744073709551615", 1, 1),
        ("/503/201/after=Fri,25-Dec", 2, 1),
        ("/403", 1, 1),
        // Not followed: that address was never checked.
        ("/302", 1, 1),
    ];
    let (service, calls) = fake_service().await;
    for (path, times, known) in cases {
        let (app, _folder) = testing::app();
        let anna = person(&app, "Anna", Role::User).await;
        let at = now();
        subscribe(&app, &anna, &format!("{service}{path}"), &[(today(), at)]).await;
        send_at(&app, at).await;
        assert_eq!(paths(&calls), vec![path; times], "{path}");
        let left = count(&app, "SELECT count(*) FROM reminder_browser").await;
        assert_eq!(left, known, "{path}");
    }
}

#[tokio::test]
async fn the_message_is_empty_and_signed() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let anna = person(&app, "Anna", Role::User).await;
    let at = now();
    subscribe(&app, &anna, &format!("{service}/201"), &[(today(), at)]).await;
    send_at(&app, at).await;

    let (_, _, info) = ask(&app, Method::GET, "/api/push", &anna, None).await;
    let calls = calls.lock().unwrap_or_else(PoisonError::into_inner);
    let headers = &calls[0].1;
    assert_eq!(headers["content-length"], "0");
    let keep: i64 = headers["ttl"]
        .to_str()
        .expect("text")
        .parse()
        .expect("seconds");
    assert!((3590..=3600).contains(&keep), "{keep}");
    let signed = headers["authorization"].to_str().expect("text");
    let key = info["key"].as_str().expect("a key");
    assert!(signed.starts_with("vapid t=") && signed.ends_with(&format!(", k={key}")));
}

#[tokio::test]
async fn a_silent_service_is_left_alone_and_the_browser_kept() {
    let (app, _folder) = testing::app();
    let (service, calls) = fake_service().await;
    let silent = std::net::TcpListener::bind("127.0.0.1:0").expect("a port");
    let silent = format!("http://{}", silent.local_addr().expect("an address"));
    let anna = person(&app, "Anna", Role::User).await;
    let bruno = person(&app, "Bruno", Role::User).await;
    let at = now();
    subscribe(&app, &anna, &silent, &[(today(), at)]).await;
    subscribe(&app, &bruno, &format!("{service}/201"), &[(today(), at)]).await;
    send_at(&app, at).await;
    assert_eq!(paths(&calls), ["/201"]);
    assert_eq!(
        count(&app, "SELECT count(*) FROM reminder_browser").await,
        2
    );
}

#[tokio::test]
async fn no_key_until_somebody_asks_then_always_the_same() {
    const KEYS: &str = "SELECT count(*) FROM push_key";
    let (app, _folder) = testing::app();
    let anna = person(&app, "Anna", Role::User).await;
    send_at(&app, now()).await;
    let (status, ..) = ask(&app, Method::GET, "/api/push", "", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(count(&app, KEYS).await, 0);

    let (first, second) = tokio::join!(
        ask(&app, Method::GET, "/api/push", &anna, None),
        ask(&app, Method::GET, "/api/push", &anna, None),
    );
    assert_eq!(first.2, second.2);
    assert_eq!(first.2["time"], Value::Null);
    assert_eq!(count(&app, KEYS).await, 1);
}

#[tokio::test]
async fn stops_on_one_browser_or_on_all() {
    let (app, _folder) = testing::app();
    let anna = person(&app, "Anna", Role::User).await;
    let phone = second_browser(&app, "Anna").await;
    let bruno = person(&app, "Bruno", Role::User).await;
    let next = [(today(), now())];
    let time = async |cookie: &str| {
        let (_, _, info) = ask(&app, Method::GET, "/api/push", cookie, None).await;
        info["time"].clone()
    };
    let stop = async |cookie: &str, all: bool| {
        let body = Some(json!({ "all": all }));
        let (status, ..) = ask(&app, Method::DELETE, "/api/push", cookie, body).await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    };
    for cookie in [&anna, &phone, &bruno] {
        subscribe(&app, cookie, cookie, &next).await;
    }
    stop(&phone, false).await;
    assert_eq!(time(&phone).await, "19:30", "still on at the desk");
    stop(&anna, false).await;
    assert_eq!(time(&anna).await, Value::Null);

    subscribe(&app, &anna, &anna, &next).await;
    subscribe(&app, &phone, &phone, &next).await;
    stop(&phone, true).await;
    assert_eq!(time(&anna).await, Value::Null);
    assert_eq!(time(&bruno).await, "19:30", "somebody else");
    assert_eq!(
        count(&app, "SELECT count(*) FROM reminder_browser").await,
        1
    );
}

#[tokio::test]
async fn refuses_what_it_does_not_know() {
    let (app, _folder) = testing::app();
    let anna = person(&app, "Anna", Role::User).await;
    let good = "https://web.push.apple.com/abc";
    let at = |time: &str| {
        let mut body = reminder(good, &[]);
        body["time"] = json!(time);
        body
    };
    let many = vec![(today(), now()); MOST_MOMENTS + 1];
    for bad in [
        reminder("https://192.168.1.1/abc", &[]),
        reminder(good, &many),
        reminder(good, &[("25/12/2026", now())]),
        reminder(good, &[(today(), now() + 40 * DAY)]),
        reminder(good, &[(today(), now() + 3 * DAY)]),
        reminder(good, &[("2026-02-30", now())]),
        at("half past seven"),
        at("24:00"),
        at("19:60"),
        at("19:3é"),
        json!({ "time": "19:30", "subscription": {}, "next": [] }),
        json!({ "time": "19:30", "subscription": "text", "next": [] }),
        json!({ "time": "19:30", "subscription": null }),
    ] {
        let (status, ..) = ask(&app, Method::POST, "/api/push", &anna, Some(bad)).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
    }
    let long = json!({ "subscription": vec![0; 200_000] });
    let (status, ..) = ask(&app, Method::POST, "/api/push", &anna, Some(long)).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(count(&app, "SELECT count(*) FROM reminder").await, 0);
}
