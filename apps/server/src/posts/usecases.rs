use serde_json::Value;
use sqlx::{PgConnection, PgPool, PgTransaction};
use uuid::Uuid;

use super::{
    domain::{
        self, MarkdownEdit, MarkdownPost, Post, PostEdit, PostListPage, PostNumber, PostRefusal,
        TrashDeadline, TrashedPost,
    },
    store,
};
use crate::{
    blog,
    blog_id::BlogId,
    clock::Clock,
    content::{self, ContentError, Document, MarkdownBody, MarkdownError, ReadMarkdown},
    image_file::ImageFile,
    images::{self, ImageUser, Storage},
    writing_records::{self, PostText, RecordError},
};

#[derive(Debug, thiserror::Error)]
pub enum PostError {
    #[error("글이 없다")]
    NotFound,
    #[error("다른 기기가 먼저 고쳤다")]
    Conflict(Box<Post>),
    #[error("읽은 뒤에 다른 쪽이 고쳤다")]
    MarkdownConflict(Box<MarkdownPost>),
    #[error("받지 않는다: {0:?}")]
    Refused(PostRefusal),
    #[error("본문: {0}")]
    InvalidBody(ContentError),
    #[error(transparent)]
    InvalidMarkdown(#[from] MarkdownError),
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

fn unknown_category(error: sqlx::Error) -> PostError {
    if store::is_unknown_category(&error) {
        PostError::NotFound
    } else {
        error.into()
    }
}

pub async fn create(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    category: Option<Uuid>,
) -> Result<Post, PostError> {
    store::insert_draft(pool, blog, &PostEdit::empty_in(category), "", clock.now())
        .await
        .map_err(unknown_category)
}

pub async fn list(
    pool: &PgPool,
    blog: BlogId,
    filter: domain::ListFilter,
) -> Result<PostListPage, PostError> {
    Ok(store::list(pool, blog, filter).await?)
}

pub async fn get_by_number(pool: &PgPool, blog: BlogId, number: i64) -> Result<Post, PostError> {
    store::of_number(pool, blog, number)
        .await?
        .ok_or(PostError::NotFound)
}

pub async fn get(pool: &PgPool, blog: BlogId, id: Uuid) -> Result<Post, PostError> {
    store::of_blog(pool, blog, id)
        .await?
        .ok_or(PostError::NotFound)
}

pub async fn get_as_markdown(
    pool: &PgPool,
    blog: BlogId,
    id: Uuid,
) -> Result<MarkdownPost, PostError> {
    let post = get(pool, blog, id).await?;
    let mut conn = pool.acquire().await?;
    as_markdown(&mut conn, blog, post).await
}

async fn as_markdown(
    conn: &mut PgConnection,
    blog: BlogId,
    post: Post,
) -> Result<MarkdownPost, PostError> {
    let document = saved_document(&post)?;
    let category = match post.category_id {
        Some(category_id) => store::category_path(conn, blog, category_id).await?,
        None => None,
    };
    Ok(MarkdownPost {
        markdown: document.markdown(),
        category,
        post,
    })
}

fn saved_document(post: &Post) -> Result<Document, PostError> {
    stored_document(post.id, &post.body)
}

fn stored_document(id: Uuid, body: &Value) -> Result<Document, PostError> {
    content::parse(body).map_err(|e| PostError::Broken(format!("글 {id}의 본문: {e}")))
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
    let post = save(&mut tx, clock, blog, id, &edit, &document).await?;
    tx.commit().await?;
    Ok(post)
}

async fn save(
    conn: &mut PgConnection,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    edit: &PostEdit,
    document: &Document,
) -> Result<Post, PostError> {
    let cover = uploaded_cover(conn, blog, edit).await?;
    let post = store::update(
        &mut *conn,
        blog,
        id,
        edit,
        &document.search_text(),
        clock.now(),
    )
    .await
    .map_err(unknown_category)?
    .ok_or(PostError::NotFound)?;
    record_body_images(conn, blog, id, document, cover).await?;
    Ok(post)
}

async fn uploaded_cover(
    conn: &mut PgConnection,
    blog: BlogId,
    edit: &PostEdit,
) -> Result<Option<ImageFile>, PostError> {
    let cover = domain::uploaded_cover(edit.cover.as_deref())?;
    if let Some(file) = &cover
        && !images::has_file(conn, blog, file).await?
    {
        return Err(PostRefusal::InvalidCover.into());
    }
    Ok(cover)
}

async fn record_body_images(
    conn: &mut PgConnection,
    blog: BlogId,
    id: Uuid,
    document: &Document,
    cover: Option<ImageFile>,
) -> sqlx::Result<()> {
    images::record_uses(
        conn,
        blog,
        ImageUser::PostBody(id),
        &domain::post_images(document, cover),
    )
    .await
}

pub async fn create_from_markdown(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    edit: MarkdownEdit,
) -> Result<MarkdownPost, PostError> {
    let read = content::read_markdown(&edit.markdown)?;
    let mut tx = pool.begin().await?;
    let category_id = category_at(&mut tx, blog, edit.category.as_deref(), None).await?;
    let body = with_image_sizes(&mut tx, blog, read, None)
        .await?
        .to_new_body()?;
    let document = content::parse(&body).map_err(PostError::InvalidBody)?;
    let draft = PostEdit {
        title: edit.title,
        body,
        cover: edit.cover,
        category_id,
    };
    let cover = uploaded_cover(&mut tx, blog, &draft).await?;
    let post = store::insert_draft(&mut *tx, blog, &draft, &document.search_text(), clock.now())
        .await
        .map_err(unknown_category)?;
    record_body_images(&mut tx, blog, post.id, &document, cover).await?;
    let made = as_markdown(&mut tx, blog, post).await?;
    tx.commit().await?;
    Ok(made)
}

pub async fn update_from_markdown(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    seen_version: i64,
    edit: MarkdownEdit,
) -> Result<MarkdownPost, PostError> {
    let read = content::read_markdown(&edit.markdown)?;
    let mut tx = pool.begin().await?;
    let current = match lock_seen(&mut tx, blog, id, seen_version).await {
        Err(PostError::Conflict(current)) => {
            let current = as_markdown(&mut tx, blog, *current).await?;
            return Err(PostError::MarkdownConflict(Box::new(current)));
        }
        locked => locked?,
    };
    let category = edit.category.as_deref();
    let category_id = category_at(&mut tx, blog, category, current.category_id).await?;
    let current_document = saved_document(&current)?;
    let changed_body = with_image_sizes(&mut tx, blog, read, Some(&current_document))
        .await?
        .changes_to(&current_document, &current.body)?;
    let nothing_changed = changed_body.is_none()
        && edit.title == current.title
        && edit.cover == current.cover
        && category_id == current.category_id;
    if nothing_changed {
        return as_markdown(&mut tx, blog, current).await;
    }
    let edit = PostEdit {
        title: edit.title,
        body: changed_body.unwrap_or(current.body),
        cover: edit.cover,
        category_id,
    };
    let document = content::parse(&edit.body).map_err(PostError::InvalidBody)?;
    let post = save(&mut tx, clock, blog, id, &edit, &document).await?;
    let saved = as_markdown(&mut tx, blog, post).await?;
    tx.commit().await?;
    Ok(saved)
}

async fn category_at(
    conn: &mut PgConnection,
    blog: BlogId,
    path: Option<&str>,
    current: Option<Uuid>,
) -> Result<Option<Uuid>, PostError> {
    let Some(path) = path else {
        return Ok(None);
    };
    let found = store::categories_at_path(conn, blog, path).await?;
    Ok(Some(domain::category_at_path(&found, current, path)?))
}

async fn with_image_sizes(
    conn: &mut PgConnection,
    blog: BlogId,
    read: ReadMarkdown,
    current: Option<&Document>,
) -> Result<MarkdownBody, PostError> {
    let measured = images::sizes(conn, blog, &read.images()).await?;
    let already_in_post = current.map(Document::image_sizes).unwrap_or_default();
    let body = read.with_image_sizes(|file| {
        measured
            .get(file)
            .or_else(|| already_in_post.get(file))
            .copied()
    })?;
    Ok(body)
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
    let document = saved_document(&post)?;
    let publication = domain::publication(&post, &document, clock.today())?;
    let cover = domain::uploaded_cover(post.cover.as_deref())?;
    let number = match publication.number {
        PostNumber::Kept(number) => number,
        PostNumber::Next => blog::take_post_number(&mut *tx, blog).await?,
    };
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
        &domain::post_images(&document, cover),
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

pub async fn move_to_trash(
    pool: &PgPool,
    storage: &Storage,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
    deleted_by: &str,
) -> Result<(), PostError> {
    let mut tx = pool.begin().await?;
    let post = store::lock(&mut *tx, blog, id)
        .await?
        .ok_or(PostError::NotFound)?;
    domain::may_delete(&post)?;
    let now = clock.now();
    store::move_to_trash(&mut *tx, blog, id, deleted_by, now).await?;
    tx.commit().await?;
    purge_expired_or_leave_for_next_time(pool, storage, blog, TrashDeadline::at(now)).await;
    Ok(())
}

pub async fn trashed(
    pool: &PgPool,
    storage: &Storage,
    clock: &dyn Clock,
    blog: BlogId,
) -> Result<Vec<TrashedPost>, PostError> {
    let deadline = TrashDeadline::at(clock.now());
    purge_expired_or_leave_for_next_time(pool, storage, blog, deadline).await;
    Ok(store::trashed(pool, blog, deadline).await?)
}

pub async fn read_trashed(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
) -> Result<Document, PostError> {
    let body = store::trashed_body(pool, blog, id, TrashDeadline::at(clock.now()))
        .await?
        .ok_or(PostError::NotFound)?;
    stored_document(id, &body)
}

pub async fn restore(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
) -> Result<Post, PostError> {
    store::restore(pool, blog, id, TrashDeadline::at(clock.now()))
        .await?
        .ok_or(PostError::NotFound)
}

pub async fn purge_one(
    pool: &PgPool,
    storage: &Storage,
    clock: &dyn Clock,
    blog: BlogId,
    id: Uuid,
) -> Result<(), PostError> {
    let mut tx = pool.begin().await?;
    let id = store::lock_trashed(&mut *tx, blog, id, TrashDeadline::at(clock.now()))
        .await?
        .ok_or(PostError::NotFound)?;
    Ok(purge_locked(pool, storage, tx, blog, &[id]).await?)
}

pub async fn purge_all(pool: &PgPool, storage: &Storage, blog: BlogId) -> Result<(), PostError> {
    let mut tx = pool.begin().await?;
    let ids = store::lock_all_trashed(&mut *tx, blog).await?;
    Ok(purge_locked(pool, storage, tx, blog, &ids).await?)
}

async fn purge_expired_or_leave_for_next_time(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    deadline: TrashDeadline,
) {
    if let Err(e) = purge_expired(pool, storage, blog, deadline).await {
        tracing::warn!("휴지통에서 기한이 지난 글을 지우지 못했다: {e}");
    }
}

async fn purge_expired(
    pool: &PgPool,
    storage: &Storage,
    blog: BlogId,
    deadline: TrashDeadline,
) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    let ids = store::lock_expired(&mut *tx, blog, deadline).await?;
    purge_locked(pool, storage, tx, blog, &ids).await
}

async fn purge_locked(
    pool: &PgPool,
    storage: &Storage,
    mut tx: PgTransaction<'_>,
    blog: BlogId,
    ids: &[Uuid],
) -> sqlx::Result<()> {
    if ids.is_empty() {
        return Ok(());
    }
    let users: Vec<ImageUser> = ids
        .iter()
        .flat_map(|&id| [ImageUser::PostBody(id), ImageUser::PostPublished(id)])
        .collect();
    let released = images::release_before_delete(&mut tx, blog, &users).await?;
    store::delete_trashed(&mut *tx, blog, ids).await?;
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
