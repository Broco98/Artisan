use sqlx::PgConnection;

use crate::{
    clock::Clock,
    content::{self, ir::Block},
    error::ApiError,
    models::BlogId,
    repositories,
};

pub struct PostText<'a> {
    pub title: &'a str,
    pub body: &'a [Block],
}

impl PostText<'_> {
    fn characters(&self) -> usize {
        self.title.chars().count() + content::ir::characters(self.body)
    }
}

pub async fn record_publish(
    conn: &mut PgConnection,
    clock: &dyn Clock,
    blog: BlogId,
    published_before: Option<PostText<'_>>,
    published_now: PostText<'_>,
) -> Result<(), ApiError> {
    let before = published_before.map_or(0, |text| text.characters());
    let amount = before.abs_diff(published_now.characters());
    let amount = i64::try_from(amount).map_err(ApiError::internal)?;
    repositories::writing_records::add(conn, blog, clock.today(), amount).await?;
    Ok(())
}
