//! One live race: who is in, how far they are, who was the fastest. It knows no network and no
//! clock: `live` brings what people say, and the time.

use std::time::Duration;

use axum::extract::ws::Utf8Bytes;
use tokio::{sync::mpsc, time::Instant};

use crate::wire::{Person, RaceState, RaceTell, Runner};

/// People in a room, whoever is about to come back included.
const PEOPLE: usize = 8;

/// How long things take. The tests have less patience.
#[derive(Debug, Clone, Copy)]
pub struct Times {
    /// Letters of the text at least: about a minute for most people.
    pub letters: usize,
    /// Between the start and the first letter.
    pub count: Duration,
    /// Between two messages about where the others are.
    pub often: Duration,
    /// For whoever lost the connection.
    pub back: Duration,
    /// For a room with nobody inside.
    pub empty: Duration,
    /// For the others, once the first one has finished.
    pub late: Duration,
    /// For the whole race.
    pub race: Duration,
    /// Between two questions whether a browser is still there. Proxies close a connection where
    /// nothing passes, often after a minute.
    pub ping: Duration,
}

impl Default for Times {
    fn default() -> Self {
        Self {
            letters: 220,
            count: Duration::from_secs(3),
            often: Duration::from_millis(100),
            back: Duration::from_secs(20),
            empty: Duration::from_mins(1),
            late: Duration::from_mins(3),
            race: Duration::from_mins(10),
            ping: Duration::from_secs(20),
        }
    }
}

/// What goes to one browser.
#[derive(Debug, Clone)]
pub enum Said {
    Text(Utf8Bytes),
    /// The same person is here from another window.
    Elsewhere,
}

/// What is known of a run once it was typed again.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Result {
    pub speed: f64,
    pub accuracy: u32,
}

/// What came of one person in the race.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Fate {
    Typing,
    /// The run is here, and somebody is typing it again.
    Judging,
    Arrived(Result),
    /// The run was not a good one, or never came.
    Out,
}

/// Where somebody is while nobody can write to them.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Away {
    No,
    /// The connection was lost then: they may come back.
    Since(Instant),
    /// For good, but the others still see the lane.
    Left,
}

struct Seat {
    id: u32,
    user: i64,
    person: Person,
    /// Where to write. When nobody reads fast enough it is dropped, and so is the connection.
    line: Option<mpsc::Sender<Said>>,
    /// Tells this connection from the ones before it.
    turn: u32,
    away: Away,
    /// Whoever comes in the middle of a race waits for the next one.
    racing: bool,
    fate: Fate,
    at: u32,
    /// The others do not know yet where this one is.
    moved: bool,
    /// Since the start: the first letter, and the end of the run.
    begun: Option<Duration>,
    ended: Duration,
    /// The connection was not always there: the arrival of the run may say too much.
    broken: bool,
}

pub struct Room {
    pub language: String,
    times: Times,
    state: RaceState,
    lines: Vec<String>,
    letters: u32,
    seats: Vec<Seat>,
    host: u32,
    /// Both for new seats and for new connections.
    counter: u32,
    /// Of the race that is counted or run now.
    race: u32,
    start: Instant,
    /// When the race ends for whoever is still typing.
    limit: Instant,
    /// When positions were told the last time.
    told: Instant,
    /// Somebody came or left, and the others do not know yet.
    news: bool,
    /// When comings and goings were told the last time.
    greeted: Instant,
    empty: Option<Instant>,
}

impl Room {
    pub fn new(language: String, times: Times, now: Instant) -> Self {
        Self {
            language,
            times,
            state: RaceState::Waiting,
            lines: Vec::new(),
            letters: 0,
            seats: Vec::new(),
            host: 0,
            counter: 0,
            race: 0,
            start: now,
            limit: now,
            told: now,
            news: false,
            greeted: now,
            empty: Some(now),
        }
    }

    const fn is_running(&self) -> bool {
        matches!(self.state, RaceState::Running)
    }

