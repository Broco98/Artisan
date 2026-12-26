# 개발 환경과 빌드 설정

## 로컬에서 실행하기

저장소 루트에서 [.env.example](../../.env.example)을 `.env`로 복사한다. 기존 `.env`가 있으면 필요한 값만 고친다. DB 비밀번호가 담기는 `.env`는 커밋하지 않는다.

1. `docker compose -p artisan up -d --wait`로 PostgreSQL을 띄운다.
2. `pnpm install --frozen-lockfile`로 의존성을 설치하고 `pnpm -C apps/studio build`로 관리 화면을 빌드한다.
3. `cargo run -p artisan`으로 서버를 띄운다. 기본 주소는 [블로그](http://localhost:3000/)와 [관리 화면](http://localhost:3000/admin/)이다.
4. 새 DB라면 터미널에 나온 `/admin/setup#code=…` 링크를 열어 비밀번호를 정한다. 잊었으면 `cargo run -p artisan -- reset-password`로 새 링크를 받는다. 이미 비밀번호가 있는 DB는 그 비밀번호를 계속 쓴다.

관리 화면을 수정하는 동안에는 별도 터미널에서 `pnpm -C apps/studio dev`를 실행한다. 개발 서버가 API와 그림 요청을 전달하는 방식은 [API 설계](api.md)에 있다.

## 서버가 읽는 값

실행 환경의 값이 `.env`보다 우선한다. 서버는 실행한 폴더에서 시작해 상위 폴더로 올라가며 `.env`를 찾는다. 상대 경로는 실행한 폴더를 기준으로 해석한다.

| 설정 | 용도와 주의할 점 |
| --- | --- |
| `ARTISAN_BLOG_NAME`, `ARTISAN_BLOG_DESCRIPTION` | 블로그 이름과 블로그 소개. 블로그를 처음 만들 때만 읽는다. 이미 있는 블로그는 관리 화면의 홈에서 고친다. |
| `ARTISAN_BLOG_TAGLINE`, `ARTISAN_THREADS_URL`, `ARTISAN_GITHUB_URL` | 홈의 한 줄 소개와 링크. 비우면 숨긴다. 블로그를 처음 만들 때만 읽는다. 링크는 HTTP 또는 HTTPS 주소를 쓴다. |
| `DATABASE_URL` | PostgreSQL 접속 주소. 예시의 사용자와 비밀번호는 로컬 개발 전용이다. |
| `ARTISAN_MEDIA_DIR` | 업로드한 그림을 보관할 폴더. 기본값은 `media`다. |
| `ARTISAN_PUBLIC_URL` | 독자가 사용하는 주소. 비밀번호를 정하는 링크와 [링크 미리보기, RSS 피드, 사이트맵](public-pages.md#블로그-밖에서-보이는-모습)의 주소도 이 주소로 만든다. 틀리면 공유한 글이 다른 곳을 가리킨다. HTTPS면 세션 쿠키에 `Secure`를 붙인다. |
| `ARTISAN_LISTEN` | 서버가 연결을 받을 IP와 포트. 기본값은 `127.0.0.1:3000`이다. |
| `ARTISAN_TRUSTED_PROXIES` | 리버스 프록시의 IP나 IP 범위. 쉼표로 나눈다. 여기서 온 요청만 `X-Forwarded-For`로 독자 IP를 읽어 [로그인 시도](login-and-sessions.md#로그인-시도-제한)를 센다. 비우면 연결한 쪽 IP로 센다. |
| `ARTISAN_ADMIN_DIR` | 서버가 `/admin/`에서 제공할 관리 화면의 빌드 결과. 기본값은 `apps/studio/dist`다. |

## DB와 테스트

- 5432 포트를 이미 쓰고 있으면 `ARTISAN_DB_PORT=5433 docker compose -p artisan up -d --wait`처럼 바꾼다. 다음 실행에도 같은 포트를 지정하고 `DATABASE_URL`에도 반영한다. [검사](../agents/checks.md)에도 같은 포트를 넘긴다.
- PostgreSQL 18의 데이터는 `/var/lib/postgresql/18/docker`에 생긴다. 버전별 폴더를 포함하도록 상위 경로인 `/var/lib/postgresql`에 볼륨을 연결한다. 여러 워크트리의 SQLx 테스트가 동시에 연결할 수 있도록 개발 DB의 최대 연결 수를 300으로 둔다.
- [E2E](testing.md)는 별도 DB와 그림 폴더를 쓴다. 배포할 서버에는 `e2e` 기능을 켜지 않는다. 이 기능은 [링크 미리보기](link-previews.md) 테스트를 위해 지정한 사설 주소에 연결할 수 있게 한다.

## 워크스페이스와 생성물

- [폴더 구조 결정](../adr/0024-repo-split-into-apps-crates-packages.md)에 따라 Cargo와 pnpm 설정을 루트에 둔다. pnpm의 `@parcel/watcher`는 플랫폼별 빌드 결과를 받으므로 설치 스크립트를 끈다.
- 서버의 최소 Rust 버전은 SQLx 0.9에 맞췄다. 개발 빌드에서도 SQLx 매크로와 비밀번호 해시에 쓰는 Argon2 및 Blake2에 최적화를 켜서 쿼리 컴파일과 반복되는 로그인 테스트 시간을 줄인다.
- Cargo가 하위 폴더에서도 찾는 [루트 설정](../../.cargo/config.toml)에 ts-rs 출력 경로를 둔다. `relative = true`의 기준은 `.cargo`의 부모 폴더다. 글 번호 같은 `i64` 값은 JSON 응답과 맞게 TypeScript의 `number`로 내보낸다.
- TypeScript 7에서 관리 화면의 `@/*` 별칭은 `paths`로 지정한다. Steiger가 읽는 `tsconfig.json`과 앱 빌드가 읽는 `tsconfig.app.json`의 경로를 함께 맞춘다.
- API 타입은 `scripts/ts-types.sh`로 다시 만든다. 사라진 타입이 남지 않게 출력 폴더를 비우고 내보내기 테스트로 채운다. DB가 없으면 `SQLX_OFFLINE=true`로 커밋된 쿼리 캐시를 쓴다.
- [공개 페이지 CSS](public-pages.md)는 `scripts/public-css.sh`로 다시 만든다. 타입과 CSS는 소스와 함께 커밋한다. `scripts/check.sh types public-css`는 다시 만든 결과와 Git에 스테이징한 파일을 비교한다. 타입은 추적되지 않은 새 파일도 확인한다.
