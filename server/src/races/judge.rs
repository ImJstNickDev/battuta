//! What a run is worth against others. The browser says what was pressed, never how it went.

use icu_normalizer::ComposingNormalizerBorrowed;
use unicode_segmentation::UnicodeSegmentation as _;

use crate::{
    engine::{
        check::{Checked, Refusal, check},
        log::Stroke,
        params::PARAMS,
        replay::Score,
        typing::{Did, Mark},
    },
    sync,
    wire::{ErrorCode, RunRecord},
};

#[derive(Debug)]
pub struct Judged {
    /// The text, as far as it was typed: a test that lasts a minute stops in the middle of it.
    pub lines: Vec<String>,
    /// Tenths of a millisecond at which each letter was reached, without the part of a pause that
    /// does not count.
    pub ghost: Vec<u32>,
    /// Of those lines.
    pub score: Score,
    /// Tenths of a millisecond between the first press and the last, pauses and all.
    pub lasted: u32,
}

/// Types again a run on a text that somebody else types too: the whole of it, and in `flow`. In the
/// other manners a mistake asks for no Backspace.
pub fn judge_on(lines: &[String], run: &RunRecord, now: i64) -> Result<Judged, ErrorCode> {
    // First what costs nothing: a run can be long on purpose.
    if run.lines != lines || run.manner != "flow" {
        return Err(ErrorCode::Inconsistent);
    }
    judge(run, now).and_then(|judged| {
        if judged.lines == lines {
            Ok(judged)
        } else {
            Err(ErrorCode::Inconsistent)
        }
    })
}

/// Types a run again. Only prose: a challenge says nothing about what stands between two lines.
pub fn judge(run: &RunRecord, now: i64) -> Result<Judged, ErrorCode> {
    let prose = |line: &String| {
        !line.is_empty()
            && line.trim() == line
            && !line.contains("  ")
            && !line.contains(char::is_control)
    };
    if sync::check::run(run, now).is_none() || run.glue != " " || !run.lines.iter().all(prose) {
        return Err(ErrorCode::BadRequest);
    }
    let Checked { strokes, replay } = check(run, &run.lines).map_err(|refusal| match refusal {
        Refusal::Keys | Refusal::Text => ErrorCode::BadRequest,
        Refusal::Speed | Refusal::Rhythm | Refusal::Score => ErrorCode::Inconsistent,
    })?;

    // Whoever stopped before the end is followed as far as the last whole word.
    let mut lines: Vec<String> = Vec::new();
    let mut end = 0;
    'text: for line in &run.lines {
        let mut words = Vec::new();
        for word in line.split(' ') {
            let after = end + usize::from(end > 0) + length(word);
            if after > replay.score.typed as usize {
                break;
            }
            end = after;
            words.push(word);
        }
        if !words.is_empty() {
            lines.push(words.join(" "));
        }
        if words.len() < line.split(' ').count() {
            break 'text;
        }
    }
    if end == 0 {
        return Err(ErrorCode::BadRequest);
    }

    let moments = moments(&strokes);
    let mut reached = vec![None; end];
    for (press, moment) in replay.presses.iter().zip(&moments) {
        if matches!(press.did, Did::Right | Did::Wrong)
            && let Some(at) = press.cell.and_then(|cell| reached.get_mut(cell))
        {
            at.get_or_insert(*moment);
        }
    }
    // A letter jumped over is reached together with the one after it, and never later.
    let mut next = u32::MAX;
    let mut ghost: Vec<_> = reached
        .iter()
        .rev()
        .map(|at| {
            next = next.min(at.unwrap_or(next));
            next
        })
        .collect();
    ghost.reverse();
    let last = moments.last().copied().unwrap_or(0);
    for at in &mut ghost {
        *at = last.min(*at);
    }

    let count = |number: usize| u32::try_from(number).unwrap_or(u32::MAX);
    let slipped = replay.slipped[..end].iter().filter(|slipped| **slipped);
    let kept = replay.marks[..end]
        .iter()
        .filter(|mark| matches!(mark, Mark::Right | Mark::Corrected));
    Ok(Judged {
        score: Score {
            typed: count(end),
            right: count(end - slipped.count()),
            kept: count(kept.count()),
            time: ghost.last().copied().unwrap_or(0),
        },
        lines,
        ghost,
        lasted: strokes.last().map_or(0, |stroke| short(stroke.at)),
    })
}

/// Characters as the engine counts them.
fn length(word: &str) -> usize {
    ComposingNormalizerBorrowed::new_nfc()
        .normalize(word)
        .graphemes(true)
        .count()
}

/// No race lasts more than a few minutes, whatever a key log says.
fn short(tenths: u64) -> u32 {
    u32::try_from(tenths).unwrap_or(u32::MAX)
}

/// The time of every press, on a clock that stops in long pauses: that of the score.
fn moments(strokes: &[Stroke]) -> Vec<u32> {
    let longest = u64::from(PARAMS.typing.longest_pause) * 10;
    let mut before = strokes.first().map_or(0, |stroke| stroke.at);
    let mut now = 0_u32;
    strokes
        .iter()
        .map(|stroke| {
            let pause = stroke.at.saturating_sub(before).min(longest);
            now = now.saturating_add(short(pause));
            before = stroke.at;
            now
        })
        .collect()
}

