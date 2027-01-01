use chrono::{DateTime, NaiveDate, TimeDelta, Utc};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::{
    content::{Document, SearchWords},
    image_file::ImageFile,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PostState {
    Draft,
    Public,
    Private,
}

#[derive(Debug)]
pub struct Post {
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub published_on: Option<NaiveDate>,
    pub has_changes: bool,
}

#[derive(Debug)]
pub struct MarkdownPost {
    pub post: Post,
    pub category: Option<CategoryPath>,
    pub markdown: String,
}

#[derive(Debug)]
pub struct CategoryPath {
    pub parent: Option<String>,
    pub name: String,
}

impl CategoryPath {
    pub fn joined(&self) -> String {
        match &self.parent {
            Some(parent) => format!("{parent}/{}", self.name),
            None => self.name.clone(),
        }
    }

    pub fn names(self) -> Vec<String> {
        self.parent.into_iter().chain([self.name]).collect()
    }
}

pub fn category_at_path(
    found: &[Uuid],
    current: Option<Uuid>,
    path: &str,
) -> Result<Uuid, PostRefusal> {
    if let Some(current) = current.filter(|id| found.contains(id)) {
        return Ok(current);
    }
    match found {
        [] => Err(PostRefusal::UnknownCategoryPath(path.to_owned())),
        [only] => Ok(*only),
        _ => Err(PostRefusal::AmbiguousCategoryPath(path.to_owned())),
    }
}

pub struct ListFilter {
    pub public: Option<bool>,
    pub category: Option<Uuid>,
    pub uncategorized: bool,
    pub search: Option<SearchWords>,
    pub oldest: bool,
    pub page: u32,
}

pub struct PostSummary {
    pub category_id: Option<Uuid>,
    pub cover: Option<String>,
    pub excerpt: String,
    pub reading_minutes: u32,
    pub created_at: DateTime<Utc>,
    pub id: Uuid,
    pub state: PostState,
    pub title: String,
    pub updated_at: DateTime<Utc>,
    pub number: Option<i64>,
    pub has_changes: bool,
    pub version: i64,
    pub publish_needs: Vec<PublishNeed>,
}

pub struct PostCounts {
    pub public: i64,
    pub private: i64,
}

pub struct PostListPage {
    pub counts: PostCounts,
    pub posts: Vec<PostSummary>,
}

pub struct PostEdit {
    pub title: String,
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
}

impl PostEdit {
    pub fn empty_in(category_id: Option<Uuid>) -> Self {
        Self {
            title: String::new(),
            body: empty_body(),
            cover: None,
            category_id,
        }
    }
}

pub struct MarkdownEdit {
    pub title: String,
    pub markdown: String,
    pub cover: Option<String>,
    pub category: Option<String>,
}

pub struct PublishedText {
    pub title: String,
    pub body: Value,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PostRefusal {
    CategoryRequired,
    MissingContent,
    InvalidCover,
    NotPublic,
    StillPublic,
    UnknownCategoryPath(String),
    AmbiguousCategoryPath(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PublishNeed {
    Title,
    Body,
    Category,
}

pub fn publish_needs(
    title: &str,
    document: &Document,
    category_id: Option<Uuid>,
) -> Vec<PublishNeed> {
    let empty_body = document.search_text().trim().is_empty() && document.images().is_empty();
    [
        (title.trim().is_empty(), PublishNeed::Title),
        (empty_body, PublishNeed::Body),
        (category_id.is_none(), PublishNeed::Category),
    ]
    .into_iter()
    .filter_map(|(missing, need)| missing.then_some(need))
    .collect()
}

pub fn empty_body() -> Value {
    json!({ "type": "doc", "content": [{ "type": "paragraph" }] })
}

pub fn is_seen_version(post: &Post, seen_version: i64) -> bool {
    post.version == seen_version
}

pub enum PostNumber {
    Kept(i64),
    Next,
}

pub struct Publication {
    pub number: PostNumber,
    pub published_on: NaiveDate,
}

pub fn publication(
    post: &Post,
    document: &Document,
    today: NaiveDate,
) -> Result<Publication, PostRefusal> {
    let needs = publish_needs(&post.title, document, post.category_id);
    if needs.contains(&PublishNeed::Category) {
        return Err(PostRefusal::CategoryRequired);
    }
    if !needs.is_empty() {
        return Err(PostRefusal::MissingContent);
    }
    Ok(Publication {
        number: post.number.map_or(PostNumber::Next, PostNumber::Kept),
        published_on: post.published_on.unwrap_or(today),
    })
}

pub fn may_unpublish(post: &Post) -> Result<(), PostRefusal> {
    if post.state == PostState::Public {
        Ok(())
    } else {
        Err(PostRefusal::NotPublic)
    }
}

pub fn may_delete(post: &Post) -> Result<(), PostRefusal> {
    if post.state == PostState::Public {
        Err(PostRefusal::StillPublic)
    } else {
        Ok(())
    }
}

pub const KEPT_IN_TRASH: TimeDelta = TimeDelta::days(30);

pub struct TrashedPost {
    pub id: Uuid,
    pub title: String,
    pub first_line: String,
    pub category: Option<CategoryPath>,
    pub published_on: Option<NaiveDate>,
    pub deleted_at: DateTime<Utc>,
    pub deleted_by: String,
}

impl TrashedPost {
    pub fn purge_at(&self) -> DateTime<Utc> {
        self.deleted_at + KEPT_IN_TRASH
    }
}

#[derive(Debug, Clone, Copy)]
pub struct TrashDeadline(DateTime<Utc>);

impl TrashDeadline {
    pub fn at(now: DateTime<Utc>) -> Self {
        Self(now - KEPT_IN_TRASH)
    }

    pub fn expired_if_deleted_by(self) -> DateTime<Utc> {
        self.0
    }
}

pub struct PresetCover {
    pub url: &'static str,
    pub svg: &'static str,
    pub share_url: &'static str,
    pub share_jpeg: &'static [u8],
}

macro_rules! preset {
    ($name:literal) => {
        PresetCover {
            url: concat!("/covers/", $name, ".svg"),
            svg: include_str!(concat!("../../static/covers/", $name, ".svg")),
            share_url: concat!("/covers/", $name, ".jpg"),
            share_jpeg: include_bytes!(concat!("../../static/covers/", $name, ".jpg")),
        }
    };
}

pub const PRESET_COVERS: &[PresetCover] = &[
    preset!("sea"),
    preset!("lake"),
    preset!("sunset"),
    preset!("forest"),
];

fn preset_cover(url: &str) -> Option<&'static PresetCover> {
    PRESET_COVERS.iter().find(|cover| cover.url == url)
}

pub fn preset_svg(url: &str) -> Option<&'static str> {
    preset_cover(url).map(|cover| cover.svg)
}

pub fn preset_share_jpeg(url: &str) -> Option<&'static [u8]> {
    PRESET_COVERS
        .iter()
        .find(|cover| cover.share_url == url)
        .map(|cover| cover.share_jpeg)
}

pub fn share_image_url(cover: &str) -> &str {
    preset_cover(cover).map_or(cover, |preset| preset.share_url)
}

pub fn uploaded_cover(cover: Option<&str>) -> Result<Option<ImageFile>, PostRefusal> {
    match cover {
        None => Ok(None),
        Some(url) if preset_cover(url).is_some() => Ok(None),
        Some(url) => ImageFile::from_url(url)
            .map(Some)
            .ok_or(PostRefusal::InvalidCover),
    }
}

pub fn post_images(document: &Document, cover: Option<ImageFile>) -> Vec<ImageFile> {
    let mut files = document.images();
    if let Some(file) = cover
        && !files.contains(&file)
    {
        files.push(file);
    }
    files
}
