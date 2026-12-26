use std::net::IpAddr;

use sqlx::{PgExecutor, PgPool};
use uuid::Uuid;

use super::{
    domain::{self, LoginAttempts, NewPassword, OwnerAccount, PasswordTooShort, Session},
    store::{self, NewSession},
};
use crate::{
    blog::{self, BlogProfile, ProfileRefusal},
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
    #[error("비밀번호는 {min}자 이상이어야 한다", min = domain::MIN_PASSWORD_CHARACTERS)]
    PasswordTooShort,
    #[error("비밀번호 설정 링크가 만료됐거나 이미 쓰였거나 새 링크로 바뀌었다")]
    SetupLinkInvalid,
    #[error("비밀번호 해시: {0}")]
    Password(String),
    #[error("블로그를 처음 만들 설정: {0}")]
    FirstProfile(#[from] ProfileRefusal),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

impl From<PasswordTooShort> for OwnerError {
    fn from(_: PasswordTooShort) -> Self {
        Self::PasswordTooShort
    }
}

async fn hash_password(password: NewPassword) -> Result<String, OwnerError> {
    tokio::task::spawn_blocking(move || {
        password
            .hash()
            .map_err(|e| OwnerError::Password(e.to_string()))
    })
    .await
    .map_err(|e| OwnerError::Password(e.to_string()))?
}

async fn password_matches(password: &str, owner: &OwnerAccount) -> Result<bool, OwnerError> {
    let Some(phc) = owner.password_hash.clone() else {
        return Ok(false);
    };
    let password = password.to_owned();
    tokio::task::spawn_blocking(move || domain::password_matches(&password, &phc))
        .await
        .map_err(|e| OwnerError::Password(e.to_string()))
}

pub async fn prepare_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    first_profile: BlogProfile,
) -> Result<BlogId, OwnerError> {
    if let Some(blog) = blog::first(pool).await? {
        return Ok(blog);
    }
    let (blog, _) = create_blog(pool, clock, &first_profile.tidied()?).await?;
    Ok(blog)
}

async fn create_blog(
    pool: &PgPool,
    clock: &dyn Clock,
    profile: &BlogProfile,
) -> Result<(BlogId, OwnerAccount), OwnerError> {
    let now = clock.now();
    let mut tx = pool.begin().await?;
    let blog = blog::insert(&mut *tx, profile, now).await?;
    let owner = store::insert_owner(&mut *tx, blog, now).await?;
    tx.commit().await?;
    Ok((blog, owner))
}

async fn owner_of(pool: &PgPool, blog: BlogId) -> Result<OwnerAccount, OwnerError> {
    store::owner_of_blog(pool, blog)
        .await?
        .ok_or(OwnerError::NoOwner)
}

pub async fn password_is_registered(pool: &PgPool, blog: BlogId) -> Result<bool, OwnerError> {
    Ok(owner_of(pool, blog).await?.password_hash.is_some())
}

pub async fn issue_password_setup(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
) -> Result<String, OwnerError> {
    let owner = owner_of(pool, blog).await?;
    let code = domain::new_secret();
    store::put_password_setup(
        pool,
        blog,
        owner.id,
        &domain::secret_hash(&code),
        domain::password_setup_expiry(clock.now()),
    )
    .await?;
    Ok(code)
}

pub async fn check_password_setup(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    code: &str,
) -> Result<(), OwnerError> {
    if store::password_setup_is_open(pool, blog, &domain::secret_hash(code), clock.now()).await? {
        Ok(())
    } else {
        Err(OwnerError::SetupLinkInvalid)
    }
}

pub async fn register_password(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    code: &str,
    password: &str,
) -> Result<String, OwnerError> {
    check_password_setup(pool, clock, blog, code).await?;
    let password_hash = hash_password(NewPassword::parse(password)?).await?;
    let mut tx = pool.begin().await?;
    if !store::use_password_setup(&mut *tx, blog, &domain::secret_hash(code), clock.now()).await? {
        return Err(OwnerError::SetupLinkInvalid);
    }
    store::set_password_hash(&mut *tx, blog, &password_hash).await?;
    store::delete_all_sessions(&mut *tx, blog).await?;
    let owner = store::owner_of_blog(&mut *tx, blog)
        .await?
        .ok_or(OwnerError::NoOwner)?;
    let token = start_session(&mut *tx, clock, blog, &owner).await?;
    tx.commit().await?;
    tracing::info!("링크로 비밀번호를 정했다. 다른 기기는 모두 로그아웃했다");
    Ok(token)
}

pub struct PasswordChange<'a> {
    pub current: &'a str,
    pub new: &'a str,
}

pub async fn change_password(
    pool: &PgPool,
    clock: &dyn Clock,
    attempts: &LoginAttempts,
    ip: IpAddr,
    blog: BlogId,
    this_session: Uuid,
    change: PasswordChange<'_>,
) -> Result<(), OwnerError> {
    let new_password = NewPassword::parse(change.new)?;
    let owner = verify_password(pool, clock, attempts, ip, blog, change.current).await?;
    let new_hash = hash_password(new_password).await?;
    let current_hash = owner.password_hash.ok_or(OwnerError::WrongPassword)?;
    let mut tx = pool.begin().await?;
    if !store::replace_password_hash(&mut *tx, blog, &current_hash, &new_hash).await? {
        return Err(OwnerError::WrongPassword);
    }
    store::delete_other_sessions(&mut *tx, blog, this_session).await?;
    tx.commit().await?;
    tracing::info!("비밀번호를 바꿨다. 다른 기기는 모두 로그아웃했다");
    Ok(())
}

async fn verify_password(
    pool: &PgPool,
    clock: &dyn Clock,
    attempts: &LoginAttempts,
    ip: IpAddr,
    blog: BlogId,
    password: &str,
) -> Result<OwnerAccount, OwnerError> {
    let attempt = attempts
        .begin(ip, clock.now())
        .map_err(|_| OwnerError::LoginBlocked)?;
    let owner = owner_of(pool, blog).await?;
    if !password_matches(password, &owner).await? {
        attempt.failed(clock.now());
        return Err(OwnerError::WrongPassword);
    }
    Ok(owner)
}

pub async fn log_in(
    pool: &PgPool,
    clock: &dyn Clock,
    attempts: &LoginAttempts,
    ip: IpAddr,
    blog: BlogId,
    password: &str,
) -> Result<String, OwnerError> {
    let owner = verify_password(pool, clock, attempts, ip, blog, password).await?;
    start_session(pool, clock, blog, &owner).await
}

async fn start_session(
    db: impl PgExecutor<'_>,
    clock: &dyn Clock,
    blog: BlogId,
    owner: &OwnerAccount,
) -> Result<String, OwnerError> {
    let token = domain::new_secret();
    let now = clock.now();
    let started = store::insert_session_while_password_is(
        db,
        blog,
        owner,
        NewSession {
            token_hash: &domain::secret_hash(&token),
            created_at: now,
            expires_at: domain::session_expiry(now),
        },
    )
    .await?;
    if started {
        Ok(token)
    } else {
        Err(OwnerError::WrongPassword)
    }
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
    let Some(session) = store::session_by_token(pool, &domain::secret_hash(token), now).await?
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
    let (blog, owner) = create_blog(pool, clock, profile).await?;
    Ok(start_session(pool, clock, blog, &owner).await?)
}
