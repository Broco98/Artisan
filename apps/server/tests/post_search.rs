mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

async fn 고친다(h: &Harness, owner: &Session, post: &Value, title: &str, body: Value) -> Value {
    let id = post["id"].as_str().unwrap();
    let reply = h
        .put(&format!("/api/posts/{id}"))
        .session(owner)
        .json(json!({
            "title": title,
            "body": body,
            "category_id": post["category_id"],
            "version": post["version"],
        }))
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

async fn 초안(h: &Harness, owner: &Session, title: &str, body: Value, category: &str) -> Value {
    let mut created = h.post("/api/posts").session(owner).await.json();
    created["category_id"] = json!(category);
    고친다(h, owner, &created, title, body).await
}

async fn 발행한다(h: &Harness, owner: &Session, post: &Value) -> Value {
    let id = post["id"].as_str().unwrap();
    let reply = h
        .post(&format!("/api/posts/{id}/publish"))
        .session(owner)
        .json(json!({ "version": post["version"] }))
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

async fn 공개_글(
    h: &Harness,
    owner: &Session,
    title: &str,
    body: Value,
    category: &str,
) -> Value {
    let post = 초안(h, owner, title, body, category).await;
    발행한다(h, owner, &post).await
}

fn 문서(blocks: Value) -> Value {
    json!({ "type": "doc", "content": blocks })
}

fn 본문(text: &str) -> Value {
    문서(json!([{ "type": "paragraph", "content": [{ "type": "text", "text": text }] }]))
}

async fn 찾은_글(h: &Harness, query: &str) -> Vec<String> {
    let reply = h.get(&format!("/posts?{query}")).await;
    assert_eq!(reply.status, StatusCode::OK, "{query}");
    let page = reply.page();
    let titles = page.texts("main .post-item h3");
    assert_eq!(
        page.texts("main .list-head .count"),
        [titles.len().to_string()],
        "{query}"
    );
    titles
}

#[sqlx::test]
async fn 검색은_공개_글의_제목과_본문에서_대소문자를_가리지_않고_찾는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, "Rust 첫걸음", 본문("소유권"), &category).await;
    공개_글(&h, &owner, "서버 이야기", 본문("rust로 만든다"), &category).await;
    공개_글(
        &h,
        &owner,
        "코드 모음",
        문서(json!([{
            "type": "codeBlock",
            "attrs": { "language": "sql" },
            "content": [{ "type": "text", "text": "SELECT 1" }],
        }])),
        &category,
    )
    .await;
    공개_글(&h, &owner, "산책", 본문("날이 좋다"), &category).await;

    assert_eq!(찾은_글(&h, "q=RUST").await, ["서버 이야기", "Rust 첫걸음"]);
    assert_eq!(찾은_글(&h, "q=select").await, ["코드 모음"]);
    assert_eq!(찾은_글(&h, "q=소유권").await, ["Rust 첫걸음"]);
    assert_eq!(
        찾은_글(&h, "q=rust&sort=old").await,
        ["Rust 첫걸음", "서버 이야기"]
    );
}

#[sqlx::test]
async fn 띄어_쓴_검색어는_제목과_본문에_낱말이_모두_있는_글을_찾는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, "백업", 본문("세션도 되살아난다"), &category).await;
    공개_글(&h, &owner, "백업 순서", 본문("파일을 옮긴다"), &category).await;

    assert_eq!(찾은_글(&h, "q=세션++백업").await, ["백업"]);
    assert_eq!(찾은_글(&h, "q=백업").await, ["백업 순서", "백업"]);
}

#[sqlx::test]
async fn 발행하지_않은_수정과_초안과_비공개_글과_남의_글은_검색되지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let theirs = 카테고리(&h, &other.owner, "남의 카테고리").await;
    let public = 공개_글(&h, &owner, "공개한 제목", 본문("예전 문장"), &category).await;
    let edited = 고친다(&h, &owner, &public, "고친 제목", 본문("비밀 문장")).await;
    초안(&h, &owner, "초안", 본문("비밀 초안"), &category).await;
    let private = 공개_글(&h, &owner, "내린 글", 본문("비밀 글"), &category).await;
    let reply = h
        .post(&format!(
            "/api/posts/{}/unpublish",
            private["id"].as_str().unwrap()
        ))
        .session(&owner)
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    공개_글(&h, &other.owner, "남의 글", 본문("비밀 남의 글"), &theirs).await;

    assert!(찾은_글(&h, "q=비밀").await.is_empty());
    assert!(찾은_글(&h, "q=고친").await.is_empty());
    assert_eq!(찾은_글(&h, "q=예전").await, ["공개한 제목"]);

    발행한다(&h, &owner, &edited).await;

    assert_eq!(찾은_글(&h, "q=비밀").await, ["고친 제목"]);
    assert!(찾은_글(&h, "q=예전").await.is_empty());
}

