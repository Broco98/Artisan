mod error;
mod line;
mod pieces;
mod tags;

use std::ops::Range;

use pulldown_cmark::{Alignment, CodeBlockKind, Event, HeadingLevel as MarkdownLevel, Tag};

use super::ir::{
    Block, Code, HeadingLevel, Image, Inline, List, ListKind, Parent, Table, TableCell,
};
use crate::image_file::ImageFile;
pub use error::{MarkdownError, MarkdownRefusal};
use line::{Line, is_inline, read_line};
use pieces::{Piece, Pieces};
use tags::{BlockTag, TagLine};

const DEEPEST_NESTING: usize = 62;
const MOST_LINK_BYTES: usize = 4 * 1024 * 1024;
const LARGEST_BODY_IN_A_REQUEST: usize = 2 * 1024 * 1024;
const SMALLEST_BLOCK_BYTES: usize = r#"{"type":"paragraph"}"#.len();
const SMALLEST_TEXT_BYTES: usize = r#"{"type":"hardBreak"}"#.len();
const SMALLEST_PARENT_BYTES: usize = r#"{"content":[],"type":"listItem"}"#.len();
const ITEM: &str = "목록 항목";
const QUOTE: &str = "인용";
const CALLOUT: &str = "콜아웃";

pub struct PlacedBlock {
    pub line: usize,
    pub block: Block,
}

pub struct PlacedImage {
    pub line: usize,
    pub file: ImageFile,
}

pub struct UnsizedMarkdown {
    pub blocks: Vec<PlacedBlock>,
    pub images: Vec<PlacedImage>,
}

pub fn read(markdown: &str) -> Result<UnsizedMarkdown, MarkdownError> {
    let markdown = markdown.replace("\r\n", "\n").replace('\r', "\n");
    let mut reader = Reader {
        pieces: Pieces::of(&markdown)?,
        images: Vec::new(),
        nesting: 0,
        link_bytes_left: MOST_LINK_BYTES,
        body_bytes_left: LARGEST_BODY_IN_A_REQUEST,
    };
    let blocks = reader.blocks()?;
    if let Some((piece, range)) = reader.pieces.next()? {
        return Err(reader.unexpected_end(piece, range));
    }
    Ok(UnsizedMarkdown {
        blocks: blocks
            .into_iter()
            .map(|(at, block)| PlacedBlock {
                line: reader.pieces.line_of(at),
                block,
            })
            .collect(),
        images: reader.images,
    })
}

struct Reader<'a> {
    pieces: Pieces<'a>,
    images: Vec<PlacedImage>,
    nesting: usize,
    link_bytes_left: usize,
    body_bytes_left: usize,
}

type Read<T> = Result<T, MarkdownError>;

fn written(tags: &[BlockTag]) -> String {
    tags.iter()
        .map(|tag| format!("<{}>", tag.name()))
        .collect::<Vec<_>>()
        .join(", ")
}

impl<'a> Reader<'a> {
    fn blocks(&mut self) -> Read<Vec<(usize, Block)>> {
        let mut blocks = Vec::new();
        loop {
            let at = match self.pieces.peek()? {
                None | Some((Piece::Tag(TagLine::Close(_)) | Piece::Event(Event::End(_)), _)) => {
                    return Ok(blocks);
                }
                Some((Piece::Event(event), range)) if is_inline(event) => {
                    let at = range.start;
                    blocks.push((at, self.paragraph(at)?));
                    continue;
                }
                Some((_, range)) => range.start,
            };
            self.count(at, SMALLEST_BLOCK_BYTES)?;
            let block = match self.pieces.next()? {
                Some((Piece::Tag(TagLine::Open(BlockTag::Nested)), _)) => {
                    let Some((first, Block::Paragraph(text))) = blocks.pop() else {
                        return Err(self
                            .pieces
                            .refuse(at, MarkdownRefusal::NestedWithoutParagraph));
                    };
                    let children = self.tagged(BlockTag::Nested, at, |r| r.children())?;
                    blocks.push((first, Block::Nested(Parent { text, children })));
                    continue;
                }
                Some((Piece::Tag(tag), _)) => self.tag_block(tag, at)?,
                Some((Piece::Event(event), _)) => self.event_block(event, at)?,
                None => return Ok(blocks),
            };
            blocks.push((at, block));
        }
    }

