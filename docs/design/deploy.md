# 배포

설치하는 사람이 받는 것은 `deploy/` 폴더의 파일과 이미지 `ghcr.io/broco98/artisan` 하나다. 설치 순서는 README의 "설치"에 있다.

## 이미지

- 서버 바이너리 하나에 공개 페이지의 CSS·자바스크립트(`include_str!`), 글꼴(`build.rs`), askama 템플릿, 마이그레이션(`sqlx::migrate!`)이 들어 있다. 디스크에서 읽는 것은 관리 화면 빌드(`ARTISAN_ADMIN_DIR`)와 그림 폴더(`ARTISAN_MEDIA_DIR`)뿐이다. 그래서 이미지는 바이너리와 `apps/studio/dist`를 담고, 이 둘의 기본값을 이미지 안 경로로 바꿔 둔다.
- 관리 화면은 pnpm 워크스페이스의 `@artisan/styles`를 가져다 쓰므로, 루트의 lockfile과 워크스페이스 설정, 각 패키지의 `package.json`을 먼저 넣고 `@artisan/studio...`(관리 화면과 그것이 쓰는 패키지)만 설치한다. `packages/`는 통째로 넣으므로, `apps/`에 pnpm 앱을 더할 때만 `Dockerfile`에 그 `package.json`을 더한다.
- 관리 화면은 `vite build`만 돌린다. 타입 검사와 공개 페이지 CSS가 최신인지는 CI의 `scripts/check.sh`가 본다. 서버 빌드는 커밋한 `.sqlx` 캐시로 쿼리를 검사하므로(`SQLX_OFFLINE=true`, ADR 0019) DB가 필요 없다. `e2e` 기능은 켜지 않는다.
- `.dockerignore`는 넣을 것만 적는다. 저장소 폴더에는 `.env`(DB 비밀번호)와 `.claude/worktrees/`(다른 워크트리와 그 `target/`)가 있어서, 뺄 것을 적는 방식은 하나만 놓쳐도 비밀번호가 이미지에 들어가거나 빌드 문맥이 커진다.
- 서버는 uid 10001의 `artisan` 사용자로 돈다. `/data/media`를 이미지 안에서 이 사용자 것으로 만들어 두므로, 이름 있는 볼륨을 처음 붙이면 Docker가 소유자를 그대로 옮긴다. 호스트 폴더를 붙이려면(bind mount) 그 폴더를 uid 10001 소유로 바꿔야 한다.
- 컨테이너의 1번 프로세스가 서버다. 서버가 SIGTERM을 받아 하던 요청을 마치고 내려가므로 init이 따로 필요 없다.
- 링크 미리보기가 https 페이지를 가져올 때 시스템 인증서를 쓰므로 런타임 이미지에 `ca-certificates`를 넣는다.
- 이미지 안의 실행 파일은 `/usr/local/bin/artisan-server`다. `artisan`은 주인의 컴퓨터에 까는 CLI의 이름이라 서버에 쓰지 않는다([ADR 0043](../adr/0043-cli-first-then-a-remote-mcp-on-the-server.md)). 이미지 안의 사용자(`artisan`)와 관리 화면 폴더(`/usr/share/artisan`)는 제품 이름이라 그대로다.

## compose

- 서비스, 이미지, DB, DB 사용자의 이름은 실행 파일의 이름을 따르지 않고 `artisan`으로 둔다. 서비스 이름은 배포(`infra/ansible`)가 지금 도는 컨테이너를 찾는 이름이고, DB와 DB 사용자는 데이터 폴더를 처음 만들 때만 정해져서 이미 도는 서버에서 바꾸면 DB에 붙지 못한다. 그래서 비밀번호 재설정은 `docker compose exec artisan artisan-server reset-password`다. 앞이 서비스 이름, 뒤가 실행 파일 이름이다. 아래의 프로젝트 이름 `artisan-server`는 실행 파일의 이름이 바뀌기 전부터 쓰던 것이고, 글자만 같다.
- `RUST_LOG`의 기본값은 `artisan=info`로 둔다. 서버의 로그 대상은 크레이트 이름을 따라 `artisan_server`로 시작하지만, `tracing-subscriber`가 대상을 앞글자로 견주므로 그대로 맞는다. `artisan_server=info`로 바꾸면 배포가 전 버전으로 되돌아갔을 때 전 버전의 기록이 나오지 않는다. 이 설정으로 기록이 나오는지는 `startup.rs`가 본다.
- `deploy/compose.yml`의 프로젝트 이름은 `artisan-server`다. 폴더 이름을 따르게 두면 `artisan` 폴더에 설치할 때 개발 DB(`docker compose -p artisan`)와 프로젝트 이름이 같아져, 개발하는 컴퓨터에서 `artisan-db-1` 컨테이너를 다시 만든다. DB 볼륨 이름도 개발용(`db-data`)과 다른 `postgres`로 둔다. 한 서버에 둘을 띄우려면 `.env`에 `COMPOSE_PROJECT_NAME`을 달리 적는다.
- Caddy가 앞에 서서 `ARTISAN_DOMAIN`의 인증서를 받는다. `ARTISAN_PUBLIC_URL`이 `https://`로 시작하므로 서버가 세션 쿠키에 `Secure`를 붙인다.
- Artisan과 DB에는 `ports`를 두지 않는다. 바깥에서 들어오는 길은 Caddy 하나다. 아래 "믿는 프록시"가 이것에 기대고 있다.
- DB 비밀번호는 `DATABASE_URL` 안에 그대로 들어가므로 영문과 숫자만 쓴다. PostgreSQL은 데이터 폴더를 처음 만들 때만 `POSTGRES_PASSWORD`를 쓰므로, 그 뒤에 `.env`만 바꾸면 서버가 DB에 붙지 못한다.

