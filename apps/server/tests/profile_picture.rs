mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

fn 프로필(picture: &Value) -> Value {
    json!({
        "name": "사진이 있는 블로그",
        "description": "첫 줄\n둘째 줄",
        "picture": picture,
        "github_url": "",
        "threads_url": "",
    })
}

async fn 프로필을_저장한다(h: &Harness, owner: &Session, picture: &Value) {
    let reply = h
        .put("/api/blog")
        .session(owner)
        .json(프로필(picture))
        .await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(reply.json()["picture"], *picture);
}

#[sqlx::test]
async fn 프로필_사진은_프로필과_모든_화면의_메뉴에_보이고_독자가_열_수_있다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let picture = 올린_그림(&h, &owner, "ownership.png").await["url"].clone();
    let address = picture.as_str().unwrap();
    assert_eq!(h.get(address).await.status, StatusCode::NOT_FOUND);

    프로필을_저장한다(&h, &owner, &picture).await;

    let profile = h.get("/about").await.page();
    assert_eq!(profile.attrs("main .mark", "src"), [address]);
    for path in ["/", "/about", "/posts/999"] {
        let page = h.get(path).await.page();
        assert_eq!(page.attrs(".who .mark", "src"), [address], "{path}");
    }
    assert_eq!(h.get(address).await.status, StatusCode::OK);
    assert_eq!(
        h.get("/api/me").session(&owner).await.json()["blog_picture"],
        picture
    );
}

#[sqlx::test]
async fn 프로필_사진을_없애면_이름의_첫_글자로_돌아가고_독자는_그림을_더_열_수_없다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let picture = 올린_그림(&h, &owner, "ownership.png").await["url"].clone();
    프로필을_저장한다(&h, &owner, &picture).await;

    프로필을_저장한다(&h, &owner, &Value::Null).await;

    let profile = h.get("/about").await.page();
    assert_eq!(profile.texts("main .mark"), ["사"]);
    assert_eq!(profile.texts(".who .mark"), ["사"]);
    assert_eq!(
        h.get(picture.as_str().unwrap()).await.status,
        StatusCode::NOT_FOUND
    );
}

#[sqlx::test]
async fn 프로필_사진과_같은_그림을_쓰던_카드를_지워도_프로필_사진은_남는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let image = 올린_그림(&h, &owner, "ownership.png").await;
    let memo = json!({ "type": "doc", "content": [{
        "type": "image",
        "attrs": { "src": image["url"], "alt": null, "title": null, "width": image["width"], "height": image["height"] }
    }] });
    let card = h
        .post("/api/cards")
        .session(&owner)
        .json(json!({ "title": "그림", "tags": [], "memo": memo }))
        .await;
    assert_eq!(card.status, StatusCode::CREATED, "{}", card.text());
    프로필을_저장한다(&h, &owner, &image["url"]).await;

    let deleted = h
        .delete(&format!(
            "/api/cards/{}",
            card.json()["id"].as_str().unwrap()
        ))
        .session(&owner)
        .await;

    assert!(deleted.status.is_success(), "{}", deleted.text());
    let reply = h.get(image["url"].as_str().unwrap()).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
}

#[sqlx::test]
async fn 다른_블로그에_올린_그림은_프로필_사진으로_쓸_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let theirs = 올린_그림(&h, &other.owner, "ownership.png").await["url"].clone();

    let reply = h
        .put("/api/blog")
        .session(&owner)
        .json(프로필(&theirs))
        .await;

    assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{}", reply.text());
    assert_eq!(reply.error_code(), "validation");
}

#[sqlx::test]
async fn 링크_미리보기의_설명은_소개를_한_줄로_잇는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    프로필을_저장한다(&h, &owner, &Value::Null).await;

    let profile = h.get("/about").await.page();
    assert_eq!(profile.texts("main .intro"), ["첫 줄\n둘째 줄"]);
    assert_eq!(
        profile.attrs("meta[name=description]", "content"),
        ["첫 줄 둘째 줄"]
    );
}
