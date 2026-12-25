use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
};

use axum::{
    body::Body,
    http::{HeaderMap, Method, Request, StatusCode, header},
};
use http_body_util::{BodyExt as _, Full};
use miniz_oxide::deflate::compress_to_vec;
use serde_json::{Value, json};
use tower::ServiceExt as _;
use uuid::Builder;

use super::{
    store::{MARGIN, ROOM, bounds, tick},
    *,
};
use crate::{
    engine::calendar::{DAY, Day},
    static_files::Site,
    testing::{app, app_in, ask, count, person, send},
    wire::Role,
};

/// Each one is different, and always the same. Thousands of them pass too, in minutes.
const STORIES: u64 = 60;
const HOUR: i64 = 3_600_000;

/// Chance that is the same at every run (`SplitMix64`).
struct Dice(u64);

impl Dice {
    fn roll(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^ (mixed >> 31)
    }

    fn below(&mut self, end: i64) -> i64 {
        i64::try_from(self.roll() >> 1).expect("63 bits") % end
    }

    fn one_in(&mut self, times: i64) -> bool {
        self.below(times) == 0
    }

    fn id(&mut self, at: i64) -> String {
        let chance = u128::from(self.roll()) << 64 | u128::from(self.roll());
        let bytes = chance.to_be_bytes();
        let at = u64::try_from(at).expect("after 1970");
        Builder::from_unix_timestamp_millis(at, bytes.first_chunk().expect("ten bytes"))
            .into_uuid()
            .to_string()
    }
}

fn packed(log: &Value) -> String {
    STANDARD.encode(compress_to_vec(log.to_string().as_bytes(), 6))
}

fn run_at(dice: &mut Dice, at: i64) -> Value {
    let hold = dice.below(200);
    json!({
        "id": dice.id(at), "at": at, "day": Day::of(at).to_string(), "place": "stop:it.fj.3",
        "language": "it", "layout": "it-linux", "lines": ["fa già"], "glue": " ",
        "manner": "stop", "grain": 0.1,
        "score": {"version": 1, "typed": 2, "right": 1, "kept": 2, "time": 300.5},
        "keys": packed(&json!({"k": ["f", "\u{8}", "a"], "t": [0, 120.5, 180], "h": [hold, 0, 70]})),
    })
}

fn event_at(dice: &mut Dice, at: i64, kind: &str, data: &Value) -> Value {
    json!({"id": dice.id(at), "at": at, "day": Day::of(at).to_string(), "kind": kind, "data": data})
}

/// A text of one's own. Its first event has its name.
fn text_at(dice: &mut Dice, at: i64, body: &str) -> Value {
    let mut event = event_at(dice, at, "text", &json!({"title": "Il mio", "author": ""}));
    event["data"]["id"] = event["id"].clone();
    event["data"]["body"] = STANDARD.encode(compress_to_vec(body.as_bytes(), 6)).into();
    event
}

fn request(cursor: &Value, runs: &[&Value], events: &[&Value], settings: &[&Value]) -> Value {
    json!({
        "user": 1, "cursor": cursor, "count": 0, "digest": 0,
        "runs": runs, "events": events, "settings": settings,
    })
}

async fn synced(app: &App, cookie: &str, body: Value) -> Value {
    let (status, _, reply) = ask(app, Method::POST, "/api/sync", cookie, Some(body)).await;
    assert_eq!(status, StatusCode::OK, "{reply}");
    reply
}

/// A browser written from docs/architecture.md, "The browser, step by step".
#[derive(Default)]
struct Browser {
    skew: i64,
    cursor: i64,
    latest: i64,
    runs: BTreeMap<String, Value>,
    events: BTreeMap<String, Value>,
    settings: BTreeMap<String, Value>,
    exams: BTreeMap<String, Value>,
    outbox: BTreeSet<String>,
}

fn at(fact: &Value) -> i64 {
    fact["at"].as_i64().expect("a time")
}

/// The texts that these events drop.
fn dropped<'a>(events: impl Iterator<Item = &'a Value>) -> BTreeSet<String> {
    let drops = events.filter(|event| event["kind"] == "drop");
    drops
        .map(|event| event["data"]["id"].as_str().expect("an id").to_owned())
        .collect()
}

fn stays(event: &Value, dropped: &BTreeSet<String>) -> bool {
    event["kind"] != "text" || !dropped.contains(event["data"]["id"].as_str().expect("an id"))
}

/// What erases is never erased.
fn erases(event: &Value) -> bool {
    event["kind"] == "erase" || event["kind"] == "reset" || event["kind"] == "drop"
}

impl Browser {
    fn limit(&self, kind: &str) -> i64 {
        let events = self.events.values().filter(|event| event["kind"] == kind);
        events
            .filter_map(|event| event["data"]["before"].as_i64())
            .max()
            .unwrap_or(0)
    }

    /// What `erase` and `reset` ask for, on everything that is here.
    fn clean(&mut self) {
        let (no_keys, nothing) = (self.limit("erase"), self.limit("reset"));
        self.runs.retain(|_, run| at(run) >= nothing);
        self.exams.retain(|_, exam| at(exam) >= nothing);
        self.events
            .retain(|_, event| erases(event) || at(event) >= nothing);
        let dropped = dropped(self.events.values());
        self.events.retain(|_, event| stays(event, &dropped));
        for run in self.runs.values_mut().filter(|run| at(run) < no_keys) {
            run.as_object_mut().expect("a run").remove("keys");
        }
        self.outbox.retain(|id| {
            self.runs.contains_key(id)
                || self.events.contains_key(id)
                || self.settings.contains_key(id)
        });
    }

    fn clock(&self, time: i64) -> i64 {
        (time + self.skew).max(self.limit("reset"))
    }

    /// Something that a person does. What it was goes to `made`, if it has to last.
    fn act(&mut self, dice: &mut Dice, time: i64, made: &mut Vec<Value>) {
        let now = self.clock(time);
        let mut texts = self.events.values();
        let text = texts
            .rfind(|event| event["data"]["body"].is_string())
            .cloned();
        let fact = match dice.below(24) {
            20 | 21 => text_at(dice, now, "Una riga."),
            22 => {
                let Some(text) = text else { return };
                let id = &text["id"];
                event_at(
                    dice,
                    now,
                    "text",
                    &json!({"id": id, "title": "Un altro", "author": "Io"}),
                )
            }
            23 => {
                let Some(text) = text else { return };
                event_at(dice, now, "drop", &json!({"id": text["id"]}))
            }
            0..11 => run_at(dice, now),
            11..14 => event_at(dice, now, "buy", &json!({"item": "ball", "price": 100})),
            14..18 => {
                let key = ["theme", "size", "ball"][usize::try_from(dice.below(3)).expect("small")];
                let known = self.settings.get(key).map_or(0, at);
                let at = (time + self.skew).max(known + 1);
                self.settings.insert(
                    key.into(),
                    json!({"key": key, "value": dice.below(1000), "at": at}),
                );
                self.outbox.insert(key.into());
                return;
            }
            kind => {
                let kind = if kind == 18 { "erase" } else { "reset" };
                // Usually everything until now, and "now" can be hours ahead.
                let before = now - dice.below(2) * dice.below(20 * HOUR);
                event_at(dice, now, kind, &json!({"before": before}))
            }
        };
        let id = fact["id"].as_str().expect("an id").to_owned();
        made.push(fact.clone());
        self.outbox.insert(id.clone());
        if fact["kind"].is_null() {
            self.runs.insert(id, fact);
        } else {
            self.events.insert(id, fact);
        }
        self.clean();
    }

