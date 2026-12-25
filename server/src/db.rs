//! `SQLite` storage: one writer, a few readers, all on blocking threads.
//!
//! `SQLite` allows a single writer at a time. Queueing writers here, on a lock,
//! is cheaper and fairer than letting them collide inside the database.

use std::{
    fmt, fs, io,
    os::unix::fs::PermissionsExt as _,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};

use rusqlite::{
    Connection, OpenFlags, Row, Transaction, TransactionBehavior, functions::FunctionFlags,
    types::Type,
};
use rustix::{
    fs::{Access, access},
    io::Errno,
};
use serde::de::DeserializeOwned;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use crate::{
    app::{lock, now},
    backup::{self, Shelf},
    sync::{mark, worth},
    wire::{BackupKind, BackupRow, Backups},
};

pub const FILE: &str = "battuta.db";
const READERS: usize = 4;
/// How long a connection waits for a command that is working on the same file.
const BUSY: Duration = Duration::from_secs(5);
/// Bytes of a page. `SQLite` keeps a run in its page only up to a quarter of it, and gives what is
/// left over a page of its own, mostly empty. The longest stop and its key log take about six
/// thousand: with 16,384 the file of somebody fast was more than twice as large.
const PAGE: i64 = 32_768;
/// Bytes of the write-ahead log. Whoever makes it longer waits until it is emptied, and with 16 MB
/// that was a sixth of a second.
const LOG: i64 = 4 << 20;
/// "Batt" in ASCII: marks the file as ours.
pub const APPLICATION_ID: i32 = 0x4261_7474;
/// Applied in order, never edited after a release. `user_version` in the file
/// counts how many have run.
const MIGRATIONS: &[&str] = &[
    include_str!("../migrations/0001_platform.sql"),
    include_str!("../migrations/0002_accounts.sql"),
    include_str!("../migrations/0003_practice.sql"),
    include_str!("../migrations/0004_play.sql"),
    include_str!("../migrations/0005_sync.sql"),
    include_str!("../migrations/0006_exams.sql"),
    include_str!("../migrations/0007_points.sql"),
    include_str!("../migrations/0008_contact.sql"),
    include_str!("../migrations/0009_given.sql"),
    include_str!("../migrations/0010_text.sql"),
    include_str!("../migrations/0011_room.sql"),
    include_str!("../migrations/0012_ghost.sql"),
    include_str!("../migrations/0013_unlisted.sql"),
];

#[derive(Clone)]
pub struct Db {
    inner: Arc<Inner>,
}

struct Inner {
    folder: PathBuf,
    path: PathBuf,
    /// Idle read connections, opened when first needed.
    readers: Mutex<Vec<Connection>>,
    /// Declared after the readers, so that it closes last: only a connection
    /// that may write can fold the `-wal` file back into the database.
    /// A panic in the middle of a change leaves it usable: the transaction rolls back when it is
    /// dropped.
    writer: Mutex<Connection>,
    permits: Arc<Semaphore>,
    /// One backup at a time. The others wait here, and not on a thread that requests need.
    backing: Arc<Semaphore>,
    /// When the last backup failed. Nothing if it went well.
    failed: Mutex<Option<i64>>,
    /// Keeps other servers out of the folder until the database is closed.
    _lock: fs::File,
}

#[derive(Debug)]
pub enum OpenError {
    Folder(PathBuf, io::Error),
    NetworkDrive(PathBuf),
    InUse(PathBuf),
    NotOurs(PathBuf),
    NotReady(PathBuf),
    /// With what `SQLite` found.
    Damaged(String),
    Newer {
        found: i64,
        known: usize,
    },
    Sqlite(rusqlite::Error),
}

