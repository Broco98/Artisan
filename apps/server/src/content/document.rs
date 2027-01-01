use std::collections::HashMap;

use super::{
    from_prosemirror::{ContentError, from_prosemirror},
    html,
    ir::{self, Block},
    to_markdown::to_markdown,
};
use crate::image_file::{ImageFile, ImageSize};

pub const FRAME_IDS: [&str; 4] = ["sidebar", "content", "menu-close", "topics"];

pub(super) const SUMMARY_CHARS: usize = 200;

pub struct Document(Vec<Block>);

pub fn parse(body: &serde_json::Value) -> Result<Document, ContentError> {
    from_prosemirror(body).map(Document)
}

impl Document {
    pub fn blocks(&self) -> &[Block] {
        &self.0
    }

    pub fn summary(&self) -> (String, u32) {
        let text = ir::first_paragraph_text(&self.0).unwrap_or_default();
        (
            text.chars().take(SUMMARY_CHARS).collect(),
            ir::reading_minutes(&self.0),
        )
    }

    pub fn first_line(&self) -> String {
        ir::texts(&self.0)
            .iter()
            .flat_map(|text| text.lines())
            .map(str::trim)
            .find(|line| !line.is_empty())
            .map(|line| line.chars().take(SUMMARY_CHARS).collect())
            .unwrap_or_default()
    }

    pub fn render(&self, reserved_ids: &[&str]) -> (html::RenderedBody, u32) {
        (
            html::render(&self.0, reserved_ids),
            ir::reading_minutes(&self.0),
        )
    }

    pub fn markdown(&self) -> String {
        to_markdown(&self.0)
    }

    pub fn images(&self) -> Vec<ImageFile> {
        ir::images(&self.0)
    }

    pub fn image_sizes(&self) -> HashMap<ImageFile, ImageSize> {
        ir::image_sizes(&self.0)
    }

    pub fn search_text(&self) -> String {
        ir::texts(&self.0).join(" ")
    }
}
