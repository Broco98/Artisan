use askama::Template;
use chrono::{DateTime, Datelike, FixedOffset, NaiveDate, NaiveTime};

use crate::{
    clock::BLOG_TIME_ZONE,
    config::WebAddress,
    content::{html::Section, ir::HeadingLevel},
    reading::domain::{BlogInfo, DAYS_IN_WEEK, PostCard, RecordWeek, WritingRecordYear},
};

pub const PUBLIC_CSS: &str = include_str!("../../../static/public.css");
pub const PUBLIC_JS: &str = include_str!("../../../assets/public.js");
pub const FONT_STYLESHEET: &str = "/fonts/pretendard-1.3.9/pretendardvariable-dynamic-subset.css";
pub const ARTISAN_REPOSITORY: &str = "https://github.com/Broco98/Artisan";

const FNV1A_OFFSET_BASIS: u64 = 0xcbf2_9ce4_8422_2325;
const FNV1A_PRIME: u64 = 0x0100_0000_01b3;

const fn content_hash(text: &str) -> u64 {
    let bytes = text.as_bytes();
    let mut hash = FNV1A_OFFSET_BASIS;
    let mut i = 0;
    while i < bytes.len() {
        hash ^= bytes[i] as u64;
        hash = hash.wrapping_mul(FNV1A_PRIME);
        i += 1;
    }
    hash
}

const PUBLIC_CSS_HASH: u64 = content_hash(PUBLIC_CSS);
const PUBLIC_JS_HASH: u64 = content_hash(PUBLIC_JS);

pub fn stylesheet_href() -> String {
    format!("/assets/public.css?v={PUBLIC_CSS_HASH:016x}")
}

pub fn script_href() -> String {
    format!("/assets/public.js?v={PUBLIC_JS_HASH:016x}")
}

pub struct LinkPreview {
    pub address: String,
    pub title: String,
    pub description: String,
    pub image: Option<String>,
    pub published_on: Option<NaiveDate>,
}

pub struct Frame {
    pub blog_name: String,
    pub blog_picture: Option<String>,
    pub feed_address: String,
    pub link_preview: Option<LinkPreview>,
    pub at_home: bool,
    pub at_all_posts: bool,
    pub total_posts: i64,
    pub categories: Vec<CategoryNavItem>,
}

impl Frame {
    pub fn blog_initial(&self) -> String {
        self.blog_name
            .chars()
            .take(1)
            .flat_map(char::to_uppercase)
            .collect()
    }
}

pub struct CategoryNavItem {
    pub number: i64,
    pub name: String,
    pub post_count: i64,
    pub current: bool,
    pub holds_current_post: bool,
    pub open: bool,
    pub children: Vec<CategoryNavItem>,
}

pub struct RecentPost {
    pub number: i64,
    pub title: String,
    pub published_on: NaiveDate,
    pub published_on_text: String,
}

#[derive(Template)]
#[template(path = "home.html")]
pub struct HomePage<'a> {
    pub frame: Frame,
    pub blog_description: &'a str,
    pub github_url: Option<&'a WebAddress>,
    pub threads_url: Option<&'a WebAddress>,
    pub sections: HomeSections,
}

#[derive(Template)]
#[template(path = "home_sections_page.html")]
pub struct HomeSectionsPage {
    pub sections: HomeSections,
}

pub struct HomeSections {
    pub total_posts: i64,
    pub blog_info: Vec<BlogInfoItem>,
    pub writing_record: WritingRecordView,
    pub recent_posts: Vec<HomePost>,
}

impl HomeSections {
    pub fn has_more_posts(&self) -> bool {
        usize::try_from(self.total_posts).is_ok_and(|total| total > self.recent_posts.len())
    }
}

pub struct HomePost {
    pub number: i64,
    pub title: String,
    pub category_name: String,
    pub published_on: NaiveDate,
    pub published_on_text: String,
}

pub struct BlogInfoItem {
    pub name: &'static str,
    pub value: String,
}

pub fn blog_info_items(info: &BlogInfo, today: NaiveDate) -> Vec<BlogInfoItem> {
    let item = |name, value| BlogInfoItem { name, value };
    vec![
        item("발행한 글", format!("{}편", info.public_posts)),
        item("글 쓴 날 (1년)", format!("{}일", info.writing_days)),
        item("다 읽는 데", reading_time(info.reading_minutes)),
        item(
            "첫 글",
            info.first_published_on
                .map_or_else(|| "—".to_owned(), |date| list_date(date, today)),
        ),
        item(
            "최장 연속 발행",
            format!("{}주", info.longest_consecutive_publishing_weeks),
        ),
        item(
            "지금 연속 발행",
            format!("{}주", info.current_consecutive_publishing_weeks),
        ),
    ]
}

pub fn reading_time(minutes: u32) -> String {
    match (minutes / 60, minutes % 60) {
        (0, minutes) => format!("{minutes}분"),
        (hours, 0) => format!("{hours}시간"),
        (hours, minutes) => format!("{hours}시간 {minutes}분"),
    }
}

