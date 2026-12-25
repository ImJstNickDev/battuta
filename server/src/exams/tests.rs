use axum::http::{Method, StatusCode};
use base64::{Engine as _, engine::general_purpose::STANDARD};
use miniz_oxide::deflate::compress_to_vec;
use serde_json::{Value, json};
use uuid::Uuid;

use super::VALID;
use crate::{
    app::{App, now},
    engine::{
        calendar::{DAY, Day},
        log::Stroke,
        replay::replay,
        typing::{Glue, Manner},
    },
    testing::{app, ask, change, count, person},
    wire::Role,
};

fn today() -> Day {
    Day::of(now())
}

/// A paper that was given two and a half minutes ago.
async fn paper(app: &App, cookie: &str) -> Value {
    let wanted = json!({"language": "it", "layout": "it-linux"});
    let (status, _, paper) = ask(app, Method::POST, "/api/exams", cookie, Some(wanted)).await;
    assert_eq!(status, StatusCode::OK, "{paper}");
    change(
        app,
        "UPDATE exam SET given_at = given_at - 150000 WHERE at IS NULL",
    )
    .await;
    paper
}

/// What somebody typed: each key with the pause before it, in tenths of a millisecond.
type Keys = Vec<(String, u32)>;

/// So many letters of a paper in two minutes, with a wrong one now and then.
fn typed(paper: &Value, letters: usize, wrong: usize) -> Keys {
    let usual = 1_200_000 / u32::try_from(letters.max(1)).expect("a few");
    text(paper)
        .chars()
        .take(letters)
        .enumerate()
        .map(|(index, letter)| {
            let slip = index % 10 == 5 && index / 10 < wrong;
            // The pauses of a hand are uneven, and here they never add up to more than the time.
            let pause = usual * [70, 130, 95, 145, 60, 90][index % 6] / 100;
            let key = if slip { '§' } else { letter };
            (key.to_string(), if index == 0 { 0 } else { pause })
        })
        .collect()
}

fn text(paper: &Value) -> String {
    let lines = paper["lines"].as_array().expect("lines");
    let lines: Vec<_> = lines.iter().filter_map(Value::as_str).collect();
    lines.join(" ")
}

fn log(keys: &Keys) -> String {
    let log = json!({
        "k": keys.iter().map(|(key, _)| key).collect::<Vec<_>>(),
        "t": keys.iter().map(|(_, pause)| f64::from(*pause) / 10.0).collect::<Vec<_>>(),
        "h": vec![0; keys.len()],
    });
    STANDARD.encode(compress_to_vec(log.to_string().as_bytes(), 6))
}

/// The run of a test, as the browser sends it.
fn run(paper: &Value, keys: &Keys) -> Value {
    let mut at = 0;
    let strokes: Vec<_> = keys
        .iter()
        .map(|(key, pause)| {
            at += u64::from(*pause);
            let key = key.clone();
            Stroke { key, at, hold: 0 }
        })
        .collect();
    let score = replay(&text(paper), Manner::Flow, &strokes, Glue::Space).score;
    let at = now() - 130_000;
    json!({
        "id": Uuid::now_v7().to_string(), "at": at, "day": Day::of(at).to_string(),
        "place": format!("exam:{}", paper["id"].as_str().expect("an id")),
        "language": "it", "layout": "it-linux", "lines": paper["lines"], "glue": " ",
        "manner": "flow", "grain": 1, "keys": log(keys),
        "score": {
            "version": 1, "typed": score.typed, "right": score.right, "kept": score.kept,
            "time": f64::from(score.time) / 10.0,
        },
    })
}

async fn hand_in(app: &App, cookie: &str, paper: &Value, run: Value) -> (StatusCode, Value) {
    let path = format!("/api/exams/{}", paper["id"].as_str().expect("an id"));
    let (status, _, answer) = ask(app, Method::POST, &path, cookie, Some(run)).await;
    (status, answer)
}

async fn synced(app: &App, cookie: &str, settings: Value) -> Value {
    let info = ask(app, Method::GET, "/api/info", cookie, None).await.2;
    let body = json!({
        "user": info["me"]["id"], "cursor": 0, "count": 0, "digest": 0,
        "runs": [], "events": [], "settings": settings,
    });
    let (status, _, reply) = ask(app, Method::POST, "/api/sync", cookie, Some(body)).await;
    assert_eq!(status, StatusCode::OK, "{reply}");
    reply
}

