//! Hands that type, for the tests. The same seed gives the same person.

use base64::{Engine as _, engine::general_purpose::STANDARD};
use miniz_oxide::deflate::compress_to_vec;
use serde_json::{Value, json};

use crate::wire::RunRecord;

/// Gives numbers around a middle one, spread by a share of it, like the times of a hand.
pub fn person(seed: u64) -> impl FnMut(f64, f64) -> f64 {
    let mut state = seed;
    // The sum of a few even chances is nearly a bell.
    move |middle, share| {
        let sum: f64 = (0..12)
            .map(|_| {
                state = state
                    .wrapping_mul(6_364_136_223_846_793_005)
                    .wrapping_add(1_442_695_040_888_963_407);
                f64::from(u32::try_from(state >> 32).unwrap_or(0)) / f64::from(u32::MAX)
            })
            .sum();
        (middle * (1.0 + share * (sum - 6.0))).max(0.0).round()
    }
}

/// A key log out of keys, each with the milliseconds before it and those that it stays down.
pub fn pack(keys: &[(String, f64, f64)]) -> Vec<u8> {
    let log = json!({
        "k": keys.iter().map(|(key, ..)| key).collect::<Vec<_>>(),
        "t": keys.iter().map(|(_, gap, _)| gap).collect::<Vec<_>>(),
        "h": keys.iter().map(|(.., hold)| hold).collect::<Vec<_>>(),
    });
    // The browser writes `200`, and Rust `200.0`.
    let log = log.to_string().replace(".0,", ",").replace(".0]", "]");
    compress_to_vec(log.as_bytes(), 6)
}

/// A run without its score.
pub fn run_of(text: &str, manner: &str, keys: &[(String, f64, f64)]) -> RunRecord {
    RunRecord {
        id: "019b5a3c-0000-7000-8000-000000000001".to_owned(),
        at: 1_798_200_000_000,
        day: "2026-12-25".to_owned(),
        place: "test:60s".to_owned(),
        language: "it".to_owned(),
        layout: "it".to_owned(),
        lines: vec![text.to_owned()],
        glue: " ".to_owned(),
        manner: manner.to_owned(),
        score: Value::Null,
        grain: 1.0,
        keys: Some(STANDARD.encode(pack(keys))),
    }
}
