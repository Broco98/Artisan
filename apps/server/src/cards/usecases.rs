use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::{CardCursor, CardSort},
    store::{self, CardContent, CardFilter, CardRow, CardSummaryRow},
};
use crate::{
    blog_id::BlogId,
    clock::Clock,
    content::memo,
    error::{ApiError, Edited},
    image_file::ImageFile,
    images::{self, ImageUser, Storage},
};

pub struct CardEdit {
    pub title: String,
    pub tags: Vec<String>,
    pub memo: Value,
}

struct Checked {
    title: String,
    tags: Vec<String>,
    memo: Value,
    search_text: String,
    images: Vec<ImageFile>,
}

impl Checked {
    fn content(&self) -> CardContent<'_> {
        CardContent {
            title: &self.title,
            tags: &self.tags,
            memo: &self.memo,
            search_text: &self.search_text,
        }
    }
}

fn check(edit: CardEdit) -> Result<Checked, ApiError> {
    if edit.title.trim().is_empty() {
        return Err(ApiError::validation("제목이 비었다"));
    }
    let memo = memo::read(&edit.memo).map_err(|e| ApiError::validation(format!("메모: {e}")))?;
    Ok(Checked {
        title: edit.title,
        tags: tidy_tags(edit.tags),
        memo: edit.memo,
        search_text: memo.search_text,
        images: memo.images,
    })
}

fn tidy_tags(tags: Vec<String>) -> Vec<String> {
    let mut tidy: Vec<String> = Vec::with_capacity(tags.len());
    for tag in tags {
        let tag = tag.trim();
        if !tag.is_empty() && !tidy.iter().any(|t| t == tag) {
            tidy.push(tag.to_owned());
        }
    }
    tidy
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    edit: CardEdit,
) -> Result<CardRow, ApiError> {
    let checked = check(edit)?;
    let mut tx = pool.begin().await?;
    let card = store::insert(&mut *tx, blog, checked.content(), clock.now()).await?;
    images::record_uses(&mut tx, blog, ImageUser::Card(card.id), &checked.images).await?;
    tx.commit().await?;
    Ok(card)
}

pub async fn update(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
    edit: CardEdit,
) -> Result<Edited<CardRow>, ApiError> {
    let checked = check(edit)?;
    let mut tx = pool.begin().await?;
    let current = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)?;
    if current.version != seen_version {
        return Ok(Edited::Conflict(current));
    }
    let card = store::update(&mut *tx, blog, id, checked.content(), clock.now())
        .await?
        .ok_or_else(ApiError::not_found)?;
    images::record_uses(&mut tx, blog, ImageUser::Card(id), &checked.images).await?;
    tx.commit().await?;
    Ok(Edited::Saved(card))
}

pub const PAGE_SIZE: usize = 50;

#[derive(Debug, Default)]
pub struct ListQuery {
    pub search: Option<String>,
    pub tags: Vec<String>,
    pub order: CardSort,
    pub after: Option<CardCursor>,
}

pub struct CardPage {
    pub cards: Vec<CardSummaryRow>,
    pub next: Option<CardCursor>,
}

pub async fn list(pool: &PgPool, blog: BlogId, query: ListQuery) -> Result<CardPage, ApiError> {
    let limit = i64::try_from(PAGE_SIZE + 1).expect("작은 수");
    let tags = tidy_tags(query.tags);
    let filter = CardFilter {
        text: query
            .search
            .as_deref()
            .map(str::trim)
            .filter(|q| !q.is_empty()),
        tags: &tags,
    };
    let mut cards = store::list(pool, blog, &filter, query.order, query.after, limit).await?;
    let next = if cards.len() > PAGE_SIZE {
        cards.truncate(PAGE_SIZE);
        cards.last().map(|last| CardCursor {
            at: match query.order {
                CardSort::CreatedDesc | CardSort::CreatedAsc => last.created_at,
                CardSort::UpdatedDesc => last.updated_at,
            },
            id: last.id,
        })
    } else {
        None
    };
    Ok(CardPage { cards, next })
}

pub async fn tags(pool: &PgPool, blog: BlogId) -> Result<Vec<String>, ApiError> {
    Ok(store::tags(pool, blog).await?)
}

pub async fn delete(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    id: Uuid,
) -> Result<(), ApiError> {
    let mut tx = pool.begin().await?;
    let released = images::release_before_delete(&mut tx, blog, &[ImageUser::Card(id)]).await?;
    if !store::delete(&mut *tx, blog, id).await? {
        return Err(ApiError::not_found());
    }
    tx.commit().await?;
    released.remove_files(pool, storage).await;
    Ok(())
}

pub async fn get(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<CardRow, ApiError> {
    store::of_blog(pool, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)
}
