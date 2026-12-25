//! The three leaderboards, among the people who have joined them.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, PoisonError},
};

use axum::{
    Json,
    extract::{RawQuery, State},
};
use rusqlite::Connection;
use url::form_urlencoded;

use crate::{
    app::{App, DAY_OF, now},
    engine::{
        Practice,
        calendar::Day,
        params::PARAMS,
        points,
        ranks::{self, RankState},
        replay::Score,
        streak::streak,
    },
    error::Answer,
    guard::Signed,
    person::person,
    sync::check,
    wire::{BoardRow, BoardSizes, Boards, ErrorCode, ExamRecord, Standing},
};

/// Rows of a leaderboard, without the one of who is asking.
const ROWS: usize = 50;

/// The streaks worked out for the last answer: each needs every day of a person, and few of them
/// change from one answer to the next.
#[derive(Default)]
pub struct Streaks(Mutex<HashMap<i64, Counted>>);

#[derive(Clone, Copy)]
struct Counted {
    /// Every fact of a person moves their clock: while it stands still, so does the streak. Only a
    /// key log that comes after its run does not, and it counts from the next fact or day.
    clock: i64,
    today: Day,
    days: u32,
}

/// `?language=it&day=2026-12-25`: the day is the one of who is asking, because the server knows no
/// time zones. Without it, the one in Greenwich.
pub async fn read(
    State(app): State<App>,
    signed: Signed,
    RawQuery(query): RawQuery,
) -> Answer<Json<Boards>> {
    let query = query.unwrap_or_default();
    let asked = |name: &str| {
        form_urlencoded::parse(query.as_bytes())
            .find_map(|(key, value)| (key == name).then(|| value.into_owned()))
    };
    let language = asked("language").ok_or(ErrorCode::BadRequest)?;
    let day = asked("day");
    let (at, known) = (now(), Arc::clone(&app.streaks));
    let boards = app
        .db
        .read(move |connection| {
            let joined = joined(connection)?;
            if joined.iter().all(|(user, _)| *user != signed.id) {
                return Ok(None);
            }
            let today = match day.filter(|day| check::is_day_of(day, at)) {
                Some(day) => day,
                None => {
                    connection.query_row(&format!("SELECT {DAY_OF}"), [at], |row| row.get(0))?
                }
            };
            let today = day_of(&today);
            let rows = |list: Vec<Entry>| rows(connection, signed.id, list);
            let (rank, ranked) = rows(ranked(connection, &joined, &language, today)?)?;
            let (week, active) = rows(week(connection, &joined, today)?)?;
            let (streak, steady) = rows(streaks(connection, &joined, today, &known)?)?;
            Ok(Some(Boards {
                season: today.season().to_string(),
                people: BoardSizes {
                    rank: ranked,
                    week: active,
                    streak: steady,
                },
                rank,
                week,
                streak,
            }))
        })
        .await?;
    Ok(Json(boards.ok_or(ErrorCode::Forbidden)?))
}

/// Who has switched the leaderboards on, if the installation has them, with their clock.
fn joined(connection: &Connection) -> rusqlite::Result<Vec<(i64, i64)>> {
    connection
        .prepare(
            "SELECT user.id, user.clock FROM user
             JOIN setting ON setting.user = user.id AND setting.key = 'boards'
             WHERE setting.value = 'true' AND user.suspended = 0
                 AND (SELECT boards FROM platform)
             ORDER BY user.id",
        )?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
        .collect()
}

fn day_of(text: &str) -> Day {
    text.parse().expect("the sync lets in only real days")
}

pub fn season_of(day: &str) -> String {
    day_of(day).season().to_string()
}

/// Somebody in a leaderboard, before anybody looks up who they are.
struct Entry {
    user: i64,
    value: f64,
    standing: Option<Standing>,
}

