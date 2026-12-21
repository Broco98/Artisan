use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

use super::{
    domain::{self, Post, PostEdit, PostNumber, PostRefusal, PostSummary},
    store,
};
use crate::{
    blog,
    blog_id::BlogId,
    clock::Clock,
    content::{self, ContentError},
    images::{self, ImageUser, Storage},
    writing_records::{self, PostText, RecordError},
};

#[derive(Debug, thiserror::Error)]
pub enum PostError {
    #[error("글이 없다")]
    NotFound,
    #[error("다른 기기가 먼저 고쳤다")]
    Conflict(Box<Post>),
    #[error("받지 않는다: {0:?}")]
    Refused(PostRefusal),
    #[error("본문: {0}")]
    InvalidBody(ContentError),
    #[error("{0}")]
    Broken(String),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

impl From<PostRefusal> for PostError {
    fn from(refusal: PostRefusal) -> Self {
        Self::Refused(refusal)
    }
}

impl From<RecordError> for PostError {
    fn from(e: RecordError) -> Self {
        match e {
            RecordError::Storage(e) => Self::Storage(e),
            RecordError::AmountTooLarge(_) => Self::Broken(e.to_string()),
        }
    }
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    category: Option<Uuid>,
) -> Result<Post, PostError> {
    store::insert_draft(pool, blog, category, &domain::empty_body(), clock.now())
        .await
        .map_err(|e| {
            if store::is_unknown_category(&e) {
                PostError::NotFound
            } else {
                e.into()
            }
        })
}

pub async fn list(
    pool: &PgPool,
    blog: BlogId,
    filter: domain::ListFilter,
) -> Result<Vec<PostSummary>, PostError> {
    Ok(store::list(pool, blog, filter).await?)
}

pub async fn get(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<Post, PostError> {
    store::of_blog(pool, blog, id)
        .await?
        .ok_or(PostError::NotFound)
}

async fn lock_seen(
    conn: &mut PgConnection,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
) -> Result<Post, PostError> {
    let current = store::lock(conn, blog, id)
        .await?
        .ok_or(PostError::NotFound)?;
    if !domain::is_seen_version(&current, seen_version) {
        return Err(PostError::Conflict(Box::new(current)));
    }
    Ok(current)
}

pub async fn update(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
    edit: PostEdit,
) -> Result<Post, PostError> {
    let document = content::parse(&edit.body).map_err(PostError::InvalidBody)?;
    let mut tx = pool.begin().await?;
    lock_seen(&mut tx, blog, id, seen_version).await?;
    if let Some(file) = edit
        .cover
        .as_deref()
        .and_then(crate::image_file::ImageFile::from_url)
        && !images::has_file(&mut tx, blog, &file).await?
    {
        return Err(PostRefusal::InvalidCover.into());
    }
    let post = store::update(
        &mut *tx,
        blog,
        id,
        &edit,
        &document.search_text(),
        clock.now(),
    )
    .await
    .map_err(|e| {
        if store::is_unknown_category(&e) {
            PostError::NotFound
        } else {
            e.into()
        }
    })?
    .ok_or(PostError::NotFound)?;
    images::record_uses(
        &mut tx,
        blog,
        ImageUser::PostBody(id),
        &post_images(&document, edit.cover.as_deref())?,
    )
    .await?;
    tx.commit().await?;
    Ok(post)
}

pub async fn publish(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
) -> Result<Post, PostError> {
    let mut tx = pool.begin().await?;
    let post = lock_seen(&mut tx, blog, id, seen_version).await?;
    let publication = domain::publication(&post, clock.today())?;
    let number = match publication.number {
        PostNumber::Kept(number) => number,
        PostNumber::Next => blog::take_post_number(&mut *tx, blog).await?,
    };
    let document = content::parse(&post.body)
        .map_err(|e| PostError::Broken(format!("글 {id}의 본문: {e}")))?;
    if post.title.trim().is_empty()
        || (document.search_text().trim().is_empty() && document.images().is_empty())
    {
        return Err(PostRefusal::MissingContent.into());
    }
    let published_before = store::published_text(&mut *tx, blog, id).await?;
    let published_blocks_before = published_before
        .as_ref()
        .map(|before| content::from_prosemirror(&before.body))
        .transpose()
        .map_err(|e| PostError::Broken(format!("글 {id}의 발행본: {e}")))?;
    let post = store::publish(
        &mut *tx,
        blog,
        id,
        number,
        publication.published_on,
        clock.now(),
    )
    .await?;
    images::record_uses(
        &mut tx,
        blog,
        ImageUser::PostPublished(id),
        &post_images(&document, post.cover.as_deref())?,
    )
    .await?;
    writing_records::record_publish(
        &mut tx,
        clock,
        blog,
        published_before
            .as_ref()
            .zip(published_blocks_before.as_deref())
            .map(|(before, body)| PostText {
                title: &before.title,
                body,
            }),
        PostText {
            title: &post.title,
            body: document.blocks(),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(post)
}

pub async fn unpublish(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<Post, PostError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or(PostError::NotFound)?;
    domain::may_unpublish(&post)?;
    let post = store::unpublish(&mut *tx, blog, id).await?;
    tx.commit().await?;
    Ok(post)
}

pub async fn delete(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    id: Uuid,
) -> Result<(), PostError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or(PostError::NotFound)?;
    domain::may_delete(&post)?;
    let released = images::release_before_delete(
        &mut tx,
        blog,
        &[ImageUser::PostBody(id), ImageUser::PostPublished(id)],
    )
    .await?;
    store::delete(&mut *tx, blog, id).await?;
    tx.commit().await?;
    released.remove_files(pool, storage).await;
    Ok(())
}

pub enum CategoryRelease {
    Released,
    PublicPostsUseIt,
}

pub async fn release_category(
    conn: &mut PgConnection,
    blog: BlogId,
    category_id: Uuid,
) -> sqlx::Result<CategoryRelease> {
    if store::has_public_in_category(&mut *conn, blog, category_id).await? {
        return Ok(CategoryRelease::PublicPostsUseIt);
    }
    store::clear_category(&mut *conn, blog, category_id).await?;
    store::clear_private_published_category(&mut *conn, blog, category_id).await?;
    Ok(CategoryRelease::Released)
}

fn post_images(
    document: &content::Document,
    cover: Option<&str>,
) -> Result<Vec<crate::image_file::ImageFile>, PostError> {
    let mut files = document.images();
    if let Some(url) = cover
        && !matches!(
            url,
            "/covers/sea.svg" | "/covers/lake.svg" | "/covers/sunset.svg" | "/covers/forest.svg"
        )
    {
        let file = crate::image_file::ImageFile::from_url(url).ok_or(PostRefusal::InvalidCover)?;
        if !files.contains(&file) {
            files.push(file);
        }
    }
    Ok(files)
}

pub fn preview(body: &serde_json::Value) -> Result<(String, u32), PostError> {
    let document = content::parse(body).map_err(PostError::InvalidBody)?;
    let (rendered, minutes) = document.render(&content::FRAME_IDS);
    Ok((rendered.html, minutes))
}
