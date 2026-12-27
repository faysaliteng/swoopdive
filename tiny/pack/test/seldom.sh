#!/usr/bin/env bash
# The app for tests, built from source: that it starts, and what happens seldom: a page or the engine that breaks off, Escape twice in a job, a microphone that has to be heard while no window is seen, a plan that falls due while the screen is locked, the page of a question that dies, and how often the open bar asks the system while nothing happens.
# On a machine of GitHub the screen is said to be locked with macOS's own notice, elsewhere with one of ours. Nothing is seen. On the Mac only.
#   bash tiny/pack/test/seldom.sh
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../../.."; export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$PWD/tiny/target}"; LOG="$(mktemp)"; bad=0; P="$CARGO_TARGET_DIR/debug/swoopdive"
node tiny/build.js && (cd tiny && cargo build --locked --features trial) || { echo 'NOT OK: it was not built'; exit 1; }
for w in page escape engine; do node tiny/test/rest.js "$P" $w 2>&1 | tee -a "$LOG" || bad=1; done
node tiny/test/unseen-mic.js "$P" 2>&1 | tee -a "$LOG" || bad=1
EVERY=1 SCRIPT=tiny/test/orders.js node tiny/test/try.js "$P" "$(mktemp -d)" 2>&1 | tee -a "$LOG" || bad=1 # one order in the bar after the other
ONLY='lock,dead card,open bar at rest' SCRIPT=tiny/test/features.js LIMIT=200000 node tiny/test/try.js "$P" "$(mktemp -d)" 2>&1 | tee -a "$LOG" || bad=1
grep -q '^right lock' "$LOG" || { echo 'NOT OK: nothing was said about the locked screen' | tee -a "$LOG"; bad=1; }
grep -q '^right dead card' "$LOG" || { echo 'NOT OK: the app did not live on after the page of its card had died' | tee -a "$LOG"; bad=1; }
grep -q '^right open bar at rest' "$LOG" || { echo 'NOT OK: nothing was said about the open bar at rest, or it asks the system too often' | tee -a "$LOG"; bad=1; }
if [ $bad = 1 ]; then { echo 'NOT OK: what happens seldom'; tail -25 "$LOG"; } | tee -a "$LOG"; [ -z "${GITHUB_ACTIONS:-}" ] || node tiny/pack/together.js told "$LOG" 'What happens seldom'; fi; exit $bad
