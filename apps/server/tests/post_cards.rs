mod support;

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

fn 문단(text: &str) -> Value {
    json!({ "type": "paragraph", "content": [{ "type": "text", "text": text }] })
}

fn 그림(image: &Value) -> Value {
    json!({
        "type": "figure",
        "attrs": {
            "src": image["url"],
            "width": image["width"],
            "height": image["height"],
            "caption": "",
        }
    })
}

fn 본문(blocks: Vec<Value>) -> Value {
    json!({ "type": "doc", "content": blocks })
}

async fn 공개_글(
    h: &Harness,
    owner: &Session,
    title: &str,
    body: Value,
    category: &str,
) -> Value {
    let created = h.post("/api/posts").session(owner).await.json();
    let id = created["id"].as_str().unwrap();
    let saved = h
        .put(&format!("/api/posts/{id}"))
        .session(owner)
        .json(json!({
            "title": title,
            "body": body,
            "category_id": category,
            "version": created["version"],
        }))
        .await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    let saved = saved.json();
    let published = h
        .post(&format!("/api/posts/{id}/publish"))
        .session(owner)
        .json(json!({ "version": saved["version"] }))
        .await;
    assert_eq!(published.status, StatusCode::OK, "{}", published.text());
    published.json()
}

fn 글자(count: usize) -> String {
    "가".repeat(count)
}

#[sqlx::test]
async fn 읽는_시간은_500자까지_1분이고_501자부터_2분이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;

    for (index, (count, expected)) in [
        (500, "1분 읽기"),
        (501, "2분 읽기"),
        (1_000, "2분 읽기"),
        (1_001, "3분 읽기"),
    ]
    .into_iter()
    .enumerate()
    {
        공개_글(&h, &owner, "글", 본문(vec![문단(&글자(count))]), &category).await;
        let page = h.get(&format!("/posts/{}", index + 1)).await.page();
        assert!(
            page.texts("main .post-meta > span")
                .contains(&expected.to_owned()),
            "{count}자: {}",
            page.source
        );
    }
}

#[sqlx::test]
async fn 직접_지정한_그림만_표지로_보인다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "사진").await;
    let first = 올린_그림(&h, &owner, "ownership.png").await;
    let second = 올린_그림(&h, &owner, "ownership.png").await;
    공개_글(
        &h,
        &owner,
        "글자만",
        본문(vec![문단("그림이 없는 글")]),
        &category,
    )
    .await;
    let created = 새_초안(&h, &owner).await;
    let saved=글을_저장한다(&h,&owner,&created,json!({"title":"그림 글","body":본문(vec![문단("앞 글"),그림(&second)]),"category_id":category,"cover":first["url"]})).await;
    assert_eq!(
        발행한다(&h, &owner, &saved.json()).await.status,
        StatusCode::OK
    );
    let page = h.get("/posts?sort=old").await.page();

    assert_eq!(
        page.attrs("main .post-item .front img", "src"),
        [first["url"].as_str().unwrap()]
    );
    assert_eq!(page.texts("main .post-item .glimpse"), ["그림이 없는 글"]);
}

#[sqlx::test]
async fn 첫_문단에_블록이_딸려_있어도_그_첫_줄을_보이고_비었으면_딸린_문단을_보인다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let 들여_쓴 = |first: Value| json!({ "type": "nested", "content": [first, 문단("딸린 문단")] });
    let 빈_문단 = json!({ "type": "paragraph" });
    공개_글(
        &h,
        &owner,
        "첫 줄",
        본문(vec![들여_쓴(문단("첫 줄입니다"))]),
        &category,
    )
    .await;
    공개_글(&h, &owner, "빈 줄", 본문(vec![들여_쓴(빈_문단)]), &category).await;

    let page = h.get("/posts?sort=old").await.page();

    assert_eq!(
        page.texts("main .post-item .glimpse"),
        ["첫 줄입니다", "딸린 문단"]
    );
}

#[sqlx::test]
async fn 표지가_없는_글은_본문_첫_문단을_보이고_글자가_없으면_아이콘을_보인다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let image = 올린_그림(&h, &owner, "ownership.png").await;
    공개_글(
        &h,
        &owner,
        "글",
        본문(vec![그림(&image), 문단("첫 문단입니다"), 문단("둘째 문단")]),
        &category,
    )
    .await;
    공개_글(&h, &owner, "그림뿐", 본문(vec![그림(&image)]), &category).await;

    let page = h.get("/posts?sort=old").await.page();

    assert_eq!(page.texts("main .post-item .glimpse"), ["첫 문단입니다"]);
    assert_eq!(page.texts("main .post-item .front > svg").len(), 1);
}

fn 글의_줄(page: &Page) -> Vec<String> {
    page.texts("main .post-item a")
        .iter()
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .collect()
}

#[sqlx::test]
async fn 목록은_묶지_않고_이어지며_올해가_아닌_발행일에만_연도를_붙인다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "회고").await;
    for title in ["작년 첫 글", "같은 날 글"] {
        공개_글(&h, &owner, title, 본문(vec![문단("본문")]), &category).await;
    }
    h.clock.advance(TimeDelta::days(1));
    공개_글(
        &h,
        &owner,
        "다음 날 글",
        본문(vec![문단("본문")]),
        &category,
    )
    .await;
    h.clock.advance(TimeDelta::days(39));
    let owner = h.log_in().await;
    공개_글(&h, &owner, "올해 글", 본문(vec![문단("본문")]), &category).await;

    let page = h.get("/posts?sort=old").await.page();

    assert_eq!(
        page.texts("main .post-list :is(h2, h3)"),
        ["작년 첫 글", "같은 날 글", "다음 날 글", "올해 글"]
    );
    assert_eq!(
        글의_줄(&page),
        [
            "작년 첫 글 회고 2026년 12월 4일 본문",
            "같은 날 글 회고 2026년 12월 4일 본문",
            "다음 날 글 회고 2026년 12월 5일 본문",
            "올해 글 회고 1월 13일 본문",
        ]
    );
}
