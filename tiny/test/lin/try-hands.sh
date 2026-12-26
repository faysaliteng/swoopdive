#!/bin/bash
# What a person does while SwoopDive works: "Stop", Escape twice, the hand on the mouse, a card that asks, writing on in another program.
out=$1; if [ "${2:-}" != in ]; then PERSON=1 COMPOSE=1 exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
export DRAGGED="$out/a dropped file.txt"; echo 'made up' > "$DRAGGED"; "$TESTWIN" "$out/record.jsonl" 'Swoop Test' "$DRAGGED" & tw=$!; sleep 2; w=$(xdotool search --name '^Swoop Test$' | tail -1); eval "$(xdotool getwindowgeometry --shell "$w")"
if command -v pulseaudio >/dev/null; then # a made-up microphone: what is played into it is heard
  export XDG_RUNTIME_DIR="${DESK_DIR:-/tmp}/run"; mkdir -p "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"; pulseaudio --daemonize=yes --exit-idle-time=-1 --disallow-exit -n -L 'module-native-protocol-unix' -L 'module-null-sink sink_name=made_up' 2>&1 | head -3; pactl set-default-source made_up.monitor; pactl list short sources; gst-launch-1.0 -q audiotestsrc wave=ticks volume=0.8 ! audioconvert ! pulsesink device=made_up > "$out/tone.txt" 2>&1 & tone=$!
fi
export RECORD="$out/record.jsonl" FIELD="[$((X + 200)),$((Y + 58))]" LIMIT=180000 WAIT=700 SWOOPDIVE_TRACE=1 APP_NAME=swooptest TASK=none INSIDE="$ROOT/tiny/test/lin/inside-hands.js"; echo "the field lies at $FIELD"
export LINES='click Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\nclick Count up\ndone Counted | It is counted.' LINES_SEND='click Send message\ndone Sent | It is sent.'
node "$ROOT/tiny/test/lin/drive.js" "$APP" "$out"; code=$?; echo '-- the record of the window itself'; tail -40 "$out/record.jsonl"; kill $tw ${tone:-} 2>/dev/null; pulseaudio --kill 2>/dev/null; exit $code