#[tokio::test]
async fn a_test_is_given_typed_and_judged() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    assert_eq!(paper["seconds"], 120);
    assert_eq!(paper["valid"], VALID);
    assert!(text(&paper).chars().count() >= 2999);

    let run = run(&paper, &typed(&paper, 600, 12));
    let (status, record) = hand_in(&app, &ada, &paper, run.clone()).await;
    assert_eq!(status, StatusCode::OK, "{record}");
    // 588 letters in two minutes.
    assert_eq!(record["speed"], 294.0);
    assert_eq!(record["accuracy"], 98);
    assert_eq!(record["day"], run["day"]);
    assert_eq!(record["counts"], true);
    // Nobody has a rank yet.
    assert_eq!(record["passage"], false);

    // The other devices hear of it, and the run is one like the others, with its points.
    let reply = synced(&app, &ada, json!([])).await;
    assert_eq!(reply["exams"], json!([record]));
    assert_eq!(reply["runs"][0]["id"], run["id"]);
    assert_eq!(reply["runs"][0]["place"], run["place"]);
    assert_eq!(count(&app, "SELECT points FROM run").await, 588);
    assert_eq!(count(&app, "SELECT keys IS NOT NULL FROM run").await, 1);

    // The answer was lost: the browser asks again.
    let again = hand_in(&app, &ada, &paper, run).await;
    assert_eq!(again, (StatusCode::OK, record));
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 1);
}

#[tokio::test]
async fn a_text_is_good_for_one_run() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    let first = run(&paper, &typed(&paper, 300, 0));
    let second = run(&paper, &typed(&paper, 900, 0));
    // Two at the same moment: only one of them is taken.
    let (one, other) = tokio::join!(
        hand_in(&app, &ada, &paper, first),
        hand_in(&app, &ada, &paper, second)
    );
    let mut answers = [one.0, other.0];
    answers.sort();
    assert_eq!(answers, [StatusCode::OK, StatusCode::GONE]);
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 1);
    let third = run(&paper, &typed(&paper, 950, 0));
    let (status, answer) = hand_in(&app, &ada, &paper, third).await;
    assert_eq!(
        (status, &answer["error"]),
        (StatusCode::GONE, &json!("expired"))
    );
}

#[tokio::test]
async fn a_run_is_good_for_one_text() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let first = paper(&app, &ada).await;
    let used = run(&first, &typed(&first, 300, 0));
    assert_eq!(
        hand_in(&app, &ada, &first, used.clone()).await.0,
        StatusCode::OK
    );
    // With its id, the second run would not be stored.
    let second = paper(&app, &ada).await;
    let mut run = run(&second, &typed(&second, 300, 0));
    let id = std::mem::replace(&mut run["id"], used["id"].clone());
    let (status, answer) = hand_in(&app, &ada, &second, run.clone()).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{answer}");
    run["id"] = id;
    assert_eq!(hand_in(&app, &ada, &second, run).await.0, StatusCode::OK);
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 2);
}

#[tokio::test]
async fn a_run_can_arrive_with_a_sync_before_its_test() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    // Another browser, whose clock runs ahead, has erased everything.
    let ahead = now() + 3_600_000;
    let reset = json!({
        "id": Uuid::now_v7().to_string(), "at": ahead, "day": Day::of(ahead).to_string(), "kind": "reset",
        "data": {"before": ahead},
    });
    let paper = paper(&app, &ada).await;
    let mut run = run(&paper, &typed(&paper, 300, 0));
    run["at"] = json!(ahead);
    run["day"] = json!(Day::of(ahead).to_string());
    let body = json!({
        "user": 1, "cursor": 0, "count": 0, "digest": 0,
        "runs": [run], "events": [reset], "settings": [],
    });
    let (_, _, reply) = ask(&app, Method::POST, "/api/sync", &ada, Some(body)).await;
    let cursor = &reply["cursor"];
    let (paper, mut run) = (self::paper(&app, &ada).await, run);
    let fresh = self::run(&paper, &typed(&paper, 300, 0));
    for field in ["id", "place", "lines", "keys", "score"] {
        run[field] = fresh[field].clone();
    }
    let digest = |id: &Value| crate::sync::mark(id.as_str().expect("an id"));
    let sum = digest(&reply["runs"][0]["id"]).wrapping_add(digest(&run["id"]));
    let body = json!({
        "user": 1, "cursor": cursor, "count": 1, "digest": digest(&reply["runs"][0]["id"]),
        "runs": [run], "events": [], "settings": [],
    });
    let (_, _, reply) = ask(&app, Method::POST, "/api/sync", &ada, Some(body)).await;
    assert_eq!(reply["runs"][0]["id"], run["id"], "{reply}");

    let (status, record) = hand_in(&app, &ada, &paper, run).await;
    assert_eq!(status, StatusCode::OK, "{record}");
    // Or every browser would drop it, as something older than the reset.
    assert_eq!(record["at"], ahead);
    // The run is not there twice, and the cursor of the browser is still good.
    let body = json!({
        "user": 1, "cursor": reply["cursor"], "count": 2, "digest": sum,
        "runs": [], "events": [], "settings": [],
    });
    let (_, _, reply) = ask(&app, Method::POST, "/api/sync", &ada, Some(body)).await;
    assert_eq!(
        (&reply["again"], &reply["runs"]),
        (&json!(false), &json!([]))
    );
    assert_eq!(reply["exams"], json!([record]));
}

