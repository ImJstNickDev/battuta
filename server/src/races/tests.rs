//! Challenges and races as browsers live them: races with real connections.

use std::{future::IntoFuture as _, sync::Arc, time::Duration};

use axum::http::{Method, StatusCode, header};
use futures_util::{SinkExt as _, Stream, StreamExt as _, future::join};
use serde_json::{Value, json};
use tokio::{
    net::{TcpListener, TcpStream},
    time::{sleep, timeout},
};
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async,
    tungstenite::{Error, Message, client::IntoClientRequest as _},
};

use super::{Races, judge::tests::run, room::Times};
use crate::{
    app::{App, now},
    content::LINE,
    static_files::Site,
    testing::{NEVER, ask, person, until},
    wire::{RaceSend, RaceState, RaceTell, Role, RunRecord, Runner},
};

const QUICK: Times = Times {
    // More than the judge lets through in one burst, or a cheat would have typed well.
    letters: 34,
    count: Duration::from_millis(100),
    often: Duration::from_millis(100),
    back: Duration::from_millis(400),
    empty: Duration::from_millis(400),
    // Longer than any busy computer needs.
    late: Duration::from_secs(30),
    race: Duration::from_secs(60),
    // Whoever sleeps in a test does not read, and cannot answer.
    ping: Duration::from_secs(20),
};

/// Milliseconds for each letter: as fast as a hand can go on for a whole text, however long it is.
const FAST: f64 = 41.0;

/// A server that listens, with the cookies of some people.
struct Hall {
    app: App,
    address: String,
    cookies: Vec<String>,
    _folder: tempfile::TempDir,
}

impl Hall {
    async fn open(people: usize, times: Times) -> Self {
        let (mut app, folder) = crate::testing::app();
        app.races = Arc::new(Races::new(times));
        let mut cookies = Vec::new();
        for index in 0..people {
            cookies.push(person(&app, &format!("Ada {index}"), Role::User).await);
        }
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("a port");
        let address = format!("ws://{}", listener.local_addr().expect("an address"));
        let router = crate::router(app.clone(), Site::embedded());
        tokio::spawn(axum::serve(listener, router).into_future());
        Self {
            app,
            address,
            cookies,
            _folder: folder,
        }
    }

    async fn make(&self, who: usize) -> String {
        let (status, _, body) = self.ask_to_make(who).await;
        assert_eq!(status, StatusCode::OK, "{body}");
        body["code"].as_str().expect("a code").to_owned()
    }

    async fn ask_to_make(&self, who: usize) -> (StatusCode, axum::http::HeaderMap, Value) {
        let language = json!({ "language": "it" });
        ask(
            &self.app,
            Method::POST,
            "/api/races",
            &self.cookies[who],
            Some(language),
        )
        .await
    }

    async fn knock(&self, code: &str, cookie: &str, origin: &str) -> Result<Player, Error> {
        let mut request = format!("{}/api/races/{code}", self.address).into_client_request()?;
        let headers = request.headers_mut();
        headers.insert(header::COOKIE, cookie.parse().expect("a cookie"));
        headers.insert(header::ORIGIN, origin.parse().expect("an origin"));
        let (socket, _) = connect_async(request).await?;
        Ok(Player { socket })
    }

    async fn enter(&self, who: usize, code: &str) -> Player {
        self.knock(code, &self.cookies[who], "http://localhost:8420")
            .await
            .expect("an open door")
    }

    /// A room with the first people in it, the first one as its host.
    async fn room(&self, people: usize) -> (String, Vec<Player>) {
        let code = self.make(0).await;
        let mut players = Vec::new();
        for who in 0..people {
            let mut player = self.enter(who, &code).await;
            player.room(RaceState::Waiting).await;
            players.push(player);
        }
        (code, players)
    }
}

/// One browser in a race.
struct Player {
    socket: WebSocketStream<MaybeTlsStream<TcpStream>>,
}

/// What `RaceTell::Room` says.
#[derive(Debug)]
struct Seen {
    me: u32,
    host: u32,
    language: String,
    lines: Vec<String>,
    runners: Vec<Runner>,
}