#[sqlx::test]
async fn 검색어의_기호는_글자_그대로_찾고_화면에_안전하게_보인다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, "할인", 본문("100% 확실한 post_id"), &category).await;
    공개_글(&h, &owner, "보통", 본문("1000 postXid"), &category).await;

    assert_eq!(찾은_글(&h, "q=100%25").await, ["할인"]);
    assert_eq!(찾은_글(&h, "q=post_id").await, ["할인"]);
    assert!(찾은_글(&h, "q=%5C").await.is_empty());
    assert_eq!(찾은_글(&h, "q=%00할인%0A").await, ["할인"]);

    let page = h
        .get("/posts?q=%22%3E%3Cscript%3Ealert(1)%3C/script%3E")
        .await
        .page();

    let typed = "\"><script>alert(1)</script>";
    assert!(!page.source.contains(typed), "{}", page.source);
    assert_eq!(page.attrs("main input[name='q']", "value"), [typed]);
    assert_eq!(
        page.texts("main .empty"),
        [format!("‘{typed}’에 맞는 글이 없어요.")]
    );
}

#[sqlx::test]
async fn 검색_결과의_정렬과_더_보기는_검색어를_이어_가고_지우기는_전체_글로_간다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    카테고리(&h, &owner, "일상").await;
    for n in 1..=21 {
        공개_글(
            &h,
            &owner,
            &format!("글 {n}"),
            본문("C++ & 러스트"),
            &category,
        )
        .await;
    }
    공개_글(&h, &owner, "산책", 본문("날이 좋다"), &category).await;
    let word = "q=C%2B%2B+%26";

    let first = h
        .get(&format!("/posts?{word}&sort=old&view=card"))
        .await
        .page();
    let second = h
        .get(&format!("/posts?{word}&page=2&sort=old&view=card"))
        .await
        .page();

    assert_eq!(first.texts("h1"), ["검색 결과"]);
    assert_eq!(first.texts("main .list-head .count"), ["21"]);
    assert_eq!(first.attrs("main input[name='q']", "value"), ["C++ &"]);
    assert_eq!(first.attrs("main input[name='sort']", "value"), ["old"]);
    assert_eq!(
        first
            .attrs("main input[name='view']:not([disabled])", "value")
            .len(),
        1
    );
    assert_eq!(
        first.attrs("a[data-more-link]", "href"),
        [format!("/posts?{word}&page=2&sort=old&view=card")]
    );
    assert_eq!(
        first.attrs("main a.sort", "href"),
        [format!("/posts?{word}&view=card")]
    );
    assert_eq!(
        first.attrs("main .view-switch a", "href"),
        [
            format!("/posts?{word}&sort=old"),
            format!("/posts?{word}&sort=old&view=card")
        ]
    );
    assert_eq!(
        first.attrs("main a.search-clear", "href"),
        ["/posts?sort=old&view=card"]
    );
    assert_eq!(second.texts("main .post-item h3"), ["글 21"]);
    assert_eq!(second.texts(".end-mark"), ["21편을 모두 봤어요"]);
    assert_eq!(
        h.get(&format!("/posts?{word}&page=3")).await.status,
        StatusCode::NOT_FOUND
    );
}

#[sqlx::test]
async fn 빈_검색어는_전체_글을_보이고_검색창은_공개_글이_있는_전체_글에만_있다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    assert!(
        h.get("/posts?q=없음")
            .await
            .page()
            .attrs("main form", "action")
            .is_empty()
    );
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, "첫 글", 본문("하나"), &category).await;

    for path in ["/posts", "/posts?q=", "/posts?q=+%20"] {
        let page = h.get(path).await.page();
        assert_eq!(page.texts("h1"), ["전체 글"], "{path}");
        assert_eq!(page.texts("main .post-item h3"), ["첫 글"], "{path}");
        assert_eq!(page.attrs("main form", "action"), ["/posts"], "{path}");
        assert!(
            page.attrs("main a.search-clear", "href").is_empty(),
            "{path}"
        );
    }
    let page = h.get("/categories/1").await.page();
    assert!(page.attrs("main form", "action").is_empty());
}

#[sqlx::test]
async fn 아주_긴_검색어는_앞_100자까지만_찾는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, "긴 글", 본문(&"가".repeat(100)), &category).await;

    let word = "가".repeat(500);

    assert_eq!(찾은_글(&h, &format!("q={word}")).await, ["긴 글"]);
}
