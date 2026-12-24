#!/usr/bin/env bash
# Copies the website's palette and shared styles (public/css) into the launcher.
# Usage: tools/sync-site-theme.sh <path to an Arffornia_Website checkout>
set -euo pipefail

website="${1:?usage: $0 <Arffornia_Website checkout>}"
src="$website/public/css"
dest="$(cd "$(dirname "$0")/.." && pwd)/src/renderer/src/assets/site"

[ -f "$src/theme.css" ] || { echo "no theme.css in $src" >&2; exit 1; }
cp "$src/theme.css" "$src/ui.css" "$src/pages/badges.css" "$dest/"
sed 's#url("../../images/screenshots1920x1080/old_spawn.png")#url("./img/old_spawn.jpg")#' "$src/pages/profile.css" > "$dest/profile.css"
# The launcher places its scenes itself (launcher.css), so the site's framing between phone and wide screens stays out.
sed '/^\/\* Between the phone layout and wide screens/,/^@media (max-width: 1100px)/{/^@media (max-width: 1100px)/!d}' "$src/pages/home.css" > "$dest/home.css"
echo "Synced from $(git -C "$website" rev-parse HEAD)."
