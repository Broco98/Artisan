use std::sync::Arc;

use futures_util::TryStreamExt;
use sqlx::{PgConnection, PgPool};

use super::{
    domain::{
        self, Drawer, DrawerFile, DrawerFileSummary, FileBody, FileMatch, FilePath, FileRefusal,
        PathPrefix, SearchText,
    },
    store,
};
use crate::{blog_id::BlogId, clock::Clock};

#[derive(Debug, thiserror::Error)]
pub enum DrawerError {
    #[error("그 경로에 아무것도 없다")]
    NotFound,
    #[error("다른 기기가 먼저 고쳤다")]
    Conflict(Box<DrawerFile>),
    #[error("받지 않는다: {0:?}")]
    Refused(FileRefusal),
    #[error("본문에서 찾다가 멈췄다: {0}")]
    SearchStopped(#[from] tokio::task::JoinError),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

impl From<FileRefusal> for DrawerError {
    fn from(refusal: FileRefusal) -> Self {
        Self::Refused(refusal)
    }
}

pub async fn list(
    pool: &PgPool,
    blog: BlogId,
    drawer: Drawer,
    prefix: &PathPrefix,
) -> Result<Vec<DrawerFileSummary>, DrawerError> {
    Ok(store::list(pool, blog, drawer, prefix).await?)
}

pub async fn search(
    pool: &PgPool,
    blog: BlogId,
    drawer: Drawer,
    text: SearchText,
    prefix: &PathPrefix,
) -> Result<Vec<FileMatch>, DrawerError> {
    let text = Arc::new(text);
    let mut files = store::bodies(pool, blog, drawer, prefix);
    let mut found = Vec::new();
    while let Some(file) = files.try_next().await? {
        let text = Arc::clone(&text);
        found.extend(tokio::task::spawn_blocking(move || text.find_in(file)).await?);
    }
    Ok(found)
}

pub async fn get(
    pool: &PgPool,
    blog: BlogId,
    drawer: Drawer,
    path: &FilePath,
) -> Result<DrawerFile, DrawerError> {
    store::of_path(pool, blog, drawer, path)
        .await?
        .ok_or(DrawerError::NotFound)
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    drawer: Drawer,
    path: &FilePath,
    body: &FileBody,
) -> Result<DrawerFile, DrawerError> {
    loop {
        match store::insert(pool, blog, drawer, path, body, clock.now()).await {
            Err(e) if store::is_path_taken(&e) => {
                if let Some(current) = store::of_path(pool, blog, drawer, path).await? {
                    return Err(DrawerError::Conflict(Box::new(current)));
                }
            }
            inserted => return Ok(inserted?),
        }
    }
}

async fn lock_seen(
    conn: &mut PgConnection,
    blog: BlogId,
    drawer: Drawer,
    path: &FilePath,
    seen_version: i64,
) -> Result<(), DrawerError> {
    let current = store::lock(conn, blog, drawer, path)
        .await?
        .ok_or(DrawerError::NotFound)?;
    if domain::is_seen_version(&current, seen_version) {
        Ok(())
    } else {
        Err(DrawerError::Conflict(Box::new(current)))
    }
}

pub async fn update(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    drawer: Drawer,
    path: &FilePath,
    seen_version: i64,
    body: &FileBody,
) -> Result<DrawerFile, DrawerError> {
    let mut tx = pool.begin().await?;
    lock_seen(&mut tx, blog, drawer, path, seen_version).await?;
    let file = store::update(&mut *tx, blog, drawer, path, body, clock.now())
        .await?
        .ok_or(DrawerError::NotFound)?;
    tx.commit().await?;
    Ok(file)
}

pub async fn move_to(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    drawer: Drawer,
    path: &FilePath,
    seen_version: i64,
    to: &FilePath,
) -> Result<DrawerFile, DrawerError> {
    let mut tx = pool.begin().await?;
    lock_seen(&mut tx, blog, drawer, path, seen_version).await?;
    let file = store::move_to(&mut *tx, blog, drawer, path, to, clock.now())
        .await
        .map_err(|e| {
            if store::is_path_taken(&e) {
                FileRefusal::PathTaken.into()
            } else {
                DrawerError::from(e)
            }
        })?
        .ok_or(DrawerError::NotFound)?;
    tx.commit().await?;
    Ok(file)
}
