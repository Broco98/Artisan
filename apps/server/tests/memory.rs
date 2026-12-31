mod support;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use support::*;

const MAX_BODY_BYTES: usize = 1024 * 1024;

fn 주소(path: &str) -> String {
    let mut address = String::from("/api/memory/");
    for byte in path.bytes() {
        match byte {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' => {
                address.push(char::from(byte));
            }
            _ => address.push_str(&format!("%{byte:02X}")),
        }
    }
    address
}

async fn 올린다(
    h: &Harness,
    owner: &Session,
    path: &str,
    body: &str,
    version: Option<&Value>,
) -> Reply {
    let mut request = json!({ "body": body });
    if let Some(version) = version {
        request["version"] = version.clone();
    }
    h.put(&주소(path)).session(owner).json(request).await
}

async fn 만든다(h: &Harness, owner: &Session, path: &str, body: &str) -> Value {
    let reply = 올린다(h, owner, path, body, None).await;
    assert_eq!(
        reply.status,
        StatusCode::CREATED,
        "{path:?}: {}",
        reply.text()
    );
    reply.json()
}

async fn 옮긴다(h: &Harness, owner: &Session, path: &str, to: &str, version: &Value) -> Reply {
    h.post(&format!("{}/move", 주소(path)))
        .session(owner)
        .json(json!({ "path": to, "version": version }))
        .await
}

async fn 읽는다(h: &Harness, owner: &Session, path: &str) -> Reply {
    h.get(&주소(path)).session(owner).await
}

async fn 목록의_경로(h: &Harness, owner: &Session, address: &str) -> Vec<String> {
    let reply = h.get(address).session(owner).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    let files = reply.json()["files"].clone();
    files
        .as_array()
        .expect("files는 배열이다")
        .iter()
        .map(|file| file["path"].as_str().expect("경로").to_owned())
        .collect()
}

fn 거절됐다(reply: &Reply, status: StatusCode, code: &str, 까닭: &str) {
    assert_eq!(reply.status, status, "{까닭}: {}", reply.text());
    assert_eq!(reply.error_code(), code, "{까닭}");
}

#[sqlx::test]
async fn 경로를_적어_만들고_경로로_읽는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let created = 만든다(&h, &owner, "작업 기록/2026-12-31.md", "# 오늘\n").await;

    assert_eq!(
        created,
        json!({
            "path": "작업 기록/2026-12-31.md",
            "body": "# 오늘\n",
            "version": created["version"],
            "created_at": "2026-12-04T01:00:00Z",
            "updated_at": "2026-12-04T01:00:00Z",
        })
    );
    let read = 읽는다(&h, &owner, "작업 기록/2026-12-31.md").await;
    assert_eq!(read.status, StatusCode::OK, "{}", read.text());
    assert_eq!(read.json(), created);
}

#[sqlx::test]
async fn 본_version과_함께_올리면_본문과_고친_때가_바뀌고_version이_오른다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let created = 만든다(&h, &owner, "사실.md", "처음").await;

    h.clock.set("2026-12-04T11:00:00+09:00");
    let saved = 올린다(&h, &owner, "사실.md", "고침", Some(&created["version"])).await;

    assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
    let saved = saved.json();
    assert_eq!(saved["body"], "고침");
    assert_eq!(saved["created_at"], "2026-12-04T01:00:00Z");
    assert_eq!(saved["updated_at"], "2026-12-04T02:00:00Z");
    assert!(saved["version"].as_i64() > created["version"].as_i64());
    assert_eq!(읽는다(&h, &owner, "사실.md").await.json(), saved);
}