impl Player {
    async fn next(&mut self) -> Message {
        timeout(NEVER, self.socket.next())
            .await
            .expect("an answer in time")
            .expect("an open connection")
            .expect("a good message")
    }

    async fn hear(&mut self) -> RaceTell {
        loop {
            match self.next().await {
                Message::Text(text) => {
                    return serde_json::from_str(&text).expect("a known message");
                }
                Message::Ping(_) => {}
                other => panic!("{other:?}"),
            }
        }
    }

    async fn room(&mut self, wanted: RaceState) -> Seen {
        self.room_where(wanted, |_| true).await
    }

    async fn room_where(&mut self, wanted: RaceState, fits: impl Fn(&Seen) -> bool) -> Seen {
        loop {
            if let RaceTell::Room {
                me,
                host,
                state,
                language,
                lines,
                runners,
            } = self.hear().await
            {
                let seen = Seen {
                    me,
                    host,
                    language,
                    lines,
                    runners,
                };
                if state == wanted && fits(&seen) {
                    return seen;
                }
            }
        }
    }

    /// Waits for the start, and gives the text.
    async fn begin(&mut self) -> Vec<String> {
        self.room(RaceState::Running).await.lines
    }

    /// Until somebody is there with a run that was good.
    async fn arrival(&mut self) -> Runner {
        loop {
            if let RaceTell::Done { runner } = self.hear().await {
                return runner;
            }
        }
    }

    /// Until somebody else has come so far.
    async fn reached(&mut self, wanted: u32) {
        loop {
            if let RaceTell::Move { at, .. } = self.hear().await
                && at == wanted
            {
                return;
            }
        }
    }

    async fn over(&mut self) -> Vec<Runner> {
        loop {
            if let RaceTell::Over { runners } = self.hear().await {
                return runners;
            }
        }
    }

    /// The number with which the server closes, whatever it says before.
    async fn end(&mut self) -> u16 {
        timeout(NEVER, end_of(&mut self.socket))
            .await
            .expect("the end in time")
    }

    async fn say(&mut self, what: &RaceSend) {
        let text = serde_json::to_string(what).expect("JSON");
        self.socket.send(Message::text(text)).await.expect("sent");
    }

    async fn start(&mut self) {
        self.say(&RaceSend::Start).await;
    }

    async fn done(&mut self, run: RunRecord) {
        self.say(&RaceSend::Done { run: Box::new(run) }).await;
    }
}

async fn end_of(mut messages: impl Stream<Item = Result<Message, Error>> + Unpin) -> u16 {
    loop {
        match messages.next().await {
            Some(Ok(Message::Close(Some(frame)))) => return frame.code.into(),
            Some(Ok(_)) => {}
            other => panic!("not closed: {other:?}"),
        }
    }
}

/// Until somebody as fast as that can have typed the text.
async fn typing(lines: &[String]) {
    let letters = u32::try_from(lines.join(" ").chars().count()).expect("a short text");
    sleep(Duration::from_secs_f64(FAST / 1000.0) * letters).await;
}

/// The whole text without mistakes, one letter every so many milliseconds.
fn good(lines: &[String], pause: f64) -> RunRecord {
    run(lines, &lines.join(" "), pause)
}

/// The same with some letters wrong, every other one at most.
fn sloppy(lines: &[String], pause: f64, wrong: usize) -> RunRecord {
    let text = lines.join(" ");
    let keys = text.chars().enumerate().map(|(index, key)| {
        if index % 2 == 1 && index / 2 < wrong {
            '#'
        } else {
            key
        }
    });
    run(lines, &keys.collect::<String>(), pause)
}

fn places(runners: &[Runner]) -> Vec<Option<u32>> {
    runners.iter().map(|runner| runner.place).collect()
}