    fn pick(
        &self,
        sent: &BTreeSet<String>,
        facts: &BTreeMap<String, Value>,
        most: usize,
    ) -> Vec<Value> {
        let new = facts
            .iter()
            .filter(|(id, fact)| self.outbox.contains(*id) && !sent.contains(&fact.to_string()));
        new.take(most).map(|(_, fact)| fact.clone()).collect()
    }

    /// One round. `story` says whether answers get lost, and what happens while they travel.
    async fn sync(
        &mut self,
        app: &App,
        cookie: &str,
        mut story: Option<(&mut Dice, i64, &mut Vec<Value>)>,
    ) {
        let mut sent = BTreeSet::new();
        for _ in 0..200 {
            let events = self.pick(&sent, &self.events, 3);
            let settings = self.pick(&sent, &self.settings, 2);
            let runs = self.pick(&sent, &self.runs, 5);
            let confirmed = self.runs.keys().filter(|id| !self.outbox.contains(*id));
            let (count, digest) = confirmed.fold((0, 0_u32), |(count, digest), id| {
                (count + 1, digest.wrapping_add(mark(id)))
            });
            let body = json!({
                "user": 1, "cursor": self.cursor, "latest": self.latest,
                "count": count, "digest": digest,
                "runs": runs, "events": events, "settings": settings,
            });
            let reply = synced(app, cookie, body).await;
            if let Some((dice, time, made)) = &mut story {
                if dice.one_in(4) {
                    return;
                }
                if dice.one_in(4) {
                    self.act(dice, *time, made);
                }
            }
            assert_eq!(reply["refused"], json!([]));
            if reply["again"] == true {
                (self.cursor, self.latest) = (0, 0);
                self.exams.clear();
                self.outbox.extend(self.runs.keys().cloned());
                self.outbox.extend(self.events.keys().cloned());
                self.outbox.extend(self.settings.keys().cloned());
                sent.clear();
                continue;
            }
            let all = [runs, events, settings].concat();
            sent.extend(all.iter().map(Value::to_string));
            self.apply(&reply, &sent);
            let waits = |facts: &BTreeMap<_, _>| !self.pick(&sent, facts, 1).is_empty();
            if reply["more"] == false
                && !waits(&self.runs)
                && !waits(&self.events)
                && !waits(&self.settings)
            {
                return;
            }
        }
        panic!("the browser never finishes");
    }

    fn apply(&mut self, reply: &Value, sent: &BTreeSet<String>) {
        let list = |name: &str| reply[name].as_array().expect("a list").clone();
        let id = |fact: &Value| fact["id"].as_str().expect("an id").to_owned();
        self.cursor = reply["cursor"].as_i64().expect("a cursor");
        self.latest = reply["latest"].as_i64().expect("a place");
        for mut run in list("runs") {
            assert!(run["keys"].is_null());
            let id = id(&run);
            self.outbox.remove(&id);
            if let Some(known) = self.runs.get(&id) {
                run["keys"] = known["keys"].clone();
                if run["keys"].is_null() {
                    run.as_object_mut().expect("a run").remove("keys");
                }
                assert_eq!(&run, known, "a run changed on its way");
            }
            self.runs.insert(id, run);
        }
        for event in list("events") {
            self.outbox.remove(&id(&event));
            self.events.insert(id(&event), event);
        }
        for exam in list("exams") {
            self.exams.insert(id(&exam), exam);
        }
        for setting in list("settings") {
            let key = setting["key"].as_str().expect("a key").to_owned();
            let mine = self
                .settings
                .get(&key)
                .filter(|_| self.outbox.contains(&key));
            if mine.is_none_or(|mine| at(mine) <= at(&setting) || sent.contains(&mine.to_string()))
            {
                self.outbox.remove(&key);
                self.settings.insert(key, setting);
            }
        }
        self.clean();
    }

    /// Everything, apart from the key logs: they stay where they were made.
    fn facts(&self) -> Value {
        let mut runs = self.runs.clone();
        for run in runs.values_mut() {
            run.as_object_mut().expect("a run").remove("keys");
        }
        json!([runs, self.events, self.settings, self.exams])
    }
}

/// Starts a server on a copy of the file, as whoever restores a backup does.
fn restore(backup: &[u8]) -> (App, tempfile::TempDir) {
    let folder = tempfile::tempdir().expect("temporary folder");
    fs::write(folder.path().join("battuta.db"), backup).expect("a copy");
    (app_in(folder.path()), folder)
}

async fn backup(folder: &tempfile::TempDir, app: &App) -> Vec<u8> {
    app.db.forget_deleted().await.expect("an empty log");
    fs::read(folder.path().join("battuta.db")).expect("the file")
}

/// An official test that the server has judged.
async fn examined(app: &App, id: String, at: i64) {
    app.db
        .write(move |change| {
            let at = bounds(change, 1)?.1.max(at);
            let day = Day::of(at).to_string();
            let seq = tick(change, 1)?;
            change.execute(
                "INSERT INTO exam VALUES (?1, 1, 'it', 'us', 0, '[]', ?2, ?2, ?4,
                     ?2, ?3, '2026-4', 201.5, 97, NULL)",
                (id, at, day, seq),
            )
        })
        .await
        .expect("an exam");
}

