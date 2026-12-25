//! Points. Only typing gives points, and they never go down.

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