impl fmt::Display for OpenError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Folder(path, error) => write!(
                formatter,
                "cannot write to {}: {error}. If it comes from the host, give it to user 65532",
                path.display()
            ),
            Self::NetworkDrive(path) => write!(
                formatter,
                "{} is on a network drive, where SQLite can corrupt the database. Use a local disk",
                path.display()
            ),
            Self::InUse(path) => write!(
                formatter,
                "another Battuta is already using {}: stop it first",
                path.display()
            ),
            Self::NotOurs(path) => {
                write!(formatter, "{} is not a Battuta database", path.display())
            }
            Self::Damaged(found) => write!(formatter, "the database is damaged: {found}"),
            Self::Newer { found, known } => write!(
                formatter,
                "the database is at version {found}, but this release only supports up to {known}. \
                 Install the newer release again, or restore the backup made before the upgrade: \
                 see docs/install.md"
            ),
            Self::NotReady(path) => write!(
                formatter,
                "{} belongs to another release: start the server of this one first",
                path.display()
            ),
            Self::Sqlite(error) => write!(formatter, "SQLite: {error}"),
        }
    }
}

impl std::error::Error for OpenError {}

impl From<rusqlite::Error> for OpenError {
    fn from(error: rusqlite::Error) -> Self {
        Self::Sqlite(error)
    }
}

/// A query failed, or the thread running it panicked.
#[derive(Debug)]
pub struct DbError(String);

impl fmt::Display for DbError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl std::error::Error for DbError {}

impl From<io::Error> for DbError {
    fn from(error: io::Error) -> Self {
        Self(error.to_string())
    }
}

impl From<OpenError> for DbError {
    fn from(error: OpenError) -> Self {
        Self(error.to_string())
    }
}

impl From<rusqlite::Error> for DbError {
    fn from(error: rusqlite::Error) -> Self {
        Self(error.to_string())
    }
}

impl Db {
    /// Opens the database in `folder`, creating or upgrading it when needed.
    pub fn open(folder: &Path) -> Result<Self, OpenError> {
        let claimed = claim(folder)?;
        backup::finish_restore(folder)?;
        let path = folder.join(FILE);
        // SQLite opens a file that it cannot write to without a word, and of one that it cannot
        // read it does not say why.
        if let Err(error) = access(&path, Access::READ_OK | Access::WRITE_OK)
            && error != Errno::NOENT
        {
            return Err(OpenError::Folder(path, error.into()));
        }
        let kept = backup::widen(folder, PAGE)?;
        let mut writer = connect(
            &path,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE,
        )?;
        // A new file is born with it.
        writer.pragma_update(None, "page_size", PAGE)?;
        writer.pragma_update(None, "journal_mode", "wal")?;
        writer.pragma_update(None, "wal_autocheckpoint", LOG / PAGE)?;
        // Deleted rows are overwritten, because people can erase their key
        // timings. That covers this file only: `forget_deleted` does the `-wal` one.
        writer.pragma_update(None, "secure_delete", true)?;
        // Without it, a row that INSERT OR REPLACE takes away wakes no trigger.
        writer.pragma_update(None, "recursive_triggers", true)?;
        // Innocuous, or the triggers could not call it: the schema is not trusted.
        writer.create_scalar_function(
            "run_mark",
            1,
            FunctionFlags::SQLITE_UTF8
                | FunctionFlags::SQLITE_DETERMINISTIC
                | FunctionFlags::SQLITE_INNOCUOUS,
            |context| Ok(mark(context.get_raw(0).as_str()?)),
        )?;
        // For a migration.
        writer.create_scalar_function(
            "run_worth",
            2,
            FunctionFlags::SQLITE_UTF8 | FunctionFlags::SQLITE_DETERMINISTIC,
            |context| {
                Ok(worth(
                    context.get_raw(0).as_str()?,
                    context.get_raw(1).as_blob()?,
                ))
            },
        )?;
        // The server may have stopped between an erasure and its `forget_deleted`.
        empty_log(&writer)?;
        migrate(&mut writer, MIGRATIONS, folder, &path, kept)?;
        Ok(Self {
            inner: Arc::new(Inner {
                folder: folder.to_owned(),
                path,
                readers: Mutex::new(Vec::new()),
                writer: Mutex::new(writer),
                permits: Arc::new(Semaphore::new(READERS)),
                backing: Arc::new(Semaphore::new(1)),
                failed: Mutex::new(None),
                _lock: claimed,
            }),
        })
    }