#[cfg(test)]
pub mod tests {
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    use miniz_oxide::deflate::compress_to_vec;
    use serde_json::json;
    use uuid::Uuid;

    use super::*;
    use crate::{
        app::now,
        engine::{
            replay::replay,
            typing::{Glue, Manner},
        },
    };

    /// A run with an honest score. Every key takes about so many milliseconds, as with a hand.
    pub fn run(lines: &[String], keys: &str, pause: f64) -> RunRecord {
        let mut at = 0.0;
        let mut log = (Vec::new(), Vec::new());
        let mut strokes = Vec::new();
        for (index, key) in keys.chars().enumerate() {
            let uneven = [0.6, 1.3, 0.9, 1.5, 0.7][index % 5];
            let since = if index == 0 {
                0.0
            } else {
                (pause * uneven).round()
            };
            at += since;
            log.0.push(key.to_string());
            log.1.push(since);
            #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
            strokes.push(Stroke {
                key: key.to_string(),
                at: (at * 10.0) as u64,
                hold: 0,
            });
        }
        let score = replay(&lines.join(" "), Manner::Flow, &strokes, Glue::Space).score;
        let holds = vec![0; strokes.len()];
        let packed = json!({ "k": log.0, "t": log.1, "h": holds }).to_string();
        RunRecord {
            id: Uuid::now_v7().to_string(),
            at: now(),
            day: today(),
            place: "test:60s".into(),
            language: "it".into(),
            layout: "it-linux".into(),
            lines: lines.to_vec(),
            glue: " ".into(),
            manner: "flow".into(),
            score: json!({
                "version": 1,
                "typed": score.typed,
                "right": score.right,
                "kept": score.kept,
                "time": f64::from(score.time) / 10.0,
            }),
            grain: 1.0,
            keys: Some(STANDARD.encode(compress_to_vec(packed.as_bytes(), 6))),
        }
    }

    fn today() -> String {
        rusqlite::Connection::open_in_memory()
            .and_then(|calendar| calendar.query_row("SELECT date()", [], |row| row.get(0)))
            .expect("a calendar")
    }

    fn lines(lines: &[&str]) -> Vec<String> {
        lines.iter().map(ToString::to_string).collect()
    }

    #[test]
    fn follows_whoever_typed_the_whole_text() {
        let text = lines(&["il gatto", "dorme"]);
        let run = run(&text, "il gatro dorme", 200.0);
        let judged = judge(&run, now()).expect("a good run");
        assert_eq!(judged.lines, text);
        assert_eq!(judged.ghost.len(), 14);
        assert_eq!(judged.ghost[..3], [0, 2600, 4400]);
        assert_eq!((judged.score.kept, judged.score.accuracy()), (13, 92));
        assert_eq!(run.score["time"], f64::from(judged.score.time) / 10.0);
    }

    #[test]
    fn a_letter_jumped_over_is_reached_with_the_next_one() {
        let text = lines(&["il gatto dorme sul tetto della casa"]);
        let judged = judge(
            &run(&text, "il gtto dorme sul tetto della casa", 200.0),
            now(),
        );
        let judged = judged.expect("a good run");
        assert_eq!(judged.ghost.len(), 35);
        assert!(judged.ghost.is_sorted());
        assert_eq!(judged.score.right, 34);
    }

    #[test]
    fn keeps_whole_words_of_a_text_left_in_the_middle() {
        let text = lines(&["il gatto", "dorme poco", "di notte"]);
        let judge = |keys| judge(&run(&text, keys, 200.0), now());
        let judged = judge("il gatto dorme po").expect("a good run");
        assert_eq!(judged.lines, ["il gatto", "dorme"]);
        assert_eq!(judged.ghost.len(), 14);
        assert!(judged.lasted > judged.score.time);
        assert_eq!(judge("il gatto ").expect("a good run").lines, ["il gatto"]);
        assert_eq!(judge("il gatto").expect("a good run").lines, ["il gatto"]);
        assert_eq!(judge("i").unwrap_err(), ErrorCode::BadRequest);
    }

    #[test]
    fn a_long_pause_does_not_hold_the_ghost() {
        let judged = judge(&run(&lines(&["si"]), "si", 60_000.0), now()).expect("a good run");
        assert_eq!(judged.ghost, [0, 50_000]);
        assert_eq!(judged.lasted, 780_000);
    }

    #[test]
    fn refuses_what_no_hand_has_typed() {
        let text = lines(&["il gatto dorme poco di notte e tanto di giorno"]);
        let fast = run(&text, &text[0], 5.0);
        assert_eq!(judge(&fast, now()).unwrap_err(), ErrorCode::Inconsistent);
        let code = RunRecord {
            glue: "\n".into(),
            ..run(&text, &text[0], 200.0)
        };
        assert_eq!(judge(&code, now()).unwrap_err(), ErrorCode::BadRequest);
        let erased = RunRecord { keys: None, ..fast };
        assert_eq!(judge(&erased, now()).unwrap_err(), ErrorCode::BadRequest);
    }
}
