use artisan_server::content;
use serde_json::{Value, json};

const ALL_BLOCKS: &str = include_str!("fixtures/all-blocks.json");
const ALL_BLOCKS_MARKDOWN: &str = include_str!("fixtures/all-blocks.md");

#[track_caller]
fn 본문은_이렇게_적힌다(blocks: Value, markdown: &str) {
    문서는_이렇게_적힌다(&json!({ "type": "doc", "content": blocks }), markdown);
}

#[track_caller]
fn 문서는_이렇게_적힌다(doc: &Value, markdown: &str) {
    let written = content::parse(doc).expect("읽을 수 있는 본문").markdown();
    assert!(
        written == markdown,
        "Markdown이 다르다.\n기대:\n{markdown}\n받은 것:\n{written}\n{written:?}"
    );
}

fn 문단(content: Value) -> Value {
    json!({ "type": "paragraph", "content": content })
}

fn 글자(text: &str) -> Value {
    json!({ "type": "text", "text": text })
}

fn 서식(marks: &[&str], text: &str) -> Value {
    let marks: Vec<Value> = marks.iter().map(|kind| json!({ "type": kind })).collect();
    json!({ "type": "text", "marks": marks, "text": text })
}

fn 링크(href: &str, text: &str) -> Value {
    json!({ "type": "text", "marks": [{ "type": "link", "attrs": { "href": href } }], "text": text })
}

fn 줄바꿈() -> Value {
    json!({ "type": "hardBreak" })
}

fn 글자_문단(text: &str) -> Value {
    문단(json!([글자(text)]))
}

fn 빈_문단() -> Value {
    json!({ "type": "paragraph" })
}

fn 담는_블록(kind: &str, content: Value) -> Value {
    json!({ "type": kind, "content": content })
}

fn 항목(text: &str) -> Value {
    담는_블록("listItem", json!([글자_문단(text)]))
}

fn 번호_목록(start: i64, items: Value) -> Value {
    json!({ "type": "orderedList", "attrs": { "start": start }, "content": items })
}

fn 코드(language: Option<&str>, text: &str) -> Value {
    json!({ "type": "codeBlock", "attrs": { "language": language }, "content": [글자(text)] })
}

fn 표(rows: &[&[(&str, Value)]]) -> Value {
    let rows: Vec<Value> = rows
        .iter()
        .map(|cells| {
            let cells: Vec<Value> = cells
                .iter()
                .map(|(kind, content)| json!({ "type": kind, "content": content }))
                .collect();
            담는_블록("tableRow", json!(cells))
        })
        .collect();
    담는_블록("table", json!(rows))
}

#[test]
fn 모든_블록이_든_본문은_손으로_적은_markdown과_같다() {
    let doc = serde_json::from_str(ALL_BLOCKS).unwrap();

    문서는_이렇게_적힌다(&doc, ALL_BLOCKS_MARKDOWN);
}

#[test]
fn 강조_기호로_적으면_서식으로_읽히지_않는_자리는_태그로_적는다() {
    for (content, markdown) in [
        (
            json!([서식(&["bold"], "굵게(괄호)"), 글자("는")]),
            "<b>굵게(괄호)</b>는\n",
        ),
        (
            json!([서식(&["italic"], "“기울임”"), 글자("은")]),
            "<i>“기울임”</i>은\n",
        ),
        (
            json!([글자("값"), 서식(&["strike"], "(옛것)")]),
            "값<s>(옛것)</s>\n",
        ),
        (
            json!([서식(&["bold", "italic"], "둘 다!"), 글자("를")]),
            "<b><i>둘 다!</i></b>를\n",
        ),
        (
            json!([글자("앞"), 서식(&["bold"], " 빈칸으로 시작")]),
            "앞<b> 빈칸으로 시작</b>\n",
        ),
        (
            json!([서식(&["bold"], "앞"), 서식(&["italic"], "뒤")]),
            "**앞**<i>뒤</i>\n",
        ),
        (
            json!([서식(&["bold"], "값→"), 글자("는")]),
            "<b>값→</b>는\n",
        ),
        (
            json!([서식(&["bold"], "값"), 글자("→ 다음")]),
            "**값**→ 다음\n",
        ),
    ] {
        본문은_이렇게_적힌다(json!([문단(content)]), markdown);
    }
}

