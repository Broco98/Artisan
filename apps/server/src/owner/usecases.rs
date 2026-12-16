use std::net::IpAddr;

use anyhow::Context;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::{self, LoginAttempts, Session},
    store,
};
use crate::{
    blog::{self, BlogProfile},
    blog_id::BlogId,
    clock::Clock,
};

#[derive(Debug, thiserror::Error)]
pub enum OwnerError {
    #[error("비밀번호를 여러 번 틀려 잠시 로그인을 막았다")]
    LoginBlocked,
    #[error("블로그에 주인이 없다")]
    NoOwner,
    #[error("비밀번호가 맞지 않는다")]
    WrongPassword,
    #[error("비밀번호 해시: {0}")]
    Password(String),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

async fn hash_password(password: &str) -> Result<String, OwnerError> {
    let password = password.to_owned();
    tokio::task::spawn_blocking(move || {
        domain::hash_password(&password).map_err(|e| OwnerError::Password(e.to_string()))
    })
    .await
    .map_err(|e| OwnerError::Password(e.to_string()))?
}

async fn password_matches(password: &str, phc: &str) -> Result<bool, OwnerError> {
    let password = password.to_owned();
    let phc = phc.to_owned();
    tokio::task::spawn_blocking(move || domain::password_matches(&password, &phc))
        .await
        .map_err(|e| OwnerError::Password(e.to_string()))
}

pub async fn prepare_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
    owner_password: &str,
) -> Result<BlogId, OwnerError> {
    if let Some(blog) = blog::first(pool).await? {
        blog::set_profile(pool, blog, profile).await?;
        set_owner_password(pool, blog, owner_password).await?;
        return Ok(blog);
    }
    create_blog(pool, clock, profile, owner_password).await
}

async fn set_owner_password(
    pool: &PgPool,
    blog: BlogId,
    owner_password: &str,
) -> Result<(), OwnerError> {
    let owner = store::owner_of_blog(pool, blog)
        .await?
        .ok_or(OwnerError::NoOwner)?;
    if password_matches(owner_password, &owner.password_hash).await? {
        return Ok(());
    }
    let password_hash = hash_password(owner_password).await?;
    let mut tx = pool.begin().await?;
    store::set_password_hash(&mut *tx, blog, &password_hash).await?;
    store::delete_all_sessions(&mut *tx, blog).await?;
    tx.commit().await?;
    tracing::info!("주인 비밀번호가 바뀌어 모든 기기를 로그아웃했다");
    Ok(())
}

async fn create_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
    owner_password: &str,
) -> Result<BlogId, OwnerError> {
    let password_hash = hash_password(owner_password).await?;
    let now = clock.now();
    let mut tx = pool.begin().await?;
    let blog = blog::insert(&mut *tx, profile, now).await?;
    store::insert_owner(&mut *tx, blog, &password_hash, now).await?;
    tx.commit().await?;
    Ok(blog)
}

pub async fn log_in(
    pool: &PgPool,
    clock: &dyn Clock,
    attempts: &LoginAttempts,
    ip: IpAddr,
    blog: BlogId,
    password: &str,
) -> Result<String, OwnerError> {
    let attempt = attempts
        .begin(ip, clock.now())
        .map_err(|_| OwnerError::LoginBlocked)?;
    let owner = store::owner_of_blog(pool, blog)
        .await?
        .ok_or(OwnerError::NoOwner)?;
    if !password_matches(password, &owner.password_hash).await? {
        attempt.failed(clock.now());
        return Err(OwnerError::WrongPassword);
    }
    Ok(start_session(pool, clock, blog, owner.id).await?)
}

async fn start_session(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    owner_id: Uuid,
) -> sqlx::Result<String> {
    let token = hex::encode(rand::random::<[u8; 32]>());
    let now = clock.now();
    store::insert_session(
        pool,
        blog,
        owner_id,
        &domain::token_hash(&token),
        now,
        domain::session_expiry(now),
    )
    .await?;
    Ok(token)
}

pub struct ActiveSession {
    pub session: Session,
    pub extended: bool,
}

pub async fn session_of_token(
    pool: &PgPool,
    clock: &dyn Clock,
    token: &str,
) -> sqlx::Result<Option<ActiveSession>> {
    let now = clock.now();
    let Some(session) = store::session_by_token(pool, &domain::token_hash(token), now).await?
    else {
        return Ok(None);
    };
    let extended = domain::should_extend(&session, now);
    if extended {
        store::extend_session(pool, session.blog, session.id, domain::session_expiry(now)).await?;
    }
    Ok(Some(ActiveSession { session, extended }))
}

pub async fn log_out(pool: &PgPool, blog: BlogId, session_id: Uuid) -> sqlx::Result<()> {
    store::delete_session(pool, blog, session_id).await
}

pub async fn log_out_everywhere(pool: &PgPool, blog: BlogId) -> sqlx::Result<()> {
    store::delete_all_sessions(pool, blog).await
}

pub async fn another_blog_owner_session(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
) -> anyhow::Result<String> {
    let unused_password = hex::encode(rand::random::<[u8; 16]>());
    let blog = create_blog(pool, clock, profile, &unused_password).await?;
    let owner = store::owner_of_blog(pool, blog)
        .await?
        .context("방금 만든 블로그의 주인")?;
    Ok(start_session(pool, clock, blog, owner.id).await?)
}
