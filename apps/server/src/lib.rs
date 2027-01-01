mod blog;
mod blog_id;
mod cards;
mod categories;
pub mod clock;
pub mod config;
pub mod content;
mod drawers;
pub mod error;
mod image_file;
mod images;
mod link_previews;
mod owner;
mod posts;
mod reading;
#[doc(hidden)]
pub mod test_support;
mod web;
mod writing_records;

use std::{path::Path, sync::Arc};

use anyhow::Context;
use axum::{
    Router, middleware,
    routing::{delete, get, post, put},
};
use sqlx::{PgPool, migrate::Migrator};
use tower_http::{
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};

pub use blog::BlogProfile;
pub use config::Config;

use crate::{blog_id::BlogId, clock::Clock};

pub static MIGRATOR: Migrator = sqlx::migrate!();

#[derive(Clone)]
pub(crate) struct AppState {
    pub pool: PgPool,
    pub clock: Arc<dyn Clock>,
    pub blog: BlogId,
    pub secure_cookies: bool,
    pub public_url: url::Url,
    pub login_attempts: Arc<owner::LoginAttempts>,
    pub trusted_proxies: Arc<config::TrustedProxies>,
    pub storage: images::Storage,
    pub link_previews: Arc<link_previews::LinkPreviewer>,
}

pub struct App {
    pub router: Router,
    pub password_setup_link: Option<String>,
}

pub async fn app(config: Config) -> anyhow::Result<App> {
    MIGRATOR.run(&config.pool).await?;
    let first_profile = BlogProfile {
        name: config.blog_name,
        description: config.blog_description,
        picture: None,
        threads_url: config.threads_url,
        github_url: config.github_url,
    };
    let blog = owner::prepare_blog(&config.pool, config.clock.as_ref(), first_profile).await?;
    let password_setup_link = if owner::password_is_registered(&config.pool, blog).await? {
        None
    } else {
        let code = owner::issue_password_setup(&config.pool, config.clock.as_ref(), blog).await?;
        Some(password_setup_link(&config.public_url, &code))
    };
    let state = AppState {
        pool: config.pool,
        clock: config.clock,
        blog,
        secure_cookies: config.public_url.scheme() == "https",
        public_url: config.public_url,
        login_attempts: Default::default(),
        trusted_proxies: Arc::new(config.trusted_proxies),
        storage: images::Storage::on_disk(config.media_dir),
        link_previews: Arc::new(link_previews::LinkPreviewer::new(&config.link_preview)?),
    };
    Ok(App {
        router: router(state, &config.admin_dir),
        password_setup_link,
    })
}

pub async fn reset_password(
    pool: &PgPool,
    clock: &dyn Clock,
    public_url: &url::Url,
) -> anyhow::Result<String> {
    MIGRATOR.run(pool).await?;
    let blog = blog::first(pool)
        .await?
        .context("아직 블로그가 없다. 서버를 한 번 띄운 뒤 다시 한다")?;
    let code = owner::issue_password_setup(pool, clock, blog).await?;
    Ok(password_setup_link(public_url, &code))
}

fn password_setup_link(public_url: &url::Url, code: &str) -> String {
    let blog_address = public_url.as_str().trim_end_matches('/');
    format!("{blog_address}/admin/setup#code={code}")
}

fn router(state: AppState, admin_dir: &Path) -> Router {
    let owner_only_api = Router::new()
        .route("/sessions", delete(owner::log_out_everywhere))
        .route("/password", put(owner::change_password))
        .merge(posts::owner_only_router());

    let owner_api = Router::new()
        .route("/me", get(owner::me))
        .route("/session", delete(owner::log_out))
        .merge(blog::router())
        .merge(posts::router())
        .merge(images::router())
        .merge(categories::router())
        .merge(cards::router())
        .merge(drawers::router())
        .merge(link_previews::router())
        .merge(reading::owner_router())
        .merge(owner_only_api)
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            owner::require_owner,
        ));

    let open_api = Router::new()
        .route("/session", post(owner::log_in))
        .route(
            "/password-setup",
            get(owner::password_setup_status).post(owner::register_password),
        )
        .route("/password-setup/check", post(owner::check_password_setup));

    let api = open_api
        .merge(owner_api)
        .fallback(web::unknown_api)
        .layer(middleware::from_fn(web::require_artisan_header));

    let media = images::media_router()
        .layer(middleware::from_fn_with_state(
            state.clone(),
            owner::identify_owner,
        ))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            reading::not_found_page_instead_of_404,
        ));

    Router::new()
        .nest("/api", api)
        .nest_service("/admin", admin(admin_dir))
        .merge(media)
        .merge(reading::router())
        .fallback(reading::not_found)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

fn admin(dir: &Path) -> ServeDir<ServeFile> {
    ServeDir::new(dir).fallback(ServeFile::new(dir.join("index.html")))
}
