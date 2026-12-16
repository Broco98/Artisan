mod domain;
mod store;

pub use domain::BlogProfile;
pub use store::{first, insert, profile, set_profile, take_post_number};
