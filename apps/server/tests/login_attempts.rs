mod support;

use axum::http::StatusCode;
use chrono::TimeDelta;
use serde_json::json;
use sqlx::PgPool;
use support::*;

const WRONG: &str = "틀린 비밀번호";

async fn fail(h: &Harness, ip: [u8; 4], n: usize) {
    for i in 1..=n {
        let reply = h
            .post("/api/session")
            .ip(ip)
            .json(json!({ "password": WRONG }))
            .await;
        assert_eq!(
            reply.status,
            StatusCode::UNAUTHORIZED,
            "{i}번째: {}",
            reply.text()
        );
    }
}

async fn log_in_from(h: &Harness, ip: [u8; 4]) -> Reply {
    h.post("/api/session")
        .ip(ip)
        .json(json!({ "password": PASSWORD }))
        .await
}

#[sqlx::test]
async fn 같은_ip에서_5번_틀리면_맞는_비밀번호도_받지_않는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let ip = [10, 0, 0, 1];

    fail(&h, ip, 5).await;
    let reply = log_in_from(&h, ip).await;

    assert_eq!(
        reply.status,
        StatusCode::TOO_MANY_REQUESTS,
        "{}",
        reply.text()
    );
    assert_eq!(reply.error_code(), "too_many_attempts");
    assert!(reply.session().is_none(), "세션 쿠키를 주지 않는다");
}

#[sqlx::test]
async fn 막힌_ip는_15분이_지나면_다시_로그인한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let ip = [10, 0, 0, 1];
    fail(&h, ip, 5).await;

    h.clock.advance(TimeDelta::minutes(14));
    let still_blocked = log_in_from(&h, ip).await;
    h.clock.advance(TimeDelta::minutes(1));
    let unblocked = log_in_from(&h, ip).await;

    assert_eq!(still_blocked.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(unblocked.status, StatusCode::OK, "{}", unblocked.text());
}

#[sqlx::test]
async fn 한_ip가_막혀도_다른_ip는_로그인한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    fail(&h, [10, 0, 0, 1], 5).await;

    let reply = log_in_from(&h, [10, 0, 0, 2]).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
}

#[sqlx::test]
async fn 한꺼번에_보낸_시도도_5번까지만_비밀번호를_확인한다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let mut guesses = tokio::task::JoinSet::new();
    for _ in 0..10 {
        guesses.spawn(
            h.post("/api/session")
                .json(json!({ "password": WRONG }))
                .send(),
        );
    }

    let mut statuses = Vec::new();
    while let Some(reply) = guesses.join_next().await {
        statuses.push(reply.unwrap().status);
    }

    let checked = statuses
        .iter()
        .filter(|&&s| s == StatusCode::UNAUTHORIZED)
        .count();
    let refused = statuses
        .iter()
        .filter(|&&s| s == StatusCode::TOO_MANY_REQUESTS)
        .count();
    assert_eq!((checked, refused), (5, 5), "{statuses:?}");
}

#[sqlx::test]
async fn 틀린_때가_15분보다_벌어져_있으면_막지_않는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let ip = [10, 0, 0, 1];
    fail(&h, ip, 4).await;

    h.clock.advance(TimeDelta::minutes(15));
    fail(&h, ip, 1).await;
    let reply = log_in_from(&h, ip).await;

    assert_eq!(reply.status, StatusCode::OK, "{}", reply.text());
}

const PROXY: [u8; 4] = [172, 18, 0, 2];

async fn try_through_proxy(h: &Harness, forwarded_for: &str, password: &str) -> Reply {
    h.post("/api/session")
        .ip(PROXY)
        .header("x-forwarded-for", forwarded_for)
        .json(json!({ "password": password }))
        .await
}

async fn fail_through_proxy(h: &Harness, forwarded_for: &str) {
    let reply = try_through_proxy(h, forwarded_for, WRONG).await;
    assert_eq!(
        reply.status,
        StatusCode::UNAUTHORIZED,
        "{forwarded_for}: {}",
        reply.text()
    );
}

#[sqlx::test]
async fn 믿는_프록시_뒤에서는_프록시가_알려_준_독자_ip로_센다(pool: PgPool) {
    let h = Harness::with(pool, Setup::behind_proxy("172.16.0.0/12")).await;
    for _ in 0..5 {
        fail_through_proxy(&h, "203.0.113.7").await;
    }

    let guesser = try_through_proxy(&h, "203.0.113.7", PASSWORD).await;
    let owner = try_through_proxy(&h, "198.51.100.9", PASSWORD).await;

    assert_eq!(guesser.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(owner.status, StatusCode::OK, "{}", owner.text());
}

#[sqlx::test]
async fn 독자가_x_forwarded_for_앞쪽을_꾸며도_프록시가_덧붙인_ip로_센다(
    pool: PgPool,
) {
    let h = Harness::with(pool, Setup::behind_proxy("172.16.0.0/12")).await;
    for i in 1..=5 {
        fail_through_proxy(&h, &format!("10.9.9.{i}, 203.0.113.7")).await;
    }

    let reply = try_through_proxy(&h, "10.9.9.99, 203.0.113.7", PASSWORD).await;

    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test]
async fn 프록시를_여럿_거치면_믿는_프록시를_오른쪽부터_건너뛴다(
    pool: PgPool,
) {
    let h = Harness::with(pool, Setup::behind_proxy("172.16.0.0/12, 10.0.0.5")).await;
    for _ in 0..5 {
        fail_through_proxy(&h, "203.0.113.7, 10.0.0.5").await;
    }

    let reply = try_through_proxy(&h, "203.0.113.7", PASSWORD).await;

    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test]
async fn 믿는_프록시가_없으면_x_forwarded_for를_보지_않고_연결한_ip로_센다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    for i in 1..=5 {
        let reply = h
            .post("/api/session")
            .ip(PROXY)
            .header("x-forwarded-for", &format!("203.0.113.{i}"))
            .json(json!({ "password": WRONG }))
            .await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    }

    let reply = try_through_proxy(&h, "198.51.100.9", PASSWORD).await;

    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}

#[test]
fn 믿는_프록시_목록에_ip가_아닌_값이_있으면_그_값을_알린다() {
    let error = "172.16.0.0/12, caddy"
        .parse::<artisan_server::config::TrustedProxies>()
        .unwrap_err();

    assert!(error.to_string().contains("caddy"), "{error}");
}

#[sqlx::test]
async fn x_forwarded_for_오른쪽_끝이_글자가_아니면_거기서_멈추고_프록시_ip로_센다(
    pool: PgPool,
) {
    let h = Harness::with(pool, Setup::behind_proxy("172.16.0.0/12")).await;
    let try_with_broken_last_line = |guess: u8, password: &'static str| {
        h.post("/api/session")
            .ip(PROXY)
            .appended_header("x-forwarded-for", format!("198.51.100.{guess}").as_bytes())
            .appended_header("x-forwarded-for", b"\xff")
            .json(json!({ "password": password }))
            .send()
    };
    for guess in 1..=5 {
        let reply = try_with_broken_last_line(guess, WRONG).await;
        assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    }

    let reply = try_with_broken_last_line(6, PASSWORD).await;

    assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
}
