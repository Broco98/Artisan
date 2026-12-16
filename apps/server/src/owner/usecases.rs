mod password;

use std::net::IpAddr;

use anyhow::Context;
use chrono::TimeDelta;
use sha2::{Digest, Sha256};
use sqlx::PgPool;

use super::{domain::LoginAttempts, store};
use crate::{
    blog::{self, BlogProfile},
    blog_id::BlogId,
    clock::Clock,
    error::{ApiError, ErrorCode},
    web::Owner,
};

pub const LIFETIME: TimeDelta = TimeDelta::days(30);
const EXTEND_AT_MOST_EVERY: TimeDelta = TimeDelta::days(1);

pub async fn prepare_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
    owner_password: &str,
) -> Result<BlogId, ApiError> {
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
) -> Result<(), ApiError> {
    let owner = store::owner_of_blog(pool, blog)
        .await?
        .ok_or_else(|| ApiError::internal("블로그에 주인이 없다"))?;
    if password::matches(owner_password, &owner.password_hash).await? {
        return Ok(());
    }
    let password_hash = password::hash(owner_password).await?;
    let mut tx = pool.begin().await?;
    store::set_password_hash(&mut *tx, blog, &password_hash).await?;
    store::delete_all_sessions(&mut *tx, blog).await?;
    tx.commit().await?;
    tracing::info!("주인 비밀번호가 바뀌어 모든 기기를 로그아웃했다");
    Ok(())
}

pub async fn create_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
    owner_password: &str,
) -> Result<BlogId, ApiError> {
    let password_hash = password::hash(owner_password).await?;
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
) -> Result<String, ApiError> {
    let attempt = attempts.begin(ip, clock.now())?;
    let owner = store::owner_of_blog(pool, blog)
        .await?
        .ok_or_else(ApiError::unauthorized)?;
    if !password::matches(password, &owner.password_hash).await? {
        attempt.failed(clock.now());
        return Err(ApiError::new(
            ErrorCode::Unauthorized,
            "비밀번호가 맞지 않는다",
        ));
    }
    start_session(pool, clock, blog, owner.id).await
}

pub async fn start_session(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    owner_id: uuid::Uuid,
) -> Result<String, ApiError> {
    let token = hex::encode(rand::random::<[u8; 32]>());
    let now = clock.now();
    store::insert_session(
        pool,
        blog,
        owner_id,
        &token_hash(&token),
        now,
        now + LIFETIME,
    )
    .await?;
    Ok(token)
}

pub struct OwnerSession {
    pub owner: Owner,
    pub extended: bool,
}

pub async fn owner_of_session(
    pool: &PgPool,
    clock: &dyn Clock,
    token: &str,
) -> Result<Option<OwnerSession>, ApiError> {
    let now = clock.now();
    let Some(found) = store::owner_by_token(pool, &token_hash(token), now).await? else {
        return Ok(None);
    };
    let expires_at = now + LIFETIME;
    let extended = expires_at - found.expires_at >= EXTEND_AT_MOST_EVERY;
    if extended {
        let owner = &found.owner;
        store::extend_session(pool, owner.blog, owner.session_id, expires_at).await?;
    }
    Ok(Some(OwnerSession {
        owner: found.owner,
        extended,
    }))
}

pub async fn log_out(pool: &PgPool, owner: &Owner) -> Result<(), ApiError> {
    store::delete_session(pool, owner.blog, owner.session_id).await?;
    Ok(())
}

pub async fn log_out_everywhere(pool: &PgPool, owner: &Owner) -> Result<(), ApiError> {
    store::delete_all_sessions(pool, owner.blog).await?;
    Ok(())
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

fn token_hash(token: &str) -> Vec<u8> {
    Sha256::digest(token.as_bytes()).to_vec()
}
