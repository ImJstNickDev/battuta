//! The thresholds that browser and server share: `shared/params.json`, taken in when the server is
//! built.

use std::sync::LazyLock;

use serde::Deserialize;

pub static PARAMS: LazyLock<Params> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../shared/params.json"))
        .expect("the tests have read this file")
});

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Params {
    pub typing: Typing,
    pub points: Points,
    pub level: Level,
    pub ranks: Vec<Rank>,
    pub exam: Exam,
    pub hard: Hard,
    pub streak: Streak,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Typing {
    /// Milliseconds.
    pub longest_pause: u32,
    pub stray_after: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Points {
    pub minutes_a_day: u32,
}

#[derive(Deserialize)]
pub struct Level {
    pub base: u32,
    pub last: u32,
    pub names: Vec<(u32, String)>,
}

#[derive(Deserialize)]
pub struct Rank {
    /// Words a minute of each division.
    pub speeds: Vec<u32>,
}

#[derive(Deserialize)]
pub struct Exam {
    pub seconds: u32,
    /// The fewest that a test needs to count.
    pub letters: u32,
    pub accuracy: u32,
    pub placement: usize,
    pub window: usize,
    pub needed: usize,
}

#[derive(Deserialize)]
pub struct Hard {
    pub accuracy: u32,
}

#[derive(Deserialize)]
pub struct Streak {
    pub pauses: u32,
}