    /// The seat and the turn of whoever comes in or comes back, or nothing when there is no room.
    pub fn enter(
        &mut self,
        now: Instant,
        user: i64,
        person: Person,
        line: mpsc::Sender<Said>,
    ) -> Option<(u32, u32)> {
        let known = self.seats.iter().position(|seat| seat.user == user);
        let taken = self.seats.iter().filter(|seat| seat.stays()).count();
        if taken >= PEOPLE && known.is_none_or(|index| !self.seats[index].stays()) {
            return None;
        }
        self.counter += 1;
        let turn = self.counter;
        let index = known.unwrap_or_else(|| {
            self.seats.push(Seat {
                id: turn,
                user,
                person: person.clone(),
                line: None,
                turn,
                away: Away::Left,
                racing: false,
                fate: Fate::Out,
                at: 0,
                moved: false,
                begun: None,
                ended: Duration::ZERO,
                broken: false,
            });
            self.seats.len() - 1
        });
        if taken == 0 {
            self.host = self.seats[index].id;
        }
        let (counting, running) = (self.state == RaceState::Counting, self.is_running());
        let seat = &mut self.seats[index];
        if let Some(before) = seat.line.replace(line) {
            let _ = before.try_send(Said::Elsewhere);
        }
        (seat.person, seat.turn, seat.away) = (person, turn, Away::No);
        // The old connection may be dead, and nobody has noticed.
        seat.broken |= running;
        if counting && !seat.racing {
            seat.race();
        }
        let id = seat.id;
        self.empty = None;
        if !self.tell_news(now) {
            self.tell_view(id, self.runners());
        }
        if counting {
            let wait = RaceTell::Count {
                wait: milliseconds(self.start.saturating_duration_since(now)),
            };
            self.tell_one(id, &wait);
        }
        Some((id, turn))
    }

    /// The connection is gone: for good when the browser said so, or else for a while.
    pub fn leave(&mut self, now: Instant, id: u32, turn: u32, for_good: bool) {
        let running = self.is_running();
        let Some(seat) = self.seat(id, turn) else {
            return;
        };
        seat.line = None;
        seat.away = Away::Since(now);
        seat.broken |= running;
        if for_good {
            self.vacate(id);
        }
        self.tell_news(now);
        self.check_end(now);
        self.check_empty(now);
    }

    /// Whether this one may start a race now. Alone, a race that is over becomes a room again,
    /// where the others can come in.
    pub fn may_start(&mut self, id: u32, turn: u32) -> bool {
        let free = matches!(self.state, RaceState::Waiting | RaceState::Over);
        if !free || self.host != id || self.seat(id, turn).is_none() {
            return false;
        }
        let ready = self.seats.iter().filter(|seat| seat.line.is_some()).count() > 1;
        if !ready && self.state == RaceState::Over {
            self.state = RaceState::Waiting;
            self.lines.clear();
            self.clear();
            self.tell_room();
        }
        ready
    }

    pub fn start(&mut self, now: Instant, lines: Vec<String>) {
        self.clear();
        for seat in &mut self.seats {
            seat.race();
        }
        self.letters = lines
            .iter()
            .map(|line| u32::try_from(line.chars().count()).unwrap_or(0) + 1)
            .sum::<u32>()
            .saturating_sub(1);
        self.lines = lines;
        self.race += 1;
        self.state = RaceState::Counting;
        self.start = now + self.times.count;
        self.tell_room();
        self.tell(&RaceTell::Count {
            wait: milliseconds(self.times.count),
        });
    }

    pub fn move_to(&mut self, now: Instant, id: u32, turn: u32, at: u32) {
        let (running, letters) = (self.is_running(), self.letters);
        let elapsed = now.saturating_duration_since(self.start);
        let Some(seat) = self.seat(id, turn) else {
            return;
        };
        if !running || seat.fate != Fate::Typing || !seat.racing {
            return;
        }
        seat.begun.get_or_insert(elapsed);
        seat.moved |= seat.at != at.min(letters);
        seat.at = at.min(letters);
        self.tell_moves(now);
    }

    /// Takes the run of somebody: only the first one that they send. What comes back is the
    /// number of the race and its text, for whoever types the run again.
    pub fn hand_in(&mut self, now: Instant, id: u32, turn: u32) -> Option<(u32, Vec<String>)> {
        let elapsed = now.saturating_duration_since(self.start);
        if !self.is_running() {
            return None;
        }
        let seat = self.seat(id, turn)?;
        if !seat.racing || seat.fate != Fate::Typing {
            return None;
        }
        (seat.fate, seat.ended) = (Fate::Judging, elapsed);
        Some((self.race, self.lines.clone()))
    }

