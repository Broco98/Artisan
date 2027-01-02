use chrono::{DateTime, Utc};
use futures_util::stream::BoxStream;
use sqlx::PgExecutor;
use uuid::Uuid;

use super::domain::{self, DrawerFile, DrawerFileSummary, FileBody, FilePath, PathPrefix};
use crate::blog_id::BlogId;

#[derive(Clone, Copy, sqlx::Type)]
#[sqlx(type_name = "drawer", rename_all = "snake_case")]
enum Drawer {
    Memory,
}

impl From<domain::Drawer> for Drawer {
    fn from(drawer: domain::Drawer) -> Self {
        match drawer {
            domain::Drawer::Memory => Self::Memory,
        }
    }
}

pub fn is_path_taken(error: &sqlx::Error) -> bool {
    error
        .as_database_error()
        .and_then(|e| e.constraint())
        .is_some_and(|c| c == "drawer_files_path")
}

pub async fn list(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    prefix: &PathPrefix,
) -> sqlx::Result<Vec<DrawerFileSummary>> {
    sqlx::query_as!(
        DrawerFileSummary,
        r#"SELECT path, octet_length(body) AS "size!", version, updated_at
           FROM drawer_files
           WHERE blog_id = $1 AND drawer = $2 AND starts_with(path, $3)
           ORDER BY path"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        prefix.as_str(),
    )
    .fetch_all(db)
    .await
}

pub fn bodies<'a>(
    db: impl PgExecutor<'a> + 'a,
    blog: BlogId,
    drawer: domain::Drawer,
    prefix: &PathPrefix,
) -> BoxStream<'a, sqlx::Result<DrawerFile>> {
    sqlx::query_as!(
        DrawerFile,
        r#"SELECT path, body, version, created_at, updated_at
           FROM drawer_files
           WHERE blog_id = $1 AND drawer = $2 AND starts_with(path, $3)
           ORDER BY path"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        prefix.as_str(),
    )
    .fetch(db)
}

pub async fn of_path(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    path: &FilePath,
) -> sqlx::Result<Option<DrawerFile>> {
    sqlx::query_as!(
        DrawerFile,
        r#"SELECT path, body, version, created_at, updated_at
           FROM drawer_files WHERE blog_id = $1 AND drawer = $2 AND path = $3"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        path.as_str(),
    )
    .fetch_optional(db)
    .await
}

pub async fn lock(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    path: &FilePath,
) -> sqlx::Result<Option<DrawerFile>> {
    sqlx::query_as!(
        DrawerFile,
        r#"SELECT path, body, version, created_at, updated_at
           FROM drawer_files WHERE blog_id = $1 AND drawer = $2 AND path = $3
           FOR UPDATE"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        path.as_str(),
    )
    .fetch_optional(db)
    .await
}

pub async fn insert(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    path: &FilePath,
    body: &FileBody,
    now: DateTime<Utc>,
) -> sqlx::Result<DrawerFile> {
    sqlx::query_as!(
        DrawerFile,
        r#"INSERT INTO drawer_files (id, blog_id, drawer, path, body, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $6)
           RETURNING path, body, version, created_at, updated_at"#,
        Uuid::now_v7(),
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        path.as_str(),
        body.as_str(),
        now,
    )
    .fetch_one(db)
    .await
}

pub async fn update(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    path: &FilePath,
    body: &FileBody,
    now: DateTime<Utc>,
) -> sqlx::Result<Option<DrawerFile>> {
    sqlx::query_as!(
        DrawerFile,
        r#"UPDATE drawer_files
           SET body = $4, version = nextval('drawer_file_versions'), updated_at = $5
           WHERE blog_id = $1 AND drawer = $2 AND path = $3
           RETURNING path, body, version, created_at, updated_at"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        path.as_str(),
        body.as_str(),
        now,
    )
    .fetch_optional(db)
    .await
}

pub async fn move_to(
    db: impl PgExecutor<'_>,
    blog: BlogId,
    drawer: domain::Drawer,
    path: &FilePath,
    to: &FilePath,
    now: DateTime<Utc>,
) -> sqlx::Result<Option<DrawerFile>> {
    sqlx::query_as!(
        DrawerFile,
        r#"UPDATE drawer_files
           SET path = $4, version = nextval('drawer_file_versions'), updated_at = $5
           WHERE blog_id = $1 AND drawer = $2 AND path = $3
           RETURNING path, body, version, created_at, updated_at"#,
        blog.as_uuid(),
        Drawer::from(drawer) as Drawer,
        path.as_str(),
        to.as_str(),
        now,
    )
    .fetch_optional(db)
    .await
}
