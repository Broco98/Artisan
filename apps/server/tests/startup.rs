mod support;

use std::{
    fs,
    net::TcpListener,
    path::Path,
    process::{Child, Command},
    time::{Duration, Instant},
};

use sha2::{Digest, Sha256};
use sqlx::PgPool;
use support::Harness;
use url::Url;

const SERVER: &str = env!("CARGO_BIN_EXE_artisan-server");
const ENV_EXAMPLE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../.env.example");
const DEPLOY_COMPOSE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../deploy/compose.yml");

fn server_in(dir: &Path) -> Command {
    let mut command = Command::new(SERVER);
    command.current_dir(dir).env_clear();
    command
}

struct Running(Child);

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn 읽지_못하는_줄이_있는_env면_그_줄을_알리고_뜨지_않는다() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(
        dir.path().join(".env"),
        "# DB 비밀번호가 든 주소\n\nDATABASE_URL=숨길 값\nARTISAN_BLOG_NAME=\"내 블로그\"\n",
    )
    .unwrap();

    let output = server_in(dir.path()).output().unwrap();

    assert!(!output.status.success());
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains(".env 3번째 줄"), "{stderr}");
    assert!(stderr.contains("(DATABASE_URL)"), "{stderr}");
    assert!(!stderr.contains("숨길 값"), "값은 보이지 않는다: {stderr}");
}

#[test]
#[cfg_attr(feature = "e2e", ignore = "E2E 빌드는 이 값을 읽는다")]
fn 배포_빌드는_e2e_전용인_링크_미리보기_사설_주소_허락이_있으면_뜨지_않는다() {
    let dir = tempfile::tempdir().unwrap();

    let output = server_in(dir.path())
        .env("ARTISAN_LINK_PREVIEW_ALLOW_PRIVATE", "127.0.0.1:9")
        .output()
        .unwrap();

    assert!(!output.status.success());
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(
        stderr.contains("ARTISAN_LINK_PREVIEW_ALLOW_PRIVATE는 E2E 전용이다"),
        "{stderr}"
    );
}

#[test]
fn 사이드바_링크가_웹_주소가_아니면_어느_설정인지와_받는_주소를_알리고_뜨지_않는다() {
    for (key, value) in [
        ("ARTISAN_THREADS_URL", "javascript:alert(1)"),
        ("ARTISAN_GITHUB_URL", "github.com/broco"),
    ] {
        let dir = tempfile::tempdir().unwrap();

        let output = server_in(dir.path()).env(key, value).output().unwrap();

        assert!(!output.status.success(), "{key}");
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert!(stderr.contains(key), "{stderr}");
        assert!(stderr.contains("http://"), "{stderr}");
        assert!(stderr.contains("https://"), "{stderr}");
        assert!(!stderr.contains("DATABASE_URL"), "{stderr}");
    }
}

fn database_url(pool: &PgPool) -> String {
    let mut url = Url::parse(&std::env::var("DATABASE_URL").unwrap()).unwrap();
    url.set_path(pool.connect_options().get_database().unwrap());
    url.into()
}

fn setup_code_in(output: &str) -> String {
    output
        .lines()
        .find_map(|line| line.strip_prefix("http://localhost:3000/admin/setup#code="))
        .unwrap_or_else(|| panic!("링크만 있는 줄이 있다: {output}"))
        .to_owned()
}

struct Started {
    home: String,
    address: String,
    output: String,
}

async fn start_with_example_settings(pool: &PgPool, rust_log: &str) -> Started {
    let dir = tempfile::tempdir().unwrap();
    fs::copy(ENV_EXAMPLE, dir.path().join(".env")).unwrap();
    let port = free_port();
    let address = format!("127.0.0.1:{port}");
    let stdout = dir.path().join("stdout.log");
    let stderr = dir.path().join("stderr.log");
    let mut server = Running(
        server_in(dir.path())
            .env("DATABASE_URL", database_url(pool))
            .env("ARTISAN_LISTEN", &address)
            .env("RUST_LOG", rust_log)
            .stdout(fs::File::create(&stdout).unwrap())
            .stderr(fs::File::create(&stderr).unwrap())
            .spawn()
            .unwrap(),
    );
    let home = wait_for_home(&mut server, port, &stderr).await;
    Started {
        home,
        address,
        output: fs::read_to_string(&stdout).unwrap(),
    }
}

