//! Who may do what, through the whole server.

use std::time::Duration;

use axum::http::{Method, StatusCode, header};
use serde_json::{Value, json};

use crate::{
    accounts::tokens::{self, Kind},
    app::App,
    error::ApiError,
    guard::{self, Admin},
    testing::{app, ask, erased_after_leaving, person},
    wire::{BackupKind, ErrorCode, Role},
};

struct World {
    app: App,
    owner: String,
    admin: String,
    user: String,
    _folder: tempfile::TempDir,
}

impl World {
    /// An owner, an administrator, a user; `helper` and `guest` are there to be changed.
    async fn new() -> Self {
        let (app, folder) = app();
        let owner = person(&app, "owner", Role::Owner).await;
        let admin = person(&app, "admin", Role::Admin).await;
        let user = person(&app, "user", Role::User).await;
        person(&app, "helper", Role::Admin).await;
        person(&app, "guest", Role::User).await;
        Self {
            app,
            owner,
            admin,
            user,
            _folder: folder,
        }
    }

    async fn ask(
        &self,
        who: &str,
        method: &str,
        path: &str,
        body: Option<Value>,
    ) -> (StatusCode, Value) {
        let cookie = match who {
            "owner" => &self.owner,
            "admin" => &self.admin,
            "user" => &self.user,
            _ => "",
        };
        let method: Method = method.parse().expect("a method");
        let path = format!("/api/admin{path}");
        let (status, _, body) = ask(&self.app, method, &path, cookie, body).await;
        (status, body)
    }

    async fn id(&self, name: &str) -> i64 {
        let name = name.to_owned();
        self.app
            .db
            .read(move |connection| {
                connection.query_row("SELECT id FROM user WHERE folded = ?1", [name], |row| {
                    row.get(0)
                })
            })
            .await
            .expect("somebody with this name")
    }

    async fn count(&self, sql: &'static str) -> i64 {
        self.app
            .db
            .read(move |connection| connection.query_row(sql, [], |row| row.get(0)))
            .await
            .expect("a number")
    }

    /// Action and subject, the latest first.
    async fn audit(&self) -> Vec<(String, String)> {
        let (_, rows) = self.ask("owner", "GET", "/audit", None).await;
        rows.as_array()
            .expect("a list")
            .iter()
            .map(|row| {
                let text = |key: &str| row[key].as_str().expect("text").to_owned();
                (text("action"), text("subject"))
            })
            .collect()
    }
}

fn invite(role: &str) -> Value {
    json!({"role": role, "note": "class 3B", "days": 7, "uses": 2})
}

/// What the owner, an administrator, a user and a stranger get for each request. `@name` stands
/// for the number of a person. Every line starts from a new installation.
const RULES: &str = r#"
200 200 403 401 GET /users
200 200 403 401 GET /invites
200 200 403 401 GET /platform
200 200 403 401 GET /audit
200 200 403 401 GET /backups
200 200 403 401 POST /backups
200 200 403 401 PATCH /platform {"guests": true, "boards": true, "language": "it", "password": 10, "contact": ""}
204 204 403 401 POST /hidden {"language": "it", "code": "12", "hidden": true}

Only the owner may take a backup away. There is none with this name.
404 403 403 401 GET /backups/battuta-2026-12-25-030000-night.db

A user.
200 200 403 401 PATCH /users/@guest {"suspended": true}
200 200 403 401 PATCH /users/@guest {"role": "user"}
200 403 403 401 PATCH /users/@guest {"role": "admin"}
403 403 403 401 PATCH /users/@guest {"role": "owner"}
400 400 403 401 PATCH /users/@guest {"role": "king"}
204 204 403 401 DELETE /users/@guest
200 200 403 401 POST /users/@guest/reset

Another administrator.
200 403 403 401 PATCH /users/@helper {"suspended": true}
200 403 403 401 PATCH /users/@helper {"role": "user"}
403 403 403 401 PATCH /users/@helper {"role": "owner"}
204 403 403 401 DELETE /users/@helper
200 403 403 401 POST /users/@helper/reset