#[sqlx::test]
async fn 본문은_글자_하나_바뀌지_않고_그대로_다시_올려도_같다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let bodies = [
        "",
        "\n",
        "끝에 줄바꿈 없음",
        "끝에 빈 줄 셋\n\n\n",
        "\n\n앞에 빈 줄",
        "윈도우 줄 끝\r\n둘째 줄\r\n",
        "섞인 줄 끝\r\n둘째\n셋째\r넷째",
        "  앞뒤 공백과 탭\t \n\t들여쓰기  ",
        "\u{feff}BOM으로 시작",
        "<script>alert(1)</script> & &amp; \"따옴표\" \\n",
        "합친 글자 각 / 풀어 쓴 글자 \u{1100}\u{1161}\u{11a8} / 🧑‍💻 / \u{2028}",
        "제어 문자 \u{1b}[31m \u{7f}",
    ];
    for (n, body) in bodies.into_iter().enumerate() {
        let path = format!("그대로/{n}.md");
        만든다(&h, &owner, &path, body).await;

        let received = 읽는다(&h, &owner, &path).await.json();
        assert_eq!(received["body"], body, "{body:?}");

        let again = 올린다(
            &h,
            &owner,
            &path,
            received["body"].as_str().expect("본문"),
            Some(&received["version"]),
        )
        .await;
        assert_eq!(again.status, StatusCode::OK, "{}", again.text());
        assert_eq!(
            읽는다(&h, &owner, &path).await.json()["body"],
            body,
            "{body:?}"
        );
    }
}

#[sqlx::test]
async fn 본문은_1mib까지_받고_넘으면_validation이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let full = "가".repeat(MAX_BODY_BYTES / 3) + "a";
    assert_eq!(full.len(), MAX_BODY_BYTES);

    만든다(&h, &owner, "한글로 가득.md", &full).await;
    만든다(
        &h,
        &owner,
        "여섯 배로 적히는 글자.md",
        &"\u{1}".repeat(MAX_BODY_BYTES),
    )
    .await;

    for over in [full + "a", "a".repeat(MAX_BODY_BYTES * 8)] {
        let refused = 올린다(&h, &owner, "넘침.md", &over, None).await;
        거절됐다(
            &refused,
            StatusCode::BAD_REQUEST,
            "validation",
            &format!("{}바이트", over.len()),
        );
    }
    assert_eq!(
        읽는다(&h, &owner, "넘침.md").await.status,
        StatusCode::NOT_FOUND
    );
}

#[sqlx::test]
async fn db가_담지_못하는_널_글자는_validation이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let body = 올린다(&h, &owner, "널.md", "앞\0뒤", None).await;
    거절됐다(&body, StatusCode::BAD_REQUEST, "validation", "본문의 널");

    let prefix = h.get("/api/memory?prefix=%00").session(&owner).await;
    거절됐다(
        &prefix,
        StatusCode::BAD_REQUEST,
        "validation",
        "경로 머리의 널",
    );
}

#[sqlx::test]
async fn 경로_규칙을_어기면_validation이다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let source = 만든다(&h, &owner, "옮길 것.md", "본문").await;
    let too_long = "가".repeat(256);
    let broken = [
        ("앞의 빗금", "/a"),
        ("뒤의 빗금", "a/"),
        ("빗금뿐", "/"),
        ("가운데 빈 마디", "a//b"),
        ("점 하나", "."),
        ("점 둘", ".."),
        ("앞 마디가 점 둘", "../a"),
        ("가운데 점 하나", "a/./b"),
        ("가운데 점 둘", "a/../b"),
        ("끝 마디가 점 둘", "a/.."),
        ("줄바꿈", "a\nb"),
        ("탭", "a\tb"),
        ("널", "a\0b"),
        ("DEL", "a\u{7f}b"),
        ("C1 제어 문자", "a\u{85}b"),
        ("256자", too_long.as_str()),
        ("앞의 빈칸", " a"),
        ("뒤의 빈칸", "a "),
        ("앞 마디 뒤의 빈칸", "a /b"),
        ("뒤 마디 앞의 빈칸", "a/ b"),
        ("빈칸뿐인 마디", "a/ /b"),
        ("전각 빈칸", "a\u{3000}"),
        ("줄바꿈 없는 빈칸", "\u{a0}a"),
    ];
    for (까닭, path) in broken {
        let put = 올린다(&h, &owner, path, "본문", None).await;
        거절됐다(&put, StatusCode::BAD_REQUEST, "validation", 까닭);
        let get = 읽는다(&h, &owner, path).await;
        거절됐다(&get, StatusCode::BAD_REQUEST, "validation", 까닭);
        let moved = 옮긴다(&h, &owner, "옮길 것.md", path, &source["version"]).await;
        거절됐다(&moved, StatusCode::BAD_REQUEST, "validation", 까닭);
    }
    let to_nowhere = 옮긴다(&h, &owner, "옮길 것.md", "", &source["version"]).await;
    거절됐다(
        &to_nowhere,
        StatusCode::BAD_REQUEST,
        "validation",
        "빈 경로",
    );

    assert_eq!(목록의_경로(&h, &owner, "/api/memory").await, ["옮길 것.md"]);
}

