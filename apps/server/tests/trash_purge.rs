mod support;

use std::{path::PathBuf, time::Duration};

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

const UNKNOWN_POST: &str = "01936f1e-0000-7000-8000-000000000000";

fn 번호(post: &Value) -> &str {
    post["id"].as_str().unwrap()
}

fn 글_주소(post: &Value) -> String {
    format!("/api/posts/{}", 번호(post))
}

fn 휴지통_주소(post: &Value) -> String {
    format!("/api/trash/posts/{}", 번호(post))
}

fn 그림이_든_본문(images: &[&Value]) -> Value {
    let mut content = vec![json!({
        "type": "paragraph",
        "content": [{ "type": "text", "text": "글" }],
    })];
    content.extend(images.iter().map(|image| {
        json!({
            "type": "figure",
            "attrs": {
                "src": image["url"],
                "width": image["width"],
                "height": image["height"],
                "caption": "",
            }
        })
    }));
    json!({ "type": "doc", "content": content })
}

async fn 저장한다(h: &Harness, owner: &Session, post: &Value, edit: Value) -> Value {
    let saved = 글을_저장한다(h, owner, post, edit).await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    saved.json()
}

async fn 초안(h: &Harness, owner: &Session, title: &str, images: &[&Value]) -> Value {
    let post = 새_초안(h, owner).await;
    let edit = json!({ "title": title, "body": 그림이_든_본문(images) });
    저장한다(h, owner, &post, edit).await
}

async fn 비공개_글(h: &Harness, owner: &Session, category: &str, images: &[&Value]) -> Value {
    let post = 새_초안(h, owner).await;
    let edit = json!({ "title": "글", "body": 그림이_든_본문(images), "category_id": category });
    let post = 저장한다(h, owner, &post, edit).await;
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

async fn 휴지통의_제목(h: &Harness, owner: &Session) -> Vec<String> {
    let reply = h.get("/api/trash").session(owner).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| item["title"].as_str().unwrap().to_owned())
        .collect()
}

async fn 꺼낸다(h: &Harness, owner: &Session, post: &Value) -> Reply {
    h.post(&format!("{}/restore", 휴지통_주소(post)))
        .session(owner)
        .await
}

async fn 하나를_비운다(h: &Harness, owner: &Session, post: &Value) -> Reply {
    h.delete(&휴지통_주소(post)).session(owner).await
}

async fn 전부_비운다(h: &Harness, owner: &Session) {
    let reply = h.delete("/api/trash").session(owner).await;
    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
}

fn 없다(reply: &Reply, what: &str) {
    assert_eq!(
        reply.status,
        StatusCode::NOT_FOUND,
        "{what}: {}",
        reply.text()
    );
    assert_eq!(reply.error_code(), "not_found", "{what}");
}

async fn 그림이_열린다(h: &Harness, owner: &Session, image: &Value) -> bool {
    let url = image["url"].as_str().unwrap();
    let reply = h.get(url).session(owner).await;
    match reply.status {
        StatusCode::OK => true,
        StatusCode::NOT_FOUND => false,
        other => panic!("그림 {url}: {other} {}", reply.text()),
    }
}

fn 보관한_파일(h: &Harness, image: &Value) -> Vec<PathBuf> {
    let name = image["url"]
        .as_str()
        .unwrap()
        .trim_start_matches("/media/")
        .to_owned();
    std::fs::read_dir(h.media.path())
        .unwrap()
        .map(|blog| blog.unwrap().path().join(&name))
        .filter(|path| path.exists())
        .collect()
}

async fn 로그인을_이어_가며_기다린다(h: &Harness, owners: &[&Session], days: i64) {
    for _ in 0..days {
        h.clock.advance(TimeDelta::days(1));
        for owner in owners {
            assert!(h.is_logged_in(owner).await);
        }
    }
}

