//! Brakes on whoever guesses. They live in memory: a restart lets everybody try again.

use std::{
    collections::HashMap,
    convert::Infallible,
    future::{Future, ready},
    net::{IpAddr, Ipv4Addr, SocketAddr},
    sync::Mutex,
};

use axum::{
    extract::{ConnectInfo, FromRequestParts},
    http::{HeaderMap, header, request::Parts},
};

use super::browsers::Mark;
use crate::{
    app::{App, lock},
    guard,
};

/// Milliseconds after which one failure is forgotten.
const EASE: i64 = 60_000;
/// Seconds. Longer would let anybody keep somebody else out of their own account.
const LONGEST_WAIT: u32 = 60;
const ROOM: usize = 10_000;
const LONGEST_KEY: usize = 64;

/// The first failures are free, then every wait is twice as long as the one before.
pub struct Brake {
    free: u32,
    clock: fn() -> i64,
    tries: Mutex<HashMap<String, Tries>>,
}

#[derive(Clone, Copy, PartialEq)]
struct Tries {
    /// Failures not forgotten yet, at the time of the last one.
    level: f64,
    at: i64,
}

/// A try that was counted, for whoever has to take it back.
pub struct Try {
    key: String,
    before: Tries,
    after: Tries,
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
    pub fn new(free: u32, clock: fn() -> i64) -> Self {
        Self {
            free,
            clock,
            tries: Mutex::default(),
        }
    }

    /// Counts a try before it is made: a hundred at once must not all find the way free.
    /// The error is how many seconds to wait.
    pub fn count(&self, key: &str) -> Result<Try, u32> {
        self.count_at(key, (self.clock)())
    }

    pub fn count_at(&self, key: &str, now: i64) -> Result<Try, u32> {
        let mut tries = lock(&self.tries);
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
        // The clock was ahead, and somebody has put it right.
        known.at = known.at.min(now);
        let left = known.at + i64::from(known.wait(self.free)) * 1000 - now;
        if left > 0 {
            return Err(u32::try_from((left + 999) / 1000).unwrap_or(LONGEST_WAIT));
        }
        let before = *known;
        *known = Tries {
            level: known.level(now) + 1.0,
            at: now,
        };
        Ok(Try {
            key: key.to_owned(),
            before,
            after: *known,
        })
    }

