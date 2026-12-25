//! Every promise of the accounts, asked through the whole server.

use std::{net::SocketAddr, os::unix::fs::PermissionsExt as _, time::Duration};

use axum::{
    body::Body,
    extract::ConnectInfo,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use p256::ecdsa::{Signature, SigningKey, signature::Signer as _};
use serde_json::{Value, json};
use sha2::{Digest as _, Sha256};

use super::{
    FREE_FOR_NAME, Kind, erase, reset_link, sessions, setup,
    tokens::{self, New},
};
use crate::{
    app::{App, now, sha256},
    guard,
    testing::{app, ask, erased_after_leaving, send},
    wire::Role,
};

const PASSWORD: &str = "four slow green snails";
const OTHER: &str = "five quick blue snails";
const FIREFOX: &str = "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0";

type Reply = (StatusCode, HeaderMap, Value);

async fn post(app: &App, path: &str, cookie: &str, body: Value) -> Reply {
    ask(
        app,
        Method::POST,
        &format!("/api{path}"),
        cookie,
        Some(body),
    )
    .await
}

async fn get(app: &App, path: &str, cookie: &str) -> Reply {
    ask(app, Method::GET, &format!("/api{path}"), cookie, None).await
}

/// From a browser and an address of our choice, through a proxy or not.
async fn post_from(app: &App, peer: &str, forwarded: &str, path: &str, body: Value) -> Reply {
    let peer: SocketAddr = peer.parse().expect("an address");
    let request = Request::post(format!("/api{path}"))
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::USER_AGENT, FIREFOX)
        .header("x-forwarded-for", forwarded)
        .extension(ConnectInfo(peer))
        .body(Body::from(body.to_string()))
        .expect("valid request");
    send(app, request).await
}

#[track_caller]
fn refused(reply: &Reply, status: u16, code: &str) {
    assert_eq!(
        (reply.0.as_u16(), &reply.2["error"]),
        (status, &json!(code))
    );
    assert!(!reply.1.contains_key(header::SET_COOKIE));
}

/// The cookie that an answer sets, as a browser sends it back.
#[track_caller]
fn cookie(reply: &Reply) -> String {
    assert_eq!(reply.0, StatusCode::OK, "{}", reply.2);
    let cookie = reply.1[header::SET_COOKIE].to_str().expect("text");
    cookie.split(';').next().expect("a cookie").to_owned()
}

async fn owner(app: &App) -> String {
    let secret = setup_token(app).await;
    let body = json!({ "token": secret, "name": "Olga", "password": PASSWORD, "language": "it" });
    cookie(&post(app, "/setup", "", body).await)
}

async fn setup_token(app: &App) -> String {
    let line = setup::prepare(app).await.expect("a start").expect("a line");
    line.rsplit(' ').next().expect("a token").to_owned()
}

async fn invite(app: &App, uses: i64, lasts: i64) -> String {
    let new = move |change: &rusqlite::Transaction<'_>| {
        tokens::create(
            change,
            &New {
                kind: Kind::Invite,
                role: Some(Role::User),
                user: None,
                note: "class",
                uses,
                by: None,
                lasts,
            },
        )
    };
    app.db.write(new).await.expect("an invite")
}

async fn join(app: &App, name: &str) -> String {
    let token = invite(app, 1, 60_000).await;
    let body = json!({ "token": token, "name": name, "password": PASSWORD });
    cookie(&post(app, "/join", "", body).await)
}

async fn login(app: &App, name: &str, password: &str) -> Reply {
    post(
        app,
        "/login",
        "",
        json!({ "name": name, "password": password }),
    )
    .await
}

async fn count(app: &App, query: &'static str) -> i64 {
    app.db
        .read(move |connection| connection.query_row(query, [], |row| row.get(0)))
        .await
        .expect("a number")
}

async fn change(app: &App, statement: &'static str) {
    app.db
        .write(move |change| change.execute_batch(statement))
        .await
        .expect("a change");
}

async fn audit(app: &App) -> Vec<String> {
    app.db
        .read(|connection| {
            connection
                .prepare("SELECT actor || '|' || action || '|' || subject FROM audit ORDER BY id")?
                .query_map([], |row| row.get(0))?
                .collect()
        })
        .await
        .expect("the audit")
}

#[tokio::test]
async fn the_first_start_creates_the_owner_once() {
    let (app, folder) = app();
    let file = folder.path().join("setup-token");
    let line = setup::prepare(&app)
        .await
        .expect("a start")
        .expect("a line");
    assert!(line.contains(" http://localhost:8420/setup "), "{line}");
    let secret = line.rsplit(' ').next().expect("a token").to_owned();
    let mode = file.metadata().expect("a file").permissions().mode();
    assert_eq!(mode & 0o777, 0o600);
    assert_eq!(setup::command(&app.config), Ok(line.clone()));
    // The same after a restart, another one if somebody deleted the file.
    assert_eq!(setup::prepare(&app).await.expect("a start"), Some(line));
    std::fs::remove_file(&file).expect("a file");
    let again = setup_token(&app).await;
    assert_ne!(again, secret);

    let body = |token: &str, name: &str, password: &str, language: &str| json!({ "token": token, "name": name, "password": password, "language": language });
    for (body, code) in [
        (body(&secret, "Olga", PASSWORD, "it"), "bad_token"),
        (body(&again, "O", PASSWORD, "it"), "bad_name"),
        (body(&again, "Olga", "too short", "it"), "weak_password"),
        (body(&again, "Olga", PASSWORD, "it'"), "bad_request"),
    ] {
        refused(&post(&app, "/setup", "", body).await, 400, code);
    }
    let asked = post(&app, "/token", "", json!({ "token": again })).await;
    assert_eq!(asked.2, json!({ "kind": "setup", "name": null }));
    let reply = post(&app, "/setup", "", body(&again, "Olga", PASSWORD, "it")).await;
    let owner = cookie(&reply);
    assert_eq!(
        (&reply.2["name"], &reply.2["role"]),
        (&json!("Olga"), &json!("owner"))
    );

    assert!(!file.exists());
    assert!(setup::command(&app.config).is_err());
    assert_eq!(setup::prepare(&app).await.expect("a start"), None);
    refused(
        &post(&app, "/setup", "", body(&again, "Ugo", PASSWORD, "it")).await,
        404,
        "not_found",
    );
    let (_, _, info) = get(&app, "/info", &owner).await;
    assert_eq!(
        (&info["setup"], &info["language"]),
        (&json!(false), &json!("it"))
    );
    assert_eq!(info["me"]["name"], "Olga");
    assert_eq!(audit(&app).await, ["Olga|setup|Olga"]);
}

#[tokio::test]
async fn the_cookie_is_out_of_reach() {
    let (mut app, _folder) = app();
    owner(&app).await;
    let secret = |reply: &Reply| {
        reply.1[header::SET_COOKIE]
            .to_str()
            .expect("text")
            .to_owned()
    };
    let plain = secret(&login(&app, "Olga", PASSWORD).await);
    assert!(plain.starts_with("battuta="), "{plain}");
    assert!(plain.ends_with("; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax"));

    std::sync::Arc::get_mut(&mut app.config)
        .expect("nobody else")
        .public_url = "https://battuta.example.com".parse().expect("an address");
    let body = json!({ "name": "Olga", "password": PASSWORD });
    let reply = post_from(&app, "172.18.0.2:9", "203.0.113.9", "/login", body).await;
    let safe = secret(&reply);
    assert!(safe.starts_with("__Host-battuta="), "{safe}");
    assert!(safe.ends_with("; SameSite=Lax; Secure"), "{safe}");
    // Only the hash is kept.
    let value = safe.split(['=', ';']).nth(1).expect("a value").to_owned();
    let hash = sha256(&value);
    let kept = app
        .db
        .read(move |connection| {
            connection.query_row(
                "SELECT count(*) FROM session WHERE hash = ?1",
                [hash],
                |row| row.get::<_, i64>(0),
            )
        })
        .await;
    assert_eq!(kept.expect("a number"), 1);
}