#[tokio::test]
async fn a_race_from_the_room_to_the_next_one() {
    let hall = Hall::open(3, QUICK).await;
    let (_, mut players) = hall.room(3).await;
    let [ada, bea, eva] = players.as_mut_slice() else {
        unreachable!()
    };
    let seen = ada
        .room_where(RaceState::Waiting, |seen| seen.runners.len() == 3)
        .await;
    assert_eq!(seen.me, seen.host);
    assert_eq!(seen.language, "it");
    assert!(
        seen.lines.is_empty(),
        "the text is a secret until the start"
    );
    assert_eq!(seen.runners[1].person.name, "Ada 1");

    // Only the host starts, and everybody hears the same.
    bea.start().await;
    ada.start().await;
    let mut texts = Vec::new();
    for player in [&mut *ada, &mut *bea, &mut *eva] {
        texts.push(player.room(RaceState::Counting).await.lines);
        assert_eq!(player.hear().await, RaceTell::Count { wait: 100 });
        assert_eq!(player.begin().await, texts[0]);
    }
    let text = &texts[0];
    let letters = text.join(" ").chars().count();
    assert!((33..=110).contains(&letters));

    // Positions reach the others, and never go past the end.
    bea.say(&RaceSend::Move { at: 5 }).await;
    ada.reached(5).await;
    bea.say(&RaceSend::Move { at: 9999 }).await;
    ada.reached(u32::try_from(letters).expect("few letters"))
        .await;

    // Eva arrives first, but she has left many mistakes behind.
    typing(text).await;
    eva.done(sloppy(text, FAST, 40)).await;
    assert_eq!(ada.arrival().await.place, Some(1));
    bea.done(good(text, FAST)).await;
    ada.arrival().await;
    ada.done(sloppy(text, FAST, 1)).await;
    let runners = eva.over().await;
    assert_eq!(places(&runners), [Some(2), Some(1), Some(3)]);
    assert_eq!(runners[1].accuracy, Some(100));
    assert!(runners[2].accuracy < runners[0].accuracy);
    assert!(runners[0].speed < runners[1].speed && runners[2].speed < runners[0].speed);

    ada.start().await;
    let seen = bea.room(RaceState::Counting).await;
    assert_ne!(&seen.lines, text);
    assert_eq!(places(&seen.runners), [None; 3]);
}

#[tokio::test]
async fn two_races_at_once_do_not_meet() {
    let hall = Hall::open(4, QUICK).await;
    let one = hall.make(0).await;
    let other = hall.make(2).await;
    let mut pairs = Vec::new();
    for (code, who) in [(&one, 0), (&other, 2)] {
        let mut first = hall.enter(who, code).await;
        let mut second = hall.enter(who + 1, code).await;
        second.room(RaceState::Waiting).await;
        first.start().await;
        pairs.push((first, second));
    }
    let mut texts = Vec::new();
    for (first, second) in &mut pairs {
        texts.push(first.begin().await);
        second.begin().await;
    }
    assert_ne!(texts[0], texts[1]);
    typing(&texts[0]).await;
    typing(&texts[1]).await;
    pairs[0].0.done(good(&texts[0], FAST)).await;
    pairs[0].1.done(good(&texts[0], FAST)).await;
    assert_eq!(pairs[0].1.over().await.len(), 2);
    pairs[1].0.done(good(&texts[1], FAST)).await;
    // The text of the other room is not good here.
    pairs[1].1.done(good(&texts[0], FAST)).await;
    assert_eq!(places(&pairs[1].0.over().await), [Some(1), None]);
}

#[tokio::test]
async fn whoever_comes_late_waits_for_the_next_race() {
    let slow = Times {
        count: Duration::from_secs(2),
        ..QUICK
    };
    let hall = Hall::open(4, slow).await;
    let (code, mut players) = hall.room(2).await;
    players[0].start().await;
    players[0].room(RaceState::Counting).await;
    // While it counts there is still time.
    let mut third = hall.enter(2, &code).await;
    let seen = third.room(RaceState::Counting).await;
    assert_eq!(seen.runners.len(), 3);
    assert!(seen.lines.join(" ").len() >= 19);
    assert!(matches!(third.hear().await, RaceTell::Count { wait } if wait <= 2000));
    let text = third.begin().await;

    let mut fourth = hall.enter(3, &code).await;
    let seen = fourth.room(RaceState::Running).await;
    assert_eq!(seen.runners.len(), 3);
    assert!(seen.runners.iter().all(|runner| runner.id != seen.me));
    typing(&text).await;
    fourth.done(good(&text, FAST)).await;
    for player in players.iter_mut().chain([&mut third]) {
        player.done(good(&text, FAST)).await;
    }
    assert_eq!(fourth.over().await.len(), 3);
    players[0].start().await;
    assert_eq!(fourth.room(RaceState::Counting).await.runners.len(), 4);
}

