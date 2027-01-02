mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

#[sqlx::test]
async fn 블로그를_하나_더_만들어도_각_주인은_자기_블로그만_본다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let broco = h.log_in().await;
    let other = h.another_blog().await;

    let broco_me = h.get("/api/me").session(&broco).await;
    let other_me = h.get("/api/me").session(&other.owner).await;

    assert_eq!(
        broco_me.json(),
        json!({ "public_url": "http://localhost:3000", "blog_name": BLOG_NAME, "blog_description": BLOG_DESCRIPTION, "blog_picture": null })
    );
    assert_eq!(
        other_me.json(),
        json!({ "public_url": "http://localhost:3000", "blog_name": other.name, "blog_description": other.description, "blog_picture": null })
    );
}

#[sqlx::test]
async fn 블로그를_하나_더_만들어도_로그인과_다시_띄우기는_처음_블로그를_본다(
    pool: PgPool,
) {
    let mut h = Harness::new(pool).await;
    h.another_blog().await;

    h.restart(Setup::default()).await;
    let owner = h.log_in().await;

    assert_eq!(
        h.get("/api/me").session(&owner).await.json()["blog_name"],
        BLOG_NAME
    );
}

fn 프로필_설정(name: &str) -> Value {
    json!({
        "name": name,
        "description": "오늘 배운 것\n처음부터 만들어 보며 배운다",
        "picture": null,
        "github_url": "https://github.com/broco",
        "threads_url": "",
    })
}

#[sqlx::test]
async fn 관리_화면에서_고친_프로필_설정은_서버를_다시_띄워도_남는다(
    pool: PgPool,
) {
    let mut h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let saved = h
        .put("/api/blog")
        .session(&owner)
        .json(프로필_설정("새 이름"))
        .await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    h.restart(Setup {
        blog_name: "설정에 적은 이름".into(),
        blog_description: "설정에 적은 소개".into(),
        ..Setup::default()
    })
    .await;

    let reply = h.get("/api/blog").session(&owner).await;
    assert_eq!(
        reply.status,
        StatusCode::OK,
        "같은 블로그라 세션이 그대로다"
    );
    assert_eq!(reply.json(), 프로필_설정("새 이름"));
    let profile = h.get("/about").await.page();
    assert_eq!(profile.texts("main h1"), ["새 이름"]);
    assert_eq!(
        profile.texts("main h1 + p"),
        ["오늘 배운 것\n처음부터 만들어 보며 배운다"]
    );
    assert_eq!(profile.texts("main .links a"), ["GitHub"]);
}

#[sqlx::test]
async fn 프로필_설정은_앞뒤_공백과_빈_줄을_정리하고_소개의_줄바꿈은_남긴다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let saved = h
        .put("/api/blog")
        .session(&owner)
        .json(json!({
            "name": "  새\n이름 ",
            "description": "\n 한   줄 \n\n\n두 줄\n",
            "picture": null,
            "github_url": " https://github.com/broco ",
            "threads_url": "  ",
        }))
        .await;

    assert_eq!(
        saved.json(),
        json!({
            "name": "새 이름",
            "description": "한 줄\n두 줄",
            "picture": null,
            "github_url": "https://github.com/broco",
            "threads_url": "",
        })
    );
}

#[sqlx::test]
async fn 저장할_수_없는_프로필_설정은_validation이고_원래_값이_그대로다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let before = h.get("/api/blog").session(&owner).await.json();

    for (field, value) in [
        ("name", "  ".to_owned()),
        ("name", "가".repeat(61)),
        ("description", "가".repeat(401)),
        ("picture", "/media/바다.png".to_owned()),
        ("picture", format!("/media/{}.png", "0".repeat(64))),
        ("github_url", "javascript:alert(1)".to_owned()),
        ("threads_url", "threads.net/@broco".to_owned()),
    ] {
        let mut edit = 프로필_설정("새 이름");
        edit[field] = json!(value);
        let reply = h.put("/api/blog").session(&owner).json(edit).await;
        assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{field}: {value}");
        assert_eq!(reply.error_code(), "validation", "{field}: {value}");
    }

    assert_eq!(h.get("/api/blog").session(&owner).await.json(), before);
}

#[sqlx::test]
async fn 프로필_설정은_길이_한도까지_저장한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let mut edit = 프로필_설정(&"가".repeat(60));
    edit["description"] = json!("가".repeat(400));

    let reply = h.put("/api/blog").session(&owner).json(edit.clone()).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(reply.json(), edit);
}

#[sqlx::test]
async fn 프로필_설정은_주인만_보고_자기_블로그_것만_고친다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let before = h.get("/api/blog").session(&owner).await.json();

    let changed = h
        .put("/api/blog")
        .session(&other.owner)
        .json(프로필_설정("남의 새 이름"))
        .await;
    assert_eq!(changed.status, StatusCode::OK, "{}", changed.text());

    assert_eq!(h.get("/api/blog").session(&owner).await.json(), before);
    let category = 카테고리(&h, &owner, "개발").await;
    본문을_쓴_공개_글(&h, &owner, &category, 10).await;
    let others = h
        .get("/api/blog/profile")
        .session(&other.owner)
        .await
        .json();
    let others = Page::parse(others["page"].as_str().unwrap().to_owned());
    assert_eq!(others.texts(".blog-info dd")[0], "0편");
    for reply in [
        h.get("/api/blog").await,
        h.put("/api/blog").json(프로필_설정("손님")).await,
        h.get("/api/blog/profile").await,
    ] {
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    }
}

#[sqlx::test]
async fn 프로필에서_저절로_채워지는_부분은_독자의_프로필과_같고_고치는_부분과_글은_빠진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    본문을_쓴_공개_글(&h, &owner, &category, 10).await;

    let reply = h.get("/api/blog/profile").session(&owner).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    let sections = Page::parse(reply.json()["page"].as_str().unwrap().to_owned());
    let profile = h.get("/about").await.page();
    for part in [".blog-info dd", ".record-summary", "h2"] {
        assert!(!sections.texts(part).is_empty(), "{part}");
        assert_eq!(
            sections.texts(&format!("main {part}")),
            profile.texts(&format!("main {part}")),
            "{part}"
        );
    }
    assert!(sections.texts("h1").is_empty());
    assert!(!sections.source.contains(BLOG_DESCRIPTION));
    assert!(sections.attrs("a", "href").is_empty());
}

#[sqlx::test]
async fn 처음_만들_블로그의_값이_길이_한도를_넘으면_서버가_뜨지_않는다(
    pool: PgPool,
) {
    let reason = 뜨지_않는_까닭(
        pool,
        Setup {
            blog_name: "가".repeat(61),
            ..Setup::default()
        },
    )
    .await;

    assert!(reason.contains("블로그 이름"), "{reason}");
}
