//! Every address of the API, asked by everybody. A new one that is not in the table is a failure.

use axum::{
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use futures_util::{StreamExt as _, future::join_all, stream};
use serde_json::{Value, json};

use crate::{
    app::{App, PLACES},
    testing::{app, ask, person, send},
    wire::Role,
};

/// Who may come in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Who {
    Anybody,
    Person,
    Admin,
    Owner,
}

use Who::{Admin, Anybody, Owner, Person};

const DOORS: &[(&str, &str, Who)] = &[
    ("GET", "/health", Anybody),
    ("GET", "/info", Anybody),
    ("POST", "/setup", Anybody),
    ("POST", "/login", Anybody),
    ("POST", "/token", Anybody),
    ("POST", "/join", Anybody),
    ("POST", "/reset", Anybody),
    ("POST", "/passkeys/login", Anybody),
    ("POST", "/passkeys/login/{id}", Anybody),
    ("POST", "/name", Person),
    ("POST", "/password", Person),
    ("POST", "/leave", Person),
    ("GET", "/sessions", Person),
    ("DELETE", "/sessions/{id}", Person),
    ("GET", "/passkeys", Person),
    ("POST", "/passkeys", Person),
    ("POST", "/passkeys/{id}", Person),
    ("DELETE", "/passkeys/{id}", Person),
    ("POST", "/sync", Person),
    ("GET", "/runs/{id}/keys", Person),
    ("GET", "/export", Person),
    ("POST", "/exams", Person),
    ("POST", "/exams/{id}", Person),
    ("GET", "/boards", Person),
    ("GET", "/duels", Person),
    ("POST", "/duels", Person),
    ("GET", "/duels/{code}", Person),
    ("POST", "/duels/{code}", Person),
    ("POST", "/races", Person),
    ("GET", "/races/{code}", Person),
    ("GET", "/push", Person),
    ("POST", "/push", Person),
    ("DELETE", "/push", Person),
    ("GET", "/admin/users", Admin),
    ("PATCH", "/admin/users/{id}", Admin),
    ("DELETE", "/admin/users/{id}", Admin),
    ("POST", "/admin/users/{id}/reset", Admin),
    ("GET", "/admin/invites", Admin),
    ("POST", "/admin/invites", Admin),
    ("DELETE", "/admin/invites/{id}", Admin),
    ("GET", "/admin/platform", Admin),
    ("PATCH", "/admin/platform", Admin),
    ("POST", "/admin/hidden", Admin),
    ("GET", "/admin/audit", Admin),
    ("GET", "/admin/backups", Admin),
    ("POST", "/admin/backups", Admin),
    ("GET", "/admin/backups/{name}", Owner),
    // The last one, because it closes the session of the owner too.
    ("POST", "/logout", Anybody),
];

/// The addresses that the code gives to the router, with their methods.
fn written() -> Vec<(String, String)> {
    let sources = [
        include_str!("api.rs"),
        include_str!("accounts/mod.rs"),
        include_str!("admin/mod.rs"),
        include_str!("sync/mod.rs"),
        include_str!("exams/mod.rs"),
        include_str!("races/mod.rs"),
        include_str!("push/mod.rs"),
    ];
    let mut doors = Vec::new();
    for route in sources
        .iter()
        .flat_map(|source| source.split(".route(").skip(1))
    {
        let mut parts = route.splitn(3, '"');
        let path = parts.nth(1).expect("an address");
        let handlers = parts.next().expect("handlers");
        let end = handlers.find("\n        .").unwrap_or(handlers.len());
        let handlers = &handlers[..handlers.find("\n}").unwrap_or(end).min(end)];
        for method in ["get", "post", "patch", "delete"] {
            let own = [" ", "\n", "."].map(|before| format!("{before}{method}("));
            if own.iter().any(|call| handlers.contains(call)) {
                doors.push((method.to_uppercase(), path.to_owned()));
            }
        }
    }
    doors
}

