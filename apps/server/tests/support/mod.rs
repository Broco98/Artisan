#![allow(
    dead_code,
    reason = "테스트 파일마다 이 모듈을 따로 컴파일하므로 한 파일에서 안 쓰는 도우미가 생긴다"
)]

pub mod clock;
pub mod page;
pub mod prepare;

use std::{
    future::{Future, IntoFuture},
    net::SocketAddr,
    pin::Pin,
    sync::Arc,
};

use artisan::Config;
use axum::{
    Router,
    body::{Body, Bytes},
    extract::ConnectInfo,
    http::{HeaderMap, HeaderValue, Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use serde_json::Value;
use sqlx::PgPool;
use tempfile::TempDir;
use tower::ServiceExt;

pub use clock::FixedClock;
pub use page::Page;
#[allow(
    unused_imports,
    reason = "테스트 파일마다 이 모듈을 따로 컴파일하므로 준비 도우미를 하나도 쓰지 않는 파일이 있다"
)]
pub use prepare::*;

pub const PASSWORD: &str = "test-owner-password";
pub const BLOG_NAME: &str = "broco의 블로그";
pub const BLOG_DESCRIPTION: &str = "생각을 모으고 글을 씁니다";
pub const BLOG_TAGLINE: &str = "서버 개발을 공부하며 배운 것을 정리합니다";
pub const SESSION_COOKIE: &str = "artisan_session";
pub const ADMIN_INDEX_MARK: &str = "artisan-admin-test-index";
pub const CLOCK_START: &str = "2026-12-04T10:00:00+09:00";

#[derive(Clone)]
pub struct Setup {
    pub password: String,
    pub blog_name: String,
    pub blog_description: String,
    pub blog_tagline: String,
    pub threads_url: Option<&'static str>,
    pub github_url: Option<&'static str>,
    pub public_url: String,
    pub fake_pages: Vec<SocketAddr>,
    pub trusted_proxies: &'static str,
}

impl Default for Setup {
    fn default() -> Self {
        Self {
            password: PASSWORD.into(),
            blog_name: BLOG_NAME.into(),
            blog_description: BLOG_DESCRIPTION.into(),
            blog_tagline: BLOG_TAGLINE.into(),
            threads_url: None,
            github_url: None,
            public_url: "http://localhost:3000".into(),
            fake_pages: Vec::new(),
            trusted_proxies: "",
        }
    }
}

impl Setup {
    pub fn with_fake_pages(pages: &[&wiremock::MockServer]) -> Self {
        Self {
            fake_pages: pages.iter().map(|page| *page.address()).collect(),
            ..Self::default()
        }
    }

    pub fn behind_proxy(trusted_proxies: &'static str) -> Self {
        Self {
            trusted_proxies,
            ..Self::default()
        }
    }
}

pub struct Harness {
    pub app: Router,
    pub pool: PgPool,
    pub clock: Arc<FixedClock>,
    pub media: TempDir,
    pub admin: TempDir,
    pub setup: Setup,
    pub password_setup_link: Option<String>,
}

impl Harness {
    pub async fn new(pool: PgPool) -> Self {
        Self::with(pool, Setup::default()).await
    }

    pub async fn with(pool: PgPool, setup: Setup) -> Self {
        let h = Self::before_password(pool, setup).await;
        let reply = h
            .register_password(&h.setup_code(), &h.setup.password)
            .await;
        assert_eq!(
            reply.status,
            StatusCode::OK,
            "비밀번호 등록: {}",
            reply.text()
        );
        h
    }

    pub async fn before_password(pool: PgPool, setup: Setup) -> Self {
        let clock = Arc::new(FixedClock::at(CLOCK_START));
        let media = TempDir::new().expect("그림 폴더");
        let admin = fake_admin_build();
        let app = start(&pool, &clock, &media, &admin, &setup).await;
        Self {
            app: app.router,
            pool,
            clock,
            media,
            admin,
            setup,
            password_setup_link: app.password_setup_link,
        }
    }

    pub async fn restart(&mut self, setup: Setup) {
        let app = start(&self.pool, &self.clock, &self.media, &self.admin, &setup).await;
        self.app = app.router;
        self.password_setup_link = app.password_setup_link;
        self.setup = setup;
    }

    pub async fn reset_password(&self) -> String {
        let public_url = self.setup.public_url.parse().expect("서버 주소");
        let link = artisan::reset_password(&self.pool, self.clock.as_ref(), &public_url)
            .await
            .expect("재설정 링크를 만든다");
        code_of(&link)
    }

    pub fn setup_code(&self) -> String {
        code_of(
            self.password_setup_link
                .as_deref()
                .expect("비밀번호가 없는 서버는 링크를 준다"),
        )
    }

