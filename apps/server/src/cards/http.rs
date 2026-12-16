use axum::{Router, extract::State, http::StatusCode, routing::get};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;
use uuid::Uuid;

use super::{
    domain::CardSort,
    store::{CardRow, CardSummaryRow},
    usecases::{self, CardEdit, ListQuery},
};
use crate::{
    AppState,
    error::ApiError,
    web::{Json, Owner, Path, Query},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/cards", get(list).post(create))
        .route("/cards/{id}", get(read).put(update).delete(remove))
        .route("/tags", get(tags))
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct Card {
    pub id: Uuid,
    pub title: String,
    pub tags: Vec<String>,
    #[ts(type = "Record<string, unknown>")]
    pub memo: Value,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<CardRow> for Card {
    fn from(row: CardRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            tags: row.tags,
            memo: row.memo,
            version: row.version,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

#[derive(Debug, Default)]
struct ListParams {
    q: Option<String>,
    tags: Vec<String>,
    sort: CardSort,
    cursor: Option<String>,
}

impl ListParams {
    fn from_pairs(pairs: Vec<(String, String)>) -> Result<Self, ApiError> {
        use serde::de::{IntoDeserializer, value::Error};

        let mut params = Self::default();
        for (name, value) in pairs {
            match name.as_str() {
                "q" => params.q = Some(value),
                "tags" => params.tags.push(value),
                "sort" => {
                    params.sort = CardSort::deserialize(value.as_str().into_deserializer())
                        .map_err(|_: Error| {
                            ApiError::validation(format!("모르는 정렬: {value}"))
                        })?;
                }
                "cursor" => params.cursor = Some(value),
                _ => {}
            }
        }
        Ok(params)
    }
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct CardList {
    pub cards: Vec<CardSummary>,
    pub next_cursor: Option<String>,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct CardSummary {
    pub id: Uuid,
    pub title: String,
    pub tags: Vec<String>,
    pub memo_preview: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

impl From<CardSummaryRow> for CardSummary {
    fn from(row: CardSummaryRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            tags: row.tags,
            memo_preview: row.memo_preview,
            created_at: row.created_at,
            updated_at: row.updated_at,
        }
    }
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct CreateCardRequest {
    pub title: String,
    pub tags: Vec<String>,
    #[ts(type = "Record<string, unknown>")]
    pub memo: Value,
}

#[derive(Debug, Deserialize, TS)]
#[ts(export)]
pub struct UpdateCardRequest {
    pub title: String,
    pub tags: Vec<String>,
    #[ts(type = "Record<string, unknown>")]
    pub memo: Value,
    pub version: i64,
}

async fn list(
    State(state): State<AppState>,
    owner: Owner,
    Query(pairs): Query<Vec<(String, String)>>,
) -> Result<Json<CardList>, ApiError> {
    let params = ListParams::from_pairs(pairs)?;
    let query = ListQuery {
        search: params.q,
        tags: params.tags,
        order: params.sort,
        after: params.cursor.as_deref().map(str::parse).transpose()?,
    };
    let page = usecases::list(&state.pool, owner.blog, query).await?;
    Ok(Json(CardList {
        cards: page.cards.into_iter().map(CardSummary::from).collect(),
        next_cursor: page.next.map(|cursor| cursor.to_string()),
    }))
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
pub struct TagList {
    pub tags: Vec<String>,
}

async fn tags(State(state): State<AppState>, owner: Owner) -> Result<Json<TagList>, ApiError> {
    let tags = usecases::tags(&state.pool, owner.blog).await?;
    Ok(Json(TagList { tags }))
}

async fn create(
    State(state): State<AppState>,
    owner: Owner,
    Json(req): Json<CreateCardRequest>,
) -> Result<(StatusCode, Json<Card>), ApiError> {
    let edit = CardEdit {
        title: req.title,
        tags: req.tags,
        memo: req.memo,
    };
    let card = usecases::create(&state.pool, state.clock.as_ref(), owner.blog, edit).await?;
    Ok((StatusCode::CREATED, Json(card.into())))
}

async fn read(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<Json<Card>, ApiError> {
    let card = usecases::get(&state.pool, owner.blog, id).await?;
    Ok(Json(card.into()))
}

async fn update(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateCardRequest>,
) -> Result<Json<Card>, ApiError> {
    let edit = CardEdit {
        title: req.title,
        tags: req.tags,
        memo: req.memo,
    };
    let card = usecases::update(
        &state.pool,
        state.clock.as_ref(),
        owner.blog,
        id,
        req.version,
        edit,
    )
    .await?
    .into_result::<Card>()?;
    Ok(Json(card))
}

async fn remove(
    State(state): State<AppState>,
    owner: Owner,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    usecases::delete(&state.pool, &state.storage, owner.blog, id).await?;
    Ok(StatusCode::NO_CONTENT)
}
