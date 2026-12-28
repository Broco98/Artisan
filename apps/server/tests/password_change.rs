mod support;

use std::time::Duration;

use axum::http::StatusCode;
use sqlx::PgPool;
use support::*;

const NEW_PASSWORD: &str = "new-owner-password";
const WRONG: &str = "틀린 비밀번호";

#[sqlx::test]
async fn 비밀번호를_바꾸면_이_기기만_남고_다른_기기는_로그아웃된다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let phone = h.log_in().await;
    let laptop = h.log_in().await;
    let other = h.another_blog().await;

    let reply = h.change_password(&phone, PASSWORD, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::NO_CONTENT, "{}", reply.text());
    assert!(h.is_logged_in(&phone).await);
    assert!(!h.is_logged_in(&laptop).await);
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
async fn 현재_비밀번호가_틀리면_바꾸지_않고_로그인도_그대로다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;

    let reply = h.change_password(&owner, WRONG, NEW_PASSWORD).await;

    assert_eq!(
        reply.status,
        StatusCode::FORBIDDEN,
        "401은 로그인이 끝났다는 뜻이라 쓰지 않는다"
    );
    assert_eq!(reply.error_code(), "wrong_password");
    assert!(h.is_logged_in(&owner).await);
    h.log_in().await;
}

#[sqlx::test]
async fn 현재_비밀번호를_5번_틀리면_변경도_로그인도_막는다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    for _ in 0..5 {
        let reply = h.change_password(&owner, WRONG, NEW_PASSWORD).await;
        assert_eq!(reply.status, StatusCode::FORBIDDEN, "{}", reply.text());
    }

    let change = h.change_password(&owner, PASSWORD, NEW_PASSWORD).await;
    let login = h.try_log_in(PASSWORD).await;

    for reply in [change, login] {
        assert_eq!(reply.status, StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(reply.error_code(), "too_many_attempts");
    }
    assert!(h.is_logged_in(&owner).await);
}

#[sqlx::test]
async fn 새_비밀번호가_짧으면_현재_비밀번호를_틀린_횟수에_넣지_않고_거절한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let owner = h.log_in().await;
    for _ in 0..5 {
        let reply = h.change_password(&owner, WRONG, "short").await;
        assert_eq!(reply.status, StatusCode::BAD_REQUEST, "{}", reply.text());
        assert_eq!(reply.error_code(), "validation");
    }

    h.log_in().await;
}

#[sqlx::test]
async fn 로그인하지_않으면_비밀번호를_바꿀_수_없다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let nobody = Session {
        cookie: format!("{SESSION_COOKIE}={}", "0".repeat(64)),
    };

    let reply = h.change_password(&nobody, PASSWORD, NEW_PASSWORD).await;

    assert_eq!(reply.status, StatusCode::UNAUTHORIZED);
    h.log_in().await;
}

#[sqlx::test]
async fn 두_기기가_동시에_바꾸면_하나만_바뀐다(pool: PgPool) {
    let h = Harness::new(pool).await;
    let phone = h.log_in().await;
    let laptop = h.log_in().await;

    let (first, second) = tokio::join!(
        h.change_password(&phone, PASSWORD, "phone-owner-password")
            .send(),
        h.change_password(&laptop, PASSWORD, "laptop-owner-password")
            .send(),
    );

    let changed = [first.status, second.status]
        .iter()
        .filter(|&&status| status == StatusCode::NO_CONTENT)
        .count();
    assert_eq!(changed, 1, "{} / {}", first.text(), second.text());
    assert_ne!(
        h.is_logged_in(&phone).await,
        h.is_logged_in(&laptop).await,
        "바꾼 기기만 남는다"
    );
}

#[sqlx::test]
async fn 변경이_끝나기를_기다린_옛_비밀번호_로그인은_세션을_받지_못한다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let mut change = h.pool.begin().await.unwrap();
    sqlx::query("UPDATE owners SET password_hash = 'changed'")
        .execute(&mut *change)
        .await
        .unwrap();
    sqlx::query("DELETE FROM sessions")
        .execute(&mut *change)
        .await
        .unwrap();

    let login = tokio::spawn(h.try_log_in(PASSWORD).send());
    wait_until_login_waits_for_lock(&h.pool).await;
    change.commit().await.unwrap();
    let reply = login.await.unwrap();

    assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{}", reply.text());
    let (sessions,): (i64,) = sqlx::query_as("SELECT count(*) FROM sessions")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(sessions, 0);
}

async fn wait_until_login_waits_for_lock(pool: &PgPool) {
    for _ in 0..200 {
        let (waiting,): (i64,) = sqlx::query_as(
            "SELECT count(*) FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'",
        )
        .fetch_one(pool)
        .await
        .unwrap();
        if waiting > 0 {
            return;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("로그인이 비밀번호 변경을 기다리지 않는다");
}
