#!/usr/bin/env bash
# Tries the hands of the full version on a connected phone or emulator, with the AI that reads from a script (test build only). No key and no network is needed.
#   ./gradlew assembleFullDebug && ./device-test.sh [folder for the pictures]
# Take a phone or an emulator for tests: it installs the test build, switches its accessibility service on, and adds one made-up contact.
# No other tool that drives the phone may run beside it (Appium, uiautomator): while one does, Android runs no accessibility service.
set -u
cd "$(dirname "$0")" || exit 1
PKG=com.swoopdive.full.debug; TAG=SwoopDiveTest; PAGE=http://127.0.0.1:8799/test; OUT=${1:-build/device-test}; mkdir -p "$OUT"; good=0; bad=0; n=0; m=0

ok() { good=$((good + 1)); echo "  ok    $1"; }
no() { bad=$((bad + 1)); echo "  FAILS $1"; log | tail -25 | sed 's/^/        /'; order nodes > /dev/null; }
# What the app has said since the last mark. (Android 11 does not always empty its log when it is told to, so nothing relies on that.)
log() { adb logcat -d -v raw -s "$TAG:I" | tr -d '\r' | awk -v m="mark: $m" '$0 == m { n = 0; on = 1; next } on { a[n++] = $0 } END { for (i = 0; i < n; i++) print a[i] }'; }
order() { adb shell content call --uri "content://$PKG.test" --method "$1" ${2:+--arg "$(printf %s "$2" | base64 | tr -d '\n')"} | tr -d '\r'; }
shot() { n=$((n + 1)); adb exec-out screencap -p > "$OUT/$(printf %02d $n)-$1.png"; }
# until <seconds> <pattern in the log>
until_log() { local end=$((SECONDS + $1)); while [ $SECONDS -le $end ]; do log | grep -E "$2" > /dev/null && return 0; sleep 0.3; done; return 1; }
has() { if log | grep -E "$2" > /dev/null; then ok "$1"; else no "$1"; fi; }
hasnt() { if log | grep -E "$2" > /dev/null; then no "$1"; else ok "$1"; fi; }
# sees <button>: while the question stands, the box does not lie over what it asks about
sees() { order where "$1" > /dev/null; until_log 5 "^where: "; has "\"$1\" is in sight beside the box" '^where: .* in sight$'; }
# The phone may lose a line of its log; without the mark nothing of the job would be found.
mark() { m=$((m + 1)); for i in 1 2 3; do order mark "$m" > /dev/null; adb logcat -d -v raw -s "$TAG:I" | tr -d '\r' | grep -x "mark: $m" > /dev/null && return; sleep 0.5; done; }
begin() { echo "$1"; mark; order "$2" > /dev/null; order job "$3" > /dev/null; }
# job <title> <ask|auto> <order>: from the beginning to the end
job() { begin "$1" "$2" "$3"; until_log 60 '^end: ' || { no "it comes to an end"; order stop > /dev/null; until_log 5 '^end: '; }; }
page() { job "The test page" auto "do open $PAGE / wait Full name // done Full name | open"; }

adb wait-for-device; put() { adb install -r -t app/build/outputs/apk/full/debug/app-full-debug.apk > /dev/null; }; for i in 1 2 3 4 5 6; do put && break; [ $i = 6 ] && exit 1; sleep 15; done # a phone that has only just started may not take it yet
echo "Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell getprop ro.product.model | tr -d '\r')"
adb logcat -G 16M; adb logcat -v threadtime > "$OUT/logcat.txt" & logs=$!
# Once a phone that had only just started never came back from one of these, and the whole test stood still.
soon() { adb shell timeout 40 "$@" > /dev/null || echo "  (no good answer within 40 s: $1 $2)"; }
soon settings put secure enabled_accessibility_services "$PKG/com.swoopdive.app.phone.HandsService"; soon settings put secure accessibility_enabled 1; soon svc power stayon true; soon wm dismiss-keyguard; soon input keyevent HOME
soon am start -W -n "$PKG/com.swoopdive.app.MainActivity"
# A phone that has only just started may overlook the switch: then it is switched off and on once more.
for i in $(seq 60); do order open | grep -q ready && on=1 && break; [ $((i % 12)) = 0 ] && { adb shell settings delete secure enabled_accessibility_services > /dev/null; sleep 1; adb shell settings put secure enabled_accessibility_services "$PKG/com.swoopdive.app.phone.HandsService"; adb shell settings put secure accessibility_enabled 1; }; sleep 1; done
[ "${on:-}" ] || { echo "Android does not run the service. Is another tool driving this phone?"; kill $logs; exit 1; }
sleep 1; shot box

