mod support;

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

const ALL_BLOCKS_MARKDOWN: &str = include_str!("fixtures/all-blocks.md");
const NOT_UPLOADED: &str =
    "/media/6807e958f8b7d049bed4f20c9285c3481c043a8042eed28dff3c12efdc957d53.png";

fn 주소(post: &Value) -> String {
    format!("/api/posts/{}", post["id"].as_str().unwrap())
}

fn 마크다운_주소(post: &Value) -> String {
    format!("{}/markdown", 주소(post))
}

async fn 읽는다(h: &Harness, owner: &Session, post: &Value) -> Value {
    let reply = h.get(&주소(post)).session(owner).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

async fn 마크다운으로_읽는다(h: &Harness, owner: &Session, post: &Value) -> Value {
    let reply = h.get(&마크다운_주소(post)).session(owner).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()
}

fn 고친_것(read: &Value, changes: Value) -> Value {
    let mut edited = read.clone();
    for (key, value) in changes.as_object().expect("바꿀 것은 JSON 객체다") {
        edited[key] = value.clone();
    }
    edited
}

async fn 올린다(h: &Harness, owner: &Session, edited: &Value) -> Reply {
    h.put(&마크다운_주소(edited))
        .session(owner)
        .json(edited.clone())
        .await
}

async fn 새로_올린다(h: &Harness, owner: &Session, post: Value) -> Reply {
    h.post("/api/posts/markdown")
        .session(owner)
        .json(post)
        .await
}

async fn 저장한_글(h: &Harness, owner: &Session, edit: Value) -> Value {
    let post = 새_초안(h, owner).await;
    let saved = 글을_저장한다(h, owner, &post, edit).await;
    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    saved.json()
}

fn 문서(blocks: Value) -> Value {
    json!({ "type": "doc", "content": blocks })
}

fn 문단(text: &str) -> Value {
    json!({ "type": "paragraph", "content": [{ "type": "text", "text": text }] })
}

fn 메시지(reply: &Reply) -> String {
    reply.json()["error"]["message"]
        .as_str()
        .unwrap()
        .to_owned()
}

#[track_caller]
fn 거절한다(reply: &Reply, name: &str) {
    assert_eq!(
        reply.status,
        StatusCode::BAD_REQUEST,
        "{name}: {}",
        reply.text()
    );
    assert_eq!(reply.error_code(), "validation", "{name}");
}

#[sqlx::test]
async fn 읽은_markdown을_고치지_않고_다시_올리면_글이_조금도_바뀌지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    올린_그림(&h, &owner, "ownership.png").await;
    올린_그림(&h, &owner, "photo.gif").await;
    let study = 카테고리(&h, &owner, "공부").await;
    let dev = 하위_카테고리(&h, &owner, "개발", &study).await;
    let saved = 저장한_글(
        &h,
        &owner,
        json!({
            "title": "모든 블록",
            "body": fixture("all-blocks.json"),
            "category_id": dev,
            "cover": "/covers/sea.svg",
        }),
    )
    .await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;
    assert_eq!(read["markdown"], ALL_BLOCKS_MARKDOWN);
    h.clock.advance(TimeDelta::hours(1));

    let reply = 올린다(&h, &owner, &read).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(reply.json(), read);
    assert_eq!(
        읽는다(&h, &owner, &saved).await,
        saved,
        "version도 고친 때도 본문도 그대로다"
    );
}

#[sqlx::test]
async fn 이미_글에_있는_그림은_올린_기록이나_크기가_달라도_그대로_둔다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let 그림 = |src: &Value, width: u32| json!({ "type": "figure", "attrs": { "src": src, "width": width, "height": 7, "caption": "" } });
    let gone = json!("/media/0000000000000000000000000000000000000000000000000000000000000000.png");
    let body = 문서(json!([문단("앞"), 그림(&png["url"], 999), 그림(&gone, 5)]));
    let saved = 저장한_글(&h, &owner, json!({ "title": "그림", "body": body })).await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;

    let same = 올린다(&h, &owner, &read).await;
    assert_eq!(same.status, StatusCode::OK, "{}", same.text());
    assert_eq!(읽는다(&h, &owner, &saved).await, saved);

    let markdown = read["markdown"].as_str().unwrap().replace("앞", "뒤");
    let edited = 올린다(&h, &owner, &고친_것(&read, json!({ "markdown": markdown }))).await;
    assert_eq!(edited.status, StatusCode::OK, "{}", edited.text());
    assert_eq!(
        읽는다(&h, &owner, &saved).await["body"],
        문서(json!([문단("뒤"), 그림(&png["url"], 999), 그림(&gone, 5)]))
    );
}

