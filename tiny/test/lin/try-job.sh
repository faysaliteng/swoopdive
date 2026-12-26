#!/bin/bash
# A job from beginning to end with a made-up AI, in the small window that keeps its own record.
out=$1; if [ "${2:-}" != in ]; then COMPOSE=1 exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
"$TESTWIN" "$out/record.jsonl" 'Swoop Test' & tw=$!; sleep 2; export SEEN=1 LIMIT=90000 SWOOPDIVE_TRACE=1 APP_NAME=swooptest TASK='Count up twice, write Pelican and keep it'
export LINES='click Count up\nclick Count up\nclick A word\ntype Pelican\nclick Keep it\ndone Kept: Pelican | It is kept.' INSIDE="$ROOT/tiny/test/lin/inside.js"
node "$ROOT/tiny/test/lin/drive.js" "$APP" "$out"; code=$?; echo '-- the record of the window itself'; cat "$out/record.jsonl"; import -window root "$out/end.png"; kill $tw 2>/dev/null
grep -q '"e":"kept","v":"Pelican"' "$out/record.jsonl" && grep -q '"e":"count","v":"2"' "$out/record.jsonl" && [ $code = 0 ]
