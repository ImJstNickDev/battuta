//! Typing, replay, score and the rules of the game: the same as in `web/src/engine` and
//! `web/src/game`, checked on the examples in `shared/vectors`.
//!
//! No clock, no storage and no chance in here: whoever calls gives the day.

mod align;
pub mod calendar;
pub mod check;
pub mod log;
pub mod params;
pub mod points;
pub mod ranks;
pub mod replay;
pub mod streak;
#[cfg(test)]
mod testing;
pub mod typing;
#[cfg(test)]
mod vectors;

use calendar::Day;
use replay::Score;

/// What the rules of the game read of a run.
#[derive(Debug, Clone)]
pub struct Practice {
    pub day: Day,
    /// Such as `stop:it.fj.3`.
    pub place: String,
    pub score: Score,
}
