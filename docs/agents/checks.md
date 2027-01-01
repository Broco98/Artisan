# 검사

Artisan의 검사는 모두 `scripts/check.sh` 하나로 돌린다. 검사 명령을 손으로 다시 짜지 않는다. 명령을 바꾸거나 더할 때도 이 파일만 고친다.

## 돌리는 법

```bash
scripts/check.sh
```

```bash
scripts/check.sh quick
```

```bash
scripts/check.sh clippy e2e
```

어떤 검사든 시작하기 전에 끝난 작업 폴더의 빌드 결과를 지우고, 남은 디스크가 모자라면 멈춘다([디스크](disk.md)). CI에서는 건너뛴다.

인자가 없으면 모든 검사를 차례로 돌리고, 처음 실패한 검사에서 멈춘다. `quick`은 빠른 묶음(`fmt`, `comments`, `typecheck`, `arch`)이다. 검사 이름을 적으면 그것만 적은 차례대로 돌린다.

| 이름 | 하는 일 | DB |
| --- | --- | --- |
| `fmt` | `cargo fmt --all --check` | |
| `clippy` | `cargo clippy --workspace --all-targets -- -D warnings` | |
| `test` | `cargo test --workspace`. `#[sqlx::test]`가 `DATABASE_URL` 서버에 테스트마다 DB를 만든다 | 필요 |
| `sqlx` | `DATABASE_URL`의 DB를 만들고 마이그레이션한 뒤 `cargo sqlx prepare --workspace --check` | 필요 |
| `typecheck` | `pnpm -C apps/studio typecheck` (`tsc -b`) | |
| `types` | `scripts/ts-types.sh --check`: ts-rs로 다시 만든 타입이 커밋한 것과 같은지 | |
| `public-css` | `scripts/public-css.sh --check`: 공개 페이지 CSS가 최신인지 | |
| `comments` | 주석 금지 린트(아래)와 그 규칙의 테스트. 관리 화면 린트는 import 순환과 FSD 규칙도 본다(아래 "구조 검사") | |
| `e2e` | `pnpm -C apps/studio e2e` (Playwright). `docker compose -p artisan`의 `db`에 새 DB를 만든다 | 필요 |
| `arch` | `cargo test -p artisan-server --test architecture`: 서버의 기능 사이 의존과 원 사이 규칙(아래 "구조 검사") | |

Rust는 커밋한 `.sqlx` 캐시로 컴파일한다(`SQLX_OFFLINE=true`, ADR 0019). 그래서 마이그레이션하지 않은 DB로도 `clippy`와 `test`가 컴파일된다. 쿼리를 고쳤으면 `cargo sqlx prepare --workspace`로 캐시를 다시 만들어 커밋한다. 캐시가 DB와 맞는지는 `sqlx` 검사가 본다. `test`와 `sqlx`는 `DATABASE_URL`의 DB가 없으면 먼저 만든다.

`typecheck`를 `e2e`보다 먼저 돌린다. Playwright의 webServer가 관리 화면을 빌드하다 tsc 오류로 멈추면, 오류가 webServer 실패 안에 묻혀 보이지 않는다.

## 필요한 것

- DB: `docker compose -p artisan up -d`. 이 컴퓨터의 5432를 다른 것이 쓰면 `ARTISAN_DB_PORT=5433 docker compose -p artisan up -d`로 띄우고, 검사도 `ARTISAN_DB_PORT=5433 scripts/check.sh`로 부른다.
- `DATABASE_URL`: 주지 않으면 `postgres://artisan:artisan@localhost:$ARTISAN_DB_PORT/artisan`이다. 워크트리마다 DB를 나누려면 `DATABASE_URL`에 다른 DB 이름을 준다. `sqlx` 검사가 그 DB를 만든다.
- sqlx-cli 0.9.1: `cargo install sqlx-cli --version 0.9.1 --locked --no-default-features --features postgres,rustls`. `sqlx prepare`가 아니라 `cargo sqlx prepare`로 부른다.
- Playwright의 Chromium: `pnpm -C apps/studio exec playwright install chromium`
- 저장소 루트의 `node_modules`가 없으면 `check.sh`가 먼저 `pnpm install --frozen-lockfile`을 돌린다. pnpm 워크스페이스(`pnpm-workspace.yaml`)라 lockfile 하나로 모든 앱과 패키지를 설치한다.

## E2E

