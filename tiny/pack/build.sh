#!/usr/bin/env bash
# Builds what goes into a package: the app, the program that hears and speaks, and on Windows the helper of the installer. On that system itself (a Mac builds for both of its processors).
#   tiny/pack/build.sh app     [x64|arm64]     engine.js, licenses-rust.txt, SwoopDive, swoopdive-speech, swoopdive-setup
#   tiny/pack/build.sh apart   [x64|arm64]     the real app as a build for tests, SwoopDive-apart: with SWOOPDIVE_APP_DATA it keeps to that folder, and it can never go out
#   tiny/pack/build.sh trial   [x64|arm64]     only the made-up app of the tests, and swoopdive-setup
# Everything is laid into tiny/built/<arch>/. No path of this computer stays in the programs, and nothing newer than macOS 13.3 or glibc of this system is asked for.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; WHAT="${1:-app}"
case "$(uname -m)" in arm64 | aarch64) HERE=arm64 ;; *) HERE=x64 ;; esac
case "$(uname -s)" in Darwin) OS=apple-darwin ;; Linux) OS=unknown-linux-gnu ;; MINGW* | MSYS* | CYGWIN*) OS=pc-windows-msvc; case "${PROCESSOR_ARCHITEW6432:-${PROCESSOR_ARCHITECTURE:-}}" in ARM64) HERE=arm64 ;; esac; ROOT="$(cygpath -m "$ROOT")" ;; *) echo "not for this system" >&2; exit 1 ;; esac
ARCH="${2:-$HERE}"; case "$ARCH" in arm64) TRIPLE="aarch64-$OS" ;; x64) TRIPLE="x86_64-$OS" ;; *) echo "x64 or arm64" >&2; exit 2 ;; esac
EXE=; [[ $OS != pc-windows-msvc ]] || EXE=.exe
OUT="$ROOT/tiny/built/$ARCH"; mkdir -p "$OUT"; export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$ROOT/tiny/target}"; CARGO_HOME_="${CARGO_HOME:-$HOME/.cargo}"; [[ -z "$EXE" ]] || CARGO_HOME_="$(cygpath -w "$CARGO_HOME_")"
export MACOSX_DEPLOYMENT_TARGET=13.3
# the separator is one that no path has: folders of users have blanks in them
SEP=$'\x1f'; FLAGS="--remap-path-prefix=$CARGO_HOME_=cargo${SEP}--remap-path-prefix=$ROOT=swoopdive"; if [[ -n "$EXE" ]]; then W="$(cygpath -w "$ROOT")"; FLAGS="$FLAGS${SEP}--remap-path-prefix=$W=swoopdive${SEP}-Ctarget-feature=+crt-static"; fi
export CARGO_ENCODED_RUSTFLAGS="$FLAGS"
# the same for the parts in C: glibc's assert() writes the place of the source file into the program
if [[ -z "$EXE" && "$ROOT$CARGO_HOME_" != *[[:space:]]* ]]; then for v in CFLAGS CXXFLAGS; do export $v="${!v:-} -ffile-prefix-map=$CARGO_HOME_=cargo -ffile-prefix-map=$ROOT=swoopdive"; done; fi
# macOS 27 does not load a library that the compiler has stripped, and the macros of other crates are such libraries: "can't find crate for ..._derive"
export CARGO_PROFILE_RELEASE_BUILD_OVERRIDE_STRIP=none
# tiny/src/main.rs: the folder of the source has no place in a program that goes out
export SWOOPDIVE_PACKED=1
rustup target list --installed 2>/dev/null | grep -qx "$TRIPLE" || rustup target add "$TRIPLE"
one() { # <folder with Cargo.toml> <kind> <name> <name in the package> [more for cargo]
  local dir="$1" kind="$2" name="$3" to="$4"; shift 4; (cd "$dir" && cargo build --locked --release --target "$TRIPLE" "--$kind" "$name" "$@"); local from="$CARGO_TARGET_DIR/$TRIPLE/release/$name$EXE"; [[ $kind != example ]] || from="$CARGO_TARGET_DIR/$TRIPLE/release/examples/$name$EXE"; cp -f "$from" "$OUT/$to$EXE"; ls -l "$OUT/$to$EXE"
}
[[ -z "$EXE" ]] || one "$ROOT/tiny/crates/update" bin swoopdive-setup swoopdive-setup --no-default-features
case "$WHAT" in
  trial) one "$ROOT/tiny/crates/update" example stand-in stand-in --no-default-features ;;
  app | apart)
    F=tauri/custom-protocol; TO=SwoopDive; [[ $WHAT == app ]] || { F=$F,trial; TO=SwoopDive-apart; }
    node "$ROOT/tiny/build.js"; node "$ROOT/tiny/pack/licenses.js" "$TRIPLE"
    one "$ROOT/tiny" bin swoopdive "$TO" --features "$F"
    if [[ -f "$ROOT/tiny/crates/speech/Cargo.toml" ]]; then one "$ROOT/tiny/crates/speech" bin swoopdive-speech swoopdive-speech; else echo "NOTE: tiny/crates/speech is not in this source, so there is no program that hears and speaks" >&2; fi ;;
  *) echo "app, apart or trial" >&2; exit 2 ;;
esac