    /// What somebody needed from the start, when their run lasted so long: tenths of a
    /// millisecond, both. Nothing if it cannot be: they would have begun before the text was there.
    ///
    /// The time is ours, so that nobody gains anything by writing another one in the run. Only
    /// whoever lost the connection is believed, or the network would have typed slowly for them.
    pub fn time_of(&self, id: u32, lasted: u32) -> Option<u32> {
        /// Two clocks never agree entirely.
        const SLACK: u32 = 10_000;
        let seat = self.seats.iter().find(|seat| seat.id == id)?;
        let ended = tenths(seat.ended);
        if lasted > ended.saturating_add(SLACK) {
            return None;
        }
        let begun = seat.begun.filter(|_| seat.broken);
        Some(begun.map_or(ended, |begun| {
            ended.min(tenths(begun).saturating_add(lasted))
        }))
    }

    /// The run was typed again. Nothing when it was not a good one.
    pub fn judged(&mut self, now: Instant, race: u32, id: u32, result: Option<Result>) {
        if race != self.race || !self.is_running() {
            return;
        }
        let before = self.places();
        let letters = self.letters;
        let Some(seat) = self.seats.iter_mut().find(|seat| seat.id == id) else {
            return;
        };
        seat.moved = false;
        seat.fate = result.map_or(Fate::Out, Fate::Arrived);
        if result.is_some() {
            seat.at = letters;
            if before.is_empty() {
                self.limit = self.limit.min(now + self.times.late);
            }
        }
        // Whoever was faster may arrive later, because the others were waiting for the network or
        // left mistakes behind: then their places change too.
        for runner in self.runners() {
            let place = before.iter().find(|(one, _)| *one == runner.id);
            if runner.id == id || runner.place != place.map(|(_, place)| *place) {
                self.tell(&RaceTell::Done { runner });
            }
        }
        self.check_end(now);
    }

    /// Does what has become due.
    pub fn pass(&mut self, now: Instant) {
        if self.state == RaceState::Counting && now >= self.start {
            self.state = RaceState::Running;
            self.limit = self.start + self.times.race;
            self.tell_room();
        }
        let late: Vec<_> = self
            .seats
            .iter()
            .filter(|seat| matches!(seat.away, Away::Since(lost) if now >= lost + self.times.back))
            .map(|seat| seat.id)
            .collect();
        if !late.is_empty() {
            for id in late {
                self.vacate(id);
            }
            self.news = true;
            self.check_empty(now);
        }
        if self.news {
            self.tell_news(now);
        }
        self.tell_moves(now);
        self.check_end(now);
    }

    /// When `pass` has something to do next.
    pub fn next(&self) -> Option<Instant> {
        let start = (self.state == RaceState::Counting).then_some(self.start);
        let limit = self.is_running().then_some(self.limit);
        let moves = self.seats.iter().any(|seat| seat.moved);
        let moves = moves.then(|| self.told + self.times.often);
        let news = self.news.then(|| self.greeted + self.times.often);
        let lost = self.seats.iter().filter_map(|seat| match seat.away {
            Away::Since(lost) => Some(lost + self.times.back),
            Away::No | Away::Left => None,
        });
        let empty = self.empty.map(|empty| empty + self.times.empty);
        lost.chain(start)
            .chain(limit)
            .chain(moves)
            .chain(news)
            .chain(empty)
            .min()
    }

    /// Nobody has been here for a while.
    pub fn is_over(&self, now: Instant) -> bool {
        self.empty
            .is_some_and(|empty| now >= empty + self.times.empty)
    }

    pub fn people(&self) -> usize {
        self.seats.iter().filter(|seat| seat.stays()).count()
    }

    fn seat(&mut self, id: u32, turn: u32) -> Option<&mut Seat> {
        self.seats
            .iter_mut()
            .find(|seat| seat.id == id && seat.turn == turn)
    }

    /// Somebody does not come back. The lane stays as long as there is a race to see.
    fn vacate(&mut self, id: u32) {
        if let Some(seat) = self.seats.iter_mut().find(|seat| seat.id == id) {
            (seat.away, seat.line) = (Away::Left, None);
        }
        if self.state == RaceState::Waiting {
            self.clear();
        }
        let present = |seat: &&Seat| seat.stays();
        if !self
            .seats
            .iter()
            .any(|seat| seat.id == self.host && seat.stays())
            && let Some(next) = self
                .seats
                .iter()
                .filter(present)
                .find(|seat| seat.line.is_some())
                .or_else(|| self.seats.iter().find(present))
        {
            self.host = next.id;
        }
    }