/// The rows to show out of all the entries, and how many they were.
fn rows(
    connection: &Connection,
    me: i64,
    mut entries: Vec<Entry>,
) -> rusqlite::Result<(Vec<BoardRow>, u32)> {
    let order = |a: &Entry, b: &Entry| {
        let standing = b.standing.cmp(&a.standing);
        standing.then(b.value.total_cmp(&a.value))
    };
    entries.sort_by(|a, b| order(a, b).then(a.user.cmp(&b.user)));
    let mut shown = Vec::new();
    let mut place = 0;
    for (index, entry) in entries.iter().enumerate() {
        if index == 0 || order(&entries[index - 1], entry).is_ne() {
            place = index + 1;
        }
        if index < ROWS || entry.user == me {
            shown.push(BoardRow {
                place: count(place),
                person: person(connection, entry.user)?,
                value: entry.value,
                standing: entry.standing,
                me: entry.user == me,
            });
        }
    }
    Ok((shown, count(entries.len())))
}

fn count(people: usize) -> u32 {
    u32::try_from(people).unwrap_or(u32::MAX)
}

/// The tests of one person in one season and language that count, in order.
fn exams(
    connection: &Connection,
    user: i64,
    language: &str,
    season: &str,
) -> rusqlite::Result<Vec<ExamRecord>> {
    connection
        .prepare_cached(
            "SELECT layout, at, day, speed, accuracy, passage FROM exam
             WHERE season = ?1 AND language = ?2 AND user = ?3 AND seq IS NOT NULL
             ORDER BY layout, at",
        )?
        .query_map((season, language, user), |row| {
            Ok(ExamRecord {
                id: String::new(),
                layout: row.get(0)?,
                at: row.get(1)?,
                day: row.get(2)?,
                language: language.to_owned(),
                speed: row.get(3)?,
                accuracy: row.get(4)?,
                passage: row.get(5)?,
                counts: true,
            })
        })?
        .collect()
}

/// Whether a test is one of the texts that open the next rank. Whoever hands it in does not decide.
pub fn is_passage(connection: &Connection, user: i64, exam: &ExamRecord) -> rusqlite::Result<bool> {
    let day = day_of(&exam.day);
    let before = exams(connection, user, &exam.language, &day.season().to_string())?;
    let RankState { next, .. } = ranks::rank(&before, &exam.language, &exam.layout, day);
    Ok(next.is_some_and(|next| next.passage))
}

fn ranked(
    connection: &Connection,
    joined: &[(i64, i64)],
    language: &str,
    today: Day,
) -> rusqlite::Result<Vec<Entry>> {
    let season = today.season().to_string();
    let mut entries = Vec::new();
    for &(user, _) in joined {
        let exams = exams(connection, user, language, &season)?;
        // One rank for each keyboard: the highest counts.
        let best = exams
            .chunk_by(|a, b| a.layout == b.layout)
            .filter_map(|exams| reached(exams, language, today))
            .max_by(|a, b| a.0.cmp(&b.0).then(a.1.total_cmp(&b.1)));
        entries.extend(best.map(|(standing, value)| Entry {
            user,
            value,
            standing: Some(standing),
        }));
    }
    Ok(entries)
}

/// Where the tests of one keyboard lead, and the best speed among those that led there.
fn reached(exams: &[ExamRecord], language: &str, today: Day) -> Option<(Standing, f64)> {
    let rules = &PARAMS.exam;
    let layout = &exams.first()?.layout;
    let after = |count: usize| ranks::rank(&exams[..count], language, layout, today).standing;
    let standing = after(exams.len())?;
    let mut count = exams.len();
    while count > rules.placement && after(count - 1) == Some(standing) {
        count -= 1;
    }
    let opened = standing.division == 0;
    let mut speeds: Vec<f64> = exams[..count]
        .iter()
        .filter(|exam| exam.passage || !opened || count == rules.placement)
        .rev()
        .take(rules.window)
        .map(|exam| exam.speed)
        .collect();
    speeds.sort_by(f64::total_cmp);
    // Of the first three, the middle one decides.
    let decisive = if count == rules.placement {
        speeds.get(speeds.len() / 2)
    } else {
        speeds.last()
    };
    let standing = Standing {
        rank: self::count(standing.rank),
        division: self::count(standing.division),
    };
    Some((standing, *decisive?))
}

