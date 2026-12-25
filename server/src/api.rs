//! JSON API below `/api`: every part brings its own routes.

use std::collections::BTreeMap;

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware::{from_fn_with_state, map_response},
    response::{IntoResponse as _, Response},
    routing::get,
};

use rusqlite::OptionalExtension as _;

use crate::{
    accounts::{self, sessions},
    admin,
    app::{App, now},
    error::{Answer, ApiError},
    exams, guard, push, races, sync,
    wire::{ErrorCode, Info},
};

/// What brings more, such as a sync, says so itself.
const LONGEST_BODY: usize = 256 * 1024;

pub fn router(app: App) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/info", get(info))
        .merge(accounts::routes())
        .merge(admin::routes())
        .merge(sync::routes())
        .merge(exams::routes())
        .merge(races::routes())
        .merge(push::routes())
        .fallback(async || ApiError::from(ErrorCode::NotFound))
        .method_not_allowed_fallback(async || ApiError::from(ErrorCode::MethodNotAllowed))
        .layer(DefaultBodyLimit::max(LONGEST_BODY))
        .layer(from_fn_with_state(app.clone(), guard::same_origin))
        .layer(map_response(in_our_shape))
        .layer(map_response(never_store))
        .with_state(app)
}

/// What axum cannot read in an address, it answers in plain text: the page wants a code.
async fn in_our_shape(response: Response) -> Response {
    let json = response.headers().get(header::CONTENT_TYPE);
    if response.status() == StatusCode::BAD_REQUEST
        && json.is_none_or(|kind| kind != "application/json")
    {
        return ApiError::from(ErrorCode::BadRequest).into_response();
    }
    response
}

/// Answers are personal or change at any time: no cache may keep them.
async fn never_store(mut response: Response) -> Response {
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// The first request of the app: everything it needs before it can show a page.
async fn info(State(app): State<App>, headers: HeaderMap) -> Answer<Response> {
    let signed = guard::signed(&app, &headers).await?;
    let user = signed.as_ref().map(|signed| signed.id);
    let first_today = signed.is_some_and(|signed| signed.first_today);
    let info = app
        .db
        .read(move |connection| {
            let mut hidden = BTreeMap::<String, Vec<String>>::new();
            let mut rows = connection.prepare("SELECT language, code FROM hidden")?;
            for row in rows.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))? {
                let (language, code) = row?;
                hidden.entry(language).or_default().push(code);
            }
            let me = match user {
                Some(user) => sessions::me(connection, user).optional()?,
                None => None,
            };
            connection.query_row(
                "SELECT guests, boards, language, password, contact,
                     NOT EXISTS (SELECT 1 FROM user WHERE role = 'owner')
                 FROM platform",
                [],
                |row| {
                    Ok(Info {
                        version: env!("CARGO_PKG_VERSION").into(),
                        guests: row.get(0)?,
                        boards: row.get(1)?,
                        language: row.get(2)?,
                        password: row.get(3)?,
                        contact: row.get(4)?,
                        setup: row.get(5)?,
                        hidden,
                        me,
                        now: now(),
                    })
                },
            )
        })
        .await?;
    let mut response = Json(info).into_response();
    // The cookie lasts as long as the session: while somebody comes back.
    if first_today && let Some(secret) = guard::secret(&app, &headers) {
        sessions::renew(&app, secret, &mut response);
    }
    Ok(response)
}

/// Healthy means that the database can be read, not only that the process runs.
async fn health(State(app): State<App>) -> Answer<StatusCode> {
    app.db.check().await?;
    Ok(StatusCode::NO_CONTENT)
}
