mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;
use url::form_urlencoded::byte_serialize;

const MAX_BODY_BYTES: usize = 1024 * 1024;

fn 퍼센트로(text: &str) -> String {
    byte_serialize(text.as_bytes()).collect()
}

async fn 만든다(h: &Harness, owner: &Session, path: &str, body: &str) -> Value {
    let reply = h
        .put(&format!("/api/memory/{}", 퍼센트로(path)))
        .session(owner)
        .json(json!({ "body": body }))
        .await;
    assert_eq!(
        reply.status,
        StatusCode::CREATED,
        "{path:?}: {}",
        reply.text()
    );
    reply.json()
}

async fn 찾기를_부른다(h: &Harness, owner: &Session, text: &str) -> Reply {
    h.get(&format!("/api/search/memory?q={}", 퍼센트로(text)))
        .session(owner)
        .await
}

fn 찾은_것(reply: &Reply) -> Vec<Value> {
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    reply.json()["files"]
        .as_array()
        .expect("files는 배열이다")
        .clone()
}

fn 경로들(files: &[Value]) -> Vec<String> {
    files
        .iter()
        .map(|file| file["path"].as_str().expect("경로").to_owned())
        .collect()
}

async fn 찾는다(h: &Harness, owner: &Session, text: &str) -> Vec<Value> {
    찾은_것(&찾기를_부른다(h, owner, text).await)
}

async fn 찾은_경로(h: &Harness, owner: &Session, text: &str) -> Vec<String> {
    경로들(&찾는다(h, owner, text).await)
}

fn 거절됐다(reply: &Reply, status: StatusCode, code: &str, 까닭: &str) {
    assert_eq!(reply.status, status, "{까닭}: {}", reply.text());
    assert_eq!(reply.error_code(), code, "{까닭}");
}

#[sqlx::test]
async fn 본문에_글자가_든_메모리의_경로와_맞은_줄을_경로_순서로_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let second = 만든다(
        &h,
        &owner,
        "작업/b.md",
        "# 오늘\n\n배포하고 쉰다\n끝\n배포 배포",
    )
    .await;
    let first = 만든다(&h, &owner, "사실/a.md", "재배포").await;
    만든다(&h, &owner, "사실/없음.md", "배 포").await;

    let reply = 찾기를_부른다(&h, &owner, "배포").await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(
        reply.json(),
        json!({
            "files": [
                {
                    "path": "사실/a.md",
                    "version": first["version"],
                    "updated_at": "2026-12-04T01:00:00Z",
                    "matched_line_count": 1,
                    "matched_lines": [{ "number": 1, "text": "재배포", "cut": false }],
                },
                {
                    "path": "작업/b.md",
                    "version": second["version"],
                    "updated_at": "2026-12-04T01:00:00Z",
                    "matched_line_count": 2,
                    "matched_lines": [
                        { "number": 3, "text": "배포하고 쉰다", "cut": false },
                        { "number": 5, "text": "배포 배포", "cut": false },
                    ],
                },
            ]
        })
    );
}

#[sqlx::test]
async fn 로그인하지_않으면_찾지_못한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "비밀.md", "hidden 본문").await;

    for address in ["/api/search/memory?q=hidden", "/api/search/memory"] {
        let reply = h.get(address).await;
        거절됐다(&reply, StatusCode::UNAUTHORIZED, "unauthorized", address);
        assert!(!reply.text().contains("비밀.md"), "{}", reply.text());
    }
    assert_eq!(찾은_경로(&h, &owner, "hidden").await, ["비밀.md"]);
}

#[sqlx::test]
async fn 다른_블로그의_메모리와_ai_세팅_서랍에_든_것은_나오지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let other = h.another_blog().await.owner;
    만든다(&h, &owner, "내것.md", "같은 글자").await;
    만든다(&h, &other, "남의것.md", "같은 글자").await;
    sqlx::raw_sql(
        "INSERT INTO drawer_files (id, blog_id, drawer, path, body, version, created_at, updated_at)
         SELECT gen_random_uuid(), id, 'ai_settings', 'CLAUDE.md', '같은 글자', 1, now(), now() FROM blogs",
    )
    .execute(&h.pool)
    .await
    .expect("AI 세팅 서랍에 바로 넣는다");

    assert_eq!(찾은_경로(&h, &owner, "같은 글자").await, ["내것.md"]);
    assert_eq!(찾은_경로(&h, &other, "같은 글자").await, ["남의것.md"]);
}