async fn story(seed: u64) {
    let mut dice = Dice(seed);
    let (mut app, mut folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut saved = backup(&folder, &app).await;
    let mut browsers = [0; 2].map(|_: i32| Browser {
        skew: dice.below(6 * HOUR) - 3 * HOUR,
        ..Browser::default()
    });
    let mut made = Vec::new();
    let mut time = now() - 3 * DAY;
    for _ in 0..60 {
        time += dice.below(HOUR);
        let browser = &mut browsers[usize::from(dice.one_in(2))];
        match dice.below(40) {
            0 => saved = backup(&folder, &app).await,
            1 => (app, folder) = restore(&saved),
            2..4 => examined(&app, dice.id(time), time).await,
            4..18 => {
                browser
                    .sync(&app, &cookie, Some((&mut dice, time, &mut made)))
                    .await;
            }
            _ => browser.act(&mut dice, time, &mut made),
        }
        drifted(&app, seed).await;
    }

    let mut fresh = Browser::default();
    for turn in 0..4 {
        browsers[turn % 2].sync(&app, &cookie, None).await;
    }
    fresh.sync(&app, &cookie, None).await;
    let facts = fresh.facts();
    // Not `assert_eq`: it would print them all.
    assert!(
        browsers.iter().all(|browser| browser.facts() == facts),
        "story {seed}"
    );
    assert!(
        browsers.iter().all(|browser| browser.outbox.is_empty()),
        "story {seed}"
    );

    // Official tests are born on the server: the browsers have those and no others.
    let exams = count(&app, "SELECT count(*) FROM exam").await;
    assert_eq!(i64::try_from(fresh.exams.len()), Ok(exams), "story {seed}");

    nothing_lost(&app, &fresh, &made, seed).await;

    // The last change of a setting reaches everybody, whatever the clocks say.
    let known = fresh.settings.get("theme").map_or(0, at);
    let at = (now() + browsers[1].skew).max(known + 1);
    let setting = json!({"key": "theme", "value": "last", "at": at});
    browsers[1].settings.insert("theme".into(), setting);
    browsers[1].outbox.insert("theme".into());
    for turn in [1, 0] {
        browsers[turn].sync(&app, &cookie, None).await;
        assert_eq!(
            browsers[turn].settings["theme"]["value"], "last",
            "story {seed}"
        );
    }
}

/// Nothing was lost, and nothing came back from the dead.
async fn nothing_lost(app: &App, fresh: &Browser, made: &[Value], seed: u64) {
    let latest = |kind: &str| {
        let events = made.iter().filter(|fact| fact["kind"] == kind);
        events
            .filter_map(|event| event["data"]["before"].as_i64())
            .max()
            .unwrap_or(0)
    };
    let left = || {
        made.iter()
            .filter(|fact| erases(fact) || at(fact) >= latest("reset"))
    };
    // The name of a text that is gone says nothing: a reset may take it or not.
    let gone = dropped(made.iter());
    let last: BTreeSet<_> = left()
        .filter(|fact| stays(fact, &gone))
        .map(|fact| fact["id"].as_str().expect("an id"))
        .collect();
    let have: BTreeSet<_> = fresh
        .runs
        .keys()
        .map(String::as_str)
        .chain(fresh.events.values().filter_map(|event| {
            let id = event["id"].as_str().expect("an id");
            stays(event, &gone).then_some(id)
        }))
        .collect();
    assert_eq!(have, last, "story {seed}");
    let erased = latest("erase");
    let left: i64 = app
        .db
        .read(move |connection| {
            connection.query_row(
                "SELECT count(*) FROM run WHERE keys IS NOT NULL AND at < ?1",
                [erased],
                |row| row.get(0),
            )
        })
        .await
        .expect("a number");
    assert_eq!(left, 0, "story {seed}");
    let orphans = "SELECT count(*) FROM text WHERE id NOT IN (SELECT id FROM event)";
    assert_eq!(count(app, orphans).await, 0, "story {seed}");
}

/// The count, the digest and the bytes that are kept are the ones of the facts that are there.
async fn drifted(app: &App, seed: u64) {
    let (kept, real) = app
        .db
        .read(|connection| {
            let kept = connection.query_row("SELECT runs, digest FROM user", [], |row| {
                Ok((row.get::<_, u32>(0)?, row.get::<_, u32>(1)?))
            })?;
            let mut real = (0, 0_u32);
            let mut ids = connection.prepare("SELECT id FROM run")?;
            for id in ids.query_map([], |row| row.get::<_, String>(0))? {
                real = (real.0 + 1, real.1.wrapping_add(mark(&id?)));
            }
            Ok((kept, real))
        })
        .await
        .expect("both numbers");
    assert_eq!(kept, real, "story {seed}");
    let bytes = "SELECT bytes
         - (SELECT coalesce(sum(300 + length(CAST(body AS BLOB)) + coalesce(length(keys), 0)), 0)
            FROM run)
         - (SELECT coalesce(sum(200 + length(CAST(data AS BLOB))), 0) FROM event)
         - (SELECT coalesce(sum(300 + length(CAST(lines AS BLOB))), 0) FROM exam)
         - (SELECT 30 * count(*) FROM moved)
         FROM user";
    assert_eq!(count(app, bytes).await, 0, "story {seed}");
}

#[tokio::test(flavor = "multi_thread")]
async fn two_devices_always_end_with_the_same_facts() {
    let stories: Vec<_> = (0..STORIES).map(|seed| tokio::spawn(story(seed))).collect();
    for story in stories {
        story.await.expect("a story that ends well");
    }
}

#[tokio::test]
async fn a_request_can_be_repeated() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let run = run_at(&mut dice, now());
    let event = event_at(
        &mut dice,
        now(),
        "start",
        &json!({"language": "it", "unit": "fj"}),
    );
    let setting = json!({"key": "theme", "value": {"a": [1, null]}, "at": now() + 30 * DAY});
    let body = request(&json!(0), &[&run], &[&event], &[&setting]);
    let first = synced(&app, &cookie, body.clone()).await;
    let second = synced(&app, &cookie, body).await;
    for reply in [&first, &second] {
        assert_eq!(reply["runs"][0]["id"], run["id"]);
        assert_eq!(reply["events"], json!([event]));
        assert_eq!(reply["settings"][0]["value"], setting["value"]);
        assert!(at(&reply["settings"][0]) <= now(), "nobody owns the future");
        assert_eq!(
            (&reply["more"], &reply["again"]),
            (&json!(false), &json!(false))
        );
    }

    // Not the last digit of a number changes on its way.
    for time in [465_794.205_405_865_56, 0.1 + 0.2, 28_417.600_000_000_002] {
        let mut run = run_at(&mut dice, now());
        run["score"]["time"] = json!(time);
        let reply = synced(&app, &cookie, request(&json!(0), &[&run], &[], &[])).await;
        let last = reply["runs"].as_array().and_then(|runs| runs.last());
        assert_eq!(last.expect("a run")["score"], run["score"]);
    }

    // The same run without its key log takes nothing away.
    let mut bare = run.clone();
    bare.as_object_mut().expect("a run").remove("keys");
    synced(&app, &cookie, request(&json!(0), &[&bare], &[], &[])).await;
    let path = format!("/api/runs/{}/keys", run["id"].as_str().expect("an id"));
    let (_, _, keys) = ask(&app, Method::GET, &path, &cookie, None).await;
    assert_eq!(keys["keys"], run["keys"]);

    // Nobody else sees it.
    let other = person(&app, "Bob", Role::Owner).await;
    let (status, ..) = ask(&app, Method::GET, &path, &other, None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let mut body = request(&json!(0), &[], &[], &[]);
    let (status, ..) = ask(&app, Method::POST, "/api/sync", &other, Some(body.clone())).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    body["user"] = json!(2);
    let theirs = synced(&app, &other, body).await;
    assert_eq!(
        (&theirs["runs"], &theirs["cursor"]),
        (&json!([]), &json!(0))
    );
    let (status, ..) = ask(&app, Method::POST, "/api/sync", "", Some(json!({}))).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_key_log_can_arrive_after_its_run() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut run = run_at(&mut Dice(1), now());
    // The computer slept from Friday to Monday, in the middle of a word.
    run["keys"] = json!(packed(
        &json!({"k": ["f", "a"], "t": [0, 3 * DAY], "h": [0, 0]})
    ));
    let mut bare = run.clone();
    bare.as_object_mut().expect("a run").remove("keys");
    let path = format!("/api/runs/{}/keys", run["id"].as_str().expect("an id"));
    synced(&app, &cookie, request(&json!(0), &[&bare], &[], &[])).await;
    let (_, _, keys) = ask(&app, Method::GET, &path, &cookie, None).await;
    assert_eq!(keys, json!({}));
    synced(&app, &cookie, request(&json!(0), &[&run], &[], &[])).await;
    let (_, _, keys) = ask(&app, Method::GET, &path, &cookie, None).await;
    assert_eq!(keys["keys"], run["keys"]);
}

/// Each of them has one thing that is not right.
fn broken_texts(dice: &mut Dice) -> Vec<Value> {
    let packed = |bytes: &[u8]| STANDARD.encode(compress_to_vec(bytes, 6));
    let changes = [
        json!({"body": "not deflate"}),
        json!({"body": packed(&[0xff])}),
        json!({"body": packed(&vec![b' '; (16 << 20) + 1])}),
        json!({"body": STANDARD.encode([&compress_to_vec(b"Una riga.", 6)[..], b"."].concat())}),
        json!({"title": ""}),
        json!({"author": "a".repeat(500)}),
        json!({"id": "one"}),
        // Only the first event of a text has its body.
        json!({"id": "019b5b7e-6a3c-7f1d-9a55-0c2f8e4b7d61"}),
    ];
    let broken = changes.iter().map(|change| {
        let mut event = text_at(dice, now(), "Una riga.");
        for (key, value) in change.as_object().expect("changes") {
            event["data"][key] = value.clone();
        }
        event
    });
    broken.collect()
}

/// A new kind of place is easy to forget here, and what people type there would be thrown away.
#[tokio::test]
async fn every_place_of_the_document_is_welcome() {
    let document = include_str!("../../../docs/architecture.md");
    let table = document
        .split_once("| Place | Where |\n")
        .and_then(|(_, rest)| rest.split_once("\n\n"))
        .expect("the table of places")
        .0;
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let runs: Vec<_> = table
        .split('`')
        .skip(1)
        .step_by(2)
        .map(|place| {
            let mut run = run_at(&mut dice, now());
            run["place"] = json!(place.replace(['<', '>'], ""));
            run
        })
        .collect();
    let sent: Vec<_> = runs.iter().collect();
    let reply = synced(&app, &cookie, request(&json!(0), &sent, &[], &[])).await;
    assert_eq!(reply["refused"], json!([]));
    assert!(runs.len() > 15, "{table}");
}

#[tokio::test]
async fn a_run_is_worth_what_its_key_log_says() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let [mut honest, liar, mut bare] = [0; 3].map(|_| run_at(&mut dice, now()));
    honest["score"]["right"] = json!(2);
    bare.as_object_mut().expect("a run").remove("keys");
    let body = request(&json!(0), &[&honest, &liar, &bare], &[], &[]);
    let reply = synced(&app, &cookie, body).await;
    // Whatever they are worth, they are what somebody typed.
    assert_eq!(reply["runs"].as_array().map(Vec::len), Some(3));

    let worth = async |app: &App| -> Vec<(String, u32, u32, u32)> {
        app.db
            .read(|connection| {
                connection
                    .prepare("SELECT id, points, typed, time FROM run WHERE points IS NOT NULL")?
                    .query_map([], |row| row.try_into())?
                    .collect()
            })
            .await
            .expect("the runs")
    };
    let id = honest["id"].as_str().expect("an id").to_owned();
    let judged = [(id, 2, 2, 3005)];
    assert_eq!(worth(&app).await, judged);

    // Those that were there before the server could judge them get theirs from a migration. It
    // runs by itself here: later ones cannot be repeated.
    app.db
        .write(|change| {
            change.execute_batch("UPDATE run SET points = NULL, typed = NULL, time = NULL")?;
            change.execute_batch(include_str!("../../migrations/0007_points.sql"))
        })
        .await
        .expect("an older database");
    assert_eq!(worth(&app).await, judged);
}

