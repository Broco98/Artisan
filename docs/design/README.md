# 설계 메모

[ADR 0028](../adr/0028-keep-design-context-in-docs.md)에 따라 설계 이유와 구현할 때 주의할 점은 이 폴더에서 관리한다. 기능을 고치기 전에 해당 문서를 읽고, 이유가 바뀌면 코드와 함께 갱신한다. 코드와 설정 파일에는 [주석 금지 규칙](../agents/checks.md#주석-금지)이 적용된다.

| 남길 내용 | 기록할 곳 |
| --- | --- |
| 코드가 하는 일과 경계 조건 | 함수와 타입 이름, 동작을 검증하는 테스트 |
| 특정 기능의 설계 이유, 제약, 함정 | 아래 영역별 문서 |
| 여러 영역에서 지킬 결정과 검토한 대안 | [아키텍처 결정 기록](../adr/) |
| 제품 방향과 도메인 용어 | [제품 철학](../product.md), [용어집](../../GLOSSARY.md) |
| 코드나 결정의 근거가 되는 조사 | [조사 문서](../research/) |
| 사업 방향, 경쟁 제품 조사, 에이전트의 작업 기록 | 저장소에 두지 않고 주인의 메모리에 둔다([ADR 0045](../adr/0045-repo-keeps-what-code-and-decisions-lean-on.md)) |

## 영역별 문서

- [modules.md](modules.md): 의존 규칙을 지키는 검사, 서버에서 순환을 피하는 세 지점, 관리 화면에서 함께 쓰는 것(알림, 묻는 창, 고르는 목록, 색, 테마)
- [development.md](development.md) — 로컬 실행, 서버 설정, DB와 빌드 설정, 생성물 관리
- [api.md](api.md): 서버의 계층, 오류 응답, 추출기, 설정 읽기, 관리 화면이 API를 부르는 법
- [content.md](content.md): 본문(ProseMirror JSON, IR, 본문 HTML), 블록 더하기
- [post-body.md](post-body.md): 공개 글 페이지와 글쓰기 화면이 같이 쓰는 본문 모양
- [code-highlight.md](code-highlight.md): 코드 블록 색칠(서버의 syntect, 글쓰기 화면의 lowlight, 같은 색 변수)
- [public-pages.md](public-pages.md): 공개 페이지, 그 틀(사이드바, 위쪽 막대), 글 목록, 글 페이지, 링크 미리보기 정보, RSS 피드, 사이트맵, CSS, 자바스크립트, 글꼴
- [posts.md](posts.md): 글 번호, 카테고리, 고친 내용, 발행, 휴지통
- [autosave-and-conflicts.md](autosave-and-conflicts.md): 자동 저장, `version`, 버전 충돌
- [memory.md](memory.md): 메모리의 저장 자리(서랍), 경로 규칙, 부분 고치기, 본문 찾기, 서식 입혀 보이기, 글자 그대로 고치기
- [cards.md](cards.md): 영감 카드, 메모, 태그, 카드 목록
- [editor.md](editor.md): 글쓰기 화면과 메모의 Tiptap 에디터
- [images.md](images.md): 그림 올리기, 보관, 사용 기록, 정리, 열기
- [link-previews.md](link-previews.md): 링크 미리보기
- [login-and-sessions.md](login-and-sessions.md): 비밀번호, 세션, 로그인 시도 제한, CSRF
- [testing.md](testing.md): 서버 테스트 도구와 E2E
- [deploy.md](deploy.md): 서버 이미지, 배포용 compose, 믿는 프록시, 백업과 복원, 이미지 올리기
- [server.md](server.md): 운영 서버의 SSH, 방화벽, 업데이트, swap, Docker 설정과 Ansible