The owner, who is also themselves for the first column.
403 403 403 401 PATCH /users/@owner {"suspended": true}
403 403 403 401 PATCH /users/@owner {"role": "user"}
403 403 403 401 DELETE /users/@owner
403 403 403 401 POST /users/@owner/reset

Themselves, for an administrator and for a user.
200 403 403 401 PATCH /users/@admin {"suspended": true}
204 403 403 401 DELETE /users/@admin
200 403 403 401 PATCH /users/@user {"role": "admin"}

Nobody.
404 404 403 401 PATCH /users/999 {"suspended": true}
404 404 403 401 DELETE /users/me
404 404 403 401 DELETE /invites/999

Invites.
200 200 403 401 POST /invites {"role": "user", "note": "", "days": 7, "uses": 2}
200 403 403 401 POST /invites {"role": "admin", "note": "", "days": 7, "uses": 2}
403 403 403 401 POST /invites {"role": "owner", "note": "", "days": 7, "uses": 2}
"#;

#[tokio::test]
async fn the_rules_about_roles() {
    let rules = RULES
        .lines()
        .filter(|line| line.starts_with(|first: char| first.is_ascii_digit()));
    for rule in rules {
        let mut parts = rule.splitn(7, ' ');
        let expected: Vec<u16> = parts
            .by_ref()
            .take(4)
            .map(|code| code.parse().expect("a status"))
            .collect();
        let method = parts.next().expect("a method");
        let path = parts.next().expect("an address");
        let body: Option<Value> = parts
            .next()
            .map(|body| serde_json::from_str(body).expect("JSON"));
        for (who, expected) in ["owner", "admin", "user", "stranger"].iter().zip(expected) {
            let world = World::new().await;
            let mut path = path.to_owned();
            for name in ["owner", "admin", "user", "helper", "guest"] {
                let number = world.id(name).await.to_string();
                path = path.replace(&format!("@{name}"), &number);
            }
            let (status, answer) = world.ask(who, method, &path, body.clone()).await;
            assert_eq!(status, expected, "{who}: {rule}, {answer}");
            if !status.is_client_error() {
                continue;
            }
            // Whatever was refused has changed nothing, and nobody writes that it happened.
            let marks = world
                .count(
                    "SELECT (SELECT count(*) FROM audit) + (SELECT count(*) FROM token)
                         + (SELECT 5 - count(*) FROM user) + (SELECT sum(suspended) FROM user)
                         + (SELECT abs(count(*) - 2) FROM user WHERE role = 'admin')",
                )
                .await;
            assert_eq!(marks, 0, "{who}: {rule}");
        }
    }
}