    pub fn register_password(&self, code: &str, password: &str) -> Call {
        self.post("/api/password-setup")
            .json(serde_json::json!({ "code": code, "password": password }))
    }

    pub fn change_password(&self, owner: &Session, current: &str, new: &str) -> Call {
        self.put("/api/password")
            .session(owner)
            .json(serde_json::json!({ "current_password": current, "new_password": new }))
    }

    pub fn try_log_in(&self, password: &str) -> Call {
        self.post("/api/session")
            .json(serde_json::json!({ "password": password }))
    }

    pub async fn is_logged_in(&self, session: &Session) -> bool {
        self.get("/api/me").session(session).await.status == StatusCode::OK
    }

    pub fn get(&self, path: &str) -> Call {
        self.call(Method::GET, path)
    }

    pub fn post(&self, path: &str) -> Call {
        self.call(Method::POST, path)
    }

    pub fn put(&self, path: &str) -> Call {
        self.call(Method::PUT, path)
    }

    pub fn patch(&self, path: &str) -> Call {
        self.call(Method::PATCH, path)
    }

    pub fn delete(&self, path: &str) -> Call {
        self.call(Method::DELETE, path)
    }

    pub fn call(&self, method: Method, path: &str) -> Call {
        Call {
            app: self.app.clone(),
            method,
            path: path.to_owned(),
            headers: HeaderMap::new(),
            body: Vec::new(),
            artisan_header: true,
            ip: SocketAddr::from(([10, 0, 0, 1], 50000)),
        }
    }

    pub async fn log_in(&self) -> Session {
        let reply = self
            .post("/api/session")
            .json(serde_json::json!({ "password": self.setup.password }))
            .await;
        assert_eq!(reply.status, StatusCode::OK, "로그인: {}", reply.text());
        reply.session().expect("로그인 응답에 세션 쿠키가 있다")
    }

    pub async fn another_blog(&self) -> OtherBlog {
        let profile = artisan::BlogProfile {
            name: "다른 블로그".to_owned(),
            description: "다른 주인의 블로그".to_owned(),
            ..artisan::BlogProfile::default()
        };
        let token = artisan::test_support::another_blog_owner_session(
            &self.pool,
            self.clock.as_ref(),
            &profile,
        )
        .await
        .expect("블로그를 하나 더 만든다");
        OtherBlog {
            name: profile.name,
            description: profile.description,
            owner: Session {
                cookie: format!("{SESSION_COOKIE}={token}"),
            },
        }
    }
}

pub struct OtherBlog {
    pub name: String,
    pub description: String,
    pub owner: Session,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Session {
    pub cookie: String,
}

pub struct Call {
    app: Router,
    method: Method,
    path: String,
    headers: HeaderMap,
    body: Vec<u8>,
    artisan_header: bool,
    ip: SocketAddr,
}

impl Call {
    pub fn json(self, value: Value) -> Self {
        self.body("application/json", serde_json::to_vec(&value).unwrap())
    }

    pub fn body(mut self, content_type: &str, bytes: impl Into<Vec<u8>>) -> Self {
        self.headers.insert(
            header::CONTENT_TYPE,
            HeaderValue::from_str(content_type).unwrap(),
        );
        self.body = bytes.into();
        self
    }

    pub fn header(mut self, name: &'static str, value: &str) -> Self {
        self.headers
            .insert(name, HeaderValue::from_str(value).unwrap());
        self
    }

    pub fn appended_header(mut self, name: &'static str, value: &[u8]) -> Self {
        self.headers
            .append(name, HeaderValue::from_bytes(value).unwrap());
        self
    }

    pub fn session(self, session: &Session) -> Self {
        let cookie = session.cookie.clone();
        self.header("cookie", &cookie)
    }

    pub fn without_artisan_header(mut self) -> Self {
        self.artisan_header = false;
        self
    }

    pub fn ip(mut self, ip: [u8; 4]) -> Self {
        self.ip = SocketAddr::from((ip, 50000));
        self
    }

    pub async fn send(self) -> Reply {
        let writes = !matches!(self.method, Method::GET | Method::HEAD | Method::OPTIONS);
        let mut req = Request::builder()
            .method(self.method)
            .uri(self.path)
            .body(Body::from(self.body))
            .unwrap();
        *req.headers_mut() = self.headers;
        if writes && self.artisan_header {
            req.headers_mut()
                .insert("x-artisan", HeaderValue::from_static("1"));
        }
        req.extensions_mut().insert(ConnectInfo(self.ip));

        let res = self
            .app
            .oneshot(req)
            .await
            .expect("Router는 실패하지 않는다");
        let status = res.status();
        let headers = res.headers().clone();
        let body = res.into_body().collect().await.unwrap().to_bytes();
        Reply {
            status,
            headers,
            body,
        }
    }
}

impl IntoFuture for Call {
    type Output = Reply;
    type IntoFuture = Pin<Box<dyn Future<Output = Reply> + Send>>;

