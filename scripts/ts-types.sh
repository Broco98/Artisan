#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
dir=apps/studio/src/shared/api/types
cd "$root"

rm -rf "$dir"
cargo test -p artisan-server --lib export_bindings --quiet >/dev/null

if [ "${1:-}" = "--check" ]; then
    untracked=$(git ls-files --others --exclude-standard -- "$dir")
    if ! git diff --quiet -- "$dir" || [ -n "$untracked" ]; then
        echo "ts-rs 타입이 Rust와 다르다. scripts/ts-types.sh로 다시 만들고 커밋한다:" >&2
        git diff --stat -- "$dir" >&2
        [ -n "$untracked" ] && echo "$untracked" >&2
        exit 1
    fi
    echo "ts-rs 타입이 최신이다"
fi