#[tokio::test]
async fn names_are_compared_as_people_see_them() {
    let (app, _folder) = app();
    owner(&app).await;
    for name in ["olga", "OLGA", " Olga ", "Ｏlga"] {
        assert_eq!(
            login(&app, name, PASSWORD).await.0,
            StatusCode::OK,
            "{name}"
        );
    }
    let token = invite(&app, 1, 60_000).await;
    for name in ["olga", "0lga", "OIga"] {
        let body = json!({ "token": token, "name": name, "password": PASSWORD });
        refused(&post(&app, "/join", "", body).await, 409, "name_taken");
    }
}

#[tokio::test]
async fn a_wrong_name_and_a_wrong_password_look_the_same() {
    let (app, _folder) = app();
    owner(&app).await;
    for (name, password) in [("Olga", OTHER), ("Nobody", PASSWORD), ("", "")] {
        let reply = login(&app, name, password).await;
        refused(&reply, 401, "wrong_credentials");
        assert_eq!(reply.2, json!({ "error": "wrong_credentials" }));
    }
    // Both wait for a place to compute a hash, and neither gets one while others hold them.
    let permits = app.accounts.hasher.hold().await;
    for name in ["Olga", "Nobody"] {
        let reply = login(&app, name, OTHER).await;
        refused(&reply, 429, "too_many_requests");
        assert_eq!(reply.2["wait"], 2);
    }
    drop(permits);
    assert_eq!(login(&app, "Olga", PASSWORD).await.0, StatusCode::OK);
}

#[tokio::test]
async fn guessing_gets_slower_for_a_name() {
    let (app, _folder) = app();
    owner(&app).await;
    let guess = async |name: &str, from: &str| {
        let body = json!({ "name": name, "password": OTHER });
        post_from(&app, "172.18.0.2:9", from, "/login", body).await
    };
    // From another address each time, and with the name written in other ways.
    for (number, name) in ["Olga", "olga", "OLGA", "Ｏlga", "Оlga"].iter().enumerate() {
        let from = format!("203.0.113.{number}");
        refused(&guess(name, &from).await, 401, "wrong_credentials");
    }
    let reply = guess("Olga", "203.0.113.200").await;
    refused(&reply, 429, "too_many_requests");
    assert_eq!(reply.2["wait"], 2);
    // Not even the right one passes, or the answer would say which one it is.
    refused(
        &login(&app, "Olga", PASSWORD).await,
        429,
        "too_many_requests",
    );
    refused(
        &guess("Ugo", "203.0.113.200").await,
        401,
        "wrong_credentials",
    );
}

#[tokio::test]
async fn guessing_gets_slower_for_an_address() {
    let (app, _folder) = app();
    owner(&app).await;
    let tries = std::cell::Cell::new(0);
    let guess = async |peer: &str, forwarded: &str| {
        tries.set(tries.get() + 1);
        let body = json!({ "name": format!("Nobody {}", tries.get()), "password": OTHER });
        post_from(&app, peer, forwarded, "/login", body).await
    };
    // What the browser claims about itself comes before what the proxy has seen.
    for number in 0..20 {
        let reply = guess("172.18.0.2:9", &format!("198.51.100.{number}, 203.0.113.9")).await;
        refused(&reply, 401, "wrong_credentials");
    }
    let reply = guess("172.18.0.2:9", "198.51.100.99, 203.0.113.9").await;
    refused(&reply, 429, "too_many_requests");
    // Without a proxy the header is only a claim.
    refused(
        &guess("198.51.100.7:9", "203.0.113.9").await,
        401,
        "wrong_credentials",
    );
    refused(
        &guess("172.18.0.2:9", "203.0.113.10").await,
        401,
        "wrong_credentials",
    );
}

/// What somebody who has guessed for a minute leaves: nobody can try again for half a minute.
fn besiege(brake: &super::limits::Brake, key: &str) {
    let now = now();
    let mut at = now - 70_000;
    while at <= now {
        if let Err(wait) = brake.count(key, at) {
            at += i64::from(wait) * 1000;
        }
    }
}

#[tokio::test]
async fn whoever_guesses_stops_nobody_who_does_not() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    add_passkey(&app, &ada, &mut key).await;
    let link = reset_link(&app.config, "Ada").expect("a link");
    besiege(&app.accounts.addresses, "127.0.0.1");
    refused(
        &login(&app, "Olga", PASSWORD).await,
        429,
        "too_many_requests",
    );

    cookie(&use_passkey(&app, &mut key).await);
    join(&app, "Ugo").await;
    let body = json!({ "token": link.rsplit('#').next(), "password": OTHER });
    let reset = post(&app, "/reset", "", body).await;
    assert_eq!(reset.0, StatusCode::NO_CONTENT);
    let body = json!({ "current": PASSWORD, "password": OTHER });
    let changed = post(&app, "/password", &olga, body).await;
    assert_eq!(changed.0, StatusCode::NO_CONTENT);
}

/// The cookie that stays when somebody signs out.
#[track_caller]
fn mark(reply: &Reply) -> String {
    let cookies = reply.1.get_all(header::SET_COOKIE).iter();
    let mut cookies = cookies.map(|cookie| cookie.to_str().expect("text"));
    let mark = cookies.find(|cookie| cookie.starts_with("battuta-known="));
    let mark = mark.expect("a mark");
    assert!(mark.ends_with("; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax"));
    mark.split(';').next().expect("a cookie").to_owned()
}

#[tokio::test]
async fn nobody_is_kept_out_of_their_own_browser() {
    let (app, _folder) = app();
    owner(&app).await;
    join(&app, "Ada").await;
    let own = mark(&login(&app, "Olga", PASSWORD).await);
    let other = mark(&login(&app, "Ada", PASSWORD).await);
    let from = async |mark: &str, password: &str| {
        let body = json!({ "name": "Olga", "password": password });
        post(&app, "/login", mark, body).await
    };
    besiege(&app.accounts.addresses, "127.0.0.1");
    besiege(&app.accounts.names, "olga");
    for stranger in ["", other.as_str(), "battuta-known=guess"] {
        refused(&from(stranger, PASSWORD).await, 429, "too_many_requests");
    }
    refused(&from(&own, OTHER).await, 401, "wrong_credentials");
    let entered = from(&own, PASSWORD).await;
    // The same one: a computer that many use does not collect them.
    assert_eq!(mark(&entered), own);
    // Whoever guesses there waits like everybody else.
    for _ in 0..4 {
        refused(&from(&own, OTHER).await, 401, "wrong_credentials");
    }
    refused(&from(&own, PASSWORD).await, 429, "too_many_requests");

    // Another password, another mark: from a browser that is signed in, or with a link.
    let olga = cookie(&entered);
    let body = json!({ "current": PASSWORD, "password": OTHER });
    let new = mark(&post(&app, "/password", &olga, body).await);
    refused(&from(&own, OTHER).await, 429, "too_many_requests");
    cookie(&from(&new, OTHER).await);
    let link = reset_link(&app.config, "Olga").expect("a link");
    let body = json!({ "token": link.rsplit('#').next(), "password": PASSWORD });
    let reset = post(&app, "/reset", "", body).await;
    assert!(!reset.1.values().any(|value| {
        let value = value.to_str().expect("text");
        value.starts_with("battuta=")
    }));
    cookie(&from(&mark(&reset), PASSWORD).await);
}

