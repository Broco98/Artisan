mod blog;
mod blog_id;
mod cards;
mod categories;
pub mod clock;
pub mod config;
pub mod content;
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

use axum::{
    Router, middleware,
    routing::{delete, get, post},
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

pub async fn app(config: Config) -> anyhow::Result<Router> {
    MIGRATOR.run(&config.pool).await?;
    let profile = BlogProfile {
        name: config.blog_name,
        description: config.blog_description,
        tagline: config.blog_tagline,
        threads_url: config.threads_url,
        github_url: config.github_url,
    };
    let blog = owner::prepare_blog(
        &config.pool,
        config.clock.as_ref(),
        &profile,
        &config.owner_password,
    )
    .await?;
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
    Ok(router(state, &config.admin_dir))
}

fn router(state: AppState, admin_dir: &Path) -> Router {
    let owner_api = Router::new()
        .route("/me", get(owner::me))
        .route("/session", delete(owner::log_out))
        .route("/sessions", delete(owner::log_out_everywhere))
        .merge(posts::router())
        .merge(images::router())
        .merge(categories::router())
        .merge(cards::router())
        .merge(link_previews::router())
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            owner::require_owner,
        ));

    let open_api = Router::new().route("/session", post(owner::log_in));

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
