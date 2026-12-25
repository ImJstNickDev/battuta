//! Says to a notification service who is asking: RFC 8292.

use base64::{Engine as _, engine::general_purpose::URL_SAFE_NO_PAD};
use p256::ecdsa::{Signature, SigningKey, signature::Signer as _};
use rusqlite::OptionalExtension as _;

use crate::{
    app::{App, random},
    db::DbError,
};

const PERIOD: i64 = 6 * 60 * 60;

/// The key of this installation, made when it is first needed.
pub async fn key(app: &App) -> Result<SigningKey, DbError> {
    const SELECT: &str = "SELECT secret FROM push_key";
    let known = app
        .db
        .read(|connection| {
            connection
                .query_row(SELECT, [], |row| row.get::<_, [u8; 32]>(0))
                .optional()
        })
        .await?;
    let secret = match known {
        Some(secret) => secret,
        None => {
            app.db
                .write(|change| {
                    change.execute(
                        "INSERT OR IGNORE INTO push_key (id, secret) VALUES (1, ?1)",
                        [new_secret()],
                    )?;
                    // Somebody else may have been faster.
                    change.query_row(SELECT, [], |row| row.get(0))
                })
                .await?
        }
    };
    Ok(SigningKey::from_slice(&secret).expect("only valid keys are stored"))
}

/// Nearly all numbers of 32 bytes are keys of this curve, but not all.
fn new_secret() -> [u8; 32] {
    loop {
        let secret = random();
        if SigningKey::from_slice(&secret).is_ok() {
            return secret;
        }
    }
}

/// The public key, as browsers and notification services want it.
pub fn public(key: &SigningKey) -> String {
    URL_SAFE_NO_PAD.encode(key.verifying_key().to_sec1_point(false))
}

/// The `Authorization` header for the service at `audience`. `now` is in milliseconds.
///
/// Apple does not want a new token more often than once an hour. The end is rounded and the
/// signature has no chance in it, so the same token comes out for six hours.
pub fn authorization(key: &SigningKey, audience: &str, subject: &str, now: i64) -> String {
    let end = (now / 1000 / PERIOD + 2) * PERIOD;
    let claims = serde_json::json!({ "aud": audience, "exp": end, "sub": subject });
    let signed = format!(
        "{}.{}",
        URL_SAFE_NO_PAD.encode(r#"{"typ":"JWT","alg":"ES256"}"#),
        URL_SAFE_NO_PAD.encode(claims.to_string())
    );
    let signature: Signature = key.sign(signed.as_bytes());
    format!(
        "vapid t={signed}.{}, k={}",
        URL_SAFE_NO_PAD.encode(signature.to_bytes()),
        public(key)
    )
}

#[cfg(test)]
mod tests {
    use p256::ecdsa::{VerifyingKey, signature::Verifier as _};
    use serde_json::Value;

    use super::*;

    #[test]
    fn the_public_key_opens_the_signature() {
        const HOUR: i64 = 3_600_000;
        let key = SigningKey::from_slice(&new_secret()).expect("a key");
        let now = 1_798_223_400_000;
        let header = authorization(&key, "https://web.push.apple.com", "https://a.example", now);

        let (token, public) = header
            .strip_prefix("vapid t=")
            .and_then(|rest| rest.split_once(", k="))
            .expect("both parts");
        let bytes = |text| URL_SAFE_NO_PAD.decode(text).expect("Base64");
        let (signed, signature) = token.rsplit_once('.').expect("a signature");
        let public = bytes(public);
        assert_eq!((public.len(), public[0]), (65, 4));
        VerifyingKey::from_sec1_bytes(&public)
            .expect("a public key")
            .verify(
                signed.as_bytes(),
                &Signature::from_slice(&bytes(signature)).expect("64 bytes"),
            )
            .expect("our signature");

        let claims = signed.split_once('.').expect("claims").1;
        let claims: Value = serde_json::from_slice(&bytes(claims)).expect("JSON");
        assert_eq!(claims["aud"], "https://web.push.apple.com");
        assert_eq!(claims["sub"], "https://a.example");
        let left = claims["exp"].as_i64().expect("a time") * 1000 - now;
        assert!((6 * HOUR..=12 * HOUR).contains(&left));
    }
}