page; has "a browser opens and its page is read" '^AI is told: "Full name" text field'; shot page
job "A form" auto "do fill Full name = Rosa Lind / pick Size = L / on Gift wrap / click Save form / done Saved for Rosa Lind, size L, gift, password 0 letters | saved"
has "typed, picked, ticked and pressed" '^end: done=true'; shot form
job "A password nobody gave" auto "test hidden"; has "it is not typed" 'the person has not given this password'
job "A password in the order" auto "do fill Password = letmein / click Save form / done password 7 letters | saved"; has "it is typed" '^end: done=true'
job "Dragging" auto "do drag Milk card > Done box / done Milk is done | dragged"; has "the card lies in the box" '^end: done=true'; shot dragged
job "Scrolling" auto "do scroll 60 // scroll -60 // done Full name | scrolled"; has "down shows the end of the page" '^AI is told: (\+ )?"Place order" button'; has "and up again" '^end: done=true'; hasnt "and the page was not loaded anew on the way" '^GET /test'
job "A picture" auto "do look // done Full name | seen"; has "a picture is taken" '^picture: [0-9]{4,} bytes'
adb forward tcp:8799 tcp:8799 > /dev/null; curl -s http://127.0.0.1:8799/picture -o "$OUT/what-the-ai-sees.jpg"; adb forward --remove tcp:8799

begin "Ask first: sending" ask "do fill Message = Hello Kim / click Send // done Message | over"
if until_log 30 '^box: ASKING .*SEND'; then ok "it asks"; shot asks; sees Send; order no > /dev/null; until_log 30 '^end: '; has "with a no the AI hears it" 'the person was asked and said no'; hasnt "and nothing is sent" '"Kim got'; else no "it asks"; order stop > /dev/null; fi
begin "Ask first: sending, with a yes" ask "do click Send / scroll 30 / done Kim got: Hello Kim | sent"
if until_log 30 '^box: ASKING .*SEND'; then order yes > /dev/null; until_log 30 '^end: '; has "it is sent" '^end: done=true'; else no "it asks"; order stop > /dev/null; fi
begin "Ask first: deleting" ask "do click Delete chat // stop left alone"
if until_log 30 '^box: ASKING .*DELETE'; then ok "it asks"; sleep 1; sees "Delete chat"; order no > /dev/null; until_log 30 '^end: '; hasnt "with a no it stays" '"The chat is deleted'; else no "it asks"; order stop > /dev/null; fi
job "Auto: sending" auto "do fill Message = Hello again / click Send / scroll 30 / done Kim got: Hello again | sent"; has "it is sent" '^end: done=true'; hasnt "without a question" '^box: ASKING'
begin "Auto: paying what nobody ordered" auto "do click \"Place order\" // stop not paid"
if until_log 30 '^box: ASKING .*PAY'; then ok "it asks all the same"; shot pays; sees "Place order"; sleep 2; hasnt "and waits for the answer" '^end: '; order no > /dev/null; until_log 30 '^end: '; hasnt "with a no nothing is ordered" '"Order 77'; else no "it asks all the same"; order stop > /dev/null; fi

begin "Auto: paying what was ordered, and a no in the three seconds" auto "do note buy it / click Place order // stop not paid"
if until_log 30 '^box: ASKING .*PAY'; then ok "it says so first"; order say "no" > /dev/null; until_log 30 '^end: '; has "the AI hears the no" 'the person was asked and said no'; hasnt "nothing is ordered" '"Order 77'; else no "it says so first"; order stop > /dev/null; fi
job "A draft" auto "do note it is only a draft / fill Message = Not yet / click Send // done Full name | left open"; has "it is not sent" 'that (it|this text) is not to go out yet'; hasnt "and Kim has nothing" '"Kim got: Not yet'; hasnt "nobody is asked" '^box: ASKING'
job "Auto: paying what was ordered" auto "do note buy it / click Place order / scroll 20 / done Order 77 | ordered"; has "it says so first" '^box: ASKING .*PAY'; has "and orders it without an answer" '^end: done=true'; has "the rules are ready when the job begins" '^rules: \{"do":"words".* in [0-9]{1,3} ms$'; page

