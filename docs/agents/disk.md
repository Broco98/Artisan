# 디스크

Rust의 빌드 결과(`target/`)는 작업 폴더(worktree)마다 따로 쌓이고 저절로 줄지 않는다. 하나가 5~20GB다. 2027-01-01에는 작업 폴더 25개의 `target/`이 192GB를 써서 460GB 디스크에 6.8GB가 남았다.

`target/`은 지워도 다음 빌드가 다시 만든다. 잃는 것은 빌드 시간뿐이다.

## 언제 무엇을 하나

| 때 | 할 일 |
| --- | --- |
| 작업 폴더를 만들거나 빌드를 시작하기 전 | `scripts/disk.sh`. 남은 용량이 40GB보다 적으면 실패하고 `clean`을 돌리라고 알린다 |
| PR을 병합한 뒤 | `scripts/disk.sh clean`. 병합한 쪽이 돌린다 |
| 병합하지 않고 일을 접었을 때 | `scripts/disk.sh clean <작업 폴더 이름>` |

하위 에이전트에게 일을 맡긴 세션은 그 에이전트의 PR을 병합한 뒤 `clean`까지 돌려야 일이 끝난다.

## `scripts/disk.sh`

```bash
scripts/disk.sh
```

```bash
scripts/disk.sh clean
```

```bash
scripts/disk.sh clean ticket-74
```

인자가 없으면 남은 용량과 작업 폴더마다의 `target/` 크기, 상태를 보인다.

| 상태 | 뜻 | `clean`이 하는 일 |
| --- | --- | --- |
| 끝남 | 브랜치의 커밋이 병합 커밋으로 `origin/main`에 들어갔고 고친 파일이 없다 | `target/`을 지운다 |
| 작업 중 | 병합 전이거나, 커밋하지 않은 파일이 있거나, `main`에서 막 만들어 아직 자기 커밋이 없다 | 남긴다. 이름을 적어 부르면 지운다 |
| 쓰는 중 | 그 폴더의 경로를 쓰는 프로세스가 돌고 있다 | 이름을 적어 불러도 남긴다 |

- 이름 없이 부른 `clean`은 `.claude/worktrees/` 아래의 끝난 작업 폴더만 본다. 주인이 쓰는 저장소 뿌리의 `target/`은 이름(`artisan`)을 적어 부를 때만 지운다.
- `target/CACHEDIR.TAG`가 있는 폴더만 Cargo의 것으로 보고 지운다.
- 40GB라는 기준은 `ARTISAN_DISK_LOW_GB`로 바꾼다. 전체 검사 한 번이 새 작업 폴더에 20GB쯤 쌓는 것을 보고 그 두 배로 잡았다.

## 작업 폴더를 늘리지 않는다

커밋 전 훅이 `quick`을 돌리며 `arch` 테스트와 `xtask`를 빌드한다. 그래서 한 줄짜리 커밋을 하려고 만든 작업 폴더에도 `target/`이 생긴다.

- 문서만 고치는 일과 배포 기록은 `.claude/worktrees/docs` 하나를 다시 쓴다. 앞선 PR이 병합됐으면 그 폴더에서 `git switch -c <브랜치> origin/main`으로 새 브랜치만 만든다. 동시에 두 가지를 해야 할 때만 폴더를 더 만든다.
- 시안은 빌드하지 않는다. 커밋하지 않으므로 훅도 돌지 않는다.
- 작업 폴더 자체는 `git -C <폴더> status --short`가 비었을 때 `git worktree remove <폴더>`로 지운다. 커밋하지 않은 시안 같은 파일은 폴더와 함께 사라지므로, 남길 것이 있으면 폴더는 두고 `target/`만 지운다.

## 남기는 것

- **Docker 볼륨.** DB 자료가 들어 있다. Docker에서 지우는 것은 빌드 캐시(`docker builder prune`)까지다.
- **다른 세션의 작업 폴더와 브랜치.** `target/`은 지워도 되지만 폴더와 브랜치는 그 세션의 것이다.

## `target/`을 함께 쓰지 않는 까닭

`CARGO_TARGET_DIR` 하나를 모든 작업 폴더가 쓰면 의존성을 한 번만 컴파일해 용량이 가장 많이 준다. 그래도 나눠 둔다.

- E2E는 `cargo build` 뒤에 `target/debug/artisan-server`를 띄운다(`apps/studio/e2e/start-server.sh`). 함께 쓰면 이 실행 파일이 한 자리에 놓여, 한 작업 폴더의 E2E가 다른 작업 폴더가 방금 빌드한 서버를 띄울 수 있다.
- Cargo는 `target/` 하나에 빌드를 하나씩만 돌린다. 여러 에이전트의 빌드가 줄을 서게 된다.
