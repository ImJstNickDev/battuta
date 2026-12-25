//! Live races over WebSocket. Every room is a task that owns its `Room`, every browser another
//! one: they only pass each other messages, so nobody waits for the slowest.

use std::{
    collections::{HashMap, HashSet},
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    },
    time::Duration,
};

use axum::{
    Json,
    extract::{
        Path, State,
        ws::{
            CloseFrame, Message, WebSocket, WebSocketUpgrade, rejection::WebSocketUpgradeRejection,
        },
    },
    response::Response,
};
use tokio::{
    sync::{mpsc, oneshot},
    task::AbortHandle,
    time::{Instant, interval_at, sleep_until, timeout},
};

use super::{
    judge::{Judged, judge_on},
    letters,
    room::{Result as Outcome, Room, Said, Times},
    text::Deck,
};
use crate::{
    app::{App, Body, lock, now},
    content,
    db::blocking,
    engine::replay::Score,
    error::Answer,
    guard::{self, Signed},
    person::person,
    wire::{ErrorCode, Person, RaceCode, RaceRequest, RaceSend, RunRecord},
};

const ROOMS: usize = 100;
/// Rooms with people inside that the same person has made.
const ROOMS_OF_ONE: usize = 3;

/// A run of such a text is a few kilobytes.
const LONGEST_MESSAGE: usize = 64 * 1024;
/// Messages that wait for a browser. Whoever is further behind does not read at all.
const LINE: usize = 64;
/// Longest time to hand over one message, or to say goodbye.
const PATIENCE: Duration = Duration::from_secs(10);
/// Messages from a browser: as many in one go, and so many a second.
const BURST: f64 = 40.0;
const RATE: f64 = 20.0;

/// Why a connection ends. Browsers do not say with which status a WebSocket was refused, only
/// this number: `docs/architecture.md` tells the page what each means.
mod end {
    pub const WRONG: u16 = 4000;
    pub const SIGNED_OUT: u16 = 4001;
    pub const GONE: u16 = 4004;
    pub const FULL: u16 = 4009;
    pub const ELSEWHERE: u16 = 4010;
    pub const TOO_MANY: u16 = 4029;
    pub const GUESSED: u16 = 4030;
}

/// The rooms that are open now. A restart closes them all.
#[derive(Default)]
pub struct Races {
    times: Times,
    rooms: Mutex<HashMap<String, Door>>,
}

/// How to reach a room from outside. The room ends with it.
struct Door {
    desk: mpsc::Sender<Heard>,
    maker: i64,
    people: Arc<AtomicUsize>,
    task: AbortHandle,
}

impl Drop for Door {
    fn drop(&mut self) {
        self.task.abort();
    }
}

/// What a room hears from its people. A seat is its number and the turn of its connection. Large
/// things are in a box: every queue has room for 32 of these, also when it is empty.
enum Heard {
    Enter(Box<Entry>),
    Leave {
        seat: (u32, u32),
        for_good: bool,
    },
    Send {
        seat: (u32, u32),
        what: RaceSend,
    },
    Typed {
        race: u32,
        id: u32,
        run: Option<Box<Judged>>,
    },
}

struct Entry {
    user: i64,
    person: Person,
    line: mpsc::Sender<Said>,
    seat: oneshot::Sender<Option<(u32, u32)>>,
}

impl Races {
    #[cfg(test)]
    pub fn new(times: Times) -> Self {
        Self {
            times,
            ..Self::default()
        }
    }

    #[cfg(test)]
    pub fn count(&self) -> usize {
        lock(&self.rooms).len()
    }

    fn open(&self, app: &App, maker: i64, language: String) -> Result<String, ErrorCode> {
        let sentences = content::sentences(&language).ok_or(ErrorCode::BadRequest)?;
        let mut rooms = lock(&self.rooms);
        // Whoever makes another room has no use for the one where nobody came.
        rooms.retain(|_, room| room.maker != maker || room.people.load(Ordering::Relaxed) > 0);
        let own = rooms.values().filter(|room| room.maker == maker).count();
        if rooms.len() >= ROOMS || own >= ROOMS_OF_ONE {
            return Err(ErrorCode::Full);
        }
        let code = loop {
            let code = letters::<5>();
            if !rooms.contains_key(&code) {
                break code;
            }
        };
        let (desk, heard) = mpsc::channel(LINE);
        let people = Arc::new(AtomicUsize::new(0));
        let keeper = Keeper {
            app: app.clone(),
            code: code.clone(),
            deck: Deck::new(sentences),
            desk: desk.clone(),
            people: Arc::clone(&people),
            room: Room::new(language, self.times, Instant::now()),
        };
        let task = tokio::spawn(keeper.run(heard)).abort_handle();
        let door = Door {
            desk,
            maker,
            people,
            task,
        };
        rooms.insert(code.clone(), door);
        Ok(code)
    }

