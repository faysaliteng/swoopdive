#!/bin/bash
# In Kali's official container, as root: the app from its source (built outside) on Kali's web view and desktop. Is the box whole after it has grown, and with which kind of drawing? Only looked at, nothing is judged here.
#   docker run --rm --privileged -v "$PWD:$PWD" -w "$PWD" kalilinux/kali-rolling bash tiny/test/lin/kali-box.sh <folder>
set -u; out=$1; export DEBIAN_FRONTEND=noninteractive; mkdir -p "$out"; apt-get update -q >/dev/null || exit 1
apt-get install -yq libwebkit2gtk-4.1-0 libayatana-appindicator3-1 libxtst6 xdg-utils nodejs tigervnc-standalone-server xvfb xfwm4 xfce4-settings openbox picom dbus dbus-x11 at-spi2-core x11-utils x11-xserver-utils xdotool xclip imagemagick gnome-keyring procps >/dev/null 2>&1; dpkg-query -W libwebkit2gtk-4.1-0 xfwm4; id kali >/dev/null 2>&1 || useradd -m -s /bin/bash kali; chown -R kali "$out"
ROOT=$PWD; export ROOT
look() { # <kind> <window manager> <compositor of its own> <variables …>
  local k=$1 wm=$2 co=$3; shift 3; mkdir -p "$out/$k"; chown -R kali "$out/$k"; echo; echo "######## $k ($wm)"
  timeout 100 runuser -u kali -- env HOME=/home/kali ROOT="$ROOT" WM="$wm" COMPOSE="$co" DESKTOP=XFCE PERSON=1 KIND="$k" DESK_LOG="$out/$k" SWOOPDIVE_TRACE=1 LIMIT=80000 WAIT=500 APP_NAME=swooptest INSIDE="$ROOT/tiny/test/lin/inside-box.js" \
    LINES='click Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\ndone Counted | It is counted.' "$@" \
    bash "$ROOT/tiny/test/lin/desk.sh" bash -c '"$ROOT/tiny/target/debug/swooptest" "$DESK_LOG/record.jsonl" "Swoop Test" & tw=$!; sleep 1.5; node "$ROOT/tiny/test/lin/drive.js" "$ROOT/tiny/target/debug/swoopdive" "$DESK_LOG"; kill $tw' 2>&1 | tee "$out/$k/said.txt" | grep -E "^$k|WRONG|web view|over:"; }
# Xfce's compositor waits for the clock of the screen; Xvnc's goes very slowly as long as nobody watches, and every picture is then about a second old (seen: "clock"). A real screen has no such clock: so it is told not to wait.
look now "xfwm4 --vblank=off" 0; look again "xfwm4 --vblank=off" 0; look gpu "xfwm4 --vblank=off" 0 WEBKIT_SKIA_ENABLE_CPU_RENDERING=0; look clock xfwm4 0; look calm "xfwm4 --compositor=off" 0
chmod -R a+rwX "$out"