#[tokio::test]
async fn whoever_loses_the_connection_comes_back() {
    let patient = Times {
        back: Duration::from_secs(2),
        ..QUICK
    };
    let hall = Hall::open(3, patient).await;
    let (code, mut players) = hall.room(3).await;
    players[0].start().await;
    let text = players[1].begin().await;
    players[1].say(&RaceSend::Move { at: 12 }).await;
    players[0].reached(12).await;
    // No goodbye: the cable was pulled out.
    drop(players.remove(1));
    let there = |here: bool| move |seen: &Seen| seen.runners[1].here == here;
    players[0]
        .room_where(RaceState::Running, there(false))
        .await;
    let mut back = hall.enter(1, &code).await;
    let seen = back.room(RaceState::Running).await;
    assert_eq!((seen.runners[1].id, seen.runners[1].at), (seen.me, 12));
    assert_eq!(seen.lines, text);
    players[0].room_where(RaceState::Running, there(true)).await;

    // The host leaves for good, and somebody never comes back: the race ends without them.
    let mut host = players.remove(0);
    host.socket.close(None).await.expect("a goodbye");
    let seen = back
        .room_where(RaceState::Running, |seen| seen.host == seen.me)
        .await;
    assert!(!seen.runners[0].here);
    drop(players);
    typing(&text).await;
    back.done(good(&text, FAST)).await;
    assert_eq!(places(&back.over().await), [None, Some(1), None]);

    // Alone, another race makes no sense: the room is open again.
    back.start().await;
    let seen = back.room(RaceState::Waiting).await;
    assert_eq!(seen.runners.len(), 1);
    drop(back);
    until(async || hall.app.races.count() == 0).await;
    assert_eq!(hall.enter(1, &code).await.end().await, 4004);
}

#[tokio::test]
async fn cheats_get_no_place() {
    let hall = Hall::open(8, QUICK).await;
    let (_, mut players) = hall.room(8).await;
    players[0].start().await;
    let text = players[0].begin().await;
    for player in &mut players[1..] {
        player.begin().await;
        player.say(&RaceSend::Move { at: 9999 }).await;
    }
    typing(&text).await;
    // Typed before the text was there.
    players[1].done(good(&text, 2000.0)).await;
    // Not to the end.
    let part = text.join(" ").chars().take(12).collect::<String>();
    players[2].done(run(&text, &part, FAST)).await;
    // Without what was pressed.
    let empty = RunRecord {
        keys: None,
        ..good(&text, FAST)
    };
    players[3].done(empty).await;
    // Faster than any hand, and with a number that the keys do not give.
    players[5].done(good(&text, 1.0)).await;
    let mut lie = sloppy(&text, FAST, 10);
    lie.score["right"] = json!(999);
    players[6].done(lie).await;
    // In a manner where a mistake asks for no Backspace.
    let easy = RunRecord {
        manner: "stop".into(),
        ..good(&text, FAST)
    };
    players[7].done(easy).await;
    // A second try does not count.
    players[1].done(good(&text, FAST)).await;
    players[4].done(sloppy(&text, FAST, 10)).await;
    players[0].done(good(&text, FAST)).await;
    let runners = players[0].over().await;
    assert_eq!(
        places(&runners),
        [Some(1), None, None, None, Some(2), None, None, None]
    );
    assert_eq!(runners[3].speed, None);
}