#[sqlx::test]
async fn 예시_설정을_그대로_복사하면_서버가_뜨고_로그를_꺼도_비밀번호를_정할_링크를_보여_준다(
    pool: PgPool,
) {
    let started = start_with_example_settings(&pool, "off").await;

    let home = started.home;
    assert!(home.contains("내 블로그"), "{home}");
    assert!(home.contains("생각을 모으고 글을 씁니다"), "{home}");
    let code = setup_code_in(&started.output);
    assert_eq!(code.len(), 64, "256비트 코드를 16진수로 쓴다");
}

#[sqlx::test]
async fn 배포용_compose의_기록_설정으로_서버_기록이_나온다(pool: PgPool) {
    let compose = fs::read_to_string(DEPLOY_COMPOSE).unwrap();
    let rust_log = compose
        .lines()
        .find_map(|line| line.trim().strip_prefix("RUST_LOG: ${RUST_LOG:-"))
        .and_then(|rest| rest.strip_suffix('}'))
        .expect("compose.yml에 RUST_LOG의 기본값이 있다");

    let Started {
        address, output, ..
    } = start_with_example_settings(&pool, rust_log).await;

    let running = format!("Artisan이 http://{address} 에서 돈다");
    assert!(output.contains(&running), "{output}");
}

#[sqlx::test]
async fn reset_password_명령은_서버가_도는_동안_쓸_수_있는_링크를_보여_준다(
    pool: PgPool,
) {
    let h = Harness::new(pool).await;
    let dir = tempfile::tempdir().unwrap();

    let output = server_in(dir.path())
        .arg("reset-password")
        .env("DATABASE_URL", database_url(&h.pool))
        .output()
        .unwrap();

    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let link: (Vec<u8>,) = sqlx::query_as("SELECT code_hash FROM password_setups")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    let code = setup_code_in(&String::from_utf8_lossy(&output.stdout));
    assert_eq!(link.0, Sha256::digest(code.as_bytes()).to_vec());
}

#[sqlx::test]
async fn 블로그가_없는데_reset_password를_부르면_서버를_먼저_띄우라고_알린다(
    pool: PgPool,
) {
    let dir = tempfile::tempdir().unwrap();

    let output = server_in(dir.path())
        .arg("reset-password")
        .env("DATABASE_URL", database_url(&pool))
        .output()
        .unwrap();

    assert!(!output.status.success());
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(stderr.contains("서버를 한 번 띄운 뒤"), "{stderr}");
}

#[test]
fn 모르는_명령이면_쓰는_법을_알리고_서버를_띄우지_않는다() {
    let dir = tempfile::tempdir().unwrap();

    let output = server_in(dir.path()).arg("reset-pasword").output().unwrap();

    assert!(!output.status.success());
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(
        stderr.contains("artisan-server 또는 artisan-server reset-password"),
        "{stderr}"
    );
    assert!(!stderr.contains("DATABASE_URL"), "{stderr}");
}

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

async fn wait_for_home(server: &mut Running, port: u16, log: &Path) -> String {
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        if let Ok(reply) = reqwest::get(format!("http://127.0.0.1:{port}/")).await
            && reply.status().is_success()
        {
            return reply.text().await.unwrap();
        }
        let exited = server.0.try_wait().unwrap();
        if exited.is_some() || Instant::now() > deadline {
            panic!(
                "서버가 뜨지 않았다({exited:?}):\n{}",
                fs::read_to_string(log).unwrap_or_default()
            );
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}
