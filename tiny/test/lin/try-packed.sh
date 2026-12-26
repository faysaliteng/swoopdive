#!/bin/bash
# The packed app as a person has it: installed from the .deb, or the AppImage by itself. Nothing in it listens to a test, so what it does is seen from outside: its windows, pictures, its processes and
# what its command line and its MCP server answer. PACKED=<the program or the AppImage>.
out=$1; if [ "${2:-}" != in ]; then COMPOSE="${COMPOSE-1}" exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
home=$(mktemp -d); export HOME="$home"; unset XDG_CONFIG_HOME XDG_DATA_HOME XDG_CACHE_HOME ELECTRON_RUN_AS_NODE; bad=0; wrong() { echo "WRONG: $*"; bad=1; }
[ -z "${TESTWIN:-}" ] || { "$TESTWIN" "$out/record.jsonl" 'Swoop Test' & tw=$!; sleep 1; }
"$PACKED" > "$out/app.txt" 2>&1 & pid=$!; t0=$(date +%s%N); at() { echo "$(( ($(date +%s%N) - t0) / 1000000 )) ms"; }
windows() { for w in $(xprop -root _NET_CLIENT_LIST 2>/dev/null | sed 's/.*# //;s/,//g'); do xprop -id "$w" WM_CLASS _NET_WM_NAME 2>/dev/null | tr '\n' ' '; xwininfo -id "$w" | awk '/Absolute|Width|Height|Map State/{printf "%s ", $NF}'; echo; done; }
for i in $(seq 300); do windows | grep -qi swoopdive && break; kill -0 $pid 2>/dev/null || break; sleep 0.1; done; echo "first window after $(at)"; windows; windows | grep -qi 'could not start' && wrong 'it says that it could not start'; windows | grep -qi swoopdive || wrong 'no window'
for s in 2 4 8; do sleep $s; kill -0 $pid 2>/dev/null || { wrong "it ended by itself after $(at)"; break; }; import -window root "$out/after-$s.png"; echo "-- $(at)"; windows; done
ps -eo pid,ppid,rss,etime,args | grep -i -E 'swoop|WebKit|akron|bwrap' | grep -v grep | cut -c1-200
echo '-- when each part of it began, in ms after the program (the system counts in steps of 10 ms)'; began() { sed 's/.*) //' "/proc/$1/stat" 2>/dev/null | cut -d' ' -f20; }; zero=$(began $pid)
for p in $(pgrep -f -i 'swoop|WebKit|akron|bwrap'); do b=$(began "$p"); [ -n "$b" ] && [ "$b" -ge "${zero:-0}" ] && echo "$(( (b - zero) * 10 )) $(tr '\0' ' ' < "/proc/$p/cmdline" | cut -c1-110)"; done | sort -n
echo '-- a second start must not make a second app'; "$PACKED" >"$out/second.txt" 2>&1 & two=$!; for i in $(seq 60); do kill -0 $two 2>/dev/null || break; sleep 0.1; done; if kill -0 $two 2>/dev/null; then wrong 'the second start goes on running'; kill $two; else echo "the second start ended after $(at)"; fi
echo '-- the command line sees the screen'; res=$(dirname "$(readlink -f "$PACKED")")/resources/app
if [ -d "$res" ]; then ELECTRON_RUN_AS_NODE=1 timeout 40 "$PACKED" "$res/core/bin/swoopdive.js" see >"$out/see.txt" 2>"$out/see-err.txt"; echo "see: code $?"; head -30 "$out/see.txt" | cut -c1-200; grep -v libEGL "$out/see-err.txt" | head -5; [ -s "$out/see.txt" ] || wrong 'see says nothing'; else echo 'not in an AppImage: its folder is another one at each start'; fi
echo '-- MCP'; { printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}' '{"jsonrpc":"2.0","method":"notifications/initialized"}' '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'; sleep 6; } | timeout 40 "$PACKED" --mcp >"$out/mcp.txt" 2>"$out/mcp-err.txt"; echo "mcp: code $?"; cut -c1-300 "$out/mcp.txt"; head -5 "$out/mcp-err.txt"; grep -q '"id":2' "$out/mcp.txt" || wrong 'MCP lists no tools'
kill $pid 2>/dev/null; for i in $(seq 80); do kill -0 $pid 2>/dev/null || break; sleep 0.1; done; if kill -0 $pid 2>/dev/null; then wrong 'it does not end'; kill -9 $pid; else wait $pid; echo "it ended when it was asked to, code $?"; fi; [ -z "${tw:-}" ] || kill $tw 2>/dev/null
echo '-- what it said'; cut -c1-600 "$out/app.txt" | head -60; echo '-- its folder'; (cd "$home" && find . -type f -not -path '*/Cache*' | head -30); exit $bad
