//! JSON API below `/api`.

use axum::{
    Json, Router,
    extract::State,
    http::{HeaderValue, StatusCode, header},
    middleware::map_response,
    response::{IntoResponse, Response},
    routing::get,
};
use serde::Serialize;

use crate::db::{Db, DbError};

pub fn router(db: Db) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/info", get(info))
        .fallback(async || ApiError::NotFound)
        .method_not_allowed_fallback(async || ApiError::MethodNotAllowed)
        .layer(map_response(never_store))
        .with_state(db)
}

/// Answers are personal or change at any time: no cache may keep them.
async fn never_store(mut response: Response) -> Response {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// What the page needs to know about this installation before anyone signs in.
#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
struct Info {
    version: &'static str,
    /// People may practise without an account.
    guests: bool,
}

async fn info(State(db): State<Db>) -> Result<Json<Info>, ApiError> {
    let guests = db
        .read(|connection| {
            connection.query_row("SELECT guests FROM platform", [], |row| row.get(0))
        })
        .await?;
    Ok(Json(Info {
        version: env!("CARGO_PKG_VERSION"),
        guests,
    }))
}

/// Healthy means that the database answers, not only that the process runs.
async fn health(State(db): State<Db>) -> Result<StatusCode, ApiError> {
    db.read(|connection| connection.query_row("SELECT 1", [], |_| Ok(())))
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The page translates the code; people never read a message from the server.
#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
enum ErrorCode {
    NotFound,
    MethodNotAllowed,
    Internal,
}

#[derive(Debug, Serialize)]
#[cfg_attr(test, derive(ts_rs::TS), ts(export))]
struct ErrorBody {
    error: ErrorCode,
}

#[derive(Debug)]
enum ApiError {
    NotFound,
    MethodNotAllowed,
    Internal(DbError),
}

impl From<DbError> for ApiError {
    fn from(error: DbError) -> Self {
        Self::Internal(error)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, error) = match self {
            Self::NotFound => (StatusCode::NOT_FOUND, ErrorCode::NotFound),
            Self::MethodNotAllowed => (StatusCode::METHOD_NOT_ALLOWED, ErrorCode::MethodNotAllowed),
            Self::Internal(error) => {
                tracing::error!(%error, "request failed");
                (StatusCode::INTERNAL_SERVER_ERROR, ErrorCode::Internal)
            }
        };
        (status, Json(ErrorBody { error })).into_response()
    }
}
