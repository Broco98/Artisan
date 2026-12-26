---
status: accepted
---

# 블록 손잡이와 블록 선택은 Tiptap 확장 대신 직접 만든다

[ADR 0015](0015-tiptap-editor-and-prosemirror-json.md)에서 블록 끌기는 `@tiptap/extension-drag-handle-react`로 조립하기로 했다. 쓰다 보니 손잡이를 누르려고 마우스를 옮기면 손잡이가 사라졌고, 글쓰기 화면을 Notion처럼 다루고 싶다는 목표에 맞지 않았다.

## 결정

- 블록 옆의 `+`와 손잡이, 블록 메뉴, 끌어 옮기기, 블록 선택을 `apps/studio/src/pages/post-edit/lib`에 직접 만든다. 동작의 기준은 Notion이다.
- 문서의 모양은 바꾸지 않는다. 선택과 옮기기는 화면의 일이고, 저장하는 JSON과 서버의 IR은 그대로다. 블록 안에 블록을 넣으려고 모양을 넓힌 일은 [ADR 0035](0035-blocks-hold-blocks.md)에 따로 적었다.
- `@tiptap/extension-drag-handle`, `extension-drag-handle-react`, `extension-node-range`와 이들 때문에 설치하던 협업 편집 패키지(`extension-collaboration`, `y-tiptap`, `yjs`)를 뺀다.
- 에디터는 그대로 Tiptap이다. ADR 0015의 나머지 결정은 바뀌지 않는다.

## 검토한 대안

- **Tiptap 손잡이의 빈틈만 없애기.** 사라지는 문제는 줄지만 글 영역 밖에서는 여전히 숨는다. 끌기는 브라우저의 끌어 놓기라서 놓일 자리와 휴대폰에서의 동작을 정할 수 없다.
- **`extension-node-range`로 여러 블록 고르기.** 형제 블록만 고를 수 있어서, 목록 가운데에서 그 아래 문단까지 고르면 목록 전체가 선택된다.
- **BlockNote 같은 완성된 블록 에디터로 바꾸기.** 문서 모양이 달라서 서버의 변환과 이미 쓴 글을 모두 옮겨야 한다.

## 결과

- 마우스와 손가락이 같은 코드로 끈다. 휴대폰에서도 놓일 자리의 선이 보인다.
- 목록이나 블록의 스키마를 바꾸면 `change-blocks.ts`의 변환도 같이 고쳐야 한다. `apps/studio/e2e/block-ux.spec.ts`가 동작을 지킨다.