#[tokio::test]
async fn the_waits_do_not_say_who_signs_in() {
    let (app, _folder) = app();
    owner(&app).await;
    for _ in 0..4 {
        refused(&login(&app, "Olga", OTHER).await, 401, "wrong_credentials");
    }
    cookie(&login(&app, "Olga", PASSWORD).await);
    refused(&login(&app, "Olga", OTHER).await, 401, "wrong_credentials");
    refused(&login(&app, "Olga", OTHER).await, 429, "too_many_requests");
}

#[tokio::test]
async fn an_invite_is_not_a_list_of_who_is_here() {
    let (app, _folder) = app();
    owner(&app).await;
    let token = invite(&app, tokens::ANY, 60_000).await;
    let body = |name: &str| json!({ "token": token, "name": name, "password": PASSWORD });
    for _ in 0..20 {
        refused(
            &post(&app, "/join", "", body("Olga")).await,
            409,
            "name_taken",
        );
    }
    // Not even for a name that is free, or the answer would tell.
    for name in ["Olga", "Ada"] {
        refused(
            &post(&app, "/join", "", body(name)).await,
            429,
            "too_many_requests",
        );
    }
    let elsewhere = post_from(&app, "172.18.0.2:9", "203.0.113.9", "/join", body("Ada")).await;
    cookie(&elsewhere);
}

#[tokio::test]
async fn a_whole_class_signs_in_from_one_address() {
    let (app, _folder) = app();
    owner(&app).await;
    let token = invite(&app, tokens::ANY, 60_000).await;
    for _ in 0..30 {
        let reply = post(&app, "/token", "", json!({ "token": token })).await;
        assert_eq!(reply.2, json!({ "kind": "invite", "name": null }));
    }
    change(&app, "UPDATE token SET created_by = (SELECT id FROM user)").await;
    let reply = post(&app, "/token", "", json!({ "token": token })).await;
    assert_eq!(reply.2["name"], "Olga", "who invites");
    for _ in 0..8 {
        assert_eq!(login(&app, "Olga", PASSWORD).await.0, StatusCode::OK);
    }
}

#[tokio::test]
async fn an_invite_lets_in_as_many_as_it_says() {
    let (app, _folder) = app();
    owner(&app).await;
    let token = invite(&app, 2, 60_000).await;
    let body =
        |token: &str, name: &str| json!({ "token": token, "name": name, "password": PASSWORD });
    // What goes wrong does not use it.
    refused(
        &post(&app, "/join", "", body(&token, "a/b")).await,
        400,
        "bad_name",
    );
    refused(
        &post(&app, "/join", "", body(&token, "Olga")).await,
        409,
        "name_taken",
    );
    let (ada, ugo, eva) = tokio::join!(
        post(&app, "/join", "", body(&token, "Ada")),
        post(&app, "/join", "", body(&token, "Ugo")),
        post(&app, "/join", "", body(&token, "Eva")),
    );
    let entered = [&ada, &ugo, &eva].map(|reply| reply.0 == StatusCode::OK);
    assert_eq!(entered.iter().filter(|entered| **entered).count(), 2);
    refused(
        &post(&app, "/token", "", json!({ "token": token })).await,
        400,
        "bad_token",
    );
    assert_eq!(count(&app, "SELECT count(*) FROM joined").await, 2);
    assert_eq!(
        count(&app, "SELECT count(*) FROM user WHERE role = 'user'").await,
        2
    );

    let expired = invite(&app, 1, -1).await;
    refused(
        &post(&app, "/join", "", body(&expired, "Leo")).await,
        400,
        "bad_token",
    );
    let revoked = invite(&app, 1, 60_000).await;
    change(&app, "UPDATE token SET revoked_at = 1").await;
    refused(
        &post(&app, "/join", "", body(&revoked, "Leo")).await,
        400,
        "bad_token",
    );
}

#[tokio::test]
async fn two_people_cannot_take_the_same_name_at_once() {
    let (app, _folder) = app();
    owner(&app).await;
    let token = invite(&app, tokens::ANY, 60_000).await;
    let body = |name: &str| json!({ "token": token, "name": name, "password": PASSWORD });
    let (one, other) = tokio::join!(
        post(&app, "/join", "", body("Ada")),
        post(&app, "/join", "", body("ada")),
    );
    let (first, second) = if one.0 == StatusCode::OK {
        (one, other)
    } else {
        (other, one)
    };
    cookie(&first);
    refused(&second, 409, "name_taken");
    assert_eq!(
        count(&app, "SELECT uses FROM token WHERE kind = 'invite'").await,
        1
    );
}

#[tokio::test]
async fn a_reset_link_changes_one_password() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    // While the server runs, as an administrator does from the terminal.
    assert!(reset_link(&app.config, "Nobody").is_err());
    let unused = reset_link(&app.config, "ada").expect("a link");
    let link = reset_link(&app.config, "ada").expect("a link");
    let secret = link
        .strip_prefix("http://localhost:8420/reset#")
        .expect("a secret after the hash");
    let reply = post(&app, "/token", "", json!({ "token": secret })).await;
    assert_eq!(reply.2, json!({ "kind": "reset", "name": "Ada" }));
    let body = |password: &str| json!({ "token": secret, "password": password });
    refused(
        &post(&app, "/reset", "", body("short")).await,
        400,
        "weak_password",
    );
    assert_eq!(
        post(&app, "/reset", "", body(OTHER)).await.0,
        StatusCode::NO_CONTENT
    );

    assert_eq!(
        get(&app, "/sessions", &ada).await.0,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(get(&app, "/sessions", &olga).await.0, StatusCode::OK);
    refused(
        &login(&app, "Ada", PASSWORD).await,
        401,
        "wrong_credentials",
    );
    assert_eq!(login(&app, "Ada", OTHER).await.0, StatusCode::OK);
    // Neither the same link again, nor another one made before.
    let unused = unused.rsplit('#').next().expect("a secret");
    for token in [secret, unused] {
        let body = json!({ "token": token, "password": PASSWORD });
        refused(&post(&app, "/reset", "", body).await, 400, "bad_token");
    }
    // An invite does not open the door of the resets, nor the other way round.
    let invite = invite(&app, 1, 60_000).await;
    let body = json!({ "token": invite, "password": OTHER });
    refused(&post(&app, "/reset", "", body).await, 400, "bad_token");
    assert_eq!(
        audit(&app).await,
        [
            "Olga|setup|Olga",
            "Ada|join|Ada",
            "$ battuta reset-link|reset_link|Ada",
            "$ battuta reset-link|reset_link|Ada",
            "Ada|reset|Ada",
        ]
    );
}

#[tokio::test]
async fn a_new_password_closes_the_other_sessions() {
    let (app, _folder) = app();
    let here = owner(&app).await;
    let there = cookie(&login(&app, "Olga", PASSWORD).await);
    let body = |current: &str, password: &str| json!({ "current": current, "password": password });
    let wrong = post(&app, "/password", &here, body(OTHER, OTHER)).await;
    refused(&wrong, 401, "wrong_credentials");
    let weak = post(&app, "/password", &here, body(PASSWORD, "passwordpassword")).await;
    refused(&weak, 400, "weak_password");
    change(
        &app,
        "INSERT INTO reminder_browser SELECT hash, hex(hash) FROM session",
    )
    .await;
    let mut done = post(&app, "/password", &here, body(PASSWORD, OTHER)).await;
    assert_eq!(done.0, StatusCode::NO_CONTENT);
    done.0 = StatusCode::OK;
    let new = cookie(&done);
    assert_eq!(get(&app, "/sessions", &new).await.0, StatusCode::OK);
    // Somebody may have copied the cookie of this browser too.
    for old in [&here, &there] {
        refused(&get(&app, "/sessions", old).await, 401, "unauthorized");
    }
    let reminders = "SELECT count(*) FROM reminder_browser JOIN session ON hash = session";
    assert_eq!(count(&app, reminders).await, 1);
    refused(
        &login(&app, "Olga", PASSWORD).await,
        401,
        "wrong_credentials",
    );
    assert_eq!(login(&app, "Olga", OTHER).await.0, StatusCode::OK);
}

