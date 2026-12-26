#!/usr/bin/env bash
# Every Rust part in tiny/crates with its tests, one after the other, and at the end what did not work. The parts have a workspace each, and share what they have built.
#   bash tiny/pack/test/crates.sh [<name> …]
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.."; ROOT="$PWD"; export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$ROOT/tiny/target}"; bad=; n=0; LOG="$(mktemp)"
for c in ${@:-$(ls tiny/crates)}; do
  [ -f "tiny/crates/$c/Cargo.toml" ] || { echo "$c is no part" >&2; bad="$bad $c"; continue; }
  echo; echo "==== $c"; n=$((n + 1)); lock=--locked
  # the examples are built first and by name: some tests start them, and leave themselves out where they are not
  (cd "tiny/crates/$c" && { [ ! -d examples ] || cargo build $lock --examples; } && cargo test $lock --no-fail-fast) 2>&1 | tee -a "$LOG" || bad="$bad $c"
done
echo; [ $n -gt 0 ] || { echo 'there is no part'; exit 1; }
if [ -n "$bad" ]; then echo "NOT OK:$bad" | tee -a "$LOG"; [ -z "${GITHUB_ACTIONS:-}" ] || node tiny/pack/together.js told "$LOG" 'Rust parts'; exit 1; fi; echo "all $n parts are in order"