#[tokio::test]
async fn the_door_lets_in_eight_people_who_are_signed_in() {
    let hall = Hall::open(10, QUICK).await;
    let (code, mut players) = hall.room(8).await;
    assert_eq!(hall.enter(8, &code).await.end().await, 4009);
    assert_eq!(hall.enter(8, "zzzzz").await.end().await, 4004);
    // The same person again takes the place of the window before.
    let mut again = hall.enter(7, &code.to_uppercase()).await;
    assert_eq!(players[7].end().await, 4010);
    again.room(RaceState::Waiting).await;
    players[2].socket.close(None).await.expect("a goodbye");
    let answer = players[2].socket.by_ref().filter_map(async |one| one.ok());
    let answer: Vec<_> = timeout(NEVER, answer.collect())
        .await
        .expect("a goodbye in return");
    assert!(matches!(answer.last(), Some(Message::Close(_))));
    again
        .room_where(RaceState::Waiting, |seen| seen.runners.len() == 7)
        .await;
    hall.enter(8, &code).await.room(RaceState::Waiting).await;

    let refused = async |cookie: &str, origin: &str| match hall.knock(&code, cookie, origin).await {
        Err(Error::Http(response)) => response.status(),
        _ => panic!("the door was open"),
    };
    let ours = "http://localhost:8420";
    assert_eq!(refused("", ours).await, StatusCode::UNAUTHORIZED);
    let elsewhere = refused(&hall.cookies[9], "http://example.com").await;
    assert_eq!(elsewhere, StatusCode::FORBIDDEN);
    let path = format!("/api/races/{code}");
    let (status, _, body) = ask(&hall.app, Method::GET, &path, &hall.cookies[9], None).await;
    assert_eq!(
        (status, &body["error"]),
        (StatusCode::BAD_REQUEST, &json!("bad_request"))
    );
}

