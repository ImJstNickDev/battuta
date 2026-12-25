//! The raw key log. `docs/architecture.md` has its format.

use miniz_oxide::inflate::decompress_to_vec_with_limit;
use serde::Deserialize;

use super::replay::to_tenths;

/// The longest JSON: hours of typing. A small file can hide a huge one.
const LONGEST: usize = 2 << 20;

/// One key press.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stroke {
    /// The character that it typed, or Backspace, or the one that erases a word.
    pub key: String,
    /// Tenths of a millisecond since the first press.
    pub at: u64,
    /// Tenths of a millisecond that the key stayed down, or 0 when nobody knows.
    pub hold: u64,
}

#[derive(Deserialize)]
struct Columns {
    k: Vec<String>,
    t: Vec<f64>,
    h: Vec<f64>,
}

/// The strokes of a key log compressed with raw deflate, as the database keeps it. Nothing if it is
/// broken, or if a time goes back: the browser writes how much passed since the press before.
pub fn unpack(packed: &[u8]) -> Option<Vec<Stroke>> {
    let json = decompress_to_vec_with_limit(packed, LONGEST).ok()?;
    let Columns { k, t, h } = serde_json::from_slice(&json).ok()?;
    if (k.len(), k.len()) != (t.len(), h.len()) {
        return None;
    }
    let mut now = 0_u64;
    k.into_iter()
        .zip(t.into_iter().zip(h))
        .map(|(key, (since, hold))| {
            now = now.checked_add(to_tenths(since)?)?;
            Some(Stroke {
                key,
                at: now,
                hold: to_tenths(hold)?,
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    use miniz_oxide::deflate::compress_to_vec;

    use super::*;

    fn log(json: &str) -> Option<Vec<Stroke>> {
        unpack(&compress_to_vec(json.as_bytes(), 6))
    }

    #[test]
    fn reads_what_the_browser_packs() {
        // Made by `pack` in web/src/engine/log.ts.
        let packed = "q1bKVrKKVjq8QklHKSZJSUfpw/yJvR/m9+9VitVRKlGyijbQMbQw0jPWMbSI1VHKULKKtjTTM9Qx0DE0iq0FAA==";
        let packed = STANDARD.decode(packed).expect("Base64");
        let strokes = [("è", 0, 961), ("\u{8}", 1823, 0), ("👍🏽", 2003, 120)];
        let strokes = strokes.map(|(key, at, hold)| Stroke {
            key: key.to_owned(),
            at,
            hold,
        });
        assert_eq!(unpack(&packed).as_deref(), Some(&strokes[..]));
    }

    #[test]
    fn refuses_a_broken_log() {
        assert!(log(r#"{"k":["a","b"],"t":[0,120.5],"h":[80,0]}"#).is_some());
        for broken in [
            "",
            r#"{"k":["a"]}"#,
            r#"{"k":["a","b"],"t":[0],"h":[80,0]}"#,
            r#"{"k":["a","b"],"t":[0,1],"h":[80]}"#,
            r#"{"k":["a","b"],"t":[0,-1],"h":[80,0]}"#,
            r#"{"k":["a","b"],"t":[0,1],"h":[80,-3]}"#,
            r#"{"k":["a","b"],"t":[0,1e30],"h":[80,0]}"#,
        ] {
            assert_eq!(log(broken), None, "{broken}");
        }
        assert_eq!(unpack(b"not deflate"), None);
        // A few kilobytes that would fill the memory.
        let bomb = format!(r#"{{"k":[],"t":[],"h":[{}]}}"#, " ".repeat(3 << 20));
        assert_eq!(log(&bomb), None);
    }
}
