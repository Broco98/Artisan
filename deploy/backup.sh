#!/bin/sh
set -eu

here=$(cd "$(dirname "$0")" && pwd)
root=${1:-$here/backups}
mkdir -p "$root"
root=$(cd "$root" && pwd)
cd "$here"

dest=$root/artisan-$(date +%Y%m%d-%H%M%S)
partial=$dest.partial
trap 'rm -rf "$partial"' EXIT
mkdir "$partial"

docker compose exec -T db pg_dump --username artisan --dbname artisan --format custom >"$partial/db.dump"
docker compose exec -T artisan tar -C /data/media -cf - . >"$partial/media.tar"

mv "$partial" "$dest"
trap - EXIT
echo "백업했다: $dest"
