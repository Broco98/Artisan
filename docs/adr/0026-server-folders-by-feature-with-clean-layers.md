---
status: accepted
---

# 서버는 기능별 폴더로 나누고, 폴더 안을 클린 아키텍처의 원으로 나눈다

서버(`apps/server`)는 크레이트 하나(패키지 `artisan-server`)이고, 기능은 크레이트가 아니라 모듈로 나눈다. `src`의 맨 위 폴더는 GLOSSARY의 기능이다: `posts`, `categories`, `cards`, `images`, `link_previews`, `writing_records`, `owner`, `blog`, `reading`(독자 화면). 본문 IR(`content`)과 `config`, `clock`, `error`도 맨 위에 둔다. 기능 폴더 안은 클린 아키텍처의 원을 파일로 나누고, 그 기능에 필요한 파일만 둔다.

| 파일 | 원 | 담는 것 |
| --- | --- | --- |
| `domain.rs` | 엔티티 | 업무 규칙. 값을 받아 판단을 돌려준다. sqlx, axum, reqwest, tokio를 쓰지 않는다 |
| `usecases.rs` | 유스케이스 | 동작 하나의 순서와 트랜잭션. HTTP를 모른다 |
| `store.rs` | 어댑터 | Postgres 쿼리. DB 행 타입은 이 파일 밖으로 내지 않는다 |
| `http.rs` | 어댑터 | axum 핸들러와 ts-rs 응답 타입. 거절을 `ApiError`로 바꾼다 |
| `mod.rs` | | 다른 기능에 여는 것만 `pub use`한다 |

`main.rs`는 설정을 읽고 진짜 부품(DB 연결, 시계)을 골라 `artisan_server::app`을 부른다. `lib.rs`의 `app()`이 부품을 `AppState`에 꽂고 기능들의 라우터를 합친다. 테스트도 같은 `app()`을 부른다.

기능을 맨 위에 두는 까닭은 이렇다. 한 동작을 고칠 때 한 폴더만 연다. 서버 테스트가 이미 기능 이름으로 나뉘어 있다(`publish.rs`, `card_conflict.rs`). Rust 모듈은 기본이 비공개라서, `mod store;`로 두면 다른 기능이 안쪽을 부를 때 컴파일 오류가 난다. 관리 화면의 FSD 슬라이스(ADR 0025)와도 모양이 같다.

## Considered Options

- 층을 맨 위에 두기(지금의 `routes/`, `services/`, `repositories/`, 또는 `domain/`, `usecases/`, `db/`, `http/`): crates.io, Vaultwarden, Atuin, Plume 같은 Rust 오픈소스 서버와 Bulletproof Rust Web 가이드가 흔히 쓰는 모양이라 Rust 기여자에게 익숙하다. 하지만 Rust 공식 문서는 어느 쪽도 권하지 않고, 한 기능을 고치려면 폴더 네 곳을 오가야 한다. Spring Boot 문서의 예시, Spring Modulith, Angular, NestJS, Django는 기능을 맨 위에 두고, Rust 포럼의 의견도 기능 쪽이다.
- 기능마다 크레이트로 나누기(워크스페이스): 크레이트의 `Cargo.toml` 의존 목록이 곧 허용 목록이 되어, 기능 사이 화살표와 순환을 컴파일러가 막는다. 하지만 Rust Book, axum을 쓰는 가이드(Bulletproof Rust Web), Rust 포럼의 답은 모두 크레이트 하나로 시작해서, 커지거나 빌드를 나눌 까닭이 생기면 떼라고 한다. 크레이트는 코드를 정리하는 단위가 아니라 빌드하는 단위라서, 나누면 이런 일이 생긴다. `Cargo.toml`이 기능 수만큼 는다. 기능 크레이트는 `AppState`를 볼 수 없어서 라우터와 핸들러를 상태 타입 `S`의 제네릭과 `FromRef`로 써야 한다. 고아 규칙 때문에 `impl From<sqlx::Error> for ApiError` 같은 구현이 sqlx, axum 의존과 함께 공용 크레이트로 몰린다. 다른 크레이트에 연 `pub` 함수는 아무도 쓰지 않아도 컴파일러가 경고하지 않는다. askama 템플릿과 마이그레이션 경로가 크레이트마다 갈린다. 기능 경계가 아직 움직이고 있어서, 크레이트 사이로 코드를 옮기는 비용이 크다. Spring Boot 앱이 Maven 멀티 모듈로 쪼개는 대신 프로젝트 하나에 패키지를 두고 Spring Modulith로 경계를 지키는 것과 같은 선택이다.
- 도메인을 따로 크레이트로 빼서 sqlx를 못 쓰게 컴파일러로 막기: 기능 하나가 크레이트 두 곳으로 갈라진다.