#[sqlx::test]
async fn 퍼센트로_적은_점_둘과_빗금도_같은_규칙으로_본다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "폴더/안.md", "본문").await;

    for address in [
        "/api/memory/%2E%2E",
        "/api/memory/%2e%2e%2Fposts",
        "/api/memory/a%2F..%2Fb",
        "/api/memory/a/%2e%2e/b",
        "/api/memory/%2Fa",
        "/api/memory/a%2F",
        "/api/memory/a%2F%2Fb",
        "/api/memory/a%00b",
        "/api/memory/a%0Ab",
        "/api/memory/%FF",
    ] {
        let put = h
            .put(address)
            .session(&owner)
            .json(json!({ "body": "본문" }))
            .await;
        거절됐다(&put, StatusCode::BAD_REQUEST, "validation", address);
        let get = h.get(address).session(&owner).await;
        거절됐다(&get, StatusCode::BAD_REQUEST, "validation", address);
    }

    let same = h
        .get("/api/memory/%ED%8F%B4%EB%8D%94%2F%EC%95%88.md")
        .session(&owner)
        .await;
    assert_eq!(same.status, StatusCode::OK, "{}", same.text());
    assert_eq!(same.json()["path"], "폴더/안.md");
    assert_eq!(목록의_경로(&h, &owner, "/api/memory").await, ["폴더/안.md"]);
}

#[sqlx::test]
async fn 규칙에_맞는_경로는_어떤_글자든_그대로_이름이_된다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let longest = "가".repeat(255);
    for path in [
        "확장자 없음",
        ".숨김",
        "...",
        "a/..b/c..",
        "물음표? 샵# 퍼센트%2F 더하기+ 그리고&.md",
        "역빗금\\마디",
        "가운데  빈칸/둘째 마디",
        "move",
        "안/move",
        longest.as_str(),
    ] {
        let created = 만든다(&h, &owner, path, path).await;
        assert_eq!(created["path"], path);
        assert_eq!(읽는다(&h, &owner, path).await.json(), created);
        let moved = 옮긴다(&h, &owner, path, "잠깐", &created["version"]).await;
        assert_eq!(moved.status, StatusCode::OK, "{path:?}: {}", moved.text());
        let back = 옮긴다(&h, &owner, "잠깐", path, &moved.json()["version"]).await;
        assert_eq!(back.json()["path"], path, "{}", back.text());
    }
}

#[sqlx::test]
async fn 경로는_대소문자를_가린다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "Rust.md", "큰 글자").await;

    let lower = 읽는다(&h, &owner, "rust.md").await;
    거절됐다(&lower, StatusCode::NOT_FOUND, "not_found", "작은 글자");
    만든다(&h, &owner, "rust.md", "작은 글자").await;

    assert_eq!(
        읽는다(&h, &owner, "Rust.md").await.json()["body"],
        "큰 글자"
    );
    assert_eq!(
        읽는다(&h, &owner, "rust.md").await.json()["body"],
        "작은 글자"
    );
}

const 합친_경로: &str = "작업 각/첫 café.md";
const 풀어_쓴_경로: &str = "\u{110c}\u{1161}\u{11a8}\u{110b}\u{1165}\u{11b8} \u{1100}\u{1161}\u{11a8}/\u{110e}\u{1165}\u{11ba} cafe\u{301}.md";