#[tokio::test]
async fn what_is_not_valid_is_refused_alone() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let huge = format!("[\"{}\"]", "a".repeat(2 << 20));
    let mut trailing = compress_to_vec(br#"{"k":["a"],"t":[0],"h":[0]}"#, 6);
    trailing.push(0);
    let trailing = STANDARD.encode(trailing);
    let changes = [
        json!({"id": "019B5B7E-6A3C-7F1D-9A55-0C2F8E4B7D61"}),
        json!({"id": "019b5b7e-6a3c-4f1d-9a55-0c2f8e4b7d61"}),
        json!({"at": now() + 2 * DAY, "day": Day::of(now() + 2 * DAY).to_string()}),
        json!({"at": 0.5}),
        json!({"day": Day::of(now() - 3 * DAY).to_string()}),
        json!({"day": "2026-02-30"}),
        json!({"place": "nowhere:it"}),
        json!({"place": "stop"}),
        json!({"language": ""}),
        json!({"layout": "a b"}),
        json!({"lines": ["a".repeat(300_000)]}),
        json!({"lines": "one"}),
        json!({"glue": "-"}),
        json!({"manner": "polite"}),
        json!({"grain": 0}),
        json!({"score": {"version": 1, "typed": 2, "right": 3, "kept": 2, "time": 1}}),
        json!({"score": {"version": 1, "typed": 2, "right": 1, "kept": 2, "time": -1}}),
        json!({"score": null}),
        json!({"score": [1, 2, 1, 2, 300.5, null]}),
        json!({"key": "a name too many", "glue": "-"}),
        json!({"keys": "not base64!"}),
        json!({"keys": STANDARD.encode("not deflate")}),
        json!({"keys": STANDARD.encode(compress_to_vec(huge.as_bytes(), 6))}),
        json!({"keys": packed(&json!({"k": ["a"], "t": [0, 1], "h": [0]}))}),
        json!({"keys": packed(&json!({"k": [""], "t": [0], "h": [0]}))}),
        json!({"keys": packed(&json!({"k": ["a"], "t": [-1], "h": [0]}))}),
        json!({"keys": packed(&json!([["a"], [0], [0]]))}),
        json!({"keys": ""}),
        json!({"keys": trailing}),
    ];
    let good = run_at(&mut dice, now());
    let mut runs = vec![good.clone()];
    for change in &changes {
        let mut run = run_at(&mut dice, now());
        for (key, value) in change.as_object().expect("changes") {
            run[key] = value.clone();
        }
        runs.push(run);
    }
    let events = [
        event_at(&mut dice, now(), "buy", &json!({"item": "ball"})),
        event_at(
            &mut dice,
            now(),
            "reset",
            &json!({"before": now() + 2 * DAY}),
        ),
        event_at(
            &mut dice,
            now(),
            "cheer",
            &json!({"text": "a".repeat(5000)}),
        ),
        event_at(&mut dice, now(), "drop", &json!({"id": 1})),
        event_at(&mut dice, now(), "cheer", &json!({"text": "a"})),
    ];
    let events = [&broken_texts(&mut dice)[..], &events].concat();
    let (sound, broken) = events.split_last().expect("events");
    let settings = [
        json!({"key": "size", "value": "a".repeat(70_000), "at": 1}),
        json!({"key": "a key", "value": 1, "at": 1}),
        json!({"key": "theme", "value": "dark", "at": 1}),
    ];
    let mut wrong: Vec<_> = runs[1..]
        .iter()
        .chain(broken)
        .map(|fact| &fact["id"])
        .collect();
    wrong.extend(settings[..2].iter().map(|setting| &setting["key"]));
    let body = json!({
        "user": 1, "cursor": 0, "count": 0, "digest": 0,
        "runs": runs, "events": events, "settings": settings,
    });
    let reply = synced(&app, &cookie, body).await;
    assert_eq!(reply["refused"], json!(wrong));
    assert_eq!(reply["runs"].as_array().map(Vec::len), Some(1));
    assert_eq!(reply["runs"][0]["id"], good["id"]);
    assert_eq!(reply["events"], json!([sound]));
    assert_eq!(reply["settings"], json!([settings[2]]));
}

#[tokio::test]
async fn bodies_of_every_kind() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let run = run_at(&mut Dice(1), now());
    // Half a character is valid for JavaScript, and not for anybody else.
    let broken = run
        .to_string()
        .replace("fa già", r"\ud83d")
        .replace("\"id\":\"0", "\"id\":\"1");
    let body = format!(
        r#"{{"user":1,"cursor":0,"count":0,"digest":0,"runs":[{broken},{run}],"events":[],"settings":[]}}"#
    );
    let send = async |encoding: Option<&str>, body: Vec<u8>| {
        let mut request = Request::post("/api/sync")
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::COOKIE, &cookie);
        if let Some(encoding) = encoding {
            request = request.header(header::CONTENT_ENCODING, encoding);
        }
        let (status, _, reply) =
            send(&app, request.body(Body::from(body)).expect("valid request")).await;
        (status, reply)
    };
    let (status, reply) = send(Some("deflate"), compress_to_vec_zlib(body.as_bytes(), 6)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(reply["runs"][0]["id"], run["id"]);
    assert_eq!(reply["refused"].as_array().map(Vec::len), Some(1));

    let spaces = " ".repeat(BODY + 1).into_bytes();
    let bomb = compress_to_vec_zlib(&spaces, 6);
    let many = request(&json!(0), &vec![&run; 1001], &[], &[]).to_string();
    for (encoding, body, wanted) in [
        (None, spaces, StatusCode::PAYLOAD_TOO_LARGE),
        (None, many.into_bytes(), StatusCode::PAYLOAD_TOO_LARGE),
        (Some("deflate"), bomb, StatusCode::BAD_REQUEST),
        (Some("br"), Vec::new(), StatusCode::BAD_REQUEST),
        (None, b"{}".to_vec(), StatusCode::BAD_REQUEST),
    ] {
        assert_eq!(send(encoding, body).await.0, wanted);
    }
}