#[tokio::test]
async fn only_the_last_text_is_open_and_not_for_long() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let bob = person(&app, "Bob", Role::User).await;
    let first = paper(&app, &ada).await;
    let second = paper(&app, &ada).await;
    // Nothing of a text that was left comes back in the next one.
    let sentences = |paper: &Value| {
        let text = text(paper);
        text.split(". ").map(str::to_owned).collect::<Vec<_>>()
    };
    let old = sentences(&first);
    let new = sentences(&second);
    assert!(new.iter().all(|one| one.len() < 20 || !old.contains(one)));

    let late = run(&first, &typed(&first, 300, 0));
    assert_eq!(hand_in(&app, &ada, &first, late).await.0, StatusCode::GONE);
    let stolen = run(&second, &typed(&second, 300, 0));
    let (status, _) = hand_in(&app, &bob, &second, stolen.clone()).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    change(&app, "UPDATE exam SET expires_at = given_at + 1").await;
    let (status, _) = hand_in(&app, &ada, &second, stolen).await;
    assert_eq!(status, StatusCode::GONE);
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 0);
}

#[tokio::test]
async fn what_was_typed_before_does_not_come_in_a_test() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let all = crate::content::reserve("it").expect("Italian");
    let (known, new) = all.split_at(all.len() - 80);
    let known: Vec<_> = known.iter().map(|one| one.text).collect();
    // Of the last sentence of a run left halfway only the beginning was read.
    let typed = i64::try_from(known.join(" ").chars().count() + 10).expect("a few");
    let lines = json!([&*known, &[new[0].text]].concat()).to_string();
    app.db
        .write(move |change| {
            change.execute(
                "INSERT INTO run (user, id, seq, at, day, place, language, layout, body, typed)
                 VALUES (1, 'a', 1, 1, '2026-12-25', 'exam:a', 'it', 'it-mac', '{}', ?1)",
                [typed],
            )?;
            change.execute(
                "INSERT INTO exam (id, user, language, layout, passage, lines, given_at,
                     expires_at, at, run)
                 VALUES ('a', 1, 'it', 'it-mac', 0, ?1, 1, 1, 1, 'a')",
                [lines],
            )
        })
        .await
        .expect("a test");
    // Whoever says to have typed the rest in a lesson does not choose what is left.
    let rest: Vec<_> = new[..70].iter().map(|one| one.text).collect();
    let body = json!({"lines": rest, "score": {"typed": 100_000}}).to_string();
    app.db
        .write(move |change| {
            change.execute(
                "INSERT INTO run (user, id, seq, at, day, place, language, layout, body)
                 VALUES (1, 'b', 2, 2, '2026-12-25', 'text:a', 'it', 'it-mac', ?1)",
                [body],
            )
        })
        .await
        .expect("a run");
    let text = text(&paper(&app, &ada).await);
    let used = new.iter().filter(|one| text.contains(one.text));
    let letters: usize = used.map(|one| one.text.chars().count() + 1).sum();
    assert_eq!(letters, text.chars().count() + 1);
}

#[tokio::test]
async fn nobody_gets_a_text_that_cannot_be() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    for (cookie, language, layout, wanted) in [
        (&*ada, "xx", "it-linux", StatusCode::BAD_REQUEST),
        (&*ada, "it", "xx", StatusCode::BAD_REQUEST),
        ("", "it", "it-linux", StatusCode::UNAUTHORIZED),
    ] {
        let body = json!({"language": language, "layout": layout});
        let (status, ..) = ask(&app, Method::POST, "/api/exams", cookie, Some(body)).await;
        assert_eq!(status, wanted, "{language} {layout}");
    }
}

