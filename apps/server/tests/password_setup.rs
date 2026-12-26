mod support;

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::json;
use sqlx::PgPool;
use support::*;

const NEW_PASSWORD: &str = "new-owner-password";

async fn without_password(pool: PgPool) -> Harness {
    Harness::before_password(pool, Setup::default()).await
}

async fn check(h: &Harness, code: &str) -> Reply {
    h.post("/api/password-setup/check")
        .json(json!({ "code": code }))
        .await
}

fn assert_link_refused(reply: &Reply) {
    assert_eq!(reply.status, StatusCode::GONE, "{}", reply.text());
    assert_eq!(reply.error_code(), "setup_link_invalid");
    assert!(reply.session().is_none(), "세션 쿠키를 주지 않는다");
}

#[sqlx::test]
async fn 처음_띄우면_받은_링크로_비밀번호를_정하고_바로_로그인된다(
    pool: PgPool,
) {
    let h = without_password(pool).await;

    let before = h.get("/api/password-setup").await;
    let checked = check(&h, &h.setup_code()).await;
    let reply = h.register_password(&h.setup_code(), PASSWORD).await;
    let after = h.get("/api/password-setup").await;

    assert_eq!(before.json(), json!({ "registered": false }));
    assert_eq!(checked.status, StatusCode::NO_CONTENT, "{}", checked.text());
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert_eq!(reply.json()["blog_name"], BLOG_NAME);
    assert_eq!(after.json(), json!({ "registered": true }));
    assert!(h.is_logged_in(&reply.session().unwrap()).await);
    h.log_in().await;
}

#[sqlx::test]
async fn 링크는_블로그_주소의_설정_화면을_가리킨다(pool: PgPool) {
    let h = Harness::before_password(
        pool,
        Setup {
            public_url: "https://blog.example.com/".into(),
            ..Setup::default()
        },
    )
    .await;

    let link = h.password_setup_link.as_deref().unwrap();

    assert!(
        link.starts_with("https://blog.example.com/admin/setup#code="),
        "{link}"
    );
}

#[sqlx::test]
async fn 비밀번호를_정하기_전에는_어떤_비밀번호로도_로그인할_수_없다(
    pool: PgPool,
) {
    let h = without_password(pool).await;

    for guess in ["", PASSWORD] {
        let reply = h.try_log_in(guess).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    }
}

#[sqlx::test]
async fn 코드를_모르면_비밀번호를_정할_수_없다(pool: PgPool) {
    let h = without_password(pool).await;

    for code in ["", &"0".repeat(64)] {
        assert_link_refused(&check(&h, code).await);
        assert_link_refused(&h.register_password(code, PASSWORD).await);
    }

    assert_eq!(
        h.get("/api/password-setup").await.json(),
        json!({ "registered": false })
    );
}

#[sqlx::test]
async fn 링크는_24시간이_지나면_쓸_수_없다(pool: PgPool) {
    let h = without_password(pool).await;

    h.clock
        .advance(TimeDelta::hours(24) - TimeDelta::seconds(1));
    let just_before = check(&h, &h.setup_code()).await;
    h.clock.advance(TimeDelta::seconds(1));

    assert_eq!(just_before.status, StatusCode::NO_CONTENT);
    assert_link_refused(&check(&h, &h.setup_code()).await);
    assert_link_refused(&h.register_password(&h.setup_code(), PASSWORD).await);
}

#[sqlx::test]
async fn 비밀번호를_정하기_전에_다시_띄우면_새_링크만_쓸_수_있다(
    pool: PgPool,
) {
    let mut h = without_password(pool).await;
    let old = h.setup_code();

    h.restart(Setup::default()).await;

    assert_link_refused(&h.register_password(&old, PASSWORD).await);
    let reply = h.register_password(&h.setup_code(), PASSWORD).await;
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
}

#[sqlx::test]
async fn 쓴_링크는_다시_쓸_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;

    assert_link_refused(&check(&h, &h.setup_code()).await);
    assert_link_refused(&h.register_password(&h.setup_code(), NEW_PASSWORD).await);
    h.log_in().await;
}