#[tokio::test]
async fn somebody_takes_another_name() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let body = |name: &str, password: &str| json!({ "name": name, "password": password });
    let answers = [
        (body("Ada L.", OTHER), 401, "wrong_credentials"),
        (body("A", PASSWORD), 400, "bad_name"),
        (body("OLGA", PASSWORD), 409, "name_taken"),
    ];
    for (body, status, code) in answers {
        refused(&post(&app, "/name", &ada, body).await, status, code);
    }
    // The same one written in another way is not taken, and then a new one.
    for name in ["ADA", "Ada  Lovelace"] {
        let (status, _, kept) = post(&app, "/name", &ada, body(name, PASSWORD)).await;
        assert_eq!(
            (status, kept),
            (StatusCode::OK, json!(name.replace("  ", " ")))
        );
    }
    assert_eq!(
        login(&app, "ada lovelace", PASSWORD).await.0,
        StatusCode::OK
    );
    let (_, _, info) = get(&app, "/info", &ada).await;
    assert_eq!(info["me"]["name"], "Ada Lovelace");
    // The old one is free again.
    join(&app, "Ada").await;
    let lines = "SELECT count(*) FROM audit WHERE action = 'renamed' AND actor = 'ADA'
                 AND subject = 'Ada Lovelace'";
    assert_eq!(count(&app, lines).await, 1);
}

#[tokio::test]
async fn whoever_tries_names_has_to_wait() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    let body = json!({ "name": "Olga", "password": PASSWORD });
    for _ in 0..FREE_FOR_NAME {
        refused(
            &post(&app, "/name", &ada, body.clone()).await,
            409,
            "name_taken",
        );
    }
    refused(
        &post(&app, "/name", &ada, body).await,
        429,
        "too_many_requests",
    );
    let body = json!({ "name": "Olga B.", "password": PASSWORD });
    assert_eq!(post(&app, "/name", &olga, body).await.0, StatusCode::OK);
}

#[tokio::test]
async fn a_thief_does_not_win_against_a_reset_link() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let link = reset_link(&app.config, "Ada").expect("a link");
    let secret = link.rsplit('#').next().expect("a secret");
    // Both know the old password. The thief starts first, and has two hashes to wait for.
    let theirs = json!({ "current": PASSWORD, "password": OTHER });
    let hers = json!({ "token": secret, "password": "six old yellow snails" });
    let (_, reset) = tokio::join!(
        post(&app, "/password", &ada, theirs),
        post(&app, "/reset", "", hers),
    );
    assert_eq!(reset.0, StatusCode::NO_CONTENT);
    refused(&login(&app, "Ada", OTHER).await, 401, "wrong_credentials");
    let hers = login(&app, "Ada", "six old yellow snails").await;
    assert_eq!(hers.0, StatusCode::OK);
}

#[tokio::test]
async fn a_new_password_does_not_close_the_way_back() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let link = reset_link(&app.config, "Ada").expect("a link");
    let theirs = json!({ "current": PASSWORD, "password": OTHER });
    let stolen = post(&app, "/password", &ada, theirs).await;
    assert_eq!(stolen.0, StatusCode::NO_CONTENT);
    let hers = json!({ "token": link.rsplit('#').next(), "password": "six old yellow snails" });
    let reset = post(&app, "/reset", "", hers).await;
    assert_eq!(reset.0, StatusCode::NO_CONTENT);
    refused(&login(&app, "Ada", OTHER).await, 401, "wrong_credentials");
}

#[tokio::test]
async fn what_was_proved_before_a_reset_does_not_count_after() {
    let (app, _folder) = app();
    owner(&app).await;
    join(&app, "Ada").await;
    let link = reset_link(&app.config, "Ada").expect("a link");
    let id = count(&app, "SELECT id FROM user WHERE name = 'Ada'").await;
    let signed = move |session| guard::Signed {
        id,
        name: "Ada".into(),
        role: Role::User,
        session,
        first_today: false,
        place: None,
    };
    let secret = cookie(&login(&app, "Ada", PASSWORD).await);
    let session = sha256(secret.split('=').nth(1).expect("a secret"));
    let proved = count(&app, "SELECT max(changed_at) FROM password").await;
    let body = json!({ "token": link.rsplit('#').next(), "password": OTHER });
    post(&app, "/reset", "", body).await;
    let left = app
        .db
        .write(move |change| erase(change, &signed(session), proved))
        .await
        .expect("an answer");
    assert!(!left);
    assert_eq!(login(&app, "Ada", OTHER).await.0, StatusCode::OK);
}

#[tokio::test]
async fn a_stranger_who_guesses_does_not_stop_whoever_is_inside() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    for _ in 0..6 {
        login(&app, "Olga", OTHER).await;
    }
    refused(
        &login(&app, "Olga", PASSWORD).await,
        429,
        "too_many_requests",
    );
    let body = json!({ "current": PASSWORD, "password": OTHER });
    let mut changed = post(&app, "/password", &olga, body).await;
    assert_eq!(changed.0, StatusCode::NO_CONTENT);
    changed.0 = StatusCode::OK;
    let olga = cookie(&changed);
    // Whoever is inside and guesses waits as well.
    let wrong = json!({ "current": PASSWORD, "password": OTHER });
    for _ in 0..5 {
        let reply = post(&app, "/password", &olga, wrong.clone()).await;
        refused(&reply, 401, "wrong_credentials");
    }
    let reply = post(&app, "/password", &olga, wrong).await;
    refused(&reply, 429, "too_many_requests");
}

#[tokio::test]
async fn the_administrator_decides_how_short_a_password_can_be() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    change(&app, "UPDATE platform SET password = 8").await;
    let body = |password: &str| json!({ "current": PASSWORD, "password": password });
    for weak in ["7 chars", "password1"] {
        refused(
            &post(&app, "/password", &olga, body(weak)).await,
            400,
            "weak_password",
        );
    }
    assert_eq!(
        post(&app, "/password", &olga, body("8 snails")).await.0,
        StatusCode::NO_CONTENT
    );
}

#[tokio::test]
async fn old_hashes_are_renewed_at_sign_in() {
    let (app, _folder) = app();
    owner(&app).await;
    let weak = super::passwords::weaker_hash(PASSWORD);
    app.db
        .write(move |change| change.execute("UPDATE password SET hash = ?1", [weak]))
        .await
        .expect("a change");
    // Two browsers at once: the second finds a hash that is not the one it compared.
    let (one, other) = tokio::join!(login(&app, "Olga", PASSWORD), login(&app, "Olga", PASSWORD));
    assert_eq!((one.0, other.0), (StatusCode::OK, StatusCode::OK));
    let current = "SELECT hash LIKE '$argon2id$v=19$m=19456,t=2,p=1$%' FROM password";
    assert_eq!(count(&app, current).await, 1);
    assert_eq!(login(&app, "Olga", PASSWORD).await.0, StatusCode::OK);
}

