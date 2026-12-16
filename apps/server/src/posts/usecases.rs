use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::PostState,
    store::{self, PostRow, PostSummaryRow},
};
use crate::{
    blog,
    blog_id::BlogId,
    clock::Clock,
    content,
    error::{ApiError, Edited, ErrorCode},
    images::{self, ImageUser, Storage},
    writing_records::{self, PostText},
};

fn tiptap_empty_doc() -> Value {
    json!({ "type": "doc", "content": [{ "type": "paragraph" }] })
}

pub async fn create(pool: &PgPool, clock: &dyn Clock, blog: BlogId) -> Result<PostRow, ApiError> {
    Ok(store::insert_draft(pool, blog, "", &tiptap_empty_doc(), clock.now()).await?)
}

pub async fn list(
    pool: &PgPool,
    blog: BlogId,
    state: Option<PostState>,
) -> Result<Vec<PostSummaryRow>, ApiError> {
    Ok(store::list(pool, blog, state).await?)
}

pub async fn get(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<PostRow, ApiError> {
    store::of_blog(pool, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)
}

pub struct PostEdit {
    pub title: String,
    pub body: Value,
    pub category_id: Option<Uuid>,
}

pub async fn update(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
    edit: PostEdit,
) -> Result<Edited<PostRow>, ApiError> {
    let blocks = content::from_prosemirror(&edit.body)
        .map_err(|e| ApiError::validation(format!("본문: {e}")))?;
    let mut tx = pool.begin().await?;
    let current = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)?;
    if current.version != seen_version {
        return Ok(Edited::Conflict(current));
    }
    let post = store::update(
        &mut *tx,
        blog,
        id,
        &edit.title,
        &edit.body,
        edit.category_id,
        clock.now(),
    )
    .await
    .map_err(|e| {
        if store::is_unknown_category(&e) {
            ApiError::not_found()
        } else {
            e.into()
        }
    })?
    .ok_or_else(ApiError::not_found)?;
    images::record_uses(
        &mut tx,
        blog,
        ImageUser::PostBody(id),
        &content::ir::images(&blocks),
    )
    .await?;
    tx.commit().await?;
    Ok(Edited::Saved(post))
}

pub async fn publish(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
) -> Result<Edited<PostRow>, ApiError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)?;
    if post.version != seen_version {
        return Ok(Edited::Conflict(post));
    }
    if post.category_id.is_none() {
        return Err(ApiError::new(
            ErrorCode::CategoryRequired,
            "카테고리를 골라야 발행한다",
        ));
    }
    let number = match post.number {
        Some(number) => number,
        None => blog::take_post_number(&mut *tx, blog).await?,
    };
    let published_on = post.published_on.unwrap_or_else(|| clock.today());
    let blocks = content::from_prosemirror(&post.body)
        .map_err(|e| ApiError::internal(format!("글 {id}의 본문: {e}")))?;
    let published_before = store::published_text(&mut *tx, blog, id).await?;
    let published_blocks_before = published_before
        .as_ref()
        .map(|before| content::from_prosemirror(&before.body))
        .transpose()
        .map_err(|e| ApiError::internal(format!("글 {id}의 발행본: {e}")))?;
    let post = store::publish(&mut *tx, blog, id, number, published_on, clock.now()).await?;
    images::record_uses(
        &mut tx,
        blog,
        ImageUser::PostPublished(id),
        &content::ir::images(&blocks),
    )
    .await?;
    writing_records::record_publish(
        &mut tx,
        clock,
        blog,
        published_before
            .as_ref()
            .zip(published_blocks_before.as_deref())
            .map(|(before, body)| PostText {
                title: &before.title,
                body,
            }),
        PostText {
            title: &post.title,
            body: &blocks,
        },
    )
    .await?;
    tx.commit().await?;
    Ok(Edited::Saved(post))
}

pub async fn unpublish(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<PostRow, ApiError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)?;
    if post.state != PostState::Public {
        return Err(ApiError::validation("공개 글만 비공개로 바꾼다"));
    }
    let post = store::unpublish(&mut *tx, blog, id).await?;
    tx.commit().await?;
    Ok(post)
}

pub async fn delete(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    id: Uuid,
) -> Result<(), ApiError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or_else(ApiError::not_found)?;
    if post.state == PostState::Public {
        return Err(ApiError::new(
            ErrorCode::PostIsPublic,
            "공개 글은 비공개로 바꾼 뒤에 지운다",
        ));
    }
    let released = images::release_before_delete(
        &mut tx,
        blog,
        &[ImageUser::PostBody(id), ImageUser::PostPublished(id)],
    )
    .await?;
    store::delete(&mut *tx, blog, id).await?;
    tx.commit().await?;
    released.remove_files(pool, storage).await;
    Ok(())
}
