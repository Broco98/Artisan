mod line;
mod writer;

use super::ir::{
    self, Block, Code, HeadingLevel, Image, Inline, List, ListKind, Parent, Table, TableCell,
};
use line::{Place, escaped_code_language, longest_backtick_run, write_line};
use writer::Writer;

const LARGEST_LIST_NUMBER: i64 = 999_999_999;
const BETWEEN_BLOCKS: &str = "\n\n";
const BETWEEN_COMPACT_ITEMS: &str = "\n";
const SHORTEST_FENCE: usize = 3;

pub fn to_markdown(blocks: &[Block]) -> String {
    let mut out = Writer::default();
    write_blocks(&mut out, blocks, BETWEEN_BLOCKS);
    let mut markdown = out.finish();
    if !markdown.is_empty() {
        markdown.push('\n');
    }
    markdown
}

fn write_joined<T>(
    out: &mut Writer,
    parts: impl IntoIterator<Item = T>,
    between: &str,
    mut write: impl FnMut(&mut Writer, T),
) {
    for (i, part) in parts.into_iter().enumerate() {
        if i > 0 {
            out.push(between);
        }
        write(out, part);
    }
}

fn write_blocks(out: &mut Writer, blocks: &[Block], between: &str) {
    let mut previous_marker = None;
    write_joined(out, blocks, between, |out, b| {
        let marker = match b {
            Block::List(l) => ListMarker::apart_from(previous_marker, l),
            _ => None,
        };
        match (b, marker) {
            (Block::List(l), Some(marker)) => write_marked_list(out, l, marker),
            _ => write_block(out, b),
        }
        previous_marker = marker;
    });
}

fn write_block(out: &mut Writer, block: &Block) {
    match block {
        Block::Paragraph(text) => write_paragraph(out, text),
        Block::Heading(level, text) => write_heading(out, *level, text),
        Block::List(l) => write_tagged_list(out, l),
        Block::Quote(p) => {
            out.push("> ");
            out.indented("> ", |out| write_parent(out, p, BETWEEN_BLOCKS));
        }
        Block::Callout(p) => write_tagged(out, "callout", |out| {
            write_parent(out, p, BETWEEN_BLOCKS);
        }),
        Block::Nested(p) => {
            write_paragraph(out, &p.text);
            out.push(BETWEEN_BLOCKS);
            write_tagged(out, "nested", |out| {
                write_blocks(out, &p.children, BETWEEN_BLOCKS);
            });
        }
        Block::Code(c) => write_code(out, c),
        Block::Divider => out.push("---"),
        Block::Table(t) if fits_pipes(t) => write_piped_table(out, t),
        Block::Table(t) => write_tagged_table(out, t),
        Block::Image(i) => write_image(out, i),
    }
}

fn write_tagged(out: &mut Writer, name: &str, inside: impl FnOnce(&mut Writer)) {
    write_tagged_with(out, &format!("<{name}>"), name, inside);
}

fn write_tagged_with(out: &mut Writer, open: &str, name: &str, inside: impl FnOnce(&mut Writer)) {
    out.push(open);
    out.push(BETWEEN_BLOCKS);
    let before_inside = out.len();
    inside(out);
    if out.len() > before_inside {
        out.push(BETWEEN_BLOCKS);
    }
    out.push(&format!("</{name}>"));
}

fn write_paragraph(out: &mut Writer, text: &[Inline]) {
    write_paragraph_in(out, Place::Paragraph, text);
}

fn write_paragraph_in(out: &mut Writer, place: Place, text: &[Inline]) {
    let line = write_line(text, place);
    out.push(if line.is_empty() { "<empty />" } else { &line });
}

fn write_parent(out: &mut Writer, parent: &Parent, between: &str) {
    write_paragraph(out, &parent.text);
    if !parent.children.is_empty() {
        out.push(between);
        write_blocks(out, &parent.children, between);
    }
}