- `e2e` 검사(`pnpm -C apps/studio e2e`)는 실행마다 서버 포트와 새 DB를 따로 정한다. 주지 않으면 41000~48999의 무작위 포트와 `artisan_e2e_<포트>` DB를 쓰므로, 여러 워크트리가 동시에 돌려도 부딪히지 않는다. 끝나면 그 DB를 지운다.
- 값을 정하려면 `ARTISAN_E2E_PORT=40017 ARTISAN_E2E_DB=artisan_e2e_t17 scripts/check.sh e2e`처럼 준다. Docker DB의 바깥 포트가 5432가 아니면 `ARTISAN_DB_PORT`를 준다.
- E2E의 짜임과 짤 때의 함정은 `docs/design/testing.md`에 있다.

## 커밋 전 훅

`.githooks/pre-commit`이 커밋마다 `scripts/check.sh quick`을 돌린다. 저장소를 받은 뒤 한 번 켠다.

```bash
git config core.hooksPath .githooks
```

이 설정은 저장소의 모든 워크트리에 걸린다. 훅은 스테이지한 것이 아니라 작업 폴더의 파일을 본다. 나머지 검사는 CI가 돌린다.

macOS의 git(xcrun)은 훅에 `SDKROOT`, `CPATH`, `LIBRARY_PATH`를 넣는다. C를 빌드하는 의존성(`aws-lc-sys`, `onig_sys`)은 이 값이 바뀌면 다시 빌드하므로, 훅이 이 값을 지운다. 그대로 두면 커밋할 때와 셸에서 검사할 때마다 서로의 빌드를 버려서 `arch`가 10초 넘게 걸린다.

## CI

`.github/workflows/ci.yml`이 PR과 `main` push마다 `scripts/check.sh`(모든 검사)를 돌린다.

- DB는 로컬과 같게 `docker compose -p artisan up -d --wait`로 띄운다. E2E의 `start-server.sh`와 `teardown.ts`가 `docker compose -p artisan exec`로 DB를 만들고 지우기 때문이다.
- E2E 포트는 CI에서 4100으로 고정한다. 무작위로 고르는 41000~48999는 리눅스의 임시 포트 범위(32768~60999)와 겹쳐서, 서버의 DB 연결 같은 바깥 연결이 쓰던 포트를 고르면 서버가 `Address already in use`로 뜨지 못한다. macOS의 임시 포트 범위는 49152~65535라 로컬은 무작위로 둔다.
- Rust 툴체인은 CI에서 로컬과 같은 1.97.1로 고정한다. 새 stable의 clippy 린트가 CI에서만 실패하지 않게 하려는 것이다. 로컬 Rust를 올리면 `ci.yml`의 버전도 같이 올린다.

## 주석 금지

직접 작성한 코드와 설정에는 설명 주석을 두지 않는다. 동작은 이름과 테스트로 표현하고, 선택한 이유와 주의할 점은 [설계 메모](../design/README.md)에 적는다. 여러 기능에 걸치거나 되돌리기 어려운 결정은 [ADR](../adr/)로 남긴다. 동작이나 결정이 바뀌면 해당 문서도 같은 변경에서 고친다.

`scripts/check.sh comments`는 [xtask 검사](../../xtask/src/comments.rs), 각 패키지의 린트, [oxlint 규칙](../../packages/lint/artisan.js) 테스트를 실행한다. 커밋 전 `quick`과 CI 양쪽에 포함된다. `xtask`의 단위 테스트는 `scripts/check.sh test`에 포함된다.

| 대상 | 막는 주석 | 검사 도구 |
| --- | --- | --- |
| Rust | 줄 주석, 블록 주석, 문서 주석 | xtask |
| JS, JSX, TS, TSX | 줄 주석, 블록 주석, JSDoc, JSX 주석, `@ts-expect-error`, 세 빗금 참조 | oxlint |
| CSS | `/* */` | xtask |
| HTML, Askama | `{# #}`, `<!-- -->` | xtask |
| 새 SQL 파일 | `--`, `/* */` | xtask |

oxlint는 `apps/studio`, `apps/server`, `packages/lint`에서 실행한다. `eslint-disable`은 주석으로 보고한다. oxlint 자체를 끄는 `oxlint-disable`은 규칙을 우회할 수 있어 리뷰에서 확인한다. 셸 스크립트, Git 훅과 설정 파일도 설명은 문서에 남기되 별도 린트를 두지 않는다.

도입 당시 관리 화면의 TypeScript 7.0을 typescript-eslint 8.x가 지원하지 않아 oxlint를 택했다. oxlint는 TypeScript 패키지 없이 TS와 TSX를 파싱하고 ESLint와 같은 규칙 API(`context.sourceCode.getAllComments()`)를 제공한다.

### 보존하는 파일과 검사 범위

