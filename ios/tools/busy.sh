#!/bin/bash
# Runs beside the tests on GitHub's machine and writes down who keeps it busy, so that a slow test can be told from a slow app.
# Every 4 seconds: the time, the load, the app's own share, and the five busiest programs. If the app is busy three times in a row, what it does is written down as well (busy-1.txt and so on).
# Ends by itself after 100 minutes.
n=0; hot=0
for _ in $(seq 1 1500); do
  a=$(ps -Ao pcpu=,pid=,comm= -r); mine=$(echo "$a" | grep '/SwoopDive.app/SwoopDive$' | head -1)
  echo "BUSY: $(date -u +%H:%M:%S) load $(sysctl -n vm.loadavg | tr -d '{}') | app ${mine:+$(echo $mine | cut -d' ' -f1)} | $(echo "$a" | head -5 | awk '{p=$1; $1=""; $2=""; k=split($0,w,"/"); printf "%s %s, ", p, w[k]}')"
  if [ -n "$mine" ] && [ "$(echo $mine | cut -d. -f1 | cut -d, -f1)" -ge 70 ]; then hot=$((hot+1)); else hot=0; fi
  if [ $hot -ge 3 ] && [ $n -lt 6 ]; then n=$((n+1)); hot=0; sample "$(echo $mine | cut -d' ' -f2)" 2 -file "busy-$n.txt" > /dev/null 2>&1; echo "BUSY: the app was busy for 12 seconds, see busy-$n.txt"; fi
  sleep 4
done