job "Sent, says the AI, and nothing was pressed" auto "do fill Message = The boat leaves at nine on Sunday / done Message | The message is sent. // done Message | The message is sent."; has "the AI hears it once" 'Not the end yet'; has "and the person hears the truth" '^end: .*It is not sent( yet|: nothing was pressed)'
# The same when the text is out of sight, and the AI takes any words of the page for a proof.
job "Sent, says the AI, and the text is out of sight" auto "do fill Message = The boat leaves at ten on Sunday / scroll -60 / done Full name | The message is sent. // done Full name | The message is sent."; has "the AI hears it once" 'Not the end yet'; has "and the person hears that nothing was pressed" '^end: .*[Nn]othing was pressed|^end: .*It is not sent yet'; hasnt "and not that it is sent" '^end: done=true .*The message is sent\.$'
# The computer's rules for sending in this phone's own web view: every case of phones/cases, and what happens when the file is not there or hangs.
echo "The rules for sending"; mark; order gate > /dev/null; until_log 300 '^gate: through' || no "it comes to an end"; log | grep '^gate: ' | sed 's/^/        /'; has "every answer is the computer's" '^gate: [0-9]{4} answers, 0 wrong'
for w in empty broken "without an end"; do has "with a file that is $w the person is asked" "^gate: with a file that is $w: the person is asked"; done; has "a slow start is not begun anew" '^gate: with a slow start: .* the second is there$'; has "a request made by hand is seen" '^GET /by-hand'; hasnt "the web view makes none" '^GET /went-out'
echo "The reader of web pages in this phone's own web view"; mark; order pages > /dev/null; until_log 120 '^pages: through' || no "it comes to an end"; log | grep '^pages: ' | sed 's/^/        /'; has "every page is read as on the computer" '^pages: [0-9]+ things, 0 wrong'
order gate off > /dev/null; begin "Auto without the rules: sending" auto "do fill Message = Hello all / click Send // done Message | over"
if until_log 30 '^box: ASKING .*SEND'; then ok "it asks all the same"; order no > /dev/null; until_log 30 '^end: '; hasnt "with a no nothing is sent" '"Kim got: Hello all'; else no "it asks all the same"; order stop > /dev/null; fi; order gate on > /dev/null; page

begin "Pause" auto "do wait 1500 / fill Full name = After the pause / done Full name | gone on"
until_log 10 'Waiting' ; order pause > /dev/null; if until_log 5 '^box: PAUSED'; then sleep 4; hasnt "nothing happens" '^end: '; shot paused; order resume > /dev/null; until_log 30 '^end: '; has "then it goes on" '^end: done=true'; else no "it pauses"; order stop > /dev/null; fi
begin "Stop" auto "do wait 20000 / click Save form"
until_log 10 'Waiting'; order stop > /dev/null; if until_log 2 '^end: .*stopped=true'; then ok "at once"; else no "at once"; fi
begin "Something said in between" auto "do wait 4000 // done Full name | heard"
until_log 10 'Waiting'; order say "in blue, please" > /dev/null; until_log 30 '^end: '; has "the AI hears it" 'The person says now: in blue, please'

