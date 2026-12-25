//! Challenges at a distance, and live races.

mod duels;
mod judge;
mod live;
mod room;
#[cfg(test)]
mod tests;
#[cfg(test)]
pub use tests::a_run;
mod text;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    routing::{get, post},
};

pub use self::{
    duels::{LASTS as DUEL_LASTS, forget_old},
    live::Races,
};
use crate::app::{App, random};

/// The longest text that can be a challenge, with its key log.
const LONGEST_BODY: usize = 512 * 1024;

pub fn routes() -> Router<App> {
    Router::new()
        .route("/duels", get(duels::list).post(duels::make))
        .route("/duels/{code}", get(duels::read).post(duels::answer))
        .route("/races", post(live::make))
        .route("/races/{code}", get(live::enter))
        .layer(DefaultBodyLimit::max(LONGEST_BODY))
}

/// A code to say aloud, or to put in a link. None of these can be taken for another one when
/// they are written, and without vowels they make no word.
fn letters<const N: usize>() -> String {
    const ALPHABET: &[u8; 16] = b"bcdfghkmnpqrstwx";
    random::<N>()
        .iter()
        .map(|byte| char::from(ALPHABET[usize::from(byte % 16)]))
        .collect()
}
