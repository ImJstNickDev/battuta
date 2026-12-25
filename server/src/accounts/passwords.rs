//! Passwords: which ones are allowed, and their hashes.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex, PoisonError},
    time::Duration,
};

use argon2::{
    Algorithm, Argon2, Params, Version,
    password_hash::{PasswordHasher as _, PasswordVerifier as _, phc::PasswordHash},
};
use icu_normalizer::ComposingNormalizerBorrowed;
use tokio::{sync::Semaphore, time::timeout};

use super::names;
use crate::{
    app::random,
    error::{Answer, ApiError},
    wire::ErrorCode,
};

const LONGEST: usize = 256;

/// Each takes 19 MB while it lasts, as much as the whole server at rest.
const AT_ONCE: usize = 2;
/// In line from one network, and no more: the others have to find a place too.
const LINE_EACH: usize = 20;
const LINE: Duration = Duration::from_millis(if cfg!(test) { 300 } else { 3_000 });

/// The same letters give the same password, however the keyboard put them together.
fn normal(text: &str) -> String {
    ComposingNormalizerBorrowed::new_nfc()
        .normalize(text)
        .into_owned()
}

/// Whether somebody with this name can have this password. Length and common ones: any other
/// rule makes people choose worse.
pub fn allowed(text: &str, name: &str, shortest: u8) -> Result<(), ErrorCode> {
    let password = normal(text);
    if !(usize::from(shortest)..=LONGEST).contains(&password.chars().count())
        || names::fold(&password) == names::fold(name)
        || is_common(&password.to_lowercase())
    {
        return Err(ErrorCode::WeakPassword);
    }
    Ok(())
}

/// The list opens when it is needed, a few times in the life of an account.
fn is_common(password: &str) -> bool {
    // What `gzip --no-name` writes before the data has always ten bytes.
    let packed = &include_bytes!("common-passwords.txt.gz")[10..];
    let list = miniz_oxide::inflate::decompress_to_vec(packed).expect("a whole list");
    list.split(|byte| *byte == b'\n')
        .any(|common| common == password.as_bytes())
}

#[derive(Debug, PartialEq, Eq)]
pub enum Check {
    Wrong,
    Right,
    /// Right, and here is its hash with the numbers of today.
    Renewed(String),
}

pub struct Hasher {
    permits: Arc<Semaphore>,
    /// How many are in line, for each network.
    line: Mutex<HashMap<String, usize>>,
}

/// Somebody in line. Whoever has had enough of waiting leaves the line too.
struct Waiting<'a> {
    hasher: &'a Hasher,
    network: &'a str,
}

impl Drop for Waiting<'_> {
    fn drop(&mut self) {
        let mut line = self.hasher.line();
        if let Some(count) = line.get_mut(self.network) {
            *count -= 1;
            if *count == 0 {
                line.remove(self.network);
            }
        }
    }
}

impl Default for Hasher {
    fn default() -> Self {
        Self {
            permits: Arc::new(Semaphore::new(AT_ONCE)),
            line: Mutex::default(),
        }
    }
}

impl Hasher {
    pub async fn hash(&self, network: &str, password: &str) -> Answer<String> {
        let password = normal(password);
        self.run(network, move || hash(&password)).await
    }

    /// Takes as long when nobody has that name: then `stored` is nothing.
    pub async fn check(
        &self,
        network: &str,
        password: &str,
        stored: Option<String>,
    ) -> Answer<Check> {
        let password = normal(password);
        self.run(network, move || {
            let Some(stored) = stored else {
                return hash(&password).map(|_| Check::Wrong);
            };
            let stored = PasswordHash::new(&stored)?;
            match argon2().verify_password(password.as_bytes(), &stored) {
                Ok(()) if is_current(&stored) => Ok(Check::Right),
                Ok(()) => hash(&password).map(Check::Renewed),
                Err(argon2::password_hash::Error::PasswordInvalid) => Ok(Check::Wrong),
                Err(error) => Err(error),
            }
        })
        .await
    }

    /// Takes every place, as a crowd that signs in does.
    #[cfg(test)]
    pub async fn hold(&self) -> tokio::sync::OwnedSemaphorePermit {
        let all = u32::try_from(AT_ONCE).expect("a small number");
        let permits = Arc::clone(&self.permits).acquire_many_owned(all).await;
        permits.expect("an open semaphore")
    }