- 생성물인 `apps/studio/src/shared/api/types/`, `apps/server/static/`, `.sqlx/`, `Cargo.lock`, `pnpm-lock.yaml`과 외부 글꼴 배포 파일인 `apps/server/fonts/`는 원본을 유지한다.
- 이미 합친 SQL 마이그레이션 중 주석이 있던 파일은 SQLx 체크섬을 보존한다. 고정 목록은 `xtask/src/comments.rs`의 `MERGED_MIGRATIONS`다. 새 파일은 검사한다.
- Rust와 셸의 첫 줄 실행기 지정, Rust의 `#[expect(..., reason = "…")]`처럼 도구가 읽는 문법은 유지한다.
- 다른 언어의 문자열이나 데이터로 들어간 코드까지 다시 파싱하지 않는다. 예를 들어 Rust 문자열 안의 SQL, 템플릿의 인라인 JS·CSS, YAML의 여러 줄 셸 명령은 해당 언어의 주석 검사 대상에서 빠진다.

## 구조 검사

코드가 정한 짜임(ADR 0025, 0026, 0027)을 벗어나면 검사가 실패한다.

관리 화면(`apps/studio`):

- oxlint의 `import/no-cycle`이 파일끼리 서로를 import하는 순환을 막는다(`apps/studio/.oxlintrc.json`). `@/` 별칭과 상대 경로를 모두 따라가고, 타입만 가져오는 import도 순환으로 센다(`ignoreTypes: false`).
- Steiger(`apps/studio/steiger.config.ts`, FSD 권장 규칙)가 FSD 규칙을 본다. 같은 레이어 슬라이스끼리의 import, 위 레이어 import, 슬라이스의 `index.ts`를 건너뛴 import, 종류로 지은 세그먼트(`components`, `utils` 등)를 막는다. `@/` 별칭은 `tsconfig.json`의 `paths`로 따라간다. 경고도 실패로 센다(`--fail-on-warnings`).
- 둘 다 관리 화면의 `lint` 스크립트라 `comments` 검사에서 돈다.

서버(`apps/server`)는 `tests/architecture.rs`가 `arch` 검사에서 본다. 기능 사이 허용 표의 원본은 이 파일의 `FEATURES`다.

- 기능은 표에 적은 기능과 공용 부품(`KERNEL`)만 부른다. 공용 부품은 기능을 부르지 않는다. 기능 파일끼리 순환하지 않는다. ArchUnitRust(`archunit`)로 검사한다.
- `src/` 맨 위의 모듈은 기능, 공용 부품, 조립(`lib`, `main`, `test_support`) 가운데 하나여야 한다. ArchUnitRust는 어느 층에도 넣지 않은 모듈이 낀 의존을 보지 않으므로, 새 폴더가 검사를 빠져나가지 못하게 따로 본다.
- `domain.rs`는 sqlx, axum, reqwest, tokio, ts-rs를 쓰지 않고, 같은 기능의 `store`, `usecases`, `http`도 부르지 않는다. `ApiError`, 요청 추출기(`web`), `AppState`는 기능의 `http`만 쓴다. axum, askama, ts-rs도 기능의 `http` 밖에서 쓰지 않는다.
- 쿼리는 기능의 `store.rs`(또는 `store/`)에서만 돌린다(ADR 0019). `BlogId`는 쿼리 결과(`AS "id: BlogId"`)로만 생긴다(ADR 0021).

ArchUnitRust 0.0.9를 쓸 때의 함정:

- `depend_on_files()` 뒤에 `in_path`를 이어 붙이면 README와 달리 "그리고"로 묶인다. 막을 대상마다 규칙을 따로 만든다.
- 다른 기능의 함수를 부르면 그 기능의 `mod.rs`(`pub use`)에 기대는 것으로 센다. 그래서 순환 검사는 `mod`와 `pub use` 간선을 그대로 두고, 파일은 자기 기능의 `mod.rs`를 거쳐 import하지 않는다.
- 매크로가 펼친 코드와 askama 템플릿은 보지 않는다. 주석을 쓰지 않으므로 ArchUnitRust의 `// archunit: ignore`도 쓰지 않는다.

## 검사가 보지 못하는 것

블로그 경계, 트랜잭션, async 안의 블로킹처럼 위 검사로 잡지 못하는 Rust 문제는 Claude Code의 `rust-reviewer` 에이전트(`.claude/agents/rust-reviewer.md`)가 본다. 항목을 고른 까닭과 출처는 [rust-reviewer.md](rust-reviewer.md)에 있다.

## 검사 더하기

`scripts/check.sh`에 `check_<이름>` 함수를 더하고, `all`에 이름을 넣는다(빠르면 `quick`에도). 커밋 전 훅과 CI는 `check.sh`를 부르므로 따로 고치지 않는다. Rust로 짜는 저장소 검사는 `xtask`의 하위 명령으로, 서버 짜임의 규칙은 `apps/server/tests/architecture.rs`에, 주석 금지 같은 JS 규칙은 `packages/lint/artisan.js`에 더한다.
