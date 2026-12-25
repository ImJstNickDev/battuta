//! Copies of the database: made while people type, checked, kept for a while, put back.

#[cfg(test)]
mod tests;

use std::{
    collections::BTreeSet,
    error::Error,
    fs,
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

use rusqlite::{Connection, OpenFlags};

use crate::{
    app::now,
    db::{self, OpenError},
    engine::calendar::{DAY, Day},
    wire::{BackupKind, BackupRow},
};

const DAYS: usize = 7;
const WEEKS: usize = 4;
/// Copies that no night has made: this many of each kind, for at most four weeks. Nothing about a
/// person who left stays here for longer than that.
const OTHERS: usize = 4;
const LONGEST: i64 = 28 * DAY;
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
        let partial = copy(connection, &self.folder)?;
        self.add(kind, at, |name| fs::rename(&partial, name))
    }

    fn add(
        &self,
        kind: BackupKind,
        at: i64,
        put: impl FnOnce(PathBuf) -> io::Result<()>,
    ) -> Result<BackupRow, OpenError> {
        let failed = failed(&self.folder);
        let (name, at) = self.free_name(kind.name(), at);
        put(self.folder.join(&name))
            .and_then(|()| sync_folder(&self.folder))
            .map_err(&failed)?;
        let size = fs::metadata(self.folder.join(&name))
            .map_err(&failed)?
            .len();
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
        let partial = copy(connection, &self.folder)?;
        fs::File::open(&partial)
            .and_then(|file| fs::remove_file(&partial).map(|()| file))
            .map_err(failed(&self.folder))
    }

    /// The name tells the time to the second: two copies made in the same one must not share it.
    fn free_name(&self, kind: &str, at: i64) -> (String, i64) {
        let mut at = at - at % 1000;
        loop {
            let (day, second) = (Day::of(at), at % DAY / 1000);
            let (hour, minute, second) = (second / 3600, second / 60 % 60, second % 60);
            let name = format!("battuta-{day}-{hour:02}{minute:02}{second:02}-{kind}.db");
            if !self.folder.join(&name).exists() {
                return (name, at);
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
        let (name, _) = self.free_name(DAMAGED, at);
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

/// Writes a consistent copy and reads it again before anybody trusts it. The final name comes
/// later, so a half-written file never looks like a backup.
fn copy(connection: &Connection, folder: &Path) -> Result<PathBuf, OpenError> {
    let partial = folder.join(PARTIAL);
    let made = connection
        .execute("VACUUM INTO ?1", [partial.to_string_lossy()])
        .map_err(OpenError::from)
        .and_then(|_| check(&partial))
        .and_then(|_| sync(&partial).map_err(failed(folder)));
    if let Err(error) = made {
        // A full disk needs this room back at once.
        let _ = fs::remove_file(&partial);
        return Err(error);
    }
    Ok(partial)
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
                let day = Day::of(copy.at);
                let of_day = days.len() < DAYS && days.insert(day);
                let of_week = weeks.len() < WEEKS && weeks.insert(day.monday());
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
    let mut held = Vec::new();
    for entry in entries {
        let name = entry.map_err(failed(folder))?.file_name();
        if let Some(name) = name.to_str() {
            held.extend(read_name(name));
        }
    }
    Ok(held)
}

/// `battuta-2026-12-25-030000-night.db`, or nothing when the name is not one of ours.
fn read_name(name: &str) -> Option<Held> {
    let (time, kind) = name
        .strip_prefix("battuta-")?
        .split_at_checked("2026-12-25-030000".len())?;
    let kind = match kind {
        "-night.db" => Some(BackupKind::Night),
        "-hand.db" => Some(BackupKind::Hand),
        "-upgrade.db" => Some(BackupKind::Upgrade),
        "-restore.db" => Some(BackupKind::Restore),
        "-damaged.db" | "-damaged.db-wal" => None,
        _ => return None,
    };
    let (day, clock) = time.split_at_checked("2026-12-25".len())?;
    let clock = clock.strip_prefix('-')?;
    if !clock.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let (day, clock): (Day, i64) = (day.parse().ok()?, clock.parse().ok()?);
    let (hour, minute, second) = (clock / 10_000, clock / 100 % 100, clock % 100);
    let midnight = day.noon() - DAY / 2;
    (hour < 24 && minute < 60 && second < 60).then(|| Held {
        name: name.to_owned(),
        kind,
        at: midnight + ((hour * 60 + minute) * 60 + second) * 1000,
    })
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
    if read_name(name).is_none_or(|copy| copy.kind.is_none()) {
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
        accept(data)?;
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

/// Writes the database again if its pages have another size: those of 0.9.0 were smaller, and a
/// backup of it can come back at any time. The new file is a copy like the others, and takes the
/// place of the old one as in a restore: whoever is stopped in the middle still has the old one, as
/// it was. Says whether that one is on the shelf now.
pub fn widen(data: &Path, page: i64) -> Result<bool, OpenError> {
    let present = data.join(db::FILE);
    if !present.exists() {
        return Ok(false);
    }
    let connection = db::connect(&present, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let ask = |what| connection.pragma_query_value(None, what, |row| row.get::<_, i64>(0));
    // An empty file, one of another program and one of a newer release stay as they are.
    if ask("application_id")? != i64::from(db::APPLICATION_ID)
        || db::known(ask("user_version")?).is_err()
        || ask("page_size")? == page
    {
        return Ok(false);
    }
    let written = Shelf::open(data).and_then(|shelf| {
        // The log goes into the file, and no command can write there any more.
        connection.pragma_update(None, "locking_mode", "exclusive")?;
        connection.pragma_update(None, "journal_mode", "delete")?;
        connection.pragma_update(None, "page_size", page)?;
        let size = fs::metadata(&present).map_err(failed(data))?.len();
        tracing::info!(
            size,
            "writing the database again: nothing answers until it is done"
        );
        copy(&connection, data)?;
        // The old file itself, under a second name: it is about to lose the first.
        shelf
            .add(BackupKind::Upgrade, now(), |name| {
                fs::hard_link(&present, name)
            })
            // Not if the shelf is on another disk.
            .or_else(|_| shelf.make(&connection, BackupKind::Upgrade, now()))?;
        accept(data)?;
        finish_restore(data)
    });
    if let Err(error) = &written {
        // It works as it is, and the next start tries again.
        tracing::warn!(%error, "the database keeps its small pages: is there room for a copy?");
    }
    // After a failure this only takes the new file away.
    finish_restore(data)?;
    Ok(written.is_ok())
}

/// The moment when it happens: from now on the file that came in is the database.
fn accept(data: &Path) -> Result<(), OpenError> {
    fs::rename(data.join(INCOMING), data.join(RESTORED))
        .and_then(|()| sync_folder(data))
        .map_err(failed(data))
}

/// Brings an interrupted restore to its end, or takes away what never became one. Every step can
/// be done twice, and the last one is a single rename.
pub fn finish_restore(data: &Path) -> Result<(), OpenError> {
    let remove = |name: &str| match fs::remove_file(data.join(name)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        done => done,
    };
    let finish = || {
        for end in ["", "-wal", "-shm", "-journal"] {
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