#[sqlx::test]
async fn 지운_지_30일이_되는_순간부터_글은_휴지통에_없고_꺼내거나_읽거나_비울_수_없다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let first = 초안(&h, &owner, "먼저 지운 글", &[]).await;
    let second = 초안(&h, &owner, "하루 뒤에 지운 글", &[]).await;
    지운다(&h, &owner, &first).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 1).await;
    지운다(&h, &owner, &second).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 28).await;
    h.clock
        .advance(TimeDelta::days(1) - TimeDelta::milliseconds(1));
    assert_eq!(
        휴지통의_제목(&h, &owner).await,
        ["하루 뒤에 지운 글", "먼저 지운 글"]
    );
    let read = h.get(&휴지통_주소(&first)).session(&owner).await;
    assert_eq!(read.status, StatusCode::OK, "{}", read.text());

    h.clock.advance(TimeDelta::milliseconds(1));

    없다(&h.get(&휴지통_주소(&first)).session(&owner).await, "읽기");
    없다(&꺼낸다(&h, &owner, &first).await, "꺼내기");
    없다(&하나를_비운다(&h, &owner, &first).await, "비우기");
    없다(&h.get(&글_주소(&first)).session(&owner).await, "글 읽기");
    assert_eq!(휴지통의_제목(&h, &owner).await, ["하루 뒤에 지운 글"]);
    없다(&꺼낸다(&h, &owner, &first).await, "목록을 읽은 뒤의 꺼내기");
    let restored = 꺼낸다(&h, &owner, &second).await;
    assert_eq!(restored.status, StatusCode::OK, "{}", restored.text());
}

#[sqlx::test]
async fn 기한이_지난_글만_쓰던_그림은_휴지통_목록을_읽을_때_파일까지_지워진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let expired_only = 올린_그림(&h, &owner, "ownership.png").await;
    let kept_too = 올린_그림(&h, &owner, "photo.gif").await;
    let expired = 초안(&h, &owner, "기한이 지날 글", &[&expired_only, &kept_too]).await;
    let kept = 초안(&h, &owner, "아직 남은 글", &[&kept_too]).await;
    지운다(&h, &owner, &expired).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 1).await;
    지운다(&h, &owner, &kept).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 29).await;
    assert!(그림이_열린다(&h, &owner, &expired_only).await);

    assert_eq!(휴지통의_제목(&h, &owner).await, ["아직 남은 글"]);

    assert!(!그림이_열린다(&h, &owner, &expired_only).await);
    assert_eq!(보관한_파일(&h, &expired_only), Vec::<PathBuf>::new());
    assert!(그림이_열린다(&h, &owner, &kept_too).await);
    assert_eq!(보관한_파일(&h, &kept_too).len(), 1);
}

#[sqlx::test]
async fn 기한이_지난_글은_다른_글을_휴지통에_넣을_때도_지워진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let expired = 초안(&h, &owner, "기한이 지날 글", &[&png]).await;
    let other = 초안(&h, &owner, "새로 지울 글", &[]).await;
    지운다(&h, &owner, &expired).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 30).await;
    assert!(그림이_열린다(&h, &owner, &png).await);

    지운다(&h, &owner, &other).await;

    assert!(!그림이_열린다(&h, &owner, &png).await);
    assert_eq!(보관한_파일(&h, &png), Vec::<PathBuf>::new());
    assert_eq!(휴지통의_제목(&h, &owner).await, ["새로 지울 글"]);
}

#[sqlx::test]
async fn 기한이_지난_글을_지울_때_다른_블로그의_기한이_지난_글은_그대로다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let mine = 올린_그림(&h, &owner, "ownership.png").await;
    let theirs = 올린_그림(&h, &other.owner, "ownership.png").await;
    assert_eq!(mine["url"], theirs["url"]);
    let my_post = 초안(&h, &owner, "내 글", &[&mine]).await;
    let their_post = 초안(&h, &other.owner, "남의 글", &[&theirs]).await;
    지운다(&h, &owner, &my_post).await;
    지운다(&h, &other.owner, &their_post).await;
    로그인을_이어_가며_기다린다(&h, &[&owner, &other.owner], 30).await;

    assert!(휴지통의_제목(&h, &owner).await.is_empty());

    assert!(!그림이_열린다(&h, &owner, &mine).await);
    assert!(그림이_열린다(&h, &other.owner, &theirs).await);
    assert_eq!(보관한_파일(&h, &theirs).len(), 1);
}

