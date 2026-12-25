//! A browser is not to be trusted: what may be stored and what may not.
//! `docs/architecture.md` has the same limits.

use base64::{Engine as _, engine::general_purpose::STANDARD};
use miniz_oxide::inflate::{
    TINFLStatus,
    core::{decompress, inflate_flags::TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF},
};
use serde::Deserialize;
use uuid::{Uuid, Variant};

use crate::{
    engine::calendar::Day,
    wire::{EventRecord, RunRecord, SettingRecord},
};

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;
/// Longest time in a key log. Whoever leaves a lesson open and comes back after a holiday goes on
/// from there.
const PAUSE: f64 = 366.0 * 86_400_000.0;
/// Longest key log, once unpacked.
const LOG: usize = 2 << 20;
/// Longest text of one's own: packed, and once unpacked.
const TEXT: usize = 2 << 20;
const TEXT_OPEN: usize = 16 << 20;
const PLACES: [&str; 16] = [
    "stop", "review", "skip", "hard", "repair", "book", "exam", "test", "text", "game", "duel",
    "race", "pairs", "words", "code", "start",
];

#[derive(Deserialize)]
struct Score {
    version: u32,
    typed: u32,
    right: u32,
    kept: u32,
    time: f64,
    words: Option<Words>,
}

#[derive(Deserialize)]
struct Words {
    taken: u32,
    all: u32,
}

#[derive(Deserialize)]
struct KeyLog {
    k: Vec<String>,
    t: Vec<f64>,
    h: Vec<f64>,
}

/// Whether a run may be stored: then also its key log, compressed as it stays in the database.
#[allow(
    clippy::option_option,
    reason = "a valid run without a key log is not an invalid run"
)]
pub fn run(run: &RunRecord, now: i64) -> Option<Option<Vec<u8>>> {
    let kind = run.place.split_once(':').map(|(kind, _)| kind)?;
    let text: usize = run.lines.iter().map(String::len).sum();
    let fits = moment(&run.id, run.at, &run.day, now)
        && [&run.place, &run.language, &run.layout]
            .into_iter()
            .all(|text| name(text))
        && PLACES.contains(&kind)
        && text + run.lines.len() <= 256 << 10
        && [" ", "\n", ""].contains(&run.glue.as_str())
        && ["stop", "flow", "word"].contains(&run.manner.as_str())
        && run.grain > 0.0
        && run.grain <= 1000.0
        && score(&run.score);
    if !fits {
        return None;
    }
    match &run.keys {
        None => Some(None),
        Some(keys) => {
            let packed = STANDARD.decode(keys).ok()?;
            let json = unpack(&packed)?;
            let log: KeyLog = serde_json::from_slice(&json).ok()?;
            let time = |time: &f64| (0.0..=PAUSE).contains(time);
            // Serde takes a list too, with the fields in order.
            let sound = json.trim_ascii_start().starts_with(b"{")
                && log.t.len() == log.k.len()
                && log.h.len() == log.k.len()
                && log.k.iter().all(|key| (1..=64).contains(&key.len()))
                && log.t.iter().chain(&log.h).all(time);
            sound.then_some(Some(packed))
        }
    }
}

/// The JSON of a key log, or nothing if it is broken or too long.
pub fn unpack(packed: &[u8]) -> Option<Vec<u8>> {
    inflate(packed, LOG)
}

/// The text of a person's own, or nothing if it is broken or too long.
pub fn unpack_text(packed: &[u8]) -> Option<String> {
    String::from_utf8(inflate(packed, TEXT_OPEN)?).ok()
}

fn inflate(packed: &[u8], most: usize) -> Option<Vec<u8>> {
    let mut open = vec![0; most];
    let flags = TINFL_FLAG_USING_NON_WRAPPING_OUTPUT_BUF;
    let (status, read, written) = decompress(&mut Box::default(), packed, &mut open, 0, flags);
    open.truncate(written);
    // A browser does not open anything with something after its end.
    (status == TINFLStatus::Done && read == packed.len()).then_some(open)
}

