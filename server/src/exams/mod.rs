//! Official tests and leaderboards.

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
