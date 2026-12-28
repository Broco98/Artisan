mod domain;
mod http;
mod store;
mod usecases;

pub use domain::{BlogProfile, ProfileRefusal};
pub use http::router;
pub use store::{first, insert, profile, take_post_number};
