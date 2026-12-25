//! Whether a pair of hands could have typed a key log.
//!
//! It refuses only what is certainly false: whoever writes a program that imitates a person passes,
//! and no limit here can change that. An honest person who is refused loses a real result, which is
//! worse. So every limit leaves room for the fastest hands, for words slid on a phone, and for the
//! browsers whose clock counts in steps of a tenth of a second.

use base64::{Engine as _, engine::general_purpose::STANDARD};
use serde::{
    Deserialize,
    de::{IntoDeserializer, value},
};
use serde_json::Value;

use super::{
    log::{Stroke, unpack},
    replay::{Replay, Score, is_eraser, replay},
    typing::{Glue, Manner},
};
use crate::wire::RunRecord;

/// Tenths of a millisecond that a character takes at 25 a second, which is 300 words a minute. The
/// records of fifteen seconds are about there, and those of a minute are below.
pub const FASTEST: u32 = 400;
/// Characters that may come faster than that: fingers rolling over a group of keys, or a long word
/// slid on a phone, whose letters arrive all in the same moment.
const BLINK: u64 = 30;
/// Fewer times than these can look regular by chance.
const ENOUGH: usize = 150;
/// Two times this close, in tenths of a millisecond, or in parts of their length, are the same: a
/// timer of a program is late by about as much. Whoever follows a metronome strays by twice that.
const SAME: u64 = 20;
const SAME_SHARE: u64 = 50;
/// Out of 100 times, how many have to be the same to say that no hand made them. On the coarsest
/// clock a regular hand gives nine equal times out of ten.
const REGULAR: usize = 98;
/// Tenths of a millisecond. Keys held for less were let go by a program between the keyboard and
/// the browser, such as a remote desktop: its holds are all the same, and the hands are real.
const SHORTEST_HOLD: u64 = 200;

/// Why a run is not believed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    /// It is not the text that was given.
    Text,
    /// No key log, or a broken one, or one that goes back in time.
    Keys,
    /// Faster than anybody, for longer than a moment.
    Speed,
    /// As regular as a machine.
    Rhythm,
    /// The score is not what the key log gives.
    Score,
}

/// A run that was typed again and believed.
#[derive(Debug)]
pub struct Checked {
    pub strokes: Vec<Stroke>,
    pub replay: Replay,
}

/// Checks a run typed on a text that the server knows. The manner is not part of it: whoever gives
/// a text in `flow` has to look at `run.manner` too.
pub fn check(run: &RunRecord, lines: &[String]) -> Result<Checked, Refusal> {
    if run.lines != lines {
        return Err(Refusal::Text);
    }
    let keys = run.keys.as_ref().ok_or(Refusal::Keys)?;
    let packed = STANDARD.decode(keys).map_err(|_| Refusal::Keys)?;
    judge(lines, &run.glue, &run.manner, &run.score, &packed)
}

/// The same for the parts of a run, as the database keeps them: `packed` is not in Base64.
pub fn judge(
    lines: &[String],
    glue: &str,
    manner: &str,
    score: &Value,
    packed: &[u8],
) -> Result<Checked, Refusal> {
    let glue: Glue = named(glue).ok_or(Refusal::Text)?;
    let manner: Manner = named(manner).ok_or(Refusal::Text)?;
    let strokes = unpack(packed).ok_or(Refusal::Keys)?;
    let typed = || strokes.iter().filter(|stroke| !is_eraser(&stroke.key));
    if too_fast(typed()) {
        return Err(Refusal::Speed);
    }
    // A Backspace held down repeats itself, and is as regular as a machine: it is one.
    let gaps = strokes
        .array_windows()
        .filter(|[_, stroke]| !is_eraser(&stroke.key))
        .map(|[before, stroke]| stroke.at - before.at);
    if regular(gaps.collect(), 0)
        || regular(typed().map(|stroke| stroke.hold).collect(), SHORTEST_HOLD)
    {
        return Err(Refusal::Rhythm);
    }
    let replay = replay(&lines.join(glue.text()), manner, &strokes, glue);
    let declared = Score::deserialize(score).map_err(|_| Refusal::Score)?;
    if score["version"] != 1 || declared != replay.score {
        return Err(Refusal::Score);
    }
    Ok(Checked { strokes, replay })
}

fn named<'a, T: Deserialize<'a>>(text: &'a str) -> Option<T> {
    T::deserialize(IntoDeserializer::<value::Error>::into_deserializer(text)).ok()
}