#[sqlx::test]
async fn 찾을_글자는_빈칸까지_통째로_하나의_구절이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "붙음.md", "세션백업").await;
    만든다(&h, &owner, "띄움.md", "세션 백업").await;
    만든다(&h, &owner, "따로.md", "백업 그리고 세션").await;
    만든다(&h, &owner, "두줄.md", "세션\n백업").await;
    만든다(&h, &owner, "탭.md", "세션\t백업").await;

    assert_eq!(찾은_경로(&h, &owner, "세션 백업").await, ["띄움.md"]);
    assert_eq!(찾은_경로(&h, &owner, "세션\t백업").await, ["탭.md"]);
    assert_eq!(
        찾은_경로(&h, &owner, " 백업").await,
        ["띄움.md"],
        "앞의 빈칸"
    );
    assert_eq!(
        찾은_경로(&h, &owner, "백업 ").await,
        ["따로.md"],
        "뒤의 빈칸"
    );
}

#[sqlx::test]
async fn 기호는_무늬가_아니라_그_글자_그대로_맞춘다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "글자.md", "axb ab a.b").await;
    for (path, body) in [
        ("퍼센트.md", "a%b"),
        ("밑줄.md", "a_b"),
        ("별표.md", "a*b"),
        ("괄호.md", "a[b"),
        ("역빗금.md", "a\\b"),
        ("따옴표.md", "a'b"),
        ("더하기.md", "a+b"),
        ("물음표.md", "a?b"),
        ("퍼센트인코딩.md", "a%20b"),
    ] {
        만든다(&h, &owner, path, body).await;
        assert_eq!(찾은_경로(&h, &owner, body).await, [path], "{body}");
    }
    for pattern in ["a%%b", "a.*b", "[ab]", "\\\\", "^a", "b$"] {
        assert!(찾은_경로(&h, &owner, pattern).await.is_empty(), "{pattern}");
    }
}

#[sqlx::test]
async fn 대소문자를_가리지_않고_준_줄은_적힌_그대로다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "a.md", "Rust와 ÉCLAIR").await;

    for text in ["rust", "RUST", "rUsT", "éclair", "Éclair"] {
        let found = 찾는다(&h, &owner, text).await;
        assert_eq!(경로들(&found), ["a.md"], "{text}");
        assert_eq!(
            found[0]["matched_lines"][0]["text"], "Rust와 ÉCLAIR",
            "{text}"
        );
    }
}

#[sqlx::test]
async fn 풀어_쓴_한글과_합친_한글은_같은_글자이고_저장된_본문은_그대로다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let composed = "각오";
    let decomposed = "\u{1100}\u{1161}\u{11a8}\u{110b}\u{1169}";
    만든다(&h, &owner, "1.md", &format!("큰 {composed}다")).await;
    만든다(&h, &owner, "2.md", &format!("큰 {decomposed}다")).await;

    for text in [composed, decomposed] {
        let found = 찾는다(&h, &owner, text).await;
        assert_eq!(경로들(&found), ["1.md", "2.md"], "{text:?}");
        assert_eq!(
            found[1]["matched_lines"][0]["text"],
            format!("큰 {decomposed}다"),
            "준 줄도 저장된 그대로다"
        );
    }
    assert!(
        찾은_경로(&h, &owner, "가").await.is_empty(),
        "받침이 있는 글자의 앞부분은 다른 글자다"
    );
    let read = h.get("/api/memory/2.md").session(&owner).await.json();
    assert_eq!(read["body"], format!("큰 {decomposed}다"));
}

