use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::PostState;
use crate::blog_id::BlogId;

pub struct PostRow {
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    pub body: Value,
    pub category_id: Option<Uuid>,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub published_on: Option<NaiveDate>,
    pub has_changes: bool,
}

pub async fn insert_draft(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    title: &str,
    body: &Value,
    now: DateTime<Utc>,
) -> sqlx::Result<PostRow> {
    sqlx::query_as!(
        PostRow,
        r#"INSERT INTO posts (id, blog_id, state, title, body, version, created_at, updated_at)
           VALUES ($1, $2, 'draft', $3, $4, 1, $5, $5)
           RETURNING id, state AS "state: PostState", title, body, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        Uuid::now_v7(),
        blog.as_uuid(),
        title,
        body,
        now,
    )
    .fetch_one(db)
    .await
}

pub struct PostSummaryRow {
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub has_changes: bool,
}

pub async fn list(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    state: Option<PostState>,
) -> sqlx::Result<Vec<PostSummaryRow>> {
    sqlx::query_as!(
        PostSummaryRow,
        r#"SELECT id, state AS "state: PostState", title, updated_at, number,
                  has_changes
           FROM posts
           WHERE blog_id = $1 AND ($2::post_state IS NULL OR state = $2)
           ORDER BY updated_at DESC, id DESC"#,
        blog.as_uuid(),
        state as Option<PostState>,
    )
    .fetch_all(db)
    .await
}

pub async fn of_blog(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<PostRow>> {
    sqlx::query_as!(
        PostRow,
        r#"SELECT id, state AS "state: PostState", title, body, category_id, version,
                  created_at, updated_at, number, published_on,
                  has_changes
           FROM posts WHERE blog_id = $1 AND id = $2"#,
        blog.as_uuid(),
        id,
    )
    .fetch_optional(db)
    .await
}

pub async fn lock(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<PostRow>> {
    sqlx::query_as!(
        PostRow,
        r#"SELECT id, state AS "state: PostState", title, body, category_id, version,
                  created_at, updated_at, number, published_on,
                  has_changes
           FROM posts WHERE blog_id = $1 AND id = $2
           FOR UPDATE"#,
        blog.as_uuid(),
        id,
    )
    .fetch_optional(db)
    .await
}

pub struct PublishedTextRow {
    pub title: String,
    pub body: Value,
}

pub async fn published_text(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<PublishedTextRow>> {
    sqlx::query_as!(
        PublishedTextRow,
        r#"SELECT published_title AS "title!", published_body AS "body!"
           FROM posts
           WHERE blog_id = $1 AND id = $2 AND published_body IS NOT NULL"#,
        blog.as_uuid(),
        id,
    )
    .fetch_optional(db)
    .await
}

pub async fn publish(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    number: i64,
    published_on: NaiveDate,
    now: DateTime<Utc>,
) -> sqlx::Result<PostRow> {
    sqlx::query_as!(
        PostRow,
        r#"UPDATE posts
           SET state = 'public',
               number = $3,
               published_on = $4,
               published_title = title,
               published_body = body,
               published_category_id = category_id,
               published_at = $5
           WHERE blog_id = $1 AND id = $2
           RETURNING id, state AS "state: PostState", title, body, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        blog.as_uuid(),
        id,
        number,
        published_on,
        now,
    )
    .fetch_one(db)
    .await
}

pub async fn unpublish(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<PostRow> {
    sqlx::query_as!(
        PostRow,
        r#"UPDATE posts SET state = 'private'
           WHERE blog_id = $1 AND id = $2
           RETURNING id, state AS "state: PostState", title, body, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        blog.as_uuid(),
        id,
    )
    .fetch_one(db)
    .await
}

pub async fn delete(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<bool> {
    let result = sqlx::query!(
        "DELETE FROM posts WHERE blog_id = $1 AND id = $2",
        blog.as_uuid(),
        id,
    )
    .execute(db)
    .await?;
    Ok(result.rows_affected() > 0)
}

pub async fn update(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    title: &str,
    body: &Value,
    category_id: Option<Uuid>,
    now: DateTime<Utc>,
) -> sqlx::Result<Option<PostRow>> {
    sqlx::query_as!(
        PostRow,
        r#"UPDATE posts
           SET title = $3, body = $4, category_id = $5, version = version + 1, updated_at = $6
           WHERE blog_id = $1 AND id = $2
           RETURNING id, state AS "state: PostState", title, body, category_id, version,
                     created_at, updated_at, number, published_on,
                     has_changes"#,
        blog.as_uuid(),
        id,
        title,
        body,
        category_id,
        now,
    )
    .fetch_optional(db)
    .await
}

pub async fn clear_category(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE posts SET category_id = NULL, version = version + 1
         WHERE blog_id = $1 AND category_id = $2",
        blog.as_uuid(),
        category_id,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn clear_private_published_category(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE posts SET published_category_id = NULL
         WHERE blog_id = $1 AND published_category_id = $2 AND state = 'private'",
        blog.as_uuid(),
        category_id,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn has_public_in_category(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
) -> sqlx::Result<bool> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM posts
               WHERE blog_id = $1 AND published_category_id = $2 AND state = 'public'
           ) AS "exists!""#,
        blog.as_uuid(),
        category_id,
    )
    .fetch_one(db)
    .await
}

pub fn is_unknown_category(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.constraint())
        .is_some_and(|c| c == "posts_category")
}
