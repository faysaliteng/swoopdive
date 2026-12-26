#!/bin/bash
# In Kali's official container, as root, once: which of the libraries that the app needs Kali has, and under which name; then the app from its .deb and as an AppImage on Kali's own desktop (Xfce's
# window manager with its compositor), as the user kali and as root. Everything comes from Kali's own packages.
#   docker run --rm --privileged -v "$PWD:/w" kalilinux/kali-rolling bash /w/tiny/test/lin/kali.sh /w/packages /w/out
set -u; packages=$1; out=$2; export DEBIAN_FRONTEND=noninteractive; mkdir -p "$out"; apt-get update -q >/dev/null || exit 1; grep PRETTY /etc/os-release
echo '-- what the package asks for, and what Kali has'; dpkg-deb -f "$packages"/*.deb Depends Recommends; for p in libc6 libwebkit2gtk-4.1-0 libgtk-3-0t64 libssl3t64 libayatana-appindicator3-1 libappindicator3-1 libxtst6 xdg-utils libatspi2.0-0t64; do printf '%s: ' "$p"; apt-cache policy "$p" | awk '/Candidate/{print $2}' | grep . || echo 'Kali does not have it'; done
apt-get install -yq "$packages"/*.deb > "$out/install.txt" 2>&1; code=$?; tail -4 "$out/install.txt"; [ $code = 0 ] || { echo 'WRONG: the .deb cannot be installed'; exit 1; }; echo "installed with $(grep -c '^Setting up' "$out/install.txt") packages"
apt-get install -yq xvfb xfwm4 xfce4-panel xfce4-settings xfce4-notifyd dbus dbus-x11 at-spi2-core x11-utils x11-xserver-utils xdotool imagemagick gnome-keyring procps fuse3 >/dev/null 2>&1; id kali >/dev/null 2>&1 || useradd -m -s /bin/bash kali; chmod +x "$packages"/*.AppImage "$packages"/swoop*
deb=$(grep -h '^Exec=' /usr/share/applications/swoopdive*.desktop | head -1 | sed 's/^Exec=//;s/ .*//;s/"//g'); image=$(ls "$packages"/*.AppImage); bad=
try() { # <name> <user> <program>
  echo; echo "######## $1"; mkdir -p "$out/$1/desk"; chown -R "$2" "$out/$1"; runuser -u "$2" -- env HOME="$(getent passwd "$2" | cut -d: -f6)" WM=xfwm4 DESKTOP=XFCE COMPOSE=0 PACKED="$3" TESTWIN="$packages/swooptest" DESK_LOG="$out/$1/desk" bash /w/tiny/test/lin/try-packed.sh "$out/$1" 2>&1 | tee "$out/$1/said.txt"; [ "${PIPESTATUS[0]}" = 0 ] || bad="$bad $1"; }
try kali-deb kali "$deb"; try root-deb root "$deb"; try kali-image kali "$image"; try root-image root "$image"; chmod -R a+rwX "$out"; [ -z "$bad" ] || { echo "NOT OK:$bad"; exit 1; }