    fn line(&self) -> std::sync::MutexGuard<'_, HashMap<String, usize>> {
        self.line.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn wait<'a>(&'a self, network: &'a str) -> Answer<Waiting<'a>> {
        let mut line = self.line();
        let count = line.entry(network.to_owned()).or_default();
        if *count == LINE_EACH {
            return Err(ApiError::Wait(2));
        }
        *count += 1;
        Ok(Waiting {
            hasher: self,
            network,
        })
    }

    async fn run<T: Send + 'static>(
        &self,
        network: &str,
        work: impl FnOnce() -> argon2::password_hash::Result<T> + Send + 'static,
    ) -> Answer<T> {
        let failed = |error: &dyn std::fmt::Display| ApiError::Internal(error.to_string());
        let waiting = self.wait(network)?;
        let permit = timeout(LINE, Arc::clone(&self.permits).acquire_owned())
            .await
            .map_err(|_| ApiError::Wait(2))?
            .map_err(|error| failed(&error))?;
        drop(waiting);
        // The permit goes with the work, which continues after its client has left.
        tokio::task::spawn_blocking(move || {
            let _permit = permit;
            work()
        })
        .await
        .map_err(|error| failed(&error))?
        .map_err(|error| failed(&error))
    }
}

fn argon2() -> Argon2<'static> {
    // 19 MB, two passes: docs/research/backend.md.
    let params = Params::new(19_456, 2, 1, None).expect("valid numbers");
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
}

fn hash(password: &str) -> argon2::password_hash::Result<String> {
    let hash = argon2().hash_password_with_salt(password.as_bytes(), &random::<16>())?;
    Ok(hash.to_string())
}

fn is_current(stored: &PasswordHash) -> bool {
    let numbers = |params: &Params| (params.m_cost(), params.t_cost(), params.p_cost());
    stored.algorithm.as_str() == Algorithm::Argon2id.as_str()
        && Params::try_from(stored)
            .is_ok_and(|params| numbers(&params) == numbers(argon2().params()))
}

/// As an older release would have written it.
#[cfg(test)]
pub fn weaker_hash(password: &str) -> String {
    let params = Params::new(8_192, 1, 1, None).expect("valid numbers");
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_with_salt(password.as_bytes(), &[7; 16])
        .expect("a hash")
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn one_network_does_not_take_the_whole_line() {
        let hasher = Hasher::default();
        let others = hasher.hold().await;
        let crowd: Vec<_> = (0..LINE_EACH)
            .map(|_| hasher.wait("a").expect("a place"))
            .collect();
        let start = std::time::Instant::now();
        assert!(matches!(hasher.hash("a", "").await, Err(ApiError::Wait(2))));
        assert!(start.elapsed() < LINE, "at once");
        assert!(hasher.wait("b").is_ok(), "somebody else");
        drop((crowd, others));
        hasher.hash("a", "").await.expect("a hash");
        assert!(hasher.line().is_empty());
    }

    #[test]
    fn length_counts_letters_and_not_bytes() {
        let eight = "è un perù";
        assert_eq!(allowed(eight, "nico", 9), Ok(()));
        assert_eq!(allowed(eight, "nico", 10), Err(ErrorCode::WeakPassword));
        // The same nine letters, with the accents on their own.
        let apart = "e\u{300} un peru\u{300}";
        assert_eq!(allowed(apart, "nico", 10), Err(ErrorCode::WeakPassword));
        assert_eq!(allowed(&"aè".repeat(128), "nico", 15), Ok(()));
        assert!(allowed(&"aè".repeat(129), "nico", 15).is_err());
    }

    #[test]
    fn common_ones_and_the_name_are_refused() {
        for bad in [
            "123456789012345",
            "PasswordPassword",
            "qwertyuiopasdfgh",
            "Giovanni Battista",
            "giovanni BATTISTA",
        ] {
            assert!(allowed(bad, "Giovanni Battista", 8).is_err(), "{bad}");
        }
        assert_eq!(allowed("four slow green snails", "nico", 15), Ok(()));
    }

    #[tokio::test]
    async fn old_hashes_are_renewed() {
        let hasher = Hasher::default();
        let old = weaker_hash("perché");
        let check = hasher.check("a", "perche\u{301}", Some(old.clone())).await;
        let Ok(Check::Renewed(new)) = check else {
            panic!("not renewed: {check:?}");
        };
        let again = hasher.check("a", "perché", Some(new.clone())).await;
        assert_eq!(again.expect("an answer"), Check::Right);
        for stored in [Some(old), Some(new), None] {
            let wrong = hasher.check("a", "perche", stored).await;
            assert_eq!(wrong.expect("an answer"), Check::Wrong);
        }
    }
}
