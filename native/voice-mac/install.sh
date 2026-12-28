#!/bin/bash
# Puts "SwoopDive Voice" (a microphone made of software) beside the Mac's other sound drivers, or takes it away again: install.sh | install.sh --remove
# Needs the password of an administrator once. The sound of the Mac stops for about a second.
set -euo pipefail; [ "$(id -u)" = 0 ] || { echo "Please start it with sudo."; exit 1; }
to="/Library/Audio/Plug-Ins/HAL/SwoopDive Voice.driver"; from="$(cd "$(dirname "$0")" && pwd)/SwoopDive Voice.driver"
if [ "${1:-}" = "--remove" ]; then rm -rf "/Library/Audio/Plug-Ins/HAL/SwoopDive Voice.driver"; killall coreaudiod; echo "SwoopDive Voice is removed."; exit 0; fi
codesign --verify --strict -R='anchor apple generic and certificate leaf[subject.OU] = "ZRCQ5Y6HF7" and identifier "com.swoopdive.voice"' "$from" || { echo "This is not SwoopDive's own driver. Nothing was changed."; exit 1; }
mkdir -p /Library/Audio/Plug-Ins/HAL; rm -rf "/Library/Audio/Plug-Ins/HAL/SwoopDive Voice.driver"; cp -R "$from" "$to"; chown -R root:wheel "$to"; chmod -R go-w "$to"
killall coreaudiod; for i in 1 2 3 4 5 6 7 8 9 10; do sleep 1; if system_profiler SPAudioDataType 2>/dev/null | grep "SwoopDive Voice" >/dev/null; then echo "SwoopDive Voice is ready."; exit 0; fi; done
echo "It was copied, but the Mac does not show it yet. Please restart the Mac once."
