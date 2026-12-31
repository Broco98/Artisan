use std::{env, net::SocketAddr, path::PathBuf, sync::Arc};

use anyhow::Context;
use artisan_server::{Config, clock::SystemClock, config::WebAddress};
use sqlx::{PgPool, postgres::PgPoolOptions};
use tracing_subscriber::EnvFilter;
use url::Url;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    load_dotenv()?;
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("artisan=info,tower_http=info")),
        )
        .init();

    match env::args().nth(1).as_deref() {
        None => serve().await,
        Some("reset-password") => reset_password().await,
        Some(other) => {
            anyhow::bail!(
                "모르는 명령: {other}. 쓰는 법: artisan-server 또는 artisan-server reset-password"
            )
        }
    }
}

async fn reset_password() -> anyhow::Result<()> {
    let link =
        artisan_server::reset_password(&connect().await?, &SystemClock, &public_url()?).await?;
    println!("24시간 안에 아래 링크를 열어 새 비밀번호를 정한다. 그때까지는 지금 비밀번호를 쓴다.");
    println!("{link}");
    Ok(())
}

async fn connect() -> anyhow::Result<PgPool> {
    PgPoolOptions::new()
        .max_connections(10)
        .connect(&required("DATABASE_URL")?)
        .await
        .context("DATABASE_URL의 DB에 붙지 못했다")
}

fn public_url() -> anyhow::Result<Url> {
    optional("ARTISAN_PUBLIC_URL", "http://localhost:3000")
        .parse()
        .context("ARTISAN_PUBLIC_URL은 http(s) 주소여야 한다")
}

async fn serve() -> anyhow::Result<()> {
    let link_preview = link_preview_config()?;
    let threads_url = optional_web_address("ARTISAN_THREADS_URL")?;
    let github_url = optional_web_address("ARTISAN_GITHUB_URL")?;
    let pool = connect().await?;
    let media_dir = PathBuf::from(optional("ARTISAN_MEDIA_DIR", "media"));
    tokio::fs::create_dir_all(&media_dir)
        .await
        .with_context(|| format!("그림 폴더 {}를 만들지 못했다", media_dir.display()))?;
    let config = Config {
        pool,
        clock: Arc::new(SystemClock),
        blog_name: required("ARTISAN_BLOG_NAME")?,
        blog_description: optional("ARTISAN_BLOG_DESCRIPTION", ""),
        threads_url,
        github_url,
        public_url: public_url()?,
        media_dir,
        admin_dir: PathBuf::from(optional("ARTISAN_ADMIN_DIR", "apps/studio/dist")),
        link_preview,
        trusted_proxies: optional("ARTISAN_TRUSTED_PROXIES", "")
            .parse()
            .context("ARTISAN_TRUSTED_PROXIES는 쉼표로 나눈 IP나 IP 범위여야 한다")?,
    };
    let listen: SocketAddr = optional("ARTISAN_LISTEN", "127.0.0.1:3000")
        .parse()
        .context("ARTISAN_LISTEN은 127.0.0.1:3000 같은 주소여야 한다")?;

    let app = artisan_server::app(config).await?;
    let listener = tokio::net::TcpListener::bind(listen)
        .await
        .with_context(|| format!("{listen}에 붙지 못했다"))?;
    tracing::info!("Artisan이 http://{listen} 에서 돈다");
    if let Some(link) = app.password_setup_link {
        println!("아직 비밀번호가 없다. 24시간 안에 아래 링크를 열어 비밀번호를 정한다.");
        println!("{link}");
    }
    axum::serve(
        listener,
        app.router
            .into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown())
    .await?;
    Ok(())
}

fn load_dotenv() -> anyhow::Result<()> {
    match dotenvy::dotenv() {
        Ok(_) => Ok(()),
        Err(e) if e.not_found() => Ok(()),
        Err(dotenvy::Error::LineParse(_line_may_hold_password, _)) => {
            let line = unreadable_line_location().context(".env에 읽지 못하는 줄이 있다")?;
            anyhow::bail!(
                "{line}을 읽지 못했다. 값에 공백이나 따옴표가 있으면 값 전체를 큰따옴표로 감싼다"
            )
        }
        Err(e) => Err(e).context(".env를 읽지 못했다"),
    }
}

fn unreadable_line_location() -> anyhow::Result<String> {
    let path = env::current_dir()?
        .ancestors()
        .map(|dir| dir.join(".env"))
        .find(|path| path.is_file())
        .context("파일이 없다")?;
    let settings_read = dotenvy::from_path_iter(&path)?
        .take_while(Result::is_ok)
        .count();
    let text = std::fs::read_to_string(&path)?;
    let (index, line) = text
        .lines()
        .enumerate()
        .filter(|(_, line)| is_setting_line(line))
        .nth(settings_read)
        .context("읽지 못한 줄을 찾지 못했다")?;
    let key = line
        .trim_start()
        .trim_start_matches("export ")
        .split('=')
        .next()
        .unwrap_or_default()
        .trim();
    Ok(format!("{} {}번째 줄({key})", path.display(), index + 1))
}

fn is_setting_line(line: &str) -> bool {
    let line = line.trim();
    !line.is_empty() && !line.starts_with('#')
}

fn link_preview_config() -> anyhow::Result<artisan_server::config::LinkPreviewConfig> {
    const ALLOW_PRIVATE: &str = "ARTISAN_LINK_PREVIEW_ALLOW_PRIVATE";
    let Ok(allowed) = env::var(ALLOW_PRIVATE) else {
        return Ok(Default::default());
    };
    if !cfg!(feature = "e2e") {
        anyhow::bail!(
            "{ALLOW_PRIVATE}는 E2E 전용이다. 서버가 사설 IP로 요청을 보낼 수 있어 E2E 빌드에서만 읽는다. 지우고 다시 띄운다"
        );
    }
    Ok(artisan_server::config::LinkPreviewConfig {
        allowed_private_literal_addrs: allowed
            .split(',')
            .map(str::trim)
            .filter(|addr| !addr.is_empty())
            .map(|addr| {
                addr.parse()
                    .with_context(|| format!("{ALLOW_PRIVATE}의 {addr}는 IP:포트가 아니다"))
            })
            .collect::<anyhow::Result<_>>()?,
    })
}

fn required(key: &str) -> anyhow::Result<String> {
    env::var(key).with_context(|| format!("{key}가 없다. .env.example을 보고 .env에 적는다"))
}

fn optional(key: &str, default: &str) -> String {
    env::var(key).unwrap_or_else(|_| default.to_owned())
}

fn optional_web_address(key: &str) -> anyhow::Result<Option<WebAddress>> {
    let value = optional(key, "");
    if value.is_empty() {
        return Ok(None);
    }
    let address = value.parse().with_context(|| {
        format!("{key}는 http://나 https://로 시작하는 주소이거나 비어 있어야 한다")
    })?;
    Ok(Some(address))
}

async fn shutdown() {
    let ctrl_c = tokio::signal::ctrl_c();
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        .expect("SIGTERM 받기");
    tokio::select! {
        _ = ctrl_c => {}
        _ = term.recv() => {}
    }
}
