//! Takes in what people typed, and gives back what a browser does not have yet.

use axum::Router;

use crate::app::App;

pub fn routes() -> Router<App> {
    Router::new()
}
