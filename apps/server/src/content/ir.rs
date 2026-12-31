use std::collections::HashMap;

use crate::image_file::{ImageFile, ImageSize};

pub fn is_allowed_link(href: &str) -> bool {
    url::Url::parse(href).is_ok_and(|url| matches!(url.scheme(), "http" | "https" | "mailto"))
}

#[derive(Debug, Clone, PartialEq)]
pub enum Block {
    Paragraph(Vec<Inline>),
    Heading(HeadingLevel, Vec<Inline>),
    List(List),
    Quote(Parent),
    Callout(Parent),
    Nested(Parent),
    Code(Code),
    Divider,
    Table(Table),
    Image(Image),
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Parent {
    pub text: Vec<Inline>,
    pub children: Vec<Block>,
}

impl Block {
    pub(super) fn parents(&self) -> &[Parent] {
        match self {
            Block::List(list) => &list.items,
            Block::Quote(parent) | Block::Callout(parent) | Block::Nested(parent) => {
                std::slice::from_ref(parent)
            }
            _ => &[],
        }
    }

    pub(super) fn parents_mut(&mut self) -> &mut [Parent] {
        match self {
            Block::List(list) => &mut list.items,
            Block::Quote(parent) | Block::Callout(parent) | Block::Nested(parent) => {
                std::slice::from_mut(parent)
            }
            _ => &mut [],
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Image {
    pub file: ImageFile,
    pub width: u32,
    pub height: u32,
    pub caption: String,
}

pub fn images(blocks: &[Block]) -> Vec<ImageFile> {
    let mut files = Vec::new();
    add_images(blocks, &mut files);
    files
}

fn add_images(blocks: &[Block], files: &mut Vec<ImageFile>) {
    for block in blocks {
        if let Block::Image(image) = block
            && !files.contains(&image.file)
        {
            files.push(image.file.clone());
        }
        for parent in block.parents() {
            add_images(&parent.children, files);
        }
    }
}

pub fn image_sizes(blocks: &[Block]) -> HashMap<ImageFile, ImageSize> {
    let mut sizes = HashMap::new();
    add_image_sizes(blocks, &mut sizes);
    sizes
}

fn add_image_sizes(blocks: &[Block], sizes: &mut HashMap<ImageFile, ImageSize>) {
    for block in blocks {
        if let Block::Image(image) = block {
            let size = ImageSize {
                width: image.width,
                height: image.height,
            };
            sizes.entry(image.file.clone()).or_insert(size);
        }
        for parent in block.parents() {
            add_image_sizes(&parent.children, sizes);
        }
    }
}

pub fn characters(blocks: &[Block]) -> usize {
    blocks.iter().map(block_characters).sum()
}

pub const READING_CHARACTERS_PER_MINUTE: usize = 500;

pub fn reading_minutes(blocks: &[Block]) -> u32 {
    let minutes = characters(blocks).div_ceil(READING_CHARACTERS_PER_MINUTE);
    u32::try_from(minutes).unwrap_or(u32::MAX).max(1)
}

pub fn first_paragraph_text(blocks: &[Block]) -> Option<String> {
    blocks.iter().find_map(|block| match block {
        Block::Paragraph(text) => {
            let flat = plain_text(text);
            (!flat.is_empty()).then_some(flat)
        }
        Block::Nested(parent) => {
            let flat = plain_text(&parent.text);
            if flat.is_empty() {
                first_paragraph_text(&parent.children)
            } else {
                Some(flat)
            }
        }
        _ => None,
    })
}

pub fn texts(blocks: &[Block]) -> Vec<String> {
    let mut parts = Vec::new();
    add_texts(blocks, &mut parts);
    parts
}

fn add_texts(blocks: &[Block], parts: &mut Vec<String>) {
    for block in blocks {
        match block {
            Block::Heading(_, text) | Block::Paragraph(text) => parts.push(plain_text(text)),
            Block::Table(table) => parts.extend(
                table
                    .rows
                    .iter()
                    .flatten()
                    .flat_map(|cell| &cell.paragraphs)
                    .map(|text| plain_text(text)),
            ),
            Block::Code(code) => parts.push(code.text.clone()),
            Block::Image(image) => parts.push(image.caption.clone()),
            Block::Divider => {}
            Block::List(_) | Block::Quote(_) | Block::Callout(_) | Block::Nested(_) => {
                for parent in block.parents() {
                    parts.push(plain_text(&parent.text));
                    add_texts(&parent.children, parts);
                }
            }
        }
    }
}

pub fn plain_text(text: &[Inline]) -> String {
    let joined: String = text.iter().map(|inline| inline.text.as_str()).collect();
    joined.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn block_characters(block: &Block) -> usize {
    match block {
        Block::Paragraph(text) | Block::Heading(_, text) => inline_characters(text),
        Block::List(_) | Block::Quote(_) | Block::Callout(_) | Block::Nested(_) => block
            .parents()
            .iter()
            .map(|parent| inline_characters(&parent.text) + characters(&parent.children))
            .sum(),
        Block::Code(code) => code.text.chars().count(),
        Block::Divider => 0,
        Block::Table(table) => table
            .rows
            .iter()
            .flatten()
            .map(|cell| paragraphs_characters(&cell.paragraphs))
            .sum(),
        Block::Image(image) => image.caption.chars().count(),
    }
}

fn paragraphs_characters(paragraphs: &[Vec<Inline>]) -> usize {
    paragraphs.iter().map(|text| inline_characters(text)).sum()
}

fn inline_characters(text: &[Inline]) -> usize {
    text.iter().map(|inline| inline.text.chars().count()).sum()
}

#[derive(Debug, Clone, PartialEq)]
pub struct Table {
    pub rows: Vec<Vec<TableCell>>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct TableCell {
    pub header: bool,
    pub paragraphs: Vec<Vec<Inline>>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Code {
    pub language: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HeadingLevel {
    One,
    Two,
    Three,
}

#[derive(Debug, Clone, PartialEq)]
pub struct List {
    pub kind: ListKind,
    pub items: Vec<Parent>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ListKind {
    Bulleted,
    Numbered { start: i32 },
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Inline {
    pub text: String,
    pub marks: Marks,
    pub link: Option<String>,
}

impl Inline {
    pub(super) fn has_same_style(&self, other: &Self) -> bool {
        self.marks == other.marks && self.link == other.link
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Marks {
    pub bold: bool,
    pub italic: bool,
    pub underline: bool,
    pub strikethrough: bool,
    pub code: bool,
}
