use std::collections::HashMap;

use chrono::NaiveDate;
use sqlx::PgPool;
use uuid::Uuid;

use super::{
    domain::{
        self, BlogInfo, Draft, HOME_POSTS, LastPublication, OTHER_POSTS_IN_CATEGORY, Order,
        PageRange, PostCard, PostCardPage, PostEnd, PublishedCard, PublishedPost, PublishedSummary,
        PublishedVersion, RECENT_POSTS, ReaderCategory, SearchResults, UnreadablePublicBody,
        UnreadablePublishedBody, WritingRecordYear,
    },
    store,
};
use crate::{
    blog_id::BlogId,
    categories,
    clock::Clock,
    content::{self, SearchWords},
    writing_records,
};

#[derive(Debug, thiserror::Error)]
pub enum ReadingError {
    #[error(transparent)]
    PublishedBody(#[from] UnreadablePublishedBody),
    #[error(transparent)]
    PublicBody(#[from] UnreadablePublicBody),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

pub async fn categories(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<ReaderCategory>> {
    let tree = categories::tree(pool, blog).await?;
    let counts = public_counts(pool, blog).await?;
    Ok(domain::reader_categories(tree, &counts))
}

async fn public_counts(pool: &PgPool, blog: BlogId) -> sqlx::Result<HashMap<Uuid, i64>> {
    Ok(store::public_count_by_category(pool, blog)
        .await?
        .into_iter()
        .collect())
}

pub async fn all_posts(
    pool: &PgPool,
    blog: BlogId,
    order: Order,
    range: &PageRange,
) -> Result<PostCardPage, ReadingError> {
    let (limit, offset) = range.limit_and_offset();
    let cards = store::published_cards(pool, blog, order.newest_first(), limit, offset).await?;
    Ok(domain::card_page(cards, range)?)
}

pub async fn category_posts(
    pool: &PgPool,
    blog: BlogId,
    category: &ReaderCategory,
    order: Order,
    range: &PageRange,
) -> Result<PostCardPage, ReadingError> {
    let (limit, offset) = range.limit_and_offset();
    let cards = store::published_cards_in_category(
        pool,
        blog,
        category.id,
        order.newest_first(),
        limit,
        offset,
    )
    .await?;
    Ok(domain::card_page(cards, range)?)
}

pub async fn search_posts(
    pool: &PgPool,
    blog: BlogId,
    words: &SearchWords,
    order: Order,
    range: &PageRange,
) -> Result<SearchResults, ReadingError> {
    let (limit, offset) = range.limit_and_offset();
    let total = store::public_count_with_words(pool, blog, words.as_slice()).await?;
    let cards = store::published_cards_with_words(
        pool,
        blog,
        words.as_slice(),
        order.newest_first(),
        limit,
        offset,
    )
    .await?;
    Ok(SearchResults {
        page: domain::card_page(cards, range)?,
        total,
    })
}

pub async fn home_posts(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<PublishedCard>> {
    store::published_cards(pool, blog, true, HOME_POSTS, 0).await
}

pub async fn recent_posts(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<PublishedSummary>> {
    store::published_list(pool, blog, RECENT_POSTS, 0).await
}

pub async fn feed_posts(pool: &PgPool, blog: BlogId) -> Result<Vec<PostCard>, ReadingError> {
    let newest = PageRange::new(1, None);
    Ok(all_posts(pool, blog, Order::Newest, &newest).await?.cards)
}

pub async fn last_publications(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<LastPublication>> {
    store::last_publications(pool, blog).await
}

async fn post_end(
    pool: &PgPool,
    blog: BlogId,
    post: &PublishedPost,
    category: Option<&ReaderCategory>,
) -> sqlx::Result<PostEnd> {
    let other_posts = match category {
        Some(category) => {
            store::published_list_in_category_except(
                pool,
                blog,
                category.id,
                post.number,
                OTHER_POSTS_IN_CATEGORY,
            )
            .await?
        }
        None => Vec::new(),
    };
    let previous = store::published_just_before(pool, blog, post.published_on, post.number).await?;
    let next = store::published_just_after(pool, blog, post.published_on, post.number).await?;
    Ok(PostEnd {
        other_posts,
        previous,
        next,
    })
}

pub async fn blog_info_and_writing_record(
    pool: &PgPool,
    blog: BlogId,
    today: NaiveDate,
) -> Result<(BlogInfo, WritingRecordYear), ReadingError> {
    let posts = store::published_bodies(pool, blog)
        .await?
        .iter()
        .map(domain::public_post)
        .collect::<Result<Vec<_>, _>>()?;
    let window = domain::record_window(today);
    let amounts: HashMap<NaiveDate, i64> =
        writing_records::between(pool, blog, window.first_drawn, today)
            .await?
            .into_iter()
            .map(|day| (day.written_on, day.amount))
            .collect();
    Ok(domain::blog_info_and_writing_record(
        &posts, &amounts, today,
    ))
}

pub struct PostDetail {
    pub number: Option<i64>,
    pub post: PublishedPost,
    pub category_number: Option<i64>,
    pub categories: Vec<ReaderCategory>,
    pub end: PostEnd,
}

pub async fn post_detail(
    pool: &PgPool,
    blog: BlogId,
    number: i64,
) -> Result<Option<PostDetail>, ReadingError> {
    let Some(version) = store::published_by_number(pool, blog, number).await? else {
        return Ok(None);
    };
    let categories = categories(pool, blog).await?;
    let detail = detail(pool, blog, Some(number), version, categories).await?;
    Ok(detail.category_number.is_some().then_some(detail))
}

pub async fn draft_as_published(
    pool: &PgPool,
    clock: &dyn Clock,
    blog: BlogId,
    post_id: Uuid,
    draft: Draft,
) -> Result<Option<PostDetail>, ReadingError> {
    let Some(publication) = store::publication_of(pool, blog, post_id).await? else {
        return Ok(None);
    };
    let tree = categories::tree(pool, blog).await?;
    let mut counts = public_counts(pool, blog).await?;
    domain::count_as_public(
        &mut counts,
        publication.public_category_id,
        draft.category_id,
    );
    let categories = domain::reader_categories(tree, &counts);
    let version = draft.published_now(&publication, clock.now());
    Ok(Some(
        detail(pool, blog, publication.number, version, categories).await?,
    ))
}

const AFTER_EVERY_POST: i64 = i64::MAX;

async fn detail(
    pool: &PgPool,
    blog: BlogId,
    number: Option<i64>,
    version: PublishedVersion,
    categories: Vec<ReaderCategory>,
) -> Result<PostDetail, ReadingError> {
    let category = version
        .category_id
        .and_then(|id| domain::find_category_by_id(&categories, id));
    let place = number.unwrap_or(AFTER_EVERY_POST);
    let post = domain::published_post(place, version, &content::FRAME_IDS)?;
    let end = post_end(pool, blog, &post, category).await?;
    Ok(PostDetail {
        number,
        category_number: category.map(|category| category.number),
        post,
        categories,
        end,
    })
}
