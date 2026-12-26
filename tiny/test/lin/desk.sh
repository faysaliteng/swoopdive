#!/bin/bash
# A Linux desktop of its own for the tests of the Rust app: an X server in memory, a window manager, a keyring that is open, and a compositor when COMPOSE=1.
#   WM=openbox|xfwm4|metacity|…  COMPOSE=1  SCREEN=1440x900  KEYRING=open|new|none  PERSON=1 (a keyboard and a mouse of a person's: person.js speaks through $PERSON_AT)  bash tiny/test/lin/desk.sh <command> [arguments]
# Unlike scripts/linux-desk.sh nothing that is said is lost: what the services say lies in $DESK_LOG.
set -u
if [ "${1:-}" = --inside ]; then
  shift; log=$DESK_LOG; ${WM:-openbox} >"$log/wm.txt" 2>&1 & wm=$!; co=; ring=
  if [ "${KEYRING:-open}" != none ]; then
    way=--unlock; [ "${KEYRING:-open}" != new ] || way=; mkdir -p "$DESK_DIR/data" "$DESK_DIR/run"; chmod 700 "$DESK_DIR/run"
    printf 'only for this test' | XDG_DATA_HOME="$DESK_DIR/data" gnome-keyring-daemon --foreground --components=secrets --control-directory="$DESK_DIR/run" $way >"$log/keyring.txt" 2>&1 & ring=$!
    for _ in $(seq 50); do dbus-send --session --print-reply --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.NameHasOwner string:org.freedesktop.secrets 2>/dev/null | grep -q true && break; sleep 0.1; done
  fi
  for _ in $(seq 100); do xprop -root _NET_SUPPORTING_WM_CHECK 2>/dev/null | grep -q 'window id' && break; sleep 0.1; done
  if [ "${COMPOSE:-0}" = 1 ]; then picom --backend xrender --no-fading-openclose >"$log/compositor.txt" 2>&1 & co=$!; sleep 1; fi
  xsetroot -solid '#3a6ea5' 2>/dev/null; code=0; "$@" || code=$?; kill $wm $co $ring 2>/dev/null; exit $code
fi
dir=$(mktemp -d); export DESK_DIR="$dir" DESK_LOG="${DESK_LOG:-$dir}"; mkdir -p "$DESK_LOG"; : > "$dir/number"
if [ "${PERSON:-0}" = 1 ]; then
  export PERSON_AT="$dir/person"; vnc=$(command -v Xtigervnc || command -v Xvnc) || { echo 'no Xvnc here'; exit 1; }
  "$vnc" -displayfd 3 -geometry "${SCREEN:-1440x900}" -depth 24 -SecurityTypes None -rfbport -1 -rfbunixpath "$PERSON_AT" -AcceptSetDesktopSize=0 -nolisten tcp 3>"$dir/number" 2>"$DESK_LOG/x.txt" & server=$!
else Xvfb -displayfd 3 -screen 0 "${SCREEN:-1440x900}x24" -nolisten tcp 3>"$dir/number" 2>"$DESK_LOG/x.txt" & server=$!; fi; trap 'kill $server 2>/dev/null; rm -rf "$dir"' EXIT
for _ in $(seq 100); do [ -s "$dir/number" ] && break; sleep 0.1; done; [ -s "$dir/number" ] || { echo 'the X server did not start'; cat "$DESK_LOG/x.txt"; exit 1; }
unset WAYLAND_DISPLAY; code=0; DISPLAY=":$(cat "$dir/number")" XDG_SESSION_TYPE=x11 XDG_CURRENT_DESKTOP="${DESKTOP:-openbox}" dbus-run-session -- bash "$0" --inside "$@" || code=$?; exit $code