#[sqlx::test]
async fn 제목이나_표지나_카테고리만_바꾸면_본문은_그대로이고_version이_하나_오른다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let study = 카테고리(&h, &owner, "공부").await;
    let dev = 하위_카테고리(&h, &owner, "개발", &study).await;
    let body = fixture("all-blocks.json");
    let saved = 저장한_글(&h, &owner, json!({ "title": "옛 제목", "body": body })).await;
    h.clock.advance(TimeDelta::hours(1));

    for (change, field, stored) in [
        (json!({ "title": "새 제목" }), "title", json!("새 제목")),
        (
            json!({ "cover": "/covers/lake.svg" }),
            "cover",
            json!("/covers/lake.svg"),
        ),
        (
            json!({ "category": "공부/개발" }),
            "category_id",
            json!(dev),
        ),
        (json!({ "category": "공부" }), "category_id", json!(study)),
        (json!({ "category": null }), "category_id", Value::Null),
    ] {
        let before = 마크다운으로_읽는다(&h, &owner, &saved).await;
        let reply = 올린다(&h, &owner, &고친_것(&before, change.clone())).await;

        assert_eq!(reply.status, StatusCode::OK, "{change}: {}", reply.text());
        let version = before["version"].as_i64().unwrap() + 1;
        assert_eq!(
            reply.json(),
            고친_것(
                &고친_것(&before, change.clone()),
                json!({ "version": version })
            )
        );
        let after = 읽는다(&h, &owner, &saved).await;
        assert_eq!(after[field], stored, "{change}");
        assert_eq!(after["version"], version, "{change}");
        assert_eq!(after["body"], body, "{change}");
        assert_eq!(after["updated_at"], "2026-12-04T02:00:00Z", "{change}");
    }
}

fn 너비를_정한_표(width: u32, text: &str) -> Value {
    json!({ "type": "table", "content": [{ "type": "tableRow", "content": [{
        "type": "tableHeader",
        "attrs": { "colspan": 1, "rowspan": 1, "colwidth": [width] },
        "content": [문단(text)],
    }] }] })
}

#[sqlx::test]
async fn 문단_하나만_고치면_나머지_맨_위_블록은_원본_그대로다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let link = json!({ "type": "paragraph", "content": [{ "type": "text", "text": "링크", "marks": [
        { "type": "link", "attrs": { "href": "https://example.com", "target": "_blank", "rel": "nofollow" } }
    ] }] });
    let broken_line = json!({ "type": "paragraph", "content": [
        { "type": "text", "text": "나뉜 " }, { "type": "text", "text": "글자\n줄" }
    ] });
    let saved = 저장한_글(
        &h,
        &owner,
        json!({ "title": "표", "body": 문서(json!([
            너비를_정한_표(120, "같은 표"),
            문단("고칠 문단"),
            link,
            너비를_정한_표(340, "같은 표"),
            broken_line,
            문단("지울 문단"),
            너비를_정한_표(200, "끝의 표"),
        ])) }),
    )
    .await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;
    assert_eq!(
        read["markdown"],
        "| 같은 표 |\n| --- |\n\n고칠 문단\n\n[링크](https://example.com)\n\n| 같은 표 |\n| --- |\n\n나뉜 글자\\\n줄\n\n지울 문단\n\n| 끝의 표 |\n| --- |\n"
    );

    let edited = 올린다(
        &h,
        &owner,
        &고친_것(&read, json!({ "markdown": "| 같은 표 |\n| --- |\n\n**고친** 문단\n\n새 문단\n\n[링크](https://example.com)\n\n| 같은 표 |\n| --- |\n\n나뉜 글자\\\n줄\n\n| 끝의 표 |\n| --- |\n" })),
    )
    .await;

    assert_eq!(edited.status, StatusCode::OK, "{}", edited.text());
    assert_eq!(
        읽는다(&h, &owner, &saved).await["body"],
        문서(json!([
            너비를_정한_표(120, "같은 표"),
            { "type": "paragraph", "content": [
                { "type": "text", "text": "고친", "marks": [{ "type": "bold" }] },
                { "type": "text", "text": " 문단" },
            ] },
            문단("새 문단"),
            link,
            너비를_정한_표(340, "같은 표"),
            broken_line,
            너비를_정한_표(200, "끝의 표"),
        ]))
    );
}