    fn desk(&self, code: &str) -> Option<mpsc::Sender<Heard>> {
        lock(&self.rooms).get(code).map(|room| room.desk.clone())
    }
}

pub async fn make(
    State(app): State<App>,
    signed: Signed,
    Body(request): Body<RaceRequest>,
) -> Answer<Json<RaceCode>> {
    let code = app.races.open(&app, signed.id, request.language)?;
    Ok(Json(RaceCode { code }))
}

pub async fn enter(
    State(app): State<App>,
    mut signed: Signed,
    Path(code): Path<String>,
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Answer<Response> {
    let upgrade = upgrade.map_err(|_| ErrorCode::BadRequest)?;
    let user = signed.id;
    let person = app
        .db
        .read(move |connection| person(connection, user))
        .await?;
    // A window that stays open for hours must not take the place of the requests.
    signed.place = None;
    Ok(upgrade
        // The usual 128 KiB for each direction would be a hundred megabytes with all rooms full.
        .read_buffer_size(256)
        .write_buffer_size(0)
        .max_write_buffer_size(LONGEST_MESSAGE)
        .max_message_size(LONGEST_MESSAGE)
        .max_frame_size(LONGEST_MESSAGE)
        .on_upgrade(async move |mut socket| {
            let Some(code) = serve(&app, &signed, person, &code, &mut socket).await else {
                return;
            };
            let frame = CloseFrame {
                code,
                reason: "".into(),
            };
            // What is still on its way has to be read: a socket closed with something in it cuts
            // the line, and the browser never hears why.
            let goodbye = async {
                if socket.send(Message::Close(Some(frame))).await.is_ok() {
                    while let Some(Ok(_)) = socket.recv().await {}
                }
            };
            let _ = timeout(PATIENCE, goodbye).await;
        }))
}

/// Carries messages between a browser and its room. What comes back is why it ended, or nothing
/// when the browser is not there any more.
async fn serve(
    app: &App,
    signed: &Signed,
    person: Person,
    code: &str,
    socket: &mut WebSocket,
) -> Option<u16> {
    // Five letters are a million codes: a program would find every room in minutes.
    let Ok(guess) = app.accounts.guess("race", signed.id) else {
        return Some(end::GUESSED);
    };
    let Some(desk) = app.races.desk(&code.to_ascii_lowercase()) else {
        return Some(end::GONE);
    };
    guess.was_right();
    let (line, mut told) = mpsc::channel(LINE);
    let (seat, given) = oneshot::channel();
    let entry = Box::new(Entry {
        user: signed.id,
        person,
        line,
        seat,
    });
    if desk.send(Heard::Enter(entry)).await.is_err() {
        return Some(end::GONE);
    }
    let seat = match given.await {
        Ok(Some(seat)) => seat,
        Ok(None) => return Some(end::FULL),
        Err(_) => return Some(end::GONE),
    };

    let every = app.races.times.ping;
    let mut ping = interval_at(Instant::now() + every, every);
    let mut heard = Instant::now();
    let mut purse = Purse::new(heard);
    let mut for_good = false;
    let why = loop {
        tokio::select! {
            message = socket.recv() => {
                let Some(Ok(message)) = message else {
                    break None;
                };
                heard = Instant::now();
                if !purse.pay(heard) {
                    break Some(end::TOO_MANY);
                }
                let what = match message {
                    Message::Text(text) => serde_json::from_str(&text).ok(),
                    Message::Binary(_) => None,
                    Message::Ping(_) | Message::Pong(_) => continue,
                    Message::Close(frame) => {
                        // The page closed it on purpose. When a window closes, or loads the page
                        // again, the browser says 1001: they may be back in a moment.
                        for_good = frame.is_none_or(|frame| matches!(frame.code, 1000 | 1005));
                        // The goodbye goes back with the next look at the socket.
                        let _ = timeout(PATIENCE, socket.recv()).await;
                        break None;
                    }
                };
                let Some(what) = what else {
                    break Some(end::WRONG);
                };
                if desk.send(Heard::Send { seat, what }).await.is_err() {
                    break Some(end::GONE);
                }
            }
            said = told.recv() => {
                let text = match said {
                    Some(Said::Text(text)) => text,
                    Some(Said::Elsewhere) => break Some(end::ELSEWHERE),
                    None => break Some(end::TOO_MANY),
                };
                if !matches!(timeout(PATIENCE, socket.send(Message::Text(text))).await, Ok(Ok(()))) {
                    break None;
                }
            }
            _ = ping.tick() => {
                if heard.elapsed() > 2 * every {
                    break None;
                }
                // Whoever was suspended, or has signed out, does not race on.
                if !guard::still_signed(app, signed).await.unwrap_or(true) {
                    for_good = true;
                    break Some(end::SIGNED_OUT);
                }
                let question = socket.send(Message::Ping(Vec::new().into()));
                if !matches!(timeout(PATIENCE, question).await, Ok(Ok(()))) {
                    break None;
                }
            }
        }
    };
    let _ = desk.send(Heard::Leave { seat, for_good }).await;
    why
}

/// So many messages at once, then so many a second.
struct Purse {
    left: f64,
    at: Instant,
}

impl Purse {
    const fn new(at: Instant) -> Self {
        Self { left: BURST, at }
    }

    fn pay(&mut self, now: Instant) -> bool {
        self.left = (self.left + (now - self.at).as_secs_f64() * RATE).min(BURST) - 1.0;
        self.at = now;
        self.left >= 0.0
    }
}

/// Runs one room, until nobody is there.
struct Keeper {
    app: App,
    code: String,
    deck: Deck,
    desk: mpsc::Sender<Heard>,
    people: Arc<AtomicUsize>,
    room: Room,
}

impl Keeper {
    async fn run(mut self, mut heard: mpsc::Receiver<Heard>) {
        while !self.room.is_over(Instant::now()) {
            let next = self.room.next();
            tokio::select! {
                Some(what) = heard.recv() => self.hear(what).await,
                () = async { sleep_until(next.unwrap_or_else(Instant::now)).await }, if next.is_some() => {}
            }
            self.room.pass(Instant::now());
            self.people.store(self.room.people(), Ordering::Relaxed);
        }
        lock(&self.app.races.rooms).remove(&self.code);
    }

    async fn hear(&mut self, what: Heard) {
        let now = Instant::now();
        match what {
            Heard::Enter(entry) => {
                let Entry {
                    user,
                    person,
                    line,
                    seat,
                } = *entry;
                let given = self.room.enter(now, user, person, line);
                if let (Err(_), Some((id, turn))) = (seat.send(given), given) {
                    self.room.leave(now, id, turn, false);
                }
            }
            Heard::Leave {
                seat: (id, turn),
                for_good,
            } => self.room.leave(now, id, turn, for_good),
            Heard::Send {
                seat: (id, turn),
                what,
            } => match what {
                RaceSend::Start => {
                    if self.room.may_start(id, turn) {
                        let lines = self.text().await;
                        self.room.start(Instant::now(), lines);
                    }
                }
                RaceSend::Move { at } => self.room.move_to(now, id, turn, at),
                RaceSend::Done { run } => {
                    if let Some((race, lines)) = self.room.hand_in(now, id, turn) {
                        self.judge(race, id, lines, *run);
                    }
                }
            },
            Heard::Typed { race, id, run } => {
                let result = run.and_then(|run| {
                    let time = self.room.time_of(id, run.lasted)?;
                    Some(Outcome {
                        speed: Score { time, ..run.score }.speed(),
                        accuracy: run.score.accuracy(),
                    })
                });
                self.room.judged(now, race, id, result);
            }
        }
    }

    /// Typing a run again takes a while: the others must not notice.
    fn judge(&self, race: u32, id: u32, lines: Vec<String>, run: RunRecord) {
        let desk = self.desk.clone();
        tokio::spawn(async move {
            let judged = blocking(move || Ok(judge_on(&lines, &run, now()))).await;
            let run = judged.ok().and_then(Result::ok).map(Box::new);
            let _ = desk.send(Heard::Typed { race, id, run }).await;
        });
    }

    /// Sentences that this room has not seen, as long as there are any.
    async fn text(&mut self) -> Vec<String> {
        let language = self.room.language.clone();
        let hidden = self
            .app
            .db
            .read(move |connection| content::hidden(connection, &language));
        let hidden = hidden.await.unwrap_or_else(|error| {
            tracing::error!(%error, "cannot read which sentences are hidden");
            HashSet::new()
        });
        self.deck.text(self.app.races.times.letters, &hidden)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_purse_fills_again_with_time() {
        let start = Instant::now();
        let mut purse = Purse::new(start);
        assert!((0..40).all(|_| purse.pay(start)));
        let later = start + Duration::from_secs(1);
        assert!((0..20).all(|_| purse.pay(later)));
        assert!(!purse.pay(later));
    }
}