/// Every character asks for its time, and what is not paid adds up. A pause pays all of it, and
/// puts nothing aside for later.
fn too_fast<'a>(typed: impl Iterator<Item = &'a Stroke>) -> bool {
    let one = u64::from(FASTEST);
    let (mut owed, mut before) = (0_u64, 0);
    for stroke in typed {
        owed = owed.saturating_sub(stroke.at - before) + one;
        before = stroke.at;
        if owed > BLINK * one {
            return true;
        }
    }
    false
}

/// Whether nearly all of these times are the same one, when it is at least `shortest`.
fn regular(mut times: Vec<u64>, shortest: u64) -> bool {
    if times.len() < ENOUGH {
        return false;
    }
    times.sort_unstable();
    let middle = times[times.len() / 2];
    let near = SAME.max(middle / SAME_SHARE);
    let same = times.iter().filter(|time| time.abs_diff(middle) <= near);
    middle >= shortest && same.count() * 100 >= times.len() * REGULAR
}

#[cfg(test)]
mod tests {
    use std::{
        iter,
        time::{Duration, Instant},
    };

    use serde_json::json;

    use super::*;
    use crate::engine::testing::{person, run_of};

    const TEXT: &str = "Il gatto dorme sul tetto della casa rossa, vicino al fiume. ";

    /// Every key of a text, with the milliseconds before it and those that it stays down.
    fn typed(text: &str, mut times: impl FnMut(usize) -> (f64, f64)) -> Vec<(String, f64, f64)> {
        let keys = text.chars().enumerate();
        keys.map(|(index, key)| {
            let (gap, hold) = times(index);
            (key.to_string(), if index == 0 { 0.0 } else { gap }, hold)
        })
        .collect()
    }

    fn verdict(text: &str, keys: &[(String, f64, f64)]) -> Result<Checked, Refusal> {
        let mut run = run_of(text, "flow", keys);
        run.score = score(text, &run);
        check(&run, &run.lines)
    }

    /// What an honest browser says of a run.
    fn score(text: &str, run: &RunRecord) -> Value {
        let packed = STANDARD
            .decode(run.keys.as_ref().expect("keys"))
            .expect("Base64");
        let strokes = unpack(&packed).unwrap_or_default();
        let score = replay(text, Manner::Flow, &strokes, Glue::Space).score;
        json!({
            "version": 1,
            "typed": score.typed,
            "right": score.right,
            "kept": score.kept,
            "time": f64::from(score.time) / 10.0,
        })
    }

    #[test]
    fn believes_honest_hands() {
        let text = TEXT.repeat(5);
        let mut hand = person(7);
        let mut usual = || (hand(200.0, 0.4).max(1.0), hand(105.0, 0.2));
        let mut honest = vec![("somebody", typed(&text, |_| usual()))];

        // Twenty five letters a second, for as long as they like.
        let mut hand = person(8);
        honest.push((
            "the fastest ever",
            typed(&text, |_| (hand(41.5, 0.3), hand(60.0, 0.2))),
        ));
        let mut hand = person(9);
        honest.push((
            "with a metronome",
            typed(&text, |_| (hand(250.0, 0.04), hand(90.0, 0.1))),
        ));
        // Without a hold, as for all the text that comes from a phone.
        let mut hand = person(10);
        let slid = |index: usize| {
            let first = text[..index].ends_with(' ');
            (if first { hand(700.0, 0.3) } else { 0.0 }, 0.0)
        };
        honest.push(("words slid on a phone", typed(&text, slid)));
        let mut hand = person(11);
        honest.push((
            "through a remote desktop",
            typed(&text, |_| (hand(180.0, 0.4), 1.0)),
        ));

        // Times are cut to the tenth of a second in which they are.
        let mut hand = person(12);
        let (mut at, mut seen) = (0.0, 0.0);
        let coarse = |_| {
            at += hand(200.0, 0.1);
            let tick = |time: f64| (time / 100.0).floor() * 100.0;
            let gap = tick(at) - seen;
            seen += gap;
            (gap, tick(at + hand(95.0, 0.2)) - tick(at))
        };
        honest.push(("on a clock in steps of 100 ms", typed(&text, coarse)));

        // Goes wrong every ten letters, and holds Backspace down until too much is gone.
        let mut hand = person(13);
        let mut careless = Vec::new();
        for (index, (key, ..)) in typed(&text, |_| (0.0, 0.0)).into_iter().enumerate() {
            if index % 10 == 9 {
                careless.push(("q".to_owned(), hand(200.0, 0.4), 100.0));
                careless.extend((0..20).map(|_| ("\u{8}".to_owned(), 33.0, 0.0)));
            }
            careless.push((key, hand(200.0, 0.4), hand(105.0, 0.2)));
        }
        honest.push(("holding Backspace down", careless));

        for (who, keys) in honest {
            if let Err(refusal) = verdict(&text, &keys) {
                panic!("{who}: {refusal:?}");
            }
        }
    }

