mod client_ip;
mod csrf;
mod error;
mod json;
mod path;
mod query;

use std::convert::Infallible;

use axum::{
    extract::{FromRequestParts, OptionalFromRequestParts},
    http::request::Parts,
};
use uuid::Uuid;

pub use client_ip::ClientIp;
pub use csrf::require_artisan_header;
pub use error::error_response;
pub use json::Json;
pub use path::Path;
pub use query::Query;

use crate::{AppState, blog_id::BlogId, error::ApiError};

pub struct RequestBlog(pub BlogId);

impl FromRequestParts<AppState> for RequestBlog {
    type Rejection = Infallible;

    async fn from_request_parts(_parts: &mut Parts, state: &AppState) -> Result<Self, Infallible> {
        Ok(RequestBlog(state.blog))
    }
}

#[derive(Debug, Clone)]
pub struct Owner {
    pub blog: BlogId,
    pub session_id: Uuid,
}

impl Owner {
    pub fn name(&self) -> &'static str {
        "주인"
    }
}

impl<S: Send + Sync> FromRequestParts<S> for Owner {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, ApiError> {
        parts
            .extensions
            .get::<Owner>()
            .cloned()
            .ok_or_else(ApiError::unauthorized)
    }
}

impl<S: Send + Sync> OptionalFromRequestParts<S> for Owner {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Option<Self>, Infallible> {
        Ok(parts.extensions.get::<Owner>().cloned())
    }
}

pub async fn unknown_api() -> ApiError {
    ApiError::not_found()
}
