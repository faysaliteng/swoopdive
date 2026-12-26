#!/bin/bash
# What a person does while SwoopDive works: "Stop", Escape twice, the hand on the mouse, a card that asks, writing on in another program.
out=$1; if [ "${2:-}" != in ]; then PERSON=1 COMPOSE=1 exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
export DRAGGED="$out/a dropped file.txt"; echo 'made up' > "$DRAGGED"; "$TESTWIN" "$out/record.jsonl" 'Swoop Test' "$DRAGGED" & tw=$!; sleep 2; w=$(xdotool search --name '^Swoop Test$' | tail -1); eval "$(xdotool getwindowgeometry --shell "$w")"
. "$ROOT/tiny/test/lin/sound.sh"; command -v pulseaudio >/dev/null && { gst-launch-1.0 -q audiotestsrc wave=ticks volume=0.8 num-buffers=430 ! audioconvert ! audioresample ! wavenc ! filesink location="$out/ticks.wav"; (while paplay --device=made_up "$out/ticks.wav" 2>/dev/null; do :; done) & tone=$!; }
export RECORD="$out/record.jsonl" FIELD="[$((X + 200)),$((Y + 58))]" LIMIT=180000 WAIT=700 SWOOPDIVE_TRACE=1 APP_NAME=swooptest TASK=none INSIDE="$ROOT/tiny/test/lin/inside-hands.js"; echo "the field lies at $FIELD"
export LINES='click Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\ndone Counted | It is counted.' LINES_SEND='click Send message\ndone Sent | It is sent.'
node "$ROOT/tiny/test/lin/drive.js" "$APP" "$out"; code=$?; echo '-- the record of the window itself'; tail -40 "$out/record.jsonl"; kill $tw ${tone:-} 2>/dev/null; pulseaudio --kill 2>/dev/null; exit $code
