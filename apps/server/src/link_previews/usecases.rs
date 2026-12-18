use std::{net::SocketAddr, sync::Arc, time::Duration};

use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use url::Url;

use super::domain::{self, Addresses, LinkPreview, NotWebAddress, is_public};
use crate::config::LinkPreviewConfig;

const TOTAL_FETCH_TIMEOUT: Duration = Duration::from_secs(5);

const HTML_HEAD_READ_LIMIT: usize = 1024 * 1024;

const MAX_REDIRECTS: usize = 3;

pub struct LinkPreviewer {
    client: reqwest::Client,
    addresses: Addresses,
}

impl LinkPreviewer {
    pub fn new(config: &LinkPreviewConfig) -> anyhow::Result<Self> {
        let addresses = Addresses::new(config.allowed_private_literal_addrs.clone());
        let rules = addresses.clone();
        let redirect = reqwest::redirect::Policy::custom(move |attempt| {
            let nth_redirect = attempt.previous().len();
            if nth_redirect > MAX_REDIRECTS {
                attempt.error("리다이렉트가 너무 많다")
            } else if !rules.may_request_before_dns(attempt.url()) {
                attempt.error("요청하지 않는 주소로 옮겨 간다")
            } else {
                attempt.follow()
            }
        });
        let client = reqwest::Client::builder()
            .timeout(TOTAL_FETCH_TIMEOUT)
            .redirect(redirect)
            .user_agent(concat!("artisan/", env!("CARGO_PKG_VERSION")))
            .no_proxy()
            .dns_resolver(Arc::new(PublicOnly))
            .build()?;
        Ok(Self { client, addresses })
    }

    pub async fn fetch(&self, url: &str) -> Result<LinkPreview, NotWebAddress> {
        let target = domain::target(url)?;
        let mut preview = LinkPreview {
            url: url.to_owned(),
            ..LinkPreview::default()
        };
        if let Some((page_url, html)) = self.page(target).await {
            let found = domain::read_page(&html, &page_url);
            preview.title = found.title;
            preview.image_url = found.image_url;
            preview.site_name = found.site_name;
        }
        Ok(preview)
    }

    async fn page(&self, url: Url) -> Option<(Url, String)> {
        if !self.addresses.may_request_before_dns(&url) {
            return None;
        }
        let mut response = self.client.get(url).send().await.ok()?;
        if !response.status().is_success() || !domain::is_html_content_type(content_type(&response))
        {
            return None;
        }
        let url_after_redirects = response.url().clone();
        let charset = content_type(&response)
            .and_then(|content_type| domain::charset_after(&content_type.to_ascii_lowercase()));
        let mut html = Vec::new();
        while let Some(chunk) = response.chunk().await.ok()? {
            let room = HTML_HEAD_READ_LIMIT - html.len();
            html.extend_from_slice(&chunk[..chunk.len().min(room)]);
            if html.len() == HTML_HEAD_READ_LIMIT {
                break;
            }
        }
        Some((
            url_after_redirects,
            domain::decode(&html, charset.as_deref()),
        ))
    }
}

fn content_type(response: &reqwest::Response) -> Option<&str> {
    response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .map(|value| value.to_str().unwrap_or_default())
}

struct PublicOnly;

impl Resolve for PublicOnly {
    fn resolve(&self, name: Name) -> Resolving {
        let host = name.as_str().to_owned();
        Box::pin(async move {
            let public: Vec<SocketAddr> = tokio::net::lookup_host((host.as_str(), 0))
                .await?
                .filter(|addr| is_public(addr.ip()))
                .collect();
            if public.is_empty() {
                return Err(format!("{host}이 공개된 IP로 풀리지 않는다").into());
            }
            Ok(Box::new(public.into_iter()) as Addrs)
        })
    }
}
