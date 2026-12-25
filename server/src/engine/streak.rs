//! Days in a row, the pauses that save them, and the long exercise that repairs one.

use std::collections::BTreeMap;

use super::{Practice, calendar::Day, params::PARAMS};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DayState {
    Done,
    Paused,
    Repaired,
    Missed,
    Today,
    Later,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Streak {
    /// Days in a row, today included once it counts.
    pub days: u32,
    pub longest: u32,
    /// Today counts already.
    pub today: bool,
    /// Pauses put aside.
    pub pauses: u32,
    /// The seven days of this week, from Monday.
    pub week: [(Day, DayState); 7],
    /// The missed day that a long exercise can still save, only today, and the days in a row that
    /// ended there.
    pub repair: Option<(Day, u32)>,
}

/// What a day has, besides being one.
#[derive(Default)]
struct Facts {
    typed: bool,
    /// The day after, a long exercise saved it.
    repaired: bool,
    /// Pauses won and bought.
    pauses: u32,
}

/// `bought` has the day of every pause that was bought. `today` is the local day of the person,
/// not the one of the server.
///
/// Only the day of a fact matters, never the order in which the facts have arrived.
pub fn streak<'a>(
    runs: impl IntoIterator<Item = &'a Practice>,
    bought: impl IntoIterator<Item = Day>,
    today: Day,
) -> Streak {
    let mut facts = BTreeMap::<Day, Facts>::from([(today, Facts::default())]);
    let mut wins = BTreeMap::<&str, Day>::new();
    // A clock that ran ahead, or somebody who flew west: that day will come.
    for run in runs.into_iter().filter(|run| run.day <= today) {
        facts.entry(run.day).or_default().typed = true;
        let before = run.day.plus(-1);
        if run.place.strip_prefix("repair:") == Some(&before.to_string()) {
            facts.entry(before).or_default().repaired = true;
        }
        if let Some(subject) = hard_won_by(run) {
            let first = wins.entry(subject).or_insert(run.day);
            *first = run.day.min(*first);
        }
    }
    for day in bought
        .into_iter()
        .filter(|day| *day <= today)
        .chain(wins.into_values())
    {
        facts.entry(day).or_default().pauses += 1;
    }

    let (mut days, mut longest, mut pauses, mut lost) = (0, 0, 0, None);
    let mut states = BTreeMap::new();
    let mut pass = |day: Day| {
        let nothing = Facts::default();
        let of_day = facts.get(&day).unwrap_or(&nothing);
        pauses = PARAMS.streak.pauses.min(pauses + of_day.pauses);
        let state = if of_day.typed {
            days += 1;
            longest = days.max(longest);
            DayState::Done
        } else if day == today {
            DayState::Today
        } else if days == 0 {
            DayState::Missed
        } else if of_day.repaired {
            DayState::Repaired
        } else if pauses > 0 {
            pauses -= 1;
            DayState::Paused
        } else {
            lost = Some((day, days));
            days = 0;
            DayState::Missed
        };
        states.insert(day, state);
        days > 0
    };
    // From one fact to the next while there is no streak, else day by day: a single run from a
    // clock that says 1970 would cost twenty thousand empty days.
    let mut next = None;
    for &fact in facts.keys() {
        if next.is_some_and(|next| fact < next) {
            continue;
        }
        let mut day = fact;
        while pass(day) && day < today {
            day = day.plus(1);
        }
        next = Some(day.plus(1));
    }

    let monday = today.monday();
    Streak {
        days,
        longest,
        today: states.get(&today) == Some(&DayState::Done),
        pauses,
        week: [0, 1, 2, 3, 4, 5, 6].map(|after| {
            let day = monday.plus(after);
            let known = states.get(&day).copied().unwrap_or(DayState::Missed);
            (day, if day > today { DayState::Later } else { known })
        }),
        repair: lost.filter(|(day, _)| day.until(today) == 1),
    }
}

/// What a run gives a pause for: a section, such as `it.home`, or a week, such as `2026-W52`. Each
/// gives one, and a week gives only one whatever the languages in which it is typed.
fn hard_won_by(run: &Practice) -> Option<&str> {
    let subject = run.place.strip_prefix("hard:")?;
    if run.score.accuracy() < PARAMS.hard.accuracy {
        return None;
    }
    let Some((_, week)) = subject.rsplit_once('.').filter(|(_, last)| is_week(last)) else {
        return Some(subject);
    };
    // Whoever opened it on Sunday evening may type it after midnight.
    [run.day, run.day.plus(-1)]
        .iter()
        .any(|day| day.week().to_string() == week)
        .then_some(week)
}

fn is_week(text: &str) -> bool {
    let digits =
        |text: &str, length| text.len() == length && text.bytes().all(|byte| byte.is_ascii_digit());
    text.split_once("-W")
        .is_some_and(|(year, number)| digits(year, 4) && digits(number, 2))
}