#[sqlx::test]
async fn 같은_링크를_동시에_쓰면_하나만_비밀번호를_정한다(pool: PgPool) {
    let h = without_password(pool).await;
    let code = h.setup_code();

    let (first, second) = tokio::join!(
        h.register_password(&code, "first-owner-password").send(),
        h.register_password(&code, "second-owner-password").send(),
    );

    let (won, lost, password) = if first.status == StatusCode::OK {
        (first, second, "first-owner-password")
    } else {
        (second, first, "second-owner-password")
    };
    assert_eq!(won.status, StatusCode::OK, "{}", won.text());
    assert_link_refused(&lost);
    assert_eq!(h.try_log_in(password).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn 비밀번호가_15자보다_짧으면_거절하고_링크는_그대로_쓸_수_있다(
    pool: PgPool,
) {
    let h = without_password(pool).await;

    let short = h.register_password(&h.setup_code(), &"가".repeat(14)).await;
    let enough = h.register_password(&h.setup_code(), &"가".repeat(15)).await;

    assert_eq!(short.status, StatusCode::BAD_REQUEST);
    assert_eq!(short.error_code(), "validation");
    assert_eq!(enough.status, StatusCode::OK, "{}", enough.text());
}

#[sqlx::test]
async fn 한글을_풀어_쓰는_기기에서도_같은_비밀번호로_로그인한다(
    pool: PgPool,
) {
    let composed = "\u{ac00}".repeat(15);
    let decomposed = "\u{1100}\u{1161}".repeat(15);
    let h = without_password(pool).await;
    let too_short = h
        .register_password(&h.setup_code(), &"\u{1100}\u{1161}".repeat(14))
        .await;
    h.register_password(&h.setup_code(), &decomposed).await;

    assert_eq!(
        too_short.status,
        StatusCode::BAD_REQUEST,
        "보이는 글자로 센다"
    );
    for password in [composed, decomposed] {
        assert_eq!(h.try_log_in(&password).await.status, StatusCode::OK);
    }
}

#[sqlx::test]
async fn 재설정_링크를_쓰기_전에는_지금_비밀번호와_로그인이_그대로다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let phone = h.log_in().await;

    h.reset_password().await;

    assert!(h.is_logged_in(&phone).await);
    h.log_in().await;
}

#[sqlx::test]
async fn 재설정_링크로_새_비밀번호를_정하면_다른_기기가_모두_로그아웃된다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let lost_phone = h.log_in().await;
    let other = h.another_blog().await;

    let code = h.reset_password().await;
    let reply = h.register_password(&code, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert!(h.is_logged_in(&reply.session().unwrap()).await);
    assert!(!h.is_logged_in(&lost_phone).await);
    assert!(
        h.is_logged_in(&other.owner).await,
        "다른 블로그의 세션은 그대로다"
    );
    assert_eq!(
        h.try_log_in(PASSWORD).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(h.try_log_in(NEW_PASSWORD).await.status, StatusCode::OK);
}

#[sqlx::test]
async fn 재설정_링크를_다시_만들면_앞의_링크는_쓸_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;

    let first = h.reset_password().await;
    let second = h.reset_password().await;

    assert_link_refused(&check(&h, &first).await);
    assert_eq!(check(&h, &second).await.status, StatusCode::NO_CONTENT);
}

#[sqlx::test]
async fn 로그인이_막힌_ip에서도_재설정_링크를_쓸_수_있다(pool: PgPool) {
    let h = Harness::new(pool).await;
    for _ in 0..5 {
        h.try_log_in("틀린 비밀번호").await;
    }
    assert_eq!(
        h.try_log_in(PASSWORD).await.status,
        StatusCode::TOO_MANY_REQUESTS
    );

    let code = h.reset_password().await;
    let reply = h.register_password(&code, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
}

#[sqlx::test]
async fn 다른_사람이_비밀번호를_먼저_바꿔도_재설정_링크는_쓸_수_있다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let intruder = h.log_in().await;
    let code = h.reset_password().await;

    let changed = h
        .change_password(&intruder, PASSWORD, "intruder-password")
        .await;
    let reply = h.register_password(&code, NEW_PASSWORD).await;

    assert_eq!(changed.status, StatusCode::NO_CONTENT, "{}", changed.text());
    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
    assert!(!h.is_logged_in(&intruder).await);
}

#[sqlx::test]
async fn db에는_코드_대신_해시만_남긴다(pool: PgPool) {
    let h = without_password(pool).await;

    let (stored,): (Vec<u8>,) = sqlx::query_as("SELECT code_hash FROM password_setups")
        .fetch_one(&h.pool)
        .await
        .unwrap();

    assert_eq!(stored.len(), 32);
    assert_ne!(hex::encode(stored), h.setup_code());
}
