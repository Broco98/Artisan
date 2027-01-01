use artisan_server::content::{
    self, Document, MarkdownBody, MarkdownError,
    ir::{Block, Inline},
};
use rand::{RngExt, SeedableRng, rngs::StdRng, seq::IndexedRandom};
use serde_json::{Value, json};

const ALL_BLOCKS: &str = include_str!("fixtures/all-blocks.json");
const ALL_BLOCKS_MARKDOWN: &str = include_str!("fixtures/all-blocks.md");
const RANDOM_BODIES: u64 = 6_000;

fn 합친_글자(text: &[Inline]) -> Vec<Inline> {
    let mut joined: Vec<Inline> = Vec::new();
    for inline in text.iter().filter(|inline| !inline.text.is_empty()) {
        match joined.last_mut() {
            Some(last) if last.marks == inline.marks && last.link == inline.link => {
                last.text.push_str(&inline.text);
            }
            _ => joined.push(inline.clone()),
        }
    }
    joined
}

fn 견줄_모양(blocks: &[Block]) -> Vec<Block> {
    let mut blocks = blocks.to_vec();
    blocks.iter_mut().for_each(글자를_합친다);
    blocks
}

fn 글자를_합친다(block: &mut Block) {
    let parents = match block {
        Block::Paragraph(text) | Block::Heading(_, text) => {
            *text = 합친_글자(text);
            return;
        }
        Block::Table(table) => {
            for cell in table.rows.iter_mut().flatten() {
                for text in &mut cell.paragraphs {
                    *text = 합친_글자(text);
                }
            }
            return;
        }
        Block::List(list) => list.items.as_mut_slice(),
        Block::Quote(parent) | Block::Callout(parent) | Block::Nested(parent) => {
            std::slice::from_mut(parent)
        }
        Block::Code(_) | Block::Divider | Block::Image(_) => return,
    };
    for parent in parents {
        parent.text = 합친_글자(&parent.text);
        parent.children.iter_mut().for_each(글자를_합친다);
    }
}

fn 다시_읽은_것(document: &Document, markdown: &str) -> Result<MarkdownBody, MarkdownError> {
    let sizes = document.image_sizes();
    content::read_markdown(markdown)?.with_image_sizes(|file| sizes.get(file).copied())
}

fn 돌려_본다(doc: &Value) -> Result<String, String> {
    let document = content::parse(doc).map_err(|e| format!("준비한 본문: {e}"))?;
    let expected = 견줄_모양(document.blocks());
    let markdown = document.markdown();

    let body = 다시_읽은_것(&document, &markdown).map_err(|e| format!("{e}\n{markdown:?}"))?;
    let read = 견줄_모양(&body.blocks().cloned().collect::<Vec<_>>());
    if read != expected {
        return Err(format!(
            "Markdown을 거치면 IR이 다르다\n{markdown:?}\n기대: {expected:?}\n읽음: {read:?}"
        ));
    }
    match body.changes_to(&document, doc) {
        Ok(None) => {}
        changed => {
            return Err(format!(
                "고치지 않았는데 본문이 바뀐다: {changed:?}\n{markdown:?}"
            ));
        }
    }
    for (made_from, blocks) in [
        ("저장한 본문", document.blocks()),
        ("Markdown", read.as_slice()),
    ] {
        let original = content::to_prosemirror(blocks);
        let again = content::from_prosemirror(&original).map_err(|e| format!("{e}\n{original}"))?;
        if 견줄_모양(&again) != expected {
            return Err(format!(
                "{made_from}의 IR로 만든 원본을 읽으면 IR이 다르다\n{original}\n기대: {expected:?}\n읽음: {again:?}"
            ));
        }
    }
    Ok(markdown)
}

#[test]
fn 모든_블록이_든_본문은_markdown과_원본을_거쳐도_ir이_같다() {
    let doc: Value = serde_json::from_str(ALL_BLOCKS).unwrap();

    let markdown = 돌려_본다(&doc).unwrap_or_else(|problem| panic!("{problem}"));

    assert_eq!(markdown, ALL_BLOCKS_MARKDOWN);
}

#[test]
fn 무작위로_만든_본문은_markdown과_원본을_거쳐도_ir이_같다() {
    let mut seen = 나와야_하는_모양::default();
    for seed in 0..RANDOM_BODIES {
        let doc = 무작위_본문(&mut StdRng::seed_from_u64(seed));
        let markdown =
            돌려_본다(&doc).unwrap_or_else(|problem| panic!("시드 {seed}: {problem}\n{doc}"));
        seen.살핀다(&markdown);
    }
    assert_eq!(
        seen.나오지_않은_것(),
        Vec::<&str>::new(),
        "이 모양이 한 번도 나오지 않았다"
    );
}

