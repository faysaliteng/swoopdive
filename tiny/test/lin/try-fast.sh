#!/bin/bash
# How long it takes from a person's click to the picture, in the packed app, seen from outside: the pages of the window one after the other, twice. Also what its processes weigh and what they do at rest.
# KINDS: with which settings of the web view it is done, to find out what costs the time ("as-it-is" first).   PACKED=<program>  CLOCK=<swoopclock>
out=$1; if [ "${2:-}" != in ]; then PERSON=1 COMPOSE="${COMPOSE-1}" exec bash "$(dirname "$0")/desk.sh" bash "$0" "$out" in; fi
here=$(cd "$(dirname "$0")" && pwd); export SHOTS="$out"
for kind in ${KINDS:-as-it-is no-dmabuf no-compositing cpu}; do
  home=$(mktemp -d); case $kind in as-it-is) e=(); ;; no-dmabuf) e=(WEBKIT_DISABLE_DMABUF_RENDERER=1) ;; no-compositing) e=(WEBKIT_DISABLE_COMPOSITING_MODE=1) ;; cpu) e=(WEBKIT_SKIA_ENABLE_CPU_RENDERING=1) ;; gpu) e=(WEBKIT_SKIA_ENABLE_CPU_RENDERING=0) ;; esac
  env HOME="$home" "${e[@]}" "$PACKED" > "$out/$kind.txt" 2>&1 & pid=$!; w=; for _ in $(seq 200); do w=$(xdotool search --onlyvisible --name '^SwoopDive$' 2>/dev/null | tail -1); [ -n "$w" ] && break; sleep 0.1; done; [ -n "$w" ] || { echo "WRONG $kind: no window"; kill $pid; continue; }
  sleep 5; eval "$(xdotool getwindowgeometry --shell "$w")"; import -window root "$out/$kind.png"; : > "$out/person.txt"; "$CLOCK" watch 16 $((X + 240)) "$Y" 700 640 > "$out/$kind-seen.txt" & c=$!; sleep 0.7; steps=(); for round in 1 2; do for y in 229 271 313 355 397 449 502 187; do steps+=("click:$((X + 100)),$((Y + y))" wait:750); done; done
  node "$here/person.js" "$PERSON_AT" "${steps[@]}"; wait $c; cp "$out/person.txt" "$out/$kind-pressed.txt"
  node -e '
    const fs = require("fs"); const [, seen, pressed, kind] = process.argv; const s = fs.readFileSync(seen, "utf8").trim().split("\n").map((l) => l.split(" ").map(Number)); const p = fs.readFileSync(pressed, "utf8").trim().split("\n").map((l) => Number(l.split(" ")[0])); const first = []; const last = []; let none = 0;
    p.forEach((t, i) => { const mine = s.filter(([at, part]) => at >= t && at < t + 740 && part >= 0.3); if (!mine.length) { none++; return; } first.push(mine[0][0] - t); last.push(mine[mine.length - 1][0] - t); }); const mid = (l) => { const x = [...l].sort((a, b) => a - b); return `middle ${x[x.length >> 1]}, slowest ${x[x.length - 1]}`; };
    console.log(`${kind}: ${p.length} clicks; first change after ms: ${mid(first)}; last change: ${mid(last)}; without a change ${none}`);' "$out/$kind-seen.txt" "$out/$kind-pressed.txt" "$kind"
  all=$(ps -eo pid,ppid | awk -v r=$pid 'NR>1{p[$1]=$2} END{for (x in p) {y=x; while (y && y!=r) y=p[y]; if (y==r) print x}}'); pss=0; for p in $all; do v=$(awk '/^Pss:/{print $2}' "/proc/$p/smaps_rollup" 2>/dev/null); pss=$((pss + ${v:-0})); done; used() { for p in $all; do sed 's/.*) //' "/proc/$p/stat" 2>/dev/null | awk '{print $12+$13}'; done | awk '{s+=$1} END{print s+0}'; }
  a=$(used); sleep 10; b=$(used); echo "$kind: $(echo "$all" | wc -l) processes, $((pss / 1024)) MB together (Pss), at rest $(( (b - a) )) hundredths of a second of processor in 10 s"; kill $pid; for _ in $(seq 60); do kill -0 $pid 2>/dev/null || break; sleep 0.1; done; kill -9 $pid 2>/dev/null; rm -rf "$home"; sleep 1
done
