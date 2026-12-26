mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

fn 글_주소(post: &Value) -> String {
    format!("/api/posts/{}", post["id"].as_str().unwrap())
}

#[sqlx::test]
async fn 지원하는_모든_블록과_글자_서식이_든_글을_저장하면_받아들이고_그대로_돌려준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;
    let body = fixture("all-blocks.json");

    let saved = h
        .put(&글_주소(&post))
        .session(&owner)
        .json(json!({ "title": "모든 블록", "body": body, "version": post["version"] }))
        .await;

    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    let reopened = h.get(&글_주소(&post)).session(&owner).await.json();
    assert_eq!(reopened["body"], body);
}

async fn 저장하지_못한다(h: &Harness, owner: &Session, post: &Value, body: Value) {
    let reply = h
        .put(&글_주소(post))
        .session(owner)
        .json(json!({ "title": "고친 제목", "body": body, "version": post["version"] }))
        .await;
    assert_eq!(
        reply.status,
        StatusCode::BAD_REQUEST,
        "{body}: {}",
        reply.text()
    );
    assert_eq!(reply.error_code(), "validation", "{body}");
    let now = h.get(&글_주소(post)).session(owner).await.json();
    assert_eq!(&now, post, "거절한 저장은 글을 바꾸지 않는다: {body}");
}

fn 문서(blocks: Value) -> Value {
    json!({ "type": "doc", "content": blocks })
}

fn 문단(text: &str) -> Value {
    json!({ "type": "paragraph", "content": [{ "type": "text", "text": text }] })
}

fn 제목(text: &str) -> Value {
    json!({ "type": "heading", "attrs": { "level": 2 }, "content": [{ "type": "text", "text": text }] })
}

fn 항목(content: Value) -> Value {
    json!({ "type": "listItem", "content": content })
}

fn 글머리_목록(items: Value) -> Value {
    json!({ "type": "bulletList", "content": items })
}

const 블록을_담는_노드: [&str; 4] = ["listItem", "blockquote", "callout", "nested"];

fn 담는_블록(kind: &str, content: Value) -> Value {
    let node = json!({ "type": kind, "content": content });
    if kind == "listItem" {
        글머리_목록(json!([node]))
    } else {
        node
    }
}

#[sqlx::test]
async fn 항목과_인용과_콜아웃과_들여_쓴_문단은_첫_문단_아래에_어떤_블록이든_담는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    for kind in 블록을_담는_노드 {
        let 안의_블록 =
            블록을_담는_노드.map(|inner| 담는_블록(inner, json!([문단("더 안쪽")])));
        let mut content = vec![문단("첫 줄"), 문단("둘째 문단"), 제목("제목")];
        content.extend(안의_블록);
        content.extend([
            json!({ "type": "codeBlock", "attrs": { "language": null } }),
            json!({ "type": "horizontalRule" }),
            표(json!([{ "type": "tableRow", "content": [보통_칸("칸")] }]))["content"][0].clone(),
        ]);
        let post = 새_초안(&h, &owner).await;

        let saved = h
            .put(&글_주소(&post))
            .session(&owner)
            .json(json!({
                "title": kind,
                "body": 문서(json!([담는_블록(kind, json!(content))])),
                "version": post["version"],
            }))
            .await;

        assert_eq!(saved.status, StatusCode::OK, "{kind}: {}", saved.text());
    }
}

#[sqlx::test]
async fn 블록을_담는_블록은_언제나_문단으로_시작한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    for kind in 블록을_담는_노드 {
        let 제목으로_시작 = json!([제목("제목"), 문단("문단")]);
        let 목록으로_시작 = json!([글머리_목록(json!([항목(json!([문단("안")]))]))]);
        let 맨_글자 = json!([{ "type": "text", "text": "글자" }]);
        for content in [제목으로_시작, 목록으로_시작, 맨_글자] {
            let body = 문서(json!([담는_블록(kind, content)]));
            저장하지_못한다(&h, &owner, &post, body).await;
        }
        let 안의_모르는_블록 = json!([문단("첫 줄"), { "type": "details" }]);
        let body = 문서(json!([담는_블록(kind, 안의_모르는_블록)]));
        저장하지_못한다(&h, &owner, &post, body).await;
    }
}

#[sqlx::test]
async fn 빈_항목과_빈_들여_쓴_문단은_거절하고_예전에_받던_빈_인용과_콜아웃은_계속_받는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    for kind in ["listItem", "nested"] {
        저장하지_못한다(&h, &owner, &post, 문서(json!([담는_블록(kind, json!([]))]))).await;
    }

    let body = 문서(json!([
        담는_블록("blockquote", json!([])),
        담는_블록("callout", json!([])),
    ]));
    let saved = h
        .put(&글_주소(&post))
        .session(&owner)
        .json(json!({ "title": "빈 상자", "body": body, "version": post["version"] }))
        .await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
}

