//! Somebody as the others see them: a name, and the things that they wear.

use rusqlite::Connection;

use crate::wire::Person;

/// Longer than every id of the shop: whoever sends something else wears nothing.
const LONGEST: usize = 40;

pub fn person(connection: &Connection, user: i64) -> rusqlite::Result<Person> {
    let name = connection.query_row("SELECT name FROM user WHERE id = ?1", [user], |row| {
        row.get(0)
    })?;
    let mut worn = connection.prepare_cached(
        "SELECT value ->> '$' FROM setting WHERE user = ?1 AND key = ?2 AND json_type(value) = 'text'",
    )?;
    let mut wear = |key: &str, plain: &str| -> rusqlite::Result<String> {
        let mut rows = worn.query((user, key))?;
        let id: Option<String> = rows.next()?.map(|row| row.get(0)).transpose()?;
        Ok(id
            .filter(|id| id.len() <= LONGEST)
            .unwrap_or_else(|| plain.to_owned()))
    };
    Ok(Person {
        name,
        ball: wear("ball", "plain")?,
        colours: wear("colours", "plain")?,
        title: wear("title", "")?,
        plate: wear("plate", "plain")?,
    })
}