#[tokio::test]
async fn sessions_are_listed_and_closed() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    let body = json!({ "name": "Olga", "password": PASSWORD });
    let phone = cookie(&post_from(&app, "172.18.0.2:9", "203.0.113.9", "/login", body).await);
    let (_, _, rows) = get(&app, "/sessions", &olga).await;
    let rows = rows.as_array().expect("a list").clone();
    assert_eq!(rows.len(), 2);
    let find = |current: bool| {
        let row = rows.iter().find(|row| row["current"] == current);
        row.expect("a session").clone()
    };
    assert_eq!(find(false)["device"], "Firefox, Linux");
    // The name of a session gives nothing away.
    let id = find(false)["id"].as_str().expect("text").to_owned();
    let hash = sha256(phone.split('=').nth(1).expect("a secret"));
    assert!(!URL_SAFE_NO_PAD.encode(hash).contains(&id));

    let close = async |cookie: &str, id: &str| {
        ask(
            &app,
            Method::DELETE,
            &format!("/api/sessions/{id}"),
            cookie,
            None,
        )
        .await
    };
    refused(&close(&ada, &id).await, 404, "not_found");
    assert_eq!(close(&olga, &id).await.0, StatusCode::NO_CONTENT);
    assert_eq!(
        get(&app, "/sessions", &phone).await.0,
        StatusCode::UNAUTHORIZED
    );
    // Closing the one in use is signing out.
    let own = close(&olga, find(true)["id"].as_str().expect("text")).await;
    let gone = own.1[header::SET_COOKIE].to_str().expect("text");
    assert!(
        gone.starts_with("battuta=; ") && gone.contains("Max-Age=0"),
        "{gone}"
    );
    assert_eq!(
        get(&app, "/sessions", &olga).await.0,
        StatusCode::UNAUTHORIZED
    );
}

#[tokio::test]
async fn signing_out_and_in_again_leaves_one_session() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let body = json!({ "name": "Olga", "password": PASSWORD });
    let again = cookie(&post(&app, "/login", &olga, body).await);
    assert_eq!(count(&app, "SELECT count(*) FROM session").await, 1);
    for cookie in [again.as_str(), again.as_str(), ""] {
        let reply = post(&app, "/logout", cookie, json!({})).await;
        assert_eq!(reply.0, StatusCode::NO_CONTENT);
        assert!(reply.1.contains_key(header::SET_COOKIE));
    }
    assert_eq!(count(&app, "SELECT count(*) FROM session").await, 0);
}

#[tokio::test]
async fn sessions_last_while_they_are_used() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let seen = "SELECT seen_at FROM session";
    change(
        &app,
        "UPDATE session SET seen_at = seen_at - 1; UPDATE user SET seen_day = 'x'",
    )
    .await;
    let first = count(&app, seen).await;
    get(&app, "/sessions", &olga).await;
    assert_eq!(count(&app, seen).await, first, "once a day is enough");

    // Yesterday, with one hour left.
    change(
        &app,
        "UPDATE session SET seen_at = seen_at - 86400000,
             expires_at = CAST(unixepoch('subsec') * 1000 AS INTEGER) + 3600000",
    )
    .await;
    assert_eq!(get(&app, "/sessions", &olga).await.0, StatusCode::OK);
    assert!(count(&app, seen).await > first);
    assert!(count(&app, "SELECT expires_at FROM session").await > now() + sessions::LASTS - 60_000);
    let today = "SELECT seen_day = strftime('%Y-%m-%d', 'now') FROM user";
    assert_eq!(count(&app, today).await, 1);

    change(&app, "UPDATE session SET expires_at = 1").await;
    refused(&get(&app, "/sessions", &olga).await, 401, "unauthorized");
    // The next one that signs in sweeps it away.
    login(&app, "Olga", PASSWORD).await;
    assert_eq!(count(&app, "SELECT count(*) FROM session").await, 1);
}

/// A computer can start with a clock that is wrong by months.
#[tokio::test]
async fn a_wrong_clock_signs_nobody_out() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    // Three months later somebody signs in, and then the clock is put right.
    change(
        &app,
        "UPDATE session SET expires_at = expires_at - 91 * 86400000",
    )
    .await;
    refused(&get(&app, "/sessions", &olga).await, 401, "unauthorized");
    login(&app, "Olga", PASSWORD).await;
    change(
        &app,
        "UPDATE session SET expires_at = expires_at + 91 * 86400000",
    )
    .await;
    assert_eq!(get(&app, "/sessions", &olga).await.0, StatusCode::OK);
    // Or it is a hundred days behind when somebody opens the app.
    let far = "UPDATE session SET seen_at = 1, expires_at = expires_at + 100 * 86400000";
    change(&app, far).await;
    let ends = "SELECT min(expires_at) FROM session";
    let before = count(&app, ends).await;
    get(&app, "/sessions", &olga).await;
    assert_eq!(count(&app, ends).await, before);
}

#[tokio::test]
async fn a_person_has_fifty_sessions_at_most() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    change(
        &app,
        "WITH RECURSIVE number (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM number WHERE n < 80)
         INSERT INTO session SELECT randomblob(32), user.id, '', n, n, 9e15 FROM number, user",
    )
    .await;
    let phone = cookie(&login(&app, "Olga", PASSWORD).await);
    let (_, _, rows) = get(&app, "/sessions", &phone).await;
    assert_eq!(rows.as_array().map(Vec::len), Some(50));
    // The ones used last stay, and those of the others.
    for cookie in [&olga, &ada] {
        assert_eq!(get(&app, "/sessions", cookie).await.0, StatusCode::OK);
    }
    assert_eq!(count(&app, "SELECT count(*) FROM session").await, 50 + 81);
}

#[tokio::test]
async fn the_cookie_lasts_while_somebody_comes_back() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let renewed = async || {
        get(&app, "/info", &olga)
            .await
            .1
            .contains_key(header::SET_COOKIE)
    };
    assert!(!renewed().await);
    change(&app, "UPDATE session SET seen_at = seen_at - 86400000").await;
    let reply = get(&app, "/info", &olga).await;
    assert_eq!(cookie(&reply), olga);
    assert!(!renewed().await, "once a day is enough");
}