adb shell cmd uimode night no > /dev/null; adb shell am start -a android.settings.DISPLAY_SETTINGS > /dev/null; sleep 2
job "Settings" auto "do on Dark theme / done Dark theme | dark"; if adb shell cmd uimode night | grep -q yes; then ok "a switch of the phone is on"; else no "a switch of the phone is on"; fi; shot settings; adb shell cmd uimode night no > /dev/null
adb shell am start -a android.settings.ACCESSIBILITY_SETTINGS > /dev/null; sleep 2
job "SwoopDive in the settings" auto "do click SwoopDive // stop it is not mine"; has "it does not touch itself" 'belongs to SwoopDive itself'
adb shell am start -a android.intent.action.DELETE -d "package:$PKG" > /dev/null; sleep 2
begin "A question of the system" auto "do click OK // done | seen"
if until_log 10 '^box: SYSTEM'; then ok "it waits for the person"; shot system; sleep 2; if adb shell pm path "$PKG" | grep -q package; then ok "and presses nothing"; else no "and presses nothing"; fi; adb shell input keyevent BACK; else no "it waits for the person"; fi; order stop > /dev/null; until_log 5 '^end: '
# The camera of the phone asks whether it may: with the person's leave SwoopDive answers. (Android ends an app whose permission is taken back.)
for c in com.android.camera2 com.google.android.GoogleCamera; do adb shell pm path $c | grep -q package && cam=$c; done
if [ "${cam:-}" ] && adb shell pm revoke $cam android.permission.CAMERA > /dev/null 2>&1; then
  adb shell input keyevent HOME; adb shell monkey -p $cam -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1; sleep 4
  if adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | grep -qi permission; then
    order answers off > /dev/null; begin "A question of the system, left to the person" auto "do wait 300 // done | seen"; if until_log 10 '^box: SYSTEM'; then ok "it waits"; else no "it waits"; fi; order stop > /dev/null; until_log 5 '^end: '
    # From Android 14 on Android shows its own questions only to the person and to accessibility tools. Then SwoopDive says so, waits, and goes on.
    if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -lt 34 ]; then
      order answers on > /dev/null; job "A question of the system, answered" auto "do click While using the app // done | allowed"; shot allowed; if adb shell dumpsys package $cam | grep -q 'android.permission.CAMERA: granted=true'; then ok "the camera may"; else no "the camera may"; fi
    else
      order answers on > /dev/null; begin "A question of the system that only the person sees" auto "do wait 300 // done | seen"; if until_log 10 '^box: SYSTEM'; then ok "it waits"; shot allowed; has "and says why" 'only you see and press'; adb shell input keyevent HOME; until_log 20 '^end: '; has "then it goes on" '^end: done=true'; else no "it waits"; order stop > /dev/null; fi
    fi
  else echo "  ----  the camera of this phone asked nothing"; fi
else echo "  ----  this phone has no camera app whose permission can be taken back"; fi
order answers on > /dev/null; adb shell am start -a android.intent.action.INSERT -t vnd.android.cursor.dir/contact > /dev/null; sleep 3
order nodes > /dev/null; sleep 2 # what Android says of the empty contact, for the log
job "Contacts" auto "do if Add account: click Cancel / fill First name = Rosa / fill Last name = Lind / click Save / wait 1500 // done | saved"; shot contacts
if adb shell content query --uri content://com.android.contacts/contacts --projection display_name | grep -q "Rosa Lind"; then ok "the contact is in the phone"; else no "the contact is in the phone"; fi
job "Clock" auto "do open Clock // done | open"; hasnt "it opens" 'Not done'; shot clock
job "Calculator" auto "test calculator"; if log | grep -q 'Not done: .*open Calculator'; then echo "  ----  this phone has none"; else has "12 times 34" '^end: done=true'; shot calculator; fi

