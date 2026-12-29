#!/usr/bin/env bash
# Copies the website's progression viewer (packages/progression-graph/src) into the launcher.
# Usage: tools/sync-progression-graph.sh <path to an Arffornia_Website checkout>
set -euo pipefail

website="${1:?usage: $0 <Arffornia_Website checkout>}"
src="$website/packages/progression-graph/src"
dest="$(cd "$(dirname "$0")/.." && pwd)/src/renderer/src/vendor/progression-graph"
files=(index.ts view.ts state.ts search.ts tags.ts icons.ts i18n.ts layout.ts types.ts beacon.ts names.ts text.ts style.css)

[ -f "$src/view.ts" ] || { echo "no progression viewer in $src" >&2; exit 1; }
for f in "${files[@]}"; do cp "$src/$f" "$dest/$f"; done
commit="$(git -C "$website" rev-parse HEAD)"
sed -i "s/^Source commit: .*/Source commit: $commit/" "$dest/README.md"
echo "Synced from $commit. Check elkjs in package.json matches the website's version."
