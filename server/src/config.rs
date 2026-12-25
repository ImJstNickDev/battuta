//! Settings read from the environment, checked once at start-up.

use std::{env, ffi::OsString, fmt, net::SocketAddr, path::PathBuf};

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

/// An empty variable counts as missing: Compose writes one when `.env` lacks it.
fn setting(variable: &str) -> Option<OsString> {
    env::var_os(variable).filter(|value| !value.is_empty())
}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        let public_url = setting("BATTUTA_URL").ok_or_else(|| ConfigError {
            variable: "BATTUTA_URL",
            problem: "set it to the public address, for example https://battuta.example.com".into(),
        })?;
        Ok(Self {
            public_url: public_url_from(&public_url.to_string_lossy())?,
            listen: listen_from_env()?,
            data: data_from_env(),
        })
    }
}

/// Also used by the commands that work on backups, which must not need the other settings.
pub fn data_from_env() -> PathBuf {
    setting("BATTUTA_DATA").map_or_else(|| DEFAULT_DATA.into(), PathBuf::from)
}

/// Also used by `battuta health`, which must not need the other settings.
pub fn listen_from_env() -> Result<SocketAddr, ConfigError> {
    setting("BATTUTA_LISTEN")
        .unwrap_or_else(|| DEFAULT_LISTEN.into())
        .to_string_lossy()
        .parse()
        .map_err(|_| ConfigError {
            variable: "BATTUTA_LISTEN",
            problem: "expected an address and a port, for example 0.0.0.0:8080".into(),
        })
}

pub fn log_level_from_env() -> Result<LevelFilter, ConfigError> {
    setting("BATTUTA_LOG").map_or(Ok(LevelFilter::INFO), |level| {
        log_level_from(&level.to_string_lossy())
    })
}

fn log_level_from(text: &str) -> Result<LevelFilter, ConfigError> {
    text.parse().map_err(|_| ConfigError {
        variable: "BATTUTA_LOG",
        problem: format!("expected error, warn, info, debug or trace (got \"{text}\")"),
    })
}

/// Passkeys and `Secure` cookies only work over HTTPS. Browsers make one
/// exception, the machine itself, and so do we.
fn public_url_from(text: &str) -> Result<Url, ConfigError> {
    let fail = |problem: &str| ConfigError {
        variable: "BATTUTA_URL",
        problem: format!("{problem} (got \"{text}\")"),
    };
    let incomplete = || fail("expected a whole address, for example https://battuta.example.com");
    let url = Url::parse(text).map_err(|_| incomplete())?;
    let local = match url.host() {
        Some(Host::Domain(name)) => name == "localhost" || name.ends_with(".localhost"),
        Some(Host::Ipv4(address)) => address.is_loopback(),
        Some(Host::Ipv6(address)) => address.is_loopback(),
        // Without `https://`, `name:8443` reads as an address of kind `name`.
        None => return Err(incomplete()),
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
            "battuta.example.com:8443",
        ] {
            assert!(public_url_from(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn rejects_unknown_log_levels() {
        assert_eq!(log_level_from("debug"), Ok(LevelFilter::DEBUG));
        assert!(log_level_from("warning").is_err());
    }
}