#[tokio::test]
async fn floods_and_nonsense_end_the_connection() {
    let hall = Hall::open(4, QUICK).await;
    let (_, mut players) = hall.room(4).await;
    // It reads while it writes: a server that hangs up before it has read everything can take back
    // its last words too.
    let (mut out, back) = players.remove(1).socket.split();
    let flood = async {
        while out
            .send(Message::text(r#"{"type":"move","at":1}"#))
            .await
            .is_ok()
        {
            sleep(Duration::from_millis(1)).await;
        }
    };
    let ((), end) = join(flood, timeout(NEVER, end_of(back))).await;
    assert_eq!(end, Ok(4029));
    players[1]
        .socket
        .send(Message::text("hello"))
        .await
        .expect("sent");
    assert_eq!(players[1].end().await, 4000);
    let long = format!(r#"{{"type":"start","more":"{}"}}"#, "x".repeat(100_000));
    let _ = players[2].socket.send(Message::text(long)).await;
    let gone = |seen: &Seen| seen.runners.iter().filter(|runner| runner.here).count() == 1;
    players[0].room_where(RaceState::Waiting, gone).await;
}

#[tokio::test]
async fn a_suspended_person_does_not_race_on() {
    let watchful = Times {
        ping: Duration::from_millis(100),
        ..QUICK
    };
    let hall = Hall::open(2, watchful).await;
    let (_, mut players) = hall.room(2).await;
    hall.app
        .db
        .write(|change| change.execute("UPDATE user SET suspended = 1 WHERE name = 'Ada 1'", []))
        .await
        .expect("suspended");
    assert_eq!(players[1].end().await, 4001);
    players[0]
        .room_where(RaceState::Waiting, |seen| seen.runners.len() == 1)
        .await;
}

#[tokio::test]
async fn nobody_takes_all_the_rooms() {
    let patient = Times {
        empty: Duration::from_secs(20),
        ..QUICK
    };
    let hall = Hall::open(99, patient).await;
    // Rooms where nobody came give way to the next one.
    let first = hall.make(0).await;
    let code = hall.make(0).await;
    assert!(code.len() == 5 && code != first);
    assert_eq!(hall.app.races.count(), 1);
    let mut inside = Vec::new();
    for _ in 0..3 {
        let code = hall.make(0).await;
        let mut player = hall.enter(0, &code).await;
        player.room(RaceState::Waiting).await;
        inside.push(player);
    }
    assert_eq!(hall.ask_to_make(0).await.0, StatusCode::CONFLICT);
    let unknown = json!({ "language": "xx" });
    let (status, ..) = ask(
        &hall.app,
        Method::POST,
        "/api/races",
        &hall.cookies[0],
        Some(unknown),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // With the three above they are a hundred.
    for who in 1..=97 {
        hall.make(who).await;
    }
    assert_eq!(hall.ask_to_make(98).await.0, StatusCode::CONFLICT);
}

fn text() -> Vec<String> {
    ["Il polpo ha tre cuori", "e il sangue blu, dicono."]
        .map(String::from)
        .to_vec()
}

/// A run that can be a challenge.
pub fn a_run() -> RunRecord {
    good(&text(), 200.0)
}

async fn duel(app: &App, cookie: &str, to: Option<&str>) -> (StatusCode, Value) {
    let body = json!({ "run": a_run(), "to": to });
    let (status, _, body) = ask(app, Method::POST, "/api/duels", cookie, Some(body)).await;
    (status, body)
}

/// Nobody else sees a text of one's own, nor times that were erased.
#[tokio::test]
async fn what_belongs_to_one_person_is_no_challenge() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let make = async |run: &RunRecord| {
        let body = json!({ "run": run, "to": null });
        ask(&app, Method::POST, "/api/duels", &ada, Some(body))
            .await
            .0
    };
    let mut run = good(&text(), 200.0);
    assert_eq!(make(&run).await, StatusCode::OK);
    run.place = "text:01a2ab94-1127-770f-8a87-00a59afec378.0.0".into();
    assert_eq!(make(&run).await, StatusCode::BAD_REQUEST);
    run.place = "test:60s".into();
    app.db
        .write(|change| {
            change.execute(
                "INSERT INTO event VALUES (1, 'e', 1, 1, '2026-12-25', 'erase', ?1)",
                [json!({ "before": crate::app::now() + 1 }).to_string()],
            )
        })
        .await
        .expect("an event");
    assert_eq!(make(&run).await, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_challenge_and_its_answer() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let bea = person(&app, "Bea", Role::User).await;
    let eva = person(&app, "Eva", Role::User).await;
    let (status, row) = duel(&app, &ada, Some(" bEa")).await;
    assert_eq!(status, StatusCode::OK, "{row}");
    assert_eq!((&row["mine"], &row["speeds"]), (&json!(true), &Value::Null));
    assert_eq!(row["to"]["name"], "Bea");

    let path = format!("/api/duels/{}", row["code"].as_str().expect("a code"));
    let (_, _, seen) = ask(&app, Method::GET, &path, &bea, None).await;
    assert_eq!(seen["row"]["mine"], false);
    assert_eq!(seen["lines"], json!(text()));
    let ghost: Vec<u32> = serde_json::from_value(seen["ghost"].clone()).expect("a ghost");
    assert_eq!(ghost.len(), 46);
    // How each key was pressed is nobody's business.
    assert!(ghost[..45].iter().all(|at| at % 250 == 0) && ghost.is_sorted());
    assert_eq!(
        ask(&app, Method::GET, &path, &eva, None).await.0,
        StatusCode::NOT_FOUND
    );

    let answer = async |cookie: &str, run: &RunRecord| {
        let (status, _, body) = ask(&app, Method::POST, &path, cookie, Some(json!(run))).await;
        (status, body)
    };
    let waiting = async |cookie: &str| {
        let (_, _, info) = ask(&app, Method::GET, "/api/info", cookie, None).await;
        info["me"]["duels"].clone()
    };
    assert_eq!(
        (waiting(&ada).await, waiting(&bea).await),
        (json!(0), json!(1))
    );
    let run = good(&text(), 300.0);
    assert_eq!(answer(&eva, &run).await.0, StatusCode::NOT_FOUND);
    assert_eq!(answer(&ada, &run).await.0, StatusCode::FORBIDDEN);
    let other = good(&["Un altro testo".into()], 300.0);
    assert_eq!(answer(&bea, &other).await.1["error"], "inconsistent");
    let easy = RunRecord {
        manner: "stop".into(),
        ..run.clone()
    };
    assert_eq!(answer(&bea, &easy).await.1["error"], "inconsistent");
    let (status, row) = answer(&bea, &run).await;
    assert_eq!(status, StatusCode::OK, "{row}");
    let speeds: (f64, f64) = serde_json::from_value(row["speeds"].clone()).expect("two speeds");
    assert!((speeds.0 - 46.0 * 60.0 / 9.0).abs() < 5.0 && speeds.1 < speeds.0);
    assert_eq!(waiting(&bea).await, json!(0));
    // Again, and faster: the first answer stays.
    assert_eq!(answer(&bea, &good(&text(), 100.0)).await.1, row);
    let (_, _, list) = ask(&app, Method::GET, "/api/duels", &ada, None).await;
    assert_eq!(list[0]["speeds"], row["speeds"]);
    let (_, _, list) = ask(&app, Method::GET, "/api/duels", &eva, None).await;
    assert_eq!(list, json!([]));
}

#[tokio::test]
async fn a_link_is_for_the_first_who_answers() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let (_, row) = duel(&app, &ada, None).await;
    assert_eq!(row["to"], Value::Null);
    let path = format!("/api/duels/{}", row["code"].as_str().expect("a code"));
    let run = json!(good(&text(), 300.0));
    let mut taken = 0;
    for name in ["Bea", "Eva"] {
        let cookie = person(&app, name, Role::User).await;
        if ask(&app, Method::GET, &path, &cookie, None).await.0 == StatusCode::OK {
            let answer = ask(&app, Method::POST, &path, &cookie, Some(run.clone())).await;
            assert_eq!(answer.2["to"]["name"], name);
            taken += 1;
        }
    }
    assert_eq!(taken, 1);
    assert_eq!(
        ask(&app, Method::GET, &path, "", None).await.0,
        StatusCode::UNAUTHORIZED
    );

    let two_months = 60 * 24 * 60 * 60 * 1000;
    let old = now() - two_months;
    app.db
        .write(move |change| change.execute("UPDATE duel SET at = ?1", [old]))
        .await
        .expect("an old challenge");
    assert_eq!(
        ask(&app, Method::GET, &path, &ada, None).await.0,
        StatusCode::NOT_FOUND
    );
    super::forget_old(&app.db).await.expect("forgotten");
    let left = app.db.read(|connection| {
        connection.query_row("SELECT count(*) FROM duel", [], |row| row.get::<_, u32>(0))
    });
    assert_eq!(left.await.expect("a count"), 0);
}

#[tokio::test]
async fn whoever_wants_no_challenges_is_as_unknown_as_a_wrong_name() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    person(&app, "Bea", Role::User).await;
    person(&app, "Eva", Role::User).await;
    app.db
        .write(|change| {
            change.execute("UPDATE user SET suspended = 1 WHERE name = 'Eva'", [])?;
            change.execute(
                "INSERT INTO setting (user, key, seq, at, value)
                 SELECT id, 'duels', 1, 1, 'false' FROM user WHERE name = 'Bea'",
                [],
            )
        })
        .await
        .expect("a setting");
    let nobody = duel(&app, &ada, Some("Nobody")).await;
    assert_eq!(
        nobody,
        (StatusCode::NOT_FOUND, json!({ "error": "not_found" }))
    );
    assert_eq!(duel(&app, &ada, Some("Bea")).await, nobody);
    assert_eq!(duel(&app, &ada, Some("Eva")).await, nobody);
    assert_eq!(
        duel(&app, &ada, Some("Ada")).await.0,
        StatusCode::BAD_REQUEST
    );

    person(&app, "Ugo", Role::User).await;
    for _ in 0..5 {
        assert_eq!(duel(&app, &ada, Some("Ugo")).await.0, StatusCode::OK);
    }
    assert_eq!(duel(&app, &ada, Some("Ugo")).await.0, StatusCode::CONFLICT);
}

#[tokio::test]
async fn whoever_has_no_challenges_left_cannot_ask_who_is_here() {
    // Open ones, and answered ones.
    for (count, answer) in [(50, None), (500, Some(1.0))] {
        let (app, _folder) = crate::testing::app();
        let ada = person(&app, "Ada", Role::User).await;
        person(&app, "Bea", Role::User).await;
        app.db
            .write(move |change| {
                change.execute(
                    "WITH RECURSIVE number (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM number LIMIT ?2)
                     INSERT INTO duel (code, at, language, maker, lines, ghost, speed, answer)
                     SELECT 'code' || n, ?1, 'it', (SELECT id FROM user WHERE name = 'Ada'), '[]', '[]',
                         1, ?3
                     FROM number",
                    (now(), count, answer),
                )
            })
            .await
            .expect("many challenges");
        let full = (StatusCode::CONFLICT, json!({ "error": "full" }));
        for name in ["Bea", "Nobody"] {
            assert_eq!(duel(&app, &ada, Some(name)).await, full, "{name}, {count}");
        }
    }
}

#[tokio::test]
async fn a_challenge_is_a_text_that_the_page_of_the_other_can_show() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let nowhere = RunRecord {
        language: "xx".into(),
        ..good(&text(), 200.0)
    };
    let of = |letter: &str| {
        good(
            &[format!(
                "Il polpo ha tre{letter} cuori e il sangue blu, dicono."
            )],
            200.0,
        )
    };
    let long = "o".repeat(LINE);
    let tricks = [
        "\t",
        "\u{a0}",
        &long,
        "\u{202e}",
        "\u{2066}",
        "\u{200b}",
        "e\u{301}\u{302}\u{303}",
    ];
    let broken = tricks.map(of);
    let make = async |run: &RunRecord| {
        let body = Some(json!({ "run": run, "to": null }));
        ask(&app, Method::POST, "/api/duels", &ada, body).await.0
    };
    for run in [&nowhere].into_iter().chain(&broken) {
        assert_eq!(make(run).await, StatusCode::BAD_REQUEST, "{:?}", run.lines);
    }
    assert_eq!(make(&of("è")).await, StatusCode::OK);
}

/// A few wrong names are a slip, many are somebody who wants to know who is here.
#[tokio::test]
async fn nobody_asks_name_by_name_who_is_here() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let bea = person(&app, "Bea", Role::User).await;
    for _ in 0..3 {
        assert_eq!(duel(&app, &ada, Some("Bea")).await.0, StatusCode::OK);
    }
    for name in ["Bes", "Eva", "Eve", "Ivo", "Leo"] {
        let (status, _) = duel(&app, &ada, Some(name)).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{name}");
    }
    // Also for a name that is there: the answer would tell.
    for name in ["Ugo", "Bea"] {
        let (status, _) = duel(&app, &ada, Some(name)).await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{name}");
    }
    assert_eq!(duel(&app, &ada, None).await.0, StatusCode::OK);
    assert_eq!(duel(&app, &bea, Some("Ada")).await.0, StatusCode::OK);
}

