mod support;

use axum::http::{StatusCode, header};
use chrono::TimeDelta;
use roxmltree::Document;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

const ADDRESS: &str = "https://blog.example.com";

async fn 주소가_정해진_블로그(pool: PgPool) -> Harness {
    Harness::with(
        pool,
        Setup {
            public_url: ADDRESS.into(),
            ..Setup::default()
        },
    )
    .await
}

fn 문단들(texts: &[&str]) -> Value {
    let paragraphs: Vec<Value> = texts
        .iter()
        .map(|text| match *text {
            "" => json!({ "type": "paragraph" }),
            text => json!({ "type": "paragraph", "content": [{ "type": "text", "text": text }] }),
        })
        .collect();
    json!({ "type": "doc", "content": paragraphs })
}

async fn 저장했다(h: &Harness, owner: &Session, post: &Value, edit: Value) -> Value {
    let reply = 글을_저장한다(h, owner, post, edit).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

async fn 발행했다(h: &Harness, owner: &Session, post: &Value) -> Value {
    let reply = 발행한다(h, owner, post).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

async fn 공개_글(h: &Harness, owner: &Session, category: &str, edit: Value) -> Value {
    let post = 새_초안(h, owner).await;
    let mut whole = json!({ "title": "글", "body": 문단들(&["본문"]), "category_id": category });
    for (key, value) in edit.as_object().unwrap() {
        whole[key] = value.clone();
    }
    let saved = 저장했다(h, owner, &post, whole).await;
    발행했다(h, owner, &saved).await
}

async fn 페이지(h: &Harness, path: &str) -> Page {
    let reply = h.get(path).await;
    assert_eq!(reply.status, StatusCode::OK, "{path}");
    reply.page()
}

fn 메타(page: &Page, name: &str) -> Vec<String> {
    page.attrs(
        &format!("head meta[property='{name}'], head meta[name='{name}']"),
        "content",
    )
}

fn 대표_주소(page: &Page) -> Vec<String> {
    page.attrs("head link[rel='canonical']", "href")
}

fn 아래_글자들(xml: &str, tag: &str) -> Vec<String> {
    Document::parse(xml)
        .unwrap_or_else(|e| panic!("XML이 아니다({e}): {xml}"))
        .descendants()
        .filter(|node| node.tag_name().name() == tag)
        .map(|node| node.text().unwrap_or_default().to_owned())
        .collect()
}

fn 피드_글들(xml: &str, tag: &str) -> Vec<String> {
    Document::parse(xml)
        .unwrap_or_else(|e| panic!("XML이 아니다({e}): {xml}"))
        .descendants()
        .filter(|node| node.has_tag_name("item"))
        .flat_map(|item| item.children().filter(|node| node.has_tag_name(tag)))
        .map(|node| node.text().unwrap_or_default().to_owned())
        .collect()
}

#[sqlx::test]
async fn 글_페이지의_머리에는_발행본의_제목과_첫_문단과_표지와_글_주소가_있다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let cover = 올린_그림(&h, &owner, "ownership.png").await["url"].clone();
    공개_글(
        &h,
        &owner,
        &category,
        json!({ "title": "\"소유권\" & <빌림>", "body": 문단들(&["", "첫 문단", "둘째 문단"]), "cover": cover }),
    )
    .await;

    let page = 페이지(&h, "/posts/1?utm_source=threads").await;

    let address = format!("{ADDRESS}/posts/1");
    assert_eq!(대표_주소(&page), [address.as_str()]);
    assert_eq!(메타(&page, "og:url"), [address.as_str()]);
    assert_eq!(메타(&page, "og:type"), ["article"]);
    assert_eq!(메타(&page, "article:published_time"), ["2026-12-04"]);
    assert_eq!(메타(&page, "og:site_name"), [BLOG_NAME]);
    assert_eq!(메타(&page, "og:title"), ["\"소유권\" & <빌림>"]);
    assert_eq!(메타(&page, "description"), ["첫 문단"]);
    assert_eq!(메타(&page, "og:description"), ["첫 문단"]);
    assert_eq!(메타(&page, "twitter:card"), ["summary_large_image"]);
    let image = 메타(&page, "og:image");
    assert_eq!(image, [format!("{ADDRESS}{}", cover.as_str().unwrap())]);
    let opened = h.get(image[0].strip_prefix(ADDRESS).unwrap()).await;
    assert_eq!(opened.status, StatusCode::OK);
    assert!(메타(&page, "robots").is_empty());
}

#[sqlx::test]
async fn 표지가_없는_글은_본문에_그림이_있어도_그림_없는_작은_카드다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let image = 올린_그림(&h, &owner, "ownership.png").await;
    let figure = json!({ "type": "figure", "attrs": {
        "src": image["url"], "width": image["width"], "height": image["height"], "caption": "그림 설명"
    } });
    공개_글(
        &h,
        &owner,
        &category,
        json!({ "body": { "type": "doc", "content": [figure] } }),
    )
    .await;

    let page = 페이지(&h, "/posts/1").await;

    assert_eq!(메타(&page, "og:title"), ["글"]);
    assert_eq!(메타(&page, "twitter:card"), ["summary"]);
    assert!(메타(&page, "og:image").is_empty());
    assert!(메타(&page, "description").is_empty());
    assert!(메타(&page, "og:description").is_empty());
}

