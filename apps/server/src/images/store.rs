mod files;

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use sqlx::{PgConnection, PgExecutor};
use uuid::Uuid;

use super::domain::{Image, ImageUser, StoredImage};
use crate::{
    blog_id::BlogId,
    image_file::{ImageFile, ImageSize},
};

pub use files::Storage;

#[derive(Debug, Clone, Copy, sqlx::Type)]
#[sqlx(type_name = "image_use_kind", rename_all = "snake_case")]
enum ImageUseKind {
    Card,
    PostBody,
    PostPublished,
    BlogProfile,
}

fn image_use_columns(user: ImageUser) -> (ImageUseKind, Option<Uuid>, Option<Uuid>) {
    match user {
        ImageUser::Card(id) => (ImageUseKind::Card, Some(id), None),
        ImageUser::PostBody(id) => (ImageUseKind::PostBody, None, Some(id)),
        ImageUser::PostPublished(id) => (ImageUseKind::PostPublished, None, Some(id)),
        ImageUser::BlogProfile => (ImageUseKind::BlogProfile, None, None),
    }
}

pub async fn set_uses(
    conn: &mut PgConnection,
    blog: BlogId,
    user: ImageUser,
    file_names: &[String],
) -> sqlx::Result<Vec<Uuid>> {
    let previously_used = delete_uses(&mut *conn, blog, &[user]).await?;
    let (kind, card_id, post_id) = image_use_columns(user);
    let now_used = sqlx::query_scalar!(
        r#"INSERT INTO image_uses (blog_id, image_id, kind, card_id, post_id)
           SELECT blog_id, id, $2, $3, $4 FROM images WHERE blog_id = $1 AND file_name = ANY($5)
           ORDER BY id
           ON CONFLICT DO NOTHING
           RETURNING image_id"#,
        blog.as_uuid(),
        kind as ImageUseKind,
        card_id,
        post_id,
        file_names,
    )
    .fetch_all(conn)
    .await?;
    Ok(now_used
        .into_iter()
        .filter(|id| !previously_used.contains(id))
        .collect())
}

pub async fn mark_saved(db: impl PgExecutor<'_>, blog: BlogId, ids: &[Uuid]) -> sqlx::Result<()> {
    sqlx::query!(
        r#"UPDATE images SET unsaved_upload_at = NULL
           WHERE blog_id = $1 AND id = ANY($2) AND unsaved_upload_at IS NOT NULL"#,
        blog.as_uuid(),
        ids,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn delete_uses(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    users: &[ImageUser],
) -> sqlx::Result<Vec<Uuid>> {
    let columns = users.iter().map(|&user| image_use_columns(user));
    let (kinds, card_ids, post_ids): (Vec<_>, Vec<_>, Vec<_>) = columns.collect();
    sqlx::query_scalar!(
        r#"DELETE FROM image_uses AS u
           USING unnest($2::image_use_kind[], $3::uuid[], $4::uuid[]) AS released (kind, card_id, post_id)
           WHERE u.blog_id = $1 AND u.kind = released.kind
             AND (u.card_id = released.card_id OR u.post_id = released.post_id
                  OR (released.card_id IS NULL AND released.post_id IS NULL))
           RETURNING u.image_id"#,
        blog.as_uuid(),
        kinds as Vec<ImageUseKind>,
        card_ids as Vec<Option<Uuid>>,
        post_ids as Vec<Option<Uuid>>,
    )
    .fetch_all(db)
    .await
}

pub async fn lock_images(db: impl PgExecutor<'_>, blog: BlogId, ids: &[Uuid]) -> sqlx::Result<()> {
    sqlx::query!(
        r#"SELECT id FROM images WHERE blog_id = $1 AND id = ANY($2) ORDER BY id FOR UPDATE"#,
        blog.as_uuid(),
        ids,
    )
    .fetch_all(db)
    .await?;
    Ok(())
}

pub async fn delete_unused(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    ids: &[Uuid],
) -> sqlx::Result<Vec<String>> {
    sqlx::query_scalar!(
        r#"DELETE FROM images AS i
           WHERE i.blog_id = $1 AND i.id = ANY($2) AND i.unsaved_upload_at IS NULL
             AND NOT EXISTS (SELECT 1 FROM image_uses AS u WHERE u.image_id = i.id)
           RETURNING i.file_name"#,
        blog.as_uuid(),
        ids,
    )
    .fetch_all(db)
    .await
}

pub async fn upload(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    file_name: &str,
    width: i32,
    height: i32,
    now: DateTime<Utc>,
) -> sqlx::Result<StoredImage> {
    let id_if_created = Uuid::now_v7();
    let row = sqlx::query!(
        r#"INSERT INTO images (id, blog_id, file_name, width, height, created_at, unsaved_upload_at)
           VALUES ($1, $2, $3, $4, $5, $6, $6)
           ON CONFLICT (blog_id, file_name) DO UPDATE SET unsaved_upload_at = EXCLUDED.unsaved_upload_at
           RETURNING id, width, height"#,
        id_if_created,
        blog.as_uuid(),
        file_name,
        width,
        height,
        now,
    )
    .fetch_one(db)
    .await?;
    Ok(StoredImage {
        image: Image {
            id: row.id,
            width: row.width,
            height: row.height,
        },
        created: row.id == id_if_created,
    })
}

pub async fn lock_file_until_commit(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    file_name: &str,
) -> sqlx::Result<()> {
    sqlx::query!(
        r#"SELECT 1 AS "locked!"
           FROM pg_advisory_xact_lock(hashtextextended($1::uuid::text || '/' || $2, 0))"#,
        blog.as_uuid(),
        file_name,
    )
    .fetch_one(db)
    .await?;
    Ok(())
}

pub async fn is_shown_to_readers(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    file_name: &str,
) -> sqlx::Result<bool> {
    let shown = sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1
               FROM images AS i
               JOIN image_uses AS u ON u.image_id = i.id
               LEFT JOIN posts AS p ON p.id = u.post_id AND p.blog_id = $1
               WHERE i.blog_id = $1 AND i.file_name = $2
                 AND (u.kind = 'blog_profile' OR (u.kind = 'post_published' AND p.state = 'public'))
           ) AS "shown!""#,
        blog.as_uuid(),
        file_name,
    )
    .fetch_one(db)
    .await?;
    Ok(shown)
}

pub async fn by_file_name(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    file_name: &str,
) -> sqlx::Result<Option<Image>> {
    sqlx::query_as!(
        Image,
        r#"SELECT id, width, height FROM images WHERE blog_id = $1 AND file_name = $2"#,
        blog.as_uuid(),
        file_name,
    )
    .fetch_optional(db)
    .await
}

pub async fn sizes(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    file_names: &[String],
) -> sqlx::Result<HashMap<ImageFile, ImageSize>> {
    let rows = sqlx::query!(
        r#"SELECT file_name, width, height FROM images WHERE blog_id = $1 AND file_name = ANY($2)"#,
        blog.as_uuid(),
        file_names,
    )
    .fetch_all(db)
    .await?;
    let decode = |e: std::num::TryFromIntError| sqlx::Error::Decode(Box::new(e));
    let mut sizes = HashMap::with_capacity(rows.len());
    for row in rows {
        if let Some(file) = ImageFile::parse(&row.file_name) {
            let size = ImageSize {
                width: u32::try_from(row.width).map_err(decode)?,
                height: u32::try_from(row.height).map_err(decode)?,
            };
            sizes.insert(file, size);
        }
    }
    Ok(sizes)
}
