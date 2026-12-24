//! `SQLite` storage: one writer, a few readers, all on blocking threads.
//!
//! `SQLite` allows a single writer at a time. Queueing writers here, on a lock,
//! is cheaper and fairer than letting them collide inside the database.

use std::{
    fmt, fs, io,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, PoisonError},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, Transaction, TransactionBehavior};
use tokio::sync::Semaphore;

const FILE: &str = "battuta.db";
const READERS: usize = 4;
/// "Batt" in ASCII: marks the file as ours.
const APPLICATION_ID: i32 = 0x4261_7474;
/// Applied in order, never edited after a release. `user_version` in the file
/// counts how many have run.
const MIGRATIONS: &[&str] = &[include_str!("../migrations/0001_platform.sql")];

#[derive(Clone)]
pub struct Db {
    inner: Arc<Inner>,
}

struct Inner {
    path: PathBuf,
    writer: Mutex<Connection>,
    /// Idle read connections, opened when first needed.
    readers: Mutex<Vec<Connection>>,
    permits: Semaphore,
}

#[derive(Debug)]
pub enum OpenError {
    Folder(PathBuf, io::Error),
    NetworkDrive(PathBuf),
    NotOurs(PathBuf),
    Newer { found: i64, known: usize },
    Sqlite(rusqlite::Error),
}

impl fmt::Display for OpenError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Folder(path, error) => write!(
                formatter,
                "cannot write to {}: {error}. If it is a folder of the host, give it to user 65532",
                path.display()
            ),
            Self::NetworkDrive(path) => write!(
                formatter,
                "{} is on a network drive, where SQLite can corrupt its file. Use a local disk",
                path.display()
            ),
            Self::NotOurs(path) => {
                write!(formatter, "{} is not a Battuta database", path.display())
            }
            Self::Newer { found, known } => write!(
                formatter,
                "the database is at version {found} but this release only knows {known}. \
                 Install the newer release again, or restore the copy made before the upgrade"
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

impl From<rusqlite::Error> for DbError {
    fn from(error: rusqlite::Error) -> Self {
        Self(error.to_string())
    }
}

impl Db {
    /// Opens the database in `folder`, creating or upgrading it when needed.
    pub fn open(folder: &Path) -> Result<Self, OpenError> {
        prepare_folder(folder)?;
        let path = folder.join(FILE);
        let mut writer = connect(
            &path,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_CREATE,
        )?;
        writer.pragma_update(None, "journal_mode", "wal")?;
        // Deleted rows are overwritten: people can erase their key timings.
        writer.pragma_update(None, "secure_delete", true)?;
        migrate(&mut writer, MIGRATIONS, folder, &path)?;
        Ok(Self {
            inner: Arc::new(Inner {
                path,
                writer: Mutex::new(writer),
                readers: Mutex::new(Vec::new()),
                permits: Semaphore::new(READERS),
            }),
        })
    }

    pub async fn read<T, F>(&self, query: F) -> Result<T, DbError>
    where
        T: Send + 'static,
        F: FnOnce(&Connection) -> rusqlite::Result<T> + Send + 'static,
    {
        let _permit = self
            .inner
            .permits
            .acquire()
            .await
            .map_err(|error| DbError(error.to_string()))?;
        let inner = Arc::clone(&self.inner);
        blocking(move || {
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

    /// Runs `change` in a transaction, rolled back when it returns an error.
    #[allow(dead_code, reason = "the first writes arrive with accounts")]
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
}

async fn blocking<T, F>(work: F) -> Result<T, DbError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, DbError> + Send + 'static,
{
    tokio::task::spawn_blocking(work)
        .await
        .map_err(|error| DbError(error.to_string()))?
}

/// A panic while holding the lock leaves the connection usable: an open
/// transaction rolls back when it is dropped.
fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn connect(path: &Path, mode: OpenFlags) -> rusqlite::Result<Connection> {
    // The locks of `Db` already keep a connection on one thread at a time.
    let connection = Connection::open_with_flags(path, mode | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    connection.busy_timeout(Duration::from_secs(5))?;
    connection.pragma_update(None, "synchronous", "normal")?;
    connection.pragma_update(None, "foreign_keys", true)?;
    connection.pragma_update(None, "trusted_schema", false)?;
    Ok(connection)
}

fn prepare_folder(folder: &Path) -> Result<(), OpenError> {
    let probe = folder.join(".write-test");
    fs::create_dir_all(folder)
        .and_then(|()| fs::write(&probe, []))
        .and_then(|()| fs::remove_file(&probe))
        .map_err(|error| OpenError::Folder(folder.to_owned(), error))?;
    if on_network_drive(folder) {
        return Err(OpenError::NetworkDrive(folder.to_owned()));
    }
    Ok(())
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

fn migrate(
    connection: &mut Connection,
    migrations: &[&str],
    folder: &Path,
    path: &Path,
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
    if done > 0 && done < migrations.len() {
        snapshot(
            connection,
            &folder.join("backup"),
            &format!("before-upgrade-from-{done}.db"),
        )?;
    }
    for (version, sql) in (1_i64..).zip(migrations).skip(done) {
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        transaction.execute_batch(sql)?;
        transaction.pragma_update(None, "application_id", APPLICATION_ID)?;
        transaction.pragma_update(None, "user_version", version)?;
        transaction.commit()?;
        tracing::info!(version, "database upgraded");
    }
    Ok(())
}

/// Writes a consistent copy next to the final name, then renames it, so a
/// half-written file never looks like a backup.
fn snapshot(connection: &Connection, folder: &Path, name: &str) -> Result<(), OpenError> {
    let (target, partial) = (folder.join(name), folder.join(format!("{name}.partial")));
    let failed = |error| OpenError::Folder(folder.to_owned(), error);
    fs::create_dir_all(folder).map_err(failed)?;
    if partial.exists() {
        fs::remove_file(&partial).map_err(failed)?;
    }
    connection.execute("VACUUM INTO ?1", [partial.to_string_lossy()])?;
    fs::File::open(&partial)
        .and_then(|file| file.sync_all())
        .and_then(|()| fs::rename(&partial, &target))
        .map_err(failed)
}

#[cfg(test)]
mod tests {
    use super::*;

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
        migrate(&mut connection, &next, folder.path(), &path).expect("upgrade");

        let old = i64::try_from(MIGRATIONS.len()).expect("small number");
        assert_eq!(version(&path), old + 1);
        assert_eq!(
            version(
                &folder
                    .path()
                    .join(format!("backup/before-upgrade-from-{old}.db"))
            ),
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
        assert!(migrate(&mut connection, &next, folder.path(), &path).is_err());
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
        let connection = Connection::open(folder.path().join(FILE)).expect("open again");
        connection
            .pragma_update(None, "user_version", 999)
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
    }
}