#[sqlx::test]
async fn 풀어_쓴_한글과_합친_한글은_같은_경로다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    assert_ne!(합친_경로, 풀어_쓴_경로);

    for (made_as, called_as) in [(풀어_쓴_경로, 합친_경로), (합친_경로, 풀어_쓴_경로)]
    {
        let created = 만든다(&h, &owner, made_as, "처음").await;
        assert_eq!(created["path"], 합친_경로);
        assert_eq!(읽는다(&h, &owner, called_as).await.json(), created);
        assert_eq!(목록의_경로(&h, &owner, "/api/memory").await, [합친_경로]);

        let again = 올린다(&h, &owner, called_as, "또 만듦", None).await;
        거절됐다(
            &again,
            StatusCode::CONFLICT,
            "version_conflict",
            "같은 경로",
        );
        assert_eq!(again.json()["error"]["current"], created);

        let saved = 올린다(&h, &owner, called_as, "고침", Some(&created["version"])).await;
        assert_eq!(saved.status, StatusCode::OK, "{}", saved.text());
        let away = 옮긴다(&h, &owner, called_as, "잠깐", &saved.json()["version"]).await;
        assert_eq!(away.status, StatusCode::OK, "{}", away.text());
        let back = 옮긴다(&h, &owner, "잠깐", made_as, &away.json()["version"]).await;
        assert_eq!(back.json()["path"], 합친_경로, "{}", back.text());

        let other = 만든다(&h, &owner, "다른 것", "본문").await;
        let taken = 옮긴다(&h, &owner, "다른 것", called_as, &other["version"]).await;
        거절됐다(&taken, StatusCode::BAD_REQUEST, "validation", "찬 자리");
        sqlx::raw_sql("DELETE FROM drawer_files")
            .execute(&h.pool)
            .await
            .expect("다음 차례를 위해 비운다");
    }
}

#[sqlx::test]
async fn 목록을_추리는_경로_머리도_풀어_쓴_한글과_합친_한글을_가리지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, 풀어_쓴_경로, "본문").await;
    만든다(&h, &owner, "다른 곳.md", "본문").await;

    for path in [합친_경로, 풀어_쓴_경로] {
        let (folder, _) = path.split_once('/').expect("폴더가 있다");
        let prefix = 주소(folder);
        let prefix = prefix.trim_start_matches("/api/memory/");
        let address = format!("/api/memory?prefix={prefix}/");
        assert_eq!(목록의_경로(&h, &owner, &address).await, [합친_경로]);
    }
}

#[sqlx::test]
async fn 경로의_길이는_합친_글자로_센다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let syllable = "\u{1100}\u{1161}\u{11a8}";

    만든다(&h, &owner, &syllable.repeat(255), "본문").await;

    let over = 올린다(&h, &owner, &syllable.repeat(256), "본문", None).await;
    거절됐다(&over, StatusCode::BAD_REQUEST, "validation", "256자");
}

#[sqlx::test]
async fn 본_version이_지금과_다르면_version_conflict이고_지금_것을_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let created = 만든다(&h, &owner, "함께 고침.md", "처음").await;
    let agent = 올린다(
        &h,
        &owner,
        "함께 고침.md",
        "에이전트",
        Some(&created["version"]),
    )
    .await
    .json();

    let put = 올린다(
        &h,
        &owner,
        "함께 고침.md",
        "주인",
        Some(&created["version"]),
    )
    .await;
    let moved = 옮긴다(
        &h,
        &owner,
        "함께 고침.md",
        "다른 곳.md",
        &created["version"],
    )
    .await;

    for reply in [put, moved] {
        거절됐다(
            &reply,
            StatusCode::CONFLICT,
            "version_conflict",
            "옛 version",
        );
        assert_eq!(reply.json()["error"]["current"], agent);
    }
    assert_eq!(읽는다(&h, &owner, "함께 고침.md").await.json(), agent);

    let overwritten = 올린다(&h, &owner, "함께 고침.md", "주인", Some(&agent["version"])).await;
    assert_eq!(overwritten.status, StatusCode::OK, "{}", overwritten.text());
}

