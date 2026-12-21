mod from_prosemirror;
mod highlight;
pub mod html;
pub mod ir;
pub mod memo;

pub use from_prosemirror::{ContentError, from_prosemirror};

use crate::image_file::ImageFile;
use ir::{Block, List};

pub const FRAME_IDS: [&str; 4] = ["sidebar", "side-recent-title", "content", "menu-close"];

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
            text.chars().take(200).collect(),
            ir::reading_minutes(&self.0),
        )
    }

    pub fn render(&self, reserved_ids: &[&str]) -> (html::RenderedBody, u32) {
        (
            html::render(&self.0, reserved_ids),
            ir::reading_minutes(&self.0),
        )
    }

    pub fn images(&self) -> Vec<ImageFile> {
        ir::images(&self.0)
    }

    pub fn search_text(&self) -> String {
        fn append_list(list: &List, parts: &mut Vec<String>) {
            for item in &list.items {
                parts.push(ir::plain_text(&item.text));
                for child in &item.children {
                    append_list(child, parts);
                }
            }
        }
        let mut parts = Vec::new();
        for block in &self.0 {
            match block {
                Block::Heading(_, text) | Block::Paragraph(text) => {
                    parts.push(ir::plain_text(text))
                }
                Block::List(list) => append_list(list, &mut parts),
                Block::Quote(ps) | Block::Callout(ps) => {
                    parts.extend(ps.iter().map(|p| ir::plain_text(p)))
                }
                Block::Table(table) => parts.extend(
                    table
                        .rows
                        .iter()
                        .flatten()
                        .flat_map(|cell| &cell.paragraphs)
                        .map(|p| ir::plain_text(p)),
                ),
                Block::Code(code) => parts.push(code.text.clone()),
                Block::Image(image) => parts.push(image.caption.clone()),
                Block::Divider => {}
            }
        }
        parts.join(" ")
    }
}