pub struct WritingRecordView {
    pub weeks: Vec<WeekBar>,
    pub most_in_a_week: usize,
    pub total_posts: usize,
    pub months: Vec<MonthLabel>,
    pub cells: Vec<RecordCell>,
    pub writing_days: usize,
    pub published_posts: usize,
}

pub struct WeekBar {
    pub published: Bar,
    pub total: Bar,
}

pub struct Bar {
    pub height_percent: String,
    pub title: String,
}

impl Bar {
    fn new(value: usize, highest: usize, title: String) -> Self {
        let share = value as f64 / highest.max(1) as f64;
        Self {
            height_percent: format!("{:.1}", share * 100.0),
            title,
        }
    }
}

pub struct MonthLabel {
    pub column: usize,
    pub name: String,
}

pub struct RecordCell {
    pub level: u8,
    pub title: String,
}

const MONTH_LABEL_MIN_COLUMNS: usize = 3;

impl WritingRecordView {
    pub fn new(record: &WritingRecordYear, today: NaiveDate) -> Self {
        let weeks = record.days.len().div_ceil(DAYS_IN_WEEK);
        let mut months: Vec<MonthLabel> = Vec::new();
        let mut month_shown = None;
        for (index, week) in record.days.chunks(DAYS_IN_WEEK).enumerate() {
            let column = index + 1;
            let month = week[0].date.month();
            if month_shown == Some(month) {
                continue;
            }
            month_shown = Some(month);
            if weeks + 1 - column < MONTH_LABEL_MIN_COLUMNS {
                continue;
            }
            if months
                .last()
                .is_some_and(|m| column - m.column < MONTH_LABEL_MIN_COLUMNS)
            {
                months.pop();
            }
            months.push(MonthLabel {
                column,
                name: format!("{month}월"),
            });
        }
        let cells = record
            .days
            .iter()
            .map(|day| {
                let what = if day.published_posts > 0 {
                    format!("글을 쓰고 {}편 발행", day.published_posts)
                } else if day.amount.is_some() {
                    "글을 썼어요".to_owned()
                } else {
                    "기록 없음".to_owned()
                };
                RecordCell {
                    level: day.level(),
                    title: format!("{} · {what}", list_date(day.date, today)),
                }
            })
            .collect();
        let most_in_a_week = highest(&record.weeks, |week| week.published_posts);
        let total_posts = highest(&record.weeks, |week| week.total_posts);
        let weeks = record
            .weeks
            .iter()
            .map(|week| WeekBar {
                published: Bar::new(
                    week.published_posts,
                    most_in_a_week,
                    format!(
                        "{}부터 한 주 · {}편 발행",
                        list_date(week.first_day, today),
                        week.published_posts
                    ),
                ),
                total: Bar::new(
                    week.total_posts,
                    total_posts,
                    format!(
                        "{}까지 · 모두 {}편",
                        list_date(week.last_day, today),
                        week.total_posts
                    ),
                ),
            })
            .collect();
        Self {
            weeks,
            most_in_a_week,
            total_posts,
            months,
            cells,
            writing_days: record.writing_days,
            published_posts: record.published_posts,
        }
    }
}

fn highest(weeks: &[RecordWeek], count: impl Fn(&RecordWeek) -> usize) -> usize {
    weeks.iter().map(count).max().unwrap_or(0)
}

pub struct PostItem {
    pub number: i64,
    pub title: String,
    pub excerpt: String,
    pub category_name: String,
    pub published_on: NaiveDate,
    pub published_on_text: String,
    pub cover_image_url: Option<String>,
}

impl PostItem {
    pub fn new(card: PostCard, today: NaiveDate) -> Self {
        Self {
            number: card.number,
            title: post_title(&card.title).to_owned(),
            excerpt: card.excerpt,
            category_name: card.category_name,
            published_on: card.published_on,
            published_on_text: list_date(card.published_on, today),
            cover_image_url: card.cover,
        }
    }
}

pub struct ListLink {
    pub name: String,
    pub href: String,
}

pub struct CategoryChoice {
    pub name: String,
    pub post_count: i64,
    pub href: String,
    pub current: bool,
}

pub struct SearchBox {
    pub action: &'static str,
    pub text: String,
    pub max_chars: usize,
    pub clear_href: Option<String>,
}

pub struct PostListView {
    pub name: String,
    pub search_box: Option<SearchBox>,
    pub above: Option<ListLink>,
    pub choices: Vec<CategoryChoice>,
    pub posts: Vec<PostItem>,
    pub shows_category: bool,
    pub as_cards: bool,
    pub oldest_first: bool,
    pub total: i64,
    pub first_page: u32,
    pub last_page: u32,
    pub more_href: Option<String>,
    pub show_end: bool,
    pub sort_href: String,
    pub list_href: String,
    pub cards_href: String,
}

impl PostListView {
    pub fn view_name(&self) -> &'static str {
        if self.as_cards { "card" } else { "list" }
    }

    pub fn searched_text(&self) -> Option<&str> {
        self.search_box
            .as_ref()
            .filter(|search| search.clear_href.is_some())
            .map(|search| search.text.as_str())
    }

    pub fn sort_name(&self) -> &'static str {
        if self.oldest_first { "old" } else { "new" }
    }
}