fn write_heading(out: &mut Writer, level: HeadingLevel, text: &[Inline]) {
    out.push(match level {
        HeadingLevel::One => "#",
        HeadingLevel::Two => "##",
        HeadingLevel::Three => "###",
    });
    let line = write_line(text, Place::Heading);
    if !line.is_empty() {
        out.push(" ");
        out.push(&line);
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ListMarker {
    Dash,
    Star,
    Dot,
    Parenthesis,
}

impl ListMarker {
    fn apart_from(previous: Option<Self>, list: &List) -> Option<Self> {
        if !fits_markers(list) {
            return None;
        }
        let (usual, other) = match list.kind {
            ListKind::Bulleted => (Self::Dash, Self::Star),
            ListKind::Numbered { .. } => (Self::Dot, Self::Parenthesis),
        };
        Some(if previous == Some(usual) {
            other
        } else {
            usual
        })
    }

    fn before_item(self, number: i64) -> String {
        match self {
            Self::Dash => "- ".to_owned(),
            Self::Star => "* ".to_owned(),
            Self::Dot => format!("{number}. "),
            Self::Parenthesis => format!("{number}) "),
        }
    }
}

fn first_number(list: &List) -> i64 {
    match list.kind {
        ListKind::Bulleted => 1,
        ListKind::Numbered { start } => i64::from(start),
    }
}

fn fits_markers(list: &List) -> bool {
    let numbers_after_first = list.items.len().saturating_sub(1);
    let first = first_number(list);
    let fits = i64::try_from(numbers_after_first)
        .is_ok_and(|more| first >= 0 && first + more <= LARGEST_LIST_NUMBER);
    !list.items.is_empty() && (list.kind == ListKind::Bulleted || fits)
}

fn is_compact(list: &List) -> bool {
    list.items.iter().all(|item| {
        item.children.is_empty()
            || (!ir::plain_text(&item.text).is_empty()
                && item.children.iter().all(is_compact_nested_list))
    })
}

fn is_compact_nested_list(block: &Block) -> bool {
    match block {
        Block::List(list) => {
            let interrupts_a_paragraph = matches!(
                list.kind,
                ListKind::Bulleted | ListKind::Numbered { start: 1 }
            );
            interrupts_a_paragraph && fits_markers(list) && is_compact(list)
        }
        _ => false,
    }
}

fn write_marked_list(out: &mut Writer, list: &List, marker: ListMarker) {
    let between = if is_compact(list) {
        BETWEEN_COMPACT_ITEMS
    } else {
        BETWEEN_BLOCKS
    };
    let items = list.items.iter().zip(first_number(list)..);
    write_joined(out, items, between, |out, (item, number)| {
        let marker = marker.before_item(number);
        out.push(&marker);
        out.indented(&" ".repeat(marker.len()), |out| {
            write_parent(out, item, between);
        });
    });
}

fn write_tagged_list(out: &mut Writer, list: &List) {
    let (open, name) = match list.kind {
        ListKind::Bulleted => ("<ul>".to_owned(), "ul"),
        ListKind::Numbered { start } => (format!("<ol start=\"{start}\">"), "ol"),
    };
    write_tagged_with(out, &open, name, |out| {
        write_joined(out, &list.items, BETWEEN_BLOCKS, |out, item| {
            write_tagged(out, "li", |out| write_parent(out, item, BETWEEN_BLOCKS));
        });
    });
}

fn write_code(out: &mut Writer, code: &Code) {
    let fence = "`".repeat((longest_backtick_run(&code.text) + 1).max(SHORTEST_FENCE));
    out.push(&fence);
    if let Some(language) = &code.language {
        out.push(&escaped_code_language(language));
    }
    out.push("\n");
    if !code.text.is_empty() {
        out.push(&code.text);
        out.push("\n");
    }
    out.push(&fence);
}

fn fits_pipes(table: &Table) -> bool {
    let Some((head, body)) = table.rows.split_first() else {
        return false;
    };
    !head.is_empty()
        && head.iter().all(|cell| cell.header)
        && body.iter().flatten().all(|cell| !cell.header)
        && body.iter().all(|row| row.len() == head.len())
        && table
            .rows
            .iter()
            .flatten()
            .all(|cell| cell.paragraphs.len() == 1)
}

fn write_piped_table(out: &mut Writer, table: &Table) {
    for (i, row) in table.rows.iter().enumerate() {
        if i > 0 {
            out.push("\n");
        }
        write_piped_row(out, row);
        if i == 0 {
            out.push("\n|");
            out.push(&" --- |".repeat(row.len()));
        }
    }
}

fn write_piped_row(out: &mut Writer, cells: &[TableCell]) {
    out.push("|");
    for text in cells.iter().flat_map(|cell| &cell.paragraphs) {
        out.push(" ");
        out.push(&write_line(text, Place::PipedCell));
        out.push(" |");
    }
}

fn write_tagged_table(out: &mut Writer, table: &Table) {
    write_tagged(out, "table", |out| {
        write_joined(out, &table.rows, BETWEEN_BLOCKS, |out, row| {
            write_tagged(out, "tr", |out| {
                write_joined(out, row, BETWEEN_BLOCKS, write_tagged_cell);
            });
        });
    });
}

fn write_tagged_cell(out: &mut Writer, cell: &TableCell) {
    write_tagged(out, if cell.header { "th" } else { "td" }, |out| {
        write_joined(out, &cell.paragraphs, BETWEEN_BLOCKS, |out, text| {
            write_paragraph_in(out, Place::TaggedCell, text);
        });
    });
}

fn write_image(out: &mut Writer, image: &Image) {
    let caption = Inline {
        text: image.caption.clone(),
        ..Inline::default()
    };
    out.push("![");
    out.push(&write_line(&[caption], Place::Caption));
    out.push("](");
    out.push(&image.file.url());
    out.push(")");
}