#[sqlx::test]
async fn 줄_끝이_무엇이든_줄_번호를_세고_줄_끝은_주지_않는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(
        &h,
        &owner,
        "a.md",
        "\u{feff}첫째 표식\r\n\r\n셋째 표식\n\r다섯째 표식\r\n",
    )
    .await;

    let found = 찾는다(&h, &owner, "표식").await;

    assert_eq!(
        found[0]["matched_lines"],
        json!([
            { "number": 1, "text": "\u{feff}첫째 표식", "cut": false },
            { "number": 3, "text": "셋째 표식", "cut": false },
            { "number": 5, "text": "다섯째 표식", "cut": false },
        ])
    );
}

#[sqlx::test]
async fn 찾을_글자는_합친_글자로_1자부터_255자까지다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let longest = "각".repeat(255);
    let decomposed = "\u{1100}\u{1161}\u{11a8}".repeat(255);
    만든다(&h, &owner, "a.md", &longest).await;

    for text in ["각", &longest, &decomposed] {
        assert_eq!(찾은_경로(&h, &owner, text).await, ["a.md"]);
    }

    let too_long = "각".repeat(256);
    for (까닭, text) in [
        ("빈 글자", ""),
        ("빈칸뿐", "  "),
        ("탭뿐", "\t"),
        ("전각 빈칸뿐", "\u{3000}"),
        ("256자", too_long.as_str()),
        ("줄바꿈", "a\nb"),
        ("캐리지 리턴", "a\rb"),
        ("널", "a\0b"),
    ] {
        let reply = 찾기를_부른다(&h, &owner, text).await;
        거절됐다(&reply, StatusCode::BAD_REQUEST, "validation", 까닭);
    }
    for address in [
        "/api/search/memory",
        "/api/search/memory?prefix=a",
        "/api/search/memory?q=a&prefix=%00",
        "/api/search/memory?q=%B9%E8%C6%F7",
        "/api/search/memory?q=a&prefix=%B9",
    ] {
        let reply = h.get(address).session(&owner).await;
        거절됐다(&reply, StatusCode::BAD_REQUEST, "validation", address);
    }
}

#[sqlx::test]
async fn 경로_머리로_추린_메모리에서만_찾는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    for path in ["work", "work/a", "work_log", "home/work/c", "각/a"] {
        만든다(&h, &owner, path, "body").await;
    }
    만든다(&h, &owner, "work/b", "other").await;

    for (prefix, expected) in [
        ("work", vec!["work", "work/a", "work_log"]),
        ("work%2F", vec!["work/a"]),
        ("work_", vec!["work_log"]),
        ("%25", vec![]),
        ("Work", vec![]),
        ("%E1%84%80%E1%85%A1%E1%86%A8", vec!["각/a"]),
        (
            "",
            vec!["home/work/c", "work", "work/a", "work_log", "각/a"],
        ),
    ] {
        let reply = h
            .get(&format!("/api/search/memory?q=body&prefix={prefix}"))
            .session(&owner)
            .await;
        assert_eq!(경로들(&찾은_것(&reply)), expected, "{prefix}");
    }
}

#[sqlx::test]
async fn 경로에만_있는_글자로는_나오지_않고_맞은_것이_없으면_빈_목록이다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "경로표식/a.md", "본문").await;
    만든다(&h, &owner, "빈본문.md", "").await;

    let reply = 찾기를_부른다(&h, &owner, "경로표식").await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(reply.json(), json!({ "files": [] }));
}

#[sqlx::test]
async fn 맞은_메모리는_모두_주고_메모리마다_줄은_셋까지만_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let body = "맞음\n아님\n".repeat(500);
    sqlx::query(
        "INSERT INTO drawer_files (id, blog_id, drawer, path, body, created_at, updated_at)
         SELECT gen_random_uuid(), blogs.id, 'memory', 'm' || lpad(n::text, 4, '0'), $1, now(), now()
         FROM blogs, generate_series(1, 1200) n",
    )
    .bind(&body)
    .execute(&h.pool)
    .await
    .expect("메모리 1200개를 바로 넣는다");

    let found = 찾는다(&h, &owner, "맞음").await;

    let every_path: Vec<String> = (1..=1200).map(|n| format!("m{n:04}")).collect();
    assert_eq!(경로들(&found), every_path);
    for file in &found {
        assert_eq!(file["matched_line_count"], 500, "자르기 전의 수다");
        assert_eq!(
            file["matched_lines"],
            json!([
                { "number": 1, "text": "맞음", "cut": false },
                { "number": 3, "text": "맞음", "cut": false },
                { "number": 5, "text": "맞음", "cut": false },
            ])
        );
    }
}

