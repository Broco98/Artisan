use chrono::{DateTime, NaiveDate, Utc};
use serde_json::Value;
use sqlx::PgExecutor;
use uuid::Uuid;

use crate::blog_id::BlogId;

pub struct PublishedPostRow {
    pub title: String,
    pub body: Value,
    pub published_on: NaiveDate,
    pub published_at: DateTime<Utc>,
    pub category_number: i64,
}

pub async fn published_by_number(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    number: i64,
) -> sqlx::Result<Option<PublishedPostRow>> {
    sqlx::query_as!(
        PublishedPostRow,
        r#"SELECT p.published_title AS "title!", p.published_body AS "body!",
                  p.published_on AS "published_on!", p.published_at AS "published_at!",
                  c.number AS category_number
           FROM posts p
           JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.published_category_id
           WHERE p.blog_id = $1 AND p.number = $2 AND p.state = 'public'"#,
        blog.as_uuid(),
        number,
    )
    .fetch_optional(db)
    .await
}

pub struct PublishedSummaryRow {
    pub number: i64,
    pub title: String,
    pub published_on: NaiveDate,
}

pub async fn published_list(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedSummaryRow>> {
    sqlx::query_as!(
        PublishedSummaryRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!",
                  p.published_on AS "published_on!"
           FROM posts p
           WHERE p.blog_id = $1 AND p.state = 'public'
           ORDER BY p.published_on DESC, p.number DESC
           LIMIT $2 OFFSET $3"#,
        blog.as_uuid(),
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub struct PublishedBodyRow {
    pub published_on: NaiveDate,
    pub body: Value,
}

pub async fn published_bodies(
    db: impl PgExecutor<'_>,
    blog: BlogId,
) -> sqlx::Result<Vec<PublishedBodyRow>> {
    sqlx::query_as!(
        PublishedBodyRow,
        r#"SELECT published_on AS "published_on!", published_body AS "body!"
           FROM posts
           WHERE blog_id = $1 AND state = 'public'"#,
        blog.as_uuid(),
    )
    .fetch_all(db)
    .await
}

pub async fn published_list_in_category_except(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
    except_number: i64,
    limit: i64,
) -> sqlx::Result<Vec<PublishedSummaryRow>> {
    sqlx::query_as!(
        PublishedSummaryRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!",
                  p.published_on AS "published_on!"
           FROM posts p
           JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.published_category_id
           WHERE p.blog_id = $1 AND p.state = 'public' AND (c.id = $2 OR c.parent_id = $2)
             AND p.number <> $3
           ORDER BY p.published_on DESC, p.number DESC
           LIMIT $4"#,
        blog.as_uuid(),
        category_id,
        except_number,
        limit,
    )
    .fetch_all(db)
    .await
}

pub async fn published_just_before(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    published_on: NaiveDate,
    number: i64,
) -> sqlx::Result<Option<PublishedSummaryRow>> {
    sqlx::query_as!(
        PublishedSummaryRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!",
                  p.published_on AS "published_on!"
           FROM posts p
           WHERE p.blog_id = $1 AND p.state = 'public'
             AND (p.published_on, p.number) < ($2::date, $3::bigint)
           ORDER BY p.published_on DESC, p.number DESC
           LIMIT 1"#,
        blog.as_uuid(),
        published_on,
        number,
    )
    .fetch_optional(db)
    .await
}

pub async fn published_just_after(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    published_on: NaiveDate,
    number: i64,
) -> sqlx::Result<Option<PublishedSummaryRow>> {
    sqlx::query_as!(
        PublishedSummaryRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!",
                  p.published_on AS "published_on!"
           FROM posts p
           WHERE p.blog_id = $1 AND p.state = 'public'
             AND (p.published_on, p.number) > ($2::date, $3::bigint)
           ORDER BY p.published_on, p.number
           LIMIT 1"#,
        blog.as_uuid(),
        published_on,
        number,
    )
    .fetch_optional(db)
    .await
}

pub struct PublishedCardRow {
    pub number: i64,
    pub title: String,
    pub body: Value,
    pub published_on: NaiveDate,
    pub category_name: String,
    pub category_number: i64,
}

pub async fn published_cards(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    newest_first: bool,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedCardRow>> {
    sqlx::query_as!(
        PublishedCardRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!", p.published_body AS "body!",
                  p.published_on AS "published_on!", c.name AS category_name, c.number AS category_number
           FROM posts p
           JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.published_category_id
           WHERE p.blog_id = $1 AND p.state = 'public'
           ORDER BY (CASE WHEN $2 THEN 1 ELSE -1 END) * (p.published_on - DATE '1970-01-01') DESC,
                    (CASE WHEN $2 THEN 1 ELSE -1 END) * p.number DESC
           LIMIT $3 OFFSET $4"#,
        blog.as_uuid(),
        newest_first,
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub async fn published_cards_in_category(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    category_id: Uuid,
    newest_first: bool,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedCardRow>> {
    sqlx::query_as!(
        PublishedCardRow,
        r#"SELECT p.number AS "number!", p.published_title AS "title!", p.published_body AS "body!",
                  p.published_on AS "published_on!", c.name AS category_name, c.number AS category_number
           FROM posts p
           JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.published_category_id
           WHERE p.blog_id = $1 AND p.state = 'public' AND (c.id = $2 OR c.parent_id = $2)
           ORDER BY (CASE WHEN $3 THEN 1 ELSE -1 END) * (p.published_on - DATE '1970-01-01') DESC,
                    (CASE WHEN $3 THEN 1 ELSE -1 END) * p.number DESC
           LIMIT $4 OFFSET $5"#,
        blog.as_uuid(),
        category_id,
        newest_first,
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub async fn public_count_by_category(
    db: impl PgExecutor<'_>,
    blog: BlogId,
) -> sqlx::Result<Vec<(Uuid, i64)>> {
    let rows = sqlx::query!(
        r#"SELECT published_category_id AS "category_id!", count(*) AS "count!"
           FROM posts
           WHERE blog_id = $1 AND state = 'public'
           GROUP BY published_category_id"#,
        blog.as_uuid(),
    )
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().map(|r| (r.category_id, r.count)).collect())
}