#[sqlx::test]
async fn 새로_만드는데_그_경로가_이미_있으면_version_conflict이고_지금_것을_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let first = 만든다(&h, &owner, "먼저.md", "먼저 적은 것").await;

    let second = 올린다(&h, &owner, "먼저.md", "나중에 적은 것", None).await;

    거절됐다(
        &second,
        StatusCode::CONFLICT,
        "version_conflict",
        "이미 있는 경로",
    );
    assert_eq!(second.json()["error"]["current"], first);
    assert_eq!(읽는다(&h, &owner, "먼저.md").await.json(), first);
}

#[sqlx::test]
async fn 같은_것을_동시에_올리면_하나만_저장되고_나머지는_version_conflict이다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let (a, b, c) = tokio::join!(
        올린다(&h, &owner, "동시.md", "a", None),
        올린다(&h, &owner, "동시.md", "b", None),
        올린다(&h, &owner, "동시.md", "c", None),
    );
    let mut statuses = [a.status, b.status, c.status];
    statuses.sort();
    assert_eq!(
        statuses,
        [
            StatusCode::CREATED,
            StatusCode::CONFLICT,
            StatusCode::CONFLICT
        ]
    );

    let seen = 읽는다(&h, &owner, "동시.md").await.json()["version"].clone();
    let (a, b, c) = tokio::join!(
        올린다(&h, &owner, "동시.md", "a", Some(&seen)),
        올린다(&h, &owner, "동시.md", "b", Some(&seen)),
        옮긴다(&h, &owner, "동시.md", "동시.md", &seen),
    );
    let mut statuses = [a.status, b.status, c.status];
    statuses.sort();
    assert_eq!(
        statuses,
        [StatusCode::OK, StatusCode::CONFLICT, StatusCode::CONFLICT]
    );
}

#[sqlx::test]
async fn 없는_메모리는_not_found이고_본_version을_주면_새로_만들지_않는다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let get = 읽는다(&h, &owner, "없음.md").await;
    let put = 올린다(&h, &owner, "없음.md", "본문", Some(&json!(1))).await;
    let moved = 옮긴다(&h, &owner, "없음.md", "있음.md", &json!(1)).await;
    let not_a_move = h
        .post(&주소("없음.md"))
        .session(&owner)
        .json(json!({ "path": "있음.md", "version": 1 }))
        .await;

    for (까닭, reply) in [
        ("읽기", get),
        ("고치기", put),
        ("경로 바꾸기", moved),
        ("모르는 길", not_a_move),
    ] {
        거절됐다(&reply, StatusCode::NOT_FOUND, "not_found", 까닭);
    }
    assert!(목록의_경로(&h, &owner, "/api/memory").await.is_empty());
}

#[sqlx::test]
async fn 경로를_바꾸면_새_경로로만_읽히고_본문과_만든_때는_그대로다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let created = 만든다(&h, &owner, "처음/자리.md", "본문\r\n").await;

    h.clock.set("2026-12-04T11:00:00+09:00");
    let moved = 옮긴다(
        &h,
        &owner,
        "처음/자리.md",
        "새/자리/깊이.md",
        &created["version"],
    )
    .await;

    assert_eq!(moved.status, StatusCode::OK, "{}", moved.text());
    let moved = moved.json();
    assert_eq!(moved["path"], "새/자리/깊이.md");
    assert_eq!(moved["body"], "본문\r\n");
    assert_eq!(moved["created_at"], created["created_at"]);
    assert!(moved["version"].as_i64() > created["version"].as_i64());
    let old = 읽는다(&h, &owner, "처음/자리.md").await;
    거절됐다(&old, StatusCode::NOT_FOUND, "not_found", "옛 경로");
    assert_eq!(읽는다(&h, &owner, "새/자리/깊이.md").await.json(), moved);
    만든다(&h, &owner, "처음/자리.md", "빈 자리에 새로").await;
}