#[tokio::test]
async fn forged_runs_are_refused_and_leave_the_text_open() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    let honest = typed(&paper, 600, 6);
    let good = run(&paper, &honest);
    let with = |field: &str, value: Value| {
        let mut run = good.clone();
        run[field] = value;
        run
    };
    let retimed = |pause: &dyn Fn(usize, u32) -> u32| {
        let keys = honest.iter().enumerate();
        let keys = keys.map(|(index, (key, usual))| (key.clone(), pause(index, *usual)));
        run(&paper, &keys.collect())
    };
    let mut better = good["score"].clone();
    better["right"] = json!(600);
    let mut other = paper["lines"].clone();
    other[70] = json!("un'altra riga");
    let long_ago = now() - 100 * DAY;
    let mut last_season = with("day", json!(Day::of(long_ago).to_string()));
    last_season["at"] = json!(long_ago);
    let less = log(&typed(&paper, 300, 0));
    let forged = [
        ("another text", with("lines", other)),
        ("another place", with("place", json!("test:60s"))),
        ("the place of another test", with("place", json!("exam:1"))),
        ("another language", with("language", json!("en"))),
        ("another keyboard", with("layout", json!("it-mac"))),
        ("a manner that waits", with("manner", json!("stop"))),
        ("the lines of code", with("glue", json!("\n"))),
        ("no key log", with("keys", Value::Null)),
        ("a broken key log", with("keys", json!("AAAA"))),
        ("the key log of less", with("keys", json!(less))),
        ("a better score", with("score", better)),
        (
            "a day that is not its own",
            with("day", json!(Day::of(long_ago).to_string())),
        ),
        ("a day of another season", last_season),
        ("everything pasted", retimed(&|_, _| 1)),
        (
            "a sentence pasted",
            retimed(&|index, usual| {
                if (100..180).contains(&index) {
                    1
                } else {
                    usual
                }
            }),
        ),
        ("the pauses of a clock", retimed(&|_, _| 1500)),
        (
            "longer than the time that has passed",
            retimed(&|_, usual| 2 * usual),
        ),
        ("not a run", json!({"id": good["id"]})),
    ];
    for (what, run) in forged {
        let (status, answer) = hand_in(&app, &ada, &paper, run).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{what}: {answer}");
    }
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 0);
    let (status, record) = hand_in(&app, &ada, &paper, good).await;
    assert_eq!((status, &record["accuracy"]), (StatusCode::OK, &json!(99)));
}

#[tokio::test]
async fn a_short_or_careless_test_has_no_rank() {
    // Letters, wrong ones, and whether it counts.
    for (letters, wrong, counts) in [
        (39, 0, false),
        // Four words a minute: the first rank is for whoever has just begun.
        (40, 0, true),
        (400, 32, true),
        (400, 33, false),
        (0, 0, false),
    ] {
        let (app, _folder) = app();
        let ada = person(&app, "Ada", Role::User).await;
        let paper = paper(&app, &ada).await;
        let run = run(&paper, &typed(&paper, letters, wrong));
        let (status, record) = hand_in(&app, &ada, &paper, run).await;
        assert_eq!(status, StatusCode::OK, "{letters} {wrong}: {record}");
        assert_eq!(record["counts"], counts, "{record}");
        let reply = synced(&app, &ada, json!([])).await;
        let count = |part: &str| reply[part].as_array().map(Vec::len);
        assert_eq!(count("exams"), Some(usize::from(counts)));
        assert_eq!(count("runs"), Some(1));
    }
}

#[tokio::test]
async fn the_test_ends_with_its_time() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    // Two minutes for about 600 letters, and another twenty seconds for a hundred.
    let mut keys = typed(&paper, 700, 0);
    for (_, pause) in &mut keys {
        *pause = *pause * 7 / 6;
    }
    let all: u32 = keys.iter().map(|(_, pause)| pause).sum();
    assert!(all > 1_300_000, "{all}");
    let (status, record) = hand_in(&app, &ada, &paper, run(&paper, &keys)).await;
    assert_eq!(status, StatusCode::OK, "{record}");
    let speed = record["speed"].as_f64().expect("a speed");
    assert!((295.0..315.0).contains(&speed), "{speed}");

    // Whoever stops earlier does not become faster.
    let paper = self::paper(&app, &ada).await;
    let half: Keys = typed(&paper, 600, 0).into_iter().take(300).collect();
    let (_, record) = hand_in(&app, &ada, &paper, run(&paper, &half)).await;
    assert_eq!(record["speed"], 150.0);
}

