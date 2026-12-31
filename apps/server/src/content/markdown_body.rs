use std::collections::{HashMap, HashSet, VecDeque};

use serde_json::Value;

use super::{
    document::Document,
    from_markdown::{self, MarkdownError, MarkdownRefusal, PlacedBlock, UnsizedMarkdown},
    ir::{Block, Table},
    to_prosemirror::{self, document},
};
use crate::image_file::{ImageFile, ImageSize};

const DEEPEST_BODY_IN_A_REQUEST: usize = 126;
const LEVELS_OF_DOCUMENT: usize = 2;
const LARGEST_BODY_BYTES: usize = 2_000_000;

pub struct ReadMarkdown(UnsizedMarkdown);

pub fn read_markdown(markdown: &str) -> Result<ReadMarkdown, MarkdownError> {
    from_markdown::read(markdown).map(ReadMarkdown)
}

impl ReadMarkdown {
    pub fn images(&self) -> Vec<ImageFile> {
        let files: HashSet<&ImageFile> = self.0.images.iter().map(|image| &image.file).collect();
        files.into_iter().cloned().collect()
    }

    pub fn with_image_sizes(
        self,
        size_of: impl Fn(&ImageFile) -> Option<ImageSize>,
    ) -> Result<MarkdownBody, MarkdownError> {
        let UnsizedMarkdown { mut blocks, images } = self.0;
        let mut sizes = HashMap::new();
        for image in images {
            let size = size_of(&image.file).ok_or_else(|| MarkdownError {
                line: image.line,
                reason: MarkdownRefusal::ImageAddress(image.file.url()),
            })?;
            sizes.insert(image.file, size);
        }
        for placed in &mut blocks {
            fill_sizes(&mut placed.block, &sizes);
        }
        Ok(MarkdownBody(blocks))
    }
}

fn fill_sizes(block: &mut Block, sizes: &HashMap<ImageFile, ImageSize>) {
    if let Block::Image(image) = block
        && let Some(size) = sizes.get(&image.file)
    {
        image.width = size.width;
        image.height = size.height;
    }
    for child in block.parents_mut().iter_mut().flat_map(|p| &mut p.children) {
        fill_sizes(child, sizes);
    }
}

pub struct MarkdownBody(Vec<PlacedBlock>);

impl MarkdownBody {
    pub fn blocks(&self) -> impl Iterator<Item = &Block> {
        self.0.iter().map(|placed| &placed.block)
    }

    fn empty_paragraph() -> Self {
        Self(vec![PlacedBlock {
            line: 1,
            block: Block::Paragraph(Vec::new()),
        }])
    }

    pub fn to_new_body(&self) -> Result<Value, MarkdownError> {
        if self.0.is_empty() {
            return Self::empty_paragraph().to_new_body();
        }
        self.assembled(self.0.iter().map(new_node))
    }

    fn assembled(
        &self,
        nodes: impl Iterator<Item = Result<Value, MarkdownError>>,
    ) -> Result<Value, MarkdownError> {
        let mut body = Vec::with_capacity(self.0.len());
        let mut bytes = document(Vec::new()).to_string().len();
        for (node, placed) in nodes.zip(&self.0) {
            let node = node?;
            bytes += node.to_string().len() + ",".len();
            if bytes > LARGEST_BODY_BYTES {
                return Err(MarkdownError {
                    line: placed.line,
                    reason: MarkdownRefusal::TooLarge,
                });
            }
            body.push(node);
        }
        Ok(document(body))
    }

    pub fn changes_to(
        &self,
        current: &Document,
        current_body: &Value,
    ) -> Result<Option<Value>, MarkdownError> {
        if self.0.is_empty() && !current.blocks().is_empty() {
            return Self::empty_paragraph().changes_to(current, current_body);
        }
        let kept = kept_blocks(
            &self.blocks().map(written).collect::<Vec<_>>(),
            &current.blocks().iter().map(written).collect::<Vec<_>>(),
        );
        let same = kept
            .iter()
            .copied()
            .eq((0..current.blocks().len()).map(Some));
        if same {
            return Ok(None);
        }
        let nodes = self.0.iter().zip(kept).map(|(placed, kept)| {
            match kept.and_then(|index| current_body["content"].get(index)) {
                Some(original) => Ok(original.clone()),
                None => new_node(placed),
            }
        });
        self.assembled(nodes).map(Some)
    }
}

fn kept_blocks(new: &[String], current: &[String]) -> Vec<Option<usize>> {
    let same_from_start = new.iter().zip(current).take_while(|(a, b)| a == b).count();
    let same_from_end = new[same_from_start..]
        .iter()
        .rev()
        .zip(current[same_from_start..].iter().rev())
        .take_while(|(a, b)| a == b)
        .count();
    let current_end = current.len() - same_from_end;
    let new_end = new.len() - same_from_end;
    let mut unclaimed: HashMap<&str, VecDeque<usize>> = HashMap::new();
    for (block, index) in current[same_from_start..current_end]
        .iter()
        .zip(same_from_start..)
    {
        unclaimed.entry(block).or_default().push_back(index);
    }
    let changed = new[same_from_start..new_end]
        .iter()
        .map(|block| unclaimed.get_mut(block.as_str())?.pop_front());
    (0..same_from_start)
        .map(Some)
        .chain(changed)
        .chain((current_end..current.len()).map(Some))
        .collect()
}

fn written(block: &Block) -> String {
    let mut node = to_prosemirror::block(block);
    forget_image_sizes(&mut node);
    node.to_string()
}

fn forget_image_sizes(node: &mut Value) {
    if node["type"] == "figure"
        && let Some(attrs) = node["attrs"].as_object_mut()
    {
        attrs.remove("width");
        attrs.remove("height");
    }
    if let Some(content) = node.get_mut("content").and_then(Value::as_array_mut) {
        content.iter_mut().for_each(forget_image_sizes);
    }
}

fn new_node(placed: &PlacedBlock) -> Result<Value, MarkdownError> {
    let refuse = |reason| MarkdownError {
        line: placed.line,
        reason,
    };
    if let Some(reason) = missing_inside(&placed.block) {
        return Err(refuse(reason));
    }
    let node = to_prosemirror::block(&placed.block);
    if LEVELS_OF_DOCUMENT + levels(&node) > DEEPEST_BODY_IN_A_REQUEST {
        return Err(refuse(MarkdownRefusal::TooDeep));
    }
    Ok(node)
}

fn missing_inside(block: &Block) -> Option<MarkdownRefusal> {
    match block {
        Block::List(list) if list.items.is_empty() => return Some(MarkdownRefusal::EmptyList),
        Block::Table(table) if misses_a_part(table) => return Some(MarkdownRefusal::EmptyTable),
        _ => {}
    }
    block
        .parents()
        .iter()
        .flat_map(|parent| &parent.children)
        .find_map(missing_inside)
}

fn misses_a_part(table: &Table) -> bool {
    table.rows.is_empty()
        || table.rows.iter().any(Vec::is_empty)
        || table
            .rows
            .iter()
            .flatten()
            .any(|cell| cell.paragraphs.is_empty())
}

fn levels(value: &Value) -> usize {
    match value {
        Value::Array(items) => 1 + items.iter().map(levels).max().unwrap_or(0),
        Value::Object(fields) => 1 + fields.values().map(levels).max().unwrap_or(0),
        _ => 0,
    }
}
