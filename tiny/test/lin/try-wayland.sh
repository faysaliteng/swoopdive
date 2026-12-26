#!/bin/bash
# The app on a desktop with Wayland (sway without a screen, with its X11 layer). There SwoopDive can neither see nor press anything, and has to say so; its own windows stay usable.
out=$1
if [ "${2:-}" != in ]; then
  run=$(mktemp -d); chmod 700 "$run"; mkdir -p "$out/desk"; printf 'output HEADLESS-1 resolution 1440x900 position 0,0 bg #3a6ea5 solid_color\nxwayland force\nexec bash "%s" "%s" in > "%s/inside.txt" 2>&1; swaymsg exit\n' "$(readlink -f "$0")" "$out" "$out" > "$run/conf"
  sed -i 's/^exec \(.*\); swaymsg exit$/exec sh -c '"'"'\1; swaymsg exit'"'"'/' "$run/conf"
  unset DISPLAY; XDG_RUNTIME_DIR="$run" WLR_BACKENDS=headless WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER=pixman XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=sway timeout 150 dbus-run-session -- sway -c "$run/conf" > "$out/desk/sway.txt" 2>&1; tail -5 "$out/desk/sway.txt"
  cat "$out/inside.txt"; rm -rf "$run"; [ -s "$out/result.json" ] && ! grep -q WRONG "$out/inside.txt"; exit
fi
for _ in $(seq 50); do xprop -root >/dev/null 2>&1 && break; sleep 0.1; done; echo "Wayland $WAYLAND_DISPLAY, X layer $DISPLAY"; "$TESTWIN" "$out/record.jsonl" 'Swoop Test' & tw=$!; sleep 1
LIMIT=80000 SWOOPDIVE_TRACE=1 APP_NAME=swooptest TASK=none LINES='click Count up\ndone Counted | It is counted.' INSIDE="$ROOT/tiny/test/lin/inside-wayland.js" node "$ROOT/tiny/test/lin/drive.js" "$APP" "$out"; echo '-- the record of the window itself'; cat "$out/record.jsonl"; kill $tw 2>/dev/null