/// Stores tests already judged: who, the day, words a minute, and whether it is a passage.
async fn judged(app: &App, tests: &[(i64, &str, u32, bool)]) {
    let tests: Vec<_> = tests
        .iter()
        .map(|(user, day, words, passage)| (*user, (*day).to_owned(), *words, *passage))
        .collect();
    app.db
        .write(move |change| {
            for (user, day, words, passage) in tests {
                change.execute(
                    "INSERT INTO exam (id, user, language, layout, passage, lines, given_at,
                         expires_at, seq, at, day, season, speed, accuracy, run)
                     SELECT ?1, ?2, 'it', 'it-linux', ?3, '[]', 1, 1, count(*) + 1, count(*) + 1,
                         ?4, ?5, ?6, 98, ?1
                     FROM exam WHERE user = ?2",
                    (
                        Uuid::now_v7().to_string(),
                        user,
                        passage,
                        &day,
                        super::boards::season_of(&day),
                        5 * words,
                    ),
                )?;
            }
            Ok(())
        })
        .await
        .expect("tests");
}

#[tokio::test]
async fn the_server_decides_what_opens_the_next_rank() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let today = Day::of(now() - 130_000).to_string();
    // Adagio 3: after it comes Andante.
    judged(&app, &[(1, &*today, 24, false); 3]).await;
    let paper = paper(&app, &ada).await;
    let run = run(&paper, &typed(&paper, 600, 0));
    let (_, record) = hand_in(&app, &ada, &paper, run).await;
    assert_eq!(record["passage"], true, "{record}");
}

async fn join(app: &App) {
    change(
        app,
        "INSERT INTO setting (user, key, seq, at, value) SELECT id, 'boards', 0, 1, 'true' FROM user",
    )
    .await;
}

async fn boards(app: &App, cookie: &str) -> Value {
    let path = format!("/api/boards?language=it&day={}", today());
    let (status, _, boards) = ask(app, Method::GET, &path, cookie, None).await;
    assert_eq!(status, StatusCode::OK, "{boards}");
    boards
}

/// Names and values of a leaderboard.
fn told(rows: &Value) -> Vec<(&str, f64)> {
    let rows = rows.as_array().expect("rows").iter();
    rows.map(|row| {
        let name = row["person"]["name"].as_str().expect("a name");
        (name, row["value"].as_f64().expect("a value"))
    })
    .collect()
}

/// Stores runs already judged: who, the day, the points and the minutes.
async fn practised(app: &App, runs: Vec<(i64, Day, u32, u32)>) {
    app.db
        .write(move |change| {
            for (user, day, points, minutes) in runs {
                change.execute(
                    "INSERT INTO run (user, id, seq, at, day, place, language, layout, body,
                         points, typed, time)
                     SELECT ?1, ?2, coalesce(max(seq), 0) + 1, 1, ?3, 'test:60s', 'it', 'it', ?6, ?4, ?4, ?5
                     FROM run WHERE user = ?1",
                    (
                        user,
                        Uuid::now_v7().to_string(),
                        day.to_string(),
                        points,
                        minutes * 600_000,
                        r#"{"lines": [], "glue": " ", "manner": "stop", "score": {}, "grain": 1}"#,
                    ),
                )?;
            }
            Ok(())
        })
        .await
        .expect("runs");
}