    fn children(&mut self) -> Read<Vec<Block>> {
        Ok(self.blocks()?.into_iter().map(|(_, block)| block).collect())
    }

    fn tag_block(&mut self, tag: TagLine, at: usize) -> Read<Block> {
        match tag {
            TagLine::EmptyParagraph => Ok(Block::Paragraph(Vec::new())),
            TagLine::LineBreak => Ok(Block::Paragraph(vec![Inline {
                text: "\n".to_owned(),
                ..Inline::default()
            }])),
            TagLine::Open(BlockTag::Callout) => self
                .tagged(BlockTag::Callout, at, |r| r.parent(CALLOUT))
                .map(Block::Callout),
            TagLine::Open(BlockTag::BulletedList) => {
                self.tagged_list(BlockTag::BulletedList, ListKind::Bulleted, at)
            }
            TagLine::OpenNumberedList { start } => {
                self.tagged_list(BlockTag::NumberedList, ListKind::Numbered { start }, at)
            }
            TagLine::Open(BlockTag::Table) => self.tagged_table(at),
            TagLine::Open(tag) | TagLine::Close(tag) => Err(self
                .pieces
                .refuse(at, MarkdownRefusal::MisplacedTag(tag.name()))),
        }
    }

    fn event_block(&mut self, event: Event<'a>, at: usize) -> Read<Block> {
        match event {
            Event::Rule => Ok(Block::Divider),
            Event::Start(Tag::Paragraph) => {
                let paragraph = self.paragraph(at)?;
                self.end()?;
                Ok(paragraph)
            }
            Event::Start(Tag::Heading { level, .. }) => {
                let level = match level {
                    MarkdownLevel::H1 => HeadingLevel::One,
                    MarkdownLevel::H2 => HeadingLevel::Two,
                    MarkdownLevel::H3 => HeadingLevel::Three,
                    MarkdownLevel::H4 | MarkdownLevel::H5 | MarkdownLevel::H6 => {
                        return Err(self.pieces.refuse(at, MarkdownRefusal::HeadingLevel));
                    }
                };
                let text = self.text(at)?;
                self.end()?;
                Ok(Block::Heading(level, text))
            }
            Event::Start(Tag::BlockQuote(_)) => {
                let quoted = self.deeper(at, |r| r.parent(QUOTE))?;
                self.end()?;
                Ok(Block::Quote(quoted))
            }
            Event::Start(Tag::List(start)) => self.deeper(at, |r| r.list(start, at)),
            Event::Start(Tag::CodeBlock(kind)) => self.code(kind),
            Event::Start(Tag::Table(alignments)) => {
                if alignments.iter().any(|a| *a != Alignment::None) {
                    return Err(self.pieces.refuse(at, MarkdownRefusal::ColumnAlignment));
                }
                self.piped_table()
            }
            _ => Err(self.pieces.refuse(at, MarkdownRefusal::Unreadable)),
        }
    }

    fn deeper<T>(&mut self, at: usize, read: impl FnOnce(&mut Self) -> Read<T>) -> Read<T> {
        if self.nesting == DEEPEST_NESTING {
            return Err(self.pieces.refuse(at, MarkdownRefusal::TooDeep));
        }
        self.nesting += 1;
        let inside = read(self);
        self.nesting -= 1;
        inside
    }

    fn count(&mut self, at: usize, bytes: usize) -> Read<()> {
        self.body_bytes_left = self
            .body_bytes_left
            .checked_sub(bytes)
            .ok_or_else(|| self.pieces.refuse(at, MarkdownRefusal::TooLarge))?;
        Ok(())
    }

