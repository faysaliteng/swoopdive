#!/bin/bash
# Everything that is tried on Linux from the source, one after the other; each try on a new desktop. What came of it lies in <folder>.
#   bash tiny/test/lin/all.sh <folder> [<name of a try> …]
set -u
OUT=$(cd "$1" && pwd); shift; HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd); export OUT ROOT APP="${APP:-$ROOT/tiny/target/debug/swoopdive}" TESTWIN="$ROOT/tiny/target/debug/swooptest"
tries=${*:-start job hands wayland}; bad=
for t in $tries; do echo; echo "######## $t"; mkdir -p "$OUT/$t"; DESK_LOG="$OUT/$t/desk" bash "$HERE/try-$t.sh" "$OUT/$t" 2>&1 | tee "$OUT/$t/said.txt" | grep -v '^ ' | cut -c1-400 | tail -${LINES_EACH:-120}; [ "${PIPESTATUS[0]}" = 0 ] || bad="$bad $t"; done
echo; if [ -n "$bad" ]; then echo "NOT OK:$bad"; exit 1; fi; echo 'all tries are in order'