#[sqlx::test]
async fn 고친_표는_너비를_잃고_옮긴_표는_너비가_남는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let saved = 저장한_글(
        &h,
        &owner,
        json!({ "title": "표", "body": 문서(json!([
            너비를_정한_표(120, "고칠 표"),
            문단("가운데"),
            너비를_정한_표(340, "옮길 표"),
        ])) }),
    )
    .await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;

    let edited = 올린다(
        &h,
        &owner,
        &고친_것(
            &read,
            json!({ "markdown": "| 옮길 표 |\n| --- |\n\n가운데\n\n| 고친 표 |\n| --- |\n" }),
        ),
    )
    .await;

    assert_eq!(edited.status, StatusCode::OK, "{}", edited.text());
    let changed = json!({ "type": "table", "content": [{ "type": "tableRow", "content": [
        { "type": "tableHeader", "content": [문단("고친 표")] },
    ] }] });
    assert_eq!(
        읽는다(&h, &owner, &saved).await["body"],
        문서(json!([
            너비를_정한_표(340, "옮길 표"),
            문단("가운데"),
            changed
        ]))
    );
}

#[sqlx::test]
async fn markdown으로_새_글을_만들면_초안이_되고_본문과_검색과_카테고리가_채워진다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let study = 카테고리(&h, &owner, "공부").await;
    let dev = 하위_카테고리(&h, &owner, "개발", &study).await;

    let reply = 새로_올린다(
        &h,
        &owner,
        json!({
            "title": "배포 전에 확인할 것",
            "category": "공부/개발",
            "cover": "/covers/sea.svg",
            "markdown": "첫 문단이다.\n이어진 줄.\n\n<callout>\n\n**백업**을 본다.\n\n- 그림 폴더\n\n</callout>\n",
        }),
    )
    .await;

    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.text());
    let made = reply.json();
    assert_eq!(
        made,
        json!({
            "id": made["id"],
            "state": "draft",
            "title": "배포 전에 확인할 것",
            "category": "공부/개발",
            "cover": "/covers/sea.svg",
            "version": 1,
            "markdown": "첫 문단이다. 이어진 줄.\n\n<callout>\n\n**백업**을 본다.\n\n- 그림 폴더\n\n</callout>\n",
        })
    );
    let post = 읽는다(&h, &owner, &made).await;
    assert_eq!(post["category_id"], json!(dev));
    assert_eq!(
        post["body"],
        문서(json!([
            문단("첫 문단이다. 이어진 줄."),
            { "type": "callout", "content": [
                { "type": "paragraph", "content": [
                    { "type": "text", "text": "백업", "marks": [{ "type": "bold" }] },
                    { "type": "text", "text": "을 본다." },
                ] },
                { "type": "bulletList", "content": [
                    { "type": "listItem", "content": [문단("그림 폴더")] },
                ] },
            ] },
        ]))
    );
    let found = h.get("/api/posts?q=폴더").session(&owner).await.json();
    assert_eq!(found["posts"][0]["id"], made["id"]);
}

#[sqlx::test]
async fn 카테고리와_표지가_없고_본문이_빈_글도_만든다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let reply = 새로_올린다(&h, &owner, json!({ "title": "", "markdown": "" })).await;

    assert_eq!(reply.status, StatusCode::CREATED, "{}", reply.text());
    let post = 읽는다(&h, &owner, &reply.json()).await;
    assert_eq!(post["category_id"], Value::Null);
    assert_eq!(post["cover"], Value::Null);
    assert_eq!(post["body"], 문서(json!([{ "type": "paragraph" }])));
}

