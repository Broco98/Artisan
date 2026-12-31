#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/../../.." && pwd)
port=${ARTISAN_E2E_PORT:?}
db=${ARTISAN_E2E_DB:?}
db_port=${ARTISAN_DB_PORT:-5432}
cd "$root"

docker compose -p artisan exec -T db dropdb -U artisan --if-exists --force "$db"
docker compose -p artisan exec -T db createdb -U artisan "$db"

pnpm -C apps/studio build
SQLX_OFFLINE=true cargo build -p artisan-server --bin artisan-server --features e2e

media=$(mktemp -d)
export DATABASE_URL="postgres://artisan:artisan@localhost:$db_port/$db"
export ARTISAN_BLOG_NAME="$ARTISAN_E2E_BLOG_NAME"
export ARTISAN_BLOG_DESCRIPTION="$ARTISAN_E2E_BLOG_DESCRIPTION"
export ARTISAN_MEDIA_DIR="$media"
export ARTISAN_PUBLIC_URL="http://127.0.0.1:$port"
export ARTISAN_LISTEN="127.0.0.1:$port"
export ARTISAN_ADMIN_DIR="$root/apps/studio/dist"
export ARTISAN_LINK_PREVIEW_ALLOW_PRIVATE="127.0.0.1:${ARTISAN_E2E_PAGES_PORT:?}"
"$root/target/debug/artisan-server" | tee "${ARTISAN_E2E_SERVER_OUTPUT:?}"
