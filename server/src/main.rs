//! Battuta: the web app, its API and its database in one process.

mod accounts;
mod admin;
mod api;
mod app;
mod backup;
mod config;
mod content;
mod db;
#[cfg(test)]
mod doors;
mod engine;
mod error;
mod exams;
mod guard;
mod health;
mod person;
mod push;
mod races;
mod static_files;
mod sync;
#[cfg(test)]
mod testing;
mod wire;

use std::{
    error::Error,
    fs::File,
    future::Future,
    io::{IsTerminal as _, Read, Write},
    net::SocketAddr,
    path::Path,
    process::ExitCode,
    time::Duration,
};

use axum::{
    Router,
    http::{HeaderName, HeaderValue, header},
    middleware::map_response,
    response::Response,
    serve::ListenerExt,
};
use rustix::{
    fs::Mode,
    process::{Resource, getrlimit, setrlimit},
};
use tokio::{net::TcpListener, runtime, signal::unix, sync::watch, task, time};
use tracing::level_filters::LevelFilter;

use crate::{app::App, config::Config, db::Db, static_files::Site};

const USAGE: &str = "\
Usage: battuta [command]

  serve     start the server (default)
  health    exit with 0 if the server answers
  setup-token
            print the token for creating the owner's account
  reset-link <name>
            print a link for changing somebody's password
  backup [-]
            back up the database to the backup folder, or to standard output with -;
            the server can stay on
  restore <file>
            replace the database with a backup: stop the server first; <file> is a
            path, a name from the backup folder, or - for standard input
  version   print the version

Settings are environment variables: BATTUTA_URL (required), BATTUTA_LISTEN,
BATTUTA_DATA, BATTUTA_LOG. See docs/install.md.";

/// Docker waits ten seconds before killing a container: leave some margin.
const SHUTDOWN_LIMIT: Duration = Duration::from_secs(8);

fn main() -> ExitCode {
    // What people type is nobody else's business, not even on the same computer.
    rustix::process::umask(Mode::RWXG | Mode::RWXO);
    let command = std::env::args().nth(1);
    match command.as_deref() {
        None | Some("serve") => serve_command(),
        Some("health") => end(health_command()),
        Some("setup-token") => end(account_command(accounts::setup::command)),
        Some("reset-link") => {
            let name = std::env::args().skip(2).collect::<Vec<_>>().join(" ");
            end(account_command(|config| {
                accounts::reset_link(config, &name)
            }))
        }
        Some("backup") => end(backup_command(std::env::args().nth(2).as_deref())),
        Some("restore") => end(restore_command(std::env::args().nth(2).as_deref())),
        Some("version" | "--version" | "-V") => {
            println!("battuta {}", env!("CARGO_PKG_VERSION"));
            ExitCode::SUCCESS
        }
        Some("help" | "--help" | "-h") => {
            println!("{USAGE}");
            ExitCode::SUCCESS
        }
        Some(unknown) => {
            eprintln!("battuta: unknown command \"{unknown}\"\n\n{USAGE}");
            ExitCode::from(2)
        }
    }
}

/// How a command that prints something ends.
fn end(done: Result<(), Box<dyn Error>>) -> ExitCode {
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("battuta: {error}");
            ExitCode::FAILURE
        }
    }
}

fn health_command() -> Result<(), Box<dyn Error>> {
    if health::check(config::listen_from_env()?)? {
        Ok(())
    } else {
        Err("the server is running but not healthy".into())
    }
}

/// These two work while the server runs, and also when it does not.
fn account_command(
    command: impl FnOnce(&Config) -> Result<String, Box<dyn Error>>,
) -> Result<(), Box<dyn Error>> {
    println!("{}", command(&Config::from_env()?)?);
    Ok(())
}

fn backup_command(to: Option<&str>) -> Result<(), Box<dyn Error>> {
    let data = config::data_from_env();
    let mut out = std::io::stdout();
    let out: Option<&mut dyn Write> = match to {
        None => None,
        Some("-") if out.is_terminal() => {
            return Err("a backup is not text: write it to a file with > battuta.db".into());
        }
        Some("-") => Some(&mut out),
        Some(_) => return Err("backup takes no argument, or - for standard output".into()),
    };
    // Not on the standard output: the backup may be there.
    match backup::command(&data, out)? {
        Some(name) => eprintln!("Backup saved: {}", data.join("backup").join(name).display()),
        None => eprintln!("Backup sent to standard output."),
    }
    Ok(())
}

