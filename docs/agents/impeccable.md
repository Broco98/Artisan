# impeccable

`.claude/skills/impeccable/`는 화면을 만들고 고칠 때 쓰는 Claude Code 스킬이다. [pbakaus/impeccable](https://github.com/pbakaus/impeccable)의 배포본을 고치지 않고 그대로 넣었다.

| | |
| --- | --- |
| 버전 | 스킬 4.13.24 (태그 `skill-v4.13.24`, 커밋 `3218a373c398ad857585bed1bf3c3ea86576fbc1`), 엔진 0.1.59 |
| 원본 위치 | 그 커밋의 `.claude/skills/impeccable/`, 루트의 `LICENSE`와 `NOTICE.md` |
| 라이선스 | Apache License 2.0. `LICENSE`와 `NOTICE.md`를 스킬 폴더에 함께 둔다 |

## 언제 쓰나

관리 화면이나 공개 페이지를 새로 그리거나, 고치거나, 리뷰할 때 쓴다. `/impeccable <명령> <대상>`으로 부르고, 화면 하나나 컴포넌트 하나처럼 대상을 좁게 준다. `/impeccable`만 치면 고를 명령을 보여 준다.

| 하려는 일 | 명령 |
| --- | --- |
| 준비 | `init`(`PRODUCT.md`), `document`(`DESIGN.md`), `shape`(코드 전에 계획), `extract`(반복되는 것을 토큰과 컴포넌트로) |
| 리뷰 | `critique`(사용성), `audit`(접근성, 성능, 반응형) |
| 분위기 | `bolder`, `quieter`, `distill`, `colorize`, `typeset`, `layout`, `animate`, `delight`, `overdrive` |
| 마무리 | `polish`, `harden`, `clarify`, `adapt`, `optimize`, `onboard` |
| 브라우저에서 고르기 | `live`, `generate` |
| 관리 | `doctor`, `hooks`, `pin` |

`craft`는 없어질 옛 이름이다.

이 저장소의 규칙이 스킬보다 먼저다. 화면의 이유와 함정은 `docs/design/`에 있고, 코드에는 주석을 두지 않는다. 검출기의 지적을 넘길 때 `impeccable-disable` 주석을 쓰지 말고 `impeccable ignores`로 설정에 적는다. `live`가 소스에 넣은 표시 주석도 커밋 전에 남아 있지 않아야 한다.

## 처음 쓸 때 일어나는 일

- **엔진을 받는다.** 스킬은 시작할 때 `scripts/impeccable context`를 부른다. 엔진이 없으면 이 스크립트가 GitHub 릴리스에서 실행 파일을 받아 `scripts/engine-checksums.txt`의 SHA-256과 맞춰 본 뒤 `~/.impeccable/bin/<엔진 버전>/`에 두고 실행한다. 엔진은 버전마다 따로 두므로, 스킬을 갱신해 엔진 버전이 바뀌면 처음 쓸 때 다시 받는다. 엔진은 샌드박스 없이 돈다. 실행을 거절하면 스킬은 파일을 직접 읽어 이어 가지만 `live`, `detect`, 화면 찍기는 쓸 수 없다.
- **`init`이 묻는다.** 누가 어떤 상황에서 무엇을 하려고 쓰는지, 무엇이 다른지, 앞으로도 지킬 제약과 자산이 무엇인지 묻고 `PRODUCT.md`를 쓴다. `document`는 화면의 비유, 분위기, 색의 이름처럼 코드에서 뽑을 수 없는 것을 묻고 `DESIGN.md`를 쓴다. 답은 주인이 정한다. 에이전트가 지어내서 만들지 않는다. 두 파일은 커밋하면 공개된다.
- **바깥과 주고받는 것.** 하루 한 번 새 버전을 확인하고, 새 화면의 방향을 고를 때 impeccable.style에서 시안 목록을 받는다. 사용 기록은 물어봐서 허락했을 때만 보낸다. `impeccable login`으로 로그인하면 리뷰 결과, 리뷰한 웹 화면의 전체 사진(localhost 포함), `DESIGN.md`가 그 계정에 올라갈 수 있다. 무엇을 올릴지는 계정의 Settings에서 정한 것도 이 컴퓨터에 적용된다. `IMPECCABLE_OFFLINE=1`은 버전 확인과 시안 요청을 끄고, `DO_NOT_TRACK=1`은 사용 기록을 끈다. `OPENAI_API_KEY`가 있으면 이미지를 만들 때 그 키를 쓸 수 있다.

작업 파일은 `.impeccable/`에 생긴다. 무엇을 커밋할지는 처음 만들어질 때 원본 README의 "Project files and git"을 보고 정한다.

## 넣지 않은 것

| 뺀 것 | 까닭 |
| --- | --- |
| 디자인 훅(원본의 `.claude/settings.json`) | 파일을 고칠 때마다 모델의 승인 없이 엔진을 실행한다. `/impeccable hooks on`이 이 훅을 켜므로 주인이 정하기 전에는 부르지 않는다 |
| 보조 에이전트 다섯 개(원본의 `.claude/agents/impeccable-*.md`) | 원본의 직접 복사 방법도 스킬 폴더만 옮긴다. 같은 지시가 `reference/degraded/`에 있다 |

## 갱신

`npx impeccable update`는 쓰지 않는다. 훅과 다른 도구의 폴더까지 건드릴 수 있고, 무엇이 바뀌었는지 읽지 않고 들어온다.

1. 정식 릴리스 태그(`skill-v…`, pre-release가 아닌 것)를 저장소 밖의 빈 폴더에 받는다.
2. 지금 버전과의 차이를 읽는다. `scripts/`의 실행 스크립트와 네트워크 호출, 훅과 설정을 바꾸라는 지시를 먼저 본다.
3. `.claude/skills/impeccable/`을 지우고 새 폴더와 `LICENSE`, `NOTICE.md`를 복사한다. 내용은 고치지 않는다.
4. 위 표의 버전과 커밋을 고치고 `scripts/check.sh quick`을 돌린다.
