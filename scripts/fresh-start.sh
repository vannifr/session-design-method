#!/bin/sh
set -eu
usage() { echo "usage: LEAKGATE_TERMS=<terms-file> scripts/fresh-start.sh <target-dir>" >&2; exit 2; }
[ $# -eq 1 ] || usage
[ -n "${LEAKGATE_TERMS:-}" ] || { echo "LEAKGATE_TERMS is required" >&2; exit 2; }
SRC=$(git rev-parse --show-toplevel)
TARGET=$1
if [ -e "$TARGET" ] && [ -n "$(ls -A "$TARGET" 2>/dev/null)" ]; then
  echo "target exists and is not empty: $TARGET" >&2
  exit 2
fi
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
git clone --quiet --no-hardlinks "$SRC" "$WORK/clone"
mkdir -p "$TARGET"
TARGET=$(cd "$TARGET" && pwd)
(cd "$WORK/clone" && tar --exclude=.git -cf - .) | (cd "$TARGET" && tar -xf -)
cd "$TARGET"
git init --quiet --initial-branch=main
git config user.name vannifr
git config user.email 91731916+vannifr@users.noreply.github.com
git add -A
git commit --quiet -m "chore: initial public release candidate"
python3 -I scripts/leakgate.py --history .
echo "fresh history ready in $TARGET; nothing was pushed"
