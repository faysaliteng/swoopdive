#!/bin/bash
# Builds "SwoopDive Voice.driver" for both kinds of Mac into the folder given.
set -euo pipefail; cd "$(dirname "$0")"; out="${1:?where to}/SwoopDive Voice.driver"; mkdir -p "$out/Contents/MacOS"
xcrun clang -O2 -Wall -Wextra -Wno-unused-parameter -Werror -std=c17 -bundle -fvisibility=hidden -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework CoreAudio -framework CoreFoundation voice.c -o "$out/Contents/MacOS/SwoopDiveVoice"
cp Info.plist "$out/Contents/Info.plist"; plutil -lint -s "$out/Contents/Info.plist"; echo "$out"
