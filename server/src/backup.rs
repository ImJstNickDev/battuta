//! Copies of the database: made while people type, checked, kept for a while, put back.

use std::{
    collections::BTreeSet,
    error::Error,
    fs,
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

use rusqlite::{Connection, OpenFlags, OptionalExtension as _};

use crate::{
    app::now,
    db::{self, OpenError},
    wire::{BackupKind, BackupRow},
};

const DAYS: usize = 7;
const WEEKS: usize = 4;
/// Copies that no night has made: this many of each kind, for at most four weeks. Nothing about a
/// person who left stays here for longer than that.
const OTHERS: usize = 4;
const LONGEST: i64 = 28 * DAY;
const DAY: i64 = 24 * 60 * 60 * 1000;
/// A copy that is not finished yet. SQLite can leave a journal next to it.
const PARTIAL: &str = "battuta.db.partial";
/// Stands between the time and the end of the name of a database that could not be copied.
const DAMAGED: &str = "damaged";

/// A database on its way in, next to the one that it replaces.
const INCOMING: &str = PARTIAL;
/// The same one, whole and checked. Once this file is there, the restore has happened: whoever
/// opens the folder next brings it to its end.
const RESTORED: &str = "battuta.db.restored";

impl BackupKind {
    const fn name(self) -> &'static str {
        match self {
            Self::Night => "night",
            Self::Hand => "hand",
            Self::Upgrade => "upgrade",
            Self::Restore => "restore",
        }
    }
}

/// The folder of the copies, held by one user at a time: the server, or a command beside it.
pub struct Shelf {
    folder: PathBuf,
    _lock: fs::File,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Held {
    name: String,
    /// Nothing for a damaged database: it is kept, and never offered as a backup.
    kind: Option<BackupKind>,
    at: i64,
    day: String,
    week: String,
}

impl Shelf {
    /// `data` is the folder of the database. Waits when somebody else is at work here.
    pub fn open(data: &Path) -> Result<Self, OpenError> {
        let folder = data.join("backup");
        let failed = failed(&folder);
        let lock = fs::create_dir_all(&folder)
            .and_then(|()| fs::File::open(&folder))
            .map_err(&failed)?;
        lock.lock().map_err(&failed)?;
        // Nobody else is here, so whatever is still half done was abandoned.
        for entry in fs::read_dir(&folder).map_err(&failed)? {
            let entry = entry.map_err(&failed)?;
            if entry.file_name().to_string_lossy().starts_with(PARTIAL) {
                fs::remove_file(entry.path()).map_err(&failed)?;
            }
        }
        Ok(Self {
            folder,
            _lock: lock,
        })
    }

    /// Makes a copy and lets the old ones go.
    pub fn make(
        &self,
        connection: &Connection,
        kind: BackupKind,
        at: i64,
    ) -> Result<BackupRow, OpenError> {
        let partial = self.copy(connection)?;
        let failed = failed(&self.folder);
        let (name, at) = self.free_name(connection, kind.name(), at)?;
        let size = fs::metadata(&partial).map_err(&failed)?.len();
        fs::rename(&partial, self.folder.join(&name)).map_err(&failed)?;
        sync_folder(&self.folder).map_err(&failed)?;
        self.rotate(at, &name)?;
        tracing::info!(name, size, "backup made");
        Ok(BackupRow {
            name,
            kind,
            size,
            at,
        })
    }

    /// Makes a copy that has no name: it disappears when it is closed.
    fn passing(&self, connection: &Connection) -> Result<fs::File, OpenError> {
        let partial = self.copy(connection)?;
        fs::File::open(&partial)
            .and_then(|file| fs::remove_file(&partial).map(|()| file))
            .map_err(failed(&self.folder))
    }

    /// Writes a consistent copy and reads it again before anybody trusts it. The final name comes
    /// later, so a half-written file never looks like a backup.
    fn copy(&self, connection: &Connection) -> Result<PathBuf, OpenError> {
        let partial = self.folder.join(PARTIAL);
        let made = connection
            .execute("VACUUM INTO ?1", [partial.to_string_lossy()])
            .map_err(OpenError::from)
            .and_then(|_| check(&partial))
            .and_then(|_| sync(&partial).map_err(failed(&self.folder)));
        if let Err(error) = made {
            // A full disk needs this room back at once.
            let _ = fs::remove_file(&partial);
            return Err(error);
        }
        Ok(partial)
    }

