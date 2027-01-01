use serde_json::{Value, json};

use super::ir::{Block, HeadingLevel, Inline, List, ListKind, Parent, Table, TableCell};

pub fn to_prosemirror(blocks: &[Block]) -> Value {
    document(blocks.iter().map(block).collect())
}

pub fn document(blocks: Vec<Value>) -> Value {
    json!({ "type": "doc", "content": blocks })
}

pub fn block(block: &Block) -> Value {
    match block {
        Block::Paragraph(text) => paragraph(text),
        Block::Heading(level, text) => {
            let level = match level {
                HeadingLevel::One => 1,
                HeadingLevel::Two => 2,
                HeadingLevel::Three => 3,
            };
            with_content(
                json!({ "type": "heading", "attrs": { "level": level } }),
                inlines(text),
            )
        }
        Block::List(l) => list(l),
        Block::Quote(p) => holder("blockquote", p),
        Block::Callout(p) => holder("callout", p),
        Block::Nested(p) => holder("nested", p),
        Block::Code(code) => {
            let text =
                (!code.text.is_empty()).then(|| json!({ "type": "text", "text": code.text }));
            with_content(
                json!({ "type": "codeBlock", "attrs": { "language": code.language } }),
                text.into_iter().collect(),
            )
        }
        Block::Divider => json!({ "type": "horizontalRule" }),
        Block::Table(t) => table(t),
        Block::Image(image) => json!({ "type": "figure", "attrs": {
            "src": image.file.url(),
            "width": image.width,
            "height": image.height,
            "caption": image.caption,
        } }),
    }
}

fn with_content(mut node: Value, content: Vec<Value>) -> Value {
    if !content.is_empty() {
        node["content"] = Value::Array(content);
    }
    node
}

fn paragraph(text: &[Inline]) -> Value {
    with_content(json!({ "type": "paragraph" }), inlines(text))
}

fn holder(kind: &str, parent: &Parent) -> Value {
    let content = std::iter::once(paragraph(&parent.text))
        .chain(parent.children.iter().map(block))
        .collect();
    with_content(json!({ "type": kind }), content)
}

fn list(list: &List) -> Value {
    let node = match list.kind {
        ListKind::Bulleted => json!({ "type": "bulletList" }),
        ListKind::Numbered { start } => {
            json!({ "type": "orderedList", "attrs": { "start": start } })
        }
    };
    let items = list.items.iter().map(|item| holder("listItem", item));
    with_content(node, items.collect())
}

fn table(table: &Table) -> Value {
    let rows = table.rows.iter().map(|cells| {
        with_content(
            json!({ "type": "tableRow" }),
            cells.iter().map(table_cell).collect(),
        )
    });
    with_content(json!({ "type": "table" }), rows.collect())
}

fn table_cell(cell: &TableCell) -> Value {
    let kind = if cell.header {
        "tableHeader"
    } else {
        "tableCell"
    };
    let paragraphs = cell.paragraphs.iter().map(|text| paragraph(text));
    with_content(json!({ "type": kind }), paragraphs.collect())
}

fn inlines(text: &[Inline]) -> Vec<Value> {
    let mut nodes = Vec::new();
    for same_style in text.chunk_by(Inline::has_same_style) {
        let marks = marks(&same_style[0]);
        let joined: String = same_style
            .iter()
            .map(|inline| inline.text.as_str())
            .collect();
        for (i, line) in joined.split('\n').enumerate() {
            if i > 0 {
                nodes.push(marked(json!({ "type": "hardBreak" }), &marks));
            }
            if !line.is_empty() {
                nodes.push(marked(json!({ "type": "text", "text": line }), &marks));
            }
        }
    }
    nodes
}

fn marked(mut node: Value, marks: &[Value]) -> Value {
    if !marks.is_empty() {
        node["marks"] = Value::Array(marks.to_vec());
    }
    node
}

fn marks(inline: &Inline) -> Vec<Value> {
    let link = inline
        .link
        .as_ref()
        .map(|href| json!({ "type": "link", "attrs": { "href": href } }));
    let marks = inline.marks;
    let others = [
        (marks.bold, "bold"),
        (marks.italic, "italic"),
        (marks.strikethrough, "strike"),
        (marks.underline, "underline"),
        (marks.code, "code"),
    ];
    link.into_iter()
        .chain(
            others
                .into_iter()
                .filter(|(on, _)| *on)
                .map(|(_, kind)| json!({ "type": kind })),
        )
        .collect()
}
