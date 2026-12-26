use sqlx::PgPool;

use super::{
    domain::{BlogProfile, ProfileDraft, ProfileRefusal},
    store,
};
use crate::blog_id::BlogId;

#[derive(Debug, thiserror::Error)]
pub enum BlogError {
    #[error(transparent)]
    Refused(#[from] ProfileRefusal),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

pub async fn profile(pool: &PgPool, blog: BlogId) -> Result<BlogProfile, BlogError> {
    Ok(store::profile(pool, blog).await?)
}

pub async fn change_profile(
    pool: &PgPool,
    blog: BlogId,
    draft: ProfileDraft,
) -> Result<BlogProfile, BlogError> {
    let profile = BlogProfile::try_from(draft)?;
    store::set_profile(pool, blog, &profile).await?;
    Ok(profile)
}
