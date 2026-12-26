# 본문

글 본문의 원본은 Tiptap이 내놓는 ProseMirror JSON이다(ADR 0015). 서버는 그것을 IR로 바꿔 공개 페이지에 렌더한다. 블록이 다른 블록을 담는 모양은 [ADR 0035](../adr/0035-blocks-hold-blocks.md)에서 정했다.

## Content 모듈 · 전역 검색 범위 합의

서버의 `posts`와 `reading`이 본문을 다루는 규칙을 공유한다. 호출자가 편집본과 발행본 중 사용할 본문을 고른 뒤 `content::parse(&body)`로 한 번 읽는다. 반환된 문서에서 필요한 결과만 얻는다. 각 화면이 블록의 종류, 중첩 방식, 변환 순서를 알 필요가 없다.

| 호출 지점 | 문서에서 얻는 결과 |
| --- | --- |
| 관리 화면과 블로그의 글 목록 | `summary()`로 첫 번째 비어 있지 않은 문단의 일부와 읽는 시간을 얻는다. 문단이 없으면 요약을 비운다. 목록에서는 HTML이나 코드 강조를 만들지 않는다. |
| 미리보기와 공개 글 상세 | `render(reserved_ids)`로 본문 HTML, 차례, 읽는 시간을 얻는다. 두 화면 모두 같은 제목 규칙을 쓰고 화면에 이미 쓰인 ID와의 충돌을 피한다. |
| 저장과 발행 | `images()`로 본문에서 사용한 그림을 중복 없이 찾는다. 글에 따로 지정한 표지는 글이 관리한다. 그림 사용 기록과 접근 권한은 그림 모듈이 맡는다. |
| 관리 화면의 전역 검색 | `search_text()`로 검색할 본문 텍스트를 얻는다. 검색어를 낱말로 나누고 맞은 곳 둘레를 자르는 일은 `search.rs`의 `SearchWords`가 블로그 검색과 함께 맡는다. 제목과 카테고리 경로를 함께 검색하고 결과를 정렬하는 일은 관리 화면의 `PostList`가 맡는다. |
| 블로그의 글 검색 | 저장할 때 얻은 `search_text()`를 발행하는 순간 발행본 쪽(`published_search_text`)으로 복사해 쓴다. 편집본의 텍스트로 찾으면 발행하지 않은 수정이 검색 결과로 드러난다([글 검색](public-pages.md#글-검색)). |

본문 검색에 문단, 소제목, 목록, 인용, 콜아웃, 표의 셀, 그림 설명과 코드 블록을 포함한다. 예를 들어 코드 예제에만 적어 둔 함수명으로 공부 기록을 다시 찾을 수 있다. 서식이 바뀌어도 한 단어가 갈라지지 않게 하고 서로 다른 블록 사이에는 구분을 둔다. 화면에 표시하지 않는 링크 대상 주소, 그림 파일명과 JSON 속성은 제외한다.

지원하지 않는 노드나 서식은 문서를 읽는 시점에 오류로 돌려준다. 저장과 미리보기에서 같은 본문을 검증한다. [IR의 모양](#ir)은 그대로 두고, 목록과 상세가 각각 직접 호출하던 변환 함수를 문서 내부에서 조합한다.

## IR

- 블록을 담는 블록은 모두 `Parent { text, children }`을 쓴다. 첫 줄 문단 하나와 딸린 블록들이다. 목록 항목, 인용, 콜아웃, 그리고 문단 아래에 블록이 딸린 `Nested`가 그렇다. 표 칸은 문단만 담는다.
- 본문을 끝까지 훑는 코드는 `Block::parents()`로 딸린 블록까지 내려간다(`images`, `texts`, `characters`). 맨 위 블록만 보면 콜아웃 안의 그림이 공개 글에서 보이지 않고, 목록 안의 코드가 검색되지 않는다.
- 요약(`first_paragraph_text`)은 콜아웃, 인용, 목록 안을 보지 않는다. 들여 쓴 문단은 문단이므로 본다.
- IR은 나르기도 같이 쓸 것이다. 그래서 ProseMirror나 HTML의 타입과 문자열을 IR 안에 넣지 않는다.
- 공개 페이지는 요청마다 발행본 JSON을 IR로 바꿔 렌더한다. HTML을 저장해 두지 않는다.

## 글자 수

- 본문의 글자 수는 `content::ir::characters(&blocks)` 한 곳에서 센다. 글쓰기 기록의 쓴 양, 읽는 시간, 블로그 정보의 "다 읽는 데"가 모두 이 함수를 쓴다. 제목은 세지 않으므로 제목이 필요하면 따로 더한다.
- 바이트가 아니라 Unicode 문자(`char`)로 센다. 빈칸과 줄바꿈(코드 블록 안, 줄바꿈 노드)도 한 글자다.
- IR에 든 글자를 딸린 블록까지 모두 센다: 문단, 제목, 목록, 인용, 콜아웃, 코드 블록, 표 칸, 그림 캡션. 링크 주소, 코드 블록의 언어, 목록의 시작 번호처럼 글자가 아닌 값은 세지 않는다.

## ProseMirror JSON 읽기

- 모르는 노드나 마크는 버리지 않고 그 이름을 담은 오류로 낸다. 글을 저장할 때 이 변환을 해 보고 실패하면 `validation`으로 거절하므로, 발행본에서 블록이 소리 없이 빠지지 않는다.
- 내용이 빈 인용과 콜아웃은 받아들인다. 에디터는 만들지 않지만 ADR 0035 전의 서버가 받아 저장했을 수 있고, 하나라도 거절하면 그 글이 든 목록 전체가 열리지 않는다.
- attrs의 모르는 키는 보지 않는다. Tiptap은 링크에 `target`, `rel`, `class`를, 표 칸에 `colwidth`를 담아 보내므로 attrs를 엄격하게 읽으면 멀쩡한 글이 거절된다.
- Tiptap은 읽지 못한 `orderedList`의 `start`를 null로 낸다. 없거나 null이면 1로 본다. `start`는 HTML `<ol start>`처럼 0이나 음수일 수 있어 `i32`다.
- 새 초안의 본문은 빈 문단 하나가 든 문서다. ProseMirror 문서에는 블록이 하나 이상 있어야 하고, Tiptap도 빈 에디터에서 이것을 내놓는다.

## 본문 HTML

- 템플릿은 본문 HTML(`safe_body_html`)을 `|safe`로 그대로 넣는다. 그래서 `content::html`이 모든 글자와 속성 값을 이스케이프하고, 속성 값은 언제나 따옴표로 감싼다.
- 링크는 저장할 때 `is_allowed_link`(http, https, mailto)로 거르지만 렌더러도 다시 거른다. 겹치는 검사지만 `javascript:` 링크가 독자에게 나가지 않게 막는 마지막 자리라 지우지 않는다.
- 본문의 제목 1~3단계는 `<h2>`~`<h4>`로 낸다. `<h1>`은 글 제목이 쓴다.
- `content::html::render(blocks, taken_ids)`는 HTML과 함께 차례(`sections`: 1·2단계 제목의 `id`, 글자, 단계)를 돌려준다. 1·2단계 제목에는 `id`와 그 `id`로 가는 `#` 고리(`a[data-anchor]`)를 단다. `taken_ids`는 페이지에 이미 있는 `id`다. 만드는 규칙은 [public-pages.md](public-pages.md)의 "글 페이지"에 있다.
- 차례와 `id`는 맨 위의 제목에만 준다. 콜아웃이나 목록 안의 제목은 모양만 제목이다. 빈 제목은 어디에 있든 내지 않는다.
- 문단 아래에 딸린 블록은 `<div data-nested><p>첫 줄</p>…</div>`로 낸다. 목록 항목은 딸린 것이 없거나 하위 목록뿐이면 첫 줄을 `<p>`로 감싸지 않는다. 그래서 예전 글의 HTML은 달라지지 않는다.
- 코드 블록은 `<div data-code-block><div data-code-head>…</div><pre><code>…</code></pre></div>`다. 머리에는 언어 이름(`span[data-code-language]`, 언어가 없으면 그냥 `span`에 "code")과 복사 단추(`button.needs-js[data-copy-code]`)가 있다. 코드 글자는 `code_text`가 `code` 안에 쓰며, 언어에 맞춰 토큰마다 `<span class="hl-…">`로 감싼다([code-highlight.md](code-highlight.md)). 글자는 감싸도 이스케이프한 그대로다. 복사 단추는 `textContent`를 복사하므로 그 표시는 복사되지 않는다.
- 글자 서식은 바깥부터 굵게, 기울임, 밑줄, 취소선, 인라인 코드 차례로 감싼다. Tiptap은 링크 안에서 서식이 바뀌면 글자 노드를 나누므로, 렌더러는 주소가 같은 링크 토막을 `<a>` 하나로 묶는다.
- 그림의 `alt`는 비운다. 캡션(`figcaption`)이 그림을 설명하므로 화면 낭독기가 같은 말을 두 번 읽지 않게 한다. 캡션이 없으면 `figcaption`도 없다.
- 그림에는 올릴 때 받은 `width`, `height`를 단다. 그림을 받기 전에 자리를 잡아 글이 밀리지 않게 하려는 것이다. 보이는 크기는 CSS(`max-width: 100%`, `height: auto`)가 정한다. 공개 페이지, 글쓰기 화면, 메모가 모두 같다.
- 본문 블록은 클래스 대신 `data-*` 속성(`aside[data-callout]`, `[data-code-block]`, `[data-code-head]`, `[data-table]`)으로 표시하고, `packages/styles/post-body.css`가 그 선택자로 모양을 정한다([post-body.md](post-body.md)). 콜아웃의 `aside[data-callout]`과 코드 블록의 짜임은 에디터의 HTML과 같다.

## 블록 더하기

글에 블록(노드나 마크) 하나를 켜려면 서버부터 고친다. 서버가 모르는 노드가 든 글은 자동 저장이 `validation`으로 실패한다.

1. 서버: `content/ir.rs`, `content/from_prosemirror.rs`(match 팔), `content/html.rs`, 그 모양 `packages/styles/post-body.css`(글쓰기 화면과 같이 쓴다)
2. 테스트: `apps/server/tests/fixtures/all-blocks.json`, `apps/server/tests/public_pages.rs`의 `ALL_BLOCKS_HTML`
3. 에디터: `apps/studio/src/pages/post-edit/ui/post-extensions.ts`, `/` 메뉴(`slash-command.tsx`의 `BLOCK_CHOICES`), 문구(`ko.postEdit.blocks`), 에디터에만 있는 모양(`editor.css`). 블록 모양은 1의 `post-body.css`가 두 화면에 같이 건다

`e2e/blocks.spec.ts`가 `all-blocks.json`을 에디터로 열어 모양이 그대로인지 본다. 서버는 아는데 에디터가 모르는 노드나 속성이 있으면 그 테스트가 깨진다.

코드 블록의 언어 목록(`CODE_LANGUAGES`, `apps/studio/src/pages/post-edit/config/code-languages.ts`)을 바꾸면 서버의 색칠 표(`content::highlight`)도 고친다. 순서는 [code-highlight.md](code-highlight.md)의 "언어를 더할 때"에 있다. 서버는 목록에 없는 `language`도 글자로 받아 저장하고, 그 코드는 색 없이 낸다.