fn restore_command(from: Option<&str>) -> Result<(), Box<dyn Error>> {
    let data = config::data_from_env();
    // The container has no shell to look into the folder.
    let which = |said: &str| format!("{said}. {}", backups(&data));
    let from =
        from.ok_or_else(|| which("missing file: battuta restore <file>, or - for standard input"))?;
    let (mut file, name): (Box<dyn Read>, _) = if from == "-" {
        (Box::new(std::io::stdin()), "".into())
    } else {
        let shelved = data.join("backup").join(from);
        let path = if shelved.exists() {
            shelved
        } else {
            from.into()
        };
        let file = File::open(&path).map_err(|error| which(&format!("{from}: {error}")))?;
        let name = Path::new(from).file_name().unwrap_or_default();
        (Box::new(file), name.to_string_lossy())
    };
    match backup::restore(&data, &mut file, &name)? {
        Some(aside) => eprintln!(
            "Restored. The previous database is now {}",
            data.join("backup").join(aside).display()
        ),
        None => eprintln!("Restored."),
    }
    Ok(())
}

/// The names that `battuta restore` takes, the latest first.
fn backups(data: &Path) -> String {
    let rows = backup::list(data).unwrap_or_default();
    if rows.is_empty() {
        return format!("There are no backups in {}", data.join("backup").display());
    }
    rows.iter()
        .fold("The backups here, the latest first:".into(), |list, row| {
            format!("{list}\n  {}", row.name)
        })
}