#[test]
fn 강조_기호로_읽히는_자리는_문장_부호가_있어도_기호로_적는다() {
    for (content, markdown) in [
        (
            json!([서식(&["bold"], "굵게"), 글자("는 조사가 붙는다")]),
            "**굵게**는 조사가 붙는다\n",
        ),
        (
            json!([서식(&["bold"], "끝났다."), 글자(" 다음")]),
            "**끝났다.** 다음\n",
        ),
        (
            json!([글자("("), 서식(&["bold"], "“말”"), 글자(")")]),
            "(**“말”**)\n",
        ),
        (
            json!([
                서식(&["bold"], "굵은 "),
                서식(&["bold", "strike"], "옛"),
                서식(&["bold"], " 말")
            ]),
            "**굵은 ~~옛~~ 말**\n",
        ),
    ] {
        본문은_이렇게_적힌다(json!([문단(content)]), markdown);
    }
}

#[test]
fn 줄바꿈은_문단에서만_역슬래시고_제목과_표_칸과_캡션에서는_br이다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([
            글자("첫 줄"),
            줄바꿈(),
            줄바꿈(),
            글자("셋째 줄")
        ]))]),
        "첫 줄\\\n\\\n셋째 줄\n",
    );
    본문은_이렇게_적힌다(
        json!([{ "type": "heading", "attrs": { "level": 2 }, "content": [글자("제목"), 줄바꿈(), 글자("둘째 줄")] }]),
        "## 제목<br>둘째 줄\n",
    );
    본문은_이렇게_적힌다(
        json!([표(&[
            &[(
                "tableHeader",
                json!([문단(json!([글자("머리"), 줄바꿈(), 글자("글")]))])
            )],
            &[("tableCell", json!([글자_문단("칸")]))],
        ])]),
        "| 머리<br>글 |\n| --- |\n| 칸 |\n",
    );
    본문은_이렇게_적힌다(
        json!([{ "type": "figure", "attrs": {
            "src": "/media/6807e958f8b7d049bed4f20c9285c3481c043a8042eed28dff3c12efdc957d53.png",
            "width": 3, "height": 2, "caption": "첫 줄\n둘째 줄"
        } }]),
        "![첫 줄<br>둘째 줄](/media/6807e958f8b7d049bed4f20c9285c3481c043a8042eed28dff3c12efdc957d53.png)\n",
    );
}

#[test]
fn 문단을_끝내는_줄바꿈은_역슬래시로_남지_않게_br로_적는다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([글자("끝"), 줄바꿈()])), 문단(json!([줄바꿈()]))]),
        "끝<br>\n\n<br>\n",
    );
}

#[test]
fn 첫_줄만_머리이고_칸마다_문단이_하나인_표는_gfm_표다() {
    본문은_이렇게_적힌다(
        json!([표(&[
            &[
                ("tableHeader", json!([글자_문단("이름")])),
                ("tableHeader", json!([글자_문단("값|단위")]))
            ],
            &[
                ("tableCell", json!([문단(json!([서식(&["code"], "a|b")]))])),
                ("tableCell", json!([빈_문단()]))
            ],
        ])]),
        "| 이름 | 값\\|단위 |\n| --- | --- |\n| `a\\|b` |  |\n",
    );
}

#[test]
fn gfm으로_적을_수_없는_표는_태그로_적는다() {
    let 머리 = |text: &str| ("tableHeader", json!([글자_문단(text)]));
    let 칸 = |text: &str| ("tableCell", json!([글자_문단(text)]));
    본문은_이렇게_적힌다(
        json!([표(&[&[칸("머리 없음")]])]),
        "<table>\n\n<tr>\n\n<td>\n\n머리 없음\n\n</td>\n\n</tr>\n\n</table>\n",
    );
    본문은_이렇게_적힌다(
        json!([표(&[&[머리("하나")], &[칸("하나"), 칸("둘")]])]),
        "<table>\n\n<tr>\n\n<th>\n\n하나\n\n</th>\n\n</tr>\n\n<tr>\n\n<td>\n\n하나\n\n</td>\n\n<td>\n\n둘\n\n</td>\n\n</tr>\n\n</table>\n",
    );
    본문은_이렇게_적힌다(
        json!([표(&[
            &[머리("머리")],
            &[("tableCell", json!([]))],
            &[("tableCell", json!([빈_문단()]))]
        ])]),
        "<table>\n\n<tr>\n\n<th>\n\n머리\n\n</th>\n\n</tr>\n\n<tr>\n\n<td>\n\n</td>\n\n</tr>\n\n<tr>\n\n<td>\n\n<empty />\n\n</td>\n\n</tr>\n\n</table>\n",
    );
}