fn week(
    connection: &Connection,
    joined: &[(i64, i64)],
    today: Day,
) -> rusqlite::Result<Vec<Entry>> {
    let monday = today.monday();
    let (from, to) = (monday.to_string(), monday.plus(6).to_string());
    let mut runs = connection.prepare(
        "SELECT day, points, time FROM run
         WHERE user = ?1 AND day BETWEEN ?2 AND ?3 AND points IS NOT NULL",
    )?;
    let mut entries = Vec::new();
    for &(user, _) in joined {
        let practice = runs
            .query_map((user, &from, &to), |row| {
                let (right, time) = (row.get(1)?, row.get(2)?);
                Ok(practice(
                    &row.get::<_, String>(0)?,
                    String::new(),
                    right,
                    right,
                    time,
                ))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        let points = points::earned(&practice);
        if points > 0 {
            entries.push(Entry {
                user,
                // An hour of typing a day: far less than what a float can count.
                value: f64::from(u32::try_from(points).unwrap_or(u32::MAX)),
                standing: None,
            });
        }
    }
    Ok(entries)
}

fn practice(day: &str, place: String, right: u32, typed: u32, time: u32) -> Practice {
    Practice {
        day: day_of(day),
        place,
        score: Score {
            typed,
            right,
            kept: right,
            time,
        },
    }
}

fn streaks(
    connection: &Connection,
    joined: &[(i64, i64)],
    today: Day,
    known: &Streaks,
) -> rusqlite::Result<Vec<Entry>> {
    let mut last = connection
        .prepare("SELECT max(day) FROM run WHERE user = ?1 AND day <= ?2 AND points IS NOT NULL")?;
    // The last day with a run that a streak can still hold on to, with all the pauses there are.
    let pauses = i32::try_from(PARAMS.streak.pauses).unwrap_or(i32::MAX);
    let oldest = today.plus(-1 - pauses);
    let lock = || known.0.lock().unwrap_or_else(PoisonError::into_inner);
    let before = lock().clone();
    let mut counted = HashMap::new();
    for &(user, clock) in joined {
        let same = |one: &&Counted| one.clock == clock && one.today == today;
        let days = if let Some(one) = before.get(&user).filter(same) {
            one.days
        } else {
            let last: Option<String> =
                last.query_row((user, today.to_string()), |row| row.get(0))?;
            if last.is_some_and(|last| day_of(&last) >= oldest) {
                days_in_a_row(connection, user, today)?
            } else {
                0
            }
        };
        counted.insert(user, Counted { clock, today, days });
    }
    let entries = counted.iter().filter(|(_, one)| one.days > 0);
    let entries = entries.map(|(user, one)| Entry {
        user: *user,
        value: f64::from(one.days),
        standing: None,
    });
    let entries = entries.collect();
    *lock() = counted;
    Ok(entries)
}

fn days_in_a_row(connection: &Connection, user: i64, today: Day) -> rusqlite::Result<u32> {
    let mut runs = connection
        .prepare_cached("SELECT DISTINCT day FROM run WHERE user = ?1 AND points IS NOT NULL")?
        .query_map([user], |row| {
            Ok(practice(&row.get::<_, String>(0)?, String::new(), 0, 0, 0))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let special = connection
        .prepare_cached(
            "SELECT day, place, points, typed, time FROM run
             WHERE user = ?1 AND (place GLOB 'hard:*' OR place GLOB 'repair:*')
                 AND points IS NOT NULL",
        )?
        .query_map([user], |row| {
            let day: String = row.get(0)?;
            Ok(practice(
                &day,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let bought = connection
        .prepare_cached(
            "SELECT day FROM event WHERE user = ?1 AND kind = 'buy' AND data ->> 'item' = 'pause'",
        )?
        .query_map([user], |row| Ok(day_of(&row.get::<_, String>(0)?)))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    runs.extend(special);
    Ok(streak(&runs, bought, today).days)
}
