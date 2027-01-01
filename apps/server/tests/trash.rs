mod support;

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

fn 글_주소(post: &Value) -> String {
    format!("/api/posts/{}", post["id"].as_str().unwrap())
}

async fn 초안(h: &Harness, owner: &Session, title: &str, category: Option<&str>) -> Value {
    let post = 새_초안(h, owner).await;
    let edit = json!({ "title": title, "body": 글자_본문(5), "category_id": category });
    let saved = 글을_저장한다(h, owner, &post, edit).await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    saved.json()
}

async fn 비공개_글(h: &Harness, owner: &Session, title: &str, category: &str) -> Value {
    let post = 초안(h, owner, title, Some(category)).await;
    let published = 발행한다(h, owner, &post).await;
    assert_eq!(published.status, StatusCode::OK, "{}", published.text());
    let private = 비공개로_바꾼다(h, owner, &post).await;
    assert_eq!(private.status, StatusCode::OK, "{}", private.text());
    private.json()
}

async fn 지운다(h: &Harness, owner: &Session, post: &Value) {
    let reply = h.delete(&글_주소(post)).session(owner).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
}

async fn 휴지통에서_읽는다(h: &Harness, owner: &Session, post: &Value) -> Reply {
    h.get(&format!(
        "/api/trash/posts/{}",
        post["id"].as_str().unwrap()
    ))
    .session(owner)
    .await
}

async fn 본문을_쓴_초안(
    h: &Harness,
    owner: &Session,
    title: &str,
    blocks: Value,
    category: Option<&str>,
) -> Value {
    let post = 새_초안(h, owner).await;
    let body = json!({ "type": "doc", "content": blocks });
    let edit = json!({ "title": title, "body": body, "category_id": category });
    let saved = 글을_저장한다(h, owner, &post, edit).await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    saved.json()
}

fn 문단(text: &str) -> Value {
    json!({ "type": "paragraph", "content": [{ "type": "text", "text": text }] })
}

async fn 휴지통(h: &Harness, owner: &Session) -> Value {
    let reply = h.get("/api/trash").session(owner).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()["items"].clone()
}

async fn 꺼낸다(h: &Harness, owner: &Session, post: &Value) -> Reply {
    h.post(&format!(
        "/api/trash/posts/{}/restore",
        post["id"].as_str().unwrap()
    ))
    .session(owner)
    .await
}

#[sqlx::test]
async fn 지운_글은_지운_때와_지운_이와_저절로_지워질_때와_함께_최근에_지운_것부터_휴지통에_있다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    assert_eq!(휴지통(&h, &owner).await, json!([]));
    let later = 초안(&h, &owner, "나중에 지운 글", None).await;
    let first = 초안(&h, &owner, "먼저 지운 글", None).await;
    초안(&h, &owner, "지우지 않은 글", None).await;

    지운다(&h, &owner, &first).await;
    h.clock.advance(TimeDelta::days(2));
    지운다(&h, &owner, &later).await;

    assert_eq!(
        휴지통(&h, &owner).await,
        json!([
            {
                "kind": "post",
                "id": later["id"],
                "title": "나중에 지운 글",
                "first_line": "가가가가가",
                "category_path": [],
                "published_on": null,
                "deleted_at": "2026-12-06T01:00:00Z",
                "deleted_by": "주인",
                "purge_at": "2027-01-05T01:00:00Z",
            },
            {
                "kind": "post",
                "id": first["id"],
                "title": "먼저 지운 글",
                "first_line": "가가가가가",
                "category_path": [],
                "published_on": null,
                "deleted_at": "2026-12-04T01:00:00Z",
                "deleted_by": "주인",
                "purge_at": "2027-01-03T01:00:00Z",
            },
        ])
    );
}

#[sqlx::test]
async fn 휴지통은_지운_글이_있던_카테고리의_경로와_발행한_적이_있는지를_알려_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let life = 카테고리(&h, &owner, "일상").await;
    let garden = 하위_카테고리(&h, &owner, "텃밭", &life).await;
    let published_before = 비공개_글(&h, &owner, "발행했던 글", &garden).await;
    let never_published = 초안(&h, &owner, "발행한 적 없는 글", Some(&life)).await;
    let uncategorized = 초안(&h, &owner, "미분류 글", None).await;
    for post in [&published_before, &never_published, &uncategorized] {
        h.clock.advance(TimeDelta::days(1));
        지운다(&h, &owner, post).await;
    }

    let trash = 휴지통(&h, &owner).await;

    let seen: Vec<Value> = trash
        .as_array()
        .unwrap()
        .iter()
        .map(|item| json!([item["title"], item["category_path"], item["published_on"]]))
        .collect();
    assert_eq!(
        seen,
        [
            json!(["미분류 글", [], null]),
            json!(["발행한 적 없는 글", ["일상"], null]),
            json!(["발행했던 글", ["일상", "텃밭"], "2026-12-04"]),
        ]
    );
}

