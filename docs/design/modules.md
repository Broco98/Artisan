# 모듈의 경계

모듈은 호출자가 맡길 수 있는 일을 기준으로 나눈다. 모듈마다의 까닭과 함정은 [영역별 문서](README.md#영역별-문서)에 있고, 여기에는 여러 모듈에 걸친 것만 적는다.

의존 규칙의 원본은 검사다. 서버의 기능 사이 화살표는 [구조 테스트](../../apps/server/tests/architecture.rs)의 `FEATURES`가, 관리 화면의 레이어와 공개 진입점은 Steiger([steiger.config.ts](../../apps/studio/steiger.config.ts))와 oxlint의 `import/no-cycle`이 지킨다. 그렇게 정한 까닭은 ADR [0025](../adr/0025-studio-follows-fsd-pages-first.md), [0026](../adr/0026-server-folders-by-feature-with-clean-layers.md), [0027](../adr/0027-feature-dependencies-flow-one-way.md)에 있다.

ADR 0027 뒤에 더한 화살표는 `blog → images`다. 프로필 사진이 이 블로그에 올린 그림인지 확인하고 사용 기록을 남기려고 부른다.

## 서버에서 순환을 피하는 세 지점

1. **관리용 카테고리 검색**은 `categories → posts` 방향을 지킨다. `posts/store.rs`에서 같은 블로그의 카테고리와 부모 행을 조인해 경로를 검색한다. 카테고리 변경 직후에도 새 이름으로 검색할 수 있고 `posts → categories` 호출이 생기지 않는다. 관리용 글 수는 편집본으로, 독자용 글 수는 `reading`에서 공개 발행본으로 집계한다.
2. **주인이 보는 독자 화면의 글**은 `reading`이 주인 전용 라우트(`reading::owner_router`)로 맡는다. 공개 글 페이지를 그리는 것이 `reading`이고 `posts`는 `reading`을 부를 수 없기 때문이다. 관리 화면이 보낸 내용을 발행본 모양으로 바꿔 공개 글과 같은 `post_page`에 넘긴다. 공개 조회(`published_by_number`)는 그대로 발행본만 읽으므로 편집본이 공개 주소로 나갈 길이 없다.
3. **그림 열람**을 위해 `content`와 `images`는 [ImageFile과 ImageSize](../../apps/server/src/image_file.rs) 값만 공유한다. `posts`가 두 모듈의 결과를 조합한다. Markdown에 적힌 그림의 크기도 `posts`가 `images::sizes`에서 받아 `content`에 넘긴다. `images`는 공개 발행본과 프로필의 사용 기록을 자체 쿼리로 확인한다. Rust 의존 검사에는 SQL의 테이블 참조가 포함되지 않는다.

## 관리 화면에서 함께 쓰는 것

- 사이드바를 여는 단추는 화면마다 두는 위쪽 막대(`shared/ui/top-bar.tsx`)가 `StudioFrameContext`로 받아 그린다. 본문 위에 떠 있지 않으므로 제목이나 링크를 가리지 않는다.
- 지우거나 꺼낸 뒤의 되돌리기(`undo-trash`의 `useTrashNotice`)는 화면의 뮤테이션에 기대지 않는다. 알림을 누를 때는 지운 화면을 이미 떠난 뒤다.
- 모르는 주소는 `ownerRoute` 아래의 `$` 길이 받아 사이드바 안에서 전체 글로 나갈 길을 보인다([not-found.tsx](../../apps/studio/src/app/layout/not-found.tsx)). 라우터의 `notFoundComponent`에 맡기면 주소가 없는 `ownerRoute`가 맞지 않아 사이드바 없이 그려진다.
- 알림은 [notice.tsx](../../apps/studio/src/shared/ui/notice.tsx)의 `useNotice`로 띄운다. 창이 열려 있으면 창 밖은 누를 수 없으므로, 되돌리기가 필요한 창은 `NoticePlace`를 두어 알림을 창 안으로 옮긴다. 되돌릴 수 없는 일은 [ask-dialog.tsx](../../apps/studio/src/shared/ui/ask-dialog.tsx)로 묻는다. 여는 단추를 Radix에 알려 주지 않는 창이라 닫힐 때 초점이 사라지므로, 열 때의 초점을 기억했다가 돌려준다. 브라우저의 `confirm`은 쓰지 않는다.
- 관리 화면은 블로그와 같은 색, 글자, 간격(`packages/styles/tokens.css`)을 쓴다. [theme.css](../../apps/studio/src/app/styles/theme.css)가 shadcn 변수(`--primary`, `--border` 등)를 이 토큰에 잇는다. 새 색이 필요하면 토큰을 먼저 본다. 목록에서 하나를 고를 때는 브라우저의 `<select>` 대신 [Picker](../../apps/studio/src/shared/ui/picker.tsx)를 쓴다. `<select>`가 펼친 목록은 운영체제가 그려서 화면의 색, 글자, 간격을 따르지 않는다. 스크롤되는 상자에는 `scroller` 클래스를 붙인다. 안쪽 여백을 스크롤되는 쪽에 두고 더 있는 쪽 끝을 흐리게 한다. 사이드바가 없는 로그인과 비밀번호 화면은 `shared/ui/entry-page.tsx`의 틀을 같이 쓴다.
- Tailwind 유틸리티는 레이어 안에 있어서 레이어 없는 CSS에 늘 진다. 그래서 `frame.css`와 화면별 CSS는 클래스만 고르고, `button`처럼 요소를 고르는 규칙은 `@layer base`에만 둔다.
- 테마는 블로그와 같은 `localStorage`의 `artisan-theme`를 쓴다. 두 화면의 출처가 같아서 한쪽에서 바꾸면 다른 쪽도 따른다. `index.html`의 스크립트가 첫 그림 전에 정하고, `shared/lib/theme.ts`가 이어받는다.
- 본문 칸(`.main`)에는 `container-type`이 있어 그 안의 `position: fixed`가 화면이 아니라 칸을 기준으로 놓인다. 화면에 붙일 것은 `body`로 내보낸다(portal).

관리 화면의 홈에서 저절로 채워지는 부분은 [public-pages.md](public-pages.md#관리-화면의-홈)에 있다.