/// An administrator who gives somebody a new password can use the link in their place.
#[tokio::test]
async fn whoever_made_a_link_does_not_stay_inside() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let adam = join(&app, "Adam").await;
    change(&app, "UPDATE user SET role = 'admin' WHERE name = 'Adam'").await;
    let ugo = join(&app, "Ugo").await;
    let (_, _, info) = get(&app, "/info", &ugo).await;
    assert_eq!(info["me"]["reset"], Value::Null);
    let path = format!("/admin/users/{}", info["me"]["id"]);
    let give = async |by: &str, password: &str| {
        let (_, _, link) = post(&app, &format!("{path}/reset"), by, json!({})).await;
        let secret = link["url"].as_str().expect("a link").rsplit('#').next();
        let body = json!({ "token": secret, "password": password });
        let done = post(&app, "/reset", "", body).await;
        assert_eq!(done.0, StatusCode::NO_CONTENT);
    };
    let promote = async || {
        let body = Some(json!({ "role": "admin" }));
        ask(&app, Method::PATCH, &format!("/api{path}"), &olga, body).await
    };

    give(&adam, OTHER).await;
    let mut inside = cookie(&login(&app, "Ugo", OTHER).await);
    let mut key = Authenticator::new();
    let (id, asked) = {
        let body = json!({ "password": OTHER });
        let (_, _, reply) = post(&app, "/passkeys", &inside, body).await;
        let id = reply["id"].as_str().expect("text").to_owned();
        (id, reply["options"]["publicKey"].clone())
    };
    let body = json!({ "name": null, "credential": key.create(&asked) });
    let added = post(&app, &format!("/passkeys/{id}"), &inside, body).await;
    assert_eq!(added.0, StatusCode::OK);

    // Ugo is told, in every browser, and whoever is inside cannot take that away.
    let body = json!({ "current": OTHER, "password": PASSWORD });
    let mut changed = post(&app, "/password", &inside, body).await;
    changed.0 = StatusCode::OK;
    inside = cookie(&changed);
    for reply in [
        get(&app, "/info", &inside).await.2["me"].clone(),
        login(&app, "Ugo", PASSWORD).await.2,
    ] {
        assert_eq!(reply["reset"]["by"], "Adam");
        assert!(reply["reset"]["at"].is_number());
        assert_eq!(reply["reset"]["count"], 1);
    }
    refused(&promote().await, 409, "given_password");
    assert_eq!(
        count(&app, "SELECT count(*) FROM user WHERE role = 'admin'").await,
        1
    );

    // With a link of the owner everything of before is gone, and Ugo can help.
    give(&olga, OTHER).await;
    refused(&use_passkey(&app, &mut key).await, 401, "wrong_credentials");
    let ugo = login(&app, "Ugo", OTHER).await;
    assert_eq!(ugo.2["reset"]["by"], "Olga");
    // Adam may have used his before giving Ugo another one.
    assert_eq!(ugo.2["reset"]["count"], 2);
    assert_eq!(promote().await.0, StatusCode::OK);
    for old in [&inside, &cookie(&ugo)] {
        refused(&get(&app, "/sessions", old).await, 401, "unauthorized");
    }
    change(
        &app,
        "UPDATE password SET given_at = given_at - 31 * 86400000",
    )
    .await;
    let later = login(&app, "Ugo", OTHER).await;
    assert_eq!(later.2["reset"], Value::Null);
}

/// The audit tells what somebody typed on the server from what a person did.
#[test]
fn nobody_can_be_called_like_a_command() {
    for command in ["reset-link", "backup", "restore"] {
        assert!(super::names::read(&format!("$ battuta {command}")).is_none());
    }
}

/// Its cookie travels with a click on a link of another site.
#[tokio::test]
async fn other_sites_ask_for_nothing() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    for (site, status) in [
        (Some("cross-site"), StatusCode::FORBIDDEN),
        (Some("same-site"), StatusCode::FORBIDDEN),
        (Some("same-origin"), StatusCode::OK),
        (Some("none"), StatusCode::OK),
        (None, StatusCode::OK),
    ] {
        let mut request = Request::get("/api/export").header(header::COOKIE, &olga);
        if let Some(site) = site {
            request = request.header("sec-fetch-site", site);
        }
        let request = request.body(Body::empty()).expect("valid request");
        assert_eq!(send(&app, request).await.0, status, "{site:?}");
    }
}

#[tokio::test]
async fn whoever_leaves_leaves_nothing() {
    let (app, folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    add_passkey(&app, &ada, &mut key).await;
    change(
        &app,
        "INSERT INTO setting (user, key, seq, at, value)
         SELECT id, 'words', 1, 1, '\"a secret of hers\"' FROM user WHERE name = 'Ada'",
    )
    .await;
    let made = invite(&app, tokens::ANY, 60_000).await;
    change(
        &app,
        "UPDATE token SET created_by = (SELECT id FROM user WHERE name = 'Ada')",
    )
    .await;
    let body = |password: &str| json!({ "password": password });
    refused(
        &post(&app, "/leave", &olga, body(PASSWORD)).await,
        403,
        "owner_stays",
    );
    refused(
        &post(&app, "/leave", &ada, body(OTHER)).await,
        401,
        "wrong_credentials",
    );
    let gone = post(&app, "/leave", &ada, body(PASSWORD)).await;
    assert_eq!(gone.0, StatusCode::NO_CONTENT);
    assert!(gone.1.contains_key(header::SET_COOKIE));

    assert_eq!(
        get(&app, "/sessions", &ada).await.0,
        StatusCode::UNAUTHORIZED
    );
    refused(
        &login(&app, "Ada", PASSWORD).await,
        401,
        "wrong_credentials",
    );
    refused(
        &post(&app, "/token", "", json!({ "token": made })).await,
        400,
        "bad_token",
    );
    for table in [
        "SELECT count(*) FROM user WHERE name = 'Ada'",
        "SELECT count(*) FROM setting",
        "SELECT count(*) FROM passkey",
        "SELECT count(*) FROM joined",
        "SELECT count(*) - 1 FROM password",
        "SELECT count(*) - 1 FROM session",
    ] {
        assert_eq!(count(&app, table).await, 0, "{table}");
    }
    for file in ["battuta.db", "battuta.db-wal"] {
        let bytes = std::fs::read(folder.path().join(file)).expect("a file");
        let kept = bytes.windows(16).any(|part| part == b"a secret of hers");
        assert!(!kept, "still in {file}");
    }
    assert_eq!(audit(&app).await.last().expect("a line"), "Ada|leave|Ada");
}

#[tokio::test]
async fn leaving_goes_on_when_the_page_is_closed() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    change(
        &app,
        "INSERT INTO setting (user, key, seq, at, value)
         SELECT id, 'words', 1, 1, '\"a secret of hers\"' FROM user WHERE name = 'Ada'",
    )
    .await;
    let erased = erased_after_leaving(
        &app,
        post(&app, "/leave", &ada, json!({ "password": PASSWORD })),
        "SELECT NOT EXISTS (SELECT 1 FROM setting)",
        b"a secret of hers",
    );
    assert!(erased.await);
}

/// A browser keeps what somebody typed under their number, and a page left open acts on it.
#[tokio::test]
async fn nobody_gets_the_number_of_somebody_else() {
    let (app, folder) = app();
    let olga = owner(&app).await;
    let id = async |cookie: &str| {
        let (_, _, info) = get(&app, "/info", cookie).await;
        info["me"]["id"].as_i64().expect("a number")
    };
    let copy = tempfile::tempdir().expect("temporary folder");
    app.db.forget_deleted().await.expect("an empty log");
    std::fs::copy(
        folder.path().join("battuta.db"),
        copy.path().join("battuta.db"),
    )
    .expect("a copy");

    let ada = id(&join(&app, "Ada").await).await;
    assert!((1..1 << 53).contains(&ada), "{ada}");
    let path = format!("/api/admin/users/{ada}");
    let erased = ask(&app, Method::DELETE, &path, &olga, None).await;
    assert_eq!(erased.0, StatusCode::NO_CONTENT);
    assert_ne!(id(&join(&app, "Ugo").await).await, ada);
    let late = json!({ "suspended": true });
    let late = ask(&app, Method::PATCH, &path, &olga, Some(late)).await;
    refused(&late, 404, "not_found");

    // Whoever joined after a copy was made is gone when it comes back.
    let app = crate::testing::app_in(copy.path());
    let ugo = join(&app, "Ugo").await;
    let (_, _, info) = get(&app, "/info", &ugo).await;
    assert_ne!(info["me"]["id"], ada);
}

#[tokio::test]
async fn suspended_people_stay_out() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    add_passkey(&app, &ada, &mut key).await;
    change(&app, "UPDATE user SET suspended = 1 WHERE name = 'Ada'").await;
    assert_eq!(
        get(&app, "/sessions", &ada).await.0,
        StatusCode::UNAUTHORIZED
    );
    refused(&login(&app, "Ada", PASSWORD).await, 403, "suspended");
    // Whoever does not know the password does not learn it.
    refused(&login(&app, "Ada", OTHER).await, 401, "wrong_credentials");
    refused(&use_passkey(&app, &mut key).await, 403, "suspended");
}