#[sqlx::test]
async fn 하나를_비우면_그_글만_사라지고_다른_글은_꺼낼_수_있다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let emptied = 초안(&h, &owner, "비울 글", &[]).await;
    let kept = 초안(&h, &owner, "휴지통에 남길 글", &[]).await;
    for post in [&emptied, &kept] {
        지운다(&h, &owner, post).await;
    }

    let reply = 하나를_비운다(&h, &owner, &emptied).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert_eq!(휴지통의_제목(&h, &owner).await, ["휴지통에 남길 글"]);
    없다(&꺼낸다(&h, &owner, &emptied).await, "꺼내기");
    없다(&h.get(&휴지통_주소(&emptied)).session(&owner).await, "읽기");
    없다(&하나를_비운다(&h, &owner, &emptied).await, "다시 비우기");
    let restored = 꺼낸다(&h, &owner, &kept).await;
    assert_eq!(restored.status, StatusCode::OK, "{}", restored.text());
}

#[sqlx::test]
async fn 휴지통에_없는_글은_비울_수_없고_그대로_남는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let draft = 초안(&h, &owner, "지우지 않은 글", &[&png]).await;
    let public = 본문을_쓴_공개_글(&h, &owner, &category, 5).await;
    let restored = 초안(&h, &owner, "꺼낸 글", &[]).await;
    지운다(&h, &owner, &restored).await;
    assert_eq!(꺼낸다(&h, &owner, &restored).await.status, StatusCode::OK);

    for post in [&draft, &public, &restored] {
        없다(&하나를_비운다(&h, &owner, post).await, "비우기");
    }
    없다(
        &하나를_비운다(&h, &owner, &json!({ "id": UNKNOWN_POST })).await,
        "모르는 글",
    );
    전부_비운다(&h, &owner).await;

    for post in [&draft, &public, &restored] {
        let reply = h.get(&글_주소(post)).session(&owner).await;
        assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
        assert_eq!(&reply.json(), post);
    }
    assert_eq!(h.get("/posts/1").await.status, StatusCode::OK);
    assert!(그림이_열린다(&h, &owner, &png).await);
}

#[sqlx::test]
async fn 전부_비우면_휴지통의_모든_글과_그_글들만_쓰던_그림이_사라진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let shared_in_trash = 올린_그림(&h, &owner, "ownership.png").await;
    let shared_with_kept = 올린_그림(&h, &owner, "photo.gif").await;
    let first = 초안(&h, &owner, "하나", &[&shared_in_trash, &shared_with_kept]).await;
    let second = 초안(&h, &owner, "둘", &[&shared_in_trash]).await;
    let kept = 초안(&h, &owner, "남긴 글", &[&shared_with_kept]).await;
    for post in [&first, &second] {
        지운다(&h, &owner, post).await;
    }

    전부_비운다(&h, &owner).await;

    assert!(휴지통의_제목(&h, &owner).await.is_empty());
    for post in [&first, &second] {
        없다(&꺼낸다(&h, &owner, post).await, "꺼내기");
    }
    assert!(!그림이_열린다(&h, &owner, &shared_in_trash).await);
    assert_eq!(보관한_파일(&h, &shared_in_trash), Vec::<PathBuf>::new());
    assert!(그림이_열린다(&h, &owner, &shared_with_kept).await);
    assert_eq!(보관한_파일(&h, &shared_with_kept).len(), 1);
    assert_eq!(h.get(&글_주소(&kept)).session(&owner).await.json(), kept);
    전부_비운다(&h, &owner).await;
}

#[sqlx::test]
async fn 비운_글만_쓰던_그림은_열리지_않고_다른_글이나_카드나_표지가_쓰는_그림은_남는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let only_here = 올린_그림(&h, &owner, "ownership.png").await;
    let in_card = 올린_그림(&h, &owner, "photo.gif").await;
    let on_cover = 올린_그림(&h, &owner, "photo.webp").await;
    let emptied = 초안(&h, &owner, "비울 글", &[&only_here, &in_card, &on_cover]).await;
    let covered = 새_초안(&h, &owner).await;
    저장한다(&h, &owner, &covered, json!({ "cover": on_cover["url"] })).await;
    let memo = json!({ "type": "doc", "content": [{
        "type": "image",
        "attrs": {
            "src": in_card["url"],
            "alt": null,
            "title": null,
            "width": in_card["width"],
            "height": in_card["height"],
        }
    }] });
    let card = h
        .post("/api/cards")
        .session(&owner)
        .json(json!({ "title": "카드", "tags": [], "memo": memo }))
        .await;
    assert_eq!(card.status, StatusCode::CREATED, "{}", card.text());
    지운다(&h, &owner, &emptied).await;

    let reply = 하나를_비운다(&h, &owner, &emptied).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(!그림이_열린다(&h, &owner, &only_here).await);
    assert_eq!(보관한_파일(&h, &only_here), Vec::<PathBuf>::new());
    for (image, user) in [(&in_card, "카드"), (&on_cover, "표지")] {
        assert!(그림이_열린다(&h, &owner, image).await, "{user}");
        assert_eq!(보관한_파일(&h, image).len(), 1, "{user}");
    }
}