#[sqlx::test]
async fn 기본_표지는_모두_메신저가_읽는_jpeg로_알린다(pool: PgPool) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let covers = h.get("/api/posts/covers").session(&owner).await.json();
    let mut post = 공개_글(&h, &owner, &category, json!({})).await;

    for cover in covers.as_array().unwrap() {
        let saved = 저장했다(&h, &owner, &post, json!({ "cover": cover })).await;
        post = 발행했다(&h, &owner, &saved).await;

        let shared = 메타(&페이지(&h, "/posts/1").await, "og:image");

        let image = h.get(shared[0].strip_prefix(ADDRESS).unwrap()).await;
        assert_eq!(image.status, StatusCode::OK, "{shared:?}");
        assert_eq!(image.headers[header::CONTENT_TYPE], "image/jpeg");
        assert!(image.body.starts_with(&[0xff, 0xd8, 0xff]), "{shared:?}");
    }
    let as_cover = 글을_저장한다(&h, &owner, &post, json!({ "cover": "/covers/sea.jpg" })).await;
    assert!(as_cover.status.is_client_error());
}

#[sqlx::test]
async fn 홈과_프로필과_카테고리의_머리에는_그_화면의_소개와_주소가_있다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let dev = 카테고리(&h, &owner, "개발").await;
    let rust = 하위_카테고리(&h, &owner, "Rust", &dev).await;
    공개_글(&h, &owner, &dev, json!({ "cover": "/covers/sea.svg" })).await;
    공개_글(&h, &owner, &rust, json!({})).await;

    let expected = [
        ("/", "/", BLOG_NAME, BLOG_DESCRIPTION),
        ("/?sort=old&view=card", "/", BLOG_NAME, BLOG_DESCRIPTION),
        ("/about", "/about", "프로필", BLOG_DESCRIPTION),
        (
            "/categories/1",
            "/categories/1",
            "개발",
            "개발 카테고리의 글 2편을 모아 둔 곳이에요.",
        ),
        (
            "/categories/2?sort=old&view=card",
            "/categories/2",
            "Rust",
            "Rust 카테고리의 글 1편을 모아 둔 곳이에요.",
        ),
    ];
    for (path, canonical, title, description) in expected {
        let page = 페이지(&h, path).await;
        let address = format!("{ADDRESS}{canonical}");
        assert_eq!(대표_주소(&page), [address.as_str()], "{path}");
        assert_eq!(메타(&page, "og:url"), [address.as_str()], "{path}");
        assert_eq!(메타(&page, "og:type"), ["website"], "{path}");
        assert_eq!(메타(&page, "og:title"), [title], "{path}");
        assert_eq!(메타(&page, "description"), [description], "{path}");
        assert_eq!(메타(&page, "og:description"), [description], "{path}");
        assert_eq!(메타(&page, "twitter:card"), ["summary"], "{path}");
        assert!(메타(&page, "og:image").is_empty(), "{path}");
    }
}

#[sqlx::test]
async fn 홈의_문서_제목은_블로그_이름이고_다른_화면은_무엇인지를_그_앞에_적는다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let dev = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, &dev, json!({})).await;

    for (path, title) in [
        ("/", BLOG_NAME.to_owned()),
        ("/about", format!("프로필 · {BLOG_NAME}")),
        ("/categories/1", format!("개발 · {BLOG_NAME}")),
        ("/?q=rust", format!("rust · 검색 결과 · {BLOG_NAME}")),
    ] {
        assert_eq!(
            페이지(&h, path).await.texts("head title"),
            [title],
            "{path}"
        );
    }
}

