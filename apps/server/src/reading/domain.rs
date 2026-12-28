use std::collections::{BTreeSet, HashMap};

use chrono::{DateTime, Datelike, Days, NaiveDate, Utc};
use serde_json::Value;
use uuid::Uuid;

use crate::{
    categories::CategoryNode,
    clock::BLOG_TIME_ZONE,
    content::{
        self, ContentError,
        html::RenderedBody,
        ir::{self, Block},
    },
};

pub const PAGE_SIZE: u32 = 20;
pub const MAX_LOADED_PAGES: u32 = 20;
pub const RECENT_POSTS: i64 = 3;
pub const HOME_POSTS: i64 = 5;
pub const OTHER_POSTS_IN_CATEGORY: i64 = 4;

pub struct PublishedSummary {
    pub number: i64,
    pub title: String,
    pub published_on: NaiveDate,
}

pub struct LastPublication {
    pub number: i64,
    pub published_at: DateTime<Utc>,
}

impl LastPublication {
    pub fn date(&self) -> NaiveDate {
        blog_date(self.published_at)
    }
}

pub struct PublishedCard {
    pub cover: Option<String>,
    pub number: i64,
    pub title: String,
    pub body: Value,
    pub published_on: NaiveDate,
    pub category_name: String,
}

pub struct PublishedVersion {
    pub cover: Option<String>,
    pub title: String,
    pub body: Value,
    pub published_on: NaiveDate,
    pub published_at: DateTime<Utc>,
    pub category_id: Option<Uuid>,
}

pub struct Draft {
    pub cover: Option<String>,
    pub title: String,
    pub body: Value,
    pub category_id: Option<Uuid>,
}

pub struct Publication {
    pub number: Option<i64>,
    pub published_on: Option<NaiveDate>,
    pub public_category_id: Option<Uuid>,
}

impl Draft {
    pub fn published_now(self, before: &Publication, now: DateTime<Utc>) -> PublishedVersion {
        PublishedVersion {
            cover: self.cover,
            title: self.title,
            body: self.body,
            published_on: before.published_on.unwrap_or_else(|| blog_date(now)),
            published_at: now,
            category_id: self.category_id,
        }
    }
}

fn blog_date(at: DateTime<Utc>) -> NaiveDate {
    at.with_timezone(&BLOG_TIME_ZONE).date_naive()
}

pub struct PublishedBody {
    pub published_on: NaiveDate,
    pub body: Value,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Order {
    Newest,
    Oldest,
}

impl Order {
    pub fn newest_first(self) -> bool {
        self == Self::Newest
    }
}

pub struct PageRange {
    pub first: u32,
    pub last: u32,
}

impl PageRange {
    pub fn new(first: u32, loaded: Option<u32>) -> Self {
        let first = first.max(1);
        let last = loaded
            .unwrap_or(first)
            .clamp(first, first.saturating_add(MAX_LOADED_PAGES - 1));
        Self { first, last }
    }

    fn shown_posts(&self) -> i64 {
        i64::from(self.last - self.first + 1) * i64::from(PAGE_SIZE)
    }

