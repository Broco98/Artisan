use std::num::TryFromIntError;

use sqlx::PgConnection;

use super::{
    domain::{self, PostText},
    store,
};
use crate::{blog_id::BlogId, clock::Clock};

#[derive(Debug, thiserror::Error)]
pub enum RecordError {
    #[error("글쓰기 기록의 양: {0}")]
    AmountTooLarge(#[from] TryFromIntError),
    #[error(transparent)]
    Storage(#[from] sqlx::Error),
}

pub async fn record_publish(
    conn: &mut PgConnection,
    clock: &dyn Clock,
    blog: BlogId,
    published_before: Option<PostText<'_>>,
    published_now: PostText<'_>,
) -> Result<(), RecordError> {
    let amount = i64::try_from(domain::written_amount(published_before, published_now))?;
    store::add(conn, blog, clock.today(), amount).await?;
    Ok(())
}
