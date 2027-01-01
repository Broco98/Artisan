use super::error::{MarkdownRefusal, quoted};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BlockTag {
    Callout,
    Nested,
    BulletedList,
    NumberedList,
    ListItem,
    Table,
    TableRow,
    HeaderCell,
    Cell,
}

impl BlockTag {
    const ALL: [Self; 9] = [
        Self::Callout,
        Self::Nested,
        Self::BulletedList,
        Self::NumberedList,
        Self::ListItem,
        Self::Table,
        Self::TableRow,
        Self::HeaderCell,
        Self::Cell,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::Callout => "callout",
            Self::Nested => "nested",
            Self::BulletedList => "ul",
            Self::NumberedList => "ol",
            Self::ListItem => "li",
            Self::Table => "table",
            Self::TableRow => "tr",
            Self::HeaderCell => "th",
            Self::Cell => "td",
        }
    }

    fn named(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tag| tag.name() == name)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TextTag {
    Bold,
    Italic,
    Strikethrough,
    Underline,
    Code,
}

impl TextTag {
    const ALL: [Self; 5] = [
        Self::Bold,
        Self::Italic,
        Self::Strikethrough,
        Self::Underline,
        Self::Code,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::Bold => "b",
            Self::Italic => "i",
            Self::Strikethrough => "s",
            Self::Underline => "u",
            Self::Code => "code",
        }
    }

    fn named(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tag| tag.name() == name)
    }
}

const EMPTY_PARAGRAPH: &str = "empty";
const LINE_BREAK: &str = "br";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TagLine {
    Open(BlockTag),
    OpenNumberedList { start: i32 },
    Close(BlockTag),
    EmptyParagraph,
    LineBreak,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TagInText {
    Open(TextTag),
    Close(TextTag),
    LineBreak,
}

struct Written<'a> {
    name: &'a str,
    attributes: &'a str,
    closes: bool,
    closes_itself: bool,
}

fn name_at_start(text: &str) -> &str {
    let after = text.trim_start_matches(|c: char| c.is_ascii_alphanumeric());
    &text[..text.len() - after.len()]
}

fn one_tag(text: &str) -> Option<Written<'_>> {
    let inside = text.strip_prefix('<')?.strip_suffix('>')?;
    if inside.contains(['<', '>']) {
        return None;
    }
    let (closes, inside) = match inside.strip_prefix('/') {
        Some(inside) => (true, inside),
        None => (false, inside),
    };
    let (closes_itself, inside) = match inside.strip_suffix('/') {
        Some(inside) => (true, inside),
        None => (false, inside),
    };
    let name = name_at_start(inside);
    let attributes = &inside[name.len()..];
    let name_ends = attributes.is_empty() || attributes.starts_with(char::is_whitespace);
    (!name.is_empty() && name_ends && !(closes && closes_itself)).then(|| Written {
        name,
        attributes: attributes.trim(),
        closes,
        closes_itself,
    })
}

pub fn tag_line(line: &str) -> Result<TagLine, MarkdownRefusal> {
    let line = line.trim();
    let unknown = || MarkdownRefusal::UnknownTag(quoted(line));
    let Some(tag) = one_tag(line) else {
        return Err(more_than_one_tag(line));
    };
    if let Some(block) = BlockTag::named(tag.name) {
        return match (tag.closes, tag.attributes) {
            _ if tag.closes_itself => Err(unknown()),
            (true, "") => Ok(TagLine::Close(block)),
            (false, "") if block == BlockTag::NumberedList => {
                Ok(TagLine::OpenNumberedList { start: 1 })
            }
            (false, "") => Ok(TagLine::Open(block)),
            (false, attributes) if block == BlockTag::NumberedList => {
                list_start(attributes).map(|start| TagLine::OpenNumberedList { start })
            }
            (_, attributes) if merges_cells(block, attributes) => Err(MarkdownRefusal::MergedCells),
            _ => Err(MarkdownRefusal::UnknownAttribute(quoted(line))),
        };
    }
    match tag.name {
        EMPTY_PARAGRAPH if tag.closes_itself && tag.attributes.is_empty() => {
            Ok(TagLine::EmptyParagraph)
        }
        LINE_BREAK if !tag.closes && tag.attributes.is_empty() => Ok(TagLine::LineBreak),
        name if TextTag::named(name).is_some() => Err(MarkdownRefusal::TextTagAlone(quoted(line))),
        _ => Err(unknown()),
    }
}

fn more_than_one_tag(line: &str) -> MarkdownRefusal {
    let known = match line.strip_prefix('<') {
        Some(tag) => {
            let name = name_at_start(tag.trim_start_matches('/'));
            BlockTag::named(name).is_some()
                || TextTag::named(name).is_some()
                || [EMPTY_PARAGRAPH, LINE_BREAK].contains(&name)
        }
        None => true,
    };
    if known {
        MarkdownRefusal::BlockTagNotAlone(quoted(line))
    } else {
        MarkdownRefusal::UnknownTag(quoted(line))
    }
}

fn list_start(attributes: &str) -> Result<i32, MarkdownRefusal> {
    attributes
        .strip_prefix("start=\"")
        .and_then(|rest| rest.strip_suffix('"'))
        .and_then(|number| number.parse().ok())
        .ok_or(MarkdownRefusal::ListStart)
}

fn merges_cells(tag: BlockTag, attributes: &str) -> bool {
    matches!(tag, BlockTag::HeaderCell | BlockTag::Cell)
        && (attributes.contains("colspan") || attributes.contains("rowspan"))
}

pub fn tag_in_text(html: &str) -> Result<TagInText, MarkdownRefusal> {
    let unknown = || MarkdownRefusal::UnknownTag(quoted(html));
    let tag = one_tag(html).ok_or_else(unknown)?;
    if BlockTag::named(tag.name).is_some() || tag.name == EMPTY_PARAGRAPH {
        return Err(MarkdownRefusal::BlockTagNotAlone(quoted(html)));
    }
    let text_tag = TextTag::named(tag.name);
    if !tag.attributes.is_empty() && (text_tag.is_some() || tag.name == LINE_BREAK) {
        return Err(MarkdownRefusal::UnknownAttribute(quoted(html)));
    }
    match text_tag {
        Some(tag_name) if tag.closes => Ok(TagInText::Close(tag_name)),
        Some(tag_name) if !tag.closes_itself => Ok(TagInText::Open(tag_name)),
        None if tag.name == LINE_BREAK && !tag.closes => Ok(TagInText::LineBreak),
        _ => Err(unknown()),
    }
}
