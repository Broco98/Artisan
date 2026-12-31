mod line;

use super::ir::{self, Block, Code, HeadingLevel, Image, List, ListKind, Parent, Table, TableCell};
use line::{Place, escaped_code_language, longest_backtick_run, write_line};

const LARGEST_LIST_NUMBER: i64 = 999_999_999;
const BETWEEN_BLOCKS: &str = "\n\n";
const BETWEEN_COMPACT_ITEMS: &str = "\n";
const SHORTEST_FENCE: usize = 3;

pub fn to_markdown(blocks: &[Block]) -> String {
    let mut markdown = joined_blocks(blocks, BETWEEN_BLOCKS);
    if !markdown.is_empty() {
        markdown.push('\n');
    }
    markdown
}

fn joined_blocks(blocks: &[Block], between: &str) -> String {
    let mut parts = Vec::with_capacity(blocks.len());
    let mut previous_marker = None;
    for b in blocks {
        let marker = match b {
            Block::List(l) => ListMarker::apart_from(previous_marker, l),
            _ => None,
        };
        parts.push(match (b, marker) {
            (Block::List(l), Some(marker)) => marked_list(l, marker),
            _ => block(b),
        });
        previous_marker = marker;
    }
    parts.join(between)
}

fn block(block: &Block) -> String {
    match block {
        Block::Paragraph(text) => paragraph(text),
        Block::Heading(level, text) => heading(*level, text),
        Block::List(l) => tagged_list(l),
        Block::Quote(p) => quote(p),
        Block::Callout(p) => tagged("callout", &parent(p, BETWEEN_BLOCKS)),
        Block::Nested(p) => format!(
            "{}{BETWEEN_BLOCKS}{}",
            paragraph(&p.text),
            tagged("nested", &joined_blocks(&p.children, BETWEEN_BLOCKS))
        ),
        Block::Code(c) => code(c),
        Block::Divider => "---".to_owned(),
        Block::Table(t) => table(t),
        Block::Image(i) => image(i),
    }
}

fn tagged(name: &str, inside: &str) -> String {
    tagged_with(&format!("<{name}>"), name, inside)
}

fn tagged_with(open: &str, name: &str, inside: &str) -> String {
    if inside.is_empty() {
        format!("{open}{BETWEEN_BLOCKS}</{name}>")
    } else {
        format!("{open}{BETWEEN_BLOCKS}{inside}{BETWEEN_BLOCKS}</{name}>")
    }
}

fn paragraph(text: &[ir::Inline]) -> String {
    paragraph_in(Place::Paragraph, text)
}

fn paragraph_in(place: Place, text: &[ir::Inline]) -> String {
    let line = write_line(text, place);
    if line.is_empty() {
        "<empty />".to_owned()
    } else {
        line
    }
}

fn parent(parent: &Parent, between: &str) -> String {
    let first = paragraph(&parent.text);
    if parent.children.is_empty() {
        first
    } else {
        format!(
            "{first}{between}{}",
            joined_blocks(&parent.children, between)
        )
    }
}

fn heading(level: HeadingLevel, text: &[ir::Inline]) -> String {
    let marker = match level {
        HeadingLevel::One => "#",
        HeadingLevel::Two => "##",
        HeadingLevel::Three => "###",
    };
    let line = write_line(text, Place::Heading);
    if line.is_empty() {
        marker.to_owned()
    } else {
        format!("{marker} {line}")
    }
}

fn quote(quoted: &Parent) -> String {
    parent(quoted, BETWEEN_BLOCKS)
        .split('\n')
        .map(|line| {
            if line.is_empty() {
                ">".to_owned()
            } else {
                format!("> {line}")
            }
        })
        .collect::<Vec<_>>()
        .join("\n")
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

fn marked_list(list: &List, marker: ListMarker) -> String {
    let between = if is_compact(list) {
        BETWEEN_COMPACT_ITEMS
    } else {
        BETWEEN_BLOCKS
    };
    list.items
        .iter()
        .zip(first_number(list)..)
        .map(|(item, number)| hanging(&marker.before_item(number), &parent(item, between)))
        .collect::<Vec<_>>()
        .join(between)
}

fn hanging(marker: &str, body: &str) -> String {
    let indent = " ".repeat(marker.len());
    let mut out = marker.to_owned();
    for (i, line) in body.split('\n').enumerate() {
        if i > 0 {
            out.push('\n');
            if !line.is_empty() {
                out.push_str(&indent);
            }
        }
        out.push_str(line);
    }
    out
}

fn tagged_list(list: &List) -> String {
    let items = list
        .items
        .iter()
        .map(|item| tagged("li", &parent(item, BETWEEN_BLOCKS)))
        .collect::<Vec<_>>()
        .join(BETWEEN_BLOCKS);
    match list.kind {
        ListKind::Bulleted => tagged("ul", &items),
        ListKind::Numbered { start } => {
            tagged_with(&format!("<ol start=\"{start}\">"), "ol", &items)
        }
    }
}

fn code(code: &Code) -> String {
    let fence = "`".repeat((longest_backtick_run(&code.text) + 1).max(SHORTEST_FENCE));
    let language = code
        .language
        .as_deref()
        .map(escaped_code_language)
        .unwrap_or_default();
    let line_end = if code.text.is_empty() { "" } else { "\n" };
    format!("{fence}{language}\n{}{line_end}{fence}", code.text)
}

fn table(table: &Table) -> String {
    if fits_pipes(table) {
        piped_table(table)
    } else {
        tagged_table(table)
    }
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

fn piped_table(table: &Table) -> String {
    let mut lines: Vec<String> = table.rows.iter().map(|row| piped_row(row)).collect();
    let columns = table.rows.first().map_or(0, Vec::len);
    lines.insert(1, format!("|{}", " --- |".repeat(columns)));
    lines.join("\n")
}

fn piped_row(cells: &[TableCell]) -> String {
    let mut row = "|".to_owned();
    for text in cells.iter().flat_map(|cell| &cell.paragraphs) {
        row.push(' ');
        row.push_str(&write_line(text, Place::PipedCell));
        row.push_str(" |");
    }
    row
}

fn tagged_table(table: &Table) -> String {
    let rows = table
        .rows
        .iter()
        .map(|row| {
            let cells = row
                .iter()
                .map(tagged_cell)
                .collect::<Vec<_>>()
                .join(BETWEEN_BLOCKS);
            tagged("tr", &cells)
        })
        .collect::<Vec<_>>()
        .join(BETWEEN_BLOCKS);
    tagged("table", &rows)
}

fn tagged_cell(cell: &TableCell) -> String {
    let paragraphs = cell
        .paragraphs
        .iter()
        .map(|text| paragraph_in(Place::TaggedCell, text))
        .collect::<Vec<_>>()
        .join(BETWEEN_BLOCKS);
    tagged(if cell.header { "th" } else { "td" }, &paragraphs)
}

fn image(image: &Image) -> String {
    let caption = ir::Inline {
        text: image.caption.clone(),
        ..ir::Inline::default()
    };
    format!(
        "![{}]({})",
        write_line(&[caption], Place::Caption),
        image.file.url()
    )
}