#[sqlx::test]
async fn 옮겨진_자리에_새로_생긴_메모리를_옛_것을_본_쪽이_덮지_못한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let old = 만든다(&h, &owner, "오늘.md", "어제 적은 것").await;
    옮긴다(&h, &owner, "오늘.md", "어제.md", &old["version"]).await;
    let new = 만든다(&h, &owner, "오늘.md", "오늘 적은 것").await;

    let stale = 올린다(
        &h,
        &owner,
        "오늘.md",
        "어제 것을 고침",
        Some(&old["version"]),
    )
    .await;

    거절됐다(
        &stale,
        StatusCode::CONFLICT,
        "version_conflict",
        "옛 메모리의 version",
    );
    assert_eq!(stale.json()["error"]["current"], new);
}

#[sqlx::test]
async fn 이미_있는_경로로_바꾸면_validation이고_둘_다_그대로다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let one = 만든다(&h, &owner, "하나.md", "하나").await;
    let two = 만든다(&h, &owner, "둘.md", "둘").await;

    let moved = 옮긴다(&h, &owner, "하나.md", "둘.md", &one["version"]).await;

    거절됐다(&moved, StatusCode::BAD_REQUEST, "validation", "겹친 경로");
    assert_eq!(읽는다(&h, &owner, "하나.md").await.json(), one);
    assert_eq!(읽는다(&h, &owner, "둘.md").await.json(), two);
}

#[sqlx::test]
async fn 목록은_본문_없이_경로_크기_고친_때_version을_경로_순서로_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let b = 만든다(&h, &owner, "work/b.md", "가나").await;
    let a = 만든다(&h, &owner, "work/a.md", "").await;
    h.clock.set("2026-12-04T11:00:00+09:00");
    let upper = 만든다(&h, &owner, "Work.md", "abc").await;

    let reply = h.get("/api/memory").session(&owner).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(
        reply.json(),
        json!({ "files": [
            { "path": "Work.md", "size": 3, "version": upper["version"], "updated_at": "2026-12-04T02:00:00Z" },
            { "path": "work/a.md", "size": 0, "version": a["version"], "updated_at": "2026-12-04T01:00:00Z" },
            { "path": "work/b.md", "size": 6, "version": b["version"], "updated_at": "2026-12-04T01:00:00Z" },
        ] })
    );
}

#[sqlx::test]
async fn 목록을_경로_머리로_추린다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    for path in ["work", "work/a", "work_log", "workshop/b", "home/work/c"] {
        만든다(&h, &owner, path, "본문").await;
    }

    for (prefix, expected) in [
        ("work", vec!["work", "work/a", "work_log", "workshop/b"]),
        ("work/", vec!["work/a"]),
        ("work%2F", vec!["work/a"]),
        ("work_", vec!["work_log"]),
        ("%25", vec![]),
        ("Work", vec![]),
        ("home/work/c", vec!["home/work/c"]),
        (
            "",
            vec!["home/work/c", "work", "work/a", "work_log", "workshop/b"],
        ),
    ] {
        let address = format!("/api/memory?prefix={prefix}");
        assert_eq!(
            목록의_경로(&h, &owner, &address).await,
            expected,
            "{prefix}"
        );
    }
}

#[sqlx::test]
async fn 로그인하지_않으면_메모리를_읽지도_고치지도_못한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    만든다(&h, &owner, "비밀.md", "숨긴 본문").await;

    let edit = json!({ "body": "바깥에서", "version": 1 });
    let target = json!({ "path": "훔친 것.md", "version": 1 });
    let replies = [
        h.get("/api/memory").await,
        h.get(&주소("비밀.md")).await,
        h.put(&주소("비밀.md")).json(edit).await,
        h.post(&format!("{}/move", 주소("비밀.md")))
            .json(target)
            .await,
    ];

    for reply in replies {
        거절됐다(&reply, StatusCode::UNAUTHORIZED, "unauthorized", "밖");
        assert!(!reply.text().contains("숨긴 본문"));
    }
    assert_eq!(
        읽는다(&h, &owner, "비밀.md").await.json()["body"],
        "숨긴 본문"
    );
}