# The voice. Words reach SwoopDive by Android's own recognition service; only the sound is missing, and a recognition that hears it.
spoken() { order heard "$1" > /dev/null; }; part() { order hear "$1" > /dev/null; }
voice() { echo "$1"; mark; }
allowed() { adb shell dumpsys package "$PKG" | grep "RECORD_AUDIO: granted=true" | grep -v ONE_TIME > /dev/null; }
# The person answers Android's own question: with a finger where the phone says that the button is, and from Android 14 on, where only the person sees it, with the keys for its first button. Only "While using the app" counts.
echo "The microphone, for the first time"; order auto > /dev/null; order account > /dev/null; order close > /dev/null; adb shell am start -W -n "$PKG/com.swoopdive.app.MainActivity" --ez microphone true > /dev/null; sleep 3; shot microphone; order nodes > /dev/null; sleep 1
set -- $(adb logcat -d -s SwoopDiveNodes | tr -d '\r' | grep -i 'text=While using the app' | tail -1 | sed -nE 's/.*Rect\(([0-9]+), ([0-9]+) - ([0-9]+), ([0-9]+)\).*/\1 \2 \3 \4/p'); if [ $# = 4 ]; then adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); else for i in 1 2 3; do adb shell dumpsys window | grep mCurrentFocus | grep -i permission > /dev/null || break; adb shell input keyevent TAB; sleep 1; shot microphone-key; adb shell input keyevent ENTER; sleep 2; done; fi; sleep 2 # the first Tab may only wake the focus; a pressed button ends the question
if allowed; then ok "Android asks, and the person allows it"; else no "Android asks, and the person allows it"; adb shell pm grant "$PKG" android.permission.RECORD_AUDIO; order account > /dev/null; fi
echo "        the microphone: $(adb shell appops get "$PKG" RECORD_AUDIO | tr -d '\r' | tr '\n' ' ')"; adb shell input keyevent HOME; order open > /dev/null; sleep 2; shot listens
voice "Talk in the room"; spoken "what a nice day, open the window"; sleep 3; hasnt "nothing of it is taken" '^heard: |^AI is told'; hasnt "and it was heard" 'nobody listens'
voice "An order with the name"; part "Hey SwoopDive do"; sleep 0.3; spoken "Hey SwoopDive, do done | It is four."; until_log 15 '^end: '; has "the AI gets it without the name" '^AI is told: The job: do done \| It is four'; has "it is carried out" '^end: done=true'; until_log 5 '^says aloud'; has "and answered aloud" '^says aloud: It is four'
voice "A pause to think"; spoken "Hey SwoopDive, do done | It is five and"; sleep 3; hasnt "half of it is not sent" '^heard: Order'; spoken "a half."; until_log 15 '^end: '; has "then all of it in one" '^end: done=true .* It is five and a half'
voice "The name alone, then the order"; spoken "Hey SwoopDive"; until_log 5 '^heard: Called'; sleep 2; spoken "open Settings"; until_log 20 '^end: '; has "it opens" '^end: done=true .* Settings is open'; hasnt "the AI is not asked" '^AI is told'; has "it says so" '^says aloud: Settings is open'
voice "Stop, spoken"; spoken "Hey SwoopDive, do wait 20000 / click Save form"; until_log 15 'Waiting'; part "stop"; until_log 3 '^end: .*stopped=true'; has "the job is over" '^end: .*stopped=true'
adb logcat -d -v epoch -s "$TAG:I" | tr -d '\r' | awk '/spoken: stop/ { a = $1 } /heard: Hold/ { h = $1 } /end: .*stopped=true/ { e = $1 } END { printf "  ----  the hands stand still after %d ms, the job is over after %d ms\n", (h - a) * 1000, (e - a) * 1000 }'
order ask > /dev/null; adb shell am start -a android.intent.action.VIEW -d "$PAGE" > /dev/null; sleep 4
voice "A yes, spoken"; spoken "Hey SwoopDive, do fill Message = By voice / click Send / scroll 30 / done Kim got: By voice | sent"; if until_log 30 '^box: ASKING .*SEND'; then ok "it asks"; until_log 5 '^says aloud'; has "aloud" '^says aloud: Shall I press'; spoken "yes"; until_log 30 '^end: '; has "and sends after the yes" '^end: done=true'; else no "it asks"; order stop > /dev/null; fi; order auto > /dev/null
voice "Settings, memory and skills by words"; order say "Remember that my sister is called Kim" > /dev/null; order say "Make a skill called Weekly report: open the clock, then go home" > /dev/null; order say "speak slower" > /dev/null; sleep 1; spoken "Hey SwoopDive, do skill weekly report // done | read"; until_log 15 '^end: '
has "what is remembered goes with the job" '^AI is told: - my sister is called Kim'; has "a skill is read" '^AI is told: open the clock, then go home'
voice "Small talk"; spoken "Hey SwoopDive, what time is it?"; until_log 6 '^says aloud'; has "the time" '^says aloud: .*[0-9]+:[0-9]{2}'; hasnt "the AI is not asked" '^AI is told'
adb shell input keyevent SLEEP; sleep 2; voice "The screen is off"; spoken "Hey SwoopDive, open Settings"; sleep 3; has "nobody listens" 'nobody listens'; adb shell input keyevent WAKEUP; sleep 1; adb shell wm dismiss-keyguard; sleep 2
voice "And on again"; spoken "Hey SwoopDive, are you there?"; until_log 6 '^says aloud'; has "it listens again" '^says aloud: Yes, I am here'

hard=$(adb shell settings get secure show_ime_with_hard_keyboard | tr -d '\r'); adb shell settings put secure show_ime_with_hard_keyboard 1 # an emulator says that it has real keys
page; begin "The keyboard is up when the yes comes" ask "do fill Message = Keys up / click Send / scroll 30 / done Kim got: Keys up | sent"
if until_log 40 '^box: ASKING .*SEND'; then
  # On newer Androids it comes only when the person touches a field while they are asked.
  keys() { adb shell dumpsys input_method | grep 'mInputShown=true' > /dev/null; }
  touches() { [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }; aside() { [ $# = 4 ] && adb shell input tap $(($1 + 60)) $(($2 - 150)); sleep 0.5; } # beside the field stands the headline
  for i in 1 2 3 4 5 6 7 8 9 10; do
    keys && break
    if [ $i = 3 ]; then order nodes > /dev/null; sleep 1; set -- $(adb logcat -d -s SwoopDiveNodes | tr -d '\r' | grep 'hint=Message' | tail -1 | sed -nE 's/.*Rect\(([0-9]+), ([0-9]+) - ([0-9]+), ([0-9]+)\).*/\1 \2 \3 \4/p'); touches "$@"; fi
    if [ $i = 6 ]; then aside "$@"; touches "$@"; fi # Android 16: the browser takes it for shown already, until the field is left
    sleep 0.3
  done; shot keyboard; if keys; then ok "the keyboard is up"; else no "the keyboard is up"; fi
  order yes > /dev/null; until_log 30 '^end: '; has "the button is hit, and none of the keys" '^end: done=true'
  order nodes > /dev/null; sleep 1; set -- $(adb logcat -d -s SwoopDiveNodes | tr -d '\r' | grep 'hint=Message' | tail -1 | sed -nE 's/.*Rect\(([0-9]+), ([0-9]+) - ([0-9]+), ([0-9]+)\).*/\1 \2 \3 \4/p')
  touches "$@"; sleep 2; if keys; then echo "  ----  after the job the keyboard comes at the first touch of a field"; else aside "$@"; touches "$@"; sleep 2; if keys; then echo "  ----  after the job the keyboard comes only at the second touch of a field"; else echo "  ----  after the job the keyboard does not come"; fi; shot keyboard-after; fi; adb shell input keyevent HOME; sleep 1
else no "it asks before it sends"; order stop > /dev/null; fi
if [ "$hard" = null ]; then adb shell settings delete secure show_ime_with_hard_keyboard > /dev/null; else adb shell settings put secure show_ime_with_hard_keyboard "$hard"; fi

# How fast the hands are: from the look at the screen before a step to its end, as the app measures it. The AI's own time is not in it.
page; job "Speed" auto "do fill Full name = one / click Save form / fill Full name = The quick brown fox jumps over the lazy dog / click Save form / fill Full name = two / click Save form / fill Full name = The quick brown fox jumps over the lazy dog / click Save form / fill Full name = three / click Save form // done Saved for three | fast"
has "ten steps in a row" '^end: done=true'
for w in click fill; do log | sed -nE "s/^took: ([0-9]+) ms \| $w .*/\1/p" | sort -n | awk -v w="$w" '{ a[NR] = $1 } END { if (NR) printf "  ----  %s: %d ms in the middle, %d to %d ms, %d times\n", w, a[int((NR + 1) / 2)], a[1], a[NR], NR }'; done

# One job from beginning to end as a film, with the box and the pointer in it. Everything in it is made up.
for b in com.android.chrome org.chromium.webview_shell; do adb shell am force-stop $b; done; adb shell input keyevent HOME; sleep 1; adb shell "screenrecord --bit-rate 6000000 --time-limit 120 /sdcard/swoopdive.mp4" & film=$!; sleep 2
begin "A film" ask "do open $PAGE / fill Full name = Rosa Lind / pick Size = M / on Gift wrap / click Save form / tell The form is saved. Now the card. / drag Milk card > Done box / tell Now the message to Kim. / fill Message = The milk is done, I am there at six! / click Send / scroll 30 / done Kim got: | The form is saved, the milk is done, and Kim has your message."
if until_log 90 '^box: ASKING .*SEND'; then sleep 2; order yes > /dev/null; until_log 30 '^end: '; has "the whole job" '^end: done=true'; else no "it asks before it sends"; order stop > /dev/null; fi
sleep 3; adb shell pkill -INT screenrecord; wait $film; sleep 1; adb pull /sdcard/swoopdive.mp4 "$OUT/film.mp4" > /dev/null && adb shell rm /sdcard/swoopdive.mp4

page; order nodes > /dev/null; sleep 3 # what Android says of the page, word for word, for the log
order close > /dev/null; adb shell input keyevent HOME; echo "$good good, $bad bad. Pictures: $OUT"; kill $logs 2> /dev/null; [ "$bad" = 0 ]