#[tokio::test]
async fn whoever_has_not_joined_neither_sees_nor_is_seen() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::Owner).await;
    let bob = person(&app, "Bob", Role::User).await;
    let cleo = person(&app, "Cleo", Role::User).await;
    practised(&app, (1..=3).map(|user| (user, today(), 10, 1)).collect()).await;
    let asked = async |cookie: &str| {
        let path = "/api/boards?language=it";
        ask(&app, Method::GET, path, cookie, None).await.0
    };
    assert_eq!(asked(&ada).await, StatusCode::FORBIDDEN);
    assert_eq!(asked("").await, StatusCode::UNAUTHORIZED);

    join(&app).await;
    let everybody = [("Ada", 10.0), ("Bob", 10.0), ("Cleo", 10.0)];
    assert_eq!(told(&boards(&app, &ada).await["week"]), everybody);

    // Bob leaves with a setting, as his browser does.
    let off = json!([{"key": "boards", "value": false, "at": now()}]);
    synced(&app, &bob, off).await;
    assert_eq!(asked(&bob).await, StatusCode::FORBIDDEN);
    let left = [("Ada", 10.0), ("Cleo", 10.0)];
    assert_eq!(told(&boards(&app, &ada).await["week"]), left);

    let suspended = json!({"role": null, "suspended": true});
    ask(
        &app,
        Method::PATCH,
        "/api/admin/users/3",
        &ada,
        Some(suspended),
    )
    .await;
    assert_eq!(asked(&cleo).await, StatusCode::UNAUTHORIZED);
    assert_eq!(told(&boards(&app, &ada).await["week"]), [("Ada", 10.0)]);

    change(&app, "UPDATE platform SET boards = 0").await;
    assert_eq!(asked(&ada).await, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_administrator_takes_somebody_out_of_the_boards_and_back() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::Owner).await;
    let bob = person(&app, "Bob", Role::User).await;
    practised(&app, (1..=2).map(|user| (user, today(), 10, 1)).collect()).await;
    join(&app).await;
    let turn = async |unlisted: bool| {
        let (path, body) = ("/api/admin/users/2", json!({ "unlisted": unlisted }));
        let (status, _, row) = ask(&app, Method::PATCH, path, &ada, Some(body)).await;
        assert_eq!(
            (status, &row["unlisted"]),
            (StatusCode::OK, &json!(unlisted))
        );
    };
    let asked = async || ask(&app, Method::GET, "/api/boards?language=it", &bob, None).await;

    turn(true).await;
    assert_eq!(told(&boards(&app, &ada).await["week"]), [("Ada", 10.0)]);
    // Joining again changes nothing.
    let on = json!([{"key": "boards", "value": true, "at": now()}]);
    synced(&app, &bob, on).await;
    let (status, _, answer) = asked().await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(answer["error"], "unlisted");

    turn(false).await;
    assert_eq!(asked().await.0, StatusCode::OK);
    let both = [("Ada", 10.0), ("Bob", 10.0)];
    assert_eq!(told(&boards(&app, &ada).await["week"]), both);
}

#[tokio::test]
async fn somebody_can_leave_while_others_look() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    join(&app).await;
    for _ in 0..20 {
        change(
            &app,
            "WITH RECURSIVE number (n) AS (SELECT 2 UNION ALL SELECT n + 1 FROM number LIMIT 60)
             INSERT INTO user (id, handle, name, folded, role, created_at)
             SELECT n, randomblob(16), n, n, 'user', 1 FROM number;
             INSERT INTO setting (user, key, seq, at, value)
             SELECT id, 'boards', 1, 1, 'true' FROM user WHERE id > 1;
             INSERT INTO run (user, id, seq, at, day, place, language, layout, body, points, typed,
                 time)
             SELECT id, 'a', 2, 1, date('now'), 'test:60s', 'it', 'it', '{}', 9, 9, 9999
             FROM user WHERE id > 1",
        )
        .await;
        tokio::join!(
            boards(&app, &ada),
            change(&app, "DELETE FROM user WHERE id > 1")
        );
    }
}

#[tokio::test]
async fn a_person_is_a_name_and_what_they_wear() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    practised(&app, vec![(1, today(), 10, 1)]).await;
    join(&app).await;
    change(
        &app,
        r#"INSERT INTO setting (user, key, seq, at, value) VALUES
           (1, 'ball', 1, 1, '"ball.lemon"'), (1, 'colours', 2, 1, '{"a": 1}'),
           (1, 'title', 3, 1, '"Whoever reads this page has to know how good I am"'),
           (1, 'plate', 4, 1, '"plate./../../api/export?"')"#,
    )
    .await;
    let worn = json!({"name": "Ada", "ball": "ball.lemon", "colours": "plain", "title": "", "plate": "plain"});
    assert_eq!(boards(&app, &ada).await["week"][0]["person"], worn);
}

#[tokio::test]
async fn a_week_goes_from_monday_to_sunday() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    person(&app, "Bob", Role::User).await;
    join(&app).await;
    let monday = today().monday();
    let runs = vec![
        (1, monday.plus(-1), 1000, 1),
        (1, monday, 100, 1),
        (1, monday.plus(6), 10, 1),
        (1, monday.plus(7), 2000, 1),
        // More than an hour in one day: the best sixty minutes.
        (2, monday, 600, 30),
        (2, monday, 6000, 60),
    ];
    practised(&app, runs).await;
    let boards = boards(&app, &ada).await;
    assert_eq!(told(&boards["week"]), [("Bob", 6000.0), ("Ada", 110.0)]);
    assert_eq!(boards["people"]["week"], 2);
    assert_eq!(boards["season"], today().season().to_string());
}

