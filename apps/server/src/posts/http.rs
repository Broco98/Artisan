use axum::{
    Router,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;
use uuid::Uuid;

use super::{
    domain::{self, PostEdit, PostRefusal},
    usecases::{self, PostError},
};
use crate::{
    AppState,
    error::{ApiError, ErrorCode},
    web::{Json, Owner, Path, Query},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/posts", get(list).post(create))
        .route("/posts/preview", post(preview))
        .route("/posts/covers", get(covers))
        .route("/posts/{id}", get(read).put(update).delete(remove))
        .route("/posts/{id}/publish", post(publish))
        .route("/posts/{id}/unpublish", post(unpublish))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum PostState {
    Draft,
    Public,
    Private,
}

impl From<domain::PostState> for PostState {
    fn from(state: domain::PostState) -> Self {
        match state {
            domain::PostState::Draft => Self::Draft,
            domain::PostState::Public => Self::Public,
            domain::PostState::Private => Self::Private,
        }
    }
}

impl From<PostState> for domain::PostState {
    fn from(state: PostState) -> Self {
        match state {
            PostState::Draft => Self::Draft,
            PostState::Public => Self::Public,
            PostState::Private => Self::Private,
        }
    }
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    state: Option<PostState>,
    category: Option<Uuid>,
    uncategorized: Option<bool>,
    q: Option<String>,
    oldest: Option<bool>,
    page: Option<u32>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PostList {
    pub has_more: bool,
    pub posts: Vec<PostSummary>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PostSummary {
    pub category_id: Option<Uuid>,
    pub cover: Option<String>,
    pub created_at: DateTime<Utc>,
    pub excerpt: String,
    pub reading_minutes: u32,
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub has_changes: bool,
}

impl From<domain::PostSummary> for PostSummary {
    fn from(summary: domain::PostSummary) -> Self {
        Self {
            id: summary.id,
            category_id: summary.category_id,
            cover: summary.cover,
            created_at: summary.created_at,
            excerpt: summary.excerpt,
            reading_minutes: summary.reading_minutes,
            state: summary.state.into(),
            title: summary.title,
            updated_at: summary.updated_at,
            number: summary.number,
            has_changes: summary.has_changes,
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct Post {
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    #[ts(type = "Record<string, unknown>")]
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub published_on: Option<NaiveDate>,
    pub has_changes: bool,
}

impl From<domain::Post> for Post {
    fn from(post: domain::Post) -> Self {
        Self {
            id: post.id,
            state: post.state.into(),
            title: post.title,
            body: post.body,
            cover: post.cover,
            category_id: post.category_id,
            version: post.version,
            created_at: post.created_at,
            updated_at: post.updated_at,
            number: post.number,
            published_on: post.published_on,
            has_changes: post.has_changes,
        }
    }
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct UpdatePostRequest {
    pub title: String,
    #[ts(type = "Record<string, unknown>")]
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
    pub version: i64,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct PublishRequest {
    pub version: i64,
}

fn api_error(e: PostError) -> ApiError {
    match e {
        PostError::NotFound => ApiError::not_found(),
        PostError::Conflict(current) => ApiError::version_conflict(Post::from(*current)),
        PostError::Refused(PostRefusal::CategoryRequired) => {
            ApiError::new(ErrorCode::CategoryRequired, "카테고리를 골라야 발행한다")
        }
        PostError::Refused(PostRefusal::MissingContent) => {
            ApiError::validation("제목과 본문을 입력해 주세요")
        }
        PostError::Refused(PostRefusal::InvalidCover) => {
            ApiError::validation("표지 그림을 확인해 주세요")
        }
        PostError::Refused(PostRefusal::NotPublic) => {
            ApiError::validation("공개 글만 비공개로 바꾼다")
        }
        PostError::Refused(PostRefusal::StillPublic) => ApiError::new(
            ErrorCode::PostIsPublic,
            "공개 글은 비공개로 바꾼 뒤에 지운다",
        ),
        PostError::InvalidBody(_) => ApiError::validation(e.to_string()),
        PostError::Broken(_) | PostError::Storage(_) => ApiError::internal(e),
    }
}

async fn covers(_owner: Owner) -> Json<Vec<&'static str>> {
    Json(
        domain::PRESET_COVERS
            .iter()
            .map(|cover| cover.url)
            .collect(),
    )
}

async fn list(
    State(state): State<AppState>,
    owner: Owner,
    Query(query): Query<ListQuery>,
) -> Result<Json<PostList>, ApiError> {
    let posts = usecases::list(
        &state.pool,
        owner.blog,
        domain::ListFilter {
            state: query.state.map(Into::into),
            category: query.category,
            uncategorized: query.uncategorized.unwrap_or_default(),
            search: query.q.unwrap_or_default().trim().to_owned(),
            oldest: query.oldest.unwrap_or_default(),
            page: query.page.unwrap_or(1),
        },
    )
    .await
    .map_err(api_error)?;
    Ok(Json(PostList {
        has_more: posts.len() > 20,
        posts: posts.into_iter().take(20).map(PostSummary::from).collect(),
    }))
}

async fn create(
    State(state): State<AppState>,
    owner: Owner,
    Query(query): Query<ListQuery>,
) -> Result<(StatusCode, Json<Post>), ApiError> {
    let post = usecases::create(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        query.category,
    )
    .await
    .map_err(api_error)?;
    Ok((StatusCode::CREATED, Json(post.into())))
}

async fn read(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<Post>, ApiError> {
    let post = usecases::get(&state.pool, owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(Json(post.into()))
}

async fn update(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdatePostRequest>,
) -> Result<Json<Post>, ApiError> {
    let edit = PostEdit {
        title: req.title,
        body: req.body,
        cover: req.cover,
        category_id: req.category_id,
    };
    let post = usecases::update(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        id,
        req.version,
        edit,
    )
    .await
    .map_err(api_error)?;
    Ok(Json(post.into()))
}

async fn remove(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    usecases::delete(&state.pool, &state.storage, owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn publish(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<PublishRequest>,
) -> Result<Json<Post>, ApiError> {
    let post = usecases::publish(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        id,
        req.version,
    )
    .await
    .map_err(api_error)?;
    Ok(Json(post.into()))
}

async fn unpublish(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<Post>, ApiError> {
    let post = usecases::unpublish(&state.pool, owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(Json(post.into()))
}

#[derive(Serialize, TS)]
#[ts(export)]
pub struct PostPreview {
    pub html: String,
    pub reading_minutes: u32,
}

async fn preview(
    _owner: Owner,
    Json(body): Json<Value>,
) -> Result<impl axum::response::IntoResponse, ApiError> {
    let (html, reading_minutes) = usecases::preview(&body).map_err(api_error)?;
    Ok((
        [(axum::http::header::CACHE_CONTROL, "private, no-store")],
        Json(PostPreview {
            html,
            reading_minutes,
        }),
    ))
}