#[sqlx::test]
async fn 다른_블로그의_주인은_남의_메모리를_보지도_고치지도_못한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let mine = 만든다(&h, &owner, "내 것.md", "내 본문").await;
    let other = h.another_blog().await.owner;

    assert!(목록의_경로(&h, &other, "/api/memory").await.is_empty());
    for reply in [
        읽는다(&h, &other, "내 것.md").await,
        올린다(&h, &other, "내 것.md", "남", Some(&mine["version"])).await,
        옮긴다(&h, &other, "내 것.md", "남의 것.md", &mine["version"]).await,
    ] {
        거절됐다(&reply, StatusCode::NOT_FOUND, "not_found", "남의 블로그");
    }

    만든다(&h, &other, "내 것.md", "남의 본문").await;
    assert_eq!(읽는다(&h, &owner, "내 것.md").await.json(), mine);
    assert_eq!(
        읽는다(&h, &other, "내 것.md").await.json()["body"],
        "남의 본문"
    );
}

#[sqlx::test]
async fn 메모리는_독자의_어느_화면에도_주인의_글_목록과_검색에도_없다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    let category = 카테고리(&h, &owner, "개발").await;
    본문을_쓴_공개_글(&h, &owner, &category, 300).await;
    만든다(
        &h,
        &owner,
        "숨은경로표식/메모.md",
        "# 숨은제목표식\n\n숨은본문표식",
    )
    .await;

    for address in [
        "/",
        "/posts",
        "/posts?q=%EC%88%A8%EC%9D%80%EB%B3%B8%EB%AC%B8%ED%91%9C%EC%8B%9D",
        "/categories/1",
        "/posts/1",
        "/rss.xml",
        "/sitemap.xml",
        "/robots.txt",
    ] {
        let reply = h.get(address).await;
        assert_eq!(reply.status, StatusCode::OK, "{address}");
        for mark in ["숨은경로표식", "숨은제목표식", "숨은본문표식"] {
            let is_the_search_word_itself = address.contains("q=") && mark == "숨은본문표식";
            assert!(
                is_the_search_word_itself || !reply.text().contains(mark),
                "{address}에 {mark}"
            );
        }
    }

    let address_in_api = 주소("숨은경로표식/메모.md");
    let encoded = address_in_api.trim_start_matches("/api/memory/");
    for session in [None, Some(&owner)] {
        for address in [
            "/memory".to_owned(),
            format!("/memory/{encoded}"),
            format!("/{encoded}"),
            format!("/posts/{encoded}"),
            format!("/media/{encoded}"),
        ] {
            let call = h.get(&address);
            let reply = match session {
                Some(session) => call.session(session),
                None => call,
            }
            .await;
            assert_eq!(reply.status, StatusCode::NOT_FOUND, "{address}");
            assert!(!reply.text().contains("숨은본문표식"), "{address}");
        }
    }

    let posts = h.get("/api/posts").session(&owner).await.json();
    assert_eq!(posts["posts"].as_array().map(Vec::len), Some(1), "{posts}");
    let found = h
        .get("/api/posts?q=%EC%88%A8%EC%9D%80%EB%B3%B8%EB%AC%B8%ED%91%9C%EC%8B%9D")
        .session(&owner)
        .await
        .json();
    assert_eq!(found["posts"], json!([]));
}

#[sqlx::test]
async fn ai_세팅_서랍에_든_것은_메모리와_섞이지_않는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    sqlx::raw_sql(
        "INSERT INTO drawer_files (id, blog_id, drawer, path, body, version, created_at, updated_at)
         SELECT gen_random_uuid(), id, 'ai_settings', 'CLAUDE.md', '지침', 1, now(), now() FROM blogs",
    )
    .execute(&h.pool)
    .await
    .expect("AI 세팅 서랍에 바로 넣는다");

    assert!(목록의_경로(&h, &owner, "/api/memory").await.is_empty());
    let get = 읽는다(&h, &owner, "CLAUDE.md").await;
    거절됐다(&get, StatusCode::NOT_FOUND, "not_found", "다른 서랍");
    만든다(&h, &owner, "CLAUDE.md", "메모리에 둔 것").await;
    assert_eq!(
        읽는다(&h, &owner, "CLAUDE.md").await.json()["body"],
        "메모리에 둔 것"
    );
}
