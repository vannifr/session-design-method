#!/bin/sh
set -eu

HERE=$(cd "$(dirname "$0")/.." && pwd)
[ "$#" -eq 2 ] || { echo "usage: export.sh <source-dir> <allowlist-file>"; exit 1; }
SRC=$1
ALLOW=$2
OUT=${EXPORT_OUT:-$HERE/export}
GATE=$HERE/scripts/leakgate.py

[ -f "$ALLOW" ] || { echo "export: allowlist missing"; exit 1; }
[ -d "$SRC" ] || { echo "export: source missing"; exit 1; }

min=0
entries=0
reqs=$(mktemp)
STAGE=$(mktemp -d)
trap 'rm -f "$reqs"; rm -rf "$STAGE"' EXIT

while read -r kind path rest; do
    case "$kind" in
        ''|'#'*) continue ;;
        min) min=$path ;;
        require) printf '%s\n' "$path" >>"$reqs" ;;
        source|local) entries=$((entries + 1)) ;;
        *) echo "export: unknown allowlist line"; exit 1 ;;
    esac
done <"$ALLOW"

[ "$entries" -gt 0 ] || { echo "export: allowlist is empty"; exit 1; }
[ "$entries" -ge "$min" ] || { echo "export: allowlist has $entries entries, minimum $min"; exit 1; }
[ -s "$reqs" ] || { echo "export: allowlist declares no required paths"; exit 1; }

while read -r kind path rest; do
    case "$kind" in
        source) from=$SRC/$path ;;
        local) from=$HERE/$path ;;
        *) continue ;;
    esac
    case "$path" in
        /*|*..*) echo "export: unsafe path in allowlist"; exit 1 ;;
    esac
    [ -f "$from" ] || { echo "export: listed file missing: $path"; exit 1; }
    mkdir -p "$STAGE/$(dirname "$path")"
    cp "$from" "$STAGE/$path"
done <"$ALLOW"

while read -r req; do
    [ -s "$STAGE/$req" ] || { echo "export: required path missing or empty: $req"; exit 1; }
done <"$reqs"

rc=0
python3 -I "$GATE" "$STAGE" || rc=$?
[ "$rc" -eq 0 ] || { echo "export: leakgate rc=$rc, nothing exported"; exit "$rc"; }

rm -rf "$OUT"
mkdir -p "$OUT"
cp -R "$STAGE"/. "$OUT"/
git -C "$OUT" init -q -b main
git -C "$OUT" config user.name "$(git -C "$HERE" config user.name)"
git -C "$OUT" config user.email "$(git -C "$HERE" config user.email)"
git -C "$OUT" config commit.gpgsign false
git -C "$OUT" add -A
git -C "$OUT" commit -q -m "chore: initial export"
echo "export: $entries files, 1 commit in $OUT"
