#!/bin/sh
set -eu

if [ $# -ne 1 ]; then
    echo "쓰는 법: $0 <백업 폴더>" >&2
    exit 2
fi
src=$(cd "$1" && pwd)
cd "$(dirname "$0")"

for file in db.dump media.tar; do
    if [ ! -f "$src/$file" ]; then
        echo "$src에 $file이 없다. backup.sh가 만든 폴더를 준다" >&2
        exit 1
    fi
done

printf '지금의 DB와 그림을 지우고 %s로 되돌린다. 계속하려면 yes를 친다: ' "$src"
read -r answer
if [ "$answer" != yes ]; then
    echo "그만뒀다"
    exit 1
fi

docker compose up -d --wait db
docker compose stop artisan

docker compose exec -T db dropdb --username artisan --if-exists --force artisan
docker compose exec -T db createdb --username artisan artisan
docker compose exec -T db pg_restore --username artisan --dbname artisan --no-owner --exit-on-error <"$src/db.dump"

docker compose exec -T db psql --username artisan --dbname artisan --quiet --set ON_ERROR_STOP=1 <<'SQL'
DELETE FROM sessions;
SELECT 'DELETE FROM password_setups' WHERE to_regclass('password_setups') IS NOT NULL \gexec
SQL

docker compose run --rm --no-deps -T artisan \
    sh -c 'find /data/media -mindepth 1 -delete && tar -C /data/media -xf -' <"$src/media.tar"

docker compose up -d
echo "되살렸다: $src"
echo "비밀번호는 백업할 때의 것으로 돌아갔고, 모든 기기가 로그아웃됐다."
echo "그 비밀번호를 모르면: docker compose exec artisan artisan-server reset-password"
