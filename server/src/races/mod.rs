//! Challenges at a distance, and live races.

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
