//! The notification services of the browsers: which ones there are, and how to call them.
//!
//! The address comes from a browser and the server calls it, so everything here is about
//! calling nobody else.

use std::{
    net::{IpAddr, Ipv4Addr},
    sync::Arc,
    time::Duration,
};

use ureq::{
    Agent, Error,
    config::{Config, ConfigBuilder},
    http::Uri,
    tls::{RootCerts, TlsConfig},
    typestate::AgentScope,
    unversioned::{
        resolver::{DefaultResolver, ResolvedSocketAddrs, Resolver},
        transport::{DefaultConnector, NextTimeout},
    },
};
use url::Url;

/// Also how long the server can take to stop while a service does not answer.
const TIMEOUT: Duration = Duration::from_secs(5);
const LONGEST_ADDRESS: usize = 2048;

/// What to do after a request.
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Taken,
    /// The browser does not exist any more.
    Gone,
    /// Busy or unreachable: how long it asked to wait, and why.
    Later(Duration, String),
    Refused(u16),
}

/// The address to call, if it belongs to Google (also for Edge, Opera, Samsung and others),
/// Mozilla, Apple or Microsoft.
///
/// It is written again the way it was understood: `ureq` reads addresses by other rules.
pub fn known(address: &str) -> Option<String> {
    if address.len() > LONGEST_ADDRESS {
        return None;
    }
    let mut url = Url::parse(address).ok()?;
    url.set_fragment(None);
    let host = url.host_str()?;
    let good = url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        // The second one is for the versions of Chrome that are not released yet.
        && (["fcm.googleapis.com", "jmt17.google.com"].contains(&host)
            || [
                ".push.services.mozilla.com",
                ".push.apple.com",
                ".notify.windows.com",
            ]
            .iter()
            .any(|end| host.ends_with(end)));
    good.then(|| url.into())
}

/// Calls public addresses only, over HTTPS, and goes nowhere else from there.
#[expect(
    deprecated,
    reason = "nothing secret for years travels here, and the other provider is much larger"
)]
pub fn agent() -> Agent {
    let tls = TlsConfig::builder()
        .root_certs(RootCerts::WebPki)
        .unversioned_rustls_crypto_provider(Arc::new(rustls::crypto::ring::default_provider()))
        .build();
    Agent::with_parts(
        config(TIMEOUT).https_only(true).tls_config(tls).build(),
        DefaultConnector::default(),
        PublicOnly::default(),
    )
}

fn config(timeout: Duration) -> ConfigBuilder<AgentScope> {
    Config::builder()
        .http_status_as_error(false)
        .max_redirects(0)
        .proxy(None)
        .timeout_global(Some(timeout))
}

/// Sends a reminder without any text: the page in the browser writes it. The service keeps it
/// for `keep` seconds if the device is off.
pub fn send(agent: &Agent, endpoint: &str, authorization: &str, keep: i64) -> Outcome {
    let answer = agent
        .post(endpoint)
        .header("Authorization", authorization)
        .header("TTL", keep)
        // Phones that are asleep put off everything less than that.
        .header("Urgency", "high")
        .send_empty();
    let answer = match answer {
        Ok(answer) => answer,
        Err(error) => return Outcome::Later(Duration::ZERO, error.to_string()),
    };
    match answer.status().as_u16() {
        200..=299 => Outcome::Taken,
        404 | 410 => Outcome::Gone,
        status @ (429 | 500..=599) => {
            let seconds = answer
                .headers()
                .get("Retry-After")
                .and_then(|value| value.to_str().ok()?.parse().ok());
            Outcome::Later(
                Duration::from_secs(seconds.unwrap_or(0)),
                format!("status {status}"),
            )
        }
        status => Outcome::Refused(status),
    }
}

/// The names are known, but whoever answers for them on this network may not be.
#[derive(Debug, Default)]
struct PublicOnly(DefaultResolver);

impl Resolver for PublicOnly {
    fn resolve(
        &self,
        uri: &Uri,
        config: &Config,
        timeout: NextTimeout,
    ) -> Result<ResolvedSocketAddrs, Error> {
        let mut public = self.empty();
        for address in &*self.0.resolve(uri, config, timeout)? {
            if is_public(address.ip()) {
                public.push(*address);
            }
        }
        if public.is_empty() {
            return Err(Error::HostNotFound);
        }
        Ok(public)
    }
}