async fn change(app: &App, sql: &'static str) {
    let done = app.db.write(move |change| change.execute(sql, [])).await;
    done.expect(sql);
}

#[test]
fn the_table_has_every_address() {
    let mut written = written();
    let table = DOORS.iter().map(|(method, path, _)| (*method, *path));
    let mut table: Vec<_> = table.map(|(a, b)| (a.to_owned(), b.to_owned())).collect();
    written.sort();
    table.sort();
    assert_eq!(written, table);
}

/// With an empty body and names of nothing: whoever comes past the door hears that something is
/// wrong with the request, never 401 or 403.
#[tokio::test]
async fn everybody_at_every_door() {
    let (app, _folder) = app();
    person(&app, "Olga", Role::Owner).await;
    // Guests have no session: nothing here opens for them.
    change(&app, "UPDATE platform SET guests = 1").await;
    for (index, (method, path, needs)) in DOORS.iter().enumerate() {
        let method: Method = method.parse().expect("a method");
        let path = format!("/api{path}")
            .replace("{id}", "770077")
            .replace("{code}", "bcdfg")
            .replace("{name}", "battuta.db");
        let asked = async |cookie: &str| {
            let body = Some(json!({}));
            ask(&app, method.clone(), &path, cookie, body).await
        };
        let user = person(&app, &format!("user {index}"), Role::User).await;
        let admin = person(&app, &format!("admin {index}"), Role::Admin).await;
        let suspended = person(&app, &format!("late {index}"), Role::Admin).await;
        let expired = person(&app, &format!("old {index}"), Role::Admin).await;
        // Their sessions stay, as if nobody had closed them.
        change(
            &app,
            "UPDATE user SET suspended = 1 WHERE name GLOB 'late *'",
        )
        .await;
        change(
            &app,
            "UPDATE session SET expires_at = 1 WHERE user IN (
                 SELECT id FROM user WHERE name GLOB 'old *')",
        )
        .await;
        for (who, cookie) in [
            (Anybody, ""),
            (Anybody, "battuta=guess"),
            (Anybody, &suspended),
            (Anybody, &expired),
            (Person, &user),
            (Admin, &admin),
            (Owner, "battuta=secret of Olga"),
        ] {
            let (status, _, answer) = asked(cookie).await;
            let wanted = match who {
                _ if who >= *needs => None,
                Anybody => Some(StatusCode::UNAUTHORIZED),
                _ => Some(StatusCode::FORBIDDEN),
            };
            let barred = [StatusCode::UNAUTHORIZED, StatusCode::FORBIDDEN];
            let got = barred.contains(&status).then_some(status);
            assert_eq!(got, wanted, "{method} {path} as {who:?}: {answer}");
            assert!(!status.is_server_error(), "{method} {path} as {who:?}");
        }

        // In the browser of the owner, from another site.
        let request = Request::builder()
            .method(method.clone())
            .uri(&path)
            .header(header::COOKIE, "battuta=secret of Olga")
            .header(header::ORIGIN, "https://evil.example")
            .header("sec-fetch-site", "cross-site")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from("{}"));
        let (status, ..) = send(&app, request.expect("a request")).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{method} {path} from afar");
    }
}

/// A request whose body arrives only after something else has happened.
async fn held(
    app: &App,
    cookie: &str,
    (method, path, body): (Method, &str, &Value),
    meanwhile: &'static str,
) -> (StatusCode, HeaderMap, Value) {
    let (late, text) = (app.clone(), body.to_string());
    let body = stream::once(async move {
        change(&late, meanwhile).await;
        Ok::<_, std::convert::Infallible>(text)
    });
    let request = Request::builder()
        .method(method)
        .uri(format!("/api{path}"))
        .header(header::COOKIE, cookie)
        .header(header::ORIGIN, "http://localhost:8420")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from_stream(body.boxed()));
    send(app, request.expect("a request")).await
}