## 믿는 프록시

- 로그인 시도 제한은 독자 IP마다 센다(`login-and-sessions.md`). 프록시 뒤에서는 연결한 쪽이 늘 프록시라서, `ARTISAN_TRUSTED_PROXIES`에 적은 IP·범위에서 온 요청만 `X-Forwarded-For`로 독자 IP를 읽는다. 비워 두면 헤더를 보지 않는다.
- `X-Forwarded-For`는 오른쪽부터 읽는다. 연결한 쪽이 믿는 프록시면 맨 오른쪽 값을 독자 IP로 삼고, 그 값도 믿는 프록시면 하나 더 왼쪽으로 간다. 왼쪽 값은 독자가 보낸 헤더에서 온 것이라 꾸밀 수 있고, 맨 오른쪽 값만 프록시가 직접 덧붙인다. 값이 IP가 아니면 거기서 멈추고 마지막으로 읽은 IP를 쓴다.
- Caddy는 `trusted_proxies`를 두지 않으면 독자가 보낸 `X-Forwarded-For`를 버리고 연결한 IP 하나만 적는다. 그래서 compose에서 Artisan이 받는 값은 Caddy가 적은 것 하나뿐이다.
- compose는 사설 IP 범위 셋(`172.16.0.0/12`, `10.0.0.0/8`, `192.168.0.0/16`)을 믿는다. Docker 네트워크의 주소는 띄울 때마다 정해지므로 Caddy의 IP 하나를 적을 수 없다. Artisan에 `ports`를 열면 바깥 요청이 Docker 게이트웨이(사설 IP)를 거쳐 들어와 헤더를 꾸밀 수 있게 되므로 열지 않는다.
- 호스트의 nginx 같은 다른 프록시 뒤에 둘 때는 Caddy를 빼고 Artisan을 `127.0.0.1:3000:3000`으로만 열고, 프록시가 `X-Forwarded-For`에 독자 IP를 덧붙이게 한다. 이때 연결한 쪽은 Docker 게이트웨이라 compose의 사설 IP 범위에 든다.
- 독자가 IPv6로 들어오는데 Docker 네트워크가 IPv4뿐이면, Docker가 연결을 대신 받아 넘기므로 Caddy가 보는 독자 IP가 Docker 게이트웨이 하나가 된다. 그러면 그 독자들은 로그인 시도를 함께 센다. 헤더를 꾸밀 길이 열리는 것은 아니다.

## 백업과 복원

- `backup.sh`는 DB를 먼저(`pg_dump` 사용자 지정 형식), 그림 폴더를 나중에(`tar`) 뜬다. 사이에 올라온 그림은 DB가 모르는 파일로 남을 뿐이고, DB가 가리키는데 백업에 없는 그림은 생기지 않는다. 그림 파일은 다 쓴 뒤 이름을 바꿔 넣으므로(`images/store/files.rs`) 반쯤 쓴 파일이 담기지 않는다.
- 다 뜨기 전에 실패하면 `.partial` 폴더를 지운다. 이름에 `.partial`이 없는 폴더는 끝까지 뜬 백업이다.
- `.env`는 담지 않는다. DB 비밀번호가 평문으로 있어 백업 파일이 그만큼 위험해진다.
- `restore.sh`는 서버를 멈추고 DB를 지웠다 새로 만든 뒤 되살리고(`pg_restore --no-owner`), 그림 볼륨을 비우고 푼 다음 다시 띄운다. 서버가 뜨면서 백업 뒤에 생긴 마이그레이션을 마저 돌린다. 블로그 이름과 소개도 DB에 있으므로 백업할 때의 것으로 돌아간다.
- 로그인 비밀번호는 DB에 있으므로 백업할 때의 것으로 돌아간다. 백업에는 그때의 세션과 일회용 링크도 들어 있어서, `restore.sh`가 되살린 직후 서버를 띄우기 전에 둘을 지운다. 그대로 두면 백업 뒤에 로그아웃시킨 잃어버린 휴대폰이 다시 로그인된다. `password_setups` 표가 생기기 전의 백업도 되살릴 수 있게 표가 있을 때만 지운다.
- `pg_dump`의 사용자 지정 형식은 같거나 새 버전의 `pg_restore`만 읽는다. DB 이미지의 주 버전(지금 18)을 내리면 예전 백업을 되살리지 못한다.