#[tokio::test]
async fn suspending_closes_every_door() {
    let world = World::new().await;
    let helper = person(&world.app, "second", Role::Admin).await;
    let path = format!("/users/{}", world.id("second").await);
    let (status, _, link) = ask(
        &world.app,
        Method::POST,
        "/api/admin/invites",
        &helper,
        Some(invite("user")),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let url = link["url"].as_str().expect("a link");
    let secret = url
        .strip_prefix("http://localhost:8420/join#")
        .expect("our address")
        .to_owned();
    let valid = |secret: String| {
        world
            .app
            .db
            .read(move |connection| tokens::find(connection, Kind::Invite, &secret))
    };
    assert!(valid(secret.clone()).await.expect("a look").is_some());

    let (_, row) = world
        .ask("owner", "PATCH", &path, Some(json!({"suspended": true})))
        .await;
    assert_eq!(row["suspended"], true);
    assert!(valid(secret).await.expect("a look").is_none());
    // Back in, the old session is still gone.
    world
        .ask("owner", "PATCH", &path, Some(json!({"suspended": false})))
        .await;
    let (status, _, _) = ask(&world.app, Method::GET, "/api/admin/users", &helper, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

/// A request can be on its way for as long as it wants, one byte at a time.
#[tokio::test]
async fn a_request_that_began_before_does_not_get_through() {
    for (change, expected) in [
        (json!({"suspended": true}), ErrorCode::Unauthorized),
        (json!({"role": "user"}), ErrorCode::Forbidden),
    ] {
        let world = World::new().await;
        let mut headers = axum::http::HeaderMap::new();
        headers.insert(header::COOKIE, world.admin.parse().expect("a cookie"));
        let signed = guard::signed(&world.app, &headers).await;
        let admin = Admin(signed.expect("a look").expect("somebody"));

        let path = format!("/users/{}", world.id("admin").await);
        let (status, _) = world.ask("owner", "PATCH", &path, Some(change)).await;
        assert_eq!(status, StatusCode::OK);
        let late = super::change(&world.app, admin, |change, actor| {
            super::audit(change, &actor.name, "language", "late").map_err(Into::into)
        });
        let refused = late.await.expect_err("nobody may do this any more");
        assert!(matches!(refused, ApiError::Refused(code) if code == expected));
        assert_eq!(
            world
                .count("SELECT count(*) FROM audit WHERE subject = 'late'")
                .await,
            0
        );
    }
}

/// Otherwise an administrator could take the place of another one: a link made in time is enough.
#[tokio::test]
async fn a_new_administrator_has_no_old_reset_links() {
    let world = World::new().await;
    let path = format!("/users/{}", world.id("guest").await);
    world
        .ask("admin", "POST", &format!("{path}/reset"), None)
        .await;
    let open = "SELECT count(*) FROM token WHERE revoked_at IS NULL";
    assert_eq!(world.count(open).await, 1);
    world
        .ask("owner", "PATCH", &path, Some(json!({"role": "admin"})))
        .await;
    assert_eq!(world.count(open).await, 0);
}

#[tokio::test]
async fn erasing_takes_everything_away() {
    let world = World::new().await;
    let id = world.id("guest").await;
    world
        .app
        .db
        .write(move |change| {
            change.execute(
                "INSERT INTO run (user, id, seq, at, day, place, language, layout, body, keys)
                 VALUES (?1, 'r', 1, 0, '2026-12-25', 'test:60s', 'it', 'it-linux', '{}',
                     CAST('secret keystrokes' AS BLOB))",
                [id],
            )
        })
        .await
        .expect("a run");
    let path = format!("/users/{id}");
    let (status, _) = world.ask("admin", "DELETE", &path, None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(world.count("SELECT count(*) FROM run").await, 0);
    assert_eq!(world.count("SELECT count(*) FROM session").await, 4);
    for file in ["battuta.db", "battuta.db-wal"] {
        let bytes = std::fs::read(world.app.config.data.join(file)).unwrap_or_default();
        let found = bytes.windows(17).any(|part| part == b"secret keystrokes");
        assert!(!found, "{file}");
    }
    assert_eq!(
        world.audit().await,
        [("user_erased".into(), "guest".into())]
    );
}

#[tokio::test]
async fn erasing_goes_on_when_the_page_is_closed() {
    let world = World::new().await;
    let id = world.id("guest").await;
    let secret = "INSERT INTO setting (user, key, seq, at, value) VALUES (?1, 'k', 1, 1, 'secret keystrokes')";
    let written = world
        .app
        .db
        .write(move |change| change.execute(secret, [id]));
    written.await.expect("a setting");
    let path = format!("/users/{id}");
    let erased = erased_after_leaving(
        &world.app,
        world.ask("admin", "DELETE", &path, None),
        "SELECT NOT EXISTS (SELECT 1 FROM setting)",
        b"secret keystrokes",
    );
    assert!(erased.await);
}

#[tokio::test]
async fn only_the_latest_reset_link_works_and_for_a_day() {
    let world = World::new().await;
    let id = world.id("guest").await;
    let path = format!("/users/{id}/reset");
    let mut secrets = Vec::new();
    for _ in 0..2 {
        let (_, link) = world.ask("admin", "POST", &path, None).await;
        let left = link["expires_at"].as_i64().expect("a time") - crate::app::now();
        assert!((86_390_000..=86_400_000).contains(&left));
        let url = link["url"].as_str().expect("a link");
        let secret = url.strip_prefix("http://localhost:8420/reset#");
        secrets.push(secret.expect("our address").to_owned());
    }
    let mut found = Vec::new();
    for secret in secrets {
        let token = world
            .app
            .db
            .read(move |connection| tokens::find(connection, Kind::Reset, &secret))
            .await
            .expect("a look");
        found.push(token.and_then(|token| token.user));
    }
    assert_eq!(found, [None, Some(id)]);
}

#[tokio::test]
async fn invites_have_limits_and_say_who_came() {
    let world = World::new().await;
    for (key, value) in [
        ("days", json!(0)),
        ("days", json!(366)),
        ("uses", json!(0)),
        ("uses", json!(-1)),
        ("note", json!("è".repeat(201))),
    ] {
        let mut body = invite("user");
        body[key] = value;
        let (status, _) = world.ask("owner", "POST", "/invites", Some(body)).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{key}");
    }
    let mut body = invite("user");
    body["uses"] = Value::Null;
    world.ask("admin", "POST", "/invites", Some(body)).await;
    world
        .ask("owner", "POST", "/invites", Some(invite("admin")))
        .await;
    world
        .app
        .db
        .write(|change| {
            change.execute(
                "INSERT INTO joined (user, token)
                 SELECT id, (SELECT max(id) FROM token) FROM user WHERE folded = 'helper'",
                [],
            )
        })
        .await
        .expect("somebody who joined");

    let (_, rows) = world.ask("admin", "GET", "/invites", None).await;
    assert_eq!(rows[0]["joined"], json!(["helper"]));
    assert_eq!(rows[0]["role"], "admin");
    assert_eq!(rows[0]["max_uses"], 2);
    assert_eq!(rows[1]["max_uses"], Value::Null);
    assert!(!rows.to_string().contains("hash"));

    // An administrator cannot revoke what only the owner can make.
    let path = |row: usize| format!("/invites/{}", rows[row]["id"]);
    let refused = world.ask("admin", "DELETE", &path(0), None).await.0;
    assert_eq!(refused, StatusCode::FORBIDDEN);
    for _ in 0..2 {
        let done = world.ask("admin", "DELETE", &path(1), None).await.0;
        assert_eq!(done, StatusCode::NO_CONTENT);
    }
    let (_, rows) = world.ask("admin", "GET", "/invites", None).await;
    assert_eq!(
        (&rows[0]["revoked"], &rows[1]["revoked"]),
        (&json!(false), &json!(true))
    );
    let actions: Vec<_> = world
        .audit()
        .await
        .into_iter()
        .map(|(action, _)| action)
        .collect();
    assert_eq!(actions, ["invite_revoked", "invite_admin", "invite_user"]);
}

#[tokio::test]
async fn settings_and_hidden_sentences_reach_everybody() {
    let world = World::new().await;
    let platform = |password: u32, language: &str| {
        Some(json!({
            "guests": true, "boards": true, "language": language, "password": password,
            "contact": " Marta, marta@example.org\n",
        }))
    };
    for (password, language) in [(7, "it"), (65, "it"), (300, "it"), (8, ""), (8, "../it")] {
        let (status, _) = world
            .ask("owner", "PATCH", "/platform", platform(password, language))
            .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{password} {language}");
    }
    world
        .ask("owner", "PATCH", "/platform", platform(8, "it"))
        .await;
    let hide = |hidden: bool| Some(json!({"language": "it", "code": "12", "hidden": hidden}));
    // Twice: the second time there is nothing to do.
    for hidden in [true, true] {
        world.ask("admin", "POST", "/hidden", hide(hidden)).await;
    }
    let (_, _, info) = ask(&world.app, Method::GET, "/api/info", "", None).await;
    assert_eq!(
        (&info["guests"], &info["password"], &info["contact"]),
        (&json!(true), &json!(8), &json!("Marta, marta@example.org"))
    );
    assert_eq!(info["hidden"], json!({"it": ["12"]}));
    world.ask("admin", "POST", "/hidden", hide(false)).await;
    let (_, _, info) = ask(&world.app, Method::GET, "/api/info", "", None).await;
    assert_eq!(info["hidden"], json!({}));
    let expected = [
        ("sentence_shown", "it 12"),
        ("sentence_hidden", "it 12"),
        ("contact", "Marta, marta@example.org"),
        ("password", "8"),
        ("language", "it"),
        ("guests_on", ""),
    ];
    assert_eq!(
        world.audit().await,
        expected.map(|(action, subject)| (action.to_owned(), subject.to_owned()))
    );
}

#[tokio::test]
async fn there_is_room_for_so_many_hidden_sentences() {
    let world = World::new().await;
    world
        .app
        .db
        .write(|change| {
            change.execute(
                "WITH RECURSIVE number (n) AS
                     (SELECT 1 UNION ALL SELECT n + 1 FROM number WHERE n < 2000)
                 INSERT INTO hidden (language, code) SELECT 'it', n FROM number",
                [],
            )
        })
        .await
        .expect("a change");
    let hide = async |language: &str, hidden: bool| {
        let body = json!({"language": language, "code": "new", "hidden": hidden});
        world.ask("admin", "POST", "/hidden", Some(body)).await.0
    };
    assert_eq!(hide("it", true).await, StatusCode::CONFLICT);
    assert_eq!(hide("it", false).await, StatusCode::NO_CONTENT);
    assert_eq!(hide("pt-BR", true).await, StatusCode::NO_CONTENT);
}

/// The folder is taken, so that this holds however fast the disk is.
#[tokio::test]
async fn one_backup_at_a_time() {
    let world = World::new().await;
    let backup = world.app.config.data.join("backup");
    std::fs::create_dir(&backup).expect("a writable folder");
    let lock = std::fs::File::open(&backup).expect("a folder");
    lock.lock().expect("a lock");
    let db = world.app.db.clone();
    let first = tokio::spawn(async move { db.backup(BackupKind::Night).await });
    tokio::time::sleep(Duration::from_millis(50)).await;
    let second = world.ask("admin", "POST", "/backups", None);
    let second = tokio::time::timeout(Duration::from_secs(5), second).await;
    let (status, reply) = second.expect("an answer at once");
    assert_eq!(
        (status, &reply["error"]),
        (StatusCode::TOO_MANY_REQUESTS, &json!("too_many_requests"))
    );
    lock.unlock().expect("a lock");
    first.await.expect("a task").expect("a backup");
    let (status, _) = world.ask("admin", "POST", "/backups", None).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn only_the_owner_knows_the_exact_size_of_a_backup() {
    let world = World::new().await;
    let (_, made) = world.ask("admin", "POST", "/backups", None).await;
    assert_eq!(made["size"], 1_000_000);
    let (_, listed) = world.ask("admin", "GET", "/backups", None).await;
    assert_eq!(listed["rows"][0]["size"], 1_000_000);
    let (_, listed) = world.ask("owner", "GET", "/backups", None).await;
    let size = listed["rows"][0]["size"].as_u64().expect("a size");
    assert!(size > 0 && size < 1_000_000);
}

#[tokio::test]
async fn the_audit_comes_in_pages() {
    let world = World::new().await;
    world
        .app
        .db
        .write(|change| {
            for number in 1..=60 {
                super::audit(change, "owner", "language", &number.to_string())?;
            }
            Ok(())
        })
        .await
        .expect("a long history");
    let mut path = "/audit".to_owned();
    let mut sizes = Vec::new();
    loop {
        let (_, rows) = world.ask("admin", "GET", &path, None).await;
        let rows = rows.as_array().expect("a list");
        sizes.push(rows.len());
        let Some(last) = rows.last() else { break };
        path = format!("/audit?before={}", last["id"]);
    }
    assert_eq!(sizes, [50, 10, 0]);
    let (status, _) = world.ask("admin", "GET", "/audit?before=x", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_owner_downloads_a_backup() {
    use http_body_util::BodyExt as _;
    use tower::ServiceExt as _;

    let world = World::new().await;
    // Longer than one piece.
    world
        .app
        .db
        .write(|change| super::audit(change, "owner", "language", &"x".repeat(200_000)))
        .await
        .expect("a large database");
    let (_, made) = world.ask("admin", "POST", "/backups", None).await;
    let name = made["name"].as_str().expect("a name");
    let (_, listed) = world.ask("admin", "GET", "/backups", None).await;
    assert_eq!(listed, json!({"rows": [made], "failed_at": null}));

    let request = axum::http::Request::get(format!("/api/admin/backups/{name}"))
        .header(header::COOKIE, &world.owner)
        .body(axum::body::Body::empty())
        .expect("valid request");
    let response = crate::router(world.app.clone(), crate::static_files::Site::embedded())
        .oneshot(request)
        .await
        .expect("infallible service");
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response.headers()[header::CONTENT_DISPOSITION],
        format!("attachment; filename=\"{name}\"")
    );
    let bytes = response.into_body().collect().await.expect("whole body");
    let stored = std::fs::read(world.app.config.data.join("backup").join(name));
    assert_eq!(bytes.to_bytes(), stored.expect("the file"));

    for bad in ["..%2Fbattuta.db", "%2Fetc%2Fpasswd", "battuta.db", "%FF"] {
        let (status, _) = world
            .ask("owner", "GET", &format!("/backups/{bad}"), None)
            .await;
        assert!(status.is_client_error(), "{bad}");
    }
    assert_eq!(
        world.audit().await[0],
        ("backup_downloaded".into(), name.into())
    );
}

/// Administrators see who is there, never how they type.
#[tokio::test]
async fn no_practice_in_any_answer() {
    let world = World::new().await;
    let id = world.id("guest").await;
    world
        .app
        .db
        .write(move |change| {
            change.execute_batch(&format!(
                "UPDATE user SET clock = 7654321, seen_day = '2026-12-24' WHERE id = {id};
                 INSERT INTO run (user, id, seq, at, day, place, language, layout, body, points)
                 VALUES ({id}, 'run-7654321', 7654321, 7654321, '2020-02-02', 'test:7654321', 'it',
                     'it-linux', '7654321', 7654321);
                 INSERT INTO event (user, id, seq, at, day, kind, data)
                 VALUES ({id}, 'event-7654321', 7654322, 7654321, '2020-02-02', 'buy', '7654321');
                 INSERT INTO setting (user, key, seq, at, value)
                 VALUES ({id}, 'key-7654321', 7654323, 7654321, '7654321');"
            ))
        })
        .await
        .expect("some practice");
    for path in ["/users", "/invites", "/platform", "/audit", "/backups"] {
        let (status, answer) = world.ask("owner", "GET", path, None).await;
        assert_eq!(status, StatusCode::OK);
        let text = answer.to_string();
        assert!(
            !text.contains("7654321") && !text.contains("2020-02-02"),
            "{path}"
        );
    }
    let (_, users) = world.ask("owner", "GET", "/users", None).await;
    let guest = users
        .as_array()
        .and_then(|users| users.iter().find(|user| user["id"] == id))
        .and_then(Value::as_object)
        .expect("the person");
    // A new field here needs a good reason.
    let mut fields: Vec<_> = guest.keys().map(String::as_str).collect();
    fields.sort_unstable();
    assert_eq!(
        fields,
        ["created_at", "id", "name", "role", "seen_day", "suspended"]
    );
}
