use std::{fs, path::Path};

use sqlx::PgPool;

const MERGES_INTRODUCTIONS: &str = "20261226180000_blog_picture.sql";

fn migrations() -> Vec<(String, String)> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("migrations");
    let mut files: Vec<(String, String)> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| {
            let entry = entry.unwrap();
            let name = entry.file_name().into_string().unwrap();
            (name, fs::read_to_string(entry.path()).unwrap())
        })
        .collect();
    files.sort();
    files
}

async fn run(pool: &PgPool, sql: String) {
    let mut tx = pool.begin().await.unwrap();
    sqlx::raw_sql(sqlx::AssertSqlSafe(sql))
        .execute(&mut *tx)
        .await
        .unwrap();
    tx.commit().await.unwrap();
}

#[sqlx::test(migrations = false)]
async fn 이미_적어_둔_한_줄_소개와_블로그_소개는_줄을_바꿔_하나로_합친다(
    pool: PgPool,
) {
    let (before, after): (Vec<_>, Vec<_>) = migrations()
        .into_iter()
        .partition(|(name, _)| name.as_str() < MERGES_INTRODUCTIONS);
    for (_, sql) in before {
        run(&pool, sql).await;
    }
    for (name, tagline, description) in [
        ("1 둘 다", "한 줄", "긴 소개"),
        ("2 한 줄만", "한 줄", ""),
        ("3 소개만", "", "긴 소개"),
        ("4 없음", "", ""),
    ] {
        sqlx::query(
            "INSERT INTO blogs (id, name, tagline, description, threads_url, github_url, created_at)
             VALUES (gen_random_uuid(), $1, $2, $3, '', '', now())",
        )
        .bind(name)
        .bind(tagline)
        .bind(description)
        .execute(&pool)
        .await
        .unwrap();
    }

    for (_, sql) in after {
        run(&pool, sql).await;
    }

    let merged: Vec<String> = sqlx::query_scalar("SELECT description FROM blogs ORDER BY name")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(merged, ["한 줄\n긴 소개", "한 줄", "긴 소개", ""]);
}
