use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use scraper::{Html, Selector};
use url::{Host, Url};

const META_CHARSET_PRESCAN_BYTES: usize = 1024;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct LinkPreview {
    pub url: String,
    pub title: Option<String>,
    pub image_url: Option<String>,
    pub site_name: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct NotWebAddress;

pub fn target(url: &str) -> Result<Url, NotWebAddress> {
    Url::parse(url).ok().filter(is_web).ok_or(NotWebAddress)
}

pub fn is_html_content_type(content_type: Option<&str>) -> bool {
    let Some(content_type) = content_type else {
        return true;
    };
    let essence = content_type
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    matches!(essence.as_str(), "text/html" | "application/xhtml+xml")
}

pub fn decode(html: &[u8], header_charset: Option<&str>) -> String {
    let charset = header_charset.map(str::to_owned).or_else(|| {
        let head = String::from_utf8_lossy(&html[..html.len().min(META_CHARSET_PRESCAN_BYTES)])
            .to_ascii_lowercase();
        charset_after(&head)
    });
    let encoding = charset
        .and_then(|label| encoding_rs::Encoding::for_label(label.as_bytes()))
        .unwrap_or(encoding_rs::UTF_8);
    encoding.decode(html).0.into_owned()
}

pub fn charset_after(lowercase_text: &str) -> Option<String> {
    let rest = &lowercase_text[lowercase_text.find("charset=")? + "charset=".len()..];
    let name: String = rest
        .trim_start_matches(['"', '\''])
        .chars()
        .take_while(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | ':' | '.'))
        .collect();
    (!name.is_empty()).then_some(name)
}

#[derive(Debug, Default)]
pub struct Found {
    pub title: Option<String>,
    pub image_url: Option<String>,
    pub site_name: Option<String>,
}

pub fn read_page(html: &str, page_url: &Url) -> Found {
    let doc = Html::parse_document(html);
    Found {
        title: meta(&doc, "og:title").or_else(|| title(&doc)),
        image_url: meta(&doc, "og:image")
            .and_then(|image| page_url.join(&image).ok())
            .filter(is_web)
            .map(String::from),
        site_name: meta(&doc, "og:site_name"),
    }
}

pub fn is_web(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

fn title(doc: &Html) -> Option<String> {
    let selector = Selector::parse("title").ok()?;
    let el = doc.select(&selector).next()?;
    let text = el.text().collect::<String>();
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!text.is_empty()).then_some(text)
}

fn meta(doc: &Html, property: &str) -> Option<String> {
    let selector = Selector::parse(&format!(r#"meta[property="{property}"]"#)).ok()?;
    doc.select(&selector)
        .filter_map(|el| el.value().attr("content"))
        .map(str::trim)
        .find(|content| !content.is_empty())
        .map(str::to_owned)
}

#[derive(Debug, Clone, Default)]
pub struct Addresses {
    allowed_private_literal_addrs: Vec<SocketAddr>,
}

impl Addresses {
    pub fn new(allowed_private_literal_addrs: Vec<SocketAddr>) -> Self {
        Self {
            allowed_private_literal_addrs,
        }
    }

    pub fn may_request_before_dns(&self, url: &Url) -> bool {
        if !matches!(url.scheme(), "http" | "https") {
            return false;
        }
        let ip = match url.host() {
            Some(Host::Domain(_)) => return true,
            Some(Host::Ipv4(ip)) => IpAddr::V4(ip),
            Some(Host::Ipv6(ip)) => IpAddr::V6(ip),
            None => return false,
        };
        is_public(ip)
            || url.port_or_known_default().is_some_and(|port| {
                self.allowed_private_literal_addrs
                    .contains(&SocketAddr::new(ip, port))
            })
    }
}

pub fn is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => is_public_v4(ip),
        IpAddr::V6(ip) => is_public_v6(ip),
    }
}

fn is_public_v4(ip: Ipv4Addr) -> bool {
    let [a, b, c, _] = ip.octets();
    let this_network = a == 0;
    let shared_cgnat = a == 100 && (64..128).contains(&b);
    let ietf_protocol_assignments = a == 192 && b == 0 && c == 0;
    let benchmarking = a == 198 && (b == 18 || b == 19);
    let reserved_or_broadcast = a >= 240;
    !(ip.is_unspecified()
        || this_network
        || ip.is_loopback()
        || ip.is_private()
        || ip.is_link_local()
        || shared_cgnat
        || ietf_protocol_assignments
        || ip.is_documentation()
        || benchmarking
        || ip.is_multicast()
        || reserved_or_broadcast)
}

fn is_public_v6(ip: Ipv6Addr) -> bool {
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_public_v4(v4);
    }
    let segments = ip.segments();
    let global_unicast = segments[0] & 0xe000 == 0x2000;
    if !global_unicast {
        return false;
    }
    match segments[0] {
        0x2001 => {
            let ietf_protocol_assignments = segments[1] < 0x0200;
            let documentation = segments[1] == 0x0db8;
            !(ietf_protocol_assignments || documentation)
        }
        0x2002 => {
            let [a, b] = segments[1].to_be_bytes();
            let [c, d] = segments[2].to_be_bytes();
            let six_to_four_embedded_v4 = Ipv4Addr::new(a, b, c, d);
            is_public_v4(six_to_four_embedded_v4)
        }
        _ => true,
    }
}