    pub fn limit_and_offset(&self) -> (i64, i64) {
        let offset = i64::from(self.first - 1) * i64::from(PAGE_SIZE);
        (self.shown_posts() + 1, offset)
    }
}

pub struct SearchResults {
    pub page: PostCardPage,
    pub total: i64,
}

pub struct ReaderCategory {
    pub id: Uuid,
    pub number: i64,
    pub name: String,
    pub post_count: i64,
    pub children: Vec<ReaderCategory>,
}

pub fn reader_categories(
    tree: Vec<CategoryNode>,
    public_counts: &HashMap<Uuid, i64>,
) -> Vec<ReaderCategory> {
    tree.into_iter()
        .filter_map(|node| reader_category(node, public_counts))
        .collect()
}

fn reader_category(node: CategoryNode, counts: &HashMap<Uuid, i64>) -> Option<ReaderCategory> {
    let children: Vec<ReaderCategory> = node
        .children
        .into_iter()
        .filter_map(|child| reader_category(child, counts))
        .collect();
    let own = counts.get(&node.category.id).copied().unwrap_or(0);
    let post_count = own + children.iter().map(|c| c.post_count).sum::<i64>();
    (post_count > 0).then_some(ReaderCategory {
        id: node.category.id,
        number: node.category.number,
        name: node.category.name,
        post_count,
        children,
    })
}

pub fn total_posts(categories: &[ReaderCategory]) -> i64 {
    categories.iter().map(|c| c.post_count).sum()
}

pub fn every_category(categories: &[ReaderCategory]) -> Vec<&ReaderCategory> {
    categories
        .iter()
        .flat_map(|c| std::iter::once(c).chain(every_category(&c.children)))
        .collect()
}

pub fn find_category(categories: &[ReaderCategory], number: i64) -> Option<&ReaderCategory> {
    categories.iter().find_map(|c| {
        if c.number == number {
            Some(c)
        } else {
            find_category(&c.children, number)
        }
    })
}

pub fn find_category_by_id(categories: &[ReaderCategory], id: Uuid) -> Option<&ReaderCategory> {
    categories.iter().find_map(|c| {
        if c.id == id {
            Some(c)
        } else {
            find_category_by_id(&c.children, id)
        }
    })
}

pub fn count_as_public(
    public_counts: &mut HashMap<Uuid, i64>,
    now_in: Option<Uuid>,
    moving_to: Option<Uuid>,
) {
    if let Some(count) = now_in.and_then(|id| public_counts.get_mut(&id)) {
        *count -= 1;
    }
    if let Some(id) = moving_to {
        *public_counts.entry(id).or_default() += 1;
    }
}

pub fn category_path(categories: &[ReaderCategory], number: i64) -> Vec<&ReaderCategory> {
    for category in categories {
        if category.number == number {
            return vec![category];
        }
        let mut path = category_path(&category.children, number);
        if !path.is_empty() {
            path.insert(0, category);
            return path;
        }
    }
    Vec::new()
}

pub struct PostCard {
    pub number: i64,
    pub title: String,
    pub excerpt: String,
    pub category_name: String,
    pub published_on: NaiveDate,
    pub cover: Option<String>,
}

pub struct PostCardPage {
    pub cards: Vec<PostCard>,
    pub has_more: bool,
}

#[derive(Debug, thiserror::Error)]
#[error("글 {number}의 발행본: {error}")]
pub struct UnreadablePublishedBody {
    pub number: i64,
    pub error: ContentError,
}

pub fn post_card(card: PublishedCard) -> Result<PostCard, UnreadablePublishedBody> {
    let document = content::parse(&card.body).map_err(|error| UnreadablePublishedBody {
        number: card.number,
        error,
    })?;
    let (excerpt, _) = document.summary();
    Ok(PostCard {
        number: card.number,
        title: card.title,
        excerpt,
        category_name: card.category_name,
        published_on: card.published_on,
        cover: card.cover,
    })
}

pub fn card_page(
    mut cards: Vec<PublishedCard>,
    range: &PageRange,
) -> Result<PostCardPage, UnreadablePublishedBody> {
    let shown = usize::try_from(range.shown_posts()).unwrap_or(usize::MAX);
    let has_more = cards.len() > shown;
    cards.truncate(shown);
    let cards = cards.into_iter().map(post_card).collect::<Result<_, _>>()?;
    Ok(PostCardPage { cards, has_more })
}

pub struct PublishedPost {
    pub cover: Option<String>,
    pub number: i64,
    pub title: String,
    pub published_on: NaiveDate,
    pub last_published_on: NaiveDate,
    pub reading_minutes: u32,
    pub excerpt: String,
    pub body: RenderedBody,
}

pub fn published_post(
    number: i64,
    version: PublishedVersion,
    taken_ids: &[&str],
) -> Result<PublishedPost, UnreadablePublishedBody> {
    let document =
        content::parse(&version.body).map_err(|error| UnreadablePublishedBody { number, error })?;
    let (body, reading_minutes) = document.render(taken_ids);
    let (excerpt, _) = document.summary();
    Ok(PublishedPost {
        cover: version.cover,
        number,
        title: version.title,
        published_on: version.published_on,
        last_published_on: blog_date(version.published_at),
        reading_minutes,
        excerpt,
        body,
    })
}

pub struct PostEnd {
    pub other_posts: Vec<PublishedSummary>,
    pub previous: Option<PublishedSummary>,
    pub next: Option<PublishedSummary>,
}

const YEAR_DAYS: u64 = 365;
const WRITING_LEVEL_STARTS: [i64; 3] = [300, 1_500, 5_000];
const PUBLISHED_DAY_LEVEL: u8 = 1;
pub const DAYS_IN_WEEK: usize = 7;
const WEEK: Days = Days::new(7);

pub struct BlogInfo {
    pub public_posts: usize,
    pub writing_days: usize,
    pub reading_minutes: u32,
    pub first_published_on: Option<NaiveDate>,
    pub longest_consecutive_publishing_weeks: usize,
    pub current_consecutive_publishing_weeks: usize,
}

pub struct WritingRecordYear {
    pub days: Vec<RecordDay>,
    pub weeks: Vec<RecordWeek>,
    pub writing_days: usize,
    pub published_posts: usize,
}

pub struct RecordWeek {
    pub first_day: NaiveDate,
    pub last_day: NaiveDate,
    pub published_posts: usize,
    pub total_posts: usize,
}

pub struct RecordDay {
    pub date: NaiveDate,
    pub amount: Option<i64>,
    pub published_posts: usize,
}

impl RecordDay {
    pub fn level(&self) -> u8 {
        let written = self.amount.map_or(0, |amount| {
            let passed = WRITING_LEVEL_STARTS
                .iter()
                .filter(|&&start| amount >= start)
                .count();
            1 + u8::try_from(passed).unwrap_or(u8::MAX)
        });
        if self.published_posts > 0 {
            written.max(PUBLISHED_DAY_LEVEL)
        } else {
            written
        }
    }
}

pub struct PublicPost {
    published_on: NaiveDate,
    reading_minutes: u32,
}

#[derive(Debug, thiserror::Error)]
#[error("공개 글의 발행본: {0}")]
pub struct UnreadablePublicBody(ContentError);

pub fn public_post(body: &PublishedBody) -> Result<PublicPost, UnreadablePublicBody> {
    let blocks: Vec<Block> = content::from_prosemirror(&body.body).map_err(UnreadablePublicBody)?;
    Ok(PublicPost {
        published_on: body.published_on,
        reading_minutes: ir::reading_minutes(&blocks),
    })
}

pub struct RecordWindow {
    pub year_start: NaiveDate,
    pub first_drawn: NaiveDate,
}

pub fn record_window(today: NaiveDate) -> RecordWindow {
    let year_start = today - Days::new(YEAR_DAYS - 1);
    let first_drawn =
        year_start - Days::new(u64::from(year_start.weekday().num_days_from_sunday()));
    RecordWindow {
        year_start,
        first_drawn,
    }
}

pub fn blog_info_and_writing_record(
    posts: &[PublicPost],
    amounts: &HashMap<NaiveDate, i64>,
    today: NaiveDate,
) -> (BlogInfo, WritingRecordYear) {
    let RecordWindow {
        year_start,
        first_drawn,
    } = record_window(today);
    let in_year = |date: &NaiveDate| (year_start..=today).contains(date);
    let writing_days = amounts.keys().filter(|date| in_year(date)).count();
    let mut published_on_day: HashMap<NaiveDate, usize> = HashMap::new();
    for post in posts {
        *published_on_day.entry(post.published_on).or_default() += 1;
    }
    let days: Vec<RecordDay> = first_drawn
        .iter_days()
        .take_while(|date| *date <= today)
        .map(|date| RecordDay {
            date,
            amount: amounts.get(&date).copied(),
            published_posts: published_on_day.get(&date).copied().unwrap_or(0),
        })
        .collect();
    let posts_before = posts
        .iter()
        .filter(|p| p.published_on < first_drawn)
        .count();
    let weeks = record_weeks(&days, posts_before);
    let publishing_weeks: BTreeSet<NaiveDate> =
        posts.iter().map(|p| week_of(p.published_on)).collect();
    let info = BlogInfo {
        public_posts: posts.len(),
        writing_days,
        reading_minutes: posts.iter().map(|p| p.reading_minutes).sum(),
        first_published_on: posts.iter().map(|p| p.published_on).min(),
        longest_consecutive_publishing_weeks: longest_consecutive_publishing(&publishing_weeks),
        current_consecutive_publishing_weeks: current_consecutive_publishing(
            &publishing_weeks,
            today,
        ),
    };
    let record = WritingRecordYear {
        days,
        weeks,
        writing_days,
        published_posts: posts.iter().filter(|p| in_year(&p.published_on)).count(),
    };
    (info, record)
}

fn record_weeks(days: &[RecordDay], posts_before: usize) -> Vec<RecordWeek> {
    let mut total_posts = posts_before;
    days.chunks(DAYS_IN_WEEK)
        .map(|week| {
            let published_posts = week.iter().map(|day| day.published_posts).sum();
            total_posts += published_posts;
            RecordWeek {
                first_day: week[0].date,
                last_day: week[week.len() - 1].date,
                published_posts,
                total_posts,
            }
        })
        .collect()
}

fn week_of(date: NaiveDate) -> NaiveDate {
    date - Days::new(u64::from(date.weekday().num_days_from_monday()))
}

fn longest_consecutive_publishing(publishing_weeks: &BTreeSet<NaiveDate>) -> usize {
    let mut longest = 0;
    let mut run = 0;
    let mut previous: Option<NaiveDate> = None;
    for &week in publishing_weeks {
        run = if previous.is_some_and(|p| p + WEEK == week) {
            run + 1
        } else {
            1
        };
        longest = longest.max(run);
        previous = Some(week);
    }
    longest
}

fn current_consecutive_publishing(
    publishing_weeks: &BTreeSet<NaiveDate>,
    today: NaiveDate,
) -> usize {
    let this_week = week_of(today);
    let mut week = if publishing_weeks.contains(&this_week) {
        this_week
    } else {
        this_week - WEEK
    };
    let mut run = 0;
    while publishing_weeks.contains(&week) {
        run += 1;
        week = week - WEEK;
    }
    run
}
