mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

const ALL_BLOCKS_MARKDOWN: &str = include_str!("fixtures/all-blocks.md");

fn 주소(post: &Value) -> String {
    format!("/api/posts/{}", post["id"].as_str().unwrap())
}

fn 마크다운_주소(post: &Value) -> String {
    format!("{}/markdown", 주소(post))
}

#[sqlx::test]
async fn 글을_markdown으로_읽으면_제목과_카테고리의_경로와_표지와_상태와_version이_함께_온다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let study = 카테고리(&h, &owner, "공부").await;
    let dev = 하위_카테고리(&h, &owner, "개발", &study).await;
    let post = 새_초안(&h, &owner).await;
    let saved = 글을_저장한다(
        &h,
        &owner,
        &post,
        json!({
            "title": "모든 블록",
            "body": fixture("all-blocks.json"),
            "category_id": dev,
            "cover": "/covers/sea.svg",
        }),
    )
    .await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    let saved = saved.json();

    let reply = h.get(&마크다운_주소(&post)).session(&owner).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(
        reply.json(),
        json!({
            "id": post["id"],
            "state": "draft",
            "title": "모든 블록",
            "category": "공부/개발",
            "cover": "/covers/sea.svg",
            "version": saved["version"],
            "markdown": ALL_BLOCKS_MARKDOWN,
        })
    );
    assert_eq!(
        h.get(&주소(&post)).session(&owner).await.json(),
        saved,
        "관리 화면이 쓰는 응답은 그대로다"
    );
}

#[sqlx::test]
async fn 카테고리와_표지가_없는_새_초안은_빈_문단_하나로_읽힌다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;

    let read = h.get(&마크다운_주소(&post)).session(&owner).await.json();

    assert_eq!(read["category"], Value::Null);
    assert_eq!(read["cover"], Value::Null);
    assert_eq!(read["markdown"], "<empty />\n");
}

#[sqlx::test]
async fn 공개_글은_발행본이_아니라_고치는_중인_내용을_markdown으로_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let dev = 카테고리(&h, &owner, "개발").await;
    let post = 새_초안(&h, &owner).await;
    let edit = |body: Value| json!({ "title": "공개할 글", "body": body, "category_id": dev });
    let saved = 글을_저장한다(&h, &owner, &post, edit(글자_본문(3)))
        .await
        .json();
    let published = 발행한다(&h, &owner, &saved).await.json();
    let edited = 글을_저장한다(&h, &owner, &published, edit(글자_본문(5)))
        .await
        .json();

    let read = h.get(&마크다운_주소(&post)).session(&owner).await.json();

    assert_eq!(read["state"], "public");
    assert_eq!(read["category"], "개발");
    assert_eq!(read["version"], edited["version"]);
    assert_eq!(
        read["markdown"]
            .as_str()
            .unwrap()
            .trim_end()
            .chars()
            .count(),
        5
    );
}

#[sqlx::test]
async fn 로그인하지_않으면_초안도_비공개_글도_공개_글도_markdown으로_읽지_못한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let dev = 카테고리(&h, &owner, "개발").await;
    let secret = json!({ "type": "doc", "content": [
        { "type": "paragraph", "content": [{ "type": "text", "text": "나만 보는 말" }] }
    ] });
    let post = 새_초안(&h, &owner).await;
    let saved = 글을_저장한다(
        &h,
        &owner,
        &post,
        json!({ "title": "나만 보기", "body": secret, "category_id": dev }),
    )
    .await
    .json();
    let path = 마크다운_주소(&post);
    let 막힌다 = async |state: &str| {
        let now = h.get(&주소(&post)).session(&owner).await.json();
        assert_eq!(now["state"], state);
        let reply = h.get(&path).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{state}");
        assert_eq!(reply.error_code(), "unauthorized", "{state}");
        assert!(!reply.text().contains("나만 보는 말"), "{}", reply.text());
    };

    막힌다("draft").await;
    발행한다(&h, &owner, &saved).await;
    막힌다("public").await;
    let hidden = 비공개로_바꾼다(&h, &owner, &post).await;
    assert_eq!(hidden.status, StatusCode::OK, "{}", hidden.text());
    막힌다("private").await;
    for reader_path in ["/posts/1/markdown", "/posts/1.md"] {
        let reply = h.get(reader_path).await;
        assert_eq!(reply.status, StatusCode::NOT_FOUND, "{reader_path}");
    }
}

#[sqlx::test]
async fn 다른_블로그의_글과_없는_글은_markdown으로도_not_found다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let post = 새_초안(&h, &owner).await;

    let others = h.get(&마크다운_주소(&post)).session(&other.owner).await;
    let missing = h
        .get("/api/posts/01936f1e-0000-7000-8000-000000000000/markdown")
        .session(&owner)
        .await;

    for reply in [others, missing] {
        assert_eq!(reply.status, StatusCode::NOT_FOUND, "{}", reply.text());
        assert_eq!(reply.error_code(), "not_found");
    }
}
