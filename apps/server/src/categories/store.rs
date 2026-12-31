use chrono::{DateTime, Utc};
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::{Category, CountsByCategory, PostCounts};
use crate::blog_id::BlogId;

pub async fn list(db: impl PgExecutor<'_>, blog: BlogId) -> sqlx::Result<Vec<Category>> {
    sqlx::query_as!(
        Category,
        "SELECT id, number, name, parent_id, created_at
         FROM categories WHERE blog_id = $1
         ORDER BY position, number",
        blog.as_uuid(),
    )
    .fetch_all(db)
    .await
}

pub async fn insert(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    name: &str,
    parent_id: Option<Uuid>,
    now: DateTime<Utc>,
) -> sqlx::Result<Category> {
    sqlx::query_as!(
        Category,
        "WITH next AS (
             UPDATE blogs SET next_category_number = next_category_number + 1
             WHERE id = $1
             RETURNING next_category_number - 1 AS number
         )
         INSERT INTO categories (id, blog_id, number, name, parent_id, created_at, position)
         SELECT $2, $1, next.number, $3, $4, $5, next.number FROM next
         RETURNING id, number, name, parent_id, created_at",
        blog.as_uuid(),
        Uuid::now_v7(),
        name,
        parent_id,
        now,
    )
    .fetch_one(db)
    .await
}

pub async fn rename(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
    name: &str,
) -> sqlx::Result<Option<Category>> {
    sqlx::query_as!(
        Category,
        "UPDATE categories SET name = $3
         WHERE blog_id = $1 AND id = $2
         RETURNING id, number, name, parent_id, created_at",
        blog.as_uuid(),
        id,
        name,
    )
    .fetch_optional(db)
    .await
}

pub async fn lock_for_delete(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    id: Uuid,
) -> sqlx::Result<Option<Category>> {
    sqlx::query_as!(
        Category,
        "SELECT id, number, name, parent_id, created_at
         FROM categories WHERE blog_id = $1 AND id = $2
         FOR UPDATE",
        blog.as_uuid(),
        id,
    )
    .fetch_optional(db)
    .await
}

pub async fn has_children(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<bool> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM categories WHERE blog_id = $1 AND parent_id = $2) AS "exists!""#,
        blog.as_uuid(),
        id,
    )
    .fetch_one(db)
    .await
}

pub async fn delete(db: impl PgExecutor<'_>, blog: BlogId, id: Uuid) -> sqlx::Result<()> {
    sqlx::query!(
        "DELETE FROM categories WHERE blog_id = $1 AND id = $2",
        blog.as_uuid(),
        id,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub fn is_name_taken(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.constraint())
        .is_some_and(|c| c == "categories_sibling_name")
}

pub async fn lock_tree(db: impl PgExecutor<'_>, blog: BlogId) -> sqlx::Result<()> {
    sqlx::query!(
        "SELECT id FROM blogs WHERE id=$1 FOR UPDATE",
        blog.as_uuid()
    )
    .fetch_one(db)
    .await?;
    Ok(())
}

pub async fn order(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    parent: Option<Uuid>,
    ids: &[Uuid],
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE categories c SET position=sorted.pos,parent_id=$2
        FROM unnest($3::uuid[]) WITH ORDINALITY AS sorted(id,pos)
        WHERE c.blog_id=$1 AND c.id=sorted.id",
        blog.as_uuid(),
        parent,
        ids
    )
    .execute(db)
    .await?;
    Ok(())
}

struct CountRow {
    category_id: Option<Uuid>,
    total: i64,
    published: i64,
}

pub async fn counts(db: impl PgExecutor<'_>, blog: BlogId) -> sqlx::Result<CountsByCategory> {
    let rows = sqlx::query_as!(
        CountRow,
        r#"SELECT category_id AS "category_id?",count(*) FILTER (WHERE NOT published) AS "total!",count(*) FILTER (WHERE published) AS "published!" FROM (
    SELECT category_id,false AS published FROM posts WHERE blog_id=$1 AND deleted_at IS NULL
    UNION ALL SELECT published_category_id,true FROM posts WHERE blog_id=$1 AND state='public'
    ) uses GROUP BY category_id"#,
        blog.as_uuid()
    ).fetch_all(db).await?;
    Ok(rows
        .into_iter()
        .map(|row| {
            (
                row.category_id,
                PostCounts {
                    total: row.total,
                    published: row.published,
                },
            )
        })
        .collect())
}