#[sqlx::test]
async fn 블로그_소개가_비었으면_홈과_프로필에_설명이_없고_공개_주소_끝의_빗금은_겹치지_않는다(
    pool: PgPool,
) {
    let h = Harness::with(
        pool,
        Setup {
            public_url: format!("{ADDRESS}/"),
            blog_description: String::new(),
            ..Setup::default()
        },
    )
    .await;

    for path in ["/", "/about"] {
        let page = 페이지(&h, path).await;
        assert_eq!(대표_주소(&page), [format!("{ADDRESS}{path}")]);
        assert!(메타(&page, "description").is_empty(), "{path}");
    }
}

#[sqlx::test]
async fn 이어지는_묶음의_대표_주소는_첫_묶음이_아니라_그_묶음이다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    for _ in 0..21 {
        공개_글(&h, &owner, &category, json!({})).await;
    }

    for (path, canonical) in [
        ("/?page=2&view=card", "/?page=2"),
        ("/?page=2&sort=old", "/"),
        ("/?loaded=2", "/"),
        ("/categories/1?page=2", "/categories/1?page=2"),
    ] {
        let page = 페이지(&h, path).await;
        assert_eq!(대표_주소(&page), [format!("{ADDRESS}{canonical}")]);
    }
}

#[sqlx::test]
async fn 검색_결과와_없는_페이지는_검색_엔진에_올리지_않고_대표_주소도_없다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, &category, json!({ "title": "백업" })).await;

    for path in ["/?q=백업", "/posts/9", "/없는-곳"] {
        let encoded = path
            .replace("백업", "%EB%B0%B1%EC%97%85")
            .replace("없는-곳", "%EC%97%86%EB%8A%94-%EA%B3%B3");
        let page = h.get(&encoded).await.page();
        assert_eq!(메타(&page, "robots"), ["noindex"], "{path}");
        assert!(대표_주소(&page).is_empty(), "{path}");
        assert!(메타(&page, "og:title").is_empty(), "{path}");
    }
}

#[sqlx::test]
async fn 모든_공개_페이지가_피드의_주소를_알린다(pool: PgPool) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    공개_글(&h, &owner, &category, json!({})).await;

    for path in ["/", "/about", "/categories/1", "/posts/1"] {
        let page = 페이지(&h, path).await;
        let feed = "head link[rel='alternate'][type='application/rss+xml']";
        assert_eq!(page.attrs(feed, "href"), [format!("{ADDRESS}/rss.xml")]);
        assert_eq!(page.attrs(feed, "title"), [BLOG_NAME]);
    }
}

#[sqlx::test]
async fn 피드에는_공개_글이_최근_발행일_순으로_제목과_첫_문단과_표지와_함께_있다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발 & 공부").await;
    let first = 공개_글(&h, &owner, &category, json!({ "title": "첫 글" })).await;
    h.clock.advance(TimeDelta::days(1));
    공개_글(
        &h,
        &owner,
        &category,
        json!({
            "title": "Vec<String> & \u{8}친구들",
            "body": 문단들(&["Vec<String>을 \u{8}쓴다 ]]>", "둘째 문단"]),
            "cover": "/covers/sea.svg",
        }),
    )
    .await;
    h.clock.advance(TimeDelta::days(1));
    발행했다(&h, &owner, &first).await;

    let reply = h.get("/rss.xml").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(
        reply.headers[header::CONTENT_TYPE],
        "application/rss+xml; charset=utf-8"
    );
    let feed = reply.text();
    let channel = |tag| 아래_글자들(&feed, tag)[0].clone();
    assert_eq!(channel("title"), BLOG_NAME);
    assert_eq!(channel("description"), BLOG_DESCRIPTION);
    assert_eq!(channel("link"), format!("{ADDRESS}/"));
    assert_eq!(피드_글들(&feed, "title"), ["Vec<String> & 친구들", "첫 글"]);
    let addresses = [format!("{ADDRESS}/posts/2"), format!("{ADDRESS}/posts/1")];
    assert_eq!(피드_글들(&feed, "link"), addresses);
    assert_eq!(피드_글들(&feed, "guid"), addresses);
    assert_eq!(
        피드_글들(&feed, "pubDate"),
        [
            "Sat, 5 Dec 2026 00:00:00 +0900",
            "Fri, 4 Dec 2026 00:00:00 +0900"
        ]
    );
    assert_eq!(피드_글들(&feed, "category"), ["개발 & 공부"; 2]);
    let shown = Page::parse(피드_글들(&feed, "description")[0].clone());
    assert_eq!(shown.texts("p"), ["", "Vec<String>을 쓴다 ]]>"]);
    assert_eq!(
        shown.attrs("img", "src"),
        [format!("{ADDRESS}/covers/sea.jpg")]
    );
}

