#!/bin/bash
# The app starts as a person starts it, without any help of a test: does its window come, does the page load, does the engine answer, does it end when it is asked to?
out=$1; if [ "${2:-}" != in ]; then COMPOSE=1 exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
data=$(mktemp -d); export SWOOPDIVE_APP_DATA="$data" AUTOBOT_HOME="$data/autobot" SWOOPDIVE_TRACE=1; bad=0
"$APP" > "$out/app.txt" 2>&1 & pid=$!; t0=$(date +%s%N); at() { echo "$(( ($(date +%s%N) - t0) / 1000000 )) ms"; }
windows() { for w in $(xprop -root _NET_CLIENT_LIST 2>/dev/null | sed 's/.*# //;s/,//g'); do xprop -id "$w" WM_CLASS _NET_WM_NAME 2>/dev/null | tr '\n' ' '; xwininfo -id "$w" | awk '/Absolute|Width|Height|Map State/{printf "%s ", $NF}'; echo; done; }
for i in $(seq 200); do windows | grep -qi swoopdive && break; kill -0 $pid 2>/dev/null || break; sleep 0.1; done; echo "first window after $(at)"; windows
for s in 2 4 10; do sleep $s; kill -0 $pid 2>/dev/null || { echo "WRONG: it ended by itself after $(at)"; bad=1; break; }; import -window root "$out/after-$s.png"; echo "-- $(at)"; windows; done
ps -eo pid,ppid,rss,etime,args | grep -i -E 'swoop|WebKit|akron' | grep -v grep | cut -c1-160
kill $pid 2>/dev/null; for i in $(seq 80); do kill -0 $pid 2>/dev/null || break; sleep 0.1; done; if kill -0 $pid 2>/dev/null; then echo 'WRONG: it does not end'; kill -9 $pid; bad=1; else wait $pid; echo "it ended when it was asked to, code $?"; fi
echo '-- what it said besides its trace'; grep -v '^ ' "$out/app.txt" | cut -c1-600 | head -60; exit $bad