#[tokio::test]
async fn no_day_has_more_points_than_hands_can_make_in_an_hour() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    join(&app).await;
    // Each is a few keys in one moment, which a word slid on a phone can be.
    practised(&app, vec![(1, today(), 28, 0); 4000]).await;
    let most = f64::from(60 * 600_000 / crate::engine::check::FASTEST);
    assert_eq!(told(&boards(&app, &ada).await["week"]), [("Ada", most)]);
}

#[tokio::test]
async fn a_streak_is_there_while_it_is_alive() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    for name in ["Bob", "Cleo", "Dan"] {
        person(&app, name, Role::User).await;
    }
    join(&app).await;
    let days = |user: i64, from: i32, to: i32| {
        (from..=to).map(move |ago| (user, today().plus(-ago), 9, 1))
    };
    let runs = days(1, 0, 4)
        // Not yet today.
        .chain(days(2, 1, 9))
        // Not since the day before yesterday.
        .chain(days(3, 2, 30))
        // The same, but with a pause bought in time.
        .chain(days(4, 2, 7));
    practised(&app, runs.collect()).await;
    let bought = today().plus(-3).to_string();
    app.db
        .write(move |change| {
            change.execute(
                r#"INSERT INTO event (user, id, seq, at, day, kind, data)
                   VALUES (4, 'e', 99, 1, ?1, 'buy', '{"item": "pause", "price": 1500}')"#,
                [bought],
            )
        })
        .await
        .expect("a pause");
    let alive = [("Bob", 9.0), ("Dan", 6.0), ("Ada", 5.0)];
    assert_eq!(told(&boards(&app, &ada).await["streak"]), alive);

    // Bob types today, and Ada erases everything: the next answer knows.
    let bob = "secret of Bob";
    let paper = paper(&app, &format!("battuta={bob}")).await;
    let run = run(&paper, &typed(&paper, 300, 0));
    let (status, _) = hand_in(&app, &format!("battuta={bob}"), &paper, run).await;
    assert_eq!(status, StatusCode::OK);
    change(
        &app,
        "DELETE FROM run WHERE user = 1; UPDATE user SET clock = clock + 1 WHERE id = 1",
    )
    .await;
    let alive = [("Bob", 10.0), ("Dan", 6.0)];
    assert_eq!(told(&boards(&app, &ada).await["streak"]), alive);
}

#[tokio::test]
async fn a_rank_has_its_season_and_the_speed_that_gave_it() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    for name in ["Bob", "Cleo", "Dan", "Eve"] {
        person(&app, name, Role::User).await;
    }
    join(&app).await;
    // The furthest day of this season, one day at a time.
    let end = |step: i32| {
        let days = (0..).map(|days| today().plus(step * days));
        let season = days.take_while(|day| day.season() == today().season());
        season.last().expect("today")
    };
    let (first, last) = (end(-1).to_string(), end(1).to_string());
    let before = end(-1).plus(-1).to_string();
    let tests = [
        // The middle one of the first three.
        (1, &*first, 60, false),
        (1, &first, 20, false),
        (1, &last, 32, false),
        // Two of three over 35 give Andante 3. What comes after does not change it.
        (2, &first, 31, false),
        (2, &first, 31, false),
        (2, &first, 31, false),
        (2, &first, 44, false),
        (2, &first, 30, false),
        (2, &first, 36, false),
        (2, &first, 58, true),
        // Andante 2 with two fast ones, then Andante 3 with two slower ones.
        (5, &first, 27, false),
        (5, &first, 27, false),
        (5, &first, 27, false),
        (5, &first, 60, false),
        (5, &first, 60, false),
        (5, &first, 36, false),
        (5, &first, 38, false),
        // Three tests, but one belongs to the season before.
        (3, &before, 90, false),
        (3, &first, 90, false),
        (3, &first, 90, false),
        (4, &first, 34, false),
        (4, &first, 34, false),
        (4, &first, 34, false),
    ];
    judged(&app, &tests).await;
    let boards = boards(&app, &ada).await;
    let ranked = [
        ("Bob", 220.0),
        ("Eve", 190.0),
        ("Dan", 170.0),
        ("Ada", 160.0),
    ];
    assert_eq!(told(&boards["rank"]), ranked);
    let standing = |row: usize| boards["rank"][row]["standing"].clone();
    assert_eq!(standing(0), json!({"rank": 2, "division": 2}));
    assert_eq!(standing(3), json!({"rank": 2, "division": 1}));

    let path = "/api/boards?language=en";
    let english = ask(&app, Method::GET, path, &ada, None).await.2;
    assert_eq!(english["rank"], json!([]));
}