#[test]
fn a_list_without_an_end_takes_no_room() {
    let long = vec!["1"; 100_000].join(",");
    for part in ["runs", "events", "settings"] {
        let mut body = request(&json!(0), &[], &[], &[]).to_string();
        body = body.replace(&format!("\"{part}\":[]"), &format!("\"{part}\":[{long}]"));
        let closed: Closed<'_> = serde_json::from_str(&body).expect("a request");
        let read = [&closed.runs, &closed.events, &closed.settings].map(Vec::len);
        assert_eq!(read.iter().sum::<usize>(), FACTS + 1, "{part}");
        let refused = Batch::read(body.as_bytes(), now()).err();
        assert_eq!(refused, Some(ErrorCode::TooLarge), "{part}");
    }
}

#[tokio::test(start_paused = true)]
async fn one_request_of_a_person_at_a_time() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let other = person(&app, "Bob", Role::User).await;
    let body = |user: i64| {
        let mut body = request(&json!(0), &[], &[], &[]);
        body["user"] = json!(user);
        body
    };
    let read = Arc::new(AtomicBool::new(false));
    let ask_first = || {
        let read = Arc::clone(&read);
        let text = Full::from(body(1).to_string()).map_frame(move |frame| {
            read.store(true, Ordering::Relaxed);
            frame
        });
        let request = Request::post("/api/sync")
            .header(header::COOKIE, &cookie)
            .header(header::CONTENT_TYPE, "application/json");
        send(&app, request.body(Body::new(text)).expect("valid request"))
    };
    let turn = app.turns.sync(1).acquire_owned().await;
    let (status, _, reply) = ask_first().await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(reply["wait"], 2);
    // A hundred of them must not take the room of a hundred bodies.
    assert!(!read.load(Ordering::Relaxed));
    synced(&app, &other, body(2)).await;
    drop(turn);
    assert_eq!(ask_first().await.0, StatusCode::OK);
    assert!(read.load(Ordering::Relaxed));
}

/// A phone that has lost its network in the middle of a sync.
#[tokio::test]
async fn a_sync_on_its_way_does_not_hold_an_official_test() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let body = Body::from_stream(futures_util::stream::pending::<Result<Bytes, fmt::Error>>());
    let stalled = Request::post("/api/sync")
        .header(header::COOKIE, &cookie)
        .header(header::CONTENT_TYPE, "application/json")
        .body(body);
    let wanted = json!({"language": "it", "layout": "it-linux"});
    let exam = async {
        while app.turns.sync(1).available_permits() > 0 {
            tokio::task::yield_now().await;
        }
        ask(&app, Method::POST, "/api/exams", &cookie, Some(wanted)).await
    };
    tokio::select! {
        _ = send(&app, stalled.expect("a request")) => panic!("the body never arrives"),
        (status, ..) = exam => assert_eq!(status, StatusCode::OK),
    }
}

#[tokio::test]
async fn nobody_fills_the_disk() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let then = now() - DAY;
    let (known, new) = (run_at(&mut dice, then), run_at(&mut dice, then));
    let note = event_at(&mut dice, then, "note", &json!({}));
    let setting = json!({"key": "ball", "value": "plain", "at": 1});
    synced(&app, &cookie, request(&json!(0), &[&known], &[], &[])).await;
    let fill = |bytes: i64| {
        app.db
            .write(move |change| change.execute("UPDATE user SET bytes = bytes + ?1", [bytes]))
    };
    fill(ROOM).await.expect("a change");
    let facts = request(&json!(0), &[&known, &new], &[&note], &[&setting]);
    let reply = synced(&app, &cookie, facts.clone()).await;
    assert_eq!(reply["refused"], json!([note["id"], new["id"], "ball"]));
    assert_eq!(reply["runs"].as_array().map(Vec::len), Some(1));

    // Erasing makes room, up to a point.
    let erase = |dice: &mut Dice| event_at(dice, now(), "erase", &json!({"before": then}));
    let one = erase(&mut dice);
    let reply = synced(&app, &cookie, request(&json!(0), &[], &[&one], &[])).await;
    assert_eq!(reply["refused"], json!([]));
    fill(MARGIN).await.expect("a change");
    let another = erase(&mut dice);
    let both = request(&json!(0), &[], &[&one, &another], &[]);
    let reply = synced(&app, &cookie, both).await;
    assert_eq!(reply["refused"], json!([another["id"]]));
    fill(-ROOM - MARGIN).await.expect("a change");
    let reply = synced(&app, &cookie, facts).await;
    assert_eq!(reply["refused"], json!([]));
}

/// Nobody else can write until a request is done: it must not read everything for each event.
#[tokio::test]
async fn many_events_cost_little_after_a_long_life() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let run = run_at(&mut dice, now() - DAY);
    synced(&app, &cookie, request(&json!(0), &[&run], &[], &[])).await;
    let name = json!({"id": dice.id(0), "title": "Diario", "author": ""});
    let gone = json!({"id": dice.id(0)});
    let mut took = async |kind: &str, data: Value| {
        // The best of three: a busy computer makes one of them slow, not all.
        let mut least = Duration::MAX;
        for _ in 0..3 {
            let events: Vec<_> = (0..300)
                .map(|_| event_at(&mut dice, now(), kind, &data))
                .collect();
            let events: Vec<_> = events.iter().collect();
            let start = Instant::now();
            synced(&app, &cookie, request(&json!(0), &[], &events, &[])).await;
            least = least.min(start.elapsed());
        }
        least
    };
    app.db
        .write(|change| {
            change.execute_batch(
                "WITH many(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM many WHERE n < 10000)
                 INSERT INTO run (user, id, seq, at, day, place, language, layout, body, keys)
                 SELECT user, 'run ' || n, n, at, day, place, language, layout, body, keys
                 FROM run, many;
                 WITH many(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM many WHERE n < 10000)
                 INSERT INTO event (user, id, seq, at, day, kind, data)
                 SELECT 1, 'event ' || n, n, 1, '1970-01-01', 'drop', '{\"id\": \"' || n || '\"}'
                 FROM many;",
            )
        })
        .await
        .expect("a long life");
    for (kind, data) in [
        ("erase", json!({"before": 1})),
        ("reset", json!({"before": 1})),
        ("drop", gone),
        ("text", name),
    ] {
        // Only kept: nothing has to be looked for.
        let least = took("note", json!({})).await;
        let long = took(kind, data).await;
        // Without the index, or with every limit applied, it was a hundred times and more.
        assert!(long < least * 25, "{kind}: {long:?} instead of {least:?}");
    }
}

