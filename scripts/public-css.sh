#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
out=apps/server/static/public.css
cd "$root"

pnpm -C apps/server --silent public-css

if [ "${1:-}" = "--check" ]; then
    if ! git diff --quiet -- "$out" || [ -n "$(git ls-files --others --exclude-standard -- "$out")" ]; then
        echo "공개 페이지 CSS가 템플릿·public.css와 다르다. scripts/public-css.sh로 다시 만들고 커밋한다" >&2
        exit 1
    fi
    echo "공개 페이지 CSS가 최신이다"
fi
