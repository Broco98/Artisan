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

pub async fn delete_other_sessions(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    kept_session: Uuid,
) -> sqlx::Result<()> {
    sqlx::query!(
        "DELETE FROM sessions WHERE blog_id = $1 AND id <> $2",
        blog.as_uuid(),
        kept_session,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub struct NewSession<'a> {
    pub token_hash: &'a [u8],
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

pub async fn insert_session_while_password_is(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    owner: &OwnerAccount,
    session: NewSession<'_>,
) -> sqlx::Result<bool> {
    let inserted = sqlx::query!(
        "INSERT INTO sessions (id, blog_id, owner_id, token_hash, created_at, expires_at)
         SELECT $1, blog_id, id, $4, $5, $6 FROM owners
         WHERE blog_id = $2 AND id = $3 AND password_hash IS NOT DISTINCT FROM $7
         FOR SHARE",
        Uuid::now_v7(),
        blog.as_uuid(),
        owner.id,
        session.token_hash,
        session.created_at,
        session.expires_at,
        owner.password_hash,
    )
    .execute(db)
    .await?;
    Ok(inserted.rows_affected() == 1)
}

pub async fn insert_owner(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    now: DateTime<Utc>,
) -> sqlx::Result<OwnerAccount> {
    sqlx::query_as!(
        OwnerAccount,
        "INSERT INTO owners (id, blog_id, created_at) VALUES ($1, $2, $3)
         RETURNING id, password_hash",
        Uuid::now_v7(),
        blog.as_uuid(),
        now,
    )
    .fetch_one(db)
    .await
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

pub async fn replace_password_hash(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    current: &str,
    new: &str,
) -> sqlx::Result<bool> {
    let updated = sqlx::query!(
        "UPDATE owners SET password_hash = $3 WHERE blog_id = $1 AND password_hash = $2",
        blog.as_uuid(),
        current,
        new,
    )
    .execute(db)
    .await?;
    Ok(updated.rows_affected() == 1)
}

pub async fn put_password_setup(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    owner_id: Uuid,
    code_hash: &[u8],
    expires_at: DateTime<Utc>,
) -> sqlx::Result<()> {
    sqlx::query!(
        "INSERT INTO password_setups (owner_id, blog_id, code_hash, expires_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (owner_id) DO UPDATE
         SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at",
        owner_id,
        blog.as_uuid(),
        code_hash,
        expires_at,
    )
    .execute(db)
    .await?;
    Ok(())
}

pub async fn password_setup_is_open(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    code_hash: &[u8],
    now: DateTime<Utc>,
) -> sqlx::Result<bool> {
    sqlx::query_scalar!(
        r#"SELECT EXISTS (
               SELECT 1 FROM password_setups
               WHERE blog_id = $1 AND code_hash = $2 AND expires_at > $3
           ) AS "open!""#,
        blog.as_uuid(),
        code_hash,
        now,
    )
    .fetch_one(db)
    .await
}

pub async fn use_password_setup(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    code_hash: &[u8],
    now: DateTime<Utc>,
) -> sqlx::Result<bool> {
    let used = sqlx::query!(
        "DELETE FROM password_setups WHERE blog_id = $1 AND code_hash = $2 AND expires_at > $3",
        blog.as_uuid(),
        code_hash,
        now,
    )
    .execute(db)
    .await?;
    Ok(used.rows_affected() == 1)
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