    pub async fn read<T, F>(&self, query: F) -> Result<T, DbError>
    where
        T: Send + 'static,
        F: FnOnce(&Connection) -> rusqlite::Result<T> + Send + 'static,
    {
        self.reading(move |inner| {
            let idle = lock(&inner.readers).pop();
            let connection = match idle {
                Some(connection) => connection,
                None => connect(&inner.path, OpenFlags::SQLITE_OPEN_READ_ONLY)?,
            };
            let result = query(&connection);
            lock(&inner.readers).push(connection);
            Ok(result?)
        })
        .await
    }

    /// Reads the file through a new connection: the others may answer from
    /// memory even when the file is damaged.
    pub async fn check(&self) -> Result<(), DbError> {
        self.reading(|inner| {
            let connection = connect(&inner.path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
            Ok(connection.query_row("SELECT guests FROM platform", [], |_| Ok(()))?)
        })
        .await
    }

    /// Runs `work` with at most `READERS` others. The permit goes with it, and
    /// not with the request: a query continues after its client has left.
    async fn reading<T, F>(&self, work: F) -> Result<T, DbError>
    where
        T: Send + 'static,
        F: FnOnce(&Inner) -> Result<T, DbError> + Send + 'static,
    {
        let permit = permit(&self.inner.permits).await?;
        let inner = Arc::clone(&self.inner);
        blocking(move || {
            let _permit = permit;
            work(&inner)
        })
        .await
    }

    /// Runs `change` in a transaction, rolled back when it returns an error.
    ///
    /// What it deletes stays readable in the write-ahead log until a `forget_deleted`.
    pub async fn write<T, F>(&self, change: F) -> Result<T, DbError>
    where
        T: Send + 'static,
        F: FnOnce(&Transaction<'_>) -> rusqlite::Result<T> + Send + 'static,
    {
        let inner = Arc::clone(&self.inner);
        blocking(move || {
            let mut writer = lock(&inner.writer);
            let transaction = writer.transaction_with_behavior(TransactionBehavior::Immediate)?;
            let value = change(&transaction)?;
            transaction.commit()?;
            Ok(value)
        })
        .await
    }

    /// Takes what was erased out of the write-ahead log too. Waits for whoever is still reading an
    /// older state.
    pub async fn forget_deleted(&self) -> Result<(), DbError> {
        loop {
            let inner = Arc::clone(&self.inner);
            if blocking(move || Ok(empty_log(&lock(&inner.writer))?)).await? {
                return Ok(());
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    }

    /// Makes a backup through a connection of its own: nobody waits for it, not even who writes.
    pub async fn backup(&self, kind: BackupKind) -> Result<BackupRow, DbError> {
        let turn = permit(&self.inner.backing).await?;
        self.back_up(turn, kind).await
    }

    /// The same, or nothing when another one is being made: a queue of them would fill the disk
    /// with work for hours.
    pub async fn backup_now(&self, kind: BackupKind) -> Result<Option<BackupRow>, DbError> {
        match Arc::clone(&self.inner.backing).try_acquire_owned() {
            Ok(turn) => self.back_up(turn, kind).await.map(Some),
            Err(_) => Ok(None),
        }
    }

    async fn back_up(
        &self,
        turn: OwnedSemaphorePermit,
        kind: BackupKind,
    ) -> Result<BackupRow, DbError> {
        let inner = Arc::clone(&self.inner);
        blocking(move || {
            let _turn = turn;
            let made = Shelf::open(&inner.folder).and_then(|shelf| {
                let connection = connect(&inner.path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
                shelf.make(&connection, kind, now())
            });
            *lock(&inner.failed) = made.is_err().then(now);
            Ok(made?)
        })
        .await
    }

    pub async fn backups(&self) -> Result<Backups, DbError> {
        let inner = Arc::clone(&self.inner);
        blocking(move || {
            Ok(Backups {
                rows: backup::list(&inner.folder)?,
                failed_at: *lock(&inner.failed),
            })
        })
        .await
    }

    /// Opens a backup to send it. Nothing if there is none with this name.
    pub async fn open_backup(&self, name: String) -> Result<Option<fs::File>, DbError> {
        let inner = Arc::clone(&self.inner);
        blocking(move || Ok(backup::find(&inner.folder, &name)?)).await
    }
}

/// False when a reader was in the way: the log still has everything. It does not wait for one, or
/// a backup would keep out everybody who writes.
fn empty_log(writer: &Connection) -> rusqlite::Result<bool> {
    writer.busy_timeout(Duration::ZERO)?;
    let emptied = writer.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| {
        Ok(row.get::<_, i64>(0)? == 0)
    });
    writer.busy_timeout(BUSY)?;
    emptied
}

/// For a command that runs while the server does: it takes no lock and upgrades nothing.
pub fn beside(folder: &Path) -> Result<Connection, OpenError> {
    let path = folder.join(FILE);
    let connection = connect(&path, OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    let found: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    if usize::try_from(found) != Ok(MIGRATIONS.len()) {
        return Err(OpenError::NotReady(path));
    }
    Ok(connection)
}

async fn permit(from: &Arc<Semaphore>) -> Result<OwnedSemaphorePermit, DbError> {
    Arc::clone(from)
        .acquire_owned()
        .await
        .map_err(|error| DbError(error.to_string()))
}

pub async fn blocking<T, F>(work: F) -> Result<T, DbError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, DbError> + Send + 'static,
{
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| DbError(error.to_string()))?
}

pub fn connect(path: &Path, mode: OpenFlags) -> rusqlite::Result<Connection> {
    // The locks of `Db` already keep a connection on one thread at a time.
    let connection = Connection::open_with_flags(path, mode | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    connection.busy_timeout(BUSY)?;
    connection.pragma_update(None, "synchronous", "normal")?;
    connection.pragma_update(None, "foreign_keys", true)?;
    connection.pragma_update(None, "trusted_schema", false)?;
    Ok(connection)
}

/// Locks the folder and proves that it can be written to. Two servers on the
/// same folder would both apply the same upgrades.
pub fn claim(folder: &Path) -> Result<fs::File, OpenError> {
    let failed = |error| OpenError::Folder(folder.to_owned(), error);
    let lock = fs::create_dir_all(folder)
        .and_then(|()| fs::File::open(folder))
        .map_err(failed)?;
    if on_network_drive(folder) {
        return Err(OpenError::NetworkDrive(folder.to_owned()));
    }
    lock.try_lock().map_err(|error| match error {
        fs::TryLockError::WouldBlock => OpenError::InUse(folder.to_owned()),
        fs::TryLockError::Error(error) => failed(error),
    })?;
    let probe = folder.join(".write-test");
    fs::write(&probe, [])
        .and_then(|()| fs::remove_file(&probe))
        .map_err(failed)?;
    // Whoever owns the folder may be somebody on the host: then the rules are theirs.
    if let Err(error) = close_to_others(folder) {
        tracing::warn!(%error, "other users of this computer may be able to read the data");
    }
    Ok(lock)
}

/// Older releases let everybody on the computer read the database and its copies.
fn close_to_others(folder: &Path) -> io::Result<()> {
    let mut ours = Vec::new();
    for folder in [folder.to_owned(), folder.join("backup")] {
        if !folder.exists() {
            continue;
        }
        for entry in fs::read_dir(&folder)? {
            let entry = entry?;
            let named = entry.file_name().to_string_lossy().starts_with("battuta");
            if named && entry.file_type()?.is_file() {
                ours.push(entry.path());
            }
        }
        ours.push(folder);
    }
    let close = |path: PathBuf| {
        let mode = fs::metadata(&path)?.permissions().mode();
        let own = mode & 0o700;
        if mode & 0o777 == own {
            return Ok(());
        }
        fs::set_permissions(path, fs::Permissions::from_mode(own))
    };
    // All of them, also when one is not ours to change: a folder of the host has our files in it.
    ours.into_iter().map(close).fold(Ok(()), Result::and)
}

#[cfg(target_os = "linux")]
fn on_network_drive(folder: &Path) -> bool {
    // NFS, SMB, CIFS and SMB2, from linux/magic.h.
    const NETWORK: [u32; 4] = [0x6969, 0x517B, 0xFF53_4D42, 0xFE53_4D42];
    // The kernel's numbers have 32 bits, whatever the width of the field.
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    rustix::fs::statfs(folder).is_ok_and(|system| NETWORK.contains(&(system.f_type as u32)))
}

#[cfg(not(target_os = "linux"))]
fn on_network_drive(_folder: &Path) -> bool {
    false
}

/// A column that holds JSON.
pub fn from_json<T: DeserializeOwned>(row: &Row<'_>, column: usize) -> rusqlite::Result<T> {
    serde_json::from_str(row.get_ref(column)?.as_str()?).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(column, Type::Text, error.into())
    })
}

/// Refuses a database made by a newer release.
pub fn known(version: i64) -> Result<(), OpenError> {
    if usize::try_from(version).is_ok_and(|version| version <= MIGRATIONS.len()) {
        return Ok(());
    }
    Err(OpenError::Newer {
        found: version,
        known: MIGRATIONS.len(),
    })
}

/// `kept` when the file from before is on the shelf already.
fn migrate(
    connection: &mut Connection,
    migrations: &[&str],
    folder: &Path,
    path: &Path,
    kept: bool,
) -> Result<(), OpenError> {
    let found: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let owner: i32 = connection.pragma_query_value(None, "application_id", |row| row.get(0))?;
    let tables: i64 =
        connection.query_row("SELECT count(*) FROM sqlite_schema", [], |row| row.get(0))?;
    if owner != APPLICATION_ID && (owner != 0 || tables > 0) {
        return Err(OpenError::NotOurs(path.to_owned()));
    }
    let done = usize::try_from(found).unwrap_or(usize::MAX);
    if done > migrations.len() {
        return Err(OpenError::Newer {
            found,
            known: migrations.len(),
        });
    }
    if done > 0 && done < migrations.len() && !kept {
        Shelf::open(folder)?.make(connection, BackupKind::Upgrade, now())?;
    }
    for (version, sql) in (1_i64..).zip(migrations).skip(done) {
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        transaction.execute_batch(sql)?;
        transaction.pragma_update(None, "application_id", APPLICATION_ID)?;
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
    }
    let version = migrations.len();
    if done == 0 {
        tracing::info!(version, "database created");
    } else if done < version {
        tracing::info!(from = done, version, "database upgraded");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::NEVER;

    /// The size of its pages, how it is written, and a mark.
    fn about(path: &Path) -> (i64, String, bool) {
        let ask = "SELECT page_size, journal_mode, guests
                   FROM pragma_page_size, pragma_journal_mode, platform";
        Connection::open(path)
            .and_then(|connection| {
                connection.query_row(ask, [], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
            })
            .expect("a database")
    }

    /// As the first release made it, with the mark.
    fn of_the_first_release(path: &Path) -> Connection {
        let connection = Connection::open(path).expect("open again");
        connection
            .execute_batch(
                "UPDATE platform SET guests = 1;
                 PRAGMA journal_mode = delete; PRAGMA page_size = 4096; VACUUM;
                 PRAGMA journal_mode = wal;",
            )
            .expect("small pages");
        connection
    }

    #[test]
    fn a_database_of_the_first_release_is_written_again() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let path = folder.path().join(FILE);
        drop(Db::open(folder.path()).expect("new database"));
        assert_eq!(about(&path), (PAGE, "wal".to_owned(), false));
        let old = of_the_first_release(&path);
        // Somebody who reads meanwhile is in the way, and nobody is kept out for that.
        old.execute_batch("BEGIN; SELECT * FROM platform;")
            .expect("a reader");
        drop(Db::open(folder.path()).expect("the same database"));
        assert_eq!(about(&path), (4096, "wal".to_owned(), true));
        drop(old);
        let copies = || backup::list(folder.path()).expect("readable folder");
        assert!(copies().is_empty(), "nothing has changed");

        drop(Db::open(folder.path()).expect("the same database"));
        // At the second start there is nothing left to do.
        drop(Db::open(folder.path()).expect("the same database"));
        assert_eq!(about(&path), (PAGE, "wal".to_owned(), true));
        let version = i64::try_from(MIGRATIONS.len()).expect("small number");
        assert_eq!(self::version(&path), version);
        // The copy is the old file itself: nothing is written twice.
        assert_eq!(copies().len(), 1);
        assert_eq!(copies()[0].kind, BackupKind::Upgrade);
        let kept = folder.path().join("backup").join(&copies()[0].name);
        assert_eq!(about(&kept), (4096, "delete".to_owned(), true));
    }

    #[test]
    #[cfg(target_os = "linux")]
    fn the_old_file_is_copied_to_a_shelf_on_another_disk() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let path = folder.path().join(FILE);
        drop(Db::open(folder.path()).expect("new database"));
        drop(of_the_first_release(&path));
        let other = tempfile::tempdir_in("/dev/shm").expect("a disk in memory");
        std::os::unix::fs::symlink(other.path(), folder.path().join("backup"))
            .expect("a writable folder");
        drop(Db::open(folder.path()).expect("the same database"));
        assert_eq!(about(&path), (PAGE, "wal".to_owned(), true));
        let copies = backup::list(folder.path()).expect("readable folder");
        assert_eq!(copies.len(), 1);
        assert!(about(&other.path().join(&copies[0].name)).2);
    }

    #[tokio::test]
    async fn the_longest_stop_has_room_in_its_page() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        db.write(|change| {
            change.execute_batch(
                "INSERT INTO user (id, handle, name, folded, role, created_at)
                 VALUES (1, zeroblob(16), 'Ada', 'ada', 'owner', 0);
                 -- 1,200 letters, some of them wrong: the text, and the keys once packed.
                 INSERT INTO run (user, id, seq, at, day, place, language, layout, body, keys, typed, time)
                 VALUES (1, 'one', 1, 0, '', '', '', '', hex(zeroblob(750)), randomblob(5500), 0, 0);",
            )
        })
        .await
        .expect("a run");
        let apart = "SELECT count(*) FROM dbstat WHERE pagetype = 'overflow'";
        let apart: i64 = db
            .read(move |connection| connection.query_row(apart, [], |row| row.get(0)))
            .await
            .expect("the pages");
        assert_eq!(apart, 0);
    }

    #[test]
    fn only_the_server_reads_its_files() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let data = folder.path();
        drop(Db::open(data).expect("new database"));
        let backup = data.join("backup");
        fs::create_dir(&backup).expect("a writable folder");
        let old = backup.join("battuta-2026-12-25-030000-night.db");
        fs::write(&old, "").expect("a writable folder");
        let other = data.join("notes.txt");
        fs::write(&other, "").expect("a writable folder");
        let paths = [data, &backup, &data.join(FILE), &old, &other];
        for path in paths {
            let mode = if path.is_dir() { 0o755 } else { 0o644 };
            fs::set_permissions(path, fs::Permissions::from_mode(mode)).expect("our own file");
        }
        let db = Db::open(data).expect("the same database");
        let mode = |path: &Path| {
            let about = fs::metadata(path).expect("a file");
            about.permissions().mode() & 0o777
        };
        assert_eq!(paths.map(mode), [0o700, 0o700, 0o600, 0o600, 0o644]);
        // SQLite gives its log the mode of the database.
        assert_eq!(mode(&data.join("battuta.db-wal")), 0o600);
        drop(db);
    }

    fn version(path: &Path) -> i64 {
        Connection::open(path)
            .and_then(|connection| {
                connection.pragma_query_value(None, "user_version", |row| row.get(0))
            })
            .expect("readable database")
    }

    #[tokio::test]
    async fn creates_reads_and_writes() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        db.write(|transaction| transaction.execute("UPDATE platform SET guests = 1", []))
            .await
            .expect("write");
        let guests: bool = db
            .read(|connection| {
                connection.query_row("SELECT guests FROM platform", [], |row| row.get(0))
            })
            .await
            .expect("read");
        assert!(guests);
    }

