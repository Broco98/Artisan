use std::{fmt, str::FromStr};

use chrono::{DateTime, Utc};
use serde_json::Value;
use uuid::Uuid;

use crate::{
    content::{ContentError, memo},
    image_file::ImageFile,
};

pub const PAGE_SIZE: usize = 50;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum CardSort {
    #[default]
    CreatedDesc,
    UpdatedDesc,
    CreatedAsc,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CardCursor {
    pub at: DateTime<Utc>,
    pub id: Uuid,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UnreadableCursor;

impl fmt::Display for CardCursor {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}_{}", self.at.timestamp_micros(), self.id)
    }
}

impl FromStr for CardCursor {
    type Err = UnreadableCursor;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        let (micros, id) = s.split_once('_').ok_or(UnreadableCursor)?;
        let at = micros
            .parse()
            .ok()
            .and_then(DateTime::from_timestamp_micros)
            .ok_or(UnreadableCursor)?;
        let id = id.parse().map_err(|_| UnreadableCursor)?;
        Ok(Self { at, id })
    }
}

#[derive(Debug)]
pub struct Card {
    pub id: Uuid,
    pub title: String,
    pub tags: Vec<String>,
    pub memo: Value,
    pub version: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct CardSummary {
    pub id: Uuid,
    pub title: String,
    pub tags: Vec<String>,
    pub memo_preview: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

pub struct CardEdit {
    pub title: String,
    pub tags: Vec<String>,
    pub memo: Value,
}

#[derive(Debug)]
pub enum CardRefusal {
    EmptyTitle,
    InvalidMemo(ContentError),
}

pub struct CheckedCard {
    pub title: String,
    pub tags: Vec<String>,
    pub memo: Value,
    pub search_text: String,
    pub images: Vec<ImageFile>,
}

pub fn check(edit: CardEdit) -> Result<CheckedCard, CardRefusal> {
    if edit.title.trim().is_empty() {
        return Err(CardRefusal::EmptyTitle);
    }
    let memo = memo::read(&edit.memo).map_err(CardRefusal::InvalidMemo)?;
    Ok(CheckedCard {
        title: edit.title,
        tags: tidy_tags(edit.tags),
        memo: edit.memo,
        search_text: memo.search_text,
        images: memo.images,
    })
}

pub fn tidy_tags(tags: Vec<String>) -> Vec<String> {
    let mut tidy: Vec<String> = Vec::with_capacity(tags.len());
    for tag in tags {
        let tag = tag.trim();
        if !tag.is_empty() && !tidy.iter().any(|t| t == tag) {
            tidy.push(tag.to_owned());
        }
    }
    tidy
}

pub fn search_text(search: Option<&str>) -> Option<&str> {
    search.map(str::trim).filter(|q| !q.is_empty())
}

pub fn is_seen_version(card: &Card, seen_version: i64) -> bool {
    card.version == seen_version
}

pub fn page_limit() -> usize {
    PAGE_SIZE + 1
}

pub fn cut_page(cards: &mut Vec<CardSummary>, order: CardSort) -> Option<CardCursor> {
    if cards.len() <= PAGE_SIZE {
        return None;
    }
    cards.truncate(PAGE_SIZE);
    cards.last().map(|last| CardCursor {
        at: match order {
            CardSort::CreatedDesc | CardSort::CreatedAsc => last.created_at,
            CardSort::UpdatedDesc => last.updated_at,
        },
        id: last.id,
    })
}