/// Whether an event may be stored: then also the body of a text, which leaves its event and stays
/// compressed in the database.
#[allow(
    clippy::option_option,
    reason = "a valid event without a body is not an invalid event"
)]
pub fn event(event: &mut EventRecord, now: i64) -> Option<Option<Vec<u8>>> {
    let body = match event.kind.as_str() {
        "text" => event.data.as_object_mut()?.remove("body"),
        _ => None,
    };
    let data = &event.data;
    let title = |field: &str, least: usize| {
        data[field]
            .as_str()
            .is_some_and(|text| (least..=480).contains(&text.len()))
    };
    let text = |field: &str| data[field].as_str().is_some_and(name);
    let fits = moment(&event.id, event.at, &event.day, now)
        && data.is_object()
        && data.to_string().len() <= 4 << 10
        && match event.kind.as_str() {
            "buy" => text("item") && data["price"].as_u64().is_some(),
            "start" => text("language") && text("unit"),
            "erase" | "reset" => data["before"]
                .as_i64()
                .is_some_and(|before| (0..=now + DAY).contains(&before)),
            "text" => id(&data["id"]) && title("title", 1) && title("author", 0),
            "drop" => id(&data["id"]),
            // The server has no use for the others: it only keeps them.
            other => name(other),
        };
    if !fits {
        return None;
    }
    let Some(body) = body else {
        return Some(None);
    };
    let packed = STANDARD.decode(body.as_str()?).ok()?;
    let sound = data["id"] == event.id && packed.len() <= TEXT && unpack_text(&packed).is_some();
    sound.then_some(Some(packed))
}

fn id(value: &serde_json::Value) -> bool {
    value.as_str().is_some_and(|id| Uuid::try_parse(id).is_ok())
}

pub fn setting(setting: &SettingRecord) -> bool {
    name(&setting.key) && setting.at >= 0 && setting.value.to_string().len() <= 64 << 10
}

fn moment(id: &str, at: i64, day: &str, now: i64) -> bool {
    let known = Uuid::try_parse(id).is_ok_and(|uuid| {
        uuid.get_version_num() == 7
            && uuid.get_variant() == Variant::RFC4122
            && uuid.hyphenated().to_string() == id
    });
    known && (0..=now + DAY).contains(&at) && is_day_of(day, at)
}

/// Whether it can be that day somewhere: from one end of the world to the other, it lasts 50 hours.
pub fn is_day_of(day: &str, at: i64) -> bool {
    noon(day).is_some_and(|noon| (at - noon).abs() <= 26 * HOUR)
}

/// Noon UTC of a day such as `2026-12-25`.
fn noon(day: &str) -> Option<i64> {
    let day: Day = day.parse().ok()?;
    let days = Day::new(1970, 1, 1)?.until(day);
    Some(i64::from(days) * DAY + 12 * HOUR)
}

fn score(score: &serde_json::Value) -> bool {
    score.is_object()
        && score.to_string().len() <= 1 << 10
        && Score::deserialize(score).is_ok_and(|score| {
            score.version >= 1
                && score.right <= score.typed
                && score.kept <= score.typed
                && (0.0..=86_400_000.0).contains(&score.time)
                && score.words.is_none_or(|words| words.taken <= words.all)
        })
}

fn name(text: &str) -> bool {
    (1..=120).contains(&text.len()) && text.bytes().all(|byte| byte.is_ascii_graphic())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_calendar() {
        assert_eq!(noon("1970-01-01"), Some(12 * HOUR));
        assert_eq!(noon("2026-12-25"), Some(1_798_200_000_000));
        assert_eq!(noon("2028-02-29"), Some(1_835_438_400_000));
        for wrong in [
            "2027-02-29",
            "2026-13-01",
            "2026-04-31",
            "2026-1-011",
            "+026-01-01",
            "oggi",
        ] {
            assert_eq!(noon(wrong), None, "{wrong}");
        }
    }
}
