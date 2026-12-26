# Artisan

작업하며 배운 것을 내 글로 남기고, 원하는 글만 세상에 공개하는 개인 블로그. Rust(Axum)와 PostgreSQL로 만든 서버 하나가 공개 블로그, 글쓰기 관리 화면(`/admin`), API를 같이 낸다. 주인 한 명이 직접 띄워 쓴다. 만드는 까닭과 방향은 [제품 철학](docs/product.md)에 있다.

- 블록 에디터로 쓰고, 자동 저장한다. 다른 기기에서 고친 내용과 부딪히면 알려 준다.
- 두 단계 카테고리로 글을 정리하고 전체 글에서 검색한다.
- 고르는 글만 발행한다. 발행한 뒤에 고쳐도 다시 발행할 때까지 독자는 앞의 발행본을 본다.
- 공개 블로그는 자바스크립트 없이도 읽힌다. 카테고리, 차례, 코드 색칠, 어두운 테마가 있다.

## 설치

필요한 것: Docker(Compose 포함)가 도는 x86_64 리눅스 서버, 그 서버를 가리키는 도메인, 바깥에서 들어올 수 있는 80·443 포트.

서버에서 설치할 폴더를 만들고 배포 파일을 받는다.

```bash
mkdir artisan && cd artisan
```

```bash
for f in compose.yml Caddyfile .env.example backup.sh restore.sh; do curl -fsSLO "https://raw.githubusercontent.com/Broco98/Artisan/main/deploy/$f"; done && chmod +x backup.sh restore.sh
```

설정 파일을 만들고 [아래 표](#설정)를 보며 `ARTISAN_DOMAIN`과 `POSTGRES_PASSWORD`를 채운다. DB 비밀번호가 들어가므로 나만 읽게 둔다.

```bash
cp .env.example .env && chmod 600 .env
```

띄운다. Caddy가 도메인의 HTTPS 인증서를 받고, Artisan이 DB를 준비한 뒤 블로그를 연다.

```bash
docker compose up -d
```

서버 기록에서 비밀번호를 정하는 링크를 찾는다.

```bash
docker compose logs artisan
```

`https://<도메인>/admin/setup#code=…` 모양의 링크를 열어 비밀번호를 정하면 바로 글을 쓸 수 있다. 링크는 한 번만, 24시간 동안 쓸 수 있다. 시간이 지났으면 `docker compose restart artisan`으로 새 링크를 받는다. 서버를 다시 띄웠다면 가장 마지막 링크를 연다. 링크가 열리지 않으면 도메인의 A 레코드가 이 서버를 가리키는지, 80·443 포트가 열려 있는지 본다.

서버에 올리기 전에 내 컴퓨터에서 써 보려면 `ARTISAN_DOMAIN=localhost`로 두고 `https://localhost`를 연다. 인증서가 Caddy 자체 인증서라 브라우저가 경고를 띄운다.

## 설정

`.env`의 값을 바꾸면 `docker compose up -d`로 다시 띄운다. 값에 `$`가 있으면 값 전체를 작은따옴표로 감싼다. 큰따옴표 안의 `$`는 compose가 변수로 읽는다.

| 설정 | 용도와 주의할 점 |
| --- | --- |
| `ARTISAN_DOMAIN` | 블로그의 도메인. DNS의 A 레코드가 이 서버를 가리켜야 Caddy가 인증서를 받는다. |
| `POSTGRES_PASSWORD` | DB 비밀번호. DB 주소 안에 들어가므로 영문과 숫자만 쓴다. `openssl rand -hex 24`로 만든다. DB는 처음 만들 때의 비밀번호를 계속 쓰므로, 처음 띄운 뒤에는 바꾸지 않는다. |
| `ARTISAN_BLOG_NAME`, `ARTISAN_BLOG_DESCRIPTION` | 블로그 이름과 소개. 블로그를 처음 만들 때만 쓴다. 그 뒤로는 관리 화면의 홈에서 고친다. |
| `ARTISAN_BLOG_TAGLINE`, `ARTISAN_THREADS_URL`, `ARTISAN_GITHUB_URL` | 한 줄 소개와 링크. 비우면 숨긴다. 위와 같이 처음 만들 때만 쓴다. 링크는 `http://`나 `https://`로 시작한다. |

아래는 바꿀 일이 있을 때만 `.env`에 더한다.

| 설정 | 기본값 | 용도 |
| --- | --- | --- |
| `ARTISAN_IMAGE` | `ghcr.io/broco98/artisan:latest` | 띄울 이미지. `:0.1.0`처럼 적으면 버전을 고정하고, `:edge`는 릴리스 전의 최신 `main`이다. |
| `ARTISAN_HTTP_PORT`, `ARTISAN_HTTPS_PORT` | `80`, `443` | 이 서버의 80, 443을 다른 것이 쓸 때 바꾼다. 인증서를 받으려면 바깥에서는 80, 443으로 들어와야 한다. |
| `RUST_LOG` | `artisan=info,tower_http=info` | 서버 기록의 자세함. |

## 비밀번호

관리 화면의 설정에서 바꾼다. 바꾼 기기만 남고 다른 기기는 모두 로그아웃된다.

잊었으면 서버의 설치 폴더에서 아래 명령을 실행하고, 나온 링크를 열어 새로 정한다. 새로 정할 때까지는 기존 비밀번호를 그대로 쓴다.

```bash
docker compose exec artisan artisan reset-password
```

## 업데이트

먼저 백업하고, 새 이미지를 받아 다시 띄운다. 서버가 뜨면서 DB 마이그레이션을 알아서 돌린다.

```bash
./backup.sh && docker compose pull && docker compose up -d
```

## 백업과 복원

`./backup.sh`가 DB(`db.dump`)와 그림(`media.tar`)을 `backups/artisan-<시각>/`에 남긴다. 서버가 떠 있을 때 부른다. 다른 디스크에 두려면 폴더를 준다(`./backup.sh /mnt/backup`). `.env`에는 DB 비밀번호가 있어 백업에 담지 않으므로 따로 안전한 곳에 둔다.

되살릴 때는 백업 폴더를 준다. 지금의 DB와 그림을 지우고 바꾸므로 `yes`를 쳐야 진행한다.

```bash
./restore.sh backups/artisan-20261216-040000
```

로그인 비밀번호도 백업할 때의 것으로 돌아가고, 모든 기기가 로그아웃된다.

새 서버로 옮길 때는 새 서버에 위 설치를 마친 뒤(같은 `.env`를 쓴다) 백업 폴더를 복사해 `./restore.sh`를 부른다.

## 직접 빌드

ARM 서버이거나 이미지를 직접 만들려면 저장소를 받아 빌드하고, `.env`에 `ARTISAN_IMAGE=artisan`을 적는다.

```bash
git clone https://github.com/Broco98/Artisan.git && docker build -t artisan Artisan
```

## 개발

로컬에서 실행하는 법은 [개발 환경](docs/design/development.md)에, 검사는 [docs/agents/checks.md](docs/agents/checks.md)에 있다. 설계 메모는 [docs/design/](docs/design/README.md), 되돌리기 어려운 결정은 [docs/adr/](docs/adr/), 용어는 [GLOSSARY.md](GLOSSARY.md), 배포의 설계는 [docs/design/deploy.md](docs/design/deploy.md)에서 본다.

## 라이선스

MIT. [LICENSE](LICENSE)를 본다.
