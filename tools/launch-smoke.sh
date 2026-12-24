#!/usr/bin/env bash
# Real launch smoke (test/smoke/launch.smoke.js): Java, NeoForge, the pack of SMOKE_ENV (default
# the Test slot) and Minecraft up to the title screen, in a temporary data root, on a private Xvfb
# display. Run before handing a launch change to the owner:
#   make smoke                      # fresh data root
#   SMOKE_DNS_FAULT_MS=5000 SMOKE_ROOT=<root of a previous run> make smoke
# Env: SMOKE_OUT (logs), SMOKE_ROOT (data root, reused to skip downloads), SMOKE_ENV,
#      SMOKE_PACK_CONFIG_URL (another Provisioning config/ folder), SMOKE_DNS_FAULT_MS, SMOKE_USE_DISPLAY=1 (use $DISPLAY instead of Xvfb).
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
out=${SMOKE_OUT:-$(mktemp -d -t arffornia-smoke-XXXXXX)}
root=${SMOKE_ROOT:-$out/smoke-data}
case "$root" in *smoke*) ;; *) echo "SMOKE_ROOT must contain 'smoke': $root" >&2; exit 2 ;; esac
mkdir -p "$out" "$root"
export XDG_DATA_HOME="$root" SMOKE_LOG="$out/launcher.log" SMOKE_SCREENSHOT="$out/title-screen.png"
: > "$SMOKE_LOG"

if [ -e /etc/NIXOS ]; then
  # The JRE and the LWJGL natives are generic Linux binaries: they need nix-ld and these libraries.
  libs=$(nix build --no-link --print-out-paths "$repo#game-libs")
  export LD_LIBRARY_PATH="$libs/lib:/run/opengl-driver/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

xvfb_pid=""
cleanup() {
  # Anchored on the JRE path so it only matches the game, never a shell that mentions the root.
  pkill -f -- "^$root/arffornia/java/" 2>/dev/null || true
  [ -n "$xvfb_pid" ] && kill "$xvfb_pid" 2>/dev/null || true
}
trap cleanup EXIT

if [ -z "${SMOKE_USE_DISPLAY:-}" ]; then
  command -v Xvfb >/dev/null || { echo "Xvfb not found (nix shell nixpkgs#xvfb)" >&2; exit 2; }
  display=99
  while [ -e "/tmp/.X11-unix/X$display" ] || [ -e "/tmp/.X$display-lock" ]; do display=$((display + 1)); done
  Xvfb ":$display" -screen 0 1280x800x24 +extension GLX -nolisten tcp >"$out/xvfb.log" 2>&1 &
  xvfb_pid=$!
  export DISPLAY=":$display"
  sleep 1
fi

echo "smoke: logs in $out, data root $root, display $DISPLAY" >&2
cd "$repo"
status=0
npx --no-install vitest run --config vitest.smoke.config.cjs || status=$?
latest="$root/arffornia/game/logs/latest.log"
[ -f "$latest" ] && cp "$latest" "$out/game-latest.log"
echo "smoke: exit $status, logs in $out" >&2
exit "$status"