## 이미지 올리기

- `.github/workflows/image.yml`이 `main`에 합칠 때 `:edge`를, `v*` 태그를 올릴 때 `:<버전>`, `:<주>.<부>`, `:latest`를 `ghcr.io/broco98/artisan`에 올린다. `deploy/compose.yml`의 기본은 `:latest`다.
- 지금은 `linux/amd64`만 만든다. 첫 서버가 x86인 Lightsail이고, GitHub Actions에서 QEMU로 Rust를 ARM용으로 빌드하면 오래 걸린다. ARM 서버는 직접 빌드한다.
- GHCR에 처음 올린 패키지는 비공개다. 남이 받게 하려면 패키지 설정에서 한 번 공개로 바꾼다.

## 버전을 올릴 때 운영자가 할 일

README의 "업데이트"나 `infra/README.md`의 "배포" 말고 따로 할 일이 있는 버전만 적는다.

- 0.2.2 다음 버전(서버 실행 파일의 이름이 `artisan`에서 `artisan-server`로 바뀐다): 없다. `.env`, `compose.yml`, 볼륨은 그대로 쓴다. `RUST_LOG`에 모듈까지 적어 둔 서버만 아래처럼 고친다. 달라지는 것은 둘이다.
  - 비밀번호 재설정 명령이 `docker compose exec artisan artisan-server reset-password`가 된다. 0.2.2나 그 전 버전으로 되돌리면 `docker compose exec artisan artisan reset-password`를 쓴다. `restore.sh`가 끝에 안내하는 명령은 그 파일을 받은 때의 것이라, 이미지와 버전이 다르면 맞지 않는다. 이미지만 새로 받으면 옛 명령을, Ansible 배포가 전 버전으로 되돌리면 새 명령을 안내한다. 되살리는 일 자체는 어느 쪽이든 된다.
  - `RUST_LOG`에 적은 `artisan=…`은 그대로 듣는다. `artisan::posts=debug`처럼 모듈까지 적었다면 `artisan_server::posts=debug`로 바꾼다.
- 0.2.3보다 뒤의 버전(글의 [휴지통](posts.md#휴지통)과 [메모리](memory.md)가 생긴다): 올릴 때는 할 일이 없다. 둘은 서로 다른 버전에 나갈 수 있으므로 마이그레이션의 이름으로 가린다.
  - `20261231230000_post_trash`는 `posts`에 비어 있는 열 둘을 더하고, 이미 있는 글은 바꾸지 않는다.
  - `20261231231000_drawer_files`는 빈 표 `drawer_files`와 거기에 딸린 시퀀스, 타입 `drawer`를 만들고, 있던 표는 건드리지 않는다.
  - 이 마이그레이션이 돈 DB에서는 그 마이그레이션이 없는 버전이 뜨지 않는다(`migration … was previously applied but is missing`). 되돌리는 길은 배포 직전의 백업을 되살리는 것이다. 그 뒤에 쓴 글까지 지키려면 서버를 멈추고, DB에서 아래를 돌리고, 전 버전을 띄운다. 서버를 켜 둔 채 돌리면 그 사이의 글과 메모리 요청이 실패한다. 한 트랜잭션으로 묶어서, 가운데서 실패하면 표와 마이그레이션 기록이 어긋나지 않고 처음으로 돌아간다.
  - 휴지통 마이그레이션 이전으로(0.2.3이나 그 전 버전) 되돌릴 때는 아래를 모두 돌린다. 하나만 되돌리면 남은 마이그레이션 때문에 서버가 뜨지 않는다. 둘 중 휴지통만 적용된 DB에서도 그대로 돌려도 된다. 휴지통에 있던 글은 지워지지 않고 나만 보기 글로 목록에 돌아온다. 메모리는 모두 사라진다.

    ```sql
    BEGIN;
    DROP TABLE IF EXISTS drawer_files;
    DROP TYPE IF EXISTS drawer;
    ALTER TABLE posts DROP COLUMN IF EXISTS deleted_at, DROP COLUMN IF EXISTS deleted_by;
    DELETE FROM _sqlx_migrations WHERE version IN (20261231230000, 20261231231000);
    COMMIT;
    ```
  - 메모리 마이그레이션 이전으로, 그러나 휴지통은 있는 버전으로 되돌릴 때는 휴지통의 것을 남긴다. 메모리만 사라진다.

    ```sql
    BEGIN;
    DROP TABLE drawer_files;
    DROP TYPE drawer;
    DELETE FROM _sqlx_migrations WHERE version = 20261231231000;
    COMMIT;
    ```
