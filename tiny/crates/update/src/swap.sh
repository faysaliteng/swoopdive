pid=$1; app=$2; new=$3; old=$4; dir=$5; open=$6; wait=$7
here() { [ -e "$1" ] || [ -L "$1" ]; }
runs() { /bin/ps -axwwo pid=,command= | while read -r p c; do case "$c" in "$app"/Contents/MacOS/*) r=${c#"$app"/Contents/MacOS/}; case "$r" in *[\ /]*) ;; *) echo "$p" ;; esac ;; esac; done; }
back() {
  printf '%s\n' "$1" > "$dir/result"
  if here "$old"; then
    if here "$app"; then /bin/rm -rf "$new"; /bin/mv "$app" "$new"; fi
    for i in 1 2 3 4 5; do here "$app" && break; /bin/mv "$old" "$app" && break; /bin/sleep 1; done
  fi
  /bin/rm -rf "$new"
  "$open" -n "$app"
  exit 1
}
n=0
while /bin/kill -0 "$pid" 2>/dev/null; do
  n=$((n + 1)); if [ "$n" -gt 300 ]; then printf 'running\n' > "$dir/result"; /bin/rm -rf "$new"; exit 1; fi
  /bin/sleep 0.2
done
/bin/rm -f "$dir/started" "$dir/result"
before=" $(runs | /usr/bin/tr '\n' ' ')"
here "$new" || back gone
/bin/mv "$app" "$old" || back aside
here "$app" && back place
/bin/mv "$new" "$app" || back place
"$open" -n "$app" || back open
n=0
while [ "$n" -lt "$wait" ]; do
  if [ -e "$dir/started" ]; then /bin/rm -rf "$old"; /bin/rm -f "$dir/started"; exit 0; fi
  /bin/sleep 1; n=$((n + 1))
done
for p in $(runs); do case "$before" in *" $p "*) ;; *) exit 0 ;; esac; done
back start
