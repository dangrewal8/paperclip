#!/usr/bin/env bash
# Installs paperclip git hooks into the local clone's hooks dir.
#
# Idempotent — running twice is a no-op when hooks are unchanged.
# Run once after fresh clone, or after pulling new hook scripts.

set -euo pipefail

REPO_ROOT="$(git rev-parse --show-toplevel)"

# Submodules use a gitlink file (`.git` is not a directory). Resolve the
# real hooks dir via `git rev-parse`.
HOOKS_DST="$(git rev-parse --git-path hooks)"
[ -n "$HOOKS_DST" ] || HOOKS_DST="$REPO_ROOT/.git/hooks"

HOOKS_SRC="$REPO_ROOT/scripts/hooks"

if [ ! -d "$HOOKS_SRC" ]; then
  echo "install-hooks: no hooks source at $HOOKS_SRC; nothing to install"
  exit 0
fi

mkdir -p "$HOOKS_DST"

for src in "$HOOKS_SRC"/*; do
  [ -f "$src" ] || continue
  name="$(basename "$src")"
  case "$name" in
    *.sample) continue ;;
    *.md) continue ;;
  esac
  dst="$HOOKS_DST/$name"
  if [ -f "$dst" ] && cmp -s "$src" "$dst"; then
    echo "install-hooks: $name already up to date"
    continue
  fi
  cp "$src" "$dst"
  chmod +x "$dst"
  echo "install-hooks: installed $name"
done

echo "install-hooks: done. Hooks live in $HOOKS_DST"