    fn clear(&mut self) {
        self.seats.retain(Seat::stays);
        for seat in &mut self.seats {
            seat.racing = false;
        }
    }

    fn check_empty(&mut self, now: Instant) {
        if self.people() == 0 {
            self.empty.get_or_insert(now);
        }
    }

    /// Nobody is left who could still arrive, or it has lasted long enough.
    fn check_end(&mut self, now: Instant) {
        // Whoever closes the page right after the last letter has still arrived.
        let typing = |seat: &Seat| {
            seat.racing && (seat.fate == Fate::Judging || seat.fate == Fate::Typing && seat.stays())
        };
        if self.is_running() && (now >= self.limit || !self.seats.iter().any(typing)) {
            self.state = RaceState::Over;
            for seat in &mut self.seats {
                seat.moved = false;
            }
            self.tell(&RaceTell::Over {
                runners: self.runners(),
            });
        }
    }

    /// Who has arrived, with their place.
    fn places(&self) -> Vec<(u32, u32)> {
        let mut arrived: Vec<_> = self
            .seats
            .iter()
            .filter_map(|seat| match seat.fate {
                Fate::Arrived(result) if seat.racing => Some((seat.id, result.speed)),
                _ => None,
            })
            .collect();
        arrived.sort_by(|(_, one), (_, other)| other.total_cmp(one));
        arrived.into_iter().map(|(id, _)| id).zip(1..).collect()
    }

    /// Before a race everybody, then only those who run it.
    fn runners(&self) -> Vec<Runner> {
        let places = self.places();
        self.seats
            .iter()
            .filter(|seat| seat.racing || self.state == RaceState::Waiting)
            .map(|seat| {
                let result = match seat.fate {
                    Fate::Arrived(result) if seat.racing => Some(result),
                    _ => None,
                };
                Runner {
                    id: seat.id,
                    person: seat.person.clone(),
                    at: if seat.racing { seat.at } else { 0 },
                    place: places
                        .iter()
                        .find(|(id, _)| *id == seat.id)
                        .map(|(_, place)| *place),
                    speed: result.map(|result| result.speed),
                    accuracy: result.map(|result| result.accuracy),
                    here: seat.line.is_some(),
                }
            })
            .collect()
    }

    fn tell_moves(&mut self, now: Instant) {
        if now < self.told + self.times.often {
            return;
        }
        let moves: Vec<_> = self
            .seats
            .iter_mut()
            .filter_map(|seat| std::mem::take(&mut seat.moved).then_some((seat.id, seat.at)))
            .collect();
        if moves.is_empty() {
            return;
        }
        self.told = now;
        for (id, at) in moves {
            let text = said(&RaceTell::Move { id, at });
            // Nobody needs to hear where they are themselves.
            for seat in self.seats.iter_mut().filter(|seat| seat.id != id) {
                seat.say(text.clone());
            }
        }
    }

    /// Now or a moment later: somebody who comes in again and again would fill the lines of the
    /// others, and all of them would be dropped. Says whether it was now.
    fn tell_news(&mut self, now: Instant) -> bool {
        self.news = now < self.greeted + self.times.often;
        if !self.news {
            self.greeted = now;
            self.tell_room();
        }
        !self.news
    }

    fn tell_room(&mut self) {
        self.news = false;
        let runners = self.runners();
        for index in 0..self.seats.len() {
            self.tell_view(self.seats[index].id, runners.clone());
        }
    }

    /// Everything, as one of them sees it.
    fn tell_view(&mut self, id: u32, runners: Vec<Runner>) {
        let room = RaceTell::Room {
            me: id,
            host: self.host,
            state: self.state,
            language: self.language.clone(),
            lines: self.lines.clone(),
            runners,
        };
        self.tell_one(id, &room);
    }

    fn tell(&mut self, tell: &RaceTell) {
        let text = said(tell);
        for seat in &mut self.seats {
            seat.say(text.clone());
        }
    }

    fn tell_one(&mut self, id: u32, tell: &RaceTell) {
        if let Some(seat) = self.seats.iter_mut().find(|seat| seat.id == id) {
            seat.say(said(tell));
        }
    }
}

impl Seat {
    /// In the room, or about to come back.
    const fn stays(&self) -> bool {
        !matches!(self.away, Away::Left)
    }

    const fn race(&mut self) {
        self.racing = true;
        self.fate = Fate::Typing;
        self.at = 0;
        self.moved = false;
        self.begun = None;
        self.broken = false;
    }