#[tokio::test]
async fn a_right_taken_away_stops_a_request_on_its_way() {
    let (app, _folder) = app();
    let run = crate::races::a_run();
    let push = "https://fcm.googleapis.com/fcm/send/abc";
    let requests = |user: &Value| {
        [
            (
                Method::POST,
                "/exams",
                json!({"language": "it", "layout": "it-linux", "passage": false}),
            ),
            (Method::POST, "/duels", json!({"to": null, "run": run})),
            (
                Method::POST,
                "/push",
                json!({"time": "19:30", "next": [], "subscription": {"endpoint": push}}),
            ),
            (Method::DELETE, "/push", json!({"all": true})),
            (
                Method::POST,
                "/sync",
                json!({"user": user, "cursor": 0, "count": 0, "digest": 0,
                    "runs": [], "events": [], "settings": []}),
            ),
        ]
    };
    for (index, meanwhile) in [
        "UPDATE user SET suspended = 1",
        "DELETE FROM session",
        "DELETE FROM user",
    ]
    .into_iter()
    .enumerate()
    {
        for request in 0..requests(&Value::Null).len() {
            let ada = person(&app, &format!("Ada {index} {request}"), Role::User).await;
            let info = ask(&app, Method::GET, "/api/info", &ada, None).await.2;
            let (method, path, body) = &requests(&info["me"]["id"])[request];
            let asked = (method.clone(), *path, body);
            let (status, _, answer) = held(&app, &ada, asked, meanwhile).await;
            let what = format!("{method} {path}, {meanwhile}: {answer}");
            assert_eq!(status, StatusCode::UNAUTHORIZED, "{what}");
        }
    }
    let left = app.db.read(|connection| {
        connection.query_row(
            "SELECT (SELECT count(*) FROM exam) + (SELECT count(*) FROM duel)
                 + (SELECT count(*) FROM reminder)",
            [],
            |row| row.get::<_, i64>(0),
        )
    });
    assert_eq!(left.await.expect("a count"), 0);
}

#[tokio::test]
async fn one_person_does_not_take_every_place() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let bea = person(&app, "Bea", Role::User).await;
    let first = 1;
    let places = join_all((0..PLACES).map(|_| app.turns.place(first))).await;
    assert!(places.iter().all(Result::is_ok));
    let export = async |cookie| ask(&app, Method::GET, "/api/export", cookie, None).await;
    let (status, _, answer) = export(&ada).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(answer["wait"], 2);
    assert_eq!(export(&bea).await.0, StatusCode::OK);
    drop(places);
    // A file that nobody has finished to read keeps its place.
    let request = Request::get("/api/export").header(header::COOKIE, &ada);
    let request = request.body(Body::empty()).expect("a request");
    let site = crate::static_files::Site::embedded();
    let half = tower::ServiceExt::oneshot(crate::router(app.clone(), site), request).await;
    let others = join_all((1..PLACES).map(|_| app.turns.place(first))).await;
    assert!(others.iter().all(Result::is_ok));
    assert!(app.turns.place(first).await.is_err());
    drop(half);
    assert!(app.turns.place(first).await.is_ok());
}

/// Four connections read for everybody: one person has one of them at most.
#[tokio::test]
async fn long_reading_waits_for_its_turn() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let wanted = json!({"language": "it", "layout": "it-linux", "passage": false});
    // The first person has the number 1.
    let turn = app.turns.of(1).acquire_owned().await.expect("a turn");
    for (method, path, body) in [
        (Method::GET, "/api/export", None),
        (Method::GET, "/api/boards?language=it", None),
        (Method::POST, "/api/exams", Some(wanted)),
    ] {
        let asked = ask(&app, method, path, &ada, body);
        let waits = tokio::time::timeout(std::time::Duration::from_millis(200), asked);
        assert!(waits.await.is_err(), "{path}");
    }
    drop(turn);
    let (status, ..) = ask(&app, Method::GET, "/api/export", &ada, None).await;
    assert_eq!(status, StatusCode::OK);
}