#[sqlx::test]
async fn 비운_글의_발행본만_쓰던_그림도_지워지고_글_번호는_다시_쓰지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let post = 비공개_글(&h, &owner, &category, &[&png]).await;
    assert_eq!(post["number"], 1);
    let post = 저장한다(
        &h,
        &owner,
        &post,
        json!({ "title": "그림을 뺀 글", "body": 그림이_든_본문(&[]) }),
    )
    .await;
    지운다(&h, &owner, &post).await;

    let reply = 하나를_비운다(&h, &owner, &post).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(!그림이_열린다(&h, &owner, &png).await);
    assert_eq!(보관한_파일(&h, &png), Vec::<PathBuf>::new());
    let next = 본문을_쓴_공개_글(&h, &owner, &category, 5).await;
    assert_eq!(next["number"], 2);
    assert_eq!(h.get("/posts/1").await.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn 다른_블로그의_주인은_남의_휴지통을_비울_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let mine = 올린_그림(&h, &owner, "ownership.png").await;
    let theirs = 올린_그림(&h, &other.owner, "ownership.png").await;
    let my_post = 초안(&h, &owner, "내가 지운 글", &[&mine]).await;
    let their_post = 초안(&h, &other.owner, "남이 지운 글", &[&theirs]).await;
    지운다(&h, &owner, &my_post).await;
    지운다(&h, &other.owner, &their_post).await;

    없다(
        &하나를_비운다(&h, &other.owner, &my_post).await,
        "남의 글 비우기",
    );
    전부_비운다(&h, &other.owner).await;

    assert!(휴지통의_제목(&h, &other.owner).await.is_empty());
    assert!(!그림이_열린다(&h, &other.owner, &theirs).await);
    assert_eq!(휴지통의_제목(&h, &owner).await, ["내가 지운 글"]);
    assert!(그림이_열린다(&h, &owner, &mine).await);
    assert_eq!(보관한_파일(&h, &mine).len(), 1);
}

#[sqlx::test]
async fn 로그인하지_않으면_휴지통을_비울_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let post = 초안(&h, &owner, "지운 글", &[]).await;
    지운다(&h, &owner, &post).await;

    let one = h.delete(&휴지통_주소(&post)).await;
    let all = h.delete("/api/trash").await;

    for reply in [one, all] {
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
        assert_eq!(reply.error_code(), "unauthorized");
    }
    assert_eq!(휴지통의_제목(&h, &owner).await, ["지운 글"]);
}

#[sqlx::test]
async fn 그림_파일을_지우지_못해도_글은_비워지고_남은_파일은_열리지_않으며_다시_올릴_수_있다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let post = 초안(&h, &owner, "비울 글", &[&png]).await;
    지운다(&h, &owner, &post).await;
    let file = 보관한_파일(&h, &png).remove(0);
    let aside = h.media.path().join("aside");
    std::fs::rename(&file, &aside).unwrap();
    std::fs::create_dir(&file).unwrap();

    let reply = 하나를_비운다(&h, &owner, &post).await;

    assert!(file.is_dir(), "파일 지우기가 실패했다");
    std::fs::remove_dir(&file).unwrap();
    std::fs::rename(&aside, &file).unwrap();
    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(휴지통의_제목(&h, &owner).await.is_empty());
    assert!(!그림이_열린다(&h, &owner, &png).await);
    let again = 올린_그림(&h, &owner, "ownership.png").await;
    assert_eq!(again["url"], png["url"]);
    assert!(그림이_열린다(&h, &owner, &again).await);
}

async fn 기다리게_한_뒤_커밋한다(
    other_device: sqlx::PgTransaction<'_>,
    emptying: Call,
) -> Reply {
    let emptying = tokio::spawn(emptying.send());
    tokio::time::sleep(Duration::from_millis(500)).await;
    other_device.commit().await.unwrap();
    emptying.await.unwrap()
}

