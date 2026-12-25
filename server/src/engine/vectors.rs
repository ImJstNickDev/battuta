//! The examples that both engines have to agree on. Those in `shared/vectors` run at every test.
//! `pnpm compare` lets the browser's engine make many more, and checks them with
//! `the_same_as_the_browser_by_chance`.

use std::{env, fs, path::Path};

use serde::Deserialize;
use serde_json::{Value, json};

use super::{
    Practice,
    calendar::{Day, Season},
    log::Stroke,
    points::{earned, level},
    ranks::{RankState, Standing, rank},
    replay::{Score, replay, to_tenths},
    streak::{DayState, Streak, streak},
    typing::{Did, Glue, Manner, Mark},
};
use crate::wire::ExamRecord;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Typed {
    name: String,
    text: String,
    manner: Manner,
    glue: Glue,
    strokes: Vec<(String, f64, f64)>,
    presses: String,
    marks: String,
    slipped: Vec<usize>,
    reached: u32,
    score: Score,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Game {
    calendar: Vec<Value>,
    distances: Vec<Distance>,
    levels: Vec<Reached>,
    points: Vec<Earned>,
    streaks: Vec<Kept>,
    ranks: Vec<Ranked>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Distance {
    from: Day,
    to: Day,
    days: i32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Reached {
    points: u64,
    want: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Earned {
    name: String,
    runs: Vec<Value>,
    want: u64,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Kept {
    name: String,
    today: Day,
    runs: Vec<Value>,
    events: Vec<Value>,
    want: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Ranked {
    name: String,
    language: String,
    layout: String,
    today: Day,
    exams: Vec<ExamRecord>,
    want: Value,
}

fn read<'a, T: Deserialize<'a>>(json: &'a str) -> T {
    serde_json::from_str(json).expect("examples of the shape that the browser writes")
}

fn typing(json: &str) -> usize {
    let cases: Vec<Typed> = read(json);
    for case in &cases {
        let tenths = |time| to_tenths(time).expect("a time");
        let strokes: Vec<_> = case
            .strokes
            .iter()
            .map(|(key, at, hold)| Stroke {
                key: key.clone(),
                at: tenths(*at),
                hold: tenths(*hold),
            })
            .collect();
        let replay = replay(&case.text, case.manner, &strokes, case.glue);

        let marks: String = replay
            .marks
            .iter()
            .map(|mark| match mark {
                Mark::Untouched => '0',
                Mark::Right => '1',
                Mark::Wrong => '2',
                Mark::Corrected => '3',
            })
            .collect();
        let presses: Vec<_> = replay
            .presses
            .iter()
            .map(|press| {
                let did = match press.did {
                    Did::Right => 'r',
                    Did::Wrong => 'w',
                    Did::Held => 'h',
                    Did::Erased => 'e',
                };
                press
                    .cell
                    .map_or(did.to_string(), |cell| format!("{did}{cell}"))
            })
            .collect();
        let slipped = replay.slipped.iter().enumerate();
        let slipped: Vec<_> = slipped
            .filter(|(_, wrong)| **wrong)
            .map(|(cell, _)| cell)
            .collect();
        let got = (
            marks,
            presses.join(" "),
            slipped,
            replay.score.typed,
            replay.score,
        );
        let want = (
            &case.marks,
            &case.presses,
            &case.slipped,
            case.reached,
            case.score,
        );
        assert_eq!(
            (&got.0, &got.1, &got.2, got.3, got.4),
            want,
            "{}: {:?} in {:?}, keys {:?}",
            case.name,
            case.text,
            case.manner,
            case.strokes.iter().map(|(key, ..)| key).collect::<Vec<_>>(),
        );
    }
    cases.len()
}

fn game(json: &str) -> usize {
    let Game {
        calendar,
        distances,
        levels,
        points,
        streaks,
        ranks,
    } = read(json);
    let cases = [points.len(), streaks.len(), ranks.len()].iter().sum();

    for want in &calendar {
        let day: Day = Day::deserialize(&want["day"]).expect("a day");
        let got = json!({
            "day": day.to_string(),
            "week": day.week().to_string(),
            "monday": day.monday().to_string(),
            "season": season(day.season()),
        });
        assert_eq!(got, *want);
    }
    for Distance { from, to, days } in distances {
        assert_eq!(from.until(to), days);
        assert_eq!(from.plus(days), to);
    }
    for Reached { points, want } in levels {
        let level = level(points);
        // The last bit is lost when the file is read, not when the level is worked out.
        let share = want["share"].as_f64().expect("a share");
        assert!((level.share - share).abs() < 1e-12, "{points} points");
        let mut got = json!({
            "number": level.number,
            "name": level.name,
            "missing": level.missing,
            "share": want["share"],
        });
        if let Some(opens) = level.opens {
            got["opens"] = json!(opens);
        }
        assert_eq!(got, want, "{points} points");
    }
    for Earned { name, runs, want } in points {
        assert_eq!(earned(&practice(&runs)), want, "{name}");
    }
    for Kept {
        name,
        today,
        runs,
        events,
        want,
    } in streaks
    {
        let bought = events
            .iter()
            .filter(|event| event["item"] == "pause")
            .map(|event| Day::deserialize(&event["day"]).expect("a day"));
        let got = streak(&practice(&runs), bought, today);
        assert_eq!(streak_json(&got), want, "{name}");
    }
    for Ranked {
        name,
        language,
        layout,
        today,
        exams,
        want,
    } in ranks
    {
        let got = rank(&exams, &language, &layout, today);
        assert_eq!(rank_json(&got), want, "{name}");
    }
    cases
}

fn practice(runs: &[Value]) -> Vec<Practice> {
    runs.iter()
        .map(|run| {
            let mut score = run.clone();
            // The rules of the game do not look at it.
            score["kept"] = json!(0);
            Practice {
                day: Day::deserialize(&run["day"]).expect("a day"),
                place: run["place"].as_str().expect("a place").to_owned(),
                score: serde_json::from_value(score).expect("a score"),
            }
        })
        .collect()
}

fn season(season: Season) -> Value {
    json!({
        "id": season.to_string(),
        "from": season.first().to_string(),
        "to": season.last().to_string(),
    })
}

fn streak_json(streak: &Streak) -> Value {
    let week = streak.week.map(|(day, state)| {
        let state = match state {
            DayState::Done => "done",
            DayState::Paused => "paused",
            DayState::Repaired => "repaired",
            DayState::Missed => "missed",
            DayState::Today => "today",
            DayState::Later => "later",
        };
        json!({"day": day.to_string(), "state": state})
    });
    let mut all = json!({
        "days": streak.days,
        "longest": streak.longest,
        "today": streak.today,
        "pauses": streak.pauses,
        "week": week,
    });
    if let Some((day, days)) = streak.repair {
        all["repair"] = json!({"day": day.to_string(), "days": days});
    }
    all
}

fn rank_json(state: &RankState) -> Value {
    let standing = |Standing { rank, division }| json!({"rank": rank, "division": division});
    let past = state
        .past
        .iter()
        .map(|(season, best)| json!({"season": season.to_string(), "standing": standing(*best)}));
    let mut all = json!({
        "season": season(state.season),
        "placement": state.placement,
        "past": past.collect::<Vec<_>>(),
    });
    if let Some(reached) = state.standing {
        all["standing"] = standing(reached);
    }
    if let Some(next) = &state.next {
        all["next"] = json!({
            "standing": standing(next.standing),
            "speed": next.speed,
            "passage": next.passage,
            "tries": next.tries,
        });
    }
    all
}

#[test]
fn types_the_shared_examples_in_the_same_way() {
    assert!(typing(include_str!("../../../shared/vectors/typing.json")) > 145);
}

#[test]
fn plays_by_the_same_rules() {
    assert!(game(include_str!("../../../shared/vectors/game.json")) > 70);
}

#[test]
#[ignore = "pnpm compare makes the examples"]
fn the_same_as_the_browser_by_chance() {
    let folder = env::var("BATTUTA_CASES").expect("the folder with the examples");
    let file = |name| fs::read_to_string(Path::new(&folder).join(name)).expect("the examples");
    println!("{} texts typed", typing(&file("typing.json")));
    println!("{} games", game(&file("game.json")));
}