/// Eight megabytes of zeros in a list would take two hundred, once opened.
#[test]
fn a_fact_without_an_end_is_not_opened() {
    let fact = event_at(&mut Dice(1), now(), "note", &json!({})).to_string();
    let long = |spaces: usize| fact.replacen('{', &format!("{{{}", " ".repeat(spaces)), 1);
    for (spaces, refused) in [(1000, 0), (LONGEST_EVENT, 1)] {
        let mut body = request(&json!(0), &[], &[], &[]).to_string();
        body = body.replace("\"events\":[]", &format!("\"events\":[{}]", long(spaces)));
        let batch = Batch::read(body.as_bytes(), now()).expect("a request");
        assert_eq!(batch.refused.len(), refused, "{spaces}");
        assert_eq!(batch.request.events.len(), 1 - refused, "{spaces}");
    }
}

/// Three kilobytes can become two megabytes: a thousand of them would be twenty seconds of work.
#[test]
fn key_logs_that_grow_without_an_end_are_not_opened() {
    let mut dice = Dice(1);
    let honest = run_at(&mut dice, now());
    let mut bomb = honest.clone();
    let spaces = " ".repeat(2_000_000);
    bomb["keys"] = STANDARD
        .encode(compress_to_vec(spaces.as_bytes(), 6))
        .into();
    let mut runs = vec![&honest];
    runs.extend(std::iter::repeat_n(&bomb, 20));
    runs.push(&honest);
    let body = request(&json!(0), &runs, &[], &[]).to_string();
    let batch = Batch::read(body.as_bytes(), now()).expect("a request");
    assert_eq!((batch.request.runs.len(), batch.refused.len()), (1, 21));
}

/// The most that hands can put in one body.
#[test]
fn a_body_full_of_long_exercises_is_taken_whole() {
    let mut dice = Dice(1);
    let mut run = run_at(&mut dice, now());
    // Always the same letter, which shrinks more than any text.
    let times: Vec<_> = (0..20_000).map(|_| 90 + dice.below(180)).collect();
    let holds: Vec<_> = (0..20_000).map(|_| 60 + dice.below(60)).collect();
    run["keys"] = packed(&json!({ "k": vec!["a"; 20_000], "t": times, "h": holds })).into();
    let many = (BODY - 1000) / run.to_string().len();
    let body = request(&json!(0), &vec![&run; many], &[], &[]).to_string();
    let batch = Batch::read(body.as_bytes(), now()).expect("a request");
    assert_eq!((batch.request.runs.len(), batch.refused.len()), (many, 0));
}

/// A text can be as long as a book, and nothing else in its event can.
#[test]
fn only_a_text_makes_a_long_event() {
    let mut dice = Dice(1);
    let body: String = (0..3000).map(|_| dice.id(0)).collect();
    let text = text_at(&mut dice, now(), &body);
    assert!(text.to_string().len() > LONGEST_EVENT);
    let mut list = text.clone();
    list["data"]["body"] = json!(vec![0; LONGEST_EVENT]);
    let mut title = text.clone();
    title["data"]["title"] = "a".repeat(LONGEST_EVENT).into();
    for (event, refused) in [(&text, 0), (&list, 1), (&title, 1)] {
        let body = request(&json!(0), &[], &[event], &[]).to_string();
        let batch = Batch::read(body.as_bytes(), now()).expect("a request");
        assert_eq!(batch.refused.len(), refused);
    }
}

/// A body can be on its way for as long as it wants, one byte at a time.
#[tokio::test]
async fn a_session_closed_meanwhile_stores_and_reads_nothing() {
    for close in ["DELETE FROM session", "UPDATE user SET suspended = 1"] {
        let (app, _folder) = app();
        let cookie = person(&app, "Ada", Role::User).await;
        let mut headers = HeaderMap::new();
        headers.insert(header::COOKIE, cookie.parse().expect("a cookie"));
        let signed = crate::guard::signed(&app, &headers).await;
        let signed = signed.expect("a look").expect("somebody");
        app.db
            .write(move |change| change.execute(close, []))
            .await
            .expect("a change");
        let run = run_at(&mut Dice(3), now());
        let body = request(&json!(0), &[&run], &[], &[]).to_string();
        let late = sync(State(app.clone()), signed, Request::new(body.into()));
        let refused = late.await.expect_err("nobody is there any more");
        assert!(matches!(
            refused,
            ApiError::Refused(ErrorCode::Unauthorized)
        ));
        assert_eq!(count(&app, "SELECT count(*) FROM run").await, 0, "{close}");
    }
}

#[tokio::test]
async fn a_long_answer_is_compressed_for_whoever_can_read_it() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let runs: Vec<_> = (0..5).map(|_| run_at(&mut dice, now())).collect();
    let runs: Vec<_> = runs.iter().collect();
    let plain = synced(&app, &cookie, request(&json!(0), &runs, &[], &[])).await;
    let asked = Request::post("/api/sync")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ACCEPT_ENCODING, "gzip, deflate, br, zstd")
        .header(header::COOKIE, &cookie)
        .body(Body::from(request(&json!(0), &[], &[], &[]).to_string()))
        .expect("valid request");
    let answer = crate::router(app, Site::embedded()).oneshot(asked).await;
    let answer = answer.expect("infallible service");
    assert_eq!(answer.headers()[header::CONTENT_ENCODING], "deflate");
    let packed = answer.into_body().collect().await.expect("whole body");
    let json = decompress_to_vec_zlib_with_limit(&packed.to_bytes(), BODY).expect("zlib");
    assert_eq!(serde_json::from_slice::<Value>(&json).ok(), Some(plain));
}

#[tokio::test]
async fn a_cursor_from_the_future_starts_again() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let reply = synced(&app, &cookie, request(&json!(5), &[], &[], &[])).await;
    assert_eq!(
        (&reply["again"], &reply["cursor"]),
        (&json!(true), &json!(0))
    );
}

/// Its cursor is a place of the backup too, but what it passed over is somewhere else there.
#[tokio::test]
async fn a_backup_between_two_pages_starts_again() {
    let (app, folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let setting = |key: &str, at: i64| json!({"key": key, "value": at, "at": at});
    let (theme, size) = (setting("theme", 1000), setting("size", 1000));
    synced(&app, &cookie, request(&json!(0), &[], &[], &[&theme])).await;
    let half = synced(&app, &cookie, request(&json!(0), &[], &[], &[&size])).await;
    let saved = backup(&folder, &app).await;

    let changed = setting("theme", 2000);
    let whole = synced(&app, &cookie, request(&json!(0), &[], &[], &[&changed])).await;
    assert_eq!(whole["latest"], whole["cursor"]);
    let between = |latest: &Value| {
        let mut body = request(&half["cursor"], &[], &[], &[]);
        body["latest"] = latest.clone();
        body
    };
    let reply = synced(&app, &cookie, between(&whole["latest"])).await;
    assert_eq!(
        (&reply["again"], &reply["settings"]),
        (&json!(false), &json!([changed]))
    );

    let (app, _folder) = restore(&saved);
    let reply = synced(&app, &cookie, between(&whole["latest"])).await;
    assert_eq!(reply["again"], true);
    let reply = synced(&app, &cookie, between(&half["latest"])).await;
    assert_eq!(reply["again"], false);
}

#[tokio::test]
async fn an_old_setting_brings_back_the_winner() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let new = json!({"key": "theme", "value": "dark", "at": 2000});
    let old = json!({"key": "theme", "value": "light", "at": 1000});
    let first = synced(&app, &cookie, request(&json!(0), &[], &[], &[&new])).await;
    let second = synced(&app, &cookie, request(&first["cursor"], &[], &[], &[&old])).await;
    assert_eq!(second["settings"], json!([new]));
}