const SHAPES: [(&str, &str); 9] = [
    ("블록을 담은 콜아웃", "<callout>\n\n<empty />\n\n<callout>"),
    ("문단 아래 딸린 블록", "<nested>\n\n<"),
    ("조사가 붙은 서식 태그", "</b>는"),
    ("조사가 붙은 강조 기호", "가**는"),
    ("빈 문단", "<empty />"),
    ("울타리가 든 코드", "\n````"),
    ("머리 칸이 첫 줄이 아닌 표", "</tr>\n\n<tr>\n\n<th>"),
    ("음수에서 시작하는 번호 목록", "<ol start=\"-2\">"),
    ("항목이 없는 목록", "<ul>\n\n</ul>"),
];

#[derive(Default)]
struct 나와야_하는_모양([bool; SHAPES.len()]);

impl 나와야_하는_모양 {
    fn 살핀다(&mut self, markdown: &str) {
        for (seen, (_, shape)) in self.0.iter_mut().zip(SHAPES) {
            *seen |= markdown.contains(shape);
        }
    }

    fn 나오지_않은_것(&self) -> Vec<&'static str> {
        SHAPES
            .iter()
            .zip(self.0)
            .filter_map(|((name, _), seen)| (!seen).then_some(*name))
            .collect()
    }
}

const PLAIN: &[&str] = &["가", "나는", "는", "a", " ", "1", "(괄호)", "끝."];
const TRICKY: &[&str] = &[
    "가",
    "는",
    "a",
    "B",
    "1",
    "12",
    ".",
    ")",
    "(",
    "!",
    "?",
    "*",
    "**",
    "_",
    "~",
    "~~",
    "`",
    "``",
    "```",
    "\\",
    "|",
    "<",
    ">",
    "&",
    "&amp;",
    "&#35;",
    "#",
    "##",
    "-",
    "---",
    "+",
    "=",
    "===",
    ":",
    "[",
    "]",
    "[ ]",
    "[x](y)",
    "]:",
    "[^1]",
    "\n",
    " ",
    "  ",
    "\t",
    "“",
    "”",
    "€",
    "😀",
    "\r",
    "\u{3000}",
    "\u{feff}",
    "\u{a0}",
    "\u{2028}",
    "\u{85}",
    "\u{b}",
    "\u{c}",
    "<b>",
    "</b>",
    "<br>",
    "<!--",
    "-->",
    "<?",
    "<callout>",
    "</nested>",
    "<empty />",
    "1. ",
    "- ",
    "> ",
    "# ",
    "|---|",
    ":-:",
    "\"",
    "'",
    "/",
    "$",
    "%",
    "{",
    "}",
    "^",
    "@",
    ",",
    ";",
    "é",
    "\u{301}",
    "https://a.com/b",
    "a@b.c",
    "www.a.com",
];
const LINKS: &[&str] = &[
    "https://e.com/a_b*c*",
    "https://e.com/글?a=1&b=2",
    "mailto:a@b.c",
    "https://e.com/(a)b)",
    "https://e.com/a b\tc",
    "https://e.com/&amp;x&#35;",
    "https://e.com/`|\\|<x>[y](z)",
    "https://e.com/\\",
    "http://e.com/a\nb",
    " https://e.com/!",
    "https://e.com/~~a~~|",
];
const CODE: &[&str] = &[
    " ",
    "  ",
    "\t",
    "\n",
    "\n\n",
    "```",
    "````",
    "~~~",
    "`",
    "a",
    "</callout>",
    "&amp;",
    "\\",
    "- a",
    "> b",
    "\r\n",
];
const LANGUAGES: &[Option<&str>] = &[
    None,
    Some("rust"),
    Some("rust "),
    Some(" rust"),
    Some(" "),
    Some("a b"),
    Some("`x`&amp;\\*"),
    Some("~~~"),
    Some("a\nb"),
];
const IMAGE: &str = "/media/6807e958f8b7d049bed4f20c9285c3481c043a8042eed28dff3c12efdc957d53.png";

fn 고른다<T: Copy>(random: &mut StdRng, from: &[T]) -> T {
    *from.choose(random).expect("고를 것이 있다")
}

fn 글자(random: &mut StdRng, plain: bool) -> String {
    (0..random.random_range(1..5))
        .map(|_| 고른다(random, if plain { PLAIN } else { TRICKY }))
        .collect()
}

