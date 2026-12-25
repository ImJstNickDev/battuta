//! What only the whole program can show.

use std::{fs, process::Command, thread, time::Duration};

use rusqlite::Connection;
use rustix::process::{Pid, Signal, kill_process};

/// In a container nobody hears a signal without asking for it: Docker would wait, and then kill.
#[test]
fn stops_while_it_opens_the_database() {
    let data = tempfile::tempdir().expect("temporary folder");
    // One of the first release: the server writes it again, as soon as nobody is on the shelf.
    Connection::open(data.path().join("battuta.db"))
        .and_then(|old| {
            old.execute_batch("PRAGMA application_id = 0x42617474; PRAGMA user_version = 13;")
        })
        .expect("a database");
    let shelf = data.path().join("backup");
    fs::create_dir(&shelf).expect("a writable folder");
    let shelf = fs::File::open(shelf).expect("a folder");
    shelf.lock().expect("nobody else is here");
    // The first thing that it takes away.
    let abandoned = data.path().join("battuta.db.partial");
    fs::write(&abandoned, "").expect("a writable folder");
    let mut server = Command::new(env!("CARGO_BIN_EXE_battuta"))
        .env("BATTUTA_URL", "http://localhost:8420")
        .env("BATTUTA_LISTEN", "127.0.0.1:0")
        .env("BATTUTA_DATA", data.path())
        .spawn()
        .expect("the server");
    while abandoned.exists() {
        assert!(server.try_wait().expect("a process of ours").is_none());
        thread::sleep(Duration::from_millis(1));
    }
    kill_process(Pid::from_child(&server), Signal::TERM).expect("a process of ours");
    assert_eq!(server.wait().expect("an end").code(), Some(0));
}
