use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(type_name = "post_state", rename_all = "lowercase")]
#[ts(export)]
pub enum PostState {
    Draft,
    Public,
    Private,
}
