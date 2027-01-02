# 글쓰기와 블로그의 모듈 설계

[첫 버전의 범위](../adr/0029-start-with-writing-and-publishing.md)와 [유저 스토리](../user-stories.md)를 구현한 모듈과 파일의 경계다. 모듈은 호출자가 맡길 수 있는 일을 기준으로 나눈다. 파일과 폴더는 Studio의 FSD 규칙과 서버의 기능별 구조를 따른다.

## 8개 모듈이 맡는 일

| 모듈 | 호출자가 전달하는 것 | 모듈이 책임지는 결과 |
| --- | --- | --- |
| Studio · [PostList](posts.md) | 범위, 검색어, 정렬, 페이지 | 편집본 기준 글 요약과 다음 묶음. 전체 목록과 전역 검색의 조회 조건은 독립적이다. |
| Studio · [PostEditing](posts.md) | 글 ID, 수정 내용, 발행·비공개·삭제 의사 | 현재 글과 저장 상태. 버전 충돌, 발행 전 저장, 실패 후 복구까지 맡는다. |
| Studio · [Category](posts.md) | 카테고리 ID와 이름 또는 이동할 부모와 위치 | 두 단계 트리, 경로, 글 수, 이동·삭제 결과. 주소에 쓰는 번호는 유지한다. |
| Studio · [SeeAsReader](posts.md) | 블로그의 홈을 볼지 지금 글을 볼지, 그 글의 주소 또는 저장 전 내용으로 그린 페이지 | 작업실 위에 덧씌운 실제 블로그 페이지. 열고 닫기, 안에서 옮겨 다니기, 닫은 뒤 쓰던 자리 되돌리기를 맡는다. |
| Blog · [PostList](public-pages.md) | 블로그, 전체 또는 카테고리 번호, 정렬, 페이지 | 공개 경로와 글 수, 마지막 발행본 요약. 홈과 전체 글이 같은 조회를 쓴다. |
| Blog · [PostDetail](public-pages.md) | 블로그와 글 번호 | 발행본, 차례, 같은 카테고리의 다른 글, 전체 발행일 기준 이전·다음 글 또는 404 |
| [Content](content.md) | 한 버전의 본문 JSON, 또는 올린 Markdown | 검증한 문서에서 요약, 검색 텍스트, 그림 참조, HTML과 차례, Markdown을 필요한 만큼 얻는다. Markdown은 지금 본문에 겹쳐 저장할 본문 JSON으로 바꾼다. |
| [Image](images.md) | 업로드할 파일, 버전별 파일 참조 또는 열람 요청 | 그림 보관, 사용 기록, 공개 여부에 따른 열람과 정리 |

## Studio의 파일과 의존 방향

[라우터](../../apps/studio/src/app/router.tsx)는 로그인한 주인을 전체 글로 보낸다. 홈(`/admin/home`)에서는 프로필을 고친다. 기존 `/admin/`과 `/admin/categories`도 `/admin/posts`로 연결한다. 목록과 편집은 각각 주소가 있는 독립 페이지다. 카테고리는 두 페이지에서 같은 사이드바로 관리한다. 이전 영감 카드 주소와 데이터는 보존하고 기본 탐색에서는 제외했다. 메모리(`/admin/memory`)는 글과 따로인 목록과 화면이고 [memory.md](memory.md)에 적었다.

