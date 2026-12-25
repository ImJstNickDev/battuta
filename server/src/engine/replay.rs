//! Types a key log again on an empty text. Every number that others can see comes from here.

use serde::{Deserialize, Deserializer, de::Error as _};

use super::{
    log::Stroke,
    params::PARAMS,
    typing::{Glue, Manner, Mark, Press, Typing},
};

/// Backspace, in a key log.
const ERASE: &str = "\u{8}";
/// Backspace with Ctrl, or with Option: a whole word.
const ERASE_WORD: &str = "\u{7f}";

/// A press that takes away instead of typing.
pub fn is_eraser(key: &str) -> bool {
    matches!(key, ERASE | ERASE_WORD)
}

/// Under a second nobody has a speed. Tenths of a millisecond.
const SHORTEST: u32 = 10_000;

/// The same as `Score` in `web/src/model.ts`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub struct Score {
    /// Letters met, spaces too.
    pub typed: u32,
    /// Letters right at the first strike.
    pub right: u32,
    /// Letters right in the end.
    pub kept: u32,
    /// Tenths of a millisecond, from the first press to the last: whole numbers, so that sums and
    /// comparisons are exact. In JSON it is in milliseconds.
    #[serde(deserialize_with = "tenths")]
    pub time: u32,
}

impl Score {
    /// Letters right at the first strike, out of 100, rounded down.
    pub fn accuracy(&self) -> u32 {
        // No more than 100, so it fits.
        u32::try_from(100 * u64::from(self.right) / u64::from(self.typed.max(1))).unwrap_or(0)
    }

    /// Letters a minute, right in the end.
    pub fn speed(&self) -> f64 {
        if self.time == 0 {
            return 0.0;
        }
        f64::from(self.kept) * 60_000.0 / (f64::from(self.time.max(SHORTEST)) / 10.0)
    }
}

fn tenths<'de, D: Deserializer<'de>>(from: D) -> Result<u32, D::Error> {
    to_tenths(f64::deserialize(from)?)
        .and_then(|time| u32::try_from(time).ok())
        .ok_or_else(|| D::Error::custom("not a time"))
}

/// Whole tenths of a time in milliseconds. Nothing if it is negative, or longer than a century.
pub(super) fn to_tenths(milliseconds: f64) -> Option<u64> {
    let tenths = (milliseconds * 10.0).round();
    #[allow(
        clippy::cast_possible_truncation,
        clippy::cast_sign_loss,
        reason = "it is between the limits of the type"
    )]
    (0.0..=4e13).contains(&tenths).then_some(tenths as u64)
}

#[derive(Debug, Clone)]
pub struct Replay {
    /// One for every stroke.
    pub presses: Vec<Press>,
    /// How every character of the text ended.
    pub marks: Vec<Mark>,
    /// The characters wrong at the first strike, corrected or not.
    pub slipped: Vec<bool>,
    pub score: Score,
}

/// `text` is the lines of the run joined by its glue.
pub fn replay(text: &str, manner: Manner, strokes: &[Stroke], glue: Glue) -> Replay {
    let mut typing = Typing::new(text, manner, glue);
    for stroke in strokes {
        match stroke.key.as_str() {
            ERASE => typing.erase(),
            ERASE_WORD => typing.erase_word(),
            key => typing.strike(key),
        }
    }
    let (marks, slipped) = (typing.marks(), typing.slipped());
    let typed = count(typing.reached());
    let kept = marks
        .iter()
        .filter(|mark| matches!(mark, Mark::Right | Mark::Corrected));
    Replay {
        score: Score {
            typed,
            right: typed - count(slipped.iter().filter(|slipped| **slipped).count()),
            kept: count(kept.count()),
            time: time_of(strokes),
        },
        presses: typing.presses(),
        marks,
        slipped,
    }
}

fn count(letters: usize) -> u32 {
    u32::try_from(letters).unwrap_or(u32::MAX)
}

/// From the first press to the last, without the part of each pause that is too long to count.
fn time_of(strokes: &[Stroke]) -> u32 {
    let longest = u64::from(PARAMS.typing.longest_pause) * 10;
    strokes
        .array_windows()
        .map(|[before, stroke]| (stroke.at - before.at).min(longest))
        .sum::<u64>()
        .try_into()
        .unwrap_or(u32::MAX)
}