fn is_public(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(address) => {
            let [first, second, ..] = address.octets();
            !(matches!(first, 0 | 10 | 127 | 224..)
                || address.is_private()
                || address.is_link_local()
                || address.is_documentation()
                // Shared by the customers of a provider, and for tests between networks.
                || (first == 100 && second & 0xC0 == 64)
                || (first == 198 && second & 0xFE == 18)
                || address.octets().starts_with(&[192, 0, 0]))
        }
        // The only part of IPv6 given to the public network.
        IpAddr::V6(address) => match address.segments() {
            [0x2001, 0x0DB8, ..] => false,
            // Addresses of IPv4 inside IPv6.
            [0x2002, high, low, ..] => is_public(IpAddr::V4(Ipv4Addr::from(
                (u32::from(high) << 16) | u32::from(low),
            ))),
            [first, ..] => first & 0xE000 == 0x2000,
        },
    }
}

/// Without the rules that keep the server from calling a service on this machine.
#[cfg(test)]
pub fn local_agent() -> Agent {
    config(Duration::from_millis(500)).build().into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_known_services() {
        for good in [
            "https://fcm.googleapis.com/fcm/send/abc:def",
            "https://jmt17.google.com/fcm/send/abc:def",
            "https://updates.push.services.mozilla.com/wpush/v2/abc",
            "https://web.push.apple.com/abc",
            "https://wns2-par02p.notify.windows.com/w/?token=abc",
        ] {
            assert_eq!(known(good).as_deref(), Some(good));
        }
        for bad in [
            "",
            "http://fcm.googleapis.com/fcm/send/abc",
            "https://fcm.googleapis.com:8443/abc",
            "https://me@fcm.googleapis.com/abc",
            "https://fcm.googleapis.com@127.0.0.1/abc",
            "https://fcm.googleapis.com.example.com/abc",
            "https://storage.googleapis.com/abc",
            "https://evilpush.apple.com/abc",
            "https://example.com/.push.apple.com",
            "https://127.0.0.1/abc",
            "https://[::1]/abc",
            "https://localhost/abc",
        ] {
            assert_eq!(known(bad), None, "{bad}");
        }
        let long = format!("https://web.push.apple.com/{}", "a".repeat(LONGEST_ADDRESS));
        assert_eq!(known(&long), None);
    }

    #[test]
    fn one_browser_has_one_address_that_can_be_called() {
        for odd in [
            " https://fcm.googleapis.com/a%20b\n",
            "https:\\\\FCM.googleapis.com:443/a b",
            "https:fcm%2egoogleapis.com/a b#c",
        ] {
            let address = known(odd).expect(odd);
            assert_eq!(address, "https://fcm.googleapis.com/a%20b", "{odd}");
        }
        let trick = known("https://fcm.googleapis.com\\@example.com/").expect("Google");
        let uri: Uri = trick.parse().expect("an address");
        assert_eq!(uri.host(), Some("fcm.googleapis.com"));
    }

    #[test]
    fn only_public_addresses() {
        for good in ["142.250.180.10", "17.188.143.1", "2a00:1450:4002:403::200a"] {
            assert!(is_public(good.parse().expect("an address")), "{good}");
        }
        for bad in [
            "0.0.0.0",
            "10.0.0.1",
            "100.64.0.1",
            "127.0.0.1",
            "169.254.169.254",
            "172.16.0.1",
            "192.168.1.1",
            "224.0.0.1",
            "255.255.255.255",
            "::",
            "::1",
            "::ffff:127.0.0.1",
            "2002:7f00:1::",
            "fd00::1",
            "fe80::1",
        ] {
            assert!(!is_public(bad.parse().expect("an address")), "{bad}");
        }
    }

    #[test]
    fn a_name_that_leads_home_is_not_found() {
        let Outcome::Later(_, why) = send(&agent(), "https://localhost:1/", "", 60) else {
            panic!("an address of this machine was called");
        };
        assert_eq!(why, Error::HostNotFound.to_string());
    }
}