#[tokio::test]
async fn nobody_finds_a_room_by_trying_codes() {
    let hall = Hall::open(2, QUICK).await;
    let code = hall.make(0).await;
    // Rooms that are there cost nothing, however often somebody comes back.
    for _ in 0..7 {
        hall.enter(1, &code).await.room(RaceState::Waiting).await;
    }
    for _ in 0..5 {
        assert_eq!(hall.enter(1, "aaaaa").await.end().await, 4004);
    }
    assert_eq!(hall.enter(1, "aaaaa").await.end().await, 4030);
    assert_eq!(hall.enter(1, &code).await.end().await, 4030);
    hall.enter(0, &code).await.room(RaceState::Waiting).await;
}

#[tokio::test(start_paused = true)]
async fn the_runs_of_one_person_are_typed_again_one_at_a_time() {
    let (app, _folder) = crate::testing::app();
    let ada = person(&app, "Ada", Role::User).await;
    let bea = person(&app, "Bea", Role::User).await;
    // The first person has the number 1.
    let turn = app.turns.of(1).acquire_owned().await.expect("a turn");
    let waits = timeout(Duration::from_millis(300), duel(&app, &ada, None)).await;
    assert!(waits.is_err());
    assert_eq!(duel(&app, &bea, None).await.0, StatusCode::OK);
    drop(turn);
    assert_eq!(duel(&app, &ada, None).await.0, StatusCode::OK);
}
