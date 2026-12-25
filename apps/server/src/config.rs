use std::{fmt, net::IpAddr, path::PathBuf, str::FromStr, sync::Arc};

use ipnet::IpNet;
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
    pub trusted_proxies: TrustedProxies,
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

#[derive(Debug, Clone, Default)]
pub struct TrustedProxies(Vec<IpNet>);

#[derive(Debug, thiserror::Error)]
#[error("{0}는 IP나 172.16.0.0/12 같은 IP 범위가 아니다")]
pub struct NotProxyAddress(String);

impl TrustedProxies {
    pub fn client_ip(&self, peer: IpAddr, forwarded_for: &str) -> IpAddr {
        let mut client = peer.to_canonical();
        for hop in forwarded_for.rsplit(',') {
            if !self.trusts(client) {
                break;
            }
            match hop.trim().parse::<IpAddr>() {
                Ok(ip) => client = ip.to_canonical(),
                Err(_) => break,
            }
        }
        client
    }

    fn trusts(&self, ip: IpAddr) -> bool {
        self.0.iter().any(|range| range.contains(&ip))
    }
}

impl FromStr for TrustedProxies {
    type Err = NotProxyAddress;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        text.split(',')
            .map(str::trim)
            .filter(|entry| !entry.is_empty())
            .map(|entry| {
                entry
                    .parse::<IpNet>()
                    .or_else(|_| entry.parse::<IpAddr>().map(IpNet::from))
                    .map_err(|_| NotProxyAddress(entry.to_owned()))
            })
            .collect::<Result<_, _>>()
            .map(Self)
    }
}