fn serve_command() -> ExitCode {
    let level = config::log_level_from_env();
    tracing_subscriber::fmt()
        // A wrong level is reported below, so something must be listening.
        .with_max_level(*level.as_ref().unwrap_or(&LevelFilter::INFO))
        .with_ansi(false)
        .with_target(false)
        .init();
    match level.map_err(Into::into).and_then(|_| start()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            tracing::error!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn start() -> Result<(), Box<dyn Error>> {
    let config = Config::from_env()?;
    // Every connection takes a file, and many systems start with room for about a thousand.
    let mut files = getrlimit(Resource::Nofile);
    files.current = files.maximum;
    if let Err(error) = setrlimit(Resource::Nofile, files) {
        tracing::warn!(%error, "cannot raise the number of open files");
    }
    // Requests are short and the database has its own threads: more workers
    // would only cost memory.
    let workers = std::thread::available_parallelism()
        .map_or(1, usize::from)
        .min(4);
    runtime::Builder::new_multi_thread()
        .worker_threads(workers)
        .enable_all()
        .build()?
        .block_on(serve(config))
}

async fn serve(config: Config) -> Result<(), Box<dyn Error>> {
    let mut stop = stop_signal()?;
    let mut stopping = stop.clone();
    let data = config.data.clone();
    let db = tokio::select! {
        db = task::spawn_blocking(move || Db::open(&data)) => db??,
        // An upgrade can take minutes, and nothing is lost by whoever is stopped in the middle.
        _ = stop.changed() => std::process::exit(0),
    };
    let site = Site::embedded();
    if site.is_empty() {
        tracing::warn!("built without the web app: only the API answers");
    }
    let listener = TcpListener::bind(config.listen)
        .await
        .map_err(|error| format!("cannot listen on {}: {error}", config.listen))?
        .tap_io(|stream| {
            // Small answers leave at once instead of waiting to be grouped.
            let _ = stream.set_nodelay(true);
        });
    let listen = config.listen;
    let url = config.public_url.clone();
    let app = App::new(db.clone(), config);
    let invitation = accounts::setup::prepare(&app).await?;
    tokio::spawn(admin::every_night(db));
    tokio::spawn(push::run(app.clone()));
    tracing::info!(
        version = env!("CARGO_PKG_VERSION"),
        %listen,
        %url,
        "ready"
    );
    if let Some(invitation) = invitation {
        tracing::info!("{invitation}");
    }
    let service = router(app, site).into_make_service_with_connect_info::<SocketAddr>();
    tokio::select! {
        result = axum::serve(listener, service)
            .with_graceful_shutdown(async move { drop(stop.changed().await); }) => result?,
        () = async {
            drop(stopping.changed().await);
            time::sleep(SHUTDOWN_LIMIT).await;
        } => tracing::warn!("stopped with requests still open"),
    }
    tracing::info!("stopped");
    Ok(())
}

fn router(app: App, site: Site) -> Router {
    Router::new()
        // Unlike `nest`, this also takes `/api/` itself.
        .nest_service("/api", api::router(app))
        .fallback_service(site.router())
        .layer(map_response(security_headers))
}

fn security_headers(mut response: Response) -> impl Future<Output = Response> + Send {
    let status = response.status();
    let failed = status.is_client_error() || status.is_server_error();
    let headers = response.headers_mut();
    let is_data =
        (headers.get(header::CONTENT_TYPE)).is_some_and(|kind| kind == "application/json");
    // Not on the pictures: Firefox would take the policy also where a page draws them.
    if (failed || is_data) && !headers.contains_key(header::CONTENT_SECURITY_POLICY) {
        headers.insert(
            header::CONTENT_SECURITY_POLICY,
            HeaderValue::from_static("default-src 'none'; frame-ancestors 'none'"),
        );
    }
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        HeaderName::from_static("cross-origin-resource-policy"),
        HeaderValue::from_static("same-origin"),
    );
    // A site that opens this one in a window holds nothing of it.
    headers.insert(
        HeaderName::from_static("cross-origin-opener-policy"),
        HeaderValue::from_static("same-origin"),
    );
    std::future::ready(response)
}

/// Changes once, on Ctrl+C or when Docker asks the container to stop.
fn stop_signal() -> std::io::Result<watch::Receiver<bool>> {
    let mut interrupt = unix::signal(unix::SignalKind::interrupt())?;
    let mut terminate = unix::signal(unix::SignalKind::terminate())?;
    let (sender, receiver) = watch::channel(false);
    tokio::spawn(async move {
        tokio::select! {
            _ = interrupt.recv() => {}
            _ = terminate.recv() => {}
        }
        sender.send_replace(true);
        // Keep the channel open: a closed one would also wake the receivers.
        sender.closed().await;
    });
    Ok(receiver)
}

#[cfg(test)]
mod tests {
    use axum::{
        body::Body,
        http::{Request, StatusCode},
    };
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    use super::*;

    async fn get(path: &str) -> (StatusCode, axum::http::HeaderMap, String) {
        let (app, _folder) = testing::app();
        let request = Request::get(path)
            .body(Body::empty())
            .expect("valid request");
        let response = router(app, Site::embedded())
            .oneshot(request)
            .await
            .expect("infallible service");
        let (parts, body) = response.into_parts();
        let bytes = body.collect().await.expect("whole body").to_bytes();
        (
            parts.status,
            parts.headers,
            String::from_utf8_lossy(&bytes).into_owned(),
        )
    }

    #[test]
    fn whoever_restores_reads_the_names_of_the_backups() {
        let (app, folder) = testing::app();
        drop(app);
        assert!(backups(folder.path()).starts_with("There are no backups in "));
        let name = backup::command(folder.path(), None)
            .expect("a backup")
            .expect("its name");
        assert!(backups(folder.path()).ends_with(&format!("\n  {name}")));
    }

    #[tokio::test]
    async fn info_describes_the_installation() {
        let (status, headers, body) = get("/api/info").await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(headers[header::CACHE_CONTROL], "no-store");
        assert_eq!(headers["cross-origin-opener-policy"], "same-origin");
        let info: serde_json::Value = serde_json::from_str(&body).expect("JSON");
        assert_eq!(info["version"], env!("CARGO_PKG_VERSION"));
        assert_eq!(info["guests"], false);
        assert_eq!(info["setup"], true);
        assert_eq!(info["me"], serde_json::Value::Null);
    }

    #[tokio::test]
    async fn health_has_no_body() {
        let (status, _, body) = get("/api/health").await;
        assert_eq!((status, body.as_str()), (StatusCode::NO_CONTENT, ""));
    }

    #[tokio::test]
    async fn unknown_api_paths_answer_in_json() {
        for path in ["/api", "/api/", "/api/nothing-here"] {
            let (status, headers, body) = get(path).await;
            assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
            assert_eq!(headers[header::CONTENT_TYPE], "application/json");
            assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
            let policy = headers[header::CONTENT_SECURITY_POLICY].to_str();
            assert!(policy.is_ok_and(|policy| policy.starts_with("default-src 'none'")));
            assert_eq!(body, r#"{"error":"not_found"}"#);
        }
    }
}