#[derive(Template)]
#[template(path = "posts.html")]
pub struct PostListPage {
    pub frame: Frame,
    pub list: PostListView,
}

#[derive(Template)]
#[template(path = "post.html")]
pub struct PostPage<'a> {
    pub cover: Option<&'a str>,
    pub frame: Frame,
    pub title: &'a str,
    pub category_path: Vec<CategoryLink>,
    pub published_on: NaiveDate,
    pub published_on_text: String,
    pub reading_time: String,
    pub republished: Option<DateText>,
    pub safe_body_html: &'a str,
    pub contents: Option<Contents>,
    pub link_to_copy: Option<String>,
    pub other_posts: Option<OtherPosts>,
    pub previous: Option<PostLink>,
    pub next: Option<PostLink>,
}

const MOST_SHORT_TITLE_CHARS: usize = 40;

impl PostPage<'_> {
    pub fn has_long_title(&self) -> bool {
        self.title.chars().count() > MOST_SHORT_TITLE_CHARS
    }
}

pub struct CategoryLink {
    pub number: i64,
    pub name: String,
}

pub struct DateText {
    pub date: NaiveDate,
    pub text: String,
}

pub struct Contents {
    pub sections: Vec<ContentsItem>,
    pub folded: Vec<ContentsItem>,
}

#[derive(Clone)]
pub struct ContentsItem {
    pub id: String,
    pub title: String,
    pub indented: bool,
}

const LEAST_SECTIONS: usize = 2;
const MOST_FOLDED_SECTIONS: usize = 12;

impl Contents {
    pub fn new(sections: &[Section]) -> Option<Self> {
        if sections.len() < LEAST_SECTIONS {
            return None;
        }
        let first_top = sections
            .iter()
            .position(|section| section.level == HeadingLevel::One)
            .unwrap_or(sections.len());
        let items: Vec<ContentsItem> = sections
            .iter()
            .enumerate()
            .map(|(index, section)| ContentsItem {
                id: section.id.clone(),
                title: section.title.clone(),
                indented: section.level != HeadingLevel::One && index > first_top,
            })
            .collect();
        let tops: Vec<ContentsItem> = sections
            .iter()
            .zip(&items)
            .filter(|(section, _)| section.level == HeadingLevel::One)
            .map(|(_, item)| item.clone())
            .collect();
        let folded = if items.len() > MOST_FOLDED_SECTIONS && tops.len() >= LEAST_SECTIONS {
            tops
        } else {
            items.clone()
        };
        Some(Self {
            sections: items,
            folded,
        })
    }
}

pub struct PostLink {
    pub number: i64,
    pub title: String,
    pub published_on: NaiveDate,
    pub published_on_text: String,
}

pub struct OtherPosts {
    pub category: CategoryLink,
    pub posts: Vec<PostLink>,
    pub all_count: Option<i64>,
}

#[derive(Template)]
#[template(path = "not_found.html")]
pub struct NotFoundPage {
    pub frame: Frame,
    pub recent_posts: Vec<RecentPost>,
}

#[derive(Template)]
#[template(path = "server_error.html")]
pub struct ServerErrorPage;

#[derive(Template)]
#[template(path = "rss.xml")]
pub struct Feed {
    pub blog_name: String,
    pub blog_description: String,
    pub home_address: String,
    pub feed_address: String,
    pub posts: Vec<FeedPost>,
}

pub struct FeedPost {
    pub address: String,
    pub title: String,
    pub excerpt: String,
    pub category_name: String,
    pub image: Option<String>,
    pub published_at: String,
}

pub fn feed_date(date: NaiveDate) -> String {
    let midnight = date.and_time(NaiveTime::MIN);
    DateTime::<FixedOffset>::from_naive_utc_and_offset(midnight - BLOG_TIME_ZONE, BLOG_TIME_ZONE)
        .to_rfc2822()
}

pub fn xml_text(text: &str) -> String {
    let allowed = |c: &char| {
        matches!(c, '\t' | '\n' | '\r') || (*c >= ' ' && !matches!(c, '\u{fffe}' | '\u{ffff}'))
    };
    text.chars().filter(allowed).collect()
}

#[derive(Template)]
#[template(path = "sitemap.xml")]
pub struct Sitemap {
    pub pages: Vec<SitemapPage>,
}

pub struct SitemapPage {
    pub address: String,
    pub changed_on: Option<NaiveDate>,
}

pub fn korean_date(date: NaiveDate) -> String {
    format!("{}년 {}월 {}일", date.year(), date.month(), date.day())
}

pub fn list_date(date: NaiveDate, today: NaiveDate) -> String {
    if date.year() == today.year() {
        format!("{}월 {}일", date.month(), date.day())
    } else {
        korean_date(date)
    }
}

pub fn post_title(title: &str) -> &str {
    if title.trim().is_empty() {
        "제목 없음"
    } else {
        title
    }
}
