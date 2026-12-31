use chrono::NaiveDate;
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::{
    LastPublication, Publication, PublishedBody, PublishedCard, PublishedSummary, PublishedVersion,
};
use crate::blog_id::BlogId;

pub async fn published_by_number(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    number: i64,
) -> sqlx::Result<Option<PublishedVersion>> {
    sqlx::query_as!(
        PublishedVersion,
        r#"SELECT p.published_title AS "title!", p.published_body AS "body!", p.published_cover AS cover,
                  p.published_on AS "published_on!", p.published_at AS "published_at!",
                  p.published_category_id AS category_id
           FROM posts p
           WHERE p.blog_id = $1 AND p.number = $2 AND p.state = 'public'"#,
        blog.as_uuid(),
        number,
    )
    .fetch_optional(db)
    .await
}

pub async fn publication_of(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    post_id: Uuid,
) -> sqlx::Result<Option<Publication>> {
    sqlx::query_as!(
        Publication,
        r#"SELECT number, published_on,
                  CASE WHEN state = 'public' THEN published_category_id END AS public_category_id
           FROM posts
           WHERE blog_id = $1 AND id = $2 AND deleted_at IS NULL"#,
        blog.as_uuid(),
        post_id,
    )
    .fetch_optional(db)
    .await
}

pub async fn published_list(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedSummary>> {
    sqlx::query_as!(
        PublishedSummary,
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

pub async fn last_publications(
    db: impl PgExecutor<'_>,
    blog: BlogId,
) -> sqlx::Result<Vec<LastPublication>> {
    sqlx::query_as!(
        LastPublication,
        r#"SELECT number AS "number!", published_at AS "published_at!"
           FROM posts
           WHERE blog_id = $1 AND state = 'public'
           ORDER BY published_on DESC, number DESC"#,
        blog.as_uuid(),
    )
    .fetch_all(db)
    .await
}

pub async fn published_bodies(
    db: impl PgExecutor<'_>,
    blog: BlogId,
) -> sqlx::Result<Vec<PublishedBody>> {
    sqlx::query_as!(
        PublishedBody,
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
) -> sqlx::Result<Vec<PublishedSummary>> {
    sqlx::query_as!(
        PublishedSummary,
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
) -> sqlx::Result<Option<PublishedSummary>> {
    sqlx::query_as!(
        PublishedSummary,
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
) -> sqlx::Result<Option<PublishedSummary>> {
    sqlx::query_as!(
        PublishedSummary,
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

pub async fn published_cards(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    newest_first: bool,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedCard>> {
    sqlx::query_as!(
        PublishedCard,
        r#"SELECT p.number AS "number!", p.published_title AS "title!", p.published_body AS "body!", p.published_cover AS cover,
                  p.published_on AS "published_on!", c.name AS category_name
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
) -> sqlx::Result<Vec<PublishedCard>> {
    sqlx::query_as!(
        PublishedCard,
        r#"SELECT p.number AS "number!", p.published_title AS "title!", p.published_body AS "body!", p.published_cover AS cover,
                  p.published_on AS "published_on!", c.name AS category_name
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

pub async fn published_cards_with_words(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    words: &[String],
    newest_first: bool,
    limit: i64,
    offset: i64,
) -> sqlx::Result<Vec<PublishedCard>> {
    sqlx::query_as!(
        PublishedCard,
        r#"SELECT p.number AS "number!", p.published_title AS "title!", p.published_body AS "body!", p.published_cover AS cover,
                  p.published_on AS "published_on!", c.name AS category_name
           FROM posts p
           JOIN categories c ON c.blog_id = p.blog_id AND c.id = p.published_category_id
           WHERE p.blog_id = $1 AND p.state = 'public'
             AND NOT EXISTS (
                 SELECT 1 FROM unnest($2::text[]) AS word
                 WHERE strpos(lower(concat_ws(' ', p.published_title, p.published_search_text)), lower(word)) = 0)
           ORDER BY (CASE WHEN $3 THEN 1 ELSE -1 END) * (p.published_on - DATE '1970-01-01') DESC,
                    (CASE WHEN $3 THEN 1 ELSE -1 END) * p.number DESC
           LIMIT $4 OFFSET $5"#,
        blog.as_uuid(),
        words,
        newest_first,
        limit,
        offset,
    )
    .fetch_all(db)
    .await
}

pub async fn public_count_with_words(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    words: &[String],
) -> sqlx::Result<i64> {
    sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!"
           FROM posts p
           WHERE p.blog_id = $1 AND p.state = 'public'
             AND NOT EXISTS (
                 SELECT 1 FROM unnest($2::text[]) AS word
                 WHERE strpos(lower(concat_ws(' ', p.published_title, p.published_search_text)), lower(word)) = 0)"#,
        blog.as_uuid(),
        words,
    )
    .fetch_one(db)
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
