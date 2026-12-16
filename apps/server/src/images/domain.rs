use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageUser {
    Card(Uuid),
    PostBody(Uuid),
    PostPublished(Uuid),
}