#[sqlx::test]
async fn 비우는_사이에_다른_글이_그림을_쓰기_시작하면_그림이_남는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let emptied = 초안(&h, &owner, "비울 글", &[&png]).await;
    let saving = 초안(&h, &owner, "저장하고 있는 글", &[]).await;
    지운다(&h, &owner, &emptied).await;
    let mut save = h.pool.begin().await.unwrap();
    sqlx::query(
        "INSERT INTO image_uses (blog_id, image_id, kind, post_id)
         SELECT blog_id, id, 'post_body', $1::uuid FROM images",
    )
    .bind(번호(&saving))
    .execute(&mut *save)
    .await
    .unwrap();

    let reply =
        기다리게_한_뒤_커밋한다(save, h.delete(&휴지통_주소(&emptied)).session(&owner)).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(휴지통의_제목(&h, &owner).await.is_empty());
    assert!(그림이_열린다(&h, &owner, &png).await);
    assert_eq!(보관한_파일(&h, &png).len(), 1);
}

#[sqlx::test]
async fn 그림을_함께_쓰던_다른_글이_동시에_그림을_놓으면_비운_쪽이_그림을_지운다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let emptied = 초안(&h, &owner, "비울 글", &[&png]).await;
    let leaving = 초안(&h, &owner, "함께 사라지는 글", &[&png]).await;
    지운다(&h, &owner, &emptied).await;
    let mut leave = h.pool.begin().await.unwrap();
    sqlx::query("DELETE FROM image_uses WHERE post_id = $1::uuid")
        .bind(번호(&leaving))
        .execute(&mut *leave)
        .await
        .unwrap();
    sqlx::query("SELECT id FROM images FOR UPDATE")
        .execute(&mut *leave)
        .await
        .unwrap();

    let reply =
        기다리게_한_뒤_커밋한다(leave, h.delete(&휴지통_주소(&emptied)).session(&owner)).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(!그림이_열린다(&h, &owner, &png).await);
    assert_eq!(보관한_파일(&h, &png), Vec::<PathBuf>::new());
}

#[sqlx::test]
async fn 비우는_사이에_다른_기기가_꺼낸_글은_그림까지_그대로_남는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let post = 초안(&h, &owner, "꺼낼 글", &[&png]).await;
    let one = 휴지통_주소(&post);

    for (path, status) in [
        (one.as_str(), StatusCode::NOT_FOUND),
        ("/api/trash", StatusCode::NO_CONTENT),
    ] {
        지운다(&h, &owner, &post).await;
        let mut restore = h.pool.begin().await.unwrap();
        sqlx::query("UPDATE posts SET deleted_at = NULL, deleted_by = NULL WHERE id = $1::uuid")
            .bind(번호(&post))
            .execute(&mut *restore)
            .await
            .unwrap();

        let reply = 기다리게_한_뒤_커밋한다(restore, h.delete(path).session(&owner)).await;

        assert_eq!(reply.status, status, "{path}: {}", reply.text());
        let kept = h.get(&글_주소(&post)).session(&owner).await;
        assert_eq!(kept.status, StatusCode::OK, "{path}: {}", kept.text());
        assert_eq!(kept.json(), post, "{path}");
        assert!(그림이_열린다(&h, &owner, &png).await, "{path}");
        assert_eq!(보관한_파일(&h, &png).len(), 1, "{path}");
    }
}

#[sqlx::test]
async fn 기한이_지난_글을_지우지_못해도_목록을_읽고_글을_지우며_그_글은_보이지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let expired = 초안(&h, &owner, "기한이 지날 글", &[]).await;
    let other = 초안(&h, &owner, "새로 지울 글", &[]).await;
    지운다(&h, &owner, &expired).await;
    로그인을_이어_가며_기다린다(&h, &[&owner], 30).await;
    sqlx::raw_sql(
        "CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS
             $$ BEGIN RAISE EXCEPTION 'refused'; END $$;
         CREATE TRIGGER refuse_delete BEFORE DELETE ON posts
             FOR EACH ROW EXECUTE FUNCTION refuse();",
    )
    .execute(&h.pool)
    .await
    .unwrap();

    assert!(휴지통의_제목(&h, &owner).await.is_empty());
    지운다(&h, &owner, &other).await;

    assert_eq!(휴지통의_제목(&h, &owner).await, ["새로 지울 글"]);
    없다(&꺼낸다(&h, &owner, &expired).await, "꺼내기");
}
