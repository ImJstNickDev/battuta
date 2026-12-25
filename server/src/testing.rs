//! Helpers for the tests of every part of the API.

use std::{future::Future, path::Path, time::Duration};

use axum::{
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use http_body_util::BodyExt as _;
use serde_json::Value;
use tokio::time;
use tower::ServiceExt as _;

use crate::{
    app::{App, now, random, sha256},
    config::Config,
    db::Db,
    guard,
    static_files::Site,
    wire::Role,
};

/// After which something that should have happened never will: no computer is that busy.
pub const NEVER: Duration = Duration::from_secs(30);

/// Waits for something to become true. A test that only waits for a while fails on a busy computer.
pub async fn until(mut is_true: impl AsyncFnMut() -> bool) {
    let seen = async {
        while !is_true().await {
            time::sleep(Duration::from_millis(1)).await;
        }
    };
    time::timeout(NEVER, seen)
        .await
        .expect("something that should have happened");
}

/// A new installation in a folder that disappears with the second value.
pub fn app() -> (App, tempfile::TempDir) {
    let folder = tempfile::tempdir().expect("temporary folder");
    (app_in(folder.path()), folder)
}

/// An installation in a folder that may have a database already.
pub fn app_in(folder: &Path) -> App {
    App::new(
        Db::open(folder).expect("a good database"),
        Config {
            public_url: "http://localhost:8420".parse().expect("an address"),
            listen: "127.0.0.1:0".parse().expect("an address"),
            data: folder.to_owned(),
        },
    )
}

/// Somebody already signed in, without passing through the pages: the cookie to send.
pub async fn person(app: &App, name: &str, role: Role) -> String {
    let secret = format!("secret of {name}");
    let (name, hash) = (name.to_owned(), sha256(&secret));
    app.db
        .write(move |change| {
            change.execute(
                "INSERT INTO user (handle, name, folded, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
                (random::<16>(), &name, name.to_lowercase(), role, now()),
            )?;
            let user = change.last_insert_rowid();
            change.execute(
                "INSERT INTO session (hash, user, device, created_at, seen_at, expires_at)
                 VALUES (?1, ?2, 'Test', ?3, ?3, ?3 + 86400000)",
                (hash, user, now()),
            )
        })
        .await
        .expect("a new person");
    format!("{}={secret}", guard::cookie_name(app))
}

/// Asks the whole server, as a browser on the same site does.
pub async fn ask(
    app: &App,
    method: Method,
    path: &str,
    cookie: &str,
    body: Option<Value>,
) -> (StatusCode, HeaderMap, Value) {
    let mut request = Request::builder()
        .method(method)
        .uri(path)
        .header(header::ORIGIN, "http://localhost:8420")
        .header(header::CONTENT_TYPE, "application/json");
    if !cookie.is_empty() {
        request = request.header(header::COOKIE, cookie);
    }
    let body = body.map_or_else(Body::empty, |body| Body::from(body.to_string()));
    send(app, request.body(body).expect("valid request")).await
}

/// Asks the whole server anything.
pub async fn send(app: &App, request: Request<Body>) -> (StatusCode, HeaderMap, Value) {
    let response = crate::router(app.clone(), Site::embedded())
        .oneshot(request)
        .await
        .expect("infallible service");
    let (parts, body) = response.into_parts();
    let bytes = body.collect().await.expect("whole body").to_bytes();
    let json = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (parts.status, parts.headers, json)
}

pub async fn count(app: &App, sql: &'static str) -> i64 {
    app.db
        .read(move |connection| connection.query_row(sql, [], |row| row.get(0)))
        .await
        .expect(sql)
}

pub async fn change(app: &App, sql: &'static str) {
    app.db
        .write(move |change| change.execute_batch(sql))
        .await
        .expect(sql);
}

/// Asks for something that erases, and leaves as soon as it is gone from the tables. A reader has
/// kept it on the disk until then.
pub async fn erased_after_leaving(
    app: &App,
    request: impl Future,
    gone: &'static str,
    text: &[u8],
) {
    let file = app.config.data.join(crate::db::FILE);
    let reader = rusqlite::Connection::open(&file).expect("a database");
    reader
        .execute_batch("BEGIN; SELECT count(*) FROM user;")
        .expect("a reader");
    let until_gone = until(async || count(app, gone).await == 1);
    tokio::select! {
        _ = request => panic!("it answered before the end"),
        () = until_gone => {}
    }
    // Whatever had begun without waiting for anybody has failed by now.
    time::sleep(Duration::from_millis(50)).await;
    drop(reader);
    until(async || {
        ["", "-wal"].iter().all(|end| {
            let bytes = std::fs::read(format!("{}{end}", file.display())).unwrap_or_default();
            !bytes.windows(text.len()).any(|part| part == text)
        })
    })
    .await;
}
