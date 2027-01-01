#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
low_gb=${ARTISAN_DISK_LOW_GB:-40}

worktrees() {
    git -C "$root" worktree list --porcelain | sed -n 's/^worktree //p'
}

linked_worktrees() {
    worktrees | tail -n +2
}

free_gb() {
    df -Pk "$root" | awk 'NR == 2 { printf "%d", $4 / 1048576 }'
}

has_cargo_target() {
    [ -f "$1/target/CACHEDIR.TAG" ]
}

target_size() {
    du -sh "$1/target" | cut -f1
}

in_use() {
    pgrep -f "$1/" >/dev/null 2>&1
}

on_main_line() {
    git -C "$root" rev-list --first-parent origin/main | grep -qx "$1"
}

merged() {
    head=$(git -C "$1" rev-parse HEAD)
    git -C "$root" merge-base --is-ancestor "$head" origin/main 2>/dev/null && ! on_main_line "$head"
}

unchanged() {
    [ -z "$(git -C "$1" status --porcelain)" ]
}

state_of() {
    if in_use "$1"; then
        echo "쓰는 중"
    elif merged "$1" && unchanged "$1"; then
        echo "끝남"
    else
        echo "작업 중"
    fi
}

branch_of() {
    git -C "$1" branch --show-current
}

enough_room() {
    free=$(free_gb)
    if [ "$free" -lt "$low_gb" ]; then
        echo "남은 용량이 ${free}GB로 ${low_gb}GB보다 적다. 무엇이 쓰는지 본다: scripts/disk.sh" >&2
        return 1
    fi
}

report() {
    echo "남은 용량: $(free_gb)GB"
    worktrees | while IFS= read -r path; do
        has_cargo_target "$path" || continue
        printf '%6s  %-8s  %s  %s\n' "$(target_size "$path")" "$(state_of "$path")" "$(basename "$path")" "$(branch_of "$path")"
    done
    enough_room
}

remove_target() {
    path=$1
    has_cargo_target "$path" || return 0
    if in_use "$path"; then
        echo "남김(쓰는 중): $(basename "$path")"
        return 0
    fi
    size=$(target_size "$path")
    rm -rf "$path/target"
    echo "지움 $size: $(basename "$path")/target"
}

clean_finished() {
    linked_worktrees | while IFS= read -r path; do
        has_cargo_target "$path" || continue
        if [ "$(state_of "$path")" = "끝남" ]; then
            remove_target "$path"
        fi
    done
}

clean_named() {
    for name in "$@"; do
        path=$(worktrees | awk -v name="$name" -F/ '$NF == name')
        if [ -z "$path" ]; then
            echo "그런 작업 폴더가 없다: $name" >&2
            exit 2
        fi
        remove_target "$path"
    done
}

git -C "$root" fetch origin --quiet 2>/dev/null || true

case ${1:-report} in
report) report ;;
ready)
    clean_finished
    enough_room
    ;;
clean)
    shift
    if [ $# -eq 0 ]; then clean_finished; else clean_named "$@"; fi
    echo "남은 용량: $(free_gb)GB"
    ;;
*)
    echo "모르는 명령: $1 (고를 수 있는 것: report, ready, clean, clean <작업 폴더 이름>)" >&2
    exit 2
    ;;
esac