## Consequences

- 층별 구조에 익숙한 Rust 기여자에게는 낯설다. 기능 폴더마다 파일 이름을 똑같이 맞춰 이 비용을 줄인다.
- 컴파일러는 같은 크레이트 안에서 `domain.rs`가 sqlx나 axum을 쓰는 것을 막지 못한다. 그래서 `apps/server/tests/architecture.rs`가 막는다(`arch` 검사). `domain.rs`는 sqlx, axum, reqwest, tokio, ts-rs와 같은 기능의 다른 원을 부르지 않고, `ApiError`와 요청 추출기, `AppState`는 `http`만 쓰고, 쿼리는 `store`에서만 돌린다. 기능 사이 의존은 ADR 0027이 정한다.
- 기능을 크레이트로 떼는 때는 셋이다. 두 번째 실행 파일이 그 기능을 같이 쓸 때(ADR 0024), `cargo build --timings`로 재어 보니 서버 크레이트의 컴파일이 실제로 병목일 때, proc-macro가 필요할 때다. ADR 0027의 허용 표를 순환 없이 지켜 두면, 떼는 일은 표의 줄을 그 크레이트의 `Cargo.toml`로 옮겨 적는 일이 된다.
- 지금 코드에서 바뀌는 것: 서비스에 섞인 규칙(버전 비교, 카테고리 필수, 글 번호와 발행일 정하기 등)은 `domain.rs`로 간다. 서비스가 돌려주던 `ApiError`는 `http.rs`에서만 만든다. `PostRow` 같은 행 타입은 `store.rs` 밖으로 나가지 않는다. `repositories/posts.rs`의 공개 글 쿼리(`published_*`)는 `reading/store.rs`로 간다.
- ADR 0019의 "SQL은 `repositories` 계층 밖에 두지 않는다"는 "SQL은 각 기능의 `store.rs` 밖에 두지 않는다"로 읽는다. ADR 0021의 "`BlogId`는 `repositories` 밖에서 만들 수 없다"는 이렇게 지킨다. `BlogId`는 필드가 비공개인 `#[sqlx(transparent)]` 타입이고 생성자도 `From`도 없어서, `store.rs`의 쿼리가 `AS "id: BlogId"`로 돌려줄 때만 생긴다. 다른 생성 길이 생기면 `arch` 검사가 실패한다.
- 유스케이스가 `store.rs`를 바로 부를지, trait를 거쳐 부를지는 이 ADR에서 정하지 않는다. 옮긴 코드는 바로 부른다.
- 옮기면서 정한 것: 원 하나가 커지면 같은 이름의 폴더 모듈로 나눈다(`reading/http/templates.rs`, `images/store/files.rs`). `mod.rs`에는 `mod`와 `pub use`만 두고, 파일은 자기 기능의 `mod.rs`를 거쳐 import하지 않는다. 거절은 `domain.rs`의 열거형(`PostRefusal` 등)이고, 유스케이스는 거절과 저장 오류를 묶은 기능의 오류를 돌려준다. `http.rs`가 그것을 예전과 같은 상태, 코드, 메시지의 `ApiError`로 바꾼다. `store.rs`는 행 타입을 비공개로 두고 도메인 타입을 돌려준다.
