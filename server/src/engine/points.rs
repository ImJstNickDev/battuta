//! Points and level. Only typing gives points, and they never go down.

use std::collections::BTreeMap;

use super::{Practice, params::PARAMS, replay::Score};

/// One for every letter right at the first strike, up to sixty minutes of typing a day.
///
/// In a longer day the best sixty minutes count, whatever their order: if the first ones counted, a
/// run that arrives late from another device could take points away.
pub fn earned<'a>(runs: impl IntoIterator<Item = &'a Practice>) -> u64 {
    let mut days = BTreeMap::<_, Vec<Score>>::new();
    for run in runs {
        if run.score.right > 0 {
            days.entry(run.day).or_default().push(run.score);
        }
    }
    days.into_values().map(best_of).sum()
}

fn best_of(mut scores: Vec<Score>) -> u64 {
    // Products instead of quotients: whole numbers compare in the same way everywhere.
    scores.sort_by(|a, b| {
        let product = |one: &Score, other: &Score| u64::from(one.right) * u64::from(other.time);
        product(b, a).cmp(&product(a, b))
    });
    let mut left = u64::from(PARAMS.points.minutes_a_day) * 600_000;
    let mut points = 0;
    for Score { right, time, .. } in scores {
        let (right, time) = (u64::from(right), u64::from(time));
        if time > left {
            return points + right * left / time;
        }
        points += right;
        left -= time;
    }
    points
}

#[derive(Debug, PartialEq)]
pub struct Level {
    /// From 0 to 100.
    pub number: u32,
    /// Key of its name: `novice`, `apprentice`, …
    pub name: &'static str,
    /// Points still missing for the next one.
    pub missing: u64,
    /// How much of the way to the next one is done, from 0 to 1.
    pub share: f64,
    /// Key of the name that comes with the next one, when it changes.
    pub opens: Option<&'static str>,
}

pub fn level(points: u64) -> Level {
    let rules = &PARAMS.level;
    let base = u64::from(rules.base);
    let number =
        u32::try_from((points / base).isqrt()).map_or(rules.last, |number| number.min(rules.last));
    let name = name_of(number);
    if number == rules.last {
        return Level {
            number,
            name,
            missing: 0,
            share: 1.0,
            opens: None,
        };
    }
    let points_for = |level: u32| base * u64::from(level) * u64::from(level);
    let (from, to) = (points_for(number), points_for(number + 1));
    // A level has a few thousand points: they fit.
    let float = |points| f64::from(u32::try_from(points).unwrap_or(u32::MAX));
    Level {
        number,
        name,
        missing: to - points,
        share: float(points - from) / float(to - from),
        opens: Some(name_of(number + 1)).filter(|opens| *opens != name),
    }
}

fn name_of(level: u32) -> &'static str {
    let names = PARAMS.level.names.iter();
    names
        .rev()
        .find(|(from, _)| *from <= level)
        .map_or("", |(_, name)| name)
}
