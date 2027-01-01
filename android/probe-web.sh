#!/usr/bin/env bash
# Are the finger and the keyboard of the own browser real ones for a web page? Measured on a connected emulator with the test build for Google Play.
#   ./gradlew assemblePlayDebug && ./probe-web.sh [folder for the pictures]
# What a finger and a keyboard do has to be real. What a script does must not look real to the page: if it did, this would measure nothing.
set -u
cd "$(dirname "$0")" || exit 1
PKG=com.swoopdive.app.debug; OUT=${1:-build/probe-web}; mkdir -p "$OUT"; good=0; bad=0
adb wait-for-device; for i in 1 2 3 4 5 6; do adb install -r -t app/build/outputs/apk/play/debug/app-play-debug.apk > /dev/null && break; [ $i = 6 ] && exit 1; sleep 15; done
adb shell svc power stayon true; adb shell wm dismiss-keyguard; adb shell input keyevent 82; adb shell settings put secure show_ime_with_hard_keyboard 1; adb logcat -G 16M; adb logcat -c
adb shell am start -W -n "$PKG/com.swoopdive.app.test.Probe" | tail -3
# Only what stands after the last beginning: Android may take the page away in the middle and make it anew, then it is measured from the start again.
log() { adb logcat -d -v raw -s SwoopDiveProbe:I | tr -d '\r' | awk '/^Android .*, engine / { n = 0 } { a[n++] = $0 } END { for (i = 0; i < n; i++) print a[i] }'; }
end=$((SECONDS + 240)); while [ $SECONDS -le $end ]; do log > "$OUT/now.txt"; grep -q '^the end$' "$OUT/now.txt" && break; [ -s "$OUT/screen.raw" ] || { grep -q '^the page stands at ' "$OUT/now.txt" && { adb exec-out screencap > "$OUT/screen.raw"; adb exec-out run-as "$PKG" cat files/picture.raw > "$OUT/picture.raw"; }; }; sleep 1; done
log > "$OUT/probe.txt"
# Does the picture of the page show what the phone itself shows at that place? Counted point by point.
python3 tools/same-picture.py "$OUT" >> "$OUT/probe.txt" || echo "picture | like the screen | no | it could not be compared" >> "$OUT/probe.txt"
rm -f "$OUT/now.txt" "$OUT/screen.raw" "$OUT/picture.raw"
adb exec-out screencap -p > "$OUT/end.png"; adb logcat -d -v threadtime > "$OUT/logcat.txt"; for f in picture picture-open drawn drawn-open; do adb exec-out run-as "$PKG" cat "files/$f.png" > "$OUT/$f.png"; done; adb shell input keyevent 4
grep -v ' | ' "$OUT/probe.txt"; again=$(adb logcat -d -v raw -s SwoopDiveProbe:I | grep -c '^Android .*, engine '); [ "$again" -gt 1 ] && echo "  ----  Android made the page anew while it was measured; this is the measurement after it"; grep -q '^the end$' "$OUT/probe.txt" || { echo "  FAILS it comes to its end"; bad=$((bad + 1)); }
# Ways that are measured but not needed: a picture that the page draws itself, and the old kind of dragging.
free='^(drawn \|.*|finger \| drag of the old kind) '
while IFS= read -r l; do case $l in
    script*"| press | no "* | script*"closed frame | no "* | script*"may open a window | no "* | script*"| drag | no "* | script*"into a "*"| no "*) good=$((good + 1)); echo "  ok    (the page sees the difference) $l" ;;
    "picture | with a 3D canvas | no "*) if grep -q '^picture | like the screen | yes ' "$OUT/probe.txt"; then good=$((good + 1)); echo "  ok    (this engine shows none on the phone's own screen either) $l"; else bad=$((bad + 1)); echo "  FAILS $l"; fi ;;
    script*"list to pick from | yes "*) good=$((good + 1)); echo "  ok    $l" ;;
    script*) bad=$((bad + 1)); echo "  FAILS $l" ;;
    *" | yes | "*) good=$((good + 1)); echo "  ok    $l" ;;
    *) if echo "$l" | grep -qE "$free"; then echo "  no    (not needed) $l"; else bad=$((bad + 1)); echo "  FAILS $l"; fi ;;
esac; done < <(grep ' | ' "$OUT/probe.txt")
n=$(grep -c ' | ' "$OUT/probe.txt"); echo; echo "$good good, $bad bad, $n measured"; [ $bad = 0 ] && [ "$n" -ge 52 ] # fewer: something was left out
