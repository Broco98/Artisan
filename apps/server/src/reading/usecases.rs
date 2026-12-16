use std::collections::HashMap;

use chrono::NaiveDate;
use sqlx::PgPool;

use super::{
    domain::{
        self, BlogInfo, HOME_CARDS, OTHER_POSTS_IN_CATEGORY, Order, PageRange, PostCard,
        PostCardPage, PostEnd, PublishedPost, PublishedSummary, RECENT_POSTS, ReaderCategory,
        UnreadablePublicBody, UnreadablePublishedBody, WritingRecordYear,
    },
    store,
};
use crate::{blog_id::BlogId, categories, writing_records};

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
    let counts: HashMap<_, _> = store::public_count_by_category(pool, blog)
        .await?
        .into_iter()
        .collect();
    Ok(domain::reader_categories(tree, &counts))
}

pub async fn all_posts(
    pool: &PgPool,
    blog: BlogId,
    categories: &[ReaderCategory],
    order: Order,
    range: &PageRange,
) -> Result<PostCardPage, ReadingError> {
    let (limit, offset) = range.limit_and_offset();
    let cards = store::published_cards(pool, blog, order.newest_first(), limit, offset).await?;
    Ok(domain::card_page(cards, categories, range)?)
}

pub async fn category_posts(
    pool: &PgPool,
    blog: BlogId,
    categories: &[ReaderCategory],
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
    Ok(domain::card_page(cards, categories, range)?)
}

pub async fn home_cards(
    pool: &PgPool,
    blog: BlogId,
    categories: &[ReaderCategory],
) -> Result<Vec<PostCard>, ReadingError> {
    let cards = store::published_cards(pool, blog, true, HOME_CARDS, 0).await?;
    Ok(cards
        .into_iter()
        .map(|card| domain::post_card(card, categories))
        .collect::<Result<_, _>>()?)
}

pub async fn recent_posts(pool: &PgPool, blog: BlogId) -> sqlx::Result<Vec<PublishedSummary>> {
    store::published_list(pool, blog, RECENT_POSTS, 0).await
}

pub async fn post(
    pool: &PgPool,
    blog: BlogId,
    number: i64,
    taken_ids: &[&str],
) -> Result<Option<PublishedPost>, ReadingError> {
    let Some(version) = store::published_by_number(pool, blog, number).await? else {
        return Ok(None);
    };
    Ok(Some(domain::published_post(number, version, taken_ids)?))
}

pub async fn post_end(
    pool: &PgPool,
    blog: BlogId,
    post: &PublishedPost,
    category: &ReaderCategory,
) -> sqlx::Result<PostEnd> {
    let other_posts = store::published_list_in_category_except(
        pool,
        blog,
        category.id,
        post.number,
        OTHER_POSTS_IN_CATEGORY,
    )
    .await?;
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
