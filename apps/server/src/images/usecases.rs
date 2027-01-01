use std::collections::HashMap;

use sqlx::{PgConnection, PgPool};

use super::{
    domain::{self, Image, ImageRefusal, ImageUser},
    store::{self, Storage},
};
use crate::{
    blog_id::BlogId,
    clock::Clock,
    image_file::{ImageFile, ImageSize},
};

#[derive(Debug, thiserror::Error)]
pub enum ImageError {
    #[error("그림을 받지 않는다: {0:?}")]
    Refused(ImageRefusal),
    #[error("그림 {name}을 {doing}: {error}")]
    Files {
        name: String,
        doing: &'static str,
        error: std::io::Error,
    },
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

pub struct Uploaded {
    pub image: Image,
    pub file: ImageFile,
    pub created: bool,
}

pub async fn upload(
    pool: &PgPool,
    storage: &Storage,
    clock: &dyn Clock,
    blog: BlogId,
    bytes: &[u8],
) -> Result<Uploaded, ImageError> {
    let checked = domain::inspect(bytes).map_err(ImageError::Refused)?;
    let file = ImageFile::of(bytes, checked.format);
    let name = file.name();
    let mut tx = pool.begin().await?;
    store::lock_file_until_commit(&mut *tx, blog, &name).await?;
    storage
        .put(blog, &file, bytes)
        .await
        .map_err(|error| ImageError::Files {
            name: name.clone(),
            doing: "보관하지 못했다",
            error,
        })?;
    let stored = store::upload(
        &mut *tx,
        blog,
        &name,
        checked.width,
        checked.height,
        clock.now(),
    )
    .await?;
    tx.commit().await?;
    Ok(Uploaded {
        image: stored.image,
        file,
        created: stored.created,
    })
}

pub async fn has_file(
    conn: &mut PgConnection,
    blog: BlogId,
    file: &ImageFile,
) -> sqlx::Result<bool> {
    Ok(store::by_file_name(conn, blog, &file.name())
        .await?
        .is_some())
}

pub async fn sizes(
    conn: &mut PgConnection,
    blog: BlogId,
    files: &[ImageFile],
) -> sqlx::Result<HashMap<ImageFile, ImageSize>> {
    let names: Vec<String> = files.iter().map(ImageFile::name).collect();
    store::sizes(conn, blog, &names).await
}

pub async fn record_uses(
    conn: &mut PgConnection,
    blog: BlogId,
    user: ImageUser,
    files: &[ImageFile],
) -> sqlx::Result<()> {
    let names: Vec<String> = files.iter().map(ImageFile::name).collect();
    let newly_used = store::set_uses(&mut *conn, blog, user, &names).await?;
    if !user.is_published_copy_of_saved_body() {
        store::mark_saved(&mut *conn, blog, &newly_used).await?;
    }
    Ok(())
}

pub async fn release_before_delete(
    conn: &mut PgConnection,
    blog: BlogId,
    users: &[ImageUser],
) -> sqlx::Result<Released> {
    let mut used = Vec::new();
    for &user in users {
        used.extend(store::delete_uses(&mut *conn, blog, user).await?);
    }
    let names = store::delete_unused(&mut *conn, blog, &used).await?;
    Ok(Released {
        blog,
        files: names
            .iter()
            .filter_map(|name| ImageFile::parse(name))
            .collect(),
    })
}

#[must_use = "커밋한 뒤 remove_files로 파일을 지운다"]
pub struct Released {
    blog: BlogId,
    files: Vec<ImageFile>,
}

impl Released {
    pub async fn remove_files(self, pool: &PgPool, storage: &Storage) {
        for file in self.files {
            if let Err(e) = remove_file(pool, storage, self.blog, &file).await {
                tracing::warn!("그림 파일 {}을 지우지 못했다: {e}", file.name());
            }
        }
    }
}

async fn remove_file(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    file: &ImageFile,
) -> anyhow::Result<()> {
    let name = file.name();
    let mut tx = pool.begin().await?;
    store::lock_file_until_commit(&mut *tx, blog, &name).await?;
    if store::by_file_name(&mut *tx, blog, &name).await?.is_none() {
        storage.remove(blog, file).await?;
    }
    tx.commit().await?;
    Ok(())
}

pub struct Viewer {
    pub request_blog: BlogId,
    pub owner_blog: Option<BlogId>,
}

pub async fn open(
    pool: &PgPool,
    storage: &Storage,
    viewer: Viewer,
    file: &ImageFile,
) -> Result<Option<Vec<u8>>, ImageError> {
    let name = file.name();
    if let Some(owner_blog) = viewer.owner_blog
        && store::by_file_name(pool, owner_blog, &name)
            .await?
            .is_some()
    {
        return read(storage, owner_blog, file).await;
    }
    if store::is_shown_to_readers(pool, viewer.request_blog, &name).await? {
        return read(storage, viewer.request_blog, file).await;
    }
    Ok(None)
}

async fn read(
    storage: &Storage,
    blog: BlogId,
    file: &ImageFile,
) -> Result<Option<Vec<u8>>, ImageError> {
    storage
        .read(blog, file)
        .await
        .map_err(|error| ImageError::Files {
            name: file.name(),
            doing: "읽지 못했다",
            error,
        })
}