#[tokio::test]
async fn everything_about_a_person_asks_for_a_session() {
    let (app, _folder) = app();
    for (method, path) in [
        (Method::GET, "/api/sessions"),
        (Method::DELETE, "/api/sessions/x"),
        (Method::POST, "/api/password"),
        (Method::POST, "/api/leave"),
        (Method::GET, "/api/passkeys"),
        (Method::POST, "/api/passkeys"),
        (Method::POST, "/api/passkeys/x"),
        (Method::DELETE, "/api/passkeys/x"),
    ] {
        for cookie in ["", "battuta=guess"] {
            let reply = ask(&app, method.clone(), path, cookie, Some(json!({}))).await;
            refused(&reply, 401, "unauthorized");
        }
    }
}

#[tokio::test]
async fn addresses_that_are_not_text_get_a_code() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let reply = ask(&app, Method::DELETE, "/api/sessions/%ff", &olga, None).await;
    refused(&reply, 400, "bad_request");
}

#[tokio::test]
async fn long_bodies_are_not_read() {
    let (app, _folder) = app();
    let reply = login(&app, "Olga", &"a".repeat(super::LONGEST_BODY)).await;
    refused(&reply, 413, "too_large");
}

/// Keeps what would have been written on the standard output.
#[derive(Clone, Default)]
struct Log(std::sync::Arc<std::sync::Mutex<Vec<u8>>>);

impl std::io::Write for Log {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.lock().expect("a log").extend(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

#[tokio::test]
async fn the_log_knows_nobody() {
    let log = Log::default();
    let writer = log.clone();
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .with_writer(move || writer.clone())
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);
    tracing::info!("the log works");

    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    add_passkey(&app, &ada, &mut key).await;
    use_passkey(&app, &mut key).await;
    key.uses = 0;
    refused(&use_passkey(&app, &mut key).await, 401, "wrong_credentials");
    for _ in 0..7 {
        login(&app, "Ada", OTHER).await;
    }
    post(&app, "/setup", "", json!({ "token": "x", "name": "Ada" })).await;
    let link = reset_link(&app.config, "Ada").expect("a link");
    let secret = link.rsplit('#').next().expect("a secret");
    let body = json!({ "token": secret, "password": OTHER });
    let mark = mark(&post(&app, "/reset", "", body).await);
    let body = json!({ "name": "Ada", "password": OTHER });
    let again = cookie(&post(&app, "/login", &mark, body).await);
    post(&app, "/leave", &again, json!({ "password": OTHER })).await;

    let bytes = log.0.lock().expect("a log").clone();
    let text = String::from_utf8(bytes).expect("text");
    assert!(text.contains("the log works"));
    let ours = [&ada, &again].map(|cookie| cookie.split('=').nth(1).expect("a secret"));
    for word in ["Ada", "Olga", PASSWORD, OTHER, secret, ours[0], ours[1]] {
        assert!(!text.contains(word), "{word} is in the log:\n{text}");
    }
}

/// A passkey of the kind that phones and password managers have: it knows whose it is.
struct Authenticator {
    key: SigningKey,
    id: [u8; 32],
    person: Vec<u8>,
    uses: u32,
}

impl Authenticator {
    fn new() -> Self {
        Self {
            key: SigningKey::from_slice(&crate::app::random::<32>()).expect("a key"),
            id: crate::app::random(),
            person: Vec::new(),
            uses: 0,
        }
    }

    /// Whom it talks to, that a person was there and proved it, and how many times it was used.
    fn data(&mut self, site: &str, flags: u8) -> Vec<u8> {
        self.uses += 1;
        let mut data = Sha256::digest(site).to_vec();
        data.push(flags);
        data.extend(self.uses.to_be_bytes());
        data
    }

    fn client(kind: &str, question: &Value, origin: &str) -> Vec<u8> {
        let challenge = &question["challenge"];
        json!({ "type": kind, "challenge": challenge, "origin": origin })
            .to_string()
            .into_bytes()
    }

    fn create(&mut self, question: &Value) -> Value {
        self.person = URL_SAFE_NO_PAD
            .decode(question["user"]["id"].as_str().expect("text"))
            .expect("Base64");
        let mut data = self.data(question["rp"]["id"].as_str().expect("text"), 0b0100_0101);
        data.extend([0; 16]);
        data.extend([0, 32]);
        data.extend(self.id);
        // The public key in CBOR: {1: 2, 3: -7, -1: 1, -2: x, -3: y}.
        let point = self.key.verifying_key().to_sec1_point(false);
        data.extend([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]);
        data.extend(point.x().expect("a point"));
        data.extend([0x22, 0x58, 0x20]);
        data.extend(point.y().expect("a point"));
        // {"fmt": "none", "attStmt": {}, "authData": data}
        let mut object = b"\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData\x58".to_vec();
        object.push(u8::try_from(data.len()).expect("a short text"));
        object.extend(data);
        let client = Self::client("webauthn.create", question, "http://localhost:8420");
        json!({
            "id": URL_SAFE_NO_PAD.encode(self.id),
            "rawId": URL_SAFE_NO_PAD.encode(self.id),
            "type": "public-key",
            "response": {
                "attestationObject": URL_SAFE_NO_PAD.encode(object),
                "clientDataJSON": URL_SAFE_NO_PAD.encode(client),
            },
        })
    }

    fn get(&mut self, question: &Value, origin: &str) -> Value {
        let data = self.data(question["rpId"].as_str().expect("text"), 0b0000_0101);
        let client = Self::client("webauthn.get", question, origin);
        let signed = [data.as_slice(), &Sha256::digest(&client)].concat();
        let signature: Signature = self.key.sign(&signed);
        json!({
            "id": URL_SAFE_NO_PAD.encode(self.id),
            "rawId": URL_SAFE_NO_PAD.encode(self.id),
            "type": "public-key",
            "response": {
                "authenticatorData": URL_SAFE_NO_PAD.encode(data),
                "clientDataJSON": URL_SAFE_NO_PAD.encode(client),
                "signature": URL_SAFE_NO_PAD.encode(signature.to_der()),
                "userHandle": URL_SAFE_NO_PAD.encode(&self.person),
            },
        })
    }
}

async fn question(app: &App, path: &str, cookie: &str) -> (String, Value) {
    let body = json!({ "password": PASSWORD });
    let (status, _, reply) = post(app, path, cookie, body).await;
    assert_eq!(status, StatusCode::OK, "{reply}");
    let id = reply["id"].as_str().expect("text").to_owned();
    (id, reply["options"]["publicKey"].clone())
}

async fn add_passkey(app: &App, cookie: &str, key: &mut Authenticator) -> Value {
    let (id, question) = question(app, "/passkeys", cookie).await;
    let body = json!({ "name": "Blue key", "credential": key.create(&question) });
    let (status, _, row) = post(app, &format!("/passkeys/{id}"), cookie, body).await;
    assert_eq!(status, StatusCode::OK, "{row}");
    row
}

async fn use_passkey(app: &App, key: &mut Authenticator) -> Reply {
    let (id, question) = question(app, "/passkeys/login", "").await;
    let body = json!({ "name": null, "credential": key.get(&question, "http://localhost:8420") });
    post(app, &format!("/passkeys/login/{id}"), "", body).await
}

#[tokio::test]
async fn a_passkey_signs_in_without_a_name() {
    let (app, _folder) = app();
    owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    let row = add_passkey(&app, &ada, &mut key).await;
    assert_eq!(
        (&row["name"], &row["used_at"]),
        (&json!("Blue key"), &Value::Null)
    );

    let reply = use_passkey(&app, &mut key).await;
    let cookie = cookie(&reply);
    assert_eq!(
        (&reply.2["name"], &reply.2["passkeys"]),
        (&json!("Ada"), &json!(1))
    );
    let (_, _, rows) = get(&app, "/passkeys", &cookie).await;
    assert_eq!(rows[0]["id"], row["id"]);
    assert!(rows[0]["used_at"].is_number());

    let path = format!("/api/passkeys/{}", row["id"].as_str().expect("text"));
    let olga = login(&app, "Olga", PASSWORD).await;
    let olga = self::cookie(&olga);
    refused(
        &ask(&app, Method::DELETE, &path, &olga, None).await,
        404,
        "not_found",
    );
    let removed = ask(&app, Method::DELETE, &path, &cookie, None).await;
    assert_eq!(removed.0, StatusCode::NO_CONTENT);
    refused(&use_passkey(&app, &mut key).await, 401, "wrong_credentials");
    // The password still works.
    assert_eq!(login(&app, "Ada", PASSWORD).await.0, StatusCode::OK);
}

#[tokio::test]
async fn a_person_has_twenty_passkeys_at_most() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let mut key = Authenticator::new();
    // The question was asked while there was still room.
    let (id, asked) = question(&app, "/passkeys", &olga).await;
    change(
        &app,
        "WITH RECURSIVE many (one) AS (SELECT 1 UNION ALL SELECT one + 1 FROM many WHERE one < 20)
         INSERT INTO passkey (id, user, name, credential, created_at)
         SELECT CAST(one AS BLOB), (SELECT id FROM user), '', '{}', 1 FROM many",
    )
    .await;
    let body = json!({ "name": null, "credential": key.create(&asked) });
    let reply = post(&app, &format!("/passkeys/{id}"), &olga, body).await;
    refused(&reply, 400, "bad_request");
    assert_eq!(count(&app, "SELECT count(*) FROM passkey").await, 20);
}