    #[tokio::test]
    async fn a_failed_write_changes_nothing() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        let result = db
            .write(|transaction| {
                transaction.execute("UPDATE platform SET guests = 1", [])?;
                transaction.execute("UPDATE platform SET guests = 7", [])
            })
            .await;
        assert!(result.is_err());
        let guests: bool = db
            .read(|connection| {
                connection.query_row("SELECT guests FROM platform", [], |row| row.get(0))
            })
            .await
            .expect("read");
        assert!(!guests);
    }

    #[tokio::test]
    async fn readers_cannot_write() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        let result = db
            .read(|connection| connection.execute("UPDATE platform SET guests = 1", []))
            .await;
        assert!(result.is_err());
    }

    #[tokio::test]
    async fn an_abandoned_query_keeps_its_place() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        let (finish, end) = std::sync::mpsc::channel::<()>();
        let query = db.read(move |_| Ok(end.recv().is_ok()));
        // The client leaves before the answer.
        assert!(
            tokio::time::timeout(Duration::from_millis(20), query)
                .await
                .is_err()
        );
        assert_eq!(db.inner.permits.available_permits(), READERS - 1);
        drop(finish);
    }

    /// A backup of a large database is one long read.
    #[tokio::test]
    async fn whoever_reads_does_not_stop_whoever_writes_after_an_erasure() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        let touch = |change: &Transaction<'_>| change.execute("UPDATE platform SET guests = 1", []);
        db.write(touch).await.expect("write");
        let reader = connect(&db.inner.path, OpenFlags::SQLITE_OPEN_READ_ONLY).expect("a reader");
        reader
            .execute_batch("BEGIN; SELECT guests FROM platform;")
            .expect("a long read");
        db.write(touch).await.expect("write");
        let erasing = tokio::spawn({
            let db = db.clone();
            async move { db.forget_deleted().await }
        });
        tokio::time::sleep(Duration::from_millis(50)).await;
        tokio::time::timeout(NEVER, db.write(touch))
            .await
            .expect("nobody waits")
            .expect("write");
        assert!(!erasing.is_finished());
        drop(reader);
        erasing.await.expect("a task").expect("an empty log");
    }

    #[tokio::test]
    async fn the_check_notices_a_damaged_file() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        db.check().await.expect("healthy");
        for file in ["battuta.db", "battuta.db-wal"] {
            fs::write(folder.path().join(file), [0xAA; 16_384]).expect("writable file");
        }
        assert!(db.check().await.is_err());
    }

    #[test]
    fn one_server_for_each_folder() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let first = Db::open(folder.path()).expect("new database");
        assert!(matches!(Db::open(folder.path()), Err(OpenError::InUse(_))));
        drop(first);
        assert!(Db::open(folder.path()).is_ok());
    }

    #[test]
    fn refuses_a_file_it_cannot_read_or_write() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let path = folder.path().join(FILE);
        drop(Db::open(folder.path()).expect("new database"));
        for mode in [0o000, 0o200, 0o400] {
            fs::set_permissions(&path, fs::Permissions::from_mode(mode)).expect("own file");
            // Permissions do not stop the root user.
            if fs::File::options()
                .read(true)
                .write(true)
                .open(&path)
                .is_err()
            {
                assert!(matches!(
                    Db::open(folder.path()),
                    Err(OpenError::Folder(..))
                ));
            }
        }
    }

    #[tokio::test]
    async fn closing_leaves_a_single_file() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let db = Db::open(folder.path()).expect("new database");
        db.write(|transaction| transaction.execute("UPDATE platform SET guests = 1", []))
            .await
            .expect("write");
        db.read(|connection| connection.query_row("SELECT 1", [], |row| row.get::<_, i64>(0)))
            .await
            .expect("read");
        drop(db);
        let files: Vec<_> = fs::read_dir(folder.path())
            .expect("readable folder")
            .map(|entry| entry.expect("readable entry").file_name())
            .collect();
        assert_eq!(files, [FILE]);
    }

    /// Two changes made side by side can take the same number, or leave a file out.
    #[test]
    fn every_migration_is_run_in_the_order_of_its_number() {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
        let mut files: Vec<_> = fs::read_dir(folder)
            .unwrap()
            .map(|file| file.unwrap().path())
            .collect();
        files.sort();
        assert_eq!(files.len(), MIGRATIONS.len());
        for (number, (file, sql)) in (1..).zip(files.iter().zip(MIGRATIONS)) {
            let name = file.file_name().unwrap().to_string_lossy();
            assert!(name.starts_with(&format!("{number:04}_")), "{name}");
            assert_eq!(fs::read_to_string(file).unwrap(), *sql, "{name}");
        }
    }

    #[test]
    fn an_upgrade_keeps_a_copy_of_the_old_file() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let path = folder.path().join(FILE);
        drop(Db::open(folder.path()).expect("new database"));

        let next = [
            MIGRATIONS,
            &["CREATE TABLE later (id INTEGER PRIMARY KEY) STRICT;"],
        ]
        .concat();
        let mut connection = Connection::open(&path).expect("open again");
        migrate(&mut connection, &next, folder.path(), &path, false).expect("upgrade");

        let old = i64::try_from(MIGRATIONS.len()).expect("small number");
        assert_eq!(version(&path), old + 1);
        let copies = backup::list(folder.path()).expect("readable folder");
        assert_eq!(copies.len(), 1);
        assert_eq!(copies[0].kind, BackupKind::Upgrade);
        assert_eq!(
            version(&folder.path().join("backup").join(&copies[0].name)),
            old
        );
    }

    #[test]
    fn a_broken_migration_leaves_the_old_version() {
        let folder = tempfile::tempdir().expect("temporary folder");
        let path = folder.path().join(FILE);
        drop(Db::open(folder.path()).expect("new database"));

        let next = [
            MIGRATIONS,
            &["CREATE TABLE later (id INTEGER) STRICT; nonsense;"],
        ]
        .concat();
        let mut connection = Connection::open(&path).expect("open again");
        assert!(migrate(&mut connection, &next, folder.path(), &path, false).is_err());
        assert_eq!(
            version(&path),
            i64::try_from(MIGRATIONS.len()).expect("small number")
        );
        assert!(
            !connection
                .table_exists(None, "later")
                .expect("readable schema")
        );
    }

    #[test]
    fn refuses_a_newer_or_foreign_file() {
        let folder = tempfile::tempdir().expect("temporary folder");
        drop(Db::open(folder.path()).expect("new database"));
        Connection::open(folder.path().join(FILE))
            .and_then(|connection| {
                connection.execute_batch(
                    "PRAGMA user_version = 999;
                     PRAGMA journal_mode = delete; PRAGMA page_size = 4096; VACUUM;",
                )
            })
            .expect("raise the version");
        assert!(matches!(
            Db::open(folder.path()),
            Err(OpenError::Newer { found: 999, .. })
        ));

        let other = tempfile::tempdir().expect("temporary folder");
        Connection::open(other.path().join(FILE))
            .and_then(|connection| connection.execute_batch("CREATE TABLE someone_else (id)"))
            .expect("foreign database");
        assert!(matches!(Db::open(other.path()), Err(OpenError::NotOurs(_))));
        for folder in [folder, other] {
            let shelf = folder.path().join("backup");
            assert!(!shelf.exists(), "nobody writes them again");
        }
    }
}