#[sqlx::test]
async fn 긴_줄은_맞은_자리를_포함해_200자까지만_주고_잘랐다고_알린다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let whole = format!("{}맞음", "가".repeat(198));
    만든다(&h, &owner, "1.md", &whole).await;
    만든다(&h, &owner, "2.md", &format!("맞음{}", "가".repeat(199))).await;
    만든다(&h, &owner, "3.md", &format!("{}맞음", "가".repeat(199))).await;
    let middle = format!(
        "{}맞음{}",
        "\u{1100}\u{1161}".repeat(5000),
        "나".repeat(5000)
    );
    만든다(&h, &owner, "4.md", &middle).await;

    let found = 찾는다(&h, &owner, "맞음").await;

    let lines: Vec<(String, bool)> = found
        .iter()
        .map(|file| {
            let line = &file["matched_lines"][0];
            (
                line["text"].as_str().expect("줄").to_owned(),
                line["cut"].as_bool().expect("잘랐는지"),
            )
        })
        .collect();
    assert_eq!(
        lines,
        [
            (whole, false),
            (format!("맞음{}", "가".repeat(198)), true),
            (format!("{}맞음", "가".repeat(198)), true),
            (
                format!(
                    "\u{1161}{}맞음{}",
                    "\u{1100}\u{1161}".repeat(49),
                    "나".repeat(99)
                ),
                true
            ),
        ]
    );
}

#[sqlx::test]
async fn 본문이_1mib인_메모리도_끝까지_찾는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let mark = "끝의 표식";
    let room = MAX_BODY_BYTES - mark.len();
    let one_line = format!("{}{mark}", "a".repeat(room));
    let many_lines = format!("{}{mark}", "\n".repeat(room));
    만든다(&h, &owner, "1.md", &one_line).await;
    만든다(&h, &owner, "2.md", &many_lines).await;

    let found = 찾는다(&h, &owner, mark).await;

    assert_eq!(
        found[0]["matched_lines"],
        json!([{
            "number": 1,
            "text": format!("{}{mark}", "a".repeat(195)),
            "cut": true,
        }])
    );
    assert_eq!(
        found[1]["matched_lines"],
        json!([{ "number": room + 1, "text": mark, "cut": false }])
    );
}

#[sqlx::test]
async fn 낱말_끝에서_소문자가_달라지는_글자도_낱말의_어디에_있든_찾는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "가운데.md", "ΟΔΟΣΑ").await;
    만든다(&h, &owner, "끝.md", "ΟΔΟΣ").await;

    assert_eq!(찾은_경로(&h, &owner, "ΟΔΟΣ").await, ["가운데.md", "끝.md"]);
}

#[sqlx::test]
async fn 찾을_글자가_200자보다_길면_맞은_자리의_앞_200자를_준다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let long = format!("처음{}", "나".repeat(253));
    만든다(&h, &owner, "a.md", &format!("가가{long}다")).await;

    let found = 찾는다(&h, &owner, &long).await;

    assert_eq!(
        found[0]["matched_lines"],
        json!([{
            "number": 1,
            "text": format!("처음{}", "나".repeat(198)),
            "cut": true,
        }])
    );
}

#[sqlx::test]
async fn nfc에서_모양이_바뀌는_글자가_이어진_긴_줄도_맞은_자리를_보인다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    for (around, sought) in [("e\u{301}", "표식"), ("\u{f900}", "\u{f9e6}")] {
        let path = format!("{sought}.md");
        let line = format!("{}{sought}{}", around.repeat(500), around.repeat(500));
        만든다(&h, &owner, &path, &line).await;

        let found = 찾는다(&h, &owner, sought).await;

        assert_eq!(found.len(), 1, "{sought}");
        let text = found[0]["matched_lines"][0]["text"].as_str().expect("줄");
        assert_eq!(text.chars().count(), 200, "{sought}");
        assert!(text.contains(sought), "{sought}: {text}");
    }
}
