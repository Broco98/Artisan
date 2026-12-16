---
status: accepted
---

# 기능 사이 의존은 정한 화살표로만 흐르고, 순환하지 않는다

서버의 기능(ADR 0026)은 아래 표에 적은 기능만 부를 수 있다. 표에 없는 화살표는 순환이 아니어도 막는다. 화살표를 더하려면 표를 고치고 까닭을 남긴다. 기능이 아닌 맨 위 모듈(`config`, `clock`, `error`와 모든 기능이 쓰는 `BlogId`)은 어디서나 쓴다.

| 기능 | 부를 수 있는 기능 |
| --- | --- |
| `reading` | `posts`, `categories`, `blog`, `writing_records`, `content` |
| `categories` | `posts` |
| `posts` | `blog`, `images`, `writing_records`, `content` |
| `cards` | `images`, `content` |
| `owner` | `blog` |
| `writing_records` | `content` |
| `blog`, `images`, `link_previews`, `content` | 없음 |

순환을 두지 않는 것은 Robert Martin의 순환 의존 금지 원칙(Acyclic Dependencies Principle)이다. 서로 부르는 두 기능은 사실상 한 덩어리라서 따로 읽거나, 테스트하거나, 크레이트로 떼어 낼 수 없다. Go는 패키지 순환을 언어로 막고, Cargo는 크레이트 사이 일반 의존의 순환을 받지 않고, Spring Modulith는 모듈 사이 순환을 검사로 막는다. 하지만 Rust는 한 크레이트 안 모듈 사이의 순환은 허용한다. 그래서 지금 서버에도 순환이 두 개 있다. 둘은 이렇게 끊는다.

- 글 ↔ 블로그: 글이 발행할 때 블로그에서 글 번호를 받고, 블로그 정보가 공개 글 본문을 읽는다. 블로그 정보는 독자 화면에서만 쓰므로 `reading`으로 옮긴다.
- 주인 ↔ 블로그: 로그인 응답이 블로그 프로필을 읽고, 블로그 준비가 주인을 만들고 비밀번호를 정한다. 블로그 준비를 `owner`로 옮긴다.

관리 화면에서는 FSD의 import 규칙(ADR 0025)이 슬라이스 사이 순환을 막고, oxlint `import/no-cycle`이 파일 사이 순환을 막는다. 타입만 가져오는 import도 순환으로 센다.

서버의 표는 ArchUnitRust(크레이트 `archunit`)로 검사한다. 기능마다 층을 하나 두고(`project_layers()`의 `layer(..).defined_by("src/<기능>/**")`), 표의 한 줄을 `where_layer(..).may_only_depend_on_layers(&[..])`로 적는다. 빈 목록은 아무 기능도 부르지 못한다는 뜻이다. 순환은 `have_no_cycles()`로도 막는다. ArchUnitRust는 `use` 문뿐 아니라 본문 속 `crate::<기능>::f()` 같은 경로도 의존으로 센다.

## Considered Options

- 순환만 막기(cargo-modules의 `dependencies --acyclic`): 순환이 아닌 새 화살표(예: 영감 카드에 카테고리를 붙이려고 `cards`가 `categories`를 부르기)는 그대로 지나간다. `images`가 `posts`를 부르는 것은 `posts → images`가 있어서 순환이므로 어느 방식에서도 막힌다.
- 검사를 `xtask` 하위 명령으로 직접 만들기: 빠르고 DB 없이 돌고 표를 그대로 옮길 수 있지만, 검사 코드와 그 테스트를 직접 유지해야 한다. 검사를 단순하게 두려면 별칭(`as`), glob import, `pub use` 재수출을 금지하는 규칙도 따로 둬야 한다.
- 다른 도구: rust_arkitect는 모듈별 허용 목록(`it_may_depend_on`)이 표와 가장 닮았지만 2025년 1월 뒤로 커밋이 없고 순환 검사가 실험 단계다. arch_validation_core(`cargo archtest`)는 AGPL-3.0이다. cargo-pup은 nightly 툴체인이 필요해서 고정한 stable 툴체인과 맞지 않는다. archaven과 mille은 나온 지 얼마 안 된 작은 도구다.

## Consequences

- 검사는 서버를 기능별 폴더로 옮길 때 `apps/server/tests/architecture.rs`에 더한다. 그때부터 표의 원본은 그 테스트이고, 이 ADR의 표는 처음 모양이다.
- ArchUnitRust는 어느 층에도 선언하지 않은 모듈이 낀 의존을 무시한다. 그래서 `src/` 아래 기능 폴더가 모두 층으로 선언됐는지도 함께 검사한다. 새 기능 폴더를 만들면 표에 자리를 정해야 검사를 통과한다.
- 도입할 때 일부러 어긴 코드로 세 가지가 실패하는지 확인한다: 표에 없는 화살표, 두 기능 사이 순환, 층으로 선언하지 않은 기능 폴더.
- 이 테스트는 DB에 붙지 않으므로 `scripts/check.sh`에 따로 검사를 두고 `SQLX_OFFLINE=true cargo test -p ferry --test architecture`로 돌린다. 커밋 전 `quick`에 넣을지는 걸리는 시간을 재어 보고 정한다.
- ArchUnitRust는 아직 0.x(0.0.9)라 API가 바뀔 수 있다. 버전을 `Cargo.lock`으로 고정하고, 1.0이 나오면 올린다. 매크로가 펼친 코드는 보지 않고 `#[cfg]` 갈래는 모두 합쳐 본다고 문서에 적혀 있다.