#[tokio::test]
async fn fifty_rows_and_whoever_is_asking() {
    let (app, _folder) = app();
    let mut cookies = Vec::new();
    for number in 0..60 {
        cookies.push(person(&app, &format!("P{number}"), Role::User).await);
    }
    join(&app).await;
    // Two and two with the same points.
    let runs = (0..60_u32).map(|one| (i64::from(one) + 1, today(), 1000 - one / 2, 1));
    practised(&app, runs.collect()).await;
    let late = boards(&app, &cookies[57]).await;
    let rows = late["week"].as_array().expect("rows");
    assert_eq!((rows.len(), &late["people"]["week"]), (51, &json!(60)));
    let places: Vec<_> = rows.iter().map(|row| row["place"].as_u64()).collect();
    assert_eq!(places[..4], [Some(1), Some(1), Some(3), Some(3)]);
    assert_eq!((places[50], &rows[50]["me"]), (Some(57), &json!(true)));
    let early = boards(&app, &cookies[0]).await;
    assert_eq!(early["week"].as_array().map(Vec::len), Some(50));
}

/// `cargo test --release a_thousand_people -- --ignored --nocapture`
#[tokio::test]
#[ignore = "it measures, and takes a while"]
async fn a_thousand_people() {
    let (app, _folder) = app();
    let mut cookie = String::new();
    for number in 0..1000 {
        cookie = person(&app, &format!("P{number}"), Role::User).await;
    }
    join(&app).await;
    // A year of four runs a day for everybody, and thirty tests in this season.
    change(
        &app,
        "WITH RECURSIVE number (n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM number LIMIT 1460)
         INSERT INTO run (user, id, seq, at, day, place, language, layout, body, points, typed, time)
         SELECT user.id, printf('%04d', n), n + 1, 1, date('now', printf('-%d days', n / 4)),
             'test:60s', 'it', 'it', printf('%.500c', '-'), 200, 210, 1200000
         FROM number, user;
         WITH RECURSIVE number (n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM number LIMIT 30)
         INSERT INTO exam (id, user, language, layout, passage, lines, given_at, expires_at, seq,
             at, day, season, speed, accuracy, run)
         SELECT printf('%d %d', user.id, n), user.id, 'it', 'it', n % 3 = 0, printf('%.3000c', '-'),
             1, 1, n + 1, n + 1, date('now'),
             printf('%s-%d', strftime('%Y', 'now'), (strftime('%m', 'now') + 2) / 3),
             100 + 3 * n, 98, 'a'
         FROM number, user",
    )
    .await;
    for _ in 0..3 {
        let start = std::time::Instant::now();
        let boards = boards(&app, &cookie).await;
        println!("{:?} {}", start.elapsed(), boards["people"]);
    }
}

/// A log of a few kilobytes opens into tens of megabytes: two hundred at once were gigabytes.
#[tokio::test(start_paused = true)]
async fn the_tests_of_one_person_are_typed_again_one_at_a_time() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    let run = run(&paper, &typed(&paper, 600, 0));
    // The first person has the number 1.
    let turn = app.turns.of(1).acquire_owned().await.expect("a turn");
    let handed = hand_in(&app, &ada, &paper, run.clone());
    let waits = tokio::time::timeout(std::time::Duration::from_millis(300), handed);
    assert!(waits.await.is_err());
    drop(turn);
    let (status, record) = hand_in(&app, &ada, &paper, run).await;
    assert_eq!((status, &record["counts"]), (StatusCode::OK, &json!(true)));
}

#[tokio::test]
async fn a_test_without_room_for_it_stays_open() {
    let (app, _folder) = app();
    let ada = person(&app, "Ada", Role::User).await;
    let paper = paper(&app, &ada).await;
    let run = run(&paper, &typed(&paper, 600, 0));
    let fill = |bytes: i64| {
        app.db
            .write(move |change| change.execute("UPDATE user SET bytes = bytes + ?1", [bytes]))
    };
    fill(1 << 40).await.expect("a change");
    let (status, answer) = hand_in(&app, &ada, &paper, run.clone()).await;
    assert_eq!(
        (status, &answer["error"]),
        (StatusCode::CONFLICT, &json!("full"))
    );
    fill(-(1 << 40)).await.expect("a change");
    assert_eq!(hand_in(&app, &ada, &paper, run).await.0, StatusCode::OK);
}
