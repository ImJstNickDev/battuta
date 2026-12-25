//! What a request gets when it cannot have what it asked for.

use std::fmt;

use axum::{
    Json,
    extract::rejection::JsonRejection,
    http::StatusCode,
    response::{IntoResponse, Response},
};

use crate::{
    db::DbError,
    wire::{ErrorBody, ErrorCode},
};

#[derive(Debug)]
pub enum ApiError {
    Refused(ErrorCode),
    /// Too many tries: how many seconds to wait.
    Wait(u32),
    /// Our fault: the log says what happened, the answer does not.
    Internal(String),
}

pub type Answer<T> = Result<T, ApiError>;

impl ErrorCode {
    const fn status(self) -> StatusCode {
        match self {
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::MethodNotAllowed => StatusCode::METHOD_NOT_ALLOWED,
            Self::Internal => StatusCode::INTERNAL_SERVER_ERROR,
            Self::BadRequest
            | Self::BadName
            | Self::WeakPassword
            | Self::BadToken
            | Self::Inconsistent => StatusCode::BAD_REQUEST,
            Self::Unauthorized | Self::WrongCredentials => StatusCode::UNAUTHORIZED,
            Self::Forbidden | Self::Unlisted | Self::Suspended | Self::OwnerStays => {
                StatusCode::FORBIDDEN
            }
            Self::NameTaken | Self::GivenPassword | Self::Full => StatusCode::CONFLICT,
            Self::Expired => StatusCode::GONE,
            Self::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            Self::TooManyRequests => StatusCode::TOO_MANY_REQUESTS,
        }
    }
}

/// For whoever starts the server: nobody else sees it in this form.
impl fmt::Display for ApiError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Internal(error) => formatter.write_str(error),
            other => write!(formatter, "{other:?}"),
        }
    }
}

impl std::error::Error for ApiError {}

impl From<ErrorCode> for ApiError {
    fn from(code: ErrorCode) -> Self {
        Self::Refused(code)
    }
}

impl From<DbError> for ApiError {
    fn from(error: DbError) -> Self {
        Self::Internal(error.to_string())
    }
}

impl From<JsonRejection> for ApiError {
    fn from(rejection: JsonRejection) -> Self {
        Self::Refused(if rejection.status() == StatusCode::PAYLOAD_TOO_LARGE {
            ErrorCode::TooLarge
        } else {
            ErrorCode::BadRequest
        })
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (error, wait) = match self {
            Self::Refused(code) => (code, None),
            Self::Wait(seconds) => (ErrorCode::TooManyRequests, Some(seconds)),
            Self::Internal(error) => {
                tracing::error!(%error, "request failed");
                (ErrorCode::Internal, None)
            }
        };
        (error.status(), Json(ErrorBody { error, wait })).into_response()
    }
}
