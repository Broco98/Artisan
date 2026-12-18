#!/bin/sh
# Artisan의 검사를 한곳에서 돌린다. 커밋 전 훅과 CI도 이 파일을 부른다. 자세한 것은 docs/agents/checks.md.
#
#   scripts/check.sh                 모든 검사(all)
#   scripts/check.sh quick           빠른 묶음: fmt, comments, typecheck, arch (커밋 전 훅)
#   scripts/check.sh clippy test     고른 검사만, 적은 차례대로
#
# 검사 이름: fmt clippy test sqlx typecheck types public-css comments e2e arch
# DB가 필요한 검사(test sqlx e2e)는 DATABASE_URL을 쓴다. 없으면 ARTISAN_DB_PORT(기본 5432)의 artisan DB다.
# Rust는 커밋한 .sqlx 캐시로 컴파일한다(SQLX_OFFLINE=true, ADR 0019). 캐시가 DB와 맞는지는 sqlx 검사가 본다.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

ARTISAN_DB_PORT=${ARTISAN_DB_PORT:-5432}
DATABASE_URL=${DATABASE_URL:-postgres://artisan:artisan@localhost:$ARTISAN_DB_PORT/artisan}
export ARTISAN_DB_PORT DATABASE_URL

all="fmt clippy test sqlx typecheck types public-css comments e2e arch"
quick="fmt comments typecheck arch"

node_ready() {
    [ -d node_modules ] || pnpm install --frozen-lockfile
}

check_fmt() {
    cargo fmt --all --check
}

check_clippy() {
    SQLX_OFFLINE=true cargo clippy --workspace --all-targets -- -D warnings
}

database_ready() {
    if ! cargo sqlx --version >/dev/null 2>&1; then
        echo "sqlx-cli가 없다: cargo install sqlx-cli --version 0.9.1 --locked --no-default-features --features postgres,rustls" >&2
        return 1
    fi
    cargo sqlx database create
}

check_test() {
    database_ready && SQLX_OFFLINE=true cargo test --workspace
}

check_sqlx() {
    database_ready &&
        cargo sqlx migrate run --source apps/server/migrations &&
        cargo sqlx prepare --workspace --check
}

check_typecheck() {
    node_ready && pnpm -C apps/studio typecheck
}

check_types() {
    SQLX_OFFLINE=true scripts/ts-types.sh --check
}

check_public_css() {
    node_ready && scripts/public-css.sh --check
}

check_comments() {
    node_ready &&
        cargo xtask no-comments &&
        pnpm -r run lint &&
        pnpm -C packages/lint --silent test
}

check_e2e() {
    node_ready && pnpm -C apps/studio e2e
}

check_arch() {
    SQLX_OFFLINE=true cargo test -p artisan --test architecture
}

run() {
    name=$1
    case " $all " in
    *" $name "*) ;;
    *)
        echo "모르는 검사: $name (고를 수 있는 것: $all, quick, all)" >&2
        exit 2
        ;;
    esac
    if [ "${GITHUB_ACTIONS:-}" = true ]; then
        echo "::group::$name"
    else
        echo "==> $name"
    fi
    status=0
    "check_$(echo "$name" | tr - _)" || status=$?
    [ "${GITHUB_ACTIONS:-}" = true ] && echo "::endgroup::"
    if [ "$status" -ne 0 ]; then
        echo "검사 실패: $name. 다시 돌리기: scripts/check.sh $name" >&2
        exit "$status"
    fi
}

[ $# -eq 0 ] && set -- all
for arg in "$@"; do
    case $arg in
    all) for name in $all; do run "$name"; done ;;
    quick) for name in $quick; do run "$name"; done ;;
    *) run "$arg" ;;
    esac
done
echo "검사를 모두 통과했다: $*"
