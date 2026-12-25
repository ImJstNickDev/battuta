use super::*;
use crate::{
    db::Db,
    testing::{NEVER, until},
};

const NOW: i64 = 1_798_182_000_000; // 2026-12-25 07:00 UTC

fn named(name: &str) -> Held {
    read_name(name).expect("one of our names")
}

fn night(ago: i32) -> Held {
    named(&format!(
        "battuta-{}-030000-night.db",
        Day::of(NOW).plus(-ago)
    ))
}

#[test]
fn keeps_seven_days_and_four_weeks() {
    // As the server does: a copy every night, and then the rotation.
    let mut held = Vec::<Held>::new();
    for day in (0..60).rev() {
        held.push(night(day));
        let old: Vec<_> = outdated(&held, NOW)
            .into_iter()
            .map(str::to_owned)
            .collect();
        held.retain(|copy| !old.contains(&copy.name));
    }
    let days: Vec<_> = held
        .iter()
        .rev()
        .map(|copy| Day::of(copy.at).to_string())
        .collect();
    assert_eq!(
        days,
        [
            "2026-12-25",
            "2026-12-24",
            "2026-12-23",
            "2026-12-22",
            "2026-12-21",
            "2026-12-20", // Sunday, also the last of its week
            "2026-12-19",
            "2026-12-13",
            "2026-12-06",
        ]
    );
}

#[test]
fn copies_made_by_hand_never_push_out_the_nights() {
    let mut held = vec![night(0), night(1)];
    for name in [
        "battuta-2026-12-25-060000-hand.db",
        "battuta-2026-12-25-060100-hand.db",
        "battuta-2026-12-25-060200-hand.db",
        "battuta-2026-12-25-060300-hand.db",
        "battuta-2026-12-25-060400-hand.db",
        "battuta-2026-11-26-060000-upgrade.db",
        "battuta-2026-12-24-060000-upgrade.db",
    ] {
        held.push(named(name));
    }
    assert_eq!(
        outdated(&held, NOW),
        [
            "battuta-2026-12-25-060000-hand.db",
            "battuta-2026-11-26-060000-upgrade.db",
        ]
    );
}

#[test]
fn a_wrong_clock_costs_no_copies() {
    // The clock was in 2031 for eight nights: they do not push out the true ones.
    let future = (10..18).map(|day| named(&format!("battuta-2031-05-{day}-030000-night.db")));
    let future: Vec<_> = future.collect();
    let mut held = future.clone();
    held.extend((1..4).map(night));
    assert_eq!(outdated(&held, NOW), Vec::<&str>::new());
    // They go after a week that is whole again.
    held.extend((4..8).map(night));
    let all: Vec<_> = future.iter().map(|copy| copy.name.as_str()).collect();
    assert_eq!(outdated(&held, NOW), all);

    // It is in 2020, or in 2031, on the day of one copy.
    let held = [
        night(0),
        night(1),
        named("battuta-2026-12-24-060000-hand.db"),
        named("battuta-2026-12-24-070000-damaged.db"),
    ];
    for wrong in [1_577_836_800_000, 1_936_000_000_000] {
        assert_eq!(outdated(&held, wrong), Vec::<&str>::new());
    }
}

#[test]
fn only_our_names_open_a_file() {
    let folder = tempfile::tempdir().expect("temporary folder");
    drop(Db::open(folder.path()).expect("new database"));
    let name = command(folder.path(), None)
        .expect("a copy")
        .expect("a name");
    assert!(find(folder.path(), &name).expect("a look").is_some());
    for bad in [
        "../battuta.db",
        "..%2Fbattuta.db",
        "/etc/passwd",
        "battuta-2026-12-25-030000/../../battuta.db",
        "battuta-2026-13-45-030000-night.db",
        "battuta-2026-12-25-246060-night.db",
        "battuta-2026-12-25-030000-damaged.db",
        "battuta-2026-12-25-0300ò-night.db",
        "battuta-\0",
        "",
    ] {
        assert!(find(folder.path(), bad).expect("a look").is_none(), "{bad}");
    }
}