#[tokio::test]
async fn there_is_an_end_to_new_settings() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let settings: Vec<_> = (0..501)
        .map(|n| json!({"key": format!("s{n}"), "value": 1, "at": 1}))
        .collect();
    let settings: Vec<_> = settings.iter().collect();
    let reply = synced(&app, &cookie, request(&json!(0), &[], &[], &settings)).await;
    assert_eq!(reply["refused"], json!(["s500"]));
    let change = json!({"key": "s1", "value": 2, "at": 2});
    let reply = synced(
        &app,
        &cookie,
        request(&reply["cursor"], &[], &[], &[&change]),
    )
    .await;
    assert_eq!(reply["refused"], json!([]));
    let value = "SELECT CAST(value AS INTEGER) FROM setting WHERE key = 's1'";
    assert_eq!(count(&app, value).await, 2);
}

/// Whether the text is anywhere in the files of the database.
fn on_disk(folder: &tempfile::TempDir, text: &[u8]) -> bool {
    ["battuta.db", "battuta.db-wal"].into_iter().any(|file| {
        let bytes = fs::read(folder.path().join(file)).unwrap_or_default();
        bytes.windows(text.len()).any(|window| window == text)
    })
}

#[tokio::test(flavor = "multi_thread")]
async fn what_is_erased_leaves_the_disk() {
    let (app, folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let then = now() - DAY;
    // Long enough to fill pages of its own, and too random to be compressed.
    let secret: Vec<_> = (0..3000).map(|_| dice.id(0)).collect();
    let mut run = run_at(&mut dice, then);
    run["lines"] = json!(["a line that only this run has"]);
    run["keys"] = json!(packed(
        &json!({"k": secret, "t": vec![1; 3000], "h": vec![0; 3000]})
    ));
    let log = STANDARD
        .decode(run["keys"].as_str().expect("keys"))
        .expect("Base64");
    let parts: Vec<_> = log.chunks(24).step_by(100).collect();
    let left = || parts.iter().filter(|part| on_disk(&folder, part)).count();
    let line = b"a line that only this run has";
    synced(&app, &cookie, request(&json!(0), &[&run], &[], &[])).await;
    // One or two may be broken over the end of a page.
    assert!(left() + 3 > parts.len() && parts.len() > 10 && on_disk(&folder, line));

    // Somebody is reading: the answer waits until the old pages can go.
    let (finish, end) = std::sync::mpsc::channel::<()>();
    let (begun, started) = std::sync::mpsc::channel::<()>();
    let db = app.db.clone();
    let reader = tokio::spawn(async move {
        db.read(move |connection| {
            let mut statement = connection.prepare("SELECT id FROM run")?;
            let _rows = statement.query([])?.next()?.is_some();
            let _ = begun.send(());
            Ok(end.recv().is_ok())
        })
        .await
    });
    started.recv().expect("a reader");
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
        finish.send(())
    });
    let erase = event_at(&mut dice, now(), "erase", &json!({"before": then + 1}));
    synced(&app, &cookie, request(&json!(0), &[], &[&erase], &[])).await;
    reader.await.expect("no panic").expect("a finished query");
    assert_eq!(left(), 0);
    assert!(on_disk(&folder, line));

    let reset = event_at(&mut dice, now(), "reset", &json!({"before": then + 1}));
    let reply = synced(&app, &cookie, request(&json!(0), &[&run], &[&reset], &[])).await;
    assert_eq!(
        (&reply["runs"], &reply["refused"]),
        (&json!([]), &json!([]))
    );
    assert!(!on_disk(&folder, line));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_text_stays_until_it_is_dropped() {
    let (app, folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    // Too random to be compressed.
    let body: String = (0..500).map(|_| dice.id(0)).collect();
    let text = text_at(&mut dice, now(), &body);
    let packed = STANDARD
        .decode(text["data"]["body"].as_str().expect("a body"))
        .expect("Base64");
    let part = &packed[2000..2024];
    let reply = synced(&app, &cookie, request(&json!(0), &[], &[&text], &[])).await;
    assert_eq!(reply["events"], json!([text]));
    assert!(on_disk(&folder, part));

    // Another browser gets it as it was, and its new name.
    let name = json!({"id": text["id"], "title": "Diario", "author": ""});
    let name = event_at(&mut dice, now(), "text", &name);
    let reply = synced(&app, &cookie, request(&json!(0), &[], &[&name], &[])).await;
    assert_eq!(reply["events"], json!([text, name]));
    let cursor = reply["cursor"].clone();

    let drop = event_at(&mut dice, now(), "drop", &json!({"id": text["id"]}));
    let reply = synced(&app, &cookie, request(&json!(0), &[], &[&drop], &[])).await;
    assert_eq!(reply["events"], json!([drop]));
    assert!(!on_disk(&folder, part));

    // Who had got as far as the text goes on from there, and cannot bring it back.
    let reply = synced(&app, &cookie, request(&cursor, &[], &[&text, &name], &[])).await;
    assert_eq!(
        (&reply["again"], &reply["events"], &reply["refused"]),
        (&json!(false), &json!([drop]), &json!([]))
    );
    assert_eq!(count(&app, "SELECT count(*) FROM text").await, 0);
}

/// Whoever types a text writes its words again. The runs stay, without them.
#[tokio::test(flavor = "multi_thread")]
async fn the_words_of_a_dropped_text_leave_its_runs() {
    let (app, folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let text = text_at(&mut dice, now(), "Una riga.");
    let place = format!("text:{}.0.0", text["id"].as_str().expect("an id"));
    let mut typed = |place: &str| {
        let mut run = run_at(&mut dice, now());
        run["place"] = json!(place);
        run["lines"] = json!(["words of nobody else"]);
        run
    };
    let (before, late, other) = (typed(&place), typed(&place), typed("test:60s"));
    let line = b"words of nobody else";
    synced(&app, &cookie, request(&json!(0), &[&before], &[&text], &[])).await;
    assert!(on_disk(&folder, line));
    let drop = event_at(&mut dice, now(), "drop", &json!({"id": text["id"]}));
    synced(&app, &cookie, request(&json!(0), &[], &[&drop], &[])).await;
    assert!(!on_disk(&folder, line));
    // From a device that did not know yet.
    synced(&app, &cookie, request(&json!(0), &[&late], &[], &[])).await;
    assert!(!on_disk(&folder, line));
    synced(&app, &cookie, request(&json!(0), &[&other], &[], &[])).await;
    let empty = "SELECT count(*) FROM run WHERE keys IS NULL AND body ->> '$.lines' = '[]'";
    assert_eq!(count(&app, empty).await, 2);
    drifted(&app, 1).await;
    assert_eq!(count(&app, "SELECT count(*) FROM run").await, 3);
}

/// A device that knew neither the drop nor the reset types that text again.
#[tokio::test]
async fn a_drop_outlives_a_reset() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let text = text_at(&mut dice, now() - HOUR, "Una riga.");
    let drop = event_at(&mut dice, now() - HOUR, "drop", &json!({"id": text["id"]}));
    let reset = event_at(&mut dice, now(), "reset", &json!({"before": now()}));
    let mut late = run_at(&mut dice, now() + HOUR);
    late["place"] = json!(format!("text:{}.0.0", text["id"].as_str().expect("an id")));

    synced(&app, &cookie, request(&json!(0), &[], &[&text], &[])).await;
    synced(&app, &cookie, request(&json!(0), &[], &[&reset], &[])).await;
    let reply = synced(&app, &cookie, request(&json!(0), &[&late], &[&drop], &[])).await;
    assert_eq!(reply["events"], json!([reset, drop]));
    assert_eq!(reply["runs"][0]["lines"], json!([]));
    drifted(&app, 1).await;
}

#[tokio::test]
async fn there_is_an_end_to_new_texts() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let mut dice = Dice(1);
    let texts: Vec<_> = (0..21)
        .map(|_| text_at(&mut dice, now(), "Una riga."))
        .collect();
    let all: Vec<_> = texts.iter().collect();
    let reply = synced(&app, &cookie, request(&json!(0), &[], &all, &[])).await;
    assert_eq!(reply["refused"], json!([texts[20]["id"]]));
    let drop = event_at(&mut dice, now(), "drop", &json!({"id": texts[0]["id"]}));
    let facts = [&drop, &texts[20], &texts[1]];
    let reply = synced(&app, &cookie, request(&json!(0), &[], &facts, &[])).await;
    assert_eq!(reply["refused"], json!([]));
    assert_eq!(count(&app, "SELECT count(*) FROM text").await, 20);
}

