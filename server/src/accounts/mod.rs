//! Accounts: first start, sign in, invites, passwords, passkeys, sessions.

pub mod tokens;

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