fn 글자_노드들(random: &mut StdRng) -> Value {
    let plain = random.random_bool(0.4);
    let mark_rate = if random.random_bool(0.5) { 0.4 } else { 0.12 };
    let nodes: Vec<Value> = (0..random.random_range(0..6))
        .map(|_| {
            let mut marks: Vec<Value> = ["bold", "italic", "underline", "strike", "code"]
                .into_iter()
                .filter(|_| random.random_bool(mark_rate))
                .map(|kind| json!({ "type": kind }))
                .collect();
            if random.random_bool(0.2) {
                marks.push(json!({ "type": "link", "attrs": { "href": 고른다(random, LINKS) } }));
            }
            if random.random_bool(0.1) {
                json!({ "type": "hardBreak", "marks": marks })
            } else {
                json!({ "type": "text", "text": 글자(random, plain), "marks": marks })
            }
        })
        .collect();
    json!(nodes)
}

fn 문단(random: &mut StdRng) -> Value {
    json!({ "type": "paragraph", "content": 글자_노드들(random) })
}

fn 첫_줄과_딸린_블록(random: &mut StdRng, depth: u32) -> Value {
    let mut blocks = vec![문단(random)];
    if depth > 0 {
        for _ in 0..random.random_range(0..3) {
            blocks.push(블록(random, depth - 1));
        }
    }
    json!(blocks)
}

fn 목록(random: &mut StdRng, depth: u32) -> Value {
    let count = if random.random_bool(0.1) {
        0
    } else {
        random.random_range(1..4)
    };
    let items: Vec<Value> = (0..count)
        .map(|_| {
            let content = if depth > 0 && random.random_bool(0.4) {
                json!([문단(random), 목록(random, 0)])
            } else {
                첫_줄과_딸린_블록(random, depth)
            };
            json!({ "type": "listItem", "content": content })
        })
        .collect();
    if random.random_bool(0.5) {
        return json!({ "type": "bulletList", "content": items });
    }
    let start = 고른다(random, &[1, 1, 0, 3, 9, 99, -2, 999_999_999, i32::MAX]);
    json!({ "type": "orderedList", "attrs": { "start": start }, "content": items })
}

fn 표(random: &mut StdRng) -> Value {
    let fits_pipes = random.random_bool(0.6);
    let columns = random.random_range(1..4);
    let rows: Vec<Value> = (0..random.random_range(usize::from(fits_pipes)..4))
        .map(|row| {
            let cells = if fits_pipes {
                columns
            } else {
                random.random_range(0..4)
            };
            let cells: Vec<Value> = (0..cells)
                .map(|_| {
                    let header = if fits_pipes {
                        row == 0
                    } else {
                        random.random_bool(0.5)
                    };
                    let paragraphs = if fits_pipes {
                        1
                    } else {
                        random.random_range(0..3)
                    };
                    let paragraphs: Vec<Value> = (0..paragraphs).map(|_| 문단(random)).collect();
                    let kind = if header { "tableHeader" } else { "tableCell" };
                    json!({ "type": kind, "content": paragraphs })
                })
                .collect();
            json!({ "type": "tableRow", "content": cells })
        })
        .collect();
    json!({ "type": "table", "content": rows })
}

fn 코드(random: &mut StdRng) -> Value {
    let text: String = (0..random.random_range(0..6))
        .map(|_| 고른다(random, CODE))
        .collect();
    let content = if text.is_empty() {
        json!([])
    } else {
        json!([{ "type": "text", "text": text }])
    };
    json!({ "type": "codeBlock", "attrs": { "language": 고른다(random, LANGUAGES) }, "content": content })
}

fn 블록(random: &mut StdRng, depth: u32) -> Value {
    match random.random_range(0..14) {
        0..=2 => 문단(random),
        3 => {
            let level = random.random_range(1..4);
            json!({ "type": "heading", "attrs": { "level": level }, "content": 글자_노드들(random) })
        }
        4..=6 => 목록(random, depth),
        7 => json!({ "type": "blockquote", "content": 첫_줄과_딸린_블록(random, depth) }),
        8 => json!({ "type": "callout", "content": 첫_줄과_딸린_블록(random, depth) }),
        9 => json!({ "type": "nested", "content": 첫_줄과_딸린_블록(random, depth) }),
        10 => 코드(random),
        11 => json!({ "type": "horizontalRule" }),
        12 => 표(random),
        _ => {
            let caption = if random.random_bool(0.3) {
                String::new()
            } else {
                글자(random, false)
            };
            json!({ "type": "figure", "attrs": { "src": IMAGE, "width": 3, "height": 2, "caption": caption } })
        }
    }
}

fn 무작위_본문(random: &mut StdRng) -> Value {
    let blocks: Vec<Value> = match random.random_range(0..10) {
        0..=3 => vec![문단(random)],
        4..=5 => vec![블록(random, 0)],
        _ => (0..random.random_range(0..4))
            .map(|_| 블록(random, 2))
            .collect(),
    };
    json!({ "type": "doc", "content": blocks })
}
