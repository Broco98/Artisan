use chrono::{DateTime, NaiveDate, Utc};
use serde_json::{Value, json};
use uuid::Uuid;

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

pub struct ListFilter {
    pub state: Option<PostState>,
    pub category: Option<Uuid>,
    pub uncategorized: bool,
    pub search: String,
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
}

pub struct PostEdit {
    pub title: String,
    pub body: Value,
    pub cover: Option<String>,
    pub category_id: Option<Uuid>,
}

pub struct PublishedText {
    pub title: String,
    pub body: Value,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PostRefusal {
    CategoryRequired,
    MissingContent,
    InvalidCover,
    NotPublic,
    StillPublic,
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

pub fn publication(post: &Post, today: NaiveDate) -> Result<Publication, PostRefusal> {
    if post.category_id.is_none() {
        return Err(PostRefusal::CategoryRequired);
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