```text
apps/studio/src/
├── app/
│   ├── router.tsx
│   ├── layout/
│   │   ├── owner-layout.tsx
│   │   ├── sidebar.tsx
│   │   ├── rail.tsx
│   │   ├── account-menu.tsx
│   │   ├── not-found.tsx
│   │   └── post-search.tsx
│   └── styles/
│       ├── theme.css
│       └── frame.css
├── widgets/studio-bar/ui/studio-bar.tsx
├── pages/
│   ├── home/
│   │   ├── api/blog.ts
│   │   ├── model/
│   │   │   ├── links.ts
│   │   │   └── use-profile-edit.ts
│   │   └── ui/
│   │       ├── home-page.tsx
│   │       ├── profile-window.tsx
│   │       └── automatic-parts.tsx
│   ├── posts/
│   │   ├── model/
│   │   │   ├── use-picking.ts
│   │   │   └── use-decide.ts
│   │   └── ui/
│   │       ├── posts-page.tsx
│   │       ├── category-chips.tsx
│   │       └── picked-bar.tsx
│   ├── trash/
│   │   ├── api/trash.ts
│   │   └── ui/
│   │       ├── trash-page.tsx
│   │       └── trash-row.tsx
│   └── post-edit/
│       ├── model/
│       │   ├── use-post-editing.ts
│       │   ├── use-reader-sight.ts
│       │   └── use-spoken.ts
│       └── ui/
│           ├── post-edit-page.tsx
│           ├── post-editor.tsx
│           ├── status-sentence.tsx
│           ├── toolbar.tsx
│           ├── blocks.ts
│           ├── slash-command.tsx
│           ├── category-select.tsx
│           ├── cover-picker.tsx
│           ├── contents.tsx
│           ├── publish-window.tsx
│           └── reader-choice.tsx
├── features/
│   ├── manage-categories/
│   │   ├── model/
│   │   │   ├── tree.ts
│   │   │   ├── use-categories.ts
│   │   │   └── use-category-edits.ts
│   │   ├── lib/drag-category.ts
│   │   └── ui/
│   │       ├── category-tree.tsx
│   │       ├── category-posts.tsx
│   │       └── category-window.tsx
│   ├── see-as-reader/
│   │   ├── model/
│   │   │   ├── reader.ts
│   │   │   └── use-reading.ts
│   │   ├── lib/
│   │   │   ├── load-problem.ts
│   │   │   ├── reader-key.ts
│   │   │   └── watch-blog-page.ts
│   │   └── ui/
│   │       ├── reader-bar.tsx
│   │       ├── reader-button.tsx
│   │       ├── reader-view.tsx
│   │       └── reader-words.tsx
│   ├── new-post/ui/new-post.tsx
│   ├── undo-trash/model/use-trash-notice.ts
│   ├── autosave/
│   └── image-upload/model/image-uploads.ts
├── entities/
│   ├── post/
│   │   ├── api/posts.ts
│   │   └── ui/
│   │       ├── post-access.tsx
│   │       └── post-mark.tsx
│   └── category/api/categories.ts
└── shared/
    ├── api/types/
    ├── lib/theme.ts
    └── ui/
        ├── studio-dialog.tsx
        ├── ask-dialog.tsx
        ├── notice.tsx
        └── top-bar.tsx
```

위 트리는 글쓰기 흐름에 관련된 파일을 추린 것이다. [FSD 규칙](../adr/0025-studio-follows-fsd-pages-first.md)에 따라 다른 슬라이스는 공개 진입점인 `index.ts`를 통해 사용한다.

| 호출하는 곳 | 사용하는 모듈과 이유 |
| --- | --- |
| [OwnerLayout](../../apps/studio/src/app/layout/owner-layout.tsx) | 사이드바에 `manage-categories`와 `new-post`를 배치한다. 로그인한 모든 화면에서 `⌘ K`나 `Ctrl K`로 검색 창을 연다. 사이드바를 여는 단추는 화면마다 두는 위쪽 막대(`shared/ui/top-bar.tsx`)가 `StudioFrameContext`로 받아 그린다. 본문 위에 떠 있지 않으므로 제목이나 링크를 가리지 않는다. |
| [PostsPage](../../apps/studio/src/pages/posts/ui/posts-page.tsx)와 [PostSearch](../../apps/studio/src/app/layout/post-search.tsx) | `entities/post`의 `postsQuery`로 같은 `GET /api/posts`를 사용한다. 목록은 주소의 범위와 정렬을 유지하고 검색 창은 별도의 검색어로 전체 글을 조회한다. |
| [CategoryTree](../../apps/studio/src/features/manage-categories/ui/category-tree.tsx)와 [CategoryWindow](../../apps/studio/src/features/manage-categories/ui/category-window.tsx) | `useCategories`가 생성·변경·삭제 및 이동 후 트리와 목록을 갱신하고, `useCategoryEdits`가 알림과 되돌리기를 더한다. 글의 카테고리를 고르며 새로 만드는 동작도 이 모듈을 쓴다. 경로 표시는 목록, 전역 검색, 편집기가 `entities/category`의 `categoryPath`를 함께 쓴다. 두 엔티티는 서로를 가져오지 않는다. |
| [PostEditPage](../../apps/studio/src/pages/post-edit/ui/post-edit-page.tsx) | [usePostEditing](../../apps/studio/src/pages/post-edit/model/use-post-editing.ts)이 자동 저장, 버전 충돌, 이동 전 저장, 발행과 비공개 전환을 관리한다. `useReaderSight`가 그 편집 세션의 지금 내용으로 독자 화면을 정한다. |
| [CoverPicker](../../apps/studio/src/pages/post-edit/ui/cover-picker.tsx) | 본문 그림을 참조하거나 `GET /api/posts/covers`에서 받은 기본 표지를 선택한다. 새 파일은 본문과 같은 `image-upload`의 `uploadImage`로 보낸다. |
| [PostEditPage](../../apps/studio/src/pages/post-edit/ui/post-edit-page.tsx), [PostsPage](../../apps/studio/src/pages/posts/ui/posts-page.tsx), [TrashPage](../../apps/studio/src/pages/trash/ui/trash-page.tsx) | `undo-trash`의 `useTrashNotice`가 지우거나 꺼낸 뒤의 알림과 되돌리기, 휴지통·글 목록·카테고리 갱신을 맡는다. 알림을 누를 때는 지운 화면을 이미 떠난 뒤라 화면의 뮤테이션에 기대지 않는다. |