#[sqlx::test]
async fn 읽은_뒤에_글이_바뀌었으면_저장하지_않고_지금_글을_읽을_때의_모양으로_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let saved = 저장한_글(
        &h,
        &owner,
        json!({ "title": "처음", "body": 문서(json!([문단("처음 쓴 말")])) }),
    )
    .await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;
    let owners = 글을_저장한다(
        &h,
        &owner,
        &saved,
        json!({ "title": "주인이 고친 제목", "body": 문서(json!([문단("주인이 고친 말")])) }),
    )
    .await
    .json();

    for stale in [
        read.clone(),
        고친_것(&read, json!({ "markdown": "에이전트가 고친 말\n" })),
    ] {
        let reply = 올린다(&h, &owner, &stale).await;

        assert_eq!(reply.status, StatusCode::CONFLICT, "{}", reply.text());
        assert_eq!(reply.error_code(), "version_conflict");
        assert_eq!(
            reply.json()["error"]["current"],
            json!({
                "id": saved["id"],
                "state": "draft",
                "title": "주인이 고친 제목",
                "category": null,
                "cover": null,
                "version": owners["version"],
                "markdown": "주인이 고친 말\n",
            })
        );
    }
    assert_eq!(읽는다(&h, &owner, &saved).await, owners);
}

#[sqlx::test]
async fn 새로_적은_그림의_크기는_올릴_때_잰_값이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let url = png["url"].as_str().unwrap();
    let post = 새_초안(&h, &owner).await;
    let read = 마크다운으로_읽는다(&h, &owner, &post).await;
    let markdown = format!("![바다](<{url}>)\n\n> 인용\n>\n> ![]({url})\n");

    let reply = 올린다(&h, &owner, &고친_것(&read, json!({ "markdown": markdown }))).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    let 그림 = |caption: &str| json!({ "type": "figure", "attrs": { "src": url, "width": 3, "height": 2, "caption": caption } });
    assert_eq!(
        읽는다(&h, &owner, &post).await["body"],
        문서(json!([
            그림("바다"),
            { "type": "blockquote", "content": [문단("인용"), 그림("")] },
        ]))
    );
}

