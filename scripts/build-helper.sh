#!/usr/bin/env bash
# Builds the macOS helper (native/computer-helper-mac/AkronComputerHelper.swift) into build/computer-helper/.
# Universal (arm64 + x86_64) when both slices build, else the host architecture; ad-hoc signed.
# With --release (the npm package, scripts/prepack.js) both slices and the signature are a must.
# Needs the Xcode Command Line Tools (xcode-select --install).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$ROOT/native/computer-helper-mac/AkronComputerHelper.swift"
MORE=("$ROOT/native/computer-helper-mac/OneWindow.swift" "$ROOT/native/computer-helper-mac/Record.swift" "$ROOT/native/computer-helper-mac/Shoot.swift" "$ROOT/native/computer-helper-mac/Line.swift")
OUT_DIR="$ROOT/build/computer-helper"
OUT="$OUT_DIR/akron-computer-helper"
RELEASE=0; [[ "${1:-}" == "--release" ]] && RELEASE=1

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "[computer-helper] not macOS: SwoopDive runs on macOS only for now"
  exit 1
fi
if ! command -v swiftc >/dev/null 2>&1; then
  echo "[computer-helper] swiftc not found (install Xcode Command Line Tools)"
  exit 1
fi

mkdir -p "$OUT_DIR"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/akron-helper.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

# ScreenCaptureKit is weak-linked: the binary still loads on macOS 11/12.0, where `watch_start` answers "unsupported".
FLAGS=(-O -whole-module-optimization -swift-version 5 -framework AppKit -framework ApplicationServices -framework Carbon -framework CoreMedia -framework CoreVideo -Xlinker -weak_framework -Xlinker ScreenCaptureKit -framework Vision
  -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __info_plist -Xlinker "$ROOT/native/computer-helper-mac/Info.plist")
# Of several files only the one named main.swift may hold the program itself; compiled as one module, so nothing gets slower.
cp "$SRC" "$TMP/main.swift"
slices=()
for arch in arm64 x86_64; do
  if swiftc "${FLAGS[@]}" -target "${arch}-apple-macos11" "$TMP/main.swift" "${MORE[@]}" -o "$TMP/helper-$arch" 2>"$TMP/err-$arch.txt"; then
    slices+=("$TMP/helper-$arch")
  else
    echo "[computer-helper] $arch slice did not build:"; sed 's/^/  /' "$TMP/err-$arch.txt" | head -20
  fi
done
if [[ ${#slices[@]} -eq 0 ]]; then
  echo "[computer-helper] build failed" >&2
  exit 1
fi
if [[ $RELEASE -eq 1 && ${#slices[@]} -lt 2 ]]; then
  echo "[computer-helper] not universal: a release needs arm64 and x86_64" >&2
  exit 1
fi
if [[ ${#slices[@]} -gt 1 ]]; then
  lipo -create "${slices[@]}" -output "$OUT"
else
  cp "${slices[0]}" "$OUT"
fi
chmod 755 "$OUT"
codesign --force --sign - "$OUT" >/dev/null 2>&1 || [[ $RELEASE -eq 0 ]] || { echo "[computer-helper] could not be signed" >&2; exit 1; }
echo "[computer-helper] built $OUT ($(lipo -archs "$OUT" 2>/dev/null || echo host)) version $("$OUT" --version)"
# The microphone for calls lies beside it: "SwoopDive Voice", which the user can install from the window.
voice="$(cd "$(dirname "$0")/.." && pwd)/build/voice-mac"; mkdir -p "$voice"; bash "$(dirname "$0")/../native/voice-mac/build.sh" "$voice" >/dev/null
codesign --force --sign - "$voice/SwoopDive Voice.driver" >/dev/null 2>&1 || true; echo "[computer-helper] built $voice/SwoopDive Voice.driver"