/// The page asks as soon as it opens, and people need a while to touch the sensor.
#[tokio::test]
async fn questions_of_others_do_not_push_one_out() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let mut key = Authenticator::new();
    let (new, asked_new) = question(&app, "/passkeys", &olga).await;
    let (old, asked) = question(&app, "/passkeys/login", "").await;
    for number in 0..300 {
        let from = format!("2001:db8:1:{}::1", number % 10);
        post_from(&app, "172.18.0.2:9", &from, "/passkeys/login", json!({})).await;
    }
    // A class behind the same address.
    for _ in 0..40 {
        question(&app, "/passkeys/login", "").await;
    }
    let body = json!({ "name": null, "credential": key.create(&asked_new) });
    let added = post(&app, &format!("/passkeys/{new}"), &olga, body).await;
    assert_eq!(added.0, StatusCode::OK);
    let body = json!({ "name": null, "credential": key.get(&asked, "http://localhost:8420") });
    cookie(&post(&app, &format!("/passkeys/login/{old}"), "", body).await);
}

#[tokio::test]
async fn a_browser_left_open_is_not_enough_for_a_passkey() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let guess = json!({ "password": OTHER });
    let reply = post(&app, "/passkeys", &olga, guess).await;
    refused(&reply, 401, "wrong_credentials");
    // A session closed in the meantime adds nothing.
    let (id, asked) = question(&app, "/passkeys", &olga).await;
    change(&app, "DELETE FROM session").await;
    let body = json!({ "name": null, "credential": Authenticator::new().create(&asked) });
    let reply = post(&app, &format!("/passkeys/{id}"), &olga, body).await;
    refused(&reply, 401, "unauthorized");
}

#[tokio::test]
async fn a_passkey_must_keep_the_person_with_it() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let mut key = Authenticator::new();
    add_passkey(&app, &olga, &mut key).await;
    let (_, question) = question(&app, "/passkeys", &olga).await;
    let wanted = &question["authenticatorSelection"];
    assert_eq!(wanted["residentKey"], "required");
    assert_eq!(wanted["requireResidentKey"], true);
    assert_eq!(wanted["userVerification"], "required");
    // The browser says so itself when this device is known already.
    let known = &question["excludeCredentials"][0]["id"];
    assert_eq!(known, &json!(URL_SAFE_NO_PAD.encode(key.id)));
}

#[tokio::test]
async fn wrong_passkeys_are_refused() {
    let (app, _folder) = app();
    let olga = owner(&app).await;
    let ada = join(&app, "Ada").await;
    let mut key = Authenticator::new();
    add_passkey(&app, &ada, &mut key).await;
    let here = "http://localhost:8420";
    let answer = async |id: &str, credential: Value| {
        let body = json!({ "name": null, "credential": credential });
        post(&app, &format!("/passkeys/login/{id}"), "", body).await
    };

    // An answer that was heard on the way does not work again.
    let (id, asked) = question(&app, "/passkeys/login", "").await;
    let good = key.get(&asked, here);
    assert_eq!(answer(&id, good.clone()).await.0, StatusCode::OK);
    refused(&answer(&id, good.clone()).await, 410, "expired");
    let (id, _) = question(&app, "/passkeys/login", "").await;
    refused(&answer(&id, good).await, 401, "wrong_credentials");

    // Another site, another person, another key.
    let (id, asked) = question(&app, "/passkeys/login", "").await;
    let elsewhere = key.get(&asked, "https://battuta.example.org");
    refused(&answer(&id, elsewhere).await, 401, "wrong_credentials");
    let (id, asked) = question(&app, "/passkeys/login", "").await;
    let mut swapped = key.get(&asked, here);
    swapped["response"]["userHandle"] = json!(URL_SAFE_NO_PAD.encode([7; 16]));
    refused(&answer(&id, swapped).await, 401, "wrong_credentials");
    let (id, asked) = question(&app, "/passkeys/login", "").await;
    let mut forged = Authenticator {
        id: key.id,
        person: key.person.clone(),
        ..Authenticator::new()
    };
    forged.uses = 100;
    refused(
        &answer(&id, forged.get(&asked, here)).await,
        401,
        "wrong_credentials",
    );
    // A copy of the key, which has been used less than the one we know.
    let (id, asked) = question(&app, "/passkeys/login", "").await;
    key.uses = 0;
    refused(
        &answer(&id, key.get(&asked, here)).await,
        401,
        "wrong_credentials",
    );
    let (id, _) = question(&app, "/passkeys/login", "").await;
    refused(&answer(&id, json!("nonsense")).await, 400, "bad_request");

    // The question that somebody else asked, and a passkey that somebody else has.
    let (id, asked) = question(&app, "/passkeys", &ada).await;
    let body = json!({ "name": "Mine", "credential": Authenticator::new().create(&asked) });
    let path = format!("/passkeys/{id}");
    refused(&post(&app, &path, &olga, body).await, 410, "expired");
    let (id, asked) = question(&app, "/passkeys", &olga).await;
    let body = json!({ "name": "Mine", "credential": key.create(&asked) });
    let path = format!("/passkeys/{id}");
    refused(&post(&app, &path, &olga, body).await, 400, "bad_request");
    assert_eq!(count(&app, "SELECT count(*) FROM passkey").await, 1);
}

#[tokio::test]
async fn hashes_wait_in_line() {
    let (app, _folder) = app();
    owner(&app).await;
    let permits = app.accounts.hasher.hold().await;
    let (reply, ()) = tokio::join!(login(&app, "Olga", PASSWORD), async {
        tokio::time::sleep(Duration::from_millis(50)).await;
        drop(permits);
    });
    assert_eq!(reply.0, StatusCode::OK);
}
