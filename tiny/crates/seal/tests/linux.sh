#!/bin/sh
# The tests of this crate on Linux, in a session of their own with a keyring of their own: sh tests/linux.sh <electron>
# Needs dbus, gnome-keyring and xvfb. The keyring lies in a folder that is thrown away.
set -e
if [ -z "$SEAL_SESSION" ]; then exec env SEAL_SESSION=1 SEAL_ELECTRON="$1" XDG_CURRENT_DESKTOP=GNOME XDG_DATA_HOME="$(mktemp -d)" dbus-run-session -- xvfb-run -a sh "$0"; fi
cd "$(dirname "$0")/.."
printf 'made-up' | gnome-keyring-daemon --unlock --components=secrets > /dev/null
cargo build --examples && cargo test -- --nocapture --test-threads=1
