use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;
use sqlx::{PgExecutor, PgPool};
use uuid::Uuid;

use super::domain::{
    self, CategoryPath, Post, PostCounts, PostListPage, PostSummary, PublishedText, TrashDeadline,
    TrashedPost,
};
use crate::{blog_id::BlogId, content::SearchWords};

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

struct PostRow {
    id: Uuid,
    state: PostState,
    title: String,
    body: Value,
    cover: Option<String>,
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
            cover: row.cover,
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
    draft: &domain::PostEdit,
    search_text: &str,
    now: DateTime<Utc>,
) -> sqlx::Result<Post> {
    sqlx::query_as!(
        PostRow,
        r#"INSERT INTO posts (id, blog_id, state, category_id, title, body, cover, search_text, version, created_at, updated_at)
           VALUES ($1, $2, 'draft', $3, $4, $5, $6, $7, 1, $8, $8)
           RETURNING id, state AS "state: PostState", title, body, cover, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        Uuid::now_v7(),
        blog.as_uuid(),
        draft.category_id,
        draft.title,
        draft.body,
        draft.cover,
        search_text,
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
    created_at: DateTime<Utc>,
    number: Option<i64>,
    has_changes: bool,
    category_id: Option<Uuid>,
    cover: Option<String>,
    body: Value,
    search_text: String,
    version: i64,
}

pub async fn list(
    pool: &PgPool,
    blog: BlogId,
    filter: domain::ListFilter,
) -> sqlx::Result<PostListPage> {
    let words = filter
        .search
        .as_ref()
        .map(SearchWords::as_slice)
        .unwrap_or_default();
    let rows=sqlx::query_as!(PostSummaryRow,r#"SELECT p.id,p.state AS "state: PostState",p.title,p.updated_at,p.created_at,p.number,p.has_changes,p.category_id,p.cover,p.body,p.search_text,p.version
        FROM posts p
        LEFT JOIN categories c ON c.blog_id=p.blog_id AND c.id=p.category_id
        LEFT JOIN categories parent ON parent.blog_id=p.blog_id AND parent.id=c.parent_id
        WHERE p.blog_id=$1 AND p.deleted_at IS NULL AND ($2::boolean IS NULL OR (p.state='public')=$2)
        AND ($3::uuid IS NULL OR p.category_id=$3 OR c.parent_id=$3)
        AND (NOT $4 OR p.category_id IS NULL)
        AND NOT EXISTS (
            SELECT 1 FROM unnest($5::text[]) AS word
            WHERE strpos(lower(concat_ws(' ',p.title,p.search_text,parent.name,c.name)),lower(word))=0)
        ORDER BY CASE WHEN $6 THEN p.created_at END ASC, CASE WHEN $6 THEN p.id END ASC, p.created_at DESC, p.id DESC
        LIMIT 21 OFFSET $7"#,
        blog.as_uuid(),filter.public,filter.category,filter.uncategorized,words,filter.oldest,i64::from(filter.page.saturating_sub(1))*20
    ).fetch_all(pool).await?;
    let counts = counts(pool, blog, &filter, words).await?;
    let posts = rows
        .into_iter()
        .map(|r| {
            let document =
                crate::content::parse(&r.body).map_err(|e| sqlx::Error::Decode(Box::new(e)))?;
            let publish_needs = domain::publish_needs(&r.title, &document, r.category_id);
            let (excerpt, reading_minutes) = document.summary();
            let excerpt = filter
                .search
                .as_ref()
                .and_then(|words| words.text_around_first_match(&r.search_text))
                .unwrap_or(excerpt);
            Ok(PostSummary {
                id: r.id,
                state: r.state.into(),
                title: r.title,
                updated_at: r.updated_at,
                created_at: r.created_at,
                number: r.number,
                has_changes: r.has_changes,
                category_id: r.category_id,
                cover: r.cover,
                excerpt,
                reading_minutes,
                version: r.version,
                publish_needs,
            })
        })
        .collect::<sqlx::Result<_>>()?;
    Ok(PostListPage { counts, posts })
}

async fn counts(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    filter: &domain::ListFilter,
    words: &[String],
) -> sqlx::Result<PostCounts> {
    sqlx::query_as!(
        PostCounts,
        r#"SELECT count(*) FILTER (WHERE p.state='public') AS "public!",
                  count(*) FILTER (WHERE p.state<>'public') AS "private!"
           FROM posts p
           LEFT JOIN categories c ON c.blog_id=p.blog_id AND c.id=p.category_id
           LEFT JOIN categories parent ON parent.blog_id=p.blog_id AND parent.id=c.parent_id
           WHERE p.blog_id=$1 AND p.deleted_at IS NULL
           AND ($2::uuid IS NULL OR p.category_id=$2 OR c.parent_id=$2)
           AND (NOT $3 OR p.category_id IS NULL)
           AND NOT EXISTS (
               SELECT 1 FROM unnest($4::text[]) AS word
               WHERE strpos(lower(concat_ws(' ',p.title,p.search_text,parent.name,c.name)),lower(word))=0)"#,
        blog.as_uuid(),
        filter.category,
        filter.uncategorized,
        words,
    )
    .fetch_one(db)
    .await
}

pub async fn of_blog(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<Post>> {
    sqlx::query_as!(
        PostRow,
        r#"SELECT id, state AS "state: PostState", title, body, cover, category_id, version,
                  created_at, updated_at, number, published_on,
                  has_changes
           FROM posts WHERE blog_id = $1 AND id = $2 AND deleted_at IS NULL"#,
        blog.as_uuid(),
        id,
    )
    .fetch_optional(db)
    .await
    .map(|row| row.map(Post::from))
}

pub async fn category_path(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
) -> sqlx::Result<Option<CategoryPath>> {
    sqlx::query_as!(
        CategoryPath,
        r#"SELECT parent.name AS "parent?", c.name
           FROM categories c
           LEFT JOIN categories parent ON parent.blog_id = c.blog_id AND parent.id = c.parent_id
           WHERE c.blog_id = $1 AND c.id = $2"#,
        blog.as_uuid(),
        category_id,
    )
    .fetch_optional(db)
    .await
}

pub async fn categories_at_path(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    path: &str,
) -> sqlx::Result<Vec<Uuid>> {
    sqlx::query_scalar!(
        "SELECT c.id
         FROM categories c
         LEFT JOIN categories parent ON parent.blog_id = c.blog_id AND parent.id = c.parent_id
         WHERE c.blog_id = $1 AND concat_ws('/', parent.name, c.name) = $2",
        blog.as_uuid(),
        path,
    )
    .fetch_all(db)
    .await
}

pub async fn of_number(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    number: i64,
) -> sqlx::Result<Option<Post>> {
    sqlx::query_as!(
        PostRow,
        r#"SELECT id, state AS "state: PostState", title, body, cover, category_id, version,
                  created_at, updated_at, number, published_on,
                  has_changes
           FROM posts WHERE blog_id = $1 AND number = $2 AND deleted_at IS NULL"#,
        blog.as_uuid(),
        number,
    )
    .fetch_optional(db)
    .await
    .map(|row| row.map(Post::from))
}

pub async fn lock(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<Option<Post>> {
    sqlx::query_as!(
        PostRow,
        r#"SELECT id, state AS "state: PostState", title, body, cover, category_id, version,
                  created_at, updated_at, number, published_on,
                  has_changes
           FROM posts WHERE blog_id = $1 AND id = $2 AND deleted_at IS NULL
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
               published_cover = cover,
               published_search_text = search_text,
               published_category_id = category_id,
               published_at = $5
           WHERE blog_id = $1 AND id = $2
           RETURNING id, state AS "state: PostState", title, body, cover, category_id, version,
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
           RETURNING id, state AS "state: PostState", title, body, cover, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        blog.as_uuid(),
        id,
    )
    .fetch_one(db)
    .await
    .map(Post::from)
}

pub async fn move_to_trash(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    deleted_by: &str,
    now: DateTime<Utc>,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE posts SET deleted_at = $3, deleted_by = $4
         WHERE blog_id = $1 AND id = $2 AND deleted_at IS NULL",
        blog.as_uuid(),
        id,
        now,
        deleted_by,
    )
    .execute(db)
    .await?;
    Ok(())
}

struct TrashedPostRow {
    id: Uuid,
    title: String,
    body: Value,
    category: Option<String>,
    parent_category: Option<String>,
    published_on: Option<NaiveDate>,
    deleted_at: DateTime<Utc>,
    deleted_by: String,
}

impl TryFrom<TrashedPostRow> for TrashedPost {
    type Error = sqlx::Error;

    fn try_from(row: TrashedPostRow) -> sqlx::Result<Self> {
        let document =
            crate::content::parse(&row.body).map_err(|e| sqlx::Error::Decode(Box::new(e)))?;
        Ok(Self {
            id: row.id,
            title: row.title,
            first_line: document.first_line(),
            category: row.category.map(|name| CategoryPath {
                parent: row.parent_category,
                name,
            }),
            published_on: row.published_on,
            deleted_at: row.deleted_at,
            deleted_by: row.deleted_by,
        })
    }
}

pub async fn trashed(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    deadline: TrashDeadline,
) -> sqlx::Result<Vec<TrashedPost>> {
    sqlx::query_as!(
        TrashedPostRow,
        r#"SELECT p.id, p.title, p.body, c.name AS "category?", parent.name AS "parent_category?",
                  p.published_on, p.deleted_at AS "deleted_at!", p.deleted_by AS "deleted_by!"
           FROM posts p
           LEFT JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.category_id
           LEFT JOIN categories parent ON parent.blog_id = p.blog_id AND parent.id = c.parent_id
           WHERE p.blog_id = $1 AND p.deleted_at > $2
           ORDER BY p.deleted_at DESC, p.id DESC"#,
        blog.as_uuid(),
        deadline.expired_if_deleted_by(),
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(TrashedPost::try_from)
    .collect()
}

pub async fn trashed_body(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    deadline: TrashDeadline,
) -> sqlx::Result<Option<Value>> {
    sqlx::query_scalar!(
        "SELECT body FROM posts WHERE blog_id = $1 AND id = $2 AND deleted_at > $3",
        blog.as_uuid(),
        id,
        deadline.expired_if_deleted_by(),
    )
    .fetch_optional(db)
    .await
}

pub async fn restore(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    deadline: TrashDeadline,
) -> sqlx::Result<Option<Post>> {
    sqlx::query_as!(
        PostRow,
        r#"UPDATE posts SET deleted_at = NULL, deleted_by = NULL
           WHERE blog_id = $1 AND id = $2 AND deleted_at > $3
           RETURNING id, state AS "state: PostState", title, body, cover, category_id, version,
                     created_at, updated_at, number, published_on, has_changes"#,
        blog.as_uuid(),
        id,
        deadline.expired_if_deleted_by(),
    )
    .fetch_optional(db)
    .await
    .map(|row| row.map(Post::from))
}

pub async fn lock_trashed(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    deadline: TrashDeadline,
) -> sqlx::Result<Option<Uuid>> {
    sqlx::query_scalar!(
        "SELECT id FROM posts WHERE blog_id = $1 AND id = $2 AND deleted_at > $3 FOR UPDATE",
        blog.as_uuid(),
        id,
        deadline.expired_if_deleted_by(),
    )
    .fetch_optional(db)
    .await
}

pub async fn lock_all_trashed(db: impl PgExecutor<'_>, blog: BlogId) -> sqlx::Result<Vec<Uuid>> {
    sqlx::query_scalar!(
        "SELECT id FROM posts WHERE blog_id = $1 AND deleted_at IS NOT NULL ORDER BY id FOR UPDATE",
        blog.as_uuid(),
    )
    .fetch_all(db)
    .await
}

pub async fn lock_expired(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    deadline: TrashDeadline,
) -> sqlx::Result<Vec<Uuid>> {
    sqlx::query_scalar!(
        "SELECT id FROM posts WHERE blog_id = $1 AND deleted_at <= $2 ORDER BY id FOR UPDATE",
        blog.as_uuid(),
        deadline.expired_if_deleted_by(),
    )
    .fetch_all(db)
    .await
}

pub async fn delete_trashed(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    ids: &[Uuid],
) -> sqlx::Result<()> {
    sqlx::query!(
        "DELETE FROM posts WHERE blog_id = $1 AND id = ANY($2) AND deleted_at IS NOT NULL",
        blog.as_uuid(),
        ids,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn update(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    edit: &domain::PostEdit,
    search_text: &str,
    now: DateTime<Utc>,
) -> sqlx::Result<Option<Post>> {
    sqlx::query_as!(
        PostRow,
        r#"UPDATE posts
           SET title = $3, body = $4, category_id = $5, cover=$7, search_text=$8, version = version + 1, updated_at = $6
           WHERE blog_id = $1 AND id = $2
           RETURNING id, state AS "state: PostState", title, body, cover, category_id, version,
                     created_at, updated_at, number, published_on,
                     has_changes"#,
        blog.as_uuid(),
        id,
        edit.title,
        edit.body,
        edit.category_id,
        now,
        edit.cover,
        search_text,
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
