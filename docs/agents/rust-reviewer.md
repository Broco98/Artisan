# Rust 리뷰어

`.claude/agents/rust-reviewer.md`는 Rust 변경을 리뷰하는 Claude Code 에이전트다. [ECC](https://github.com/affaan-m/ECC)의 `agents/rust-reviewer.md`(커밋 `6a9f075`)를 이 저장소에 맞게 고쳤다. ECC 자체는 설치하지 않는다. 스킬 329개의 설명이 목록에 함께 올라와 이미 쓰는 스킬의 설명을 밀어낼 수 있고, 기본 훅이 파일 수정을 막기 때문이다.

항목은 `scripts/check.sh`가 잡지 못하는 것만 둔다. 검사로 옮길 수 있게 된 항목은 검사에 더하고 여기서 뺀다.

## 원본에서 바꾼 것

| 원본 | 바꾼 것 | 까닭 |
| --- | --- | --- |
| `unsafe`에 `// SAFETY:` 주석, 공개 항목에 `///` 문서 요구 | 뺐다 | 코드에 주석을 두지 않는다([ADR 0028](../adr/0028-keep-design-context-in-docs.md)) |
| `cargo clippy`, `cargo fmt`, `cargo test`를 직접 실행 | `scripts/check.sh`로 실행 | 검사 명령은 한 곳에만 둔다([checks.md](checks.md)) |
| `unwrap`, `expect`, `let _ =`, `Mutex` poisoning을 모두 지적 | 요청이나 DB의 값으로 panic하는 것과 실패를 성공으로 보이게 하는 것만 지적 | 늘 참인 값의 `expect("…")`, `lock().unwrap()`, 실패한 뒤의 임시 파일 정리는 이미 쓰는 방식이다 |
| 오류마다 `.context()` 요구 | 유스케이스의 오류가 `http.rs`에서 맞는 응답이 되는지 확인 | 기능은 오류 열거형을 쓴다([api.md](../design/api.md)) |
| 50줄 넘는 함수, 네 단계 넘는 중첩, derive 순서, `#[must_use]`, `with_capacity`, `format!` | 뺐다 | 동작의 문제가 아니라 취향에 가까워 중요한 발견을 가린다 |
| `cargo audit`, `cargo deny`, 릴리스 빌드 | 뺐다 | 이 저장소의 검사가 아니다. 필요하면 `check.sh`에 더한다 |
| 프롬프트 방어 문구 | 뺐다 | 리뷰할 항목이 아니고, 도구 권한은 Claude Code가 관리한다 |

블로그 경계([ADR 0021](../adr/0021-blog-boundary-through-blog-id.md)), 공개 범위, 트랜잭션과 동시 요청, `Clock`, 테스트, 설계 메모는 새로 더했다.

`sqlx` 검사는 개발 DB에 마이그레이션을 적용하므로 리뷰어가 돌리지 않는다. 모델은 원본대로 `sonnet`이다.

## 라이선스

원본은 MIT 라이선스다.

```text
MIT License

Copyright (c) 2026 Affaan Mustafa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
