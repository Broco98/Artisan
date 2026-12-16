use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::{self, Post, PostSummary, PublishedText};
use crate::blog_id::BlogId;

#[derive(Clone, Copy, sqlx::Type)]
#[sqlx(type_name = "post_state", rename_all = "lowercase")]
enum PostState {
    Draft,
    Public,
    Private,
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

impl From<domain::PostState> for PostState {
    fn from(state: domain::PostState) -> Self {
        match state {
            domain::PostState::Draft => Self::Draft,
            domain::PostState::Public => Self::Public,
            domain::PostState::Private => Self::Private,
        }
    }
}

struct PostRow {
    id: Uuid,
    state: PostState,
    title: String,
    body: Value,
    category_id: Option<Uuid>,
    version: i64,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    number: Option<i64>,
    published_on: Option<NaiveDate>,
    has_changes: bool,
}

impl From<PostRow> for Post {
    fn from(row: PostRow) -> Self {
        Self {
            id: row.id,
            state: row.state.into(),
            title: row.title,
            body: row.body,
            category_id: row.category_id,
            version: row.version,
            created_at: row.created_at,
            updated_at: row.updated_at,
            number: row.number,
            published_on: row.published_on,
            has_changes: row.has_changes,
        }
    }
}

pub async fn insert_draft(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    title: &str,
    body: &Value,
    now: DateTime<Utc>,
) -> sqlx::Result<Post> {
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
    .map(Post::from)
}

struct PostSummaryRow {
    id: Uuid,
    state: PostState,
    title: String,
    updated_at: DateTime<Utc>,
    number: Option<i64>,
    has_changes: bool,
}

impl From<PostSummaryRow> for PostSummary {
    fn from(row: PostSummaryRow) -> Self {
        Self {
            id: row.id,
            state: row.state.into(),
            title: row.title,
            updated_at: row.updated_at,
            number: row.number,
            has_changes: row.has_changes,
        }
    }
}

pub async fn list(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    state: Option<domain::PostState>,
) -> sqlx::Result<Vec<PostSummary>> {
    sqlx::query_as!(
        PostSummaryRow,
        r#"SELECT id, state AS "state: PostState", title, updated_at, number,
                  has_changes
           FROM posts
           WHERE blog_id = $1 AND ($2::post_state IS NULL OR state = $2)
           ORDER BY updated_at DESC, id DESC"#,
        blog.as_uuid(),
        state.map(PostState::from) as Option<PostState>,
    )
    .fetch_all(db)
    .await
    .map(|rows| rows.into_iter().map(PostSummary::from).collect())
}

pub async fn of_blog(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<Post>> {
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
    .map(|row| row.map(Post::from))
}

pub async fn lock(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<Option<Post>> {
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
    .map(|row| row.map(Post::from))
}

struct PublishedTextRow {
    title: String,
    body: Value,
}

impl From<PublishedTextRow> for PublishedText {
    fn from(row: PublishedTextRow) -> Self {
        Self {
            title: row.title,
            body: row.body,
        }
    }
}

pub async fn published_text(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<PublishedText>> {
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
    .map(|row| row.map(PublishedText::from))
}

pub async fn publish(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    number: i64,
    published_on: NaiveDate,
    now: DateTime<Utc>,
) -> sqlx::Result<Post> {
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
    .map(Post::from)
}

pub async fn unpublish(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<Post> {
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
    .map(Post::from)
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
) -> sqlx::Result<Option<Post>> {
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
    .map(|row| row.map(Post::from))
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
