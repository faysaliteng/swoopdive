# For the tests on Linux, read with ".": a computer whose microphone hears what is played into "made_up". The web view leaves out the monitor of a loudspeaker, as it should, and so does the app, so the microphone is a source of its own behind it.
# With PIPEWIRE=1 it is PipeWire, as on the desktops of today, which speaks PulseAudio's language; when that does not come up here it is said, and PulseAudio itself is taken.
if command -v pulseaudio >/dev/null; then
  export XDG_RUNTIME_DIR="${DESK_DIR:-/tmp}/run"; mkdir -p "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"; piped=
  if [ "${PIPEWIRE:-}" = 1 ] && command -v pipewire-pulse >/dev/null; then
    pipewire >"${DESK_LOG:-/tmp}/pipewire.txt" 2>&1 & piped="$!"; sleep 1; wireplumber >"${DESK_LOG:-/tmp}/wireplumber.txt" 2>&1 & piped="$piped $!"; pipewire-pulse >"${DESK_LOG:-/tmp}/pipewire-pulse.txt" 2>&1 & piped="$piped $!"
    for _ in $(seq 50); do timeout 2 pactl info 2>/dev/null | grep -q PipeWire && break; sleep 0.2; done
    if pactl load-module module-null-sink sink_name=made_up >/dev/null 2>&1 && pactl load-module module-remap-source master=made_up.monitor source_name=made_up_mic source_properties=device.description=Microphone >/dev/null 2>&1; then sleep 1; else echo 'PipeWire does not come up here'; kill $piped 2>/dev/null; piped=; sleep 1; fi
  fi
  [ -n "$piped" ] || pulseaudio --daemonize=yes --exit-idle-time=-1 --disallow-exit -n -L 'module-native-protocol-unix' -L 'module-null-sink sink_name=made_up' -L 'module-remap-source master=made_up.monitor source_name=made_up_mic source_properties=device.description=Microphone' 2>&1 | grep -v 'root' | head -3
  pactl set-default-source made_up_mic; pactl set-default-sink made_up; pactl list short sources; pactl info | grep -E 'Server Name|Default Source'; gst-inspect-1.0 pulsesrc 2>/dev/null | grep -m1 Version || echo 'GStreamer has no part for PulseAudio here'
fi
