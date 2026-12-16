use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, sqlx::Type)]
#[sqlx(transparent)]
pub struct BlogId(Uuid);

impl BlogId {
    pub fn as_uuid(self) -> Uuid {
        self.0
    }
}
