use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::{self, Category, CategoryNode, CategoryRefusal},
    store,
};
use crate::{
    blog_id::BlogId,
    clock::Clock,
    posts::{self, CategoryRelease},
};

#[derive(Debug, thiserror::Error)]
pub enum CategoryError {
    #[error("받지 않는다: {0:?}")]
    Refused(CategoryRefusal),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

impl From<CategoryRefusal> for CategoryError {
    fn from(refusal: CategoryRefusal) -> Self {
        Self::Refused(refusal)
    }
}

pub async fn tree(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<CategoryNode>> {
    let categories = store::list(pool, blog).await?;
    Ok(domain::forest(categories))
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    name: &str,
    parent_id: Option<Uuid>,
) -> Result<Category, CategoryError> {
    let name = domain::valid_name(name)?;
    let mut tx = pool.begin().await?;
    store::lock_tree(&mut *tx, blog).await?;
    if let Some(parent) = parent_id {
        let all = store::list(&mut *tx, blog).await?;
        let parent_depth = domain::depth(&all, parent).ok_or(CategoryRefusal::NotFound)?;
        domain::may_add_under(parent_depth)?;
    }
    let created = store::insert(&mut *tx, blog, name, parent_id, clock.now())
        .await
        .map_err(name_taken)?;
    tx.commit().await?;
    Ok(created)
}

fn name_taken(error: sqlx::Error) -> CategoryError {
    if store::is_name_taken(&error) {
        CategoryRefusal::NameTaken.into()
    } else {
        error.into()
    }
}

pub async fn rename(
    pool: &PgPool,
    blog: BlogId,
    id: Uuid,
    name: &str,
) -> Result<Category, CategoryError> {
    let name = domain::valid_name(name)?;
    store::rename(pool, blog, id, name)
        .await
        .map_err(name_taken)?
        .ok_or(CategoryRefusal::NotFound.into())
}

pub async fn delete(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<(), CategoryError> {
    let mut tx = pool.begin().await?;
    store::lock_tree(&mut *tx, blog).await?;
    let _locked_against_new_children_and_posts = store::lock_for_delete(&mut *tx, blog, id)
        .await?
        .ok_or(CategoryRefusal::NotFound)?;
    if store::has_children(&mut *tx, blog, id).await? {
        return Err(CategoryRefusal::HasChildren.into());
    }
    if let CategoryRelease::PublicPostsUseIt = posts::release_category(&mut tx, blog, id).await? {
        return Err(CategoryRefusal::PublicPostsUseIt.into());
    }
    store::delete(&mut *tx, blog, id).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn move_category(
    pool: &PgPool,
    blog: BlogId,
    id: Uuid,
    parent: Option<Uuid>,
    position: usize,
) -> Result<(), CategoryError> {
    let mut tx = pool.begin().await?;
    store::lock_tree(&mut *tx, blog).await?;
    let all = store::list(&mut *tx, blog).await?;
    for change in domain::move_category(&all, id, parent, position)? {
        store::order(&mut *tx, blog, change.parent_id, &change.ids)
            .await
            .map_err(name_taken)?;
    }
    tx.commit().await?;
    Ok(())
}

pub async fn owner_tree(pool: &PgPool, blog: BlogId) -> sqlx::Result<domain::OwnerTree> {
    let nodes = tree(pool, blog).await?;
    let counts = store::counts(pool, blog).await?;
    Ok(domain::owner_tree(nodes, counts))
}