#[sqlx::test]
async fn 목록에는_항목만_두고_항목은_목록_안에만_둔다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    let 목록_안의_문단 = 문서(json!([글머리_목록(json!([문단("항목 아님")]))]));
    let 목록_밖의_항목 = 문서(json!([항목(json!([문단("항목")]))]));
    let 글자인_첫_번호 = 문서(json!([{
        "type": "orderedList",
        "attrs": { "start": "셋" },
        "content": [항목(json!([문단("항목")]))]
    }]));

    for body in [목록_안의_문단, 목록_밖의_항목, 글자인_첫_번호] {
        저장하지_못한다(&h, &owner, &post, body).await;
    }
}

#[sqlx::test]
async fn 코드_블록에는_서식_없는_글자만_두고_언어는_글자다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    let 코드 = |attrs: Value, content: Value| {
        문서(json!([{ "type": "codeBlock", "attrs": attrs, "content": content }]))
    };
    let 굵은_코드 = 코드(
        json!({ "language": "rust" }),
        json!([{ "type": "text", "text": "fn", "marks": [{ "type": "bold" }] }]),
    );
    let 링크_건_코드 = 코드(
        json!({ "language": null }),
        json!([{ "type": "text", "text": "주소", "marks": [{ "type": "link", "attrs": { "href": "https://example.com" } }] }]),
    );
    let 코드_안의_줄바꿈_노드 = 코드(
        json!({ "language": null }),
        json!([{ "type": "text", "text": "한 줄" }, { "type": "hardBreak" }]),
    );
    let 코드_안의_문단 = 코드(json!({ "language": null }), json!([문단("문단")]));
    let 숫자인_언어 = 코드(
        json!({ "language": 3 }),
        json!([{ "type": "text", "text": "x" }]),
    );

    for body in [
        굵은_코드,
        링크_건_코드,
        코드_안의_줄바꿈_노드,
        코드_안의_문단,
        숫자인_언어,
    ] {
        저장하지_못한다(&h, &owner, &post, body).await;
    }
}

fn 표(rows: Value) -> Value {
    문서(json!([{ "type": "table", "content": rows }]))
}

fn 칸(attrs: Value, content: Value) -> Value {
    json!({ "type": "tableCell", "attrs": attrs, "content": content })
}

fn 보통_칸(text: &str) -> Value {
    칸(
        json!({ "colspan": 1, "rowspan": 1, "colwidth": null }),
        json!([문단(text)]),
    )
}

#[sqlx::test]
async fn 표_칸에는_문단만_두고_칸을_합칠_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;
    let 행 = |cells: Value| json!({ "type": "tableRow", "content": cells });
    let 보통_속성 = json!({ "colspan": 1, "rowspan": 1, "colwidth": null });

    let 칸_안의_목록 = 표(json!([행(json!([칸(
        보통_속성.clone(),
        json!([글머리_목록(json!([항목(json!([문단("항목")]))]))])
    )]))]));
    let 칸_안의_제목 = 표(json!([행(json!([칸(
        보통_속성.clone(),
        json!([제목("제목")])
    )]))]));
    let 가로로_합친_칸 = 표(json!([
        행(json!([칸(
            json!({ "colspan": 2, "rowspan": 1, "colwidth": null }),
            json!([문단("합친 칸")])
        )])),
        행(json!([보통_칸("아래 하나"), 보통_칸("아래 둘")]))
    ]));
    let 세로로_합친_칸 = 표(json!([
        행(json!([
            칸(
                json!({ "colspan": 1, "rowspan": 2, "colwidth": null }),
                json!([문단("합친 칸")])
            ),
            보통_칸("오른쪽 위")
        ])),
        행(json!([보통_칸("오른쪽 아래")]))
    ]));
    let 행_없이_칸 = 표(json!([보통_칸("칸")]));
    let 행_안의_문단 = 표(json!([행(json!([문단("칸 아님")]))]));
    let 표_밖의_행 = 문서(json!([행(json!([보통_칸("칸")]))]));

    for body in [
        칸_안의_목록,
        칸_안의_제목,
        가로로_합친_칸,
        세로로_합친_칸,
        행_없이_칸,
        행_안의_문단,
        표_밖의_행,
    ] {
        저장하지_못한다(&h, &owner, &post, body).await;
    }
}

#[sqlx::test]
async fn 지원하지_않는_블록은_여전히_거절한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    let 스펙_범위_밖의_블록 = ["details", "taskList", "mathematics", "youtube"];
    let 켜지_않은_tiptap_노드 = ["mention", "emoji"];
    for kind in 스펙_범위_밖의_블록.into_iter().chain(켜지_않은_tiptap_노드) {
        let body = 문서(json!([{ "type": kind, "content": [문단("안")] }]));
        저장하지_못한다(&h, &owner, &post, body).await;
    }
    let 구분선_안의_글자 = 문서(
        json!([{ "type": "horizontalRule", "content": [{ "type": "text", "text": "선" }] }]),
    );
    저장하지_못한다(&h, &owner, &post, 구분선_안의_글자).await;
}