#[sqlx::test]
async fn markdown으로_넣은_그림도_글의_그림으로_기록되어_발행하면_독자가_본다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    카테고리(&h, &owner, "사진").await;
    let png = 올린_그림(&h, &owner, "ownership.png").await;
    let url = png["url"].as_str().unwrap();
    let made = 새로_올린다(
        &h,
        &owner,
        json!({ "title": "사진", "category": "사진", "markdown": format!("![]({url})") }),
    )
    .await;
    assert_eq!(made.status, StatusCode::CREATED, "{}", made.text());
    assert_eq!(h.get(url).await.status, StatusCode::NOT_FOUND);

    let published = 발행한다(&h, &owner, &made.json()).await;

    assert_eq!(published.status, StatusCode::OK, "{}", published.text());
    assert_eq!(h.get(url).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn 서버가_모르는_것이_들어_있으면_저장하지_않고_틀린_줄과_까닭을_알린다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    let others_png = 올린_그림(&h, &other.owner, "ownership.png").await;
    assert_eq!(others_png["url"], NOT_UPLOADED);
    let saved = 저장한_글(
        &h,
        &owner,
        json!({ "title": "그대로", "body": 문서(json!([문단("그대로")])) }),
    )
    .await;
    let read = 마크다운으로_읽는다(&h, &owner, &saved).await;

    for (name, markdown, line, reason) in [
        (
            "모르는 태그",
            "첫 줄\n\n<calout>\n\n글\n\n</calout>\n",
            3,
            "모르는 태그다: <calout>",
        ),
        (
            "글자 사이의 모르는 태그",
            "첫 줄\n둘째 <mark>줄</mark>\n",
            2,
            "모르는 태그다: <mark>",
        ),
        (
            "닫히지 않은 블록 태그",
            "첫 줄\n\n<callout>\n\n글\n\n끝\n",
            3,
            "닫히지 않은 태그다: <callout>",
        ),
        (
            "닫히지 않은 글자 태그",
            "첫 줄\n\n둘째 <u>줄\n",
            3,
            "닫히지 않은 태그다: <u>",
        ),
        (
            "넷째 단계 제목",
            "# 제목\n\n#### 넷째 단계\n",
            3,
            "세 단계까지",
        ),
        (
            "스펙에 없는 HTML",
            "첫 줄\n\n<div class=\"box\">\n글\n</div>\n",
            3,
            "모르는 태그다: <div class=\"box\">",
        ),
        (
            "HTML 주석",
            "첫 줄\n\n<!-- 나중에 -->\n",
            3,
            "모르는 태그다: <!-- 나중에 -->",
        ),
        (
            "다른 블로그에만 올린 그림",
            &format!("첫 줄\n\n![]({NOT_UPLOADED})\n"),
            3,
            "이 블로그에 올린 그림의 주소가 아니다: /media/6807e958",
        ),
        (
            "바깥 그림",
            "- 항목\n\n  ![](https://example.com/a.png)\n",
            3,
            "이 블로그에 올린 그림의 주소가 아니다: https://example.com/a.png",
        ),
        (
            "칸을 합친 표",
            "<table>\n\n<tr>\n\n<td colspan=\"2\">\n\n글\n\n</td>\n\n</tr>\n\n</table>\n",
            5,
            "칸을 합친 표",
        ),
        (
            "javascript 링크",
            "첫 줄\n\n[글](javascript:alert)\n",
            3,
            "http, https, mailto",
        ),
        (
            "상대 주소 링크",
            "[글](/posts/1)\n",
            1,
            "http, https, mailto",
        ),
    ] {
        let edited = 올린다(&h, &owner, &고친_것(&read, json!({ "markdown": markdown }))).await;
        let made = 새로_올린다(
            &h,
            &owner,
            json!({ "title": "새 글", "markdown": markdown }),
        )
        .await;

        for reply in [edited, made] {
            거절한다(&reply, name);
            let message = 메시지(&reply);
            assert!(
                message.contains(&format!("{line}번째 줄")) && message.contains(reason),
                "{name}: {message}"
            );
        }
    }
    assert_eq!(읽는다(&h, &owner, &saved).await, saved);
    let list = h.get("/api/posts").session(&owner).await.json();
    assert_eq!(list["private_total"], 1, "거절한 새 글은 남지 않는다");
}

#[sqlx::test]
async fn 저장하면_다시_열_수_없는_깊이와_표지와_카테고리는_거절한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    카테고리(&h, &owner, "공부").await;
    let post = 새_초안(&h, &owner).await;
    let read = 마크다운으로_읽는다(&h, &owner, &post).await;
    let 겹친_인용 = |depth: usize| {
        let quotes: String = (1..=depth)
            .map(|level| format!("{0}글\n{0}\n", "> ".repeat(level)))
            .collect();
        format!("첫 줄\n\n{quotes}")
    };

    for (name, change, reason) in [
        (
            "너무 깊다",
            json!({ "markdown": 겹친_인용(61) }),
            "3번째 줄",
        ),
        (
            "아주 깊다",
            json!({ "markdown": format!("첫 줄\n\n{}글", "> ".repeat(100_000)) }),
            "3번째 줄",
        ),
        (
            "모르는 표지",
            json!({ "cover": "/covers/none.svg" }),
            "표지",
        ),
        (
            "없는 카테고리",
            json!({ "category": "공부/개발" }),
            "공부/개발",
        ),
        ("빈 카테고리", json!({ "category": "" }), "카테고리"),
    ] {
        let reply = 올린다(&h, &owner, &고친_것(&read, change)).await;
        거절한다(&reply, name);
        assert!(메시지(&reply).contains(reason), "{name}: {}", reply.text());
    }
    assert_eq!(읽는다(&h, &owner, &post).await, post);

    let deepest = 올린다(
        &h,
        &owner,
        &고친_것(&read, json!({ "markdown": 겹친_인용(60) })),
    )
    .await;
    assert_eq!(deepest.status, StatusCode::OK, "{}", deepest.text());
    let reopened = 읽는다(&h, &owner, &post).await;
    let saved_again = 글을_저장한다(&h, &owner, &reopened, json!({})).await;
    assert_eq!(
        saved_again.status,
        StatusCode::OK,
        "글쓰기 화면이 그대로 다시 저장한다: {}",
        saved_again.text()
    );
}

