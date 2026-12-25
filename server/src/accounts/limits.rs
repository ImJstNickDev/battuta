//! Brakes on whoever guesses. They live in memory: a restart lets everybody try again.

use std::{
    collections::HashMap,
    convert::Infallible,
    future::{Future, ready},
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::{Mutex, PoisonError},
};

use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{HeaderMap, header, request::Parts},
};

use crate::{app::App, guard};

/// Milliseconds after which one failure is forgotten.
const EASE: i64 = 60_000;
/// Seconds. Longer would let anybody keep somebody else out of their own account.
const LONGEST_WAIT: u32 = 60;
const ROOM: usize = 10_000;
const LONGEST_KEY: usize = 64;

/// The first failures are free, then every wait is twice as long as the one before.
pub struct Brake {
    free: u32,
    tries: Mutex<HashMap<String, Tries>>,
}

struct Tries {
    /// Failures not forgotten yet, at the time of the last one.
    level: f64,
    at: i64,
}

impl Tries {
    fn level(&self, now: i64) -> f64 {
        #[allow(clippy::cast_precision_loss)]
        let forgotten = (now - self.at).max(0) as f64 / EASE as f64;
        (self.level - forgotten).max(0.0)
    }

    fn wait(&self, free: u32) -> u32 {
        // The time between two tries must not turn five of them into four and something.
        let over = self.level.round() - f64::from(free);
        if over < 0.0 {
            return 0;
        }
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let doublings = over.min(16.0) as u32;
        LONGEST_WAIT.min(2 << doublings)
    }
}

impl Brake {
    pub fn new(free: u32) -> Self {
        Self {
            free,
            tries: Mutex::default(),
        }
    }

    /// Counts a try before it is made: a hundred at once must not all find the way free.
    /// The error is how many seconds to wait.
    pub fn count(&self, key: &str, now: i64) -> Result<(), u32> {
        let mut tries = self.lock();
        let key = cut(key);
        if tries.len() >= ROOM && !tries.contains_key(key) {
            tries.retain(|_, tries| tries.level(now) > 0.0);
            if tries.len() >= ROOM {
                let oldest = tries.iter().min_by_key(|(_, tries)| tries.at);
                if let Some(oldest) = oldest.map(|(key, _)| key.clone()) {
                    tries.remove(&oldest);
                }
            }
        }
        let known = tries.entry(key.to_owned()).or_insert(Tries {
            level: 0.0,
            at: now,
        });
        let left = known.at + i64::from(known.wait(self.free)) * 1000 - now;
        if left > 0 {
            return Err(u32::try_from((left + 999) / 1000).unwrap_or(LONGEST_WAIT));
        }
        *known = Tries {
            level: known.level(now) + 1.0,
            at: now,
        };
        Ok(())
    }

    /// Takes a try back, because it was not a failure.
    pub fn forgive(&self, key: &str) {
        if let Some(known) = self.lock().get_mut(cut(key)) {
            known.level = (known.level - 1.0).max(0.0);
        }
    }