#[test]
fn 코드_안에_울타리가_있으면_울타리를_더_길게_쓴다() {
    본문은_이렇게_적힌다(
        json!([
            코드(Some("markdown"), "```rust\nfn main() {}\n```"),
            코드(None, "빈 줄로 끝난다\n"),
        ]),
        "````markdown\n```rust\nfn main() {}\n```\n````\n\n```\n빈 줄로 끝난다\n\n```\n",
    );
    본문은_이렇게_적힌다(
        json!([문단(json!([
            서식(&["code"], "a`b"),
            글자(" "),
            서식(&["code"], "`")
        ]))]),
        "``a`b`` `` ` ``\n",
    );
}

#[test]
fn 코드_블록의_줄_끝은_종류와_상관없이_줄바꿈_하나다() {
    본문은_이렇게_적힌다(
        json!([코드(None, "하나\r\n둘\r셋\n넷")]),
        "```\n하나\n둘\n셋\n넷\n```\n",
    );
}

#[test]
fn 번호_목록은_첫_항목의_숫자부터_세고_적을_수_없는_숫자는_태그로_적는다() {
    본문은_이렇게_적힌다(
        json!([번호_목록(9, json!([항목("아홉"), 항목("열")]))]),
        "9. 아홉\n10. 열\n",
    );
    본문은_이렇게_적힌다(
        json!([번호_목록(-1, json!([항목("영하"), 항목("영")]))]),
        "<ol start=\"-1\">\n\n<li>\n\n영하\n\n</li>\n\n<li>\n\n영\n\n</li>\n\n</ol>\n",
    );
    본문은_이렇게_적힌다(
        json!([번호_목록(
            999_999_999,
            json!([항목("아홉 자리"), 항목("열 자리")])
        )]),
        "<ol start=\"999999999\">\n\n<li>\n\n아홉 자리\n\n</li>\n\n<li>\n\n열 자리\n\n</li>\n\n</ol>\n",
    );
}

#[test]
fn 이웃한_같은_종류의_목록은_표시를_바꿔_따로_적는다() {
    본문은_이렇게_적힌다(
        json!([
            담는_블록("bulletList", json!([항목("하나")])),
            담는_블록("bulletList", json!([항목("둘")])),
            담는_블록("bulletList", json!([항목("셋")])),
            번호_목록(1, json!([항목("넷")])),
            번호_목록(1, json!([항목("다섯")])),
        ]),
        "- 하나\n\n* 둘\n\n- 셋\n\n1. 넷\n\n1) 다섯\n",
    );
}

#[test]
fn 항목에_딸린_블록은_항목의_글자_자리에_맞춰_들여_쓴다() {
    본문은_이렇게_적힌다(
        json!([번호_목록(
            10,
            json!([
                담는_블록(
                    "listItem",
                    json!([
                        글자_문단("열"),
                        글자_문단("딸린 문단"),
                        코드(None, "a\n\nb")
                    ])
                ),
                담는_블록(
                    "listItem",
                    json!([빈_문단(), 번호_목록(3, json!([항목("안쪽")]))])
                ),
            ])
        )]),
        "10. 열\n\n    딸린 문단\n\n    ```\n    a\n\n    b\n    ```\n\n11. <empty />\n\n    3. 안쪽\n",
    );
}

#[test]
fn 딸린_것이_없는_콜아웃과_들여_쓴_문단도_태그를_남긴다() {
    본문은_이렇게_적힌다(
        json!([
            담는_블록("callout", json!([])),
            담는_블록("nested", json!([글자_문단("혼자")])),
            담는_블록("nested", json!([빈_문단(), 빈_문단()])),
            담는_블록("bulletList", json!([])),
        ]),
        "<callout>\n\n<empty />\n\n</callout>\n\n혼자\n\n<nested>\n\n</nested>\n\n<empty />\n\n<nested>\n\n<empty />\n\n</nested>\n\n<ul>\n\n</ul>\n",
    );
}