#[sqlx::test]
async fn 이름에_빗금이_든_옛_카테고리는_경로가_하나로_정해질_때만_고른다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let study = 카테고리(&h, &owner, "공부").await;
    let under = 하위_카테고리(&h, &owner, "개발", &study).await;
    let top = 카테고리(&h, &owner, "옛 이름").await;
    let alone = 카테고리(&h, &owner, "옛 이름 둘").await;
    for (id, name) in [(&top, "공부/개발"), (&alone, "읽고/쓰기")] {
        sqlx::query("UPDATE categories SET name = $2 WHERE id = $1::uuid")
            .bind(id)
            .bind(name)
            .execute(&h.pool)
            .await
            .unwrap();
    }
    let 글 = async |category: Option<&str>| {
        저장한_글(
            &h,
            &owner,
            json!({ "title": "글", "category_id": category }),
        )
        .await
    };

    for category in [&under, &top] {
        let saved = 글(Some(category)).await;
        let read = 마크다운으로_읽는다(&h, &owner, &saved).await;
        assert_eq!(read["category"], "공부/개발");

        let same = 올린다(&h, &owner, &read).await;
        assert_eq!(same.status, StatusCode::OK, "{}", same.text());
        assert_eq!(읽는다(&h, &owner, &saved).await, saved);

        let edited = 올린다(&h, &owner, &고친_것(&read, json!({ "title": "고친 제목" }))).await;
        assert_eq!(edited.status, StatusCode::OK, "{}", edited.text());
        assert_eq!(
            읽는다(&h, &owner, &saved).await["category_id"],
            json!(category),
            "지금 카테고리가 그 경로이면 그대로 둔다"
        );
    }

    let elsewhere = 글(None).await;
    let read = 마크다운으로_읽는다(&h, &owner, &elsewhere).await;
    let ambiguous = 올린다(
        &h,
        &owner,
        &고친_것(&read, json!({ "category": "공부/개발" })),
    )
    .await;
    거절한다(&ambiguous, "경로가 둘을 가리킨다");
    assert!(
        메시지(&ambiguous).contains("둘 이상"),
        "{}",
        ambiguous.text()
    );
    let new = 새로_올린다(
        &h,
        &owner,
        json!({ "title": "새 글", "category": "공부/개발", "markdown": "글" }),
    )
    .await;
    거절한다(&new, "새 글의 경로가 둘을 가리킨다");

    let only = 올린다(
        &h,
        &owner,
        &고친_것(&read, json!({ "category": "읽고/쓰기" })),
    )
    .await;
    assert_eq!(only.status, StatusCode::OK, "{}", only.text());
    assert_eq!(
        읽는다(&h, &owner, &elsewhere).await["category_id"],
        json!(alone)
    );
}

#[sqlx::test]
async fn 로그인하지_않으면_막히고_다른_블로그의_글과_카테고리는_없는_것이다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await;
    카테고리(&h, &other.owner, "남의 카테고리").await;
    let post = 새_초안(&h, &owner).await;
    let read = 마크다운으로_읽는다(&h, &owner, &post).await;
    let edited = 고친_것(&read, json!({ "title": "고친 제목" }));

    let put = h.put(&마크다운_주소(&post)).json(edited.clone()).await;
    let made = h
        .post("/api/posts/markdown")
        .json(json!({ "title": "새 글", "markdown": "글" }))
        .await;
    for reply in [put, made] {
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    }
    let others = 올린다(&h, &other.owner, &edited).await;
    assert_eq!(others.status, StatusCode::NOT_FOUND, "{}", others.text());
    assert_eq!(others.error_code(), "not_found");
    let others_category = 올린다(
        &h,
        &owner,
        &고친_것(&read, json!({ "category": "남의 카테고리" })),
    )
    .await;
    거절한다(&others_category, "남의 카테고리");
    assert_eq!(읽는다(&h, &owner, &post).await, post);
}
