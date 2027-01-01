use artisan_server::content;
use serde_json::{Value, json};

fn 원본(markdown: &str) -> Result<Value, String> {
    content::read_markdown(markdown)
        .and_then(|read| read.with_image_sizes(|_| None))
        .and_then(|body| body.to_new_body())
        .map_err(|e| e.to_string())
}

#[track_caller]
fn 이렇게_읽힌다(markdown: &str, blocks: Value) {
    assert_eq!(
        원본(markdown),
        Ok(json!({ "type": "doc", "content": blocks })),
        "{markdown}"
    );
}

#[track_caller]
fn 거절한다(markdown: &str, line: usize, reason: &str) {
    let problem = match 원본(markdown) {
        Ok(body) => panic!("받아들였다: {markdown:?}\n{body}"),
        Err(problem) => problem,
    };
    let shown: String = markdown.chars().take(200).collect();
    assert!(
        problem.starts_with(&format!("본문 {line}번째 줄: ")) && problem.contains(reason),
        "{shown:?}: {problem}"
    );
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

fn 문단(content: Value) -> Value {
    json!({ "type": "paragraph", "content": content })
}

fn 글자_문단(text: &str) -> Value {
    문단(json!([글자(text)]))
}

fn 담는_블록(kind: &str, content: Value) -> Value {
    json!({ "type": kind, "content": content })
}

fn 항목(text: &str) -> Value {
    담는_블록("listItem", json!([글자_문단(text)]))
}

#[test]
fn 서버가_내주지_않는_모양도_commonmark와_gfm이면_읽는다() {
    for (markdown, blocks) in [
        (
            "첫 줄\n이어진 줄  \n바꾼 줄\r\n끝",
            json!([문단(json!([
                글자("첫 줄 이어진 줄"),
                { "type": "hardBreak" },
                글자("바꾼 줄 끝"),
            ]))]),
        ),
        (
            "제목\n===\n\n둘째\n---\n\n### 셋째 ###",
            json!([
                { "type": "heading", "attrs": { "level": 1 }, "content": [글자("제목")] },
                { "type": "heading", "attrs": { "level": 2 }, "content": [글자("둘째")] },
                { "type": "heading", "attrs": { "level": 3 }, "content": [글자("셋째")] },
            ]),
        ),
        (
            "+ 하나\n+ 둘\n\n    딸린 문단",
            json!([담는_블록(
                "bulletList",
                json!([
                    항목("하나"),
                    담는_블록("listItem", json!([글자_문단("둘"), 글자_문단("딸린 문단")])),
                ])
            )]),
        ),
        (
            "__굵게__ _기울임_ &lt;&nbsp; <https://a.com> <a@b.c>",
            json!([문단(json!([
                서식(&["bold"], "굵게"),
                글자(" "),
                서식(&["italic"], "기울임"),
                글자(" <\u{a0} "),
                링크("https://a.com", "https://a.com"),
                글자(" "),
                링크("mailto:a@b.c", "a@b.c"),
            ]))]),
        ),
        (
            "https://a.com 은 글자다",
            json!([글자_문단("https://a.com 은 글자다")]),
        ),
        (
            "~~~js\nlet a\n~~~\n\n    들여 쓴 코드",
            json!([
                { "type": "codeBlock", "attrs": { "language": "js" }, "content": [글자("let a")] },
                { "type": "codeBlock", "attrs": { "language": null }, "content": [글자("들여 쓴 코드")] },
            ]),
        ),
        (
            "|가|나|\n|-|-|\n|하나|\n",
            json!([담는_블록(
                "table",
                json!([
                    담는_블록(
                        "tableRow",
                        json!([
                            담는_블록("tableHeader", json!([글자_문단("가")])),
                            담는_블록("tableHeader", json!([글자_문단("나")])),
                        ])
                    ),
                    담는_블록(
                        "tableRow",
                        json!([
                            담는_블록("tableCell", json!([글자_문단("하나")])),
                            담는_블록("tableCell", json!([{ "type": "paragraph" }])),
                        ])
                    ),
                ])
            )]),
        ),
        (
            ">\n\n<ol>\n<li>\n\n하나\n\n</li>\n</ol>\n\n<empty/>\n\n가<br/>나",
            json!([
                담는_블록("blockquote", json!([{ "type": "paragraph" }])),
                { "type": "orderedList", "attrs": { "start": 1 }, "content": [항목("하나")] },
                { "type": "paragraph" },
                문단(json!([글자("가"), { "type": "hardBreak" }, 글자("나")])),
            ]),
        ),
    ] {
        이렇게_읽힌다(markdown, blocks);
    }
}

#[test]
fn 줄_끝이_cr이어도_글이_사라지지_않고_줄을_바르게_센다() {
    이렇게_읽힌다(
        "    코드\n\n\r뒤",
        json!([
            { "type": "codeBlock", "attrs": { "language": null }, "content": [글자("코드")] },
            글자_문단("뒤"),
        ]),
    );
    이렇게_읽힌다(
        "<callout>\r\r글\r\r</callout>\r",
        json!([담는_블록("callout", json!([글자_문단("글")]))]),
    );
    거절한다("글\r\r둘\r\r#### 넷", 5, "세 단계까지");
    거절한다("글\r\n\r\n#### 넷", 3, "세 단계까지");
}

#[test]
fn 줄바꿈의_서식은_원본에서도_줄바꿈에_남는다() {
    이렇게_읽힌다(
        "**앞\\\n뒤**",
        json!([문단(json!([
            서식(&["bold"], "앞"),
            { "type": "hardBreak", "marks": [{ "type": "bold" }] },
            서식(&["bold"], "뒤"),
        ]))]),
    );
}

#[test]
fn 짝이_맞지_않거나_자리가_틀린_태그는_거절한다() {
    for (markdown, line, reason) in [
        (
            "글\n\n</callout>",
            3,
            "짝이 맞지 않는 닫는 태그다: </callout>",
        ),
        ("> </nested>", 1, "짝이 맞지 않는 닫는 태그다: </nested>"),
        (
            "<callout>\n\n글\n\n</nested>",
            1,
            "닫히지 않은 태그다: <callout>",
        ),
        (
            "- 항목\n\n  <callout>\n\n  글\n\n</callout>",
            3,
            "닫히지 않은 태그다: <callout>",
        ),
        ("글</u>", 1, "짝이 맞지 않는 닫는 태그다: </u>"),
        ("<b><i>글</b></i>", 1, "짝이 맞지 않는 닫는 태그다: </b>"),
        ("**<u>글**</u>", 1, "닫히지 않은 태그다: <u>"),
        ("<callout>\n글\n\n</callout>", 2, "앞뒤 줄을 비운다: 글"),
        (
            "글\n<callout>\n\n글\n\n</callout>",
            2,
            "앞뒤 줄을 비운다: <callout>",
        ),
        ("<td>글</td>", 1, "앞뒤 줄을 비운다: <td>글</td>"),
        ("<u>\n글\n</u>", 1, "글자와 같은 줄에 둔다: <u>"),
        ("<li>\n\n글\n\n</li>", 1, "<li>를 둘 수 없는 자리다"),
        ("<ul>\n\n글\n\n</ul>", 3, "<ul> 안에는 <li>만 둔다"),
        (
            "<table>\n\n<td>\n\n</td>\n\n</table>",
            3,
            "<table> 안에는 <tr>만 둔다",
        ),
        (
            "<table>\n\n<tr>\n\n글\n\n</tr>\n\n</table>",
            5,
            "<tr> 안에는 <th>, <td>만 둔다",
        ),
        (
            "<table>\n\n<tr>\n\n<td>\n\n- 목록\n\n</td>\n\n</tr>\n\n</table>",
            7,
            "표 칸에는 문단만",
        ),
        (
            "# 제목\n\n<nested>\n\n글\n\n</nested>",
            3,
            "바로 앞에는 문단이",
        ),
        (
            "<callout>\n\n- 목록\n\n</callout>",
            3,
            "콜아웃의 첫머리는 문단",
        ),
        ("> # 제목", 1, "인용의 첫머리는 문단"),
        ("- ```\n  코드\n  ```", 1, "목록 항목의 첫머리는 문단"),
    ] {
        거절한다(markdown, line, reason);
    }
}

#[test]
fn 담을_자리가_없는_것은_말없이_버리지_않고_거절한다() {
    for (markdown, line, reason) in [
        (
            "<callout type=\"warning\">\n\n글\n\n</callout>",
            1,
            "둘 수 없는 속성이다",
        ),
        ("<u class=\"a\">글</u>", 1, "둘 수 없는 속성이다"),
        ("<ol start=\"일\">\n\n</ol>", 1, "start는 정수다"),
        ("|가|\n|:-:|\n", 1, "정렬을 둘 수 없다"),
        ("|가|\n|-|\n|하나|둘|\n", 3, "머리보다 칸이 많다"),
        (
            "<table>\n\n<tr>\n\n<th rowspan=\"2\">\n\n글\n\n</th>\n\n</tr>\n\n</table>",
            5,
            "칸을 합친 표",
        ),
        ("글\n\n[](https://a.com)", 3, "글자가 없는 링크다"),
        ("[글](https://a.com \"제목\")", 1, "제목을 둘 수 없다"),
        (
            "[글][가]\n\n[가]: https://a.com",
            3,
            "링크 정의는 읽지 않는다",
        ),
        (
            "앞 ![](/media/a.png)",
            1,
            "이 블로그에 올린 그림의 주소가 아니다",
        ),
        ("Vec<T>를 쓴다", 1, "모르는 태그다: <T>. 글자로 적으려면"),
        ("글\n\n\u{0}", 3, "U+0000"),
        ("글\n\n<ul>\n\n</ul>", 3, "항목이 없는 목록"),
        (
            "글\n\n<table>\n\n<tr>\n\n<td>\n\n</td>\n\n</tr>\n\n</table>",
            3,
            "빈 칸에는 <empty />를 적는다",
        ),
    ] {
        거절한다(markdown, line, reason);
    }
}

#[test]
fn 그림은_문단에_혼자_두고_캡션은_글자만이다() {
    const IMAGE: &str =
        "/media/6807e958f8b7d049bed4f20c9285c3481c043a8042eed28dff3c12efdc957d53.png";
    for (markdown, reason) in [
        (format!("앞 ![]({IMAGE})"), "문단에 혼자 둔다"),
        (format!("![]({IMAGE}) 뒤"), "문단에 혼자 둔다"),
        (format!("![]({IMAGE})\n![]({IMAGE})"), "문단에 혼자 둔다"),
        (format!("# ![]({IMAGE})"), "문단에 혼자 둔다"),
        (format!("|![]({IMAGE})|\n|-|"), "문단에 혼자 둔다"),
        (format!("[![]({IMAGE})](https://a.com)"), "문단에 혼자 둔다"),
        (format!("![**굵게**]({IMAGE})"), "서식을 둘 수 없다"),
        (format!("![<u>밑줄</u>]({IMAGE})"), "서식을 둘 수 없다"),
        (format!("![]({IMAGE} \"제목\")"), "제목을 둘 수 없다"),
        (format!("- ![]({IMAGE})"), "첫머리는 문단"),
    ] {
        거절한다(&markdown, 1, reason);
    }
}

#[test]
fn 아무리_깊거나_커도_넘치지_않고_줄과_까닭을_알린다() {
    const MANY: usize = 30_000;
    for (markdown, line, reason) in [
        ("> ".repeat(MANY), 1, "너무 깊이 겹쳤다"),
        ("1. ".repeat(MANY), 1, "너무 깊이 겹쳤다"),
        ("<callout>\n\n".repeat(MANY), 125, "너무 깊이 겹쳤다"),
        (
            "<ul>\n\n<li>\n\n가\n\n".repeat(MANY),
            187,
            "너무 깊이 겹쳤다",
        ),
        ("<b>".repeat(MANY), 1, "닫히지 않은 태그다: <b>"),
        (
            format!(
                "[{}](https://a.com/{})",
                "**가**나".repeat(MANY),
                "a".repeat(MANY)
            ),
            1,
            "주소가 너무 길다",
        ),
        (
            "*가* 나 ".repeat(MANY) + "\n\n끝",
            1,
            "담을 수 있는 크기를 넘는다",
        ),
        (
            "**가** 나\n\n".repeat(MANY),
            33_897,
            "담을 수 있는 크기를 넘는다",
        ),
        (
            "<empty />\n\n".repeat(100_000),
            190_473,
            "담을 수 있는 크기를 넘는다",
        ),
        (
            format!(
                "글\n\n{}|\n{}|\n{}",
                "|가".repeat(362),
                "|-".repeat(362),
                "가\n".repeat(726)
            ),
            3,
            "빈 칸이 너무 많다",
        ),
        (
            format!(
                "> {}|\n> {}|\n{}\n",
                "|가".repeat(100),
                "|-".repeat(100),
                "> 가\n".repeat(400)
            )
            .repeat(3),
            807,
            "빈 칸이 너무 많다",
        ),
    ] {
        거절한다(&markdown, line, reason);
    }
    assert!(
        원본(&"*가 ".repeat(MANY)).is_ok(),
        "닫히지 않은 강조는 글자다"
    );
}