/// A challenge has the times of its maker, as the key log does. It may be made days after its text
/// was typed: that is the time that counts.
#[tokio::test]
async fn erasing_the_timings_takes_the_ghost_too() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    person(&app, "Bob", Role::User).await;
    app.db
        .write(|change| {
            change.execute_batch(
                "INSERT INTO duel VALUES
                     ('mine', 100, 'it', 1, 2, '[]', '[7]', 200, 210, 1),
                     ('later', 100, 'it', 1, NULL, '[]', '[7]', 200, NULL, 60),
                     ('theirs', 1, 'it', 2, 1, '[]', '[7]', 200, NULL, 1);",
            )
        })
        .await
        .expect("duels");
    let erase = event_at(&mut Dice(1), now(), "erase", &json!({"before": 50}));
    synced(&app, &cookie, request(&json!(0), &[], &[&erase], &[])).await;
    let empty = "SELECT count(*) FROM duel WHERE ghost = '[]' AND code = 'mine' AND speed = 200";
    assert_eq!(count(&app, empty).await, 1);
    let whole = "SELECT count(*) FROM duel WHERE ghost = '[7]'";
    assert_eq!(count(&app, whole).await, 2);
}

#[tokio::test]
async fn a_reset_takes_exams_and_duels_too() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    person(&app, "Bob", Role::User).await;
    app.db
        .write(|change| {
            change.execute_batch(
                "INSERT INTO exam VALUES
                     ('open', 1, 'it', 'us', 0, '[]', 1, 2, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
                     ('later', 1, 'it', 'us', 0, '[]', 100, 200, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
                     ('theirs', 2, 'it', 'us', 0, '[]', 1, 2, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
                 INSERT INTO duel VALUES
                     ('mine', 100, 'it', 1, NULL, '[]', '[]', 200, NULL, 1),
                     ('against', 1, 'it', 2, 1, '[]', '[]', 200, 210, 1),
                     ('theirs', 1, 'it', 2, NULL, '[]', '[]', 200, NULL, 1);",
            )
        })
        .await
        .expect("exams and duels");
    let reset = event_at(&mut Dice(1), now(), "reset", &json!({"before": 50}));
    synced(&app, &cookie, request(&json!(0), &[], &[&reset], &[])).await;
    assert_eq!(
        count(
            &app,
            "SELECT count(*) FROM exam WHERE id IN ('later', 'theirs')"
        )
        .await,
        2
    );
    assert_eq!(count(&app, "SELECT count(*) FROM exam").await, 2);
    assert_eq!(
        count(&app, "SELECT count(*) FROM duel WHERE code = 'theirs'").await,
        1
    );
    assert_eq!(count(&app, "SELECT count(*) FROM duel").await, 1);
}

/// A page must cost what it holds, not what the person has.
#[tokio::test]
async fn a_page_reads_only_what_it_gives() {
    let (app, _folder) = app();
    let plan = app
        .db
        .read(|connection| {
            connection
                .prepare(&format!("EXPLAIN QUERY PLAN {AFTER}"))?
                .query_map([1, 1], |row| row.get("detail"))?
                .collect::<rusqlite::Result<Vec<String>>>()
        })
        .await
        .expect("a plan");
    for index in ["run_seq", "event_seq", "setting_seq", "exam_seq"] {
        let search = format!("INDEX {index} (user=? AND seq>?)");
        assert!(plan.iter().any(|step| step.contains(&search)), "{plan:?}");
    }
    let whole = |step: &String| step.contains("SCAN") || step.contains("TEMP B-TREE");
    assert!(!plan.iter().any(whole), "{plan:?}");
}

#[tokio::test]
async fn the_export_has_everything_of_one_person() {
    let (app, _folder) = app();
    let cookie = person(&app, "Ada", Role::User).await;
    let other = person(&app, "Bob", Role::User).await;
    let mut dice = Dice(1);
    // More than one piece.
    let runs: Vec<_> = (0..7)
        .map(|step| run_at(&mut dice, now() - step * HOUR))
        .collect();
    let buy = event_at(
        &mut dice,
        now(),
        "buy",
        &json!({"item": "ball", "price": 100}),
    );
    let theme = json!({"key": "theme", "value": "dark", "at": 1000});
    let runs: Vec<_> = runs.iter().collect();
    let mut texts = [
        text_at(&mut dice, now(), "Prima “riga”.\nSeconda."),
        text_at(&mut dice, now(), "Un altro testo."),
    ];
    let events = [&buy, &texts[0], &texts[1]];
    synced(&app, &cookie, request(&json!(0), &runs, &events, &[&theme])).await;
    app.db
        .write(|change| {
            change.execute(
                "INSERT INTO password VALUES (1, 'a hash', 2, 1, 'Olga')",
                [],
            )
        })
        .await
        .expect("a password");
    let (status, headers, file) = ask(&app, Method::GET, "/api/export", &cookie, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        headers[header::CONTENT_DISPOSITION],
        format!("attachment; filename=\"battuta-{}.json\"", Day::of(now())).as_str()
    );
    assert_eq!(
        (&file["app"], &file["format"]),
        (&json!("battuta"), &json!(1))
    );
    assert_eq!(
        (&file["person"]["name"], &file["person"]["runs"]),
        (&json!("Ada"), &json!(7))
    );
    let password = json!({"changed_at": 2, "given_at": 1, "given_by": "Olga"});
    assert_eq!(file["person"]["password"], password);
    assert_eq!(file["sessions"].as_array().map(Vec::len), Some(1));
    let mut bodies = json!([
        {"id": texts[0]["id"], "text": "Prima “riga”.\nSeconda."},
        {"id": texts[1]["id"], "text": "Un altro testo."},
    ]);
    for text in &mut texts {
        text["data"].as_object_mut().expect("data").remove("body");
    }
    let [one, other_one] = texts;
    let mut events = json!([buy, one, other_one]);
    for list in [&mut events, &mut bodies] {
        let list = list.as_array_mut().expect("a list");
        list.sort_by_key(|row| row["id"].as_str().map(str::to_owned));
    }
    assert_eq!(
        (&file["events"], &file["settings"], &file["texts"]),
        (&events, &json!([theme]), &bodies)
    );
    let exported = file["runs"].as_array().expect("runs");
    assert_eq!(exported.len(), 7);
    // From the oldest.
    for (mine, sent) in exported.iter().zip(runs.iter().rev()) {
        assert_eq!(mine["keys"]["k"], json!(["f", "\u{8}", "a"]));
        for field in [
            "id", "at", "day", "place", "language", "layout", "lines", "glue", "manner", "score",
            "grain",
        ] {
            assert_eq!(mine[field], sent[field]);
        }
    }

    // Nothing to give is still a good file.
    let (_, _, file) = ask(&app, Method::GET, "/api/export", &other, None).await;
    for list in ["runs", "duels", "texts"] {
        assert_eq!(file[list], json!([]));
    }
}
