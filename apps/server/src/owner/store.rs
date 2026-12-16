use chrono::{DateTime, Utc};
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::{OwnerAccount, Session};
use crate::blog_id::BlogId;

pub async fn session_by_token(
    db: impl PgExecutor<'_>,
    token_hash: &[u8],
    now: DateTime<Utc>,
) -> sqlx::Result<Option<Session>> {
    let row = sqlx::query!(
        r#"SELECT id, blog_id AS "blog_id: BlogId", expires_at
           FROM sessions WHERE token_hash = $1 AND expires_at > $2"#,
        token_hash,
        now,
    )
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| Session {
        id: r.id,
        blog: r.blog_id,
        expires_at: r.expires_at,
    }))
}

pub async fn extend_session(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    session_id: Uuid,
    expires_at: DateTime<Utc>,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE sessions SET expires_at = $3 WHERE blog_id = $1 AND id = $2",
        blog.as_uuid(),
        session_id,
        expires_at,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn delete_session(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    session_id: Uuid,
) -> sqlx::Result<()> {
    sqlx::query!(
        "DELETE FROM sessions WHERE blog_id = $1 AND id = $2",
        blog.as_uuid(),
        session_id,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn delete_all_sessions(db: impl PgExecutor<'_>, blog: BlogId) -> sqlx::Result<()> {
    sqlx::query!("DELETE FROM sessions WHERE blog_id = $1", blog.as_uuid())
        .execute(db)
        .await?;
    Ok(())
}

pub async fn insert_session(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    owner_id: Uuid,
    token_hash: &[u8],
    now: DateTime<Utc>,
    expires_at: DateTime<Utc>,
) -> sqlx::Result<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query!(
        "INSERT INTO sessions (id, blog_id, owner_id, token_hash, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)",
        id,
        blog.as_uuid(),
        owner_id,
        token_hash,
        now,
        expires_at,
    )
    .execute(db)
    .await?;
    Ok(id)
}

pub async fn insert_owner(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    password_hash: &str,
    now: DateTime<Utc>,
) -> sqlx::Result<Uuid> {
    let id = Uuid::now_v7();
    sqlx::query!(
        "INSERT INTO owners (id, blog_id, password_hash, created_at) VALUES ($1, $2, $3, $4)",
        id,
        blog.as_uuid(),
        password_hash,
        now,
    )
    .execute(db)
    .await?;
    Ok(id)
}

pub async fn set_password_hash(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    password_hash: &str,
) -> sqlx::Result<()> {
    sqlx::query!(
        "UPDATE owners SET password_hash = $2 WHERE blog_id = $1",
        blog.as_uuid(),
        password_hash,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn owner_of_blog(
    db: impl PgExecutor<'_>,
    blog: BlogId,
) -> sqlx::Result<Option<OwnerAccount>> {
    sqlx::query_as!(
        OwnerAccount,
        "SELECT id, password_hash FROM owners WHERE blog_id = $1",
        blog.as_uuid(),
    )
    .fetch_optional(db)
    .await
}
