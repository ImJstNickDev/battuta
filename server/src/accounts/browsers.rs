//! Browsers in which somebody has signed in before. Strangers who guess a password make its person
//! wait, and these have a count of their own: nobody can keep people out of their own browser.

use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use sha2::{Digest as _, Sha256};

use crate::app::random;

/// A cookie that stays after signing out: random bytes, and a seal that only the server can make,
/// with the hash of a password. It is worth nothing to anybody else, nor after a new password.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Mark {
    id: [u8; 16],
    seal: [u8; 32],
}

impl Mark {
    fn of(id: [u8; 16], stored: &str) -> Self {
        let seal = Sha256::new()
            .chain_update(b"browser")
            .chain_update(id)
            .chain_update(stored);
        Self {
            id,
            seal: seal.finalize().into(),
        }
    }

    pub fn new(stored: &str) -> Self {
        Self::of(random(), stored)
    }

    pub fn read(text: &str) -> Option<Self> {
        let bytes: [u8; 48] = URL_SAFE_NO_PAD.decode(text).ok()?.try_into().ok()?;
        Some(Self {
            id: *bytes.first_chunk()?,
            seal: *bytes.last_chunk()?,
        })
    }

    pub fn write(&self) -> String {
        URL_SAFE_NO_PAD.encode([&self.id[..], &self.seal].concat())
    }

    /// Whether it is of the person whose password has this hash.
    pub fn fits(&self, stored: &str) -> bool {
        *self == Self::of(self.id, stored)
    }

    /// What its failures are counted for. No name has a line feed.
    pub fn key(&self) -> String {
        format!("\nbrowser {}", URL_SAFE_NO_PAD.encode(self.id))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_mark_is_of_one_password() {
        let mark = Mark::new("hash");
        let read = Mark::read(&mark.write()).expect("a mark");
        assert_eq!(read, mark);
        assert!(read.fits("hash") && !read.fits("another"));
        let forged = Mark {
            id: random(),
            ..read
        };
        assert!(!forged.fits("hash"));
        for text in ["", "x", "é", &"A".repeat(63), &"A".repeat(68)] {
            assert_eq!(Mark::read(text), None);
        }
    }
}