#[test]
fn 글자가_markdown_문법으로_읽히지_않게_막는다() {
    for (text, markdown) in [
        ("# 제목이 아니다", "\\# 제목이 아니다\n"),
        ("#태그 그대로", "#태그 그대로\n"),
        ("- 목록이 아니다", "\\- 목록이 아니다\n"),
        ("-5도 그대로", "-5도 그대로\n"),
        (
            "2026. 12. 31. 목록이 아니다",
            "2026\\. 12. 31. 목록이 아니다\n",
        ),
        ("> 인용이 아니다", "\\> 인용이 아니다\n"),
        ("---", "\\---\n"),
        ("줄\n===", "줄\\\n\\===\n"),
        ("가|나\n-|-", "가|나\\\n\\-|-\n"),
        ("<callout>", "\\<callout>\n"),
        ("Vec<T> & 2 < 3", "Vec\\<T> & 2 \\< 3\n"),
        ("&amp;와 AT&T", "\\&amp;와 AT&T\n"),
        ("DATABASE_URL _밑줄_", "DATABASE_URL \\_밑줄\\_\n"),
        ("**별** 3~5 `코드`", "\\*\\*별\\*\\* 3\\~5 \\`코드\\`\n"),
        ("[글자](주소) C:\\길", "\\[글자\\](주소) C:\\\\길\n"),
        (" 앞뒤 빈칸 ", "&#32;앞뒤 빈칸&#32;\n"),
        ("가\r나", "가&#13;나\n"),
        ("+ 목록이 아니다", "\\+ 목록이 아니다\n"),
        ("가\n:-:", "가\\\n\\:-:\n"),
        (
            "\u{feff}보이지 않는 첫 글자",
            "&#65279;보이지 않는 첫 글자\n",
        ),
    ] {
        본문은_이렇게_적힌다(json!([글자_문단(text)]), markdown);
    }
}

#[test]
fn 제목_끝의_샵은_닫는_표시로_읽히지_않는다() {
    let 제목 = |text: &str| json!([{ "type": "heading", "attrs": { "level": 1 }, "content": [글자(text)] }]);
    본문은_이렇게_적힌다(제목("C# 이야기 ##"), "# C# 이야기 \\##\n");
    본문은_이렇게_적힌다(제목("C#"), "# C#\n");
}

#[test]
fn 링크_바로_앞의_느낌표는_그림으로_읽히지_않는다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([
            글자("보세요!"),
            링크("https://example.com/a_(b)", "여기")
        ]))]),
        "보세요\\![여기](https://example.com/a_\\(b\\))\n",
    );
}

#[test]
fn 링크_주소의_빈칸과_엔티티는_주소가_바뀌지_않게_적는다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([링크(
            "https://example.com/a b?x=1&amp;y=2",
            "여기"
        )]))]),
        "[여기](https://example.com/a&#32;b?x=1&#38;amp;y=2)\n",
    );
}

#[test]
fn 링크의_글자는_각주나_링크_정의로_읽히지_않는다() {
    let href = "https://example.com";
    본문은_이렇게_적힌다(
        json!([문단(json!([링크(href, "^1")]))]),
        "[\\^1](https://example.com)\n",
    );
    본문은_이렇게_적힌다(
        json!([문단(json!([{ "type": "text", "text": "a]:b", "marks": [
            { "type": "code" },
            { "type": "link", "attrs": { "href": href } }
        ] }]))]),
        "[<code>a\\]:b</code>](https://example.com)\n",
    );
}

#[test]
fn 취소선과_맞닿은_강조는_github도_읽는_자리에서만_기호로_적는다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([
            서식(&["strike"], "옛"),
            서식(&["italic", "code"], "새")
        ]))]),
        "~~옛~~<i>`새`</i>\n",
    );
    본문은_이렇게_적힌다(
        json!([문단(json!([
            서식(&["strike"], "옛"),
            서식(&["italic"], "새")
        ]))]),
        "~~옛~~*새*\n",
    );
}

#[test]
fn 코드의_언어는_울타리와_엔티티로_읽히지_않게_적는다() {
    본문은_이렇게_적힌다(
        json!([코드(Some("a b`&amp;"), "코드")]),
        "```a&#32;b&#96;&#38;amp;\n코드\n```\n",
    );
}

#[test]
fn gfm_표의_역슬래시_뒤_세로줄은_칸을_나누지_않는다() {
    본문은_이렇게_적힌다(
        json!([표(&[&[
            ("tableHeader", json!([글자_문단("a\\|b")])),
            (
                "tableHeader",
                json!([문단(json!([서식(&["code"], "a\\|b")]))])
            ),
        ]])]),
        "| a\\\\&#124;b | <code>a\\\\&#124;b</code> |\n| --- | --- |\n",
    );
}

#[test]
fn 줄바꿈이_든_인라인_코드는_태그로_적는다() {
    본문은_이렇게_적힌다(
        json!([문단(json!([서식(&["code"], "a\nb")]))]),
        "<code>a\\\nb</code>\n",
    );
}
