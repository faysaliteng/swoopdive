# For the tests on Linux, read with ".": a computer whose microphone hears what is played into "made_up". The web view leaves out the monitor of a loudspeaker, as it should, so the microphone is a source of its own behind it.
if command -v pulseaudio >/dev/null; then
  export XDG_RUNTIME_DIR="${DESK_DIR:-/tmp}/run"; mkdir -p "$XDG_RUNTIME_DIR"; chmod 700 "$XDG_RUNTIME_DIR"
  pulseaudio --daemonize=yes --exit-idle-time=-1 --disallow-exit -n -L 'module-native-protocol-unix' -L 'module-null-sink sink_name=made_up' -L 'module-remap-source master=made_up.monitor source_name=made_up_mic source_properties=device.description=Microphone' 2>&1 | grep -v 'root' | head -3
  pactl set-default-source made_up_mic; pactl set-default-sink made_up; pactl list short sources; gst-inspect-1.0 pulsesrc 2>/dev/null | grep -m1 Version || echo 'GStreamer has no part for PulseAudio here'
fi
