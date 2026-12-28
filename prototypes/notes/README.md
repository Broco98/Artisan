# 쪽지 시안

**떠오른 것을 바로 적고, 그것을 글로 키우려면 화면은 무엇을 먼저 보여 줘야 하는가?**

[index.html](index.html)을 브라우저로 연다. 빌드는 필요 없다. 아래쪽 검은 막대에서 안과 데이터를 바꾼다(글자를 치는 중이 아니면 `←` `→`로도 바뀐다). 막대는 시험용이다. 적은 것은 어디에도 저장되지 않는다.

색, 글자, 간격은 실제 화면과 같은 `packages/styles/tokens.css`를 쓴다. 짜임새는 지금 관리 화면을 따르지 않는다.

가와 나를 합친 **라**가 지금 다듬는 안이고, 나머지는 견주려고 남겼다.

| 안 | 주소 | 먼저 보이는 것 | 글로 키우는 방법 | 원래 쪽지 |
| --- | --- | --- | --- | --- |
| **라 · 합친 안** | `?variant=blend` | 접힌 적는 칸과 흐름, 넓으면 달력과 쓰다 만 글 | 이어 적다가 키우거나, 여러 개를 모아 묶는다. 쓰는 동안 옆에 쪽지 목록이 열린다 | 흐름에서 자란 글의 머리말로 남는다 |
| 가 · 흐름 | `?variant=stream` | 적는 칸과, 쪽지와 글이 섞인 날짜순 흐름 | 쪽지 하나를 펼치고 다른 쪽지를 덧붙인다 | 글 아래에 남는다 |
| 나 · 책상 | `?variant=desk` | 쪽지 목록과 작업대 | 여러 쪽지를 골라 순서를 정해 묶고, 쓰면서 끌어다 넣는다 | 목록에서 빠지고 글에 개수가 남는다 |
| 다 · 빈 종이 | `?variant=paper` | 빈 종이 한 장 | 제목을 붙인다 | 쪽지가 그대로 글이 된다 |

## 라에 가져온 것

| 가져온 것 | 본 곳 | 라에서 |
| --- | --- | --- |
| 제목을 묻지 않고, 분류는 본문의 `#태그`로 한다 | [Memos](https://usememos.com/), [flomo](https://help.flomoapp.com/basic/quick-input.html) | 적는 칸에는 태그와 그림만 있다. 태그는 글로 키울 때 본문에서 빠진다 |
| 적은 날이 칠해진 작은 달력 | [Memos 시연 화면](https://demo.usememos.com/explore) | 날짜를 누르면 그날만 보인다 |
| 짧은 말 아래에 긴 글을 상자로 붙인다 | [Threads의 글 첨부](https://about.fb.com/news/2025/09/attach-text-threads-posts-share-longer-perspectives/) | 쪽지에서 자란 글은 그 쪽지 아래 상자로 보인다 |
| 아주 짧은 글은 크게 보인다 | [Facebook](https://techcrunch.com/2016/12/19/facebook-status-background-color/amp/) | 40자까지 크게 보인다. 색 배경은 쓰지 않는다 |
| 보관함을 작업 화면 옆에 두고 끌어 옮긴다 | [Trello Inbox](https://support.atlassian.com/trello/docs/trello-inbox/) | 글을 쓰는 동안 옆에 쪽지 목록이 열린다 |
| 나중에 볼 것을 화면 아래 더미로 쌓는다 | [HEY Set Aside](https://www.hey.com/features/set-aside/) | 모은 쪽지가 아래에 쌓이고, 펼쳐서 순서를 바꾼다 |
| 하던 일 위에 작은 창을 띄워 적는다 | [Things](https://culturedcode.com/things/support/articles/2249437/), [Apple 빠른 메모](https://support.apple.com/guide/notes/create-a-quick-note-apdf028f7034/mac) | `⌥ N`. 흐름에서는 `N`으로 적는 칸을 연다 |

가져오지 않은 것은 좋아요 수, 피드 추천, 24시간 뒤 사라지는 글이다. 혼자 쓰는 곳이라 쓸모가 없다.

## 아직 정하지 않은 것

- 쪽지를 "SNS처럼" 보일지 "차분하게" 보일지(막대에서 바꾼다).
- 글이 된 뒤 원래 쪽지를 따로 남길지. 가, 나, 라는 남기고, 다는 남기지 않는다.
- "쪽지"를 용어로 쓸지. 정하면 `GLOSSARY.md`의 영감 카드와 함께 고친다.

## 시안의 한계

- 글쓰기는 글자만 된다. 제목, 목록 같은 블록과 그림은 없다.
- 내 블로그, 설정, 카테고리 편집, 휴지통 화면은 없다. 누르면 시안에 없다고 알린다.
- 화면을 새로 열면 처음 데이터로 돌아간다.
