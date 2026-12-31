---
status: accepted
---

# 저장소는 apps, crates, packages로 나눈다

저장소 맨 위는 하는 일로 나눈다. 실행되는 앱은 `apps/`에 둔다. 두 앱 이상이 같이 쓰는 코드만 `crates/`(Rust)나 `packages/`(JavaScript, CSS)에 둔다. 공용 폴더로 빼는 때는 두 번째 앱이 그 코드를 쓰게 될 때이고, 미리 빼 두지 않는다. Rust와 JavaScript를 함께 쓰는 모노레포(Turborepo, Oxc, Tauri)가 흔히 쓰는 모양이다.

```
apps/
  server/     Rust 서버(ADR 0026). 패키지 이름은 artisan-server다. 공개 페이지의 템플릿, CSS, JS, 글꼴도 여기 둔다
  studio/     관리 화면(ADR 0025)
crates/       두 앱 이상이 쓰는 Rust 크레이트. 지금은 없다
packages/
  styles/     공개 페이지와 관리 화면이 같이 쓰는 CSS(테마, 본문, 코드 강조, 글꼴)
  lint/       두 앱의 JavaScript가 같이 쓰는 주석 금지 oxlint 규칙
xtask/  scripts/  docs/
```

JavaScript 쪽은 저장소 루트의 pnpm 워크스페이스(`pnpm-workspace.yaml`) 하나로 묶고 lockfile도 하나만 둔다. 공용 패키지는 `@artisan/styles`처럼 이름으로 가져온다(`workspace:*`).

앱 이름은 맡은 일로 짓는다. 관리 화면을 `studio`라고 부르는 것은 GLOSSARY가 "어드민"과 "관리자"를 피할 말로 두기 때문이다. `frontend`와 `backend`로 나누지 않는다. 서버도 공개 페이지라는 프런트를 내기 때문이다(ADR 0014). 같은 까닭으로 서버를 `api`라고 부르지 않는다.

## Considered Options

- 지금처럼 `server/`와 `frontend/`를 맨 위에 두기: 공개 페이지 파일이 `frontend/`에 있어서 두 앱의 경계가 섞인다. 서버가 `frontend/src/public.js`를 `include_str!`로 읽고, `frontend/`의 빌드가 서버의 `static/public.css`를 만들고, 공개 페이지 CSS가 서버 템플릿을 읽는다(`@source`).
- 모든 크레이트를 `crates/` 하나에 평평하게 두기: Rust만 쓰는 저장소에는 맞지만, 실행되는 앱과 공용 라이브러리가 구분되지 않고 JavaScript 앱을 둘 자리가 없다.
- 관리 화면을 `apps/admin`이라 부르기: GLOSSARY가 피하는 말이다.

## Consequences

- 공개 페이지 파일(템플릿, `public.js`, 공개 페이지만 쓰는 CSS, 글꼴)은 `apps/server`로 옮긴다. 공개 페이지 CSS를 만드는 Tailwind 빌드는 `apps/server`의 작은 `package.json`이 맡는다. 두 앱이 다 쓰는 CSS만 `packages/styles`에 둔다.
- 경로가 바뀌므로 `scripts/check.sh`, `docs/agents/checks.md`, `docs/design/`, E2E 스크립트, 배포 파일을 옮길 때 같이 고친다.
- 옮기면서 관리 화면 패키지 이름은 `@artisan/studio`로 바꿨다. `/admin` 주소와 `ARTISAN_ADMIN_DIR`은 배포한 설정과 주인의 즐겨찾기를 깨지 않도록 그대로 둔다. 바꾸려면 주소를 옮기는 리다이렉트와 설정 이름의 별칭을 함께 둔다.
