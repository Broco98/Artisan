---
status: accepted
---

# 관리 화면은 FSD를 따르고, 코드는 페이지 안에서 시작한다

> 관리 화면의 첫 화면이던 `pages/menu`는 2026-12-21에 없앴다(b71abd0). 지금 관리 화면을 열면 글 목록(`pages/posts`)이 나온다. 첫 화면은 [ADR 0046](0046-workroom-and-blog-are-separate-places.md)에서 작업실 홈으로 정했다.

관리 화면(`apps/studio/src`)은 Feature-Sliced Design(FSD) v2.1을 따른다. 레이어는 `app`, `pages`, `features`, `entities`, `shared`를 쓴다. `widgets`는 여러 페이지가 같이 쓰는 큰 화면 조각이 생기면 더한다. 코드는 먼저 그것을 쓰는 페이지 안에 두고, 두 페이지 이상이 같이 쓰게 되면 아래 레이어로 내린다. FSD v2.1이 권하는 "pages first"다. 슬라이스 이름은 GLOSSARY의 낱말을 따른다(post, card, category, owner).

- 슬라이스는 아래 레이어만 import한다. 같은 레이어의 슬라이스끼리는 import하지 않는다.
- 슬라이스는 `index.ts`로만 밖에 연다.
- 세그먼트는 쓰임새로 이름 짓는다(`ui`, `api`, `model`, `lib`, `config`). `components`, `hooks`처럼 종류로 짓지 않는다.
- ts-rs가 만든 타입은 `shared/api/types`에 둔다.

이 규칙은 FSD의 린터 Steiger(`@feature-sliced/steiger-plugin`)로 검사한다. 파일 사이 import 순환은 oxlint `import/no-cycle`이 막는다(ADR 0027).

## Considered Options

- 지금처럼 종류로 나누기(`components/`, `hooks/`, `routes/`, `editor/`, `api/`): 자동 저장과 충돌 처리라는 한 동작이 `components/`와 `hooks/`에 흩어진다. 무엇을 어디까지 같이 써도 되는지 규칙이 없어서, 페이지가 다른 페이지를 import했다(`routes/cards.tsx`가 `routes/card-edit`의 `NEW_CARD`를 가져온다).
- FSD 레이어를 처음부터 모두 쓰기: features, widgets, entities의 경계를 미리 정하느라 고민만 는다. 쓰는 곳이 둘이 될 때 내려도 늦지 않다.

## Consequences

- 처음 모양: 글 편집과 카드 편집이 같이 쓰는 자동 저장(`use-autosave`, `edit-page`, `conflict-dialog`)은 `features/autosave`로, 그림 올리기(`image-upload`, `shrink-image`, 그림 오류 문구)는 `features/image-upload`로 간다. 요청 함수는 `entities/post`, `card`, `category`, `owner`로 간다. 한 페이지만 쓰는 코드(`PostEditor`, `MemoEditor`와 그 확장, `tag-input`, `category-select`)는 그 페이지 안으로 간다.
- 지금 코드가 규칙을 어기는 두 곳은 옮길 때 고친다. `NEW_CARD`는 `entities/card`로 가고, 그림 오류 문구(`imageErrorMessage`)는 `features/image-upload`로 간다. 그림 오류 문구가 `shared`에 남으면 `shared`가 `features`를 import하게 된다.
- Steiger를 넣기 전에 일부러 어긴 코드로 확인했다. 같은 레이어 슬라이스 import(`@/` 별칭과 상대 경로 둘 다), 위 레이어 import, `index.ts`를 건너뛴 import, `utils` 세그먼트가 모두 0이 아닌 코드로 끝났다. `@/` 별칭은 `tsconfig.json`의 `paths`로 따라간다. Steiger는 관리 화면의 `lint` 스크립트에서 `--fail-on-warnings`로 돈다.
- 관리 화면 첫 화면은 `pages/menu`다. 블로그 이름과 영감 카드, 글, 카테고리, 설정으로 가는 길을 보여 주는 화면이라 그렇게 부른다. GLOSSARY에 맞는 낱말이 생기면 바꾼다.
- 처음 모양에 없던 자리: 두 에디터가 같이 쓰는 `fitsExtensions`는 `shared/lib`에, 그림 올리기 요청은 `features/image-upload/api`에, 링크 미리보기 요청은 그것만 쓰는 `pages/card-edit/api`에 둔다. `shared/api`는 ts-rs 타입을 `index.ts`로 다시 내보낸다. Steiger가 `shared/api/types/…`를 바로 가져오는 것을 막기 때문이다.