#[test]
fn a_copy_just_made_stays_whatever_the_clock_says() {
    let folder = tempfile::tempdir().expect("temporary folder");
    drop(Db::open(folder.path()).expect("new database"));
    let shelf = folder.path().join("backup");
    fs::create_dir(&shelf).expect("a writable folder");
    for second in 0..OTHERS {
        let name = format!("battuta-2099-12-25-06000{second}-hand.db");
        fs::write(shelf.join(name), "").expect("a writable folder");
    }
    let name = command(folder.path(), None)
        .expect("a copy")
        .expect("a name");
    assert!(shelf.join(name).exists());
}

/// Changes the shortest password: a mark that says which database this is.
fn mark(data: &Path, value: i64) {
    Connection::open(data.join(db::FILE))
        .and_then(|connection| connection.execute("UPDATE platform SET password = ?1", [value]))
        .expect("a writable database");
}

fn marked(file: &Path) -> i64 {
    Connection::open(file)
        .and_then(|connection| {
            connection.query_row("SELECT password FROM platform", [], |row| row.get(0))
        })
        .expect("a readable database")
}

/// A folder whose database says 10 and has a backup that says 9.
fn shelf_and_present() -> (tempfile::TempDir, PathBuf) {
    let folder = tempfile::tempdir().expect("temporary folder");
    drop(Db::open(folder.path()).expect("new database"));
    mark(folder.path(), 9);
    let name = command(folder.path(), None)
        .expect("a copy")
        .expect("a name");
    mark(folder.path(), 10);
    let backup = folder.path().join("backup").join(name);
    (folder, backup)
}

fn open(file: &Path) -> fs::File {
    fs::File::open(file).expect("a readable file")
}

