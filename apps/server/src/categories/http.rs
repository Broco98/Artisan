use axum::{
    Router,
    extract::State,
    http::StatusCode,
    routing::{get, patch},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;
use uuid::Uuid;

use super::{
    domain::{self, CategoryNode, CategoryRefusal, MAX_DEPTH},
    usecases::{self, CategoryError},
};
use crate::{
    AppState,
    error::{ApiError, ErrorCode},
    web::{Json, Owner, Path},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/categories", get(tree).post(create))
        .route("/categories/{id}/move", patch(move_category))
        .route("/categories/{id}", patch(rename).delete(remove))
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct Category {
    pub id: Uuid,
    pub number: i64,
    pub name: String,
    pub parent_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
}

impl From<domain::Category> for Category {
    fn from(category: domain::Category) -> Self {
        Self {
            id: category.id,
            number: category.number,
            name: category.name,
            parent_id: category.parent_id,
            created_at: category.created_at,
        }
    }
}

fn api_error(e: CategoryError) -> ApiError {
    let in_use =
        |reason: &str| ApiError::new(ErrorCode::CategoryInUse, format!("지울 수 없다: {reason}"));
    match e {
        CategoryError::NotFound => ApiError::not_found(),
        CategoryError::Refused(CategoryRefusal::EmptyName) => {
            ApiError::validation("카테고리 이름이 비었다")
        }
        CategoryError::Refused(CategoryRefusal::NameTaken) => {
            ApiError::validation("같은 상위 카테고리 아래에 같은 이름의 카테고리가 있다")
        }
        CategoryError::Refused(CategoryRefusal::TooDeep) => ApiError::new(
            ErrorCode::CategoryTooDeep,
            format!("카테고리는 {MAX_DEPTH}단계까지 둔다"),
        ),
        CategoryError::Refused(CategoryRefusal::HasChildren) => in_use("하위 카테고리가 있다"),
        CategoryError::Refused(CategoryRefusal::PublicPostsUseIt) => {
            in_use("발행본의 카테고리가 이것인 공개 글이 있다")
        }
        CategoryError::Storage(_) => ApiError::internal(e),
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct CategoryTree {
    pub total: i64,
    pub uncategorized: i64,
    pub categories: Vec<CategoryTreeNode>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct CategoryTreeNode {
    pub count: i64,
    pub published: i64,
    pub id: Uuid,
    pub number: i64,
    pub name: String,
    pub parent_id: Option<Uuid>,
    pub created_at: DateTime<Utc>,
    pub children: Vec<CategoryTreeNode>,
}

impl CategoryTreeNode {
    fn build(
        node: CategoryNode,
        counts: &std::collections::HashMap<Option<Uuid>, (i64, i64)>,
    ) -> Self {
        let CategoryNode { category, children } = node;
        let children: Vec<_> = children
            .into_iter()
            .map(|n| Self::build(n, counts))
            .collect();
        let (count, published) = counts.get(&Some(category.id)).copied().unwrap_or_default();
        Self {
            id: category.id,
            number: category.number,
            name: category.name,
            parent_id: category.parent_id,
            created_at: category.created_at,
            count: count + children.iter().map(|c| c.count).sum::<i64>(),
            published: published + children.iter().map(|c| c.published).sum::<i64>(),
            children,
        }
    }
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct CreateCategoryRequest {
    pub name: String,
    #[serde(default)]
    #[ts(optional = nullable)]
    pub parent_id: Option<Uuid>,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct RenameCategoryRequest {
    pub name: String,
}

async fn tree(State(state): State<AppState>, owner: Owner) -> Result<Json<CategoryTree>, ApiError> {
    let nodes = usecases::tree(&state.pool, owner.blog)
        .await
        .map_err(ApiError::internal)?;
    let counts = usecases::counts(&state.pool, owner.blog)
        .await
        .map_err(ApiError::internal)?;
    Ok(Json(CategoryTree {
        total: counts.values().map(|pair| pair.0).sum(),
        uncategorized: counts.get(&None).map_or(0, |pair| pair.0),
        categories: nodes
            .into_iter()
            .map(|n| CategoryTreeNode::build(n, &counts))
            .collect(),
    }))
}

async fn create(
    State(state): State<AppState>,
    owner: Owner,
    Json(req): Json<CreateCategoryRequest>,
) -> Result<(StatusCode, Json<Category>), ApiError> {
    let category = usecases::create(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        &req.name,
        req.parent_id,
    )
    .await
    .map_err(api_error)?;
    Ok((StatusCode::CREATED, Json(category.into())))
}

async fn rename(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<RenameCategoryRequest>,
) -> Result<Json<Category>, ApiError> {
    let category = usecases::rename(&state.pool, owner.blog, id, &req.name)
        .await
        .map_err(api_error)?;
    Ok(Json(category.into()))
}

async fn remove(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    usecases::delete(&state.pool, owner.blog, id)
        .await
        .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize, TS)]
#[ts(export)]
pub struct MoveCategoryRequest {
    pub parent_id: Option<Uuid>,
    pub position: usize,
}

async fn move_category(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<MoveCategoryRequest>,
) -> Result<StatusCode, ApiError> {
    usecases::move_category(&state.pool, owner.blog, id, req.parent_id, req.position)
        .await
        .map_err(api_error)?;
    Ok(StatusCode::NO_CONTENT)
}