모르는 주소는 `ownerRoute` 아래의 `$` 길이 받아 사이드바 안에서 전체 글로 나갈 길을 보인다([not-found.tsx](../../apps/studio/src/app/layout/not-found.tsx)). 라우터의 `notFoundComponent`에 맡기면 주소가 없는 `ownerRoute`가 맞지 않아 사이드바 없이 그려진다.

알림은 [notice.tsx](../../apps/studio/src/shared/ui/notice.tsx)의 `useNotice`로 띄운다. 창이 열려 있으면 창 밖은 누를 수 없으므로, 되돌리기가 필요한 창은 `NoticePlace`를 두어 알림을 창 안으로 옮긴다. 되돌릴 수 없는 일은 [ask-dialog.tsx](../../apps/studio/src/shared/ui/ask-dialog.tsx)로 묻는다. 여는 단추를 Radix에 알려 주지 않는 창이라 닫힐 때 초점이 사라지므로, 열 때의 초점을 기억했다가 돌려준다. 브라우저의 `confirm`은 쓰지 않는다.

관리 화면의 홈에서 저절로 채워지는 부분은 [public-pages.md](public-pages.md#관리-화면의-홈)에 있다.

관리 화면은 블로그와 같은 색, 글자, 간격(`packages/styles/tokens.css`)을 쓴다. [theme.css](../../apps/studio/src/app/styles/theme.css)가 shadcn 변수(`--primary`, `--border` 등)를 이 토큰에 잇는다. 새 색이 필요하면 토큰을 먼저 본다. 목록에서 하나를 고를 때는 브라우저의 `<select>` 대신 [Picker](../../apps/studio/src/shared/ui/picker.tsx)를 쓴다. `<select>`가 펼친 목록은 운영체제가 그려서 화면의 색, 글자, 간격을 따르지 않는다. 선택지가 여덟 개를 넘으면 검색 칸이 나온다. 스크롤되는 상자에는 `scroller` 클래스를 붙인다. 안쪽 여백을 스크롤되는 쪽에 두고 더 있는 쪽 끝을 흐리게 한다. 사이드바가 없는 로그인과 비밀번호 화면은 `shared/ui/entry-page.tsx`의 틀을 같이 쓴다.

- Tailwind 유틸리티는 레이어 안에 있어서 레이어 없는 CSS에 늘 진다. 그래서 `frame.css`와 화면별 CSS는 클래스만 고르고, `button`처럼 요소를 고르는 규칙은 `@layer base`에만 둔다.
- 테마는 블로그와 같은 `localStorage`의 `artisan-theme`를 쓴다. 두 화면의 출처가 같아서 한쪽에서 바꾸면 다른 쪽도 따른다. `index.html`의 스크립트가 첫 그림 전에 정하고, `shared/lib/theme.ts`가 이어받는다.
- 본문 칸(`.main`)에는 `container-type`이 있어 그 안의 `position: fixed`가 화면이 아니라 칸을 기준으로 놓인다. 화면에 붙일 것은 `body`로 내보낸다(portal).

## 서버와 공개 블로그

[서버 구조 테스트](../../apps/server/tests/architecture.rs)가 허용하는 주요 의존이다. 화살표는 호출하는 쪽에서 제공하는 쪽을 향한다.

```mermaid
flowchart LR
    reading --> posts
    reading --> categories
    reading --> content
    reading --> blog
    reading --> writing_records
    categories --> posts
    posts --> blog
    posts --> content
    posts --> images
    posts --> writing_records
    writing_records --> content
```

[기능별 파일 규칙](../adr/0026-server-folders-by-feature-with-clean-layers.md)에 따라 판단은 `domain.rs`, 처리 순서와 트랜잭션은 `usecases.rs`, SQL은 `store.rs`, 요청과 응답은 `http.rs`에 둔다.

| 실제 파일 | 책임 |
| --- | --- |
| [posts/usecases.rs](../../apps/server/src/posts/usecases.rs) | 주인의 글 조회·검색·저장·발행과 비공개 전환, 휴지통에 넣기, 꺼내기, 비우기를 처리한다. 원본으로 저장하는 길과 Markdown으로 저장하는 길이 `save` 하나를 같이 쓴다. |
| [categories/usecases.rs](../../apps/server/src/categories/usecases.rs) | 두 단계 트리를 관리한다. `PATCH /api/categories/{id}/move`로 부모와 순서를 한 번에 바꾼다. 삭제할 때는 `posts::release_category`를 호출한다. |
| [reading/usecases.rs](../../apps/server/src/reading/usecases.rs) | `/`와 `/posts`는 `all_posts`, 카테고리별 목록은 `category_posts`로 발행본을 읽는다. `post_detail`이 글과 공개 트리, 이어 읽을 글을 모은다. `feed_posts`와 `last_publications`는 RSS 피드와 사이트맵에 쓸 공개 글을 읽는다. 주인 전용 `draft_as_published`는 저장하지 않은 내용으로 같은 결과를 만든다. |
| [templates](../../apps/server/templates) | `home.html`과 `all_posts.html`은 `post_list.html`을 공유한다. `post.html`은 상세 페이지다. |
| [blog/usecases.rs](../../apps/server/src/blog/usecases.rs) | 주인이 고친 프로필을 검사하고 저장한다(`GET`·`PUT /api/blog`). 프로필 사진이 이 블로그에 올린 그림인지 확인하고 사용 기록을 남기려고 `images`를 부른다. |
| [content/document.rs](../../apps/server/src/content/document.rs) | `parse`가 만든 문서에서 요약, 검색 텍스트, 그림 목록, HTML과 차례, Markdown을 얻는다. |
| [content/markdown_body.rs](../../apps/server/src/content/markdown_body.rs) | `read_markdown`이 읽은 본문에 그림의 크기를 채우고, 지금 본문에서 바뀐 맨 위 블록만 새로 만든다. |
| [images/usecases.rs](../../apps/server/src/images/usecases.rs) | 업로드 파일의 소속, 버전별 사용 기록과 공개 열람을 관리한다. 기본 표지 네 장은 [static/covers](../../apps/server/static/covers)에 둔다. |

### 순환을 피하는 세 지점

1. **관리용 카테고리 검색**은 `categories → posts` 방향을 지킨다. `posts/store.rs`에서 같은 블로그의 카테고리와 부모 행을 조인해 경로를 검색한다. 카테고리 변경 직후에도 새 이름으로 검색할 수 있고 `posts → categories` 호출이 생기지 않는다. 관리용 글 수는 편집본으로, 독자용 글 수는 `reading`에서 공개 발행본으로 집계한다.
2. **주인이 보는 독자 화면의 글**은 `reading`이 주인 전용 라우트(`reading::owner_router`)로 맡는다. 공개 글 페이지를 그리는 것이 `reading`이고 `posts`는 `reading`을 부를 수 없기 때문이다. 관리 화면이 보낸 내용을 발행본 모양으로 바꿔 공개 글과 같은 `post_page`에 넘긴다. 공개 조회(`published_by_number`)는 그대로 발행본만 읽으므로 편집본이 공개 주소로 나갈 길이 없다.
3. **그림 열람**을 위해 `content`와 `images`는 [ImageFile과 ImageSize](../../apps/server/src/image_file.rs) 값만 공유한다. `posts`가 두 모듈의 결과를 조합한다. Markdown에 적힌 그림의 크기도 `posts`가 `images::sizes`에서 받아 `content`에 넘긴다. `images`는 공개 발행본과 프로필의 사용 기록을 자체 쿼리로 확인한다. Rust 의존 검사에는 SQL의 테이블 참조가 포함되지 않는다.

## 기존 데이터와 검증

[마이그레이션](../../apps/server/migrations/20261218120000_writing.sql)은 기존 카테고리 번호순으로 표시 순서를 초기화하고 글의 본문 검색 텍스트를 채운다. 편집본과 발행본 각각에서 첫 본문 그림을 기존 글의 표지로 옮긴다. 독자 검색에 쓰는 발행본의 검색 텍스트는 [다음 마이그레이션](../../apps/server/migrations/20261225200000_published_search_text.sql)이 채운다. 이후 표지는 본문과 독립적으로 선택하며 표지만 바꾼 경우도 변경으로 센다.

[서버 테스트](../../apps/server/tests)에서 조회 범위, 발행 조건, 표지 공개 여부와 이동 규칙을 확인한다. [Studio 통합 시나리오](../../apps/studio/e2e/artisan.spec.ts)는 사이드바에서 하위 카테고리를 만들고 글을 작성해 독자 화면 확인, 발행, 재편집, 검색을 거치는 흐름을 다룬다. [검사 안내](../agents/checks.md)에 따라 `scripts/check.sh`로 실행한다.
