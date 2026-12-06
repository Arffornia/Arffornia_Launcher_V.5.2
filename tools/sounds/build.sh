#!/usr/bin/env bash
# Regenerates src/renderer/src/assets/sounds/*.ogg from tools/sounds/generate-ui-sounds.py.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
python3 "$root/tools/sounds/generate-ui-sounds.py" "$tmp"
for wav in "$tmp"/*.wav; do
  name=$(basename "$wav" .wav)
  nix shell nixpkgs#ffmpeg -c ffmpeg -loglevel error -y -i "$wav" -map_metadata -1 -c:a libvorbis -q:a 4 \
    "$root/src/renderer/src/assets/sounds/$name.ogg"
done
