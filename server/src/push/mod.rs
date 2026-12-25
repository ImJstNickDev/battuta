//! Reminders through the notification service of the browser.

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
