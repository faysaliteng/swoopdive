pid=$1; app=$2; new=$3; old=$4; dir=$5; wait=$6; shift 6
back() {
  printf '%s\n' "$1" > "$dir/result"; shift
  [ -e "$old" ] && mv -f "$old" "$app"
  rm -f "$new"
  "$app" "$@" </dev/null >/dev/null 2>&1 &
  exit 1
}
n=0
while kill -0 "$pid" 2>/dev/null; do
  n=$((n + 1)); if [ "$n" -gt 300 ]; then printf 'running\n' > "$dir/result"; rm -f "$new"; exit 1; fi
  sleep 0.2
done
rm -f "$dir/started" "$dir/result"
[ -e "$new" ] || back gone "$@"
mv -f "$app" "$old" || back aside "$@"
mv -f "$new" "$app" || back place "$@"
"$app" "$@" </dev/null >/dev/null 2>&1 &
child=$!
n=0
while [ "$n" -lt "$wait" ]; do
  if [ -e "$dir/started" ]; then rm -f "$old" "$dir/started"; exit 0; fi
  kill -0 "$child" 2>/dev/null || break
  sleep 1; n=$((n + 1))
done
if [ -e "$dir/started" ]; then rm -f "$old" "$dir/started"; exit 0; fi
kill -0 "$child" 2>/dev/null && exit 0
back start "$@"