    /// Takes a try back, because it was not a failure: whoever comes next finds what this one had
    /// found. The failures of the others stay, or their waits would say who signs in, and when.
    pub fn forgive(&self, made: &Try) {
        if let Some(known) = lock(&self.tries).get_mut(&made.key) {
            if *known == made.after {
                *known = made.before;
            } else {
                known.level = (known.level - 1.0).max(0.0);
            }
        }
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
    /// The same, but for version 6 it is all that one customer can have: to count what costs, and
    /// not who guesses.
    pub network: String,
    /// The address came from a proxy, and is not one of the internet.
    pub hidden: bool,
    /// `User-Agent`, as it came.
    pub agent: String,
    /// The session of its cookie, valid or not.
    pub session: Option<[u8; 32]>,
    /// Says who has signed in here before.
    pub mark: Option<Mark>,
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
        let address = address(peer, &parts.headers);
        ready(Ok(Self {
            address: counted(address, 4),
            network: counted(address, 3),
            hidden: address != peer.to_canonical() && is_private(address),
            agent: agent
                .and_then(|agent| agent.to_str().ok())
                .unwrap_or_default()
                .to_owned(),
            session: guard::session(app, &parts.headers),
            mark: guard::mark(app, &parts.headers),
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

/// Whoever has one address of version 6 usually has the whole network around it: `groups` says how
/// large it is.
fn counted(address: IpAddr, groups: usize) -> String {
    match address {
        IpAddr::V4(address) => address.to_string(),
        IpAddr::V6(address) => {
            let network = &address.segments()[..groups];
            let network: Vec<_> = network.iter().map(|group| format!("{group:x}")).collect();
            network.join(":")
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn waits_grow_and_pass() {
        let brake = Brake::new(3, || 0);
        let count = |key, now| brake.count_at(key, now).map(drop);
        for _ in 0..3 {
            assert_eq!(count("a", 0), Ok(()));
        }
        assert_eq!(count("a", 0), Err(2));
        assert_eq!(count("a", 1_001), Err(1));
        assert_eq!(count("b", 0), Ok(()), "somebody else");
        assert_eq!(count("a", 2_000), Ok(()));
        assert_eq!(count("a", 2_000), Err(4));
        let mut now = 2_000;
        for _ in 0..20 {
            now += 60_000;
            assert_eq!(count("a", now), Ok(()), "never more than a minute");
        }
        let later = now + 10 * EASE;
        for _ in 0..3 {
            assert_eq!(count("a", later), Ok(()), "forgotten");
        }
    }

    #[test]
    fn a_wait_does_not_grow_while_somebody_insists() {
        let brake = Brake::new(1, || 0);
        assert!(brake.count_at("a", 0).is_ok());
        for _ in 0..50 {
            assert_eq!(brake.count_at("a", 0).map(drop), Err(2));
        }
    }

    #[test]
    fn what_was_not_a_failure_does_not_count() {
        let brake = Brake::new(1, || 0);
        let try_at = |key, now| brake.count_at(key, now).expect("a free try");
        for _ in 0..50 {
            brake.forgive(&try_at("a", 0));
        }
        // Nor does it make anybody wait again once there have been failures.
        try_at("b", 0);
        try_at("b", 2_000);
        for _ in 0..50 {
            brake.forgive(&try_at("b", 6_000));
        }
        // Two at once: the failure of the other one stays.
        let brake = Brake::new(2, || 0);
        let right = brake.count_at("c", 0).expect("a free try");
        assert!(brake.count_at("c", 0).is_ok());
        brake.forgive(&right);
        assert!(brake.count_at("c", 0).is_ok());
        assert_eq!(brake.count_at("c", 0).map(drop), Err(2));
    }

    #[test]
    fn a_clock_put_right_keeps_nobody_out() {
        let brake = Brake::new(1, || 0);
        assert!(brake.count_at("a", 3_600_000).is_ok());
        assert_eq!(brake.count_at("a", 0).map(drop), Err(2));
        assert!(brake.count_at("a", 2_000).is_ok());
    }

    #[test]
    fn strangers_do_not_fill_the_memory() {
        let brake = Brake::new(1, || 0);
        for number in 0..ROOM + 50 {
            brake
                .count_at(&format!("{number:9}").repeat(100), 0)
                .expect("the first try");
        }
        assert_eq!(lock(&brake.tries).len(), ROOM);
        assert!(
            lock(&brake.tries)
                .keys()
                .all(|key| key.len() <= LONGEST_KEY)
        );
    }

    #[test]
    fn only_a_proxy_of_ours_says_where_a_request_comes_from() {
        let seen = |peer: &str, forwarded: &'static str| {
            let mut headers = HeaderMap::new();
            headers.insert("x-forwarded-for", forwarded.parse().expect("a header"));
            counted(address(peer.parse().expect("an address"), &headers), 4)
        };
        assert_eq!(seen("172.18.0.2", "203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("172.18.0.2", "1.1.1.1, 203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("::ffff:172.18.0.2", "203.0.113.9"), "203.0.113.9");
        assert_eq!(seen("198.51.100.7", "203.0.113.9"), "198.51.100.7");
        assert_eq!(seen("172.18.0.2", "nonsense"), "172.18.0.2");
        assert_eq!(seen("fd00::2", "2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
        let home = "2001:db8:1:2:3:4:5:6".parse().expect("an address");
        assert_eq!(counted(home, 3), "2001:db8:1");
    }
}
