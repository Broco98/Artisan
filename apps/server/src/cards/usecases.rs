use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::{self, Card, CardCursor, CardEdit, CardRefusal, CardSort, CardSummary},
    store::{self, CardFilter},
};
use crate::{
    blog_id::BlogId,
    clock::Clock,
    images::{self, ImageUser, Storage},
};

#[derive(Debug, thiserror::Error)]
pub enum CardError {
    #[error("카드가 없다")]
    NotFound,
    #[error("다른 기기가 먼저 고쳤다")]
    Conflict(Box<Card>),
    #[error("받지 않는다: {0:?}")]
    Refused(CardRefusal),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

impl From<CardRefusal> for CardError {
    fn from(refusal: CardRefusal) -> Self {
        Self::Refused(refusal)
    }
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    edit: CardEdit,
) -> Result<Card, CardError> {
    let checked = domain::check(edit)?;
    let mut tx = pool.begin().await?;
    let card = store::insert(&mut *tx, blog, &checked, clock.now()).await?;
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
) -> Result<Card, CardError> {
    let checked = domain::check(edit)?;
    let mut tx = pool.begin().await?;
    let current = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or(CardError::NotFound)?;
    if !domain::is_seen_version(&current, seen_version) {
        return Err(CardError::Conflict(Box::new(current)));
    }
    let card = store::update(&mut *tx, blog, id, &checked, clock.now())
        .await?
        .ok_or(CardError::NotFound)?;
    images::record_uses(&mut tx, blog, ImageUser::Card(id), &checked.images).await?;
    tx.commit().await?;
    Ok(card)
}

#[derive(Debug, Default)]
pub struct ListQuery {
    pub search: Option<String>,
    pub tags: Vec<String>,
    pub order: CardSort,
    pub after: Option<CardCursor>,
}

pub struct CardPage {
    pub cards: Vec<CardSummary>,
    pub next: Option<CardCursor>,
}

pub async fn list(pool: &PgPool, blog: BlogId, query: ListQuery) -> sqlx::Result<CardPage> {
    let limit = i64::try_from(domain::page_limit()).expect("작은 수");
    let tags = domain::tidy_tags(query.tags);
    let filter = CardFilter {
        text: domain::search_text(query.search.as_deref()),
        tags: &tags,
    };
    let mut cards = store::list(pool, blog, &filter, query.order, query.after, limit).await?;
    let next = domain::cut_page(&mut cards, query.order);
    Ok(CardPage { cards, next })
}

pub async fn tags(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<String>> {
    store::tags(pool, blog).await
}

pub async fn delete(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    id: Uuid,
) -> Result<(), CardError> {
    let mut tx = pool.begin().await?;
    let released = images::release_before_delete(&mut tx, blog, &[ImageUser::Card(id)]).await?;
    if !store::delete(&mut *tx, blog, id).await? {
        return Err(CardError::NotFound);
    }
    tx.commit().await?;
    released.remove_files(pool, storage).await;
    Ok(())
}

pub async fn get(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<Card, CardError> {
    store::of_blog(pool, blog, id)
        .await?
        .ok_or(CardError::NotFound)
}
