#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
src="${COMM_RELAY_DATA_SOURCE:-${XDG_CONFIG_HOME:-$HOME/.config}/comm-relay}"
dest="${COMM_RELAY_DATA_DEST:-$repo_root/var/data}"

if [[ ! -d "$src" ]]; then
  echo "Desktop data directory not found: $src" >&2
  exit 1
fi

if [[ -e "$src/comm-relay.db-wal" || -e "$src/comm-relay.db-shm" ]]; then
  echo "Close CommRelay and checkpoint the source database before copying." >&2
  exit 1
fi
mkdir -p "$dest"
shopt -s nullglob dotglob
entries=("$dest"/*)
if (( ${#entries[@]} )); then
  echo "Destination must be empty: $dest" >&2
  exit 1
fi

for name in config.json comm-relay.db; do
  if [[ -f "$src/$name" ]]; then
    cp -f "$src/$name" "$dest/$name"
    echo "copied $name"
  fi
done

if [[ -d "$src/overlay-assets" ]]; then
  mkdir -p "$dest/overlay-assets"
  cp -af "$src/overlay-assets/." "$dest/overlay-assets/"
  count="$(find "$dest/overlay-assets" -maxdepth 1 -type f | wc -l | tr -d ' ')"
  echo "copied overlay-assets ($count files)"
fi

echo "Dev data ready at $dest"
