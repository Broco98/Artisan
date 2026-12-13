use std::{fmt, path::PathBuf, str::FromStr, sync::Arc};

use sqlx::PgPool;
use url::Url;

use crate::clock::Clock;

pub struct Config {
    pub pool: PgPool,
    pub clock: Arc<dyn Clock>,
    pub owner_password: String,
    pub blog_name: String,
    pub blog_description: String,
    pub blog_tagline: String,
    pub threads_url: Option<WebAddress>,
    pub github_url: Option<WebAddress>,
    pub public_url: Url,
    pub media_dir: PathBuf,
    pub admin_dir: PathBuf,
    pub link_preview: LinkPreviewConfig,
}

#[derive(Debug, Clone, Default)]
pub struct LinkPreviewConfig {
    pub allowed_private_literal_addrs: Vec<std::net::SocketAddr>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WebAddress(Url);

#[derive(Debug, thiserror::Error)]
#[error("http:// 또는 https://로 시작하는 주소가 아니다")]
pub struct NotWebAddress;

impl WebAddress {
    pub fn as_str(&self) -> &str {
        self.0.as_str()
    }
}

impl FromStr for WebAddress {
    type Err = NotWebAddress;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let address = Url::parse(text).map_err(|_| NotWebAddress)?;
        if matches!(address.scheme(), "http" | "https") {
            Ok(Self(address))
        } else {
            Err(NotWebAddress)
        }
    }
}

impl fmt::Display for WebAddress {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}
