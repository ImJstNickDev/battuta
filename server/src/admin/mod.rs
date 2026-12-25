//! Administration: people, invites, settings, hidden sentences, backups. No practice data.

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