    /// The name tells the time to the second: two copies made in the same one must not share it.
    fn free_name(
        &self,
        connection: &Connection,
        kind: &str,
        at: i64,
    ) -> Result<(String, i64), OpenError> {
        let mut at = at - at % 1000;
        loop {
            let time: String = connection.query_row(
                "SELECT strftime('%Y-%m-%d-%H%M%S', ?1 / 1000, 'unixepoch')",
                [at],
                |row| row.get(0),
            )?;
            let name = format!("battuta-{time}-{kind}.db");
            if !self.folder.join(&name).exists() {
                return Ok((name, at));
            }
            at += 1000;
        }
    }

    /// The copy just made stays whatever happens: while the clock was wrong, the others may have
    /// got names that make them look newer.
    fn rotate(&self, at: i64, made: &str) -> Result<(), OpenError> {
        let held = held(&self.folder)?;
        for name in outdated(&held, at).into_iter().filter(|name| *name != made) {
            fs::remove_file(self.folder.join(name)).map_err(failed(&self.folder))?;
        }
        Ok(())
    }

    /// Keeps the database that is about to be replaced. One that is too damaged for a clean copy is
    /// kept as it is, with its log.
    fn put_aside(&self, database: &Path, at: i64) -> Result<String, OpenError> {
        // Only for reading: SQLite may delete a log that it cannot make sense of.
        let copied = db::connect(database, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(OpenError::from)
            .and_then(|connection| self.make(&connection, BackupKind::Restore, at));
        if let Ok(row) = copied {
            return Ok(row.name);
        }
        let (name, _) = self.free_name(&Connection::open_in_memory()?, DAMAGED, at)?;
        for end in ["", "-wal"] {
            let from = with_end(database, end);
            if from.exists() {
                let partial = self.folder.join(PARTIAL);
                let kept = fs::copy(from, &partial)
                    .and_then(|_| sync(&partial))
                    .and_then(|()| fs::rename(&partial, self.folder.join(format!("{name}{end}"))));
                if let Err(error) = kept {
                    // As above: this may be the disk that is full.
                    let _ = fs::remove_file(&partial);
                    return Err(failed(&self.folder)(error));
                }
            }
        }
        sync_folder(&self.folder).map_err(failed(&self.folder))?;
        Ok(name)
    }
}

/// Which copies have to go, and none of the newest: from the nights, one for each of the last days
/// and one for each of the last weeks. Days without a copy do not count, so a server that was off
/// for a month still has its backups.
///
/// The clock can be wrong, now or on the day of a copy. One from the future takes the place of no
/// other, and goes when there is a whole week of nights without it.
fn outdated(held: &[Held], now: i64) -> Vec<&str> {
    let (ahead, mut held): (Vec<_>, Vec<_>) = held.iter().partition(|copy| copy.at > now + DAY);
    held.sort_by(|one, other| other.name.cmp(&one.name));
    // Without any other of these weeks, it may be the clock that says they are old.
    let is_recent = |copy: &&Held| copy.at < now && copy.at >= now - LONGEST;
    let some_recent = held.iter().any(is_recent);
    let (mut days, mut weeks) = (BTreeSet::new(), BTreeSet::new());
    let mut others = Vec::new();
    let mut old: Vec<_> = held
        .into_iter()
        .filter(|copy| {
            if copy.kind == Some(BackupKind::Night) {
                let of_day = days.len() < DAYS && days.insert(&copy.day);
                let of_week = weeks.len() < WEEKS && weeks.insert(&copy.week);
                return !of_day && !of_week;
            }
            others.push(copy.kind);
            let same = others.iter().filter(|kind| **kind == copy.kind).count();
            // The log of a damaged database is a file more.
            let most = if copy.kind.is_none() { 2 } else { 1 } * OTHERS;
            same > most || some_recent && copy.at < now - LONGEST
        })
        .collect();
    if days.len() == DAYS {
        old.extend(ahead);
    }
    old.into_iter().map(|copy| copy.name.as_str()).collect()
}

/// Everything in the folder that has one of our names.
fn held(folder: &Path) -> Result<Vec<Held>, OpenError> {
    let entries = match fs::read_dir(folder) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries.map_err(failed(folder))?,
    };
    // Only for its calendar.
    let calendar = Connection::open_in_memory()?;
    let mut held = Vec::new();
    for entry in entries {
        let name = entry.map_err(failed(folder))?.file_name();
        if let Some(name) = name.to_str() {
            held.extend(read_name(&calendar, name)?);
        }
    }
    Ok(held)
}

/// `battuta-2026-12-25-030000-night.db`, or nothing when the name is not one of ours.
fn read_name(calendar: &Connection, name: &str) -> rusqlite::Result<Option<Held>> {
    let Some((time, kind)) = name
        .strip_prefix("battuta-")
        .and_then(|rest| rest.split_at_checked("2026-12-25-030000".len()))
    else {
        return Ok(None);
    };
    let kind = match kind {
        "-night.db" => Some(BackupKind::Night),
        "-hand.db" => Some(BackupKind::Hand),
        "-upgrade.db" => Some(BackupKind::Upgrade),
        "-restore.db" => Some(BackupKind::Restore),
        "-damaged.db" | "-damaged.db-wal" => None,
        _ => return Ok(None),
    };
    let ours = time.bytes().enumerate().all(|(place, byte)| match place {
        4 | 7 | 10 => byte == b'-',
        _ => byte.is_ascii_digit(),
    });
    if !ours {
        return Ok(None);
    }
    let (day, clock) = (&time[..10], &time[11..]);
    calendar
        .query_row(
            "SELECT unixepoch(?1), strftime('%G-%V', ?1) WHERE unixepoch(?1) IS NOT NULL",
            [format!(
                "{day} {}:{}:{}",
                &clock[..2],
                &clock[2..4],
                &clock[4..]
            )],
            |row| {
                Ok(Held {
                    name: name.to_owned(),
                    kind,
                    at: row.get::<_, i64>(0)? * 1000,
                    day: day.to_owned(),
                    week: row.get(1)?,
                })
            },
        )
        .optional()
}

/// The backups in the folder, the latest first.
pub fn list(data: &Path) -> Result<Vec<BackupRow>, OpenError> {
    let folder = data.join("backup");
    let mut rows = Vec::new();
    for copy in held(&folder)? {
        // One of them may have gone in the meantime.
        if let Some(kind) = copy.kind
            && let Ok(about) = fs::metadata(folder.join(&copy.name))
        {
            rows.push(BackupRow {
                name: copy.name,
                kind,
                size: about.len(),
                at: copy.at,
            });
        }
    }
    rows.sort_by(|one, other| (other.at, &other.name).cmp(&(one.at, &one.name)));
    Ok(rows)
}

/// Opens a backup by its name. Only the names that this file gives are looked for, so none of them
/// can lead to another folder.
pub fn find(data: &Path, name: &str) -> Result<Option<fs::File>, OpenError> {
    let ours = read_name(&Connection::open_in_memory()?, name)?;
    if ours.is_none_or(|copy| copy.kind.is_none()) {
        return Ok(None);
    }
    let folder = data.join("backup");
    match fs::File::open(folder.join(name)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        file => file.map(Some).map_err(failed(&folder)),
    }
}

/// `battuta backup`: a copy made beside a running server, or without one.
pub fn command(data: &Path, out: Option<&mut dyn Write>) -> Result<Option<String>, Box<dyn Error>> {
    // In this order: no restore can take the file away while it is open.
    let shelf = Shelf::open(data)?;
    let connection = db::connect(&data.join(db::FILE), OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let Some(out) = out else {
        let name = shelf.make(&connection, BackupKind::Hand, now())?.name;
        note(&connection, "$ battuta backup", "backup_made", &name)?;
        return Ok(Some(name));
    };
    let mut copy = shelf.passing(&connection)?;
    note(&connection, "$ battuta backup", "backup_downloaded", "")?;
    // Whoever reads may be slow: the server can use the folder meanwhile.
    drop(connection);
    drop(shelf);
    io::copy(&mut copy, out)?;
    out.flush()?;
    Ok(None)
}

/// `battuta restore`: puts a copy in the place of the database, with the server stopped. What was
/// there goes on the shelf, and the name that it gets there comes back.
pub fn restore(data: &Path, from: &mut dyn Read, name: &str) -> Result<Option<String>, OpenError> {
    let _claimed = db::claim(data)?;
    finish_restore(data)?;
    // Before the present database is read: another Battuta could be making a backup of it.
    let shelf = Shelf::open(data)?;
    let aside = bring(data, from, name).and_then(|()| {
        let present = data.join(db::FILE);
        let aside = present
            .exists()
            .then(|| shelf.put_aside(&present, now()))
            .transpose()?;
        fs::rename(data.join(INCOMING), data.join(RESTORED))
            .and_then(|()| sync_folder(data))
            .map_err(failed(data))?;
        Ok(aside)
    });
    // After a failure this only takes the incoming file away.
    finish_restore(data)?;
    aside
}

/// Copies the new database into the folder, and checks it there.
fn bring(data: &Path, from: &mut dyn Read, name: &str) -> Result<(), OpenError> {
    let path = data.join(INCOMING);
    fs::File::create(&path)
        .and_then(|mut file| io::copy(from, &mut file))
        .map_err(failed(data))?;
    let version = check(&path)?;
    db::known(version)?;
    let connection = db::connect(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    // A copy of a file that was in use would look for a log of its own next to it.
    connection.pragma_update(None, "journal_mode", "delete")?;
    note(&connection, "$ battuta restore", "backup_restored", name)?;
    if connection.table_exists(None, "token")? {
        // One that was used after the copy was made would work a second time.
        connection.execute(
            "UPDATE token SET revoked_at = ?1 WHERE kind = 'reset' AND revoked_at IS NULL",
            [now()],
        )?;
    }
    drop(connection);
    sync(&path).map_err(failed(data))
}

/// Brings an interrupted restore to its end, or takes away what never became one. Every step can
/// be done twice, and the last one is a single rename.
pub fn finish_restore(data: &Path) -> Result<(), OpenError> {
    let remove = |name: &str| match fs::remove_file(data.join(name)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        done => done,
    };
    let finish = || {
        for end in ["", "-wal", "-shm"] {
            remove(&format!("{INCOMING}{end}"))?;
        }
        if !data.join(RESTORED).exists() {
            return Ok(());
        }
        // SQLite would write the log of the old database over the new one.
        for end in ["-wal", "-shm", "-journal"] {
            remove(&format!("{}{end}", db::FILE))?;
        }
        sync_folder(data)?;
        fs::rename(data.join(RESTORED), data.join(db::FILE))?;
        sync_folder(data)
    };
    finish().map_err(failed(data))
}

/// Reads a whole copy and says which version of the database it is.
fn check(path: &Path) -> Result<i64, OpenError> {
    let connection = db::connect(path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let owner: i32 = connection.pragma_query_value(None, "application_id", |row| row.get(0))?;
    if owner != db::APPLICATION_ID {
        return Err(OpenError::NotOurs(path.to_owned()));
    }
    let verdict: String = connection.query_row("PRAGMA quick_check(1)", [], |row| row.get(0))?;
    if verdict != "ok" {
        return Err(OpenError::Damaged(verdict));
    }
    connection.query_row("SELECT guests FROM platform", [], |_| Ok(()))?;
    Ok(connection.pragma_query_value(None, "user_version", |row| row.get(0))?)
}

/// Commands leave their mark too. A database from before the accounts has no place for it.
fn note(
    connection: &Connection,
    command: &str,
    action: &str,
    subject: &str,
) -> rusqlite::Result<()> {
    if connection.table_exists(None, "audit")? {
        crate::admin::audit(connection, command, action, subject)?;
    }
    Ok(())
}

fn failed(folder: &Path) -> impl Fn(io::Error) -> OpenError + use<> {
    let folder = folder.to_owned();
    move |error| OpenError::Folder(folder.clone(), error)
}

fn with_end(path: &Path, end: &str) -> PathBuf {
    let mut path = path.as_os_str().to_owned();
    path.push(end);
    path.into()
}

fn sync(file: &Path) -> io::Result<()> {
    fs::File::open(file)?.sync_all()
}

/// A rename is only safe on the disk once its folder is.
fn sync_folder(folder: &Path) -> io::Result<()> {
    sync(folder)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    const NOW: i64 = 1_798_182_000_000; // 2026-12-25 07:00 UTC

    fn night(day: i64) -> Held {
        let calendar = Connection::open_in_memory().expect("a calendar");
        let day: String = calendar
            .query_row(
                "SELECT date('2026-12-25', ?1)",
                [format!("-{day} days")],
                |row| row.get(0),
            )
            .expect("a day");
        read_name(&calendar, &format!("battuta-{day}-030000-night.db"))
            .expect("a working calendar")
            .expect("one of our names")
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
        let days: Vec<_> = held.iter().rev().map(|copy| copy.day.as_str()).collect();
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
        let calendar = Connection::open_in_memory().expect("a calendar");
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
            held.extend(read_name(&calendar, name).expect("a working calendar"));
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
        let calendar = Connection::open_in_memory().expect("a calendar");
        let named = |name: &str| {
            let held = read_name(&calendar, name).expect("a working calendar");
            held.expect("one of our names")
        };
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
                "half of the copy" => fs::write(data.join(INCOMING), &bytes[..5000]),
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
            tokio::time::sleep(std::time::Duration::from_millis(20)).await;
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
            let answer = tokio::time::timeout(std::time::Duration::from_secs(2), db.check()).await;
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
}