#[sqlx::test]
async fn 이름과_소개에_제어_문자가_있어도_피드는_올바른_xml이다(
    pool: PgPool,
) {
    let h = Harness::with(
        pool,
        Setup {
            blog_name: "블\u{8}로그".into(),
            blog_description: "소\u{1}개".into(),
            ..Setup::default()
        },
    )
    .await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개\u{8}발").await;
    공개_글(&h, &owner, &category, json!({})).await;

    let feed = h.get("/rss.xml").await.text();

    assert_eq!(아래_글자들(&feed, "title")[0], "블로그");
    assert_eq!(아래_글자들(&feed, "description")[0], "소개");
    assert_eq!(피드_글들(&feed, "category"), ["개발"]);
}

#[sqlx::test]
async fn 피드에는_최근_글_20편까지만_있다(pool: PgPool) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    for n in 1..=21 {
        공개_글(&h, &owner, &category, json!({ "title": format!("글 {n}") })).await;
    }

    let titles = 피드_글들(&h.get("/rss.xml").await.text(), "title");

    assert_eq!(titles.len(), 20);
    assert_eq!(titles[0], "글 21");
    assert_eq!(titles[19], "글 2");
}

#[sqlx::test]
async fn 공개_글이_없어도_피드와_사이트맵은_올바른_문서다(pool: PgPool) {
    let h = Harness::with(
        pool,
        Setup {
            public_url: ADDRESS.into(),
            blog_description: String::new(),
            ..Setup::default()
        },
    )
    .await;

    let feed = h.get("/rss.xml").await;
    let sitemap = h.get("/sitemap.xml").await;

    assert_eq!(feed.status, StatusCode::OK);
    assert_eq!(아래_글자들(&feed.text(), "description"), [BLOG_NAME]);
    assert!(피드_글들(&feed.text(), "title").is_empty());
    assert_eq!(
        아래_글자들(&sitemap.text(), "loc"),
        [format!("{ADDRESS}/"), format!("{ADDRESS}/about")]
    );
}

#[sqlx::test]
async fn 사이트맵에는_홈과_프로필과_공개_글이_있는_카테고리와_공개_글이_모두_있다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let dev = 카테고리(&h, &owner, "개발").await;
    let rust = 하위_카테고리(&h, &owner, "Rust", &dev).await;
    카테고리(&h, &owner, "빈 카테고리").await;
    let first = 공개_글(&h, &owner, &rust, json!({})).await;
    공개_글(&h, &owner, &rust, json!({})).await;
    h.clock.advance(TimeDelta::days(3));
    발행했다(&h, &owner, &first).await;

    let reply = h.get("/sitemap.xml").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(
        reply.headers[header::CONTENT_TYPE],
        "application/xml; charset=utf-8"
    );
    let sitemap = reply.text();
    assert_eq!(
        아래_글자들(&sitemap, "loc"),
        [
            "/",
            "/about",
            "/categories/1",
            "/categories/2",
            "/posts/2",
            "/posts/1"
        ]
        .map(|path| format!("{ADDRESS}{path}"))
    );
    assert_eq!(
        아래_글자들(&sitemap, "lastmod"),
        ["2026-12-04", "2026-12-07"]
    );
}

#[sqlx::test]
async fn robots는_관리_화면과_api를_막고_사이트맵의_주소를_알린다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;

    let reply = h.get("/robots.txt").await;

    assert_eq!(reply.status, StatusCode::OK);
    assert_eq!(
        reply.headers[header::CONTENT_TYPE],
        "text/plain; charset=utf-8"
    );
    assert_eq!(
        reply.text(),
        format!(
            "User-agent: *\nDisallow: /admin\nDisallow: /api\n\nSitemap: {ADDRESS}/sitemap.xml\n"
        )
    );
}