    fn count_text(&mut self, at: usize, text: &[Inline]) -> Read<()> {
        let mut bytes = 0;
        for same_style in text.chunk_by(Inline::has_same_style) {
            let written = || same_style.iter().flat_map(|inline| inline.text.chars());
            let breaks = written().filter(|&c| c == '\n').count();
            let letters: usize = written().filter(|&c| c != '\n').map(char::len_utf8).sum();
            bytes += (breaks + usize::from(letters > 0)) * SMALLEST_TEXT_BYTES + letters;
        }
        self.count(at, bytes)
    }

    fn end(&mut self) -> Read<()> {
        match self.pieces.next()? {
            None | Some((Piece::Event(Event::End(_)), _)) => Ok(()),
            Some((piece, range)) => Err(self.unexpected_end(piece, range)),
        }
    }

    fn unexpected_end(&self, piece: Piece<'_>, range: Range<usize>) -> MarkdownError {
        let reason = match piece {
            Piece::Tag(TagLine::Close(tag)) => MarkdownRefusal::UnopenedTag(tag.name()),
            _ => MarkdownRefusal::Unreadable,
        };
        self.pieces.refuse(range.start, reason)
    }

    fn paragraph(&mut self, at: usize) -> Read<Block> {
        match read_line(&mut self.pieces, &mut self.link_bytes_left)? {
            Line::Text(text) => {
                self.count_text(at, &text)?;
                Ok(Block::Paragraph(text))
            }
            Line::Image(image) => {
                self.images.push(PlacedImage {
                    line: self.pieces.line_of(image.at),
                    file: image.file.clone(),
                });
                Ok(Block::Image(Image {
                    file: image.file,
                    width: 0,
                    height: 0,
                    caption: image.caption,
                }))
            }
        }
    }

    fn text(&mut self, at: usize) -> Read<Vec<Inline>> {
        match read_line(&mut self.pieces, &mut self.link_bytes_left)? {
            Line::Text(text) => {
                self.count_text(at, &text)?;
                Ok(text)
            }
            Line::Image(image) => Err(self.pieces.refuse(image.at, MarkdownRefusal::ImageNotAlone)),
        }
    }

    fn parent(&mut self, place: &'static str) -> Read<Parent> {
        let mut blocks = self.blocks()?.into_iter();
        let text = match blocks.next() {
            None => return Ok(Parent::default()),
            Some((_, Block::Paragraph(text))) => text,
            Some((at, _)) => {
                return Err(self.pieces.refuse(at, MarkdownRefusal::FirstLine(place)));
            }
        };
        Ok(Parent {
            text,
            children: blocks.map(|(_, block)| block).collect(),
        })
    }

    fn list(&mut self, start: Option<u64>, at: usize) -> Read<Block> {
        let kind = match start {
            None => ListKind::Bulleted,
            Some(start) => ListKind::Numbered {
                start: i32::try_from(start)
                    .map_err(|_| self.pieces.refuse(at, MarkdownRefusal::ListStart))?,
            },
        };
        let mut items = Vec::new();
        while let Some((Piece::Event(Event::Start(Tag::Item)), item)) = self.pieces.next()? {
            self.count(item.start, SMALLEST_PARENT_BYTES)?;
            items.push(self.parent(ITEM)?);
            self.end()?;
        }
        Ok(Block::List(List { kind, items }))
    }

    fn code(&mut self, kind: CodeBlockKind<'_>) -> Read<Block> {
        let language = match kind {
            CodeBlockKind::Fenced(language) if !language.is_empty() => Some(language.into_string()),
            CodeBlockKind::Fenced(_) | CodeBlockKind::Indented => None,
        };
        let mut text = String::new();
        while let Some((Piece::Event(Event::Text(part)), _)) = self.pieces.next()? {
            text.push_str(&part);
        }
        if text.ends_with('\n') {
            text.pop();
        }
        Ok(Block::Code(Code { language, text }))
    }

    fn piped_table(&mut self) -> Read<Block> {
        let mut rows = Vec::new();
        while let Some((Piece::Event(Event::Start(row)), range)) = self.pieces.next()? {
            self.count(range.start, SMALLEST_PARENT_BYTES)?;
            rows.push(self.piped_row(row == Tag::TableHead, range)?);
        }
        Ok(Block::Table(Table { rows }))
    }