#[sqlx::test]
async fn 휴지통의_첫_줄은_어떤_블록이든_처음_나오는_글자_한_줄이다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let long = "가".repeat(300);
    let bodies = [
        (
            json!([문단("  "), 문단("첫 문단"), 문단("둘째 문단")]),
            "첫 문단".to_owned(),
        ),
        (
            json!([
                { "type": "heading", "attrs": { "level": 1 }, "content": [{ "type": "text", "text": "소제목" }] },
                문단("첫 문단"),
            ]),
            "소제목".to_owned(),
        ),
        (
            json!([{ "type": "codeBlock", "content": [{ "type": "text", "text": "\nlet a = 1;\nlet b = 2;" }] }]),
            "let a = 1;".to_owned(),
        ),
        (json!([문단(&long)]), "가".repeat(200)),
        (json!([{ "type": "paragraph" }]), String::new()),
    ];

    for (blocks, first_line) in bodies {
        let post = 본문을_쓴_초안(&h, &owner, "", blocks, None).await;
        지운다(&h, &owner, &post).await;
        h.clock.advance(TimeDelta::minutes(1));
        let newest = 휴지통(&h, &owner).await[0].clone();
        assert_eq!(newest["id"], post["id"]);
        assert_eq!(newest["title"], "");
        assert_eq!(newest["first_line"], first_line);
    }
}

#[sqlx::test]
async fn 휴지통에_있는_글의_본문을_독자가_보는_모양으로_읽는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let blocks = json!([
        문단("첫 문단 <b>"),
        { "type": "heading", "attrs": { "level": 1 }, "content": [{ "type": "text", "text": "소제목" }] },
    ]);
    let post = 본문을_쓴_초안(&h, &owner, "지운 글", blocks, None).await;
    지운다(&h, &owner, &post).await;
    let trash = 휴지통(&h, &owner).await;

    let read = 휴지통에서_읽는다(&h, &owner, &post).await;

    assert_eq!(read.status, StatusCode::OK, "{}", read.text());
    assert_eq!(
        read.json(),
        json!({ "html": "<p>첫 문단 &lt;b&gt;</p>\n<h2 id=\"소제목\"><a data-anchor href=\"#소제목\" aria-hidden=\"true\" tabindex=\"-1\">#</a>소제목</h2>" })
    );
    assert_eq!(휴지통(&h, &owner).await, trash);
}

#[sqlx::test]
async fn 휴지통에_있는_글은_읽기만_하고_고치지_못한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 초안(&h, &owner, "지운 글", None).await;
    지운다(&h, &owner, &post).await;
    let before = 휴지통에서_읽는다(&h, &owner, &post).await.json();
    let edit = json!({
        "title": "고친 제목",
        "body": 글자_본문(1),
        "cover": null,
        "category_id": null,
        "version": post["version"],
    });
    let path = format!("/api/trash/posts/{}", post["id"].as_str().unwrap());

    let put = h.put(&path).session(&owner).json(edit.clone()).await;
    let posted = h.post(&path).session(&owner).json(edit).await;

    for reply in [put, posted] {
        assert_eq!(
            reply.status,
            StatusCode::METHOD_NOT_ALLOWED,
            "{}",
            reply.text()
        );
    }
    assert_eq!(휴지통에서_읽는다(&h, &owner, &post).await.json(), before);
    assert_eq!(휴지통(&h, &owner).await[0]["title"], "지운 글");
}

#[sqlx::test]
async fn 휴지통에_없는_글의_본문은_휴지통에서_읽을_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let never_deleted = 초안(&h, &owner, "지우지 않은 글", None).await;
    let restored = 초안(&h, &owner, "이미 꺼낸 글", None).await;
    지운다(&h, &owner, &restored).await;
    꺼낸_글(&h, &owner, &restored).await;
    let unknown = json!({ "id": "01936f1e-0000-7000-8000-000000000000" });

    for post in [&never_deleted, &restored, &unknown] {
        let reply = 휴지통에서_읽는다(&h, &owner, post).await;
        assert_eq!(reply.status, StatusCode::NOT_FOUND, "{}", reply.text());
        assert_eq!(reply.error_code(), "not_found");
    }
}

#[sqlx::test]
async fn 공개_글은_휴지통에_넣을_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let post = 본문을_쓴_공개_글(&h, &owner, &category, 5).await;

    let reply = h.delete(&글_주소(&post)).session(&owner).await;

    assert_eq!(reply.status, StatusCode::CONFLICT, "{}", reply.text());
    assert_eq!(reply.error_code(), "post_is_public");
    assert_eq!(휴지통(&h, &owner).await, json!([]));
    assert_eq!(h.get("/posts/1").await.status, StatusCode::OK);
}