    pub fn clear(&self, key: &str) {
        self.lock().remove(cut(key));
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, Tries>> {
        self.tries.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Whoever asks chooses the key: it must not fill the memory.
fn cut(key: &str) -> &str {
    key.char_indices()
        .nth(LONGEST_KEY)
        .map_or(key, |(end, _)| &key[..end])
}

/// The browser that is asking, signed in or not.
pub struct Client {
    /// Who the limits count: an address, or the network of one for IP version 6.
    pub address: String,
    /// `User-Agent`, as it came.
    pub agent: String,
    /// The session of its cookie, valid or not.
    pub session: Option<[u8; 32]>,
}

impl FromRequestParts<App> for Client {
    type Rejection = Infallible;

    fn from_request_parts(
        parts: &mut Parts,
        app: &App,
    ) -> impl Future<Output = Result<Self, Infallible>> {
        let peer = parts
            .extensions
            .get::<ConnectInfo<SocketAddr>>()
            .map_or(Ipv4Addr::LOCALHOST.into(), |info| info.0.ip());
        let agent = parts.headers.get(header::USER_AGENT);
        ready(Ok(Self {
            address: counted(address(peer, &parts.headers)),
            agent: agent
                .and_then(|agent| agent.to_str().ok())
                .unwrap_or_default()
                .to_owned(),
            session: guard::session(app, &parts.headers),
        }))
    }
}

/// A proxy adds the address that it sees after those that the browser claims to have, so only
/// the last one is true; and only when it comes from a proxy, which is on a network of ours.
fn address(peer: IpAddr, headers: &HeaderMap) -> IpAddr {
    let peer = peer.to_canonical();
    if !is_private(peer) {
        return peer;
    }
    headers
        .get_all("x-forwarded-for")
        .iter()
        .next_back()
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.rsplit(',').next())
        .and_then(|last| last.trim().parse::<IpAddr>().ok())
        .map_or(peer, |address| address.to_canonical())
}

fn is_private(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(address) => {
            // Private networks between providers and their customers, also used by VPNs.
            let shared = matches!(address.octets(), [100, 64..=127, ..]);
            address.is_private() || address.is_loopback() || address.is_link_local() || shared
        }
        IpAddr::V6(address) => {
            address.is_loopback() || address.is_unique_local() || address.is_unicast_link_local()
        }
    }
}

/// Whoever has one address of version 6 usually has the whole network around it.
fn counted(address: IpAddr) -> String {
    match address {
        IpAddr::V4(address) => address.to_string(),
        IpAddr::V6(address) => {
            let [a, b, c, d, ..] = address.segments();
            format!("{a:x}:{b:x}:{c:x}:{d:x}")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_grow_and_pass() {
        let brake = Brake::new(3);
        for _ in 0..3 {
            assert_eq!(brake.count("a", 0), Ok(()));
        }
        assert_eq!(brake.count("a", 0), Err(2));
        assert_eq!(brake.count("a", 1_001), Err(1));
        assert_eq!(brake.count("b", 0), Ok(()), "somebody else");
        assert_eq!(brake.count("a", 2_000), Ok(()));
        assert_eq!(brake.count("a", 2_000), Err(4));
        let mut now = 2_000;
        for _ in 0..20 {
            now += 60_000;
            assert_eq!(brake.count("a", now), Ok(()), "never more than a minute");
        }
        let later = now + 10 * EASE;
        for _ in 0..3 {
            assert_eq!(brake.count("a", later), Ok(()), "forgotten");
        }
    }

    #[test]
    fn a_wait_does_not_grow_while_somebody_insists() {
        let brake = Brake::new(1);
        assert_eq!(brake.count("a", 0), Ok(()));
        for _ in 0..50 {
            assert_eq!(brake.count("a", 0), Err(2));
        }
    }

    #[test]
    fn what_was_not_a_failure_does_not_count() {
        let brake = Brake::new(1);
        for _ in 0..50 {
            assert_eq!(brake.count("a", 0), Ok(()));
            brake.forgive("a");
        }
    }

    #[test]
    fn strangers_do_not_fill_the_memory() {
        let brake = Brake::new(1);
        for number in 0..ROOM + 50 {
            brake
                .count(&format!("{number:9}").repeat(100), 0)
                .expect("the first try");
        }
        assert_eq!(brake.lock().len(), ROOM);
        assert!(brake.lock().keys().all(|key| key.len() <= LONGEST_KEY));
    }

    #[test]
    fn only_a_proxy_of_ours_says_where_a_request_comes_from() {
        let seen = |peer: &str, forwarded: &'static str| {
            let mut headers = HeaderMap::new();
            headers.insert("x-forwarded-for", forwarded.parse().expect("a header"));
            counted(address(peer.parse().expect("an address"), &headers))
        };
        assert_eq!(seen("172.18.0.2", "203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("172.18.0.2", "1.1.1.1, 203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("::ffff:172.18.0.2", "203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("198.51.100.7", "203.0.113.9"), "198.51.100.7");
        assert_eq!(seen("172.18.0.2", "nonsense"), "172.18.0.2");
        assert_eq!(seen("fd00::2", "2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
    }
}
