use sqlx::PgPool;

use super::{
    domain::{BlogProfile, ProfileDraft, ProfileRefusal},
    store,
};
use crate::{
    blog_id::BlogId,
    images::{self, ImageUser},
};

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
    let mut tx = pool.begin().await?;
    if let Some(file) = &profile.picture
        && !images::has_file(&mut tx, blog, file).await?
    {
        return Err(ProfileRefusal::UnknownPicture.into());
    }
    store::set_profile(&mut *tx, blog, &profile).await?;
    images::record_uses(
        &mut tx,
        blog,
        ImageUser::BlogProfile,
        profile.picture.as_slice(),
    )
    .await?;
    tx.commit().await?;
    Ok(profile)
}