#[sqlx::test]
async fn 휴지통에_있는_글은_어느_주소로_불러도_없는_글이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let post = 비공개_글(&h, &owner, "지운 글", &category).await;
    지운다(&h, &owner, &post).await;
    let path = 글_주소(&post);
    let draft = json!({ "title": "글", "body": 글자_본문(5), "category_id": category });

    let replies = [
        ("읽기", h.get(&path).session(&owner).await),
        (
            "글 번호로 읽기",
            h.get("/api/posts/numbered/1").session(&owner).await,
        ),
        (
            "저장",
            글을_저장한다(&h, &owner, &post, json!({ "title": "고친 제목" })).await,
        ),
        (
            "Markdown으로 저장",
            h.put(&format!("{path}/markdown"))
                .session(&owner)
                .json(json!({
                    "title": "고친 제목",
                    "category": null,
                    "cover": null,
                    "version": post["version"],
                    "markdown": "고친 글",
                }))
                .await,
        ),
        ("발행", 발행한다(&h, &owner, &post).await),
        ("비공개로 바꾸기", 비공개로_바꾼다(&h, &owner, &post).await),
        (
            "미리보기",
            h.post(&format!("{path}/preview"))
                .session(&owner)
                .json(draft)
                .await,
        ),
        ("다시 지우기", h.delete(&path).session(&owner).await),
    ];

    for (what, reply) in replies {
        assert_eq!(
            reply.status,
            StatusCode::NOT_FOUND,
            "{what}: {}",
            reply.text()
        );
        assert_eq!(reply.error_code(), "not_found", "{what}");
    }
    assert_eq!(h.get("/posts/1").await.status, StatusCode::NOT_FOUND);
    assert_eq!(휴지통(&h, &owner).await[0]["title"], "지운 글");
}

#[sqlx::test]
async fn 휴지통에_있는_글은_마크다운으로_내주지_않고_꺼내면_다시_내준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 초안(&h, &owner, "지울 글", None).await;
    let markdown = format!("{}/markdown", 글_주소(&post));
    let before = h.get(&markdown).session(&owner).await;
    assert_eq!(before.status, StatusCode::OK, "{}", before.text());

    지운다(&h, &owner, &post).await;
    let trashed = h.get(&markdown).session(&owner).await;
    assert_eq!(trashed.status, StatusCode::NOT_FOUND, "{}", trashed.text());
    assert_eq!(trashed.error_code(), "not_found");

    꺼낸다(&h, &owner, &post).await;
    let restored = h.get(&markdown).session(&owner).await;
    assert_eq!(restored.status, StatusCode::OK, "{}", restored.text());
    assert_eq!(restored.text(), before.text());
}

#[sqlx::test]
async fn 휴지통에_있는_글은_목록과_검색과_편수와_카테고리의_글_수에서_빠진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let kept = 초안(&h, &owner, "남긴 글", Some(&category)).await;
    let categorized = 비공개_글(&h, &owner, "지운 글", &category).await;
    let uncategorized = 초안(&h, &owner, "지운 미분류 글", None).await;

    지운다(&h, &owner, &categorized).await;
    지운다(&h, &owner, &uncategorized).await;

    let list = h.get("/api/posts").session(&owner).await.json();
    assert_eq!(list["posts"].as_array().unwrap().len(), 1, "{list}");
    assert_eq!(list["posts"][0]["id"], kept["id"]);
    assert_eq!(list["private_total"], 1);
    assert_eq!(list["public_total"], 0);
    let found = h.get("/api/posts?q=%EA%B8%80").session(&owner).await.json();
    assert_eq!(found["posts"].as_array().unwrap().len(), 1, "{found}");
    assert_eq!(found["private_total"], 1);
    let tree = h.get("/api/categories").session(&owner).await.json();
    assert_eq!(tree["total"], 1);
    assert_eq!(tree["uncategorized"], 0);
    assert_eq!(tree["categories"][0]["count"], 1);
}

async fn 꺼낸_글(h: &Harness, owner: &Session, post: &Value) -> Value {
    let reply = 꺼낸다(h, owner, post).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

#[sqlx::test]
async fn 꺼낸_초안은_지우기_전_그대로_돌아오고_휴지통에서_빠진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let post = 초안(&h, &owner, "되찾을 초안", Some(&category)).await;
    let list = h.get("/api/posts").session(&owner).await.json();
    let tree = h.get("/api/categories").session(&owner).await.json();
    지운다(&h, &owner, &post).await;
    h.clock.advance(TimeDelta::days(3));

    let restored = 꺼낸_글(&h, &owner, &post).await;

    assert_eq!(restored, post);
    assert_eq!(h.get(&글_주소(&post)).session(&owner).await.json(), post);
    assert_eq!(h.get("/api/posts").session(&owner).await.json(), list);
    assert_eq!(h.get("/api/categories").session(&owner).await.json(), tree);
    assert_eq!(휴지통(&h, &owner).await, json!([]));
}

