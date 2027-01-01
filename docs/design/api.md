# 서버의 짜임과 API

## 계층

- `apps/server/src`의 맨 위 폴더는 기능이다(ADR 0026): `posts`, `categories`, `cards`, `drawers`(메모리), `images`, `link_previews`, `writing_records`, `owner`, `blog`, `reading`(독자 화면), 그리고 본문 IR `content`. 기능 폴더 안은 `domain.rs`(규칙) ← `store.rs`(SQL) ← `usecases.rs`(동작의 순서와 트랜잭션) ← `http.rs`(axum 핸들러와 ts-rs 타입)로 나누고, 필요한 파일만 둔다. 원이 커지면 `http.rs`와 `http/<부분>.rs`처럼 같은 이름의 폴더 모듈로 나눈다(`reading/http/templates.rs`, `images/store/files.rs`).
- 기능의 `mod.rs`는 `mod`와 다른 기능·`lib.rs`가 쓰는 것의 `pub use`만 둔다. 기능 안의 파일은 자기 `mod.rs`를 거치지 않고 옆 파일에서 가져온다. `mod.rs`를 거치면 파일 순환이 되어 `tests/architecture.rs`가 막는다.
- 기능이 아닌 맨 위 모듈은 공용 부품이다: `config`, `clock`, `error`(`ErrorCode`, `ApiError`), `blog_id`(`BlogId`), `image_file`(`ImageFile`, `ImageFormat`), `web`(HTTP 공용 부품: `Json`·`Path`·`Query` 추출기, 오류 응답, CSRF 헤더, `Owner`·`RequestBlog` 추출기). 공용 부품은 기능을 부르지 않는다. `lib.rs`는 `AppState`를 두고 기능들의 라우터를 합친다. `test_support`는 테스트가 쓰는 `owner`의 함수를 다시 연다.
- 기능 사이에 부를 수 있는 화살표, 순환 금지, `domain.rs`가 쓰지 않는 크레이트(sqlx, axum, axum_extra, tower_http, reqwest, tokio, ts_rs), `ApiError`·`web`·`AppState`를 `http.rs`만 쓰는 것, 쿼리를 `store.rs`에서만 돌리는 것은 `apps/server/tests/architecture.rs`가 검사한다(`scripts/check.sh arch`, ADR 0027).
- `domain.rs`는 값을 받아 판단을 돌려준다: 버전 비교, 발행할 때의 카테고리 필수와 글 번호·발행일, 비공개로 바꾸기와 지우기의 상태 조건, 카테고리 깊이, 그림 검사, 세션 연장, 쓴 양, 블로그 정보 같은 것. I/O는 하지 않는다.
- 유스케이스는 `ApiError`를 모른다. 기능마다 오류 열거형(거절, 없음, 버전 충돌, 깨진 데이터, 저장소 오류 `sqlx::Error`)을 돌려주고, 그 기능의 `http.rs`가 상태, `ErrorCode`, 메시지를 정해 `ApiError`로 바꾼다. 오류 코드마다의 HTTP 상태는 `web`에 있고, `crate::error`는 axum도 sqlx도 모른다.
- `store.rs`는 도메인 타입을 돌려준다. 열이 도메인 타입과 같으면 `query_as!`가 도메인 타입을 바로 채우고, 열 타입이 다르면(글의 `post_state`) `store.rs` 안의 비공개 행 타입을 거친다. 행 타입은 `store.rs` 밖으로 나가지 않는다.
- 블로그 ID로 거르는 장치는 ADR 0021에 있다. `BlogId`는 생성자가 없고 `#[sqlx(transparent)]`라서, `store.rs`의 쿼리가 `AS "id: BlogId"`로 돌려줄 때만 생긴다. 쿼리는 `store.rs`에서만 돌리므로 `BlogId`도 `store.rs`에서만 생긴다.

## 저장소 함수의 모양

- 쿼리 하나만 부르는 함수는 `db: impl PgExecutor<'_>`로 받아, `&PgPool`과 트랜잭션(`&mut *tx`)을 둘 다 받는다.
- `impl PgExecutor`는 쿼리 하나에 넘기면 소비된다. 그래서 쿼리 여럿을 부르는 함수(`images/store.rs`의 `set_uses`)는 `&mut PgConnection`으로 받는다.

## 오류 응답

- 오류의 `message`는 개발자가 읽는 짧은 설명이다. 관리 화면은 화면 문구를 `code`로 `apps/studio/src/shared/i18n/ko.ts`의 `error`에서 고른다.
- 핸들러는 axum의 `Json`, `Path`, `Query` 대신 `web`의 같은 이름 추출기를 쓴다. 그래야 읽지 못한 값도 우리 오류 형식으로 답한다.
- `Path`는 읽지 못한 ID(UUID가 아닌 것)를 `not_found`로 답한다. 그런 ID를 가진 것은 없기 때문이다.
- 공개 페이지의 `PageError::Internal`은 `ApiError::internal`을 거쳐 만든다. `ApiError::internal`이 만들 때 원인을 로그에 남기므로, `PageError::Internal`을 직접 만들면 로그가 빠진다.

## 설정 읽기

- 이미 있는 환경 변수가 `.env`보다 먼저다. `.env`는 지금 폴더에서 찾고, 없으면 위 폴더로 올라가며 찾는다.
- dotenvy의 줄 읽기 오류는 줄 번호 없이 그 줄을 값까지 담는다. 비밀번호 줄일 수 있으므로 그대로 내지 않고 위치와 키만 알린다. 줄 번호는 읽은 설정 줄 수로 세므로, 따옴표 안에서 줄을 바꾼 값이 앞에 있으면 어긋난다.

## 관리 화면이 API를 부르는 법

- 관리 화면은 서버 API를 `apps/studio/src/shared/api/client.ts`의 `api()`로만 부른다. 요청·응답 타입은 ts-rs가 만든 `apps/studio/src/shared/api/types/`에서 가져오고 손으로 쓰지 않는다.
- FormData 본문(그림 올리기)에는 Content-Type을 넣지 않는다. 브라우저가 multipart boundary와 함께 넣는다.
- 로그인과 `GET /api/me` 응답은 `ARTISAN_PUBLIC_URL`에서 끝의 빗금을 뺀 `public_url`을 포함한다. 관리 화면의 내 블로그, 현재 발행본 보기, 공유용 링크는 이 주소를 기준으로 만든다. Vite에서 관리 화면을 열어도 공개 글의 주소는 같다.
- 관리 화면은 `/admin/` 아래에서 나온다. 그래서 앱은 API를 `/api/…` 절대 경로로 부른다. 상대 경로로 부르면 `/admin/api/…`가 된다.
- 개발할 때는 Vite 개발 서버의 `http://localhost:5173/admin/`을 연다. Vite가 `/api`와 `/media`를 Rust 서버(`ARTISAN_SERVER`, 기본 `http://127.0.0.1:3000`)로 넘기므로 세션 쿠키가 같은 출처로 오간다. `.env`의 `ARTISAN_LISTEN`을 바꾸면 `ARTISAN_SERVER`도 맞춘다.