    /// Never waits: whoever does not read must not slow down the others. Their connection ends
    /// with the line, and they can come back.
    fn say(&mut self, text: Utf8Bytes) {
        if let Some(line) = &self.line
            && line.try_send(Said::Text(text)).is_err()
        {
            self.line = None;
        }
    }
}

fn said(tell: &RaceTell) -> Utf8Bytes {
    serde_json::to_string(tell)
        .expect("messages are JSON")
        .into()
}

fn tenths(time: Duration) -> u32 {
    u32::try_from(time.as_micros() / 100).unwrap_or(u32::MAX)
}

fn milliseconds(time: Duration) -> u32 {
    u32::try_from(time.as_millis()).unwrap_or(u32::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A room with people in a race, and what each of them can read.
    struct Track {
        room: Room,
        start: Instant,
        seats: Vec<(u32, u32)>,
        lines: Vec<mpsc::Receiver<Said>>,
    }

    impl Track {
        fn new(people: i64) -> Self {
            let now = Instant::now();
            let mut room = Room::new("it".to_owned(), Times::default(), now);
            let (mut seats, mut lines) = (Vec::new(), Vec::new());
            for user in 0..people {
                let (line, told) = mpsc::channel(64);
                seats.push(room.enter(now, user, nobody(), line).expect("a seat"));
                lines.push(told);
            }
            assert!(room.may_start(seats[0].0, seats[0].1));
            room.start(now, vec!["il gatto dorme".into()]);
            let start = now + Duration::from_secs(3);
            assert_eq!(room.next(), Some(start));
            room.pass(start);
            let mut track = Self {
                room,
                start,
                seats,
                lines,
            };
            track.heard(0);
            track
        }

        fn after(&self, seconds: u64) -> Instant {
            self.start + Duration::from_secs(seconds)
        }

        fn arrive(&mut self, who: usize, now: Instant, speed: f64) {
            let (id, turn) = self.seats[who];
            let (race, _) = self.room.hand_in(now, id, turn).expect("the first run");
            let accuracy = 100;
            self.room
                .judged(now, race, id, Some(Result { speed, accuracy }));
        }

        fn heard(&mut self, who: usize) -> Vec<RaceTell> {
            let mut heard = Vec::new();
            while let Ok(Said::Text(text)) = self.lines[who].try_recv() {
                heard.push(serde_json::from_str(&text).expect("a known message"));
            }
            heard
        }
    }

    fn nobody() -> Person {
        Person {
            name: "Ada".into(),
            ball: "plain".into(),
            colours: "plain".into(),
            title: String::new(),
            plate: "plain".into(),
        }
    }

    #[test]
    fn only_the_latest_position_travels_and_not_too_often() {
        let mut track = Track::new(2);
        let (id, turn) = track.seats[1];
        let step = Duration::from_millis(10);
        for at in 1..=9 {
            let now = track.start + step * at;
            track.room.move_to(now, id, turn, at);
        }
        let due = track.room.next().expect("something to tell");
        assert_eq!(due, track.start + Duration::from_millis(110));
        track.room.pass(due);
        let moves = [1, 9].map(|at| RaceTell::Move { id, at });
        assert_eq!(track.heard(0), moves);
        track.heard(1);
        assert_eq!(track.room.next(), Some(track.after(600)));
    }

    #[test]
    fn whoever_does_not_read_is_dropped_and_the_others_go_on() {
        let mut track = Track::new(3);
        let (id, turn) = track.seats[0];
        for at in 0..200 {
            let now = track.start + Duration::from_millis(100) * at;
            track.room.move_to(now, id, turn, 1 + at % 2);
            track.heard(1);
        }
        assert!(track.room.seats[1].line.is_some());
        assert!(track.room.seats[2].line.is_none());
        // The connection ends once it has said what was waiting.
        while track.lines[2].try_recv().is_ok() {}
        assert_eq!(
            track.lines[2].try_recv().unwrap_err(),
            mpsc::error::TryRecvError::Disconnected
        );
    }

    #[test]
    fn whoever_comes_in_again_and_again_does_not_drown_the_others() {
        let mut track = Track::new(3);
        let now = track.after(1);
        let (line, mut told) = mpsc::channel(64);
        for _ in 0..200 {
            let (id, turn) = track
                .room
                .enter(now, 2, nobody(), line.clone())
                .expect("a seat");
            assert!(matches!(told.try_recv(), Ok(Said::Text(_))));
            while told.try_recv().is_ok() {}
            track.room.leave(now, id, turn, false);
        }
        assert!(track.heard(0).len() <= 1);
        // What is true in the end arrives, a moment later.
        let due = track.room.next().expect("news to tell");
        assert_eq!(due, now + Duration::from_millis(100));
        track.room.pass(due);
        let heard = track.heard(0);
        assert!(
            matches!(&heard[..], [RaceTell::Room { runners, .. }] if !runners[2].here),
            "{heard:?}"
        );
        assert!(track.room.seats[..2].iter().all(|seat| seat.line.is_some()));
    }

    #[test]
    fn time_runs_on_the_clock_of_the_server() {
        let mut track = Track::new(3);
        for (who, (id, turn)) in track.seats.clone().into_iter().enumerate() {
            track.room.move_to(track.after(2), id, turn, 1);
            if who == 1 {
                track.room.leave(track.after(5), id, turn, false);
                let (line, _told) = mpsc::channel(64);
                let back = track.room.enter(track.after(20), 1, nobody(), line);
                track.seats[1] = back.expect("the same seat");
                assert_eq!(track.seats[1].0, id);
            }
        }
        for who in 0..2 {
            let (id, turn) = track.seats[who];
            track
                .room
                .hand_in(track.after(21), id, turn)
                .expect("a run");
        }
        let time = |who: usize, lasted| track.room.time_of(track.seats[who].0, lasted);
        // Says ten seconds, but the run needed all of the time to come.
        assert_eq!(time(0, 100_000), Some(210_000));
        // Was away: two seconds before the first letter, and then ten.
        assert_eq!(time(1, 100_000), Some(120_000));
        assert_eq!(time(1, 205_000), Some(210_000));
        assert_eq!(time(1, 230_000), None);
    }

    #[test]
    fn a_race_does_not_wait_for_ever() {
        let mut track = Track::new(3);
        track.arrive(2, track.after(30), 200.0);
        // Faster, though the network was slow: the places change, and everybody hears it.
        track.heard(0);
        track.arrive(1, track.after(40), 300.0);
        let places: Vec<_> = track
            .heard(0)
            .into_iter()
            .map(|tell| match tell {
                RaceTell::Done { runner } => (runner.id, runner.place),
                other => panic!("{other:?}"),
            })
            .collect();
        let of = |who: usize| track.seats[who].0;
        assert_eq!(places, [(of(1), Some(1)), (of(2), Some(2))]);
        assert_eq!(track.room.next(), Some(track.after(210)));
        track.room.pass(track.after(209));
        assert!(track.room.is_running());
        track.room.pass(track.after(210));
        assert_eq!(track.room.state, RaceState::Over);
        // Too late, and the host may start again.
        let (id, turn) = track.seats[0];
        assert!(track.room.hand_in(track.after(211), id, turn).is_none());
        assert!(track.room.may_start(id, turn));
    }

    #[test]
    fn a_room_waits_for_whoever_was_there() {
        let mut track = Track::new(2);
        let (id, turn) = track.seats[0];
        track.room.leave(track.after(1), id, turn, true);
        let (id, turn) = track.seats[1];
        track.room.leave(track.after(1), id, turn, false);
        track.room.pass(track.after(20));
        assert_eq!(track.room.people(), 1);
        track.room.pass(track.after(21));
        assert_eq!(track.room.people(), 0);
        assert_eq!(track.room.next(), Some(track.after(81)));
        assert!(!track.room.is_over(track.after(80)));
        assert!(track.room.is_over(track.after(81)));
    }

    #[test]
    fn whoever_leaves_right_after_the_last_letter_has_arrived() {
        let mut track = Track::new(2);
        track.arrive(0, track.after(30), 200.0);
        let (id, turn) = track.seats[1];
        let (race, _) = track
            .room
            .hand_in(track.after(31), id, turn)
            .expect("a run");
        track.room.leave(track.after(31), id, turn, true);
        assert!(track.room.is_running());
        let result = Result {
            speed: 300.0,
            accuracy: 100,
        };
        track.room.judged(track.after(32), race, id, Some(result));
        assert_eq!(track.room.state, RaceState::Over);
        assert_eq!(track.room.places(), [(id, 1), (track.seats[0].0, 2)]);
    }
}