    fn piped_row(&mut self, header: bool, row: Range<usize>) -> Read<Vec<TableCell>> {
        let mut cells = Vec::new();
        let mut cells_end = row.end;
        while let Some((Piece::Event(Event::Start(Tag::TableCell)), cell)) = self.pieces.next()? {
            self.count(cell.start, SMALLEST_PARENT_BYTES + SMALLEST_BLOCK_BYTES)?;
            cells.push(TableCell {
                header,
                paragraphs: vec![self.text(cell.start)?],
            });
            self.end()?;
            cells_end = cell.end;
        }
        let dropped = self.pieces.source(cells_end..row.end);
        if dropped.contains(|c: char| c != '|' && !c.is_whitespace()) {
            return Err(self.pieces.refuse(row.start, MarkdownRefusal::TooManyCells));
        }
        Ok(cells)
    }

    fn tagged<T>(
        &mut self,
        tag: BlockTag,
        opened_at: usize,
        read: impl FnOnce(&mut Self) -> Read<T>,
    ) -> Read<T> {
        let inside = self.deeper(opened_at, read)?;
        match self.pieces.next()? {
            Some((Piece::Tag(TagLine::Close(closed)), _)) if closed == tag => Ok(inside),
            _ => Err(self
                .pieces
                .refuse(opened_at, MarkdownRefusal::UnclosedTag(tag.name()))),
        }
    }

    fn tagged_each<T>(
        &mut self,
        parent: BlockTag,
        opened_at: usize,
        children: &'static [BlockTag],
        mut read: impl FnMut(&mut Self, BlockTag, usize) -> Read<T>,
    ) -> Read<Vec<T>> {
        self.tagged(parent, opened_at, |r| {
            let mut inside = Vec::new();
            loop {
                let (child, at) = match r.pieces.peek()? {
                    None
                    | Some((Piece::Tag(TagLine::Close(_)) | Piece::Event(Event::End(_)), _)) => {
                        return Ok(inside);
                    }
                    Some((Piece::Tag(TagLine::Open(tag)), range)) if children.contains(tag) => {
                        (*tag, range.start)
                    }
                    Some((_, range)) => {
                        let at = range.start;
                        let reason = MarkdownRefusal::OnlyInside {
                            parent: parent.name(),
                            children: written(children),
                        };
                        return Err(r.pieces.refuse(at, reason));
                    }
                };
                r.pieces.next()?;
                r.count(at, SMALLEST_PARENT_BYTES)?;
                inside.push(read(r, child, at)?);
            }
        })
    }

    fn tagged_list(&mut self, tag: BlockTag, kind: ListKind, at: usize) -> Read<Block> {
        let items = self.tagged_each(tag, at, &[BlockTag::ListItem], |r, item, at| {
            r.tagged(item, at, |r| r.parent(ITEM))
        })?;
        Ok(Block::List(List { kind, items }))
    }

    fn tagged_table(&mut self, at: usize) -> Read<Block> {
        const CELLS: &[BlockTag] = &[BlockTag::HeaderCell, BlockTag::Cell];
        let rows = self.tagged_each(BlockTag::Table, at, &[BlockTag::TableRow], |r, row, at| {
            r.tagged_each(row, at, CELLS, |r, cell, at| {
                r.tagged(cell, at, |r| r.cell(cell == BlockTag::HeaderCell))
            })
        })?;
        Ok(Block::Table(Table { rows }))
    }

    fn cell(&mut self, header: bool) -> Read<TableCell> {
        let paragraphs = self
            .blocks()?
            .into_iter()
            .map(|(at, block)| match block {
                Block::Paragraph(text) => Ok(text),
                _ => Err(self.pieces.refuse(at, MarkdownRefusal::CellContent)),
            })
            .collect::<Read<_>>()?;
        Ok(TableCell { header, paragraphs })
    }
}
