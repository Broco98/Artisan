use crate::config::WebAddress;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BlogProfile {
    pub name: String,
    pub description: String,
    pub tagline: String,
    pub threads_url: Option<WebAddress>,
    pub github_url: Option<WebAddress>,
}
