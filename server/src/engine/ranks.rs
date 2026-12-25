//! How fast somebody writes: ranks, divisions, seasons. They come only from official tests.

use std::{collections::BTreeMap, sync::LazyLock};

use super::{
    calendar::{Day, Season},
    params::PARAMS,
};
use crate::wire::ExamRecord;

/// Five letters are a word, everywhere in the world.
const LETTERS_IN_A_WORD: u32 = 5;

/// A place among the ranks: the rank, from 0, and its division, from 0 (called 1) to 2 (called 3).
/// The order is that of the speeds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Standing {
    pub rank: usize,
    pub division: usize,
}

impl Standing {
    /// Words a minute that it asks for.
    pub fn speed(self) -> u32 {
        PARAMS.ranks[self.rank].speeds[self.division]
    }

    fn reached_by(self, letters_a_minute: f64) -> bool {
        letters_a_minute >= f64::from(self.speed() * LETTERS_IN_A_WORD)
    }

    /// The next rank opens with texts of its own: what was typed before does not count.
    const fn opens_a_rank(self) -> bool {
        self.division == 0
    }
}

/// All the places among the ranks, from the lowest.
static STANDINGS: LazyLock<Vec<Standing>> = LazyLock::new(|| {
    let ranks = PARAMS.ranks.iter().enumerate();
    ranks
        .flat_map(|(rank, of)| {
            (0..of.speeds.len()).map(move |division| Standing { rank, division })
        })
        .collect()
});

#[derive(Debug, PartialEq, Eq)]
pub struct RankState {
    pub season: Season,
    /// Nothing until the first three tests of the season are done.
    pub standing: Option<Standing>,
    /// Tests still missing to be placed.
    pub placement: usize,
    /// What comes next. The last rank has nothing after it.
    pub next: Option<Next>,
    /// The best standing of every season before this one, the latest first.
    pub past: Vec<(Season, Standing)>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Next {
    pub standing: Standing,
    /// Words a minute.
    pub speed: u32,
    /// It opens a rank: two texts out of three, counted from nothing.
    pub passage: bool,
    /// How the latest tests that still count went, the last one at the end.
    pub tries: Vec<bool>,
}

/// Where the tests of one season lead.
struct Climb {
    /// An index of `STANDINGS`.
    at: usize,
    /// The speed that gave this place: the middle one of the first tests, or the best one of the
    /// last window.
    speed: f64,
    /// The speeds of the tests that still count for the next place.
    tries: Vec<f64>,
}

fn climb(exams: &[&ExamRecord]) -> Option<Climb> {
    let rules = &PARAMS.exam;
    let (first, others) = exams.split_at_checked(rules.placement)?;
    let mut speeds: Vec<f64> = first.iter().map(|exam| exam.speed).collect();
    speeds.sort_by(f64::total_cmp);
    let mut speed = speeds[speeds.len() / 2];
    let mut at = STANDINGS
        .iter()
        .rposition(|standing| standing.reached_by(speed))?;
    let mut tries = Vec::new();
    for exam in others {
        let Some(next) = STANDINGS.get(at + 1) else {
            break;
        };
        let opens = next.opens_a_rank();
        if opens && !exam.passage {
            continue;
        }
        tries.push(exam.speed);
        let above = tries.iter().filter(|speed| next.reached_by(**speed));
        let won = above.count();
        if won >= rules.needed {
            at += 1;
            speed = tries.iter().copied().fold(0.0, f64::max);
            tries.clear();
        } else if opens && tries.len() - won > rules.window - rules.needed {
            // The texts that are left could not be enough: nobody has to type them.
            tries.clear();
        } else if tries.len() == rules.window {
            tries.remove(0);
        }
    }
    Some(Climb { at, speed, tries })
}

/// The place that the tests of one season on one keyboard give, in the order in which they were
/// done, and the speed that gave it.
pub fn reached(exams: &[ExamRecord]) -> Option<(Standing, f64)> {
    let Climb { at, speed, .. } = climb(&exams.iter().collect::<Vec<_>>())?;
    Some((STANDINGS[at], speed))
}

/// The rank on one pair of language and keyboard, out of all the official tests of a person.
pub fn rank(exams: &[ExamRecord], language: &str, layout: &str, today: Day) -> RankState {
    let rules = &PARAMS.exam;
    let mut valid: Vec<_> = exams
        .iter()
        .filter(|exam| {
            exam.language == language && exam.layout == layout && exam.accuracy >= rules.accuracy
        })
        .collect();
    valid.sort_by(|a, b| (a.at, &a.id).cmp(&(b.at, &b.id)));
    let mut seasons = BTreeMap::<Season, Vec<&ExamRecord>>::new();
    for exam in valid {
        if let Ok(day) = exam.day.parse::<Day>() {
            seasons.entry(day.season()).or_default().push(exam);
        }
    }
    let standing_at = |climb: &Climb| STANDINGS[climb.at];

    let season = today.season();
    let tests = seasons.get(&season).map_or(&[][..], Vec::as_slice);
    let now = climb(tests);
    RankState {
        season,
        standing: now.as_ref().map(standing_at),
        placement: rules.placement.saturating_sub(tests.len()),
        past: seasons
            .range(..season)
            .rev()
            .filter_map(|(season, tests)| Some((*season, standing_at(&climb(tests)?))))
            .collect(),
        next: now.and_then(|Climb { at, tries, .. }| {
            let standing = *STANDINGS.get(at + 1)?;
            Some(Next {
                standing,
                speed: standing.speed(),
                passage: standing.opens_a_rank(),
                tries: tries
                    .into_iter()
                    .map(|speed| standing.reached_by(speed))
                    .collect(),
            })
        }),
    }
}
