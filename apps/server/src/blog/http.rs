use axum::{Router, extract::State, routing::get};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    domain::{BlogProfile, ProfileDraft},
    usecases::{self, BlogError},
};
use crate::{
    AppState,
    config::WebAddress,
    error::ApiError,
    image_file::ImageFile,
    web::{Json, Owner},
};

pub fn router() -> Router<AppState> {
    Router::new().route("/blog", get(read).put(update))
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct BlogSettings {
    pub name: String,
    pub description: String,
    pub picture: Option<String>,
    pub github_url: String,
    pub threads_url: String,
}

fn address_text(address: Option<WebAddress>) -> String {
    address
        .map(|address| address.to_string())
        .unwrap_or_default()
}

impl From<BlogProfile> for BlogSettings {
    fn from(profile: BlogProfile) -> Self {
        Self {
            name: profile.name,
            description: profile.description,
            picture: profile.picture.as_ref().map(ImageFile::url),
            github_url: address_text(profile.github_url),
            threads_url: address_text(profile.threads_url),
        }
    }
}

impl From<BlogSettings> for ProfileDraft {
    fn from(settings: BlogSettings) -> Self {
        Self {
            name: settings.name,
            description: settings.description,
            picture_url: settings.picture,
            github_url: settings.github_url,
            threads_url: settings.threads_url,
        }
    }
}

fn api_error(e: BlogError) -> ApiError {
    match e {
        BlogError::Refused(refusal) => ApiError::validation(refusal.to_string()),
        BlogError::Storage(_) => ApiError::internal(e),
    }
}

async fn read(State(state): State<AppState>, owner: Owner) -> Result<Json<BlogSettings>, ApiError> {
    let profile = usecases::profile(&state.pool, owner.blog)
        .await
        .map_err(api_error)?;
    Ok(Json(profile.into()))
}

async fn update(
    State(state): State<AppState>,
    owner: Owner,
    Json(settings): Json<BlogSettings>,
) -> Result<Json<BlogSettings>, ApiError> {
    let profile = usecases::change_profile(&state.pool, owner.blog, settings.into())
        .await
        .map_err(api_error)?;
    Ok(Json(profile.into()))
}
