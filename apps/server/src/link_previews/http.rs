use axum::{Router, extract::State, routing::post};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::usecases;
use crate::{AppState, error::ApiError, web::Json};

pub fn router() -> Router<AppState> {
    Router::new().route("/link-previews", post(fetch))
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct LinkPreviewRequest {
    pub url: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct LinkPreview {
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub site_name: Option<String>,
}

impl From<usecases::LinkPreview> for LinkPreview {
    fn from(preview: usecases::LinkPreview) -> Self {
        Self {
            url: preview.url,
            title: preview.title,
            image_url: preview.image_url,
            site_name: preview.site_name,
        }
    }
}

async fn fetch(
    State(state): State<AppState>,
    Json(req): Json<LinkPreviewRequest>,
) -> Result<Json<LinkPreview>, ApiError> {
    let preview = state.link_previews.fetch(&req.url).await?;
    Ok(Json(preview.into()))
}
