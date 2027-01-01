use axum::{
    Router,
    extract::State,
    http::StatusCode,
    routing::{delete, get, post},
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;
use uuid::Uuid;

use super::{
    domain::{self, CategoryPath, MarkdownEdit, PostEdit, PostRefusal},
    usecases::{self, PostError},
};
use crate::{
    AppState,
    content::SearchWords,
    error::{ApiError, ErrorCode},
    web::{Json, Owner, Path, Query},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/posts", get(list).post(create))
        .route("/posts/covers", get(covers))
        .route("/posts/numbered/{number}", get(read_by_number))
        .route("/posts/{id}", get(read).put(update).delete(remove))
        .route("/posts/markdown", post(create_from_markdown))
        .route(
            "/posts/{id}/markdown",
            get(read_as_markdown).put(update_from_markdown),
        )
        .route("/posts/{id}/publish", post(publish))
        .route("/posts/{id}/unpublish", post(unpublish))
        .route("/trash", get(trash))
        .route("/trash/posts/{id}", get(read_trashed))
        .route("/trash/posts/{id}/restore", post(restore))
}

pub fn owner_only_router() -> Router<AppState> {
    Router::new()
        .route("/trash", delete(purge_all))
        .route("/trash/posts/{id}", delete(purge_one))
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

#[derive(Debug, Clone, Copy, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum PublishNeed {
    Title,
    Body,
    Category,
}

impl From<domain::PublishNeed> for PublishNeed {
    fn from(need: domain::PublishNeed) -> Self {
        match need {
            domain::PublishNeed::Title => Self::Title,
            domain::PublishNeed::Body => Self::Body,
            domain::PublishNeed::Category => Self::Category,
        }
    }
}

#[derive(Debug, Deserialize)]
struct ListQuery {
    public: Option<bool>,
    category: Option<Uuid>,
    uncategorized: Option<bool>,
    q: Option<String>,
    oldest: Option<bool>,
    page: Option<u32>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct PostList {
    pub public_total: i64,
    pub private_total: i64,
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
    pub version: i64,
    pub publish_needs: Vec<PublishNeed>,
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
            version: summary.version,
            publish_needs: summary.publish_needs.into_iter().map(Into::into).collect(),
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

#[derive(Debug, Serialize)]
struct MarkdownPost {
    id: Uuid,
    state: PostState,
    title: String,
    category: Option<String>,
    cover: Option<String>,
    version: i64,
    markdown: String,
}

impl From<domain::MarkdownPost> for MarkdownPost {
    fn from(read: domain::MarkdownPost) -> Self {
        Self {
            id: read.post.id,
            state: read.post.state.into(),
            title: read.post.title,
            category: read.category.map(|path| path.joined()),
            cover: read.post.cover,
            version: read.post.version,
            markdown: read.markdown,
        }
    }
}

#[derive(Debug, Deserialize)]
struct CreateFromMarkdownRequest {
    title: String,
    category: Option<String>,
    cover: Option<String>,
    markdown: String,
}

#[derive(Debug, Deserialize)]
struct UpdateFromMarkdownRequest {
    title: String,
    category: Option<String>,
    cover: Option<String>,
    version: i64,
    markdown: String,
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

#[derive(Debug, Clone, Copy, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export)]
pub enum TrashKind {
    Post,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct TrashItem {
    pub kind: TrashKind,
    pub id: Uuid,
    pub title: String,
    pub first_line: String,
    pub category_path: Vec<String>,
    pub published_on: Option<NaiveDate>,
    pub deleted_at: DateTime<Utc>,
    pub deleted_by: String,
    pub purge_at: DateTime<Utc>,
}

impl From<domain::TrashedPost> for TrashItem {
    fn from(post: domain::TrashedPost) -> Self {
        Self {
            kind: TrashKind::Post,
            id: post.id,
            purge_at: post.purge_at(),
            title: post.title,
            first_line: post.first_line,
            category_path: post.category.map(CategoryPath::names).unwrap_or_default(),
            published_on: post.published_on,
            deleted_at: post.deleted_at,
            deleted_by: post.deleted_by,
        }
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct TrashList {
    pub items: Vec<TrashItem>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct TrashedBody {
    pub html: String,
}

fn api_error(e: PostError) -> ApiError {
    match e {
        PostError::NotFound => ApiError::not_found(),
        PostError::Conflict(current) => ApiError::version_conflict(Post::from(*current)),
        PostError::MarkdownConflict(current) => {
            ApiError::version_conflict(MarkdownPost::from(*current))
        }
        PostError::Refused(PostRefusal::UnknownCategoryPath(path)) => {
            ApiError::validation(format!("그런 경로의 카테고리가 없다: {path}"))
        }
        PostError::Refused(PostRefusal::AmbiguousCategoryPath(path)) => ApiError::validation(
            format!("경로가 같은 카테고리가 둘 이상이다: {path}. 이름에서 /를 빼면 고를 수 있다"),
        ),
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
        PostError::InvalidBody(_) | PostError::InvalidMarkdown(_) => {
            ApiError::validation(e.to_string())
        }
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
    let page = usecases::list(
        &state.pool,
        owner.blog,
        domain::ListFilter {
            public: query.public,
            category: query.category,
            uncategorized: query.uncategorized.unwrap_or_default(),
            search: query.q.as_deref().and_then(SearchWords::new),
            oldest: query.oldest.unwrap_or_default(),
            page: query.page.unwrap_or(1),
        },
    )
    .await
    .map_err(api_error)?;
    Ok(Json(PostList {
        public_total: page.counts.public,
        private_total: page.counts.private,
        has_more: page.posts.len() > 20,
        posts: page
            .posts
            .into_iter()
            .take(20)
            .map(PostSummary::from)
            .collect(),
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

async fn read_by_number(
    State(state): State<AppState>,
    owner: Owner,
    Path(number): Path<i64>,
) -> Result<Json<Post>, ApiError> {
    let post = usecases::get_by_number(&state.pool, owner.blog, number)
        .await
        .map_err(api_error)?;
    Ok(Json(post.into()))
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

async fn read_as_markdown(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<MarkdownPost>, ApiError> {
    let read = usecases::get_as_markdown(&state.pool, owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(Json(read.into()))
}

async fn create_from_markdown(
    State(state): State<AppState>,
    owner: Owner,
    Json(req): Json<CreateFromMarkdownRequest>,
) -> Result<(StatusCode, Json<MarkdownPost>), ApiError> {
    let edit = MarkdownEdit {
        title: req.title,
        markdown: req.markdown,
        cover: req.cover,
        category: req.category,
    };
    let made = usecases::create_from_markdown(&state.pool, state.clock.as_ref(), owner.blog, edit)
        .await
        .map_err(api_error)?;
    Ok((StatusCode::CREATED, Json(made.into())))
}

async fn update_from_markdown(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateFromMarkdownRequest>,
) -> Result<Json<MarkdownPost>, ApiError> {
    let edit = MarkdownEdit {
        title: req.title,
        markdown: req.markdown,
        cover: req.cover,
        category: req.category,
    };
    let saved = usecases::update_from_markdown(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        id,
        req.version,
        edit,
    )
    .await
    .map_err(api_error)?;
    Ok(Json(saved.into()))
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
    usecases::move_to_trash(
        &state.pool,
        &state.storage,
        state.clock.as_ref(),
        owner.blog,
        id,
        owner.name(),
    )
    .await
    .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn trash(State(state): State<AppState>, owner: Owner) -> Result<Json<TrashList>, ApiError> {
    let posts = usecases::trashed(
        &state.pool,
        &state.storage,
        state.clock.as_ref(),
        owner.blog,
    )
    .await
    .map_err(api_error)?;
    Ok(Json(TrashList {
        items: posts.into_iter().map(TrashItem::from).collect(),
    }))
}

async fn read_trashed(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<TrashedBody>, ApiError> {
    let document = usecases::read_trashed(&state.pool, state.clock.as_ref(), owner.blog, id)
        .await
        .map_err(api_error)?;
    let (body, _) = document.render(&[]);
    Ok(Json(TrashedBody { html: body.html }))
}

async fn restore(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<Post>, ApiError> {
    let post = usecases::restore(&state.pool, state.clock.as_ref(), owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(Json(post.into()))
}

async fn purge_one(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    usecases::purge_one(
        &state.pool,
        &state.storage,
        state.clock.as_ref(),
        owner.blog,
        id,
    )
    .await
    .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn purge_all(State(state): State<AppState>, owner: Owner) -> Result<StatusCode, ApiError> {
    usecases::purge_all(&state.pool, &state.storage, owner.blog)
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