#[test]
fn a_restore_brings_back_the_copy_and_keeps_the_present() {
    let (folder, backup) = shelf_and_present();
    Connection::open(&backup)
        .and_then(|connection| {
            connection.execute(
                "INSERT INTO token (hash, kind, max_uses, created_at, expires_at)
                 VALUES (zeroblob(32), 'reset', 1, 0, 1), (randomblob(32), 'invite', 1, 0, 1)",
                [],
            )
        })
        .expect("two links in the copy");
    let aside = restore(folder.path(), &mut open(&backup), "it.db")
        .expect("a restore")
        .expect("there was a database");
    assert_eq!(marked(&folder.path().join(db::FILE)), 9);
    assert!(aside.ends_with("-restore.db"));
    assert_eq!(marked(&folder.path().join("backup").join(aside)), 10);
    let last: (String, String) = Connection::open(folder.path().join(db::FILE))
        .and_then(|connection| {
            connection.query_row(
                "SELECT action, subject FROM audit ORDER BY id DESC",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
        })
        .expect("a mark in the audit");
    assert_eq!(last, ("backup_restored".into(), "it.db".into()));
    let open: String = Connection::open(folder.path().join(db::FILE))
        .and_then(|connection| {
            connection.query_row(
                "SELECT group_concat(kind) FROM token WHERE revoked_at IS NULL",
                [],
                |row| row.get(0),
            )
        })
        .expect("links");
    assert_eq!(open, "invite");
    Db::open(folder.path()).expect("a server that starts");
}

#[test]
fn a_restore_fills_a_new_folder() {
    let (_folder, backup) = shelf_and_present();
    let empty = tempfile::tempdir().expect("temporary folder");
    let aside = restore(empty.path(), &mut open(&backup), "").expect("a restore");
    assert_eq!(aside, None);
    assert_eq!(marked(&empty.path().join(db::FILE)), 9);
}

#[test]
fn a_restore_waits_for_the_server_to_stop() {
    let (folder, backup) = shelf_and_present();
    let _server = Db::open(folder.path()).expect("a running server");
    assert!(matches!(
        restore(folder.path(), &mut open(&backup), ""),
        Err(OpenError::InUse(_))
    ));
}

/// What a server leaves when the power goes: the latest change is only in the log.
fn lose_power(folder: &Path) -> tempfile::TempDir {
    let after = tempfile::tempdir().expect("temporary folder");
    let connection = Connection::open(folder.join(db::FILE)).expect("a database");
    connection
        .execute("UPDATE platform SET password = 11", [])
        .expect("a change");
    for end in ["", "-wal"] {
        let name = format!("{}{end}", db::FILE);
        fs::copy(folder.join(&name), after.path().join(&name)).expect("a file");
    }
    after
}

#[test]
fn an_interrupted_restore_leaves_one_of_the_two_databases() {
    // Stopped after each step, in order: what the next start has to find.
    for (step, expected) in [
        ("half of the copy", 11),
        ("the whole copy", 11),
        ("the copy accepted", 9),
        ("the old log gone", 9),
    ] {
        let (folder, backup) = shelf_and_present();
        let bytes = fs::read(&backup).expect("a backup");
        let after = lose_power(folder.path());
        let data = after.path();
        match step {
            // SQLite was writing it.
            "half of the copy" => fs::write(data.join(INCOMING), &bytes[..5000])
                .and_then(|()| fs::write(data.join("battuta.db.partial-journal"), "half")),
            "the whole copy" => fs::write(data.join(INCOMING), &bytes),
            "the copy accepted" => fs::write(data.join(RESTORED), &bytes),
            _ => fs::write(data.join(RESTORED), &bytes)
                .and_then(|()| fs::remove_file(data.join("battuta.db-wal"))),
        }
        .expect("a writable folder");
        if expected == 9 {
            // It belongs to the old database too, and SQLite would play it on the new one.
            let journal = data.join("battuta.db-journal");
            fs::write(&journal, "old").expect("a writable folder");
            finish_restore(data).expect("a restore that ends");
            assert!(!journal.exists(), "{step}");
        }
        drop(Db::open(data).expect("a server that starts"));
        assert_eq!(marked(&data.join(db::FILE)), expected, "{step}");
        let files = fs::read_dir(data).expect("a folder").count();
        assert_eq!(files, 1, "{step}");
    }
}

#[test]
fn a_restore_after_a_power_cut_keeps_the_latest_change() {
    let (folder, backup) = shelf_and_present();
    let after = lose_power(folder.path());
    let aside = restore(after.path(), &mut open(&backup), "")
        .expect("a restore")
        .expect("there was a database");
    assert!(aside.ends_with("-restore.db"));
    assert_eq!(marked(&after.path().join("backup").join(aside)), 11);
    assert_eq!(marked(&after.path().join(db::FILE)), 9);
}

#[test]
fn a_bad_file_changes_nothing() {
    let (folder, backup) = shelf_and_present();
    let good = fs::read(&backup).expect("a backup");
    let mut damaged = good.clone();
    // The pages after the first ones, which hold the names of the tables.
    let end = damaged.len() - 100;
    damaged[40_000..end].fill(0xAA);
    let foreign = folder.path().join("foreign.db");
    Connection::open(&foreign)
        .and_then(|connection| connection.execute_batch("CREATE TABLE someone_else (id)"))
        .expect("another database");
    let newer = folder.path().join("newer.db");
    fs::write(&newer, &good).expect("a writable folder");
    Connection::open(&newer)
        .and_then(|connection| connection.pragma_update(None, "user_version", 999))
        .expect("a newer database");
    for (what, bytes) in [
        ("nothing", Vec::new()),
        ("text", b"not a database".repeat(1000)),
        ("cut", good[..good.len() / 2].to_vec()),
        ("damaged", damaged),
        ("foreign", fs::read(&foreign).expect("a file")),
        ("newer", fs::read(&newer).expect("a file")),
    ] {
        assert!(
            restore(folder.path(), &mut bytes.as_slice(), "").is_err(),
            "{what}"
        );
        assert_eq!(marked(&folder.path().join(db::FILE)), 10, "{what}");
        assert!(!folder.path().join(INCOMING).exists(), "{what}");
    }
}

#[test]
fn a_damaged_database_can_be_replaced_and_is_kept() {
    let (folder, backup) = shelf_and_present();
    let present = folder.path().join(db::FILE);
    let broken = vec![0xAA; 30_000];
    fs::write(&present, &broken).expect("a writable file");
    fs::write(folder.path().join("battuta.db-wal"), b"its log").expect("a writable file");
    let aside = restore(folder.path(), &mut open(&backup), "")
        .expect("a restore")
        .expect("there was a database");
    assert_eq!(marked(&present), 9);
    let shelf = folder.path().join("backup");
    assert_eq!(fs::read(shelf.join(&aside)).expect("the old one"), broken);
    assert_eq!(
        fs::read(shelf.join(format!("{aside}-wal"))).expect("its log"),
        b"its log"
    );
    let offered = list(folder.path()).expect("a list");
    assert!(offered.iter().all(|row| row.name != aside));
}

#[tokio::test]
async fn a_backup_made_while_somebody_writes_is_whole() {
    let folder = tempfile::tempdir().expect("temporary folder");
    let db = Db::open(folder.path()).expect("new database");
    let stop = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let writer = tokio::spawn({
        let (db, stop) = (db.clone(), std::sync::Arc::clone(&stop));
        async move {
            let mut written = 0;
            while !stop.load(std::sync::atomic::Ordering::Relaxed) {
                // Always two rows together.
                db.write(|change| {
                    for action in ["one", "two"] {
                        change.execute(
                            "INSERT INTO audit (at, actor, action, subject)
                             VALUES (0, '', ?1, hex(randomblob(2000)))",
                            [action],
                        )?;
                    }
                    Ok(())
                })
                .await
                .expect("a write");
                written += 1;
            }
            written
        }
    });
    let mut seen = 0;
    for _ in 0..4 {
        until(async || {
            let query = "SELECT count(*) FROM audit WHERE action = 'one'";
            let ones = db.read(move |connection| connection.query_row(query, [], |row| row.get(0)));
            ones.await.is_ok_and(|ones: i64| ones > seen)
        })
        .await;
        let row = db.backup(BackupKind::Hand).await.expect("a backup");
        let copy = folder.path().join("backup").join(&row.name);
        let (ones, twos): (i64, i64) = Connection::open(&copy)
            .and_then(|connection| {
                connection.query_row(
                    "SELECT count(*) FILTER (WHERE action = 'one'),
                         count(*) FILTER (WHERE action = 'two') FROM audit",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
            })
            .expect("a readable copy");
        assert_eq!(ones, twos);
        assert!(ones > seen, "later copies hold more");
        seen = ones;
    }
    stop.store(true, std::sync::atomic::Ordering::Relaxed);
    assert!(writer.await.expect("a writer that ends") >= seen);
    assert_eq!(db.backups().await.expect("a list").rows.len(), 4);
}

#[test]
fn backups_that_wait_leave_room_for_the_others() {
    let folder = tempfile::tempdir().expect("temporary folder");
    let db = Db::open(folder.path()).expect("new database");
    let shelf = Shelf::open(folder.path()).expect("a shelf in use");
    // A server has more threads, and whoever asks can ask more often.
    let threads = tokio::runtime::Builder::new_current_thread()
        .max_blocking_threads(2)
        .enable_all()
        .build()
        .expect("a runtime");
    threads.block_on(async {
        let waiting: Vec<_> = (0..3)
            .map(|_| {
                let db = db.clone();
                tokio::spawn(async move { db.backup(BackupKind::Hand).await })
            })
            .collect();
        tokio::task::yield_now().await;
        let answer = tokio::time::timeout(NEVER, db.check()).await;
        // Before the verdict: a runtime waits for its threads even after a panic.
        drop(shelf);
        answer.expect("an answer in time").expect("healthy");
        for backup in waiting {
            backup.await.expect("no panic").expect("a backup");
        }
    });
}

#[tokio::test]
async fn a_failed_backup_is_told_until_one_goes_well() {
    let folder = tempfile::tempdir().expect("temporary folder");
    let db = Db::open(folder.path()).expect("new database");
    let in_the_way = folder.path().join("backup");
    fs::write(&in_the_way, "a file").expect("a writable folder");
    assert!(db.backup(BackupKind::Night).await.is_err());
    fs::remove_file(&in_the_way).expect("our own file");
    assert!(db.backups().await.expect("a list").failed_at.is_some());
    db.backup(BackupKind::Night).await.expect("a backup");
    assert!(db.backups().await.expect("a list").failed_at.is_none());
}