#[sqlx::test]
async fn 꺼낸_비공개_글을_다시_발행하면_글_주소와_발행일이_전과_같다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let post = 비공개_글(&h, &owner, "되찾을 글", &category).await;
    지운다(&h, &owner, &post).await;
    h.clock.advance(TimeDelta::days(3));
    assert_eq!(
        본문을_쓴_공개_글(&h, &owner, &category, 5).await["number"],
        2
    );

    let restored = 꺼낸_글(&h, &owner, &post).await;

    assert_eq!(restored, post);
    assert_eq!(restored["state"], "private");
    assert_eq!(h.get("/posts/1").await.status, StatusCode::NOT_FOUND);
    let published = 발행한다(&h, &owner, &restored).await;
    assert_eq!(published.status, StatusCode::OK, "{}", published.text());
    assert_eq!(published.json()["number"], 1);
    assert_eq!(published.json()["published_on"], "2026-12-04");
    let page = h.get("/posts/1").await.page();
    assert_eq!(page.texts("h1"), ["되찾을 글"]);
}

#[sqlx::test]
async fn 휴지통에_없는_글은_꺼낼_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let never_deleted = 초안(&h, &owner, "지우지 않은 글", None).await;
    let restored = 초안(&h, &owner, "이미 꺼낸 글", None).await;
    지운다(&h, &owner, &restored).await;
    꺼낸_글(&h, &owner, &restored).await;
    let unknown = json!({ "id": "01936f1e-0000-7000-8000-000000000000" });

    for post in [&never_deleted, &restored, &unknown] {
        let reply = 꺼낸다(&h, &owner, post).await;
        assert_eq!(reply.status, StatusCode::NOT_FOUND, "{}", reply.text());
        assert_eq!(reply.error_code(), "not_found");
    }
}

#[sqlx::test]
async fn 휴지통의_글은_카테고리_지우기를_막지_않고_꺼내면_미분류다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let draft = 초안(&h, &owner, "초안", Some(&category)).await;
    let private = 비공개_글(&h, &owner, "비공개 글", &category).await;
    for post in [&draft, &private] {
        지운다(&h, &owner, post).await;
    }

    let reply = h
        .delete(&format!("/api/categories/{category}"))
        .session(&owner)
        .await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    for post in [&draft, &private] {
        let restored = 꺼낸_글(&h, &owner, post).await;
        assert_eq!(restored["category_id"], Value::Null);
        assert_eq!(restored["state"], post["state"]);
        assert_eq!(restored["number"], post["number"]);
        assert_eq!(restored["title"], post["title"]);
    }
    let tree = h.get("/api/categories").session(&owner).await.json();
    assert_eq!(tree["uncategorized"], 2);
}

#[sqlx::test]
async fn 다른_블로그의_주인은_남의_휴지통을_보거나_읽거나_꺼낼_수_없다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let post = 초안(&h, &owner, "내가 지운 글", None).await;
    지운다(&h, &owner, &post).await;
    let trash = 휴지통(&h, &owner).await;

    let seen_by_other = 휴지통(&h, &other.owner).await;
    let read_by_other = 휴지통에서_읽는다(&h, &other.owner, &post).await;
    let restored_by_other = 꺼낸다(&h, &other.owner, &post).await;

    assert_eq!(seen_by_other, json!([]));
    assert_eq!(read_by_other.status, StatusCode::NOT_FOUND);
    assert_eq!(read_by_other.error_code(), "not_found");
    assert_eq!(restored_by_other.status, StatusCode::NOT_FOUND);
    assert_eq!(restored_by_other.error_code(), "not_found");
    assert_eq!(휴지통(&h, &owner).await, trash);
}

#[sqlx::test]
async fn 로그인하지_않으면_휴지통을_보거나_읽거나_꺼낼_수_없다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 초안(&h, &owner, "지운 글", None).await;
    지운다(&h, &owner, &post).await;

    let list = h.get("/api/trash").await;
    let path = format!("/api/trash/posts/{}", post["id"].as_str().unwrap());
    let read = h.get(&path).await;
    let restore = h.post(&format!("{path}/restore")).await;

    for reply in [list, read, restore] {
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
        assert_eq!(reply.error_code(), "unauthorized");
    }
    assert_eq!(휴지통(&h, &owner).await[0]["id"], post["id"]);
}