    fn into_future(self) -> Self::IntoFuture {
        Box::pin(self.send())
    }
}

#[derive(Debug)]
pub struct Reply {
    pub status: StatusCode,
    pub headers: HeaderMap,
    pub body: Bytes,
}

impl Reply {
    pub fn json(&self) -> Value {
        serde_json::from_slice(&self.body)
            .unwrap_or_else(|e| panic!("JSON 응답이 아니다({e}): {}", self.text()))
    }

    pub fn text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }

    pub fn error_code(&self) -> String {
        let body = self.json();
        let error = &body["error"];
        assert!(
            error["message"].is_string(),
            "오류 응답에 message가 있다: {body}"
        );
        error["code"]
            .as_str()
            .unwrap_or_else(|| panic!("오류 응답이 아니다: {body}"))
            .to_owned()
    }

    pub fn page(&self) -> Page {
        let content_type = self
            .headers
            .get(header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default();
        assert!(
            content_type.starts_with("text/html"),
            "HTML 응답이 아니다({content_type}): {}",
            self.text()
        );
        Page::parse(self.text())
    }

    pub fn cookie(&self, name: &str) -> Option<cookie::Cookie<'static>> {
        self.headers
            .get_all(header::SET_COOKIE)
            .iter()
            .filter_map(|v| v.to_str().ok())
            .filter_map(|v| cookie::Cookie::parse(v.to_owned()).ok())
            .find(|c| c.name() == name)
    }

    pub fn session(&self) -> Option<Session> {
        self.cookie(SESSION_COOKIE).map(|c| Session {
            cookie: format!("{}={}", c.name(), c.value()),
        })
    }
}

async fn start(
    pool: &PgPool,
    clock: &Arc<FixedClock>,
    media: &TempDir,
    admin: &TempDir,
    setup: &Setup,
) -> artisan::App {
    artisan::app(config(pool, clock, media, admin, setup))
        .await
        .expect("서버를 띄운다")
}

fn config(
    pool: &PgPool,
    clock: &Arc<FixedClock>,
    media: &TempDir,
    admin: &TempDir,
    setup: &Setup,
) -> Config {
    Config {
        pool: pool.clone(),
        clock: clock.clone(),
        blog_name: setup.blog_name.clone(),
        blog_description: setup.blog_description.clone(),
        blog_tagline: setup.blog_tagline.clone(),
        threads_url: setup
            .threads_url
            .map(|url| url.parse().expect("Threads 주소")),
        github_url: setup
            .github_url
            .map(|url| url.parse().expect("GitHub 주소")),
        public_url: setup.public_url.parse().expect("서버 주소"),
        media_dir: media.path().to_owned(),
        admin_dir: admin.path().to_owned(),
        link_preview: artisan::config::LinkPreviewConfig {
            allowed_private_literal_addrs: setup.fake_pages.clone(),
        },
        trusted_proxies: setup.trusted_proxies.parse().expect("믿는 프록시"),
    }
}

pub async fn 뜨지_않는_까닭(pool: PgPool, setup: Setup) -> String {
    let clock = Arc::new(FixedClock::at(CLOCK_START));
    let (media, admin) = (TempDir::new().expect("그림 폴더"), fake_admin_build());
    match artisan::app(config(&pool, &clock, &media, &admin, &setup)).await {
        Ok(_) => panic!("서버가 떴다"),
        Err(e) => e.to_string(),
    }
}

fn code_of(link: &str) -> String {
    let (_, code) = link.split_once("#code=").expect("링크에 코드가 있다");
    code.to_owned()
}

fn fake_admin_build() -> TempDir {
    let dir = TempDir::new().expect("관리 화면 폴더");
    std::fs::write(
        dir.path().join("index.html"),
        format!("<!doctype html><title>{ADMIN_INDEX_MARK}</title>"),
    )
    .unwrap();
    std::fs::create_dir(dir.path().join("assets")).unwrap();
    std::fs::write(dir.path().join("assets/app.js"), "console.log('artisan')").unwrap();
    dir
}

pub fn fixture(name: &str) -> Value {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures")
        .join(name);
    let text = std::fs::read_to_string(&path)
        .unwrap_or_else(|e| panic!("fixture {}: {e}", path.display()));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("fixture {}: {e}", path.display()))
}
