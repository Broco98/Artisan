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
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PostList {
    pub posts: Vec<PostSummary>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PostSummary {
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

async fn list(
    State(state): State<AppState>,
    owner: Owner,
    Query(query): Query<ListQuery>,
) -> Result<Json<PostList>, ApiError> {
    let posts = usecases::list(&state.pool, owner.blog, query.state.map(Into::into))
        .await
        .map_err(api_error)?;
    Ok(Json(PostList {
        posts: posts.into_iter().map(PostSummary::from).collect(),
    }))
}

async fn create(
    State(state): State<AppState>,
    owner: Owner,
) -> Result<(StatusCode, Json<Post>), ApiError> {
    let post = usecases::create(&state.pool, state.clock.as_ref(), owner.blog)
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