    #[test]
    fn refuses_what_no_hand_types() {
        let text = TEXT.repeat(5);
        let refused = |times: &mut dyn FnMut(usize) -> (f64, f64)| {
            verdict(&text, &typed(&text, times)).expect_err("no hand types so")
        };
        // The text pasted, or typed at thirty letters a second.
        assert_eq!(refused(&mut |_| (0.0, 0.0)), Refusal::Speed);
        let mut hand = person(1);
        assert_eq!(refused(&mut |_| (hand(32.0, 0.3), 90.0)), Refusal::Speed);
        // A program that waits, with a timer that is late now and then.
        let late = |index: usize| f64::from(u8::from(index.is_multiple_of(3)));
        assert_eq!(
            refused(&mut |index| (100.0 + late(index), 0.0)),
            Refusal::Rhythm
        );
        let mut hand = person(2);
        assert_eq!(
            refused(&mut |index| (hand(150.0, 0.4), 50.0 + late(index))),
            Refusal::Rhythm
        );
    }

    #[test]
    fn believes_only_the_text_and_the_score_of_the_log() {
        let text = TEXT.repeat(5);
        let mut hand = person(3);
        let keys = typed(&text, |_| (hand(200.0, 0.4), hand(105.0, 0.2)));
        let mut run = run_of(&text, "flow", &keys);
        let honest = score(&text, &run);
        run.score = honest.clone();
        let checked = check(&run, &run.lines).expect("an honest run");
        assert_eq!(checked.strokes.len(), checked.replay.presses.len());

        assert_eq!(
            check(&run, &["Il cane".to_owned()]).err(),
            Some(Refusal::Text)
        );
        for (field, value) in [
            ("typed", json!(1)),
            ("right", json!(299)),
            ("kept", json!(1)),
            ("time", json!(1000)),
            ("version", json!(2)),
        ] {
            run.score[field] = value;
            assert_eq!(
                check(&run, &run.lines).err(),
                Some(Refusal::Score),
                "{field}"
            );
            run.score = honest.clone();
        }
        run.keys = None;
        assert_eq!(check(&run, &run.lines).err(), Some(Refusal::Keys));
    }

    #[test]
    #[ignore = "only a release build is fast: pnpm compare"]
    fn a_thousand_runs_take_no_time() {
        let text = TEXT.repeat(5);
        let mut hand = person(5);
        let runs: Vec<_> = (0..1000)
            .map(|_| {
                let mut keys = typed(&text, |_| (hand(200.0, 0.4), hand(105.0, 0.2)));
                for key in &mut keys {
                    // Four in a hundred.
                    if hand(100.0, 1.0) > 275.0 {
                        "x".clone_into(&mut key.0);
                    }
                }
                let mut run = run_of(&text, "flow", &keys);
                run.score = score(&text, &run);
                run
            })
            .collect();
        // A slow result is measured again: a busy machine is slow now and then.
        let measure = |_| {
            let start = Instant::now();
            for run in &runs {
                check(run, &run.lines).expect("an honest run");
            }
            start.elapsed()
        };
        let took = (0..10).map(measure).min().expect("some measures");
        println!("a thousand runs of 300 letters take {took:?}");
        assert!(took < Duration::from_millis(200));
    }

    /// As many keys as a log can hold, on one word without an end: what looks back at the word has
    /// to do it without going through it every time.
    #[test]
    #[ignore = "only a release build is fast: pnpm compare"]
    fn a_log_made_to_be_slow_is_not() {
        let text = "a".repeat(250_000);
        for (manner, wrong) in [(Manner::Flow, " "), (Manner::Word, "\u{8}")] {
            let keys = iter::repeat_n("a", 115_000).chain(iter::repeat_n(wrong, 115_000));
            let strokes: Vec<_> = (0..)
                .zip(keys)
                .map(|(index, key)| Stroke {
                    key: key.to_owned(),
                    at: 500 * index,
                    hold: 0,
                })
                .collect();
            let start = Instant::now();
            replay(&text, manner, &strokes, Glue::Space);
            let took = start.elapsed();
            println!("230,000 keys in {manner:?} take {took:?}");
            assert!(took < Duration::from_secs(1));
        }
    }
}
