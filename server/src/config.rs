//! Settings read from the environment, checked once at start-up.

use std::{env, fmt, net::SocketAddr, path::PathBuf};

use tracing::level_filters::LevelFilter;
use url::{Host, Url};

const DEFAULT_LISTEN: &str = "0.0.0.0:8080";
const DEFAULT_DATA: &str = "/data";

#[derive(Debug)]
pub struct Config {
    /// Address people open in the browser. Cookies, passkeys and invite links
    /// depend on it.
    pub public_url: Url,
    pub listen: SocketAddr,
    pub data: PathBuf,
}

#[derive(Debug, PartialEq, Eq)]
pub struct ConfigError {
    variable: &'static str,
    problem: String,
}

impl fmt::Display for ConfigError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}: {}", self.variable, self.problem)
    }
}

impl std::error::Error for ConfigError {}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        let public_url = env::var("BATTUTA_URL").map_err(|_| ConfigError {
            variable: "BATTUTA_URL",
            problem: "set it to the public address, for example https://battuta.example.com".into(),
        })?;
        Ok(Self {
            public_url: public_url_from(&public_url)?,
            listen: listen_from_env()?,
            data: env::var_os("BATTUTA_DATA").map_or_else(|| DEFAULT_DATA.into(), PathBuf::from),
        })
    }
}

/// Also used by `battuta health`, which must not need the other settings.
pub fn listen_from_env() -> Result<SocketAddr, ConfigError> {
    env::var("BATTUTA_LISTEN")
        .as_deref()
        .unwrap_or(DEFAULT_LISTEN)
        .parse()
        .map_err(|_| ConfigError {
            variable: "BATTUTA_LISTEN",
            problem: "expected an address and a port, for example 0.0.0.0:8080".into(),
        })
}

pub fn log_level_from_env() -> LevelFilter {
    env::var("BATTUTA_LOG")
        .ok()
        .and_then(|level| level.parse().ok())
        .unwrap_or(LevelFilter::INFO)
}

/// Passkeys and `Secure` cookies only work over HTTPS. Browsers make one
/// exception, the machine itself, and so do we.
fn public_url_from(text: &str) -> Result<Url, ConfigError> {
    let fail = |problem: &str| ConfigError {
        variable: "BATTUTA_URL",
        problem: format!("{problem} (got \"{text}\")"),
    };
    let url = Url::parse(text).map_err(|_| fail("not a valid address"))?;
    let local = match url.host() {
        Some(Host::Domain(name)) => name == "localhost" || name.ends_with(".localhost"),
        Some(Host::Ipv4(address)) => address.is_loopback(),
        Some(Host::Ipv6(address)) => address.is_loopback(),
        None => return Err(fail("the domain is missing")),
    };
    match url.scheme() {
        "https" => {}
        "http" if local => {}
        "http" => return Err(fail("use https://, plain http:// only works on localhost")),
        _ => return Err(fail("use https://")),
    }
    if url.path() != "/" || url.query().is_some() || url.fragment().is_some() {
        return Err(fail("only the domain is allowed, without a path"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(fail("a user name or password does not belong here"));
    }
    Ok(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_https_and_local_http() {
        for good in [
            "https://battuta.example.com",
            "https://battuta.example.com:8443/",
            "http://localhost:8420",
            "http://127.0.0.1:8420",
            "http://[::1]:8420",
        ] {
            assert!(public_url_from(good).is_ok(), "{good}");
        }
    }

    #[test]
    fn rejects_addresses_that_would_break_sign_in() {
        for bad in [
            "http://battuta.example.com",
            "http://192.168.1.10:8420",
            "https://example.com/battuta",
            "https://user:secret@example.com",
            "ftp://example.com",
            "battuta.example.com",
            "",
        ] {
            assert!(public_url_from(bad).is_err(), "{bad}");
        }
    }
}