#[sqlx::test]
async fn 나만_보는_글과_발행하지_않은_수정은_머리와_피드와_사이트맵_어디에도_없다(
    pool: PgPool,
) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let open = 카테고리(&h, &owner, "열린 곳").await;
    let hidden = 카테고리(&h, &owner, "숨은 곳").await;
    let secret_cover = 올린_그림(&h, &owner, "ownership.png").await["url"].clone();
    let public = 공개_글(
        &h,
        &owner,
        &open,
        json!({ "title": "발행한 제목", "body": 문단들(&["발행한 문단"]) }),
    )
    .await;
    let secret = json!({
        "title": "숨은 제목", "body": 문단들(&["숨은 문단"]),
        "cover": secret_cover, "category_id": hidden,
    });
    let private = 공개_글(&h, &owner, &hidden, secret.clone()).await;
    assert_eq!(
        비공개로_바꾼다(&h, &owner, &private).await.status,
        StatusCode::OK
    );
    let draft = 새_초안(&h, &owner).await;
    저장했다(&h, &owner, &draft, secret.clone()).await;
    h.clock.advance(TimeDelta::days(1));
    저장했다(&h, &owner, &public, secret).await;

    let secret_file = secret_cover.as_str().unwrap();
    for session in [None, Some(&owner)] {
        for (path, status) in [
            ("/", StatusCode::OK),
            ("/about", StatusCode::OK),
            ("/?view=card", StatusCode::OK),
            ("/categories/1", StatusCode::OK),
            ("/categories/2", StatusCode::NOT_FOUND),
            ("/posts/1", StatusCode::OK),
            ("/posts/2", StatusCode::NOT_FOUND),
            ("/posts/3", StatusCode::NOT_FOUND),
            ("/rss.xml", StatusCode::OK),
            ("/sitemap.xml", StatusCode::OK),
            ("/robots.txt", StatusCode::OK),
        ] {
            let call = h.get(path);
            let reply = match session {
                Some(owner) => call.session(owner).await,
                None => call.await,
            };
            assert_eq!(reply.status, status, "{path}");
            let text = reply.text();
            for leak in ["숨은", secret_file, "2026-12-05"] {
                assert!(!text.contains(leak), "{path}에 {leak}: {text}");
            }
        }
    }
    let page = 페이지(&h, "/posts/1").await;
    assert_eq!(메타(&page, "og:title"), ["발행한 제목"]);
    assert_eq!(메타(&page, "og:description"), ["발행한 문단"]);
    assert!(메타(&page, "og:image").is_empty());
    let feed = h.get("/rss.xml").await.text();
    assert_eq!(피드_글들(&feed, "title"), ["발행한 제목"]);
    let sitemap = h.get("/sitemap.xml").await.text();
    assert_eq!(
        아래_글자들(&sitemap, "loc"),
        ["/", "/about", "/categories/1", "/posts/1"].map(|path| format!("{ADDRESS}{path}"))
    );
    assert_eq!(아래_글자들(&sitemap, "lastmod"), ["2026-12-04"]);
}

#[sqlx::test]
async fn 다른_블로그의_글은_피드와_사이트맵에_없다(pool: PgPool) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let theirs = 카테고리(&h, &other.owner, "남의 곳").await;
    공개_글(&h, &other.owner, &theirs, json!({ "title": "남의 글" })).await;
    let mine = 카테고리(&h, &owner, "내 곳").await;
    공개_글(&h, &owner, &mine, json!({ "title": "내 글" })).await;

    let feed = h.get("/rss.xml").await.text();
    let sitemap = h.get("/sitemap.xml").await.text();

    assert_eq!(피드_글들(&feed, "title"), ["내 글"]);
    assert_eq!(아래_글자들(&sitemap, "lastmod").len(), 1);
    assert_eq!(아래_글자들(&sitemap, "loc").len(), 4);
}

#[sqlx::test]
async fn 주소가_없는_글의_미리보기에는_대표_주소가_없다(pool: PgPool) {
    let h = 주소가_정해진_블로그(pool).await;
    let owner = h.log_in().await;
    let post = 새_초안(&h, &owner).await;
    let draft =
        json!({ "title": "초안", "body": 문단들(&["문단"]), "cover": null, "category_id": null });

    let reply = h
        .post(&format!(
            "/api/posts/{}/preview",
            post["id"].as_str().unwrap()
        ))
        .session(&owner)
        .json(draft)
        .await;

    let page = Page::parse(reply.json()["page"].as_str().unwrap().to_owned());
    assert!(대표_주소(&page).is_empty());
    assert_eq!(메타(&page, "robots"), ["noindex"]);
}
