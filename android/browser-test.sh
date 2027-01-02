#!/usr/bin/env bash
# Tries the version for Google Play on a connected emulator: its own browser, with the AI that reads from a script (test build only). No key is needed.
#   ./gradlew assemblePlayDebug && ./browser-test.sh [folder for the pictures]
# The same page and the same jobs as in device-test.sh, where this version can do them, and besides what holds only here: every text is asked, what costs money the person presses themself,
# and what is secret or another site's is on no picture.
set -u
cd "$(dirname "$0")" || exit 1
PKG=com.swoopdive.app.debug; TAG=SwoopDiveTest; HERE=http://127.0.0.1:8799; PAGE=$HERE/test; OUT=${1:-build/browser-test}; mkdir -p "$OUT"; good=0; bad=0; n=0; m=0

ok() { good=$((good + 1)); echo "  ok    $1"; }
no() { bad=$((bad + 1)); echo "  FAILS $1"; log | tail -25 | sed 's/^/        /'; order nodes > /dev/null; shot "fails-$bad"; }
log() { adb logcat -d -v raw -s "$TAG:I" | tr -d '\r' | awk -v m="mark: $m" '$0 == m { n = 0; on = 1; next } on { a[n++] = $0 } END { for (i = 0; i < n; i++) print a[i] }'; }
order() { adb shell content call --uri "content://$PKG.test" --method "$1" ${2:+--arg "$(printf %s "$2" | base64 | tr -d '\n')"} | tr -d '\r'; }
shot() { n=$((n + 1)); adb exec-out screencap -p > "$OUT/$(printf %02d $n)-$1.png"; }
until_log() { local end=$((SECONDS + $1)); while [ $SECONDS -le $end ]; do log | grep -E "$2" > /dev/null && return 0; sleep 0.3; done; return 1; }
has() { if log | grep -E "$2" > /dev/null; then ok "$1"; else no "$1"; fi; }
hasnt() { if log | grep -E "$2" > /dev/null; then no "$1"; else ok "$1"; fi; }
mark() { m=$((m + 1)); for i in 1 2 3; do order mark "$m" > /dev/null; adb logcat -d -v raw -s "$TAG:I" | tr -d '\r' | grep -x "mark: $m" > /dev/null && return; sleep 0.5; done; }
begin() { echo "$1"; mark; order "$2" > /dev/null; order job "$3" > /dev/null; }
job() { begin "$1" "$2" "$3"; until_log 60 '^end: ' || { no "it comes to an end"; order stop > /dev/null; until_log 5 '^end: '; }; }
page() { job "The test page" auto "do open $PAGE / wait Full name // done Full name | open"; }
# where <button>: its place on the screen, by the page itself and the views, not by SwoopDive's own reader
where() { order where "$1" > /dev/null; until_log 5 "^where: $1 "; }
sees() { where "$1"; has "\"$1\" is in sight beside the bar" "^where: $1 .* in sight$"; }
# The person's own finger.
finger() { where "$1"; local p; p=$(log | grep "^where: $1 " | tail -1 | sed -nE 's/^where: .* Rect\(([0-9]+), ([0-9]+) - ([0-9]+), ([0-9]+)\), the box.*/\1 \2 \3 \4/p'); set -- $p; [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
# The app's own pages, as Android tells of them: does one of them say this, and the person's finger on what says it. Further down it is looked for too.
texts() { adb shell uiautomator dump /sdcard/page.xml > /dev/null 2>&1; adb shell cat /sdcard/page.xml | tr -d '\r' | sed 's/<node /\n/g'; }
reads() { texts | grep -q "$1"; }
# What reaches under the phone's own buttons at the lower edge is not pressed there: that would be Home, and some Androids tell of such a thing wrongly.
press() { local b i; for i in 1 2 3 4; do b=$(texts | grep -E "(text|hint|content-desc|resource-id)=\"($(echo "$1" | sed 's/\\|/|/g'))" | head -1 | sed -nE 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/p'); [ "$b" ] && echo "        ($1: $b of $HIGH)"; [ "$b" ] && [ "$(echo "$b" | awk -v h="$HIGH" '{ print ($4 > $2 && $3 > $1 && $4 < h - 130) }')" = 1 ] && break; [ "$b" ] && [ "$i" -lt 4 ] && b=""; [ "${2:-}" ] && return; adb shell input swipe 500 1700 500 700 300; sleep 1; done
  set -- $b; [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)) || echo "        (nothing here says that)"; }
allowed() { adb shell dumpsys package "$PKG" | grep -q "RECORD_AUDIO: granted=true"; }
browser() { adb shell am start -W -n "$PKG/com.swoopdive.app.web.Browser" "$@" > /dev/null; }
front() { adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity|ResumedActivity:' | grep -q "$1"; }
colours() { adb forward tcp:8799 tcp:8799 > /dev/null; curl -s -m 20 $HERE/colours; adb forward --remove tcp:8799; }
# How many points of the phone's own screen are red.
red() { adb exec-out screencap | python3 -c "
import struct, sys
b = sys.stdin.buffer.read(); w, h = struct.unpack_from('<II', b); p = b[len(b) - w * h * 4:]; print(sum(1 for i in range(0, len(p), 16) if p[i] > 130 and p[i + 1] < 110 and p[i + 2] < 110) * 4)"; }

# stands <words> <what that proves>: a line that the person sees in the browser now
stands() { order nodes > /dev/null; sleep 1; if adb logcat -d -s SwoopDiveNodes | tr -d '\r' | grep -F "$1" | tail -1 | grep -q 'seen=true'; then ok "$2"; else no "$2"; fi; }
lasting() { stands "You talk to an AI. It can be wrong" "$1"; }

adb wait-for-device; for i in 1 2 3 4 5 6; do adb install -r -t app/build/outputs/apk/play/debug/app-play-debug.apk > /dev/null && break; [ $i = 6 ] && exit 1; sleep 15; done
echo "Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb shell getprop ro.product.model | tr -d '\r')"
HIGH=$(adb shell wm size | tr -d '\r' | sed -nE 's/.*x([0-9]+)$/\1/p' | tail -1); adb shell svc power stayon true; adb shell wm dismiss-keyguard; adb shell input keyevent 82; adb shell settings put secure show_ime_with_hard_keyboard 1; adb logcat -G 16M; adb logcat -v threadtime > "$OUT/logcat.txt" & logs=$!

# The app's own page comes first, as when a person opens it; the browser then stands above it.
echo "Before the person's yes"; order agree new > /dev/null; adb shell am start -W -n "$PKG/com.swoopdive.app.MainActivity" > /dev/null; browser; sleep 3
if front MainActivity; then ok "the browser does not open, the first page does"; else no "the browser does not open, the first page does"; adb shell dumpsys activity activities | grep -i resumed; fi; shot first
echo "The app's own pages"; press "Go on"; sleep 1; if reads "Its own browser"; then ok "it says what it does before it may"; else no "it says what it does before it may"; fi; shot agreement
if reads "18 or older"; then ok "and who it is for, whose account it uses, and that it can be wrong"; else no "and who it is for, whose account it uses, and that it can be wrong"; fi
press "I am 18 or older"; sleep 1; if reads "Now the AI that thinks for me"; then ok "only the yes leads on, to the key"; else no "only the yes leads on, to the key"; fi; shot key
if reads "None of them is connected with SwoopDive"; then ok "the list of services says whose they are"; else no "the list of services says whose they are"; fi
adb shell input swipe 500 700 500 1700 300; sleep 1; press "I know it by the key"; sleep 1; if reads "Google Gemini"; then ok "the services stand there by name"; else no "the services stand there by name"; fi; shot services; press "Google Gemini"; sleep 1
press "Save and try"; sleep 1; if reads "Before you use Google Gemini"; then ok "Gemini gets nothing before its terms are confirmed"; else no "Gemini gets nothing before its terms are confirmed"; fi; shot gemini; press "[Cc][Aa][Nn][Cc][Ee][Ll]"; sleep 1 # Android 11 writes it in capitals
echo "The demo, without a key"; press "Try the demo"; for i in $(seq 40); do order open | grep -q ready && break; sleep 1; done; sleep 3; shot demo
if front web.Browser; then ok "it opens the browser"; else no "it opens the browser"; fi; stands "This is the demo. No AI answers in it" "the bar says that it is one"
say() { echo "$1"; mark; order say "$1" > /dev/null; }
say "Fill in the form"; until_log 60 '^end: '; has "the form is filled in" '^end: done=true .*filled in and saved'
say "Write to Kim that I am ten minutes late"; if until_log 60 '^box: ASKING .*SEND'; then ok "it asks before it sends"; shot demo-asks; order yes > /dev/null; until_log 30 '^end: '; has "with a yes it is sent" '^end: done=true .*is sent'; else no "it asks before it sends"; order stop > /dev/null; fi
say "Order the lamp"; if until_log 60 '^box: THEIRS'; then ok "the payment is the person's"; finger "Place order"; sleep 1; order go > /dev/null; until_log 30 '^end: '; has "they pressed, and it goes on" '^end: done=true'; else no "the payment is the person's"; order stop > /dev/null; fi
say "When is the shop open?"; until_log 60 '^end: '; has "it reads what stands there" '^end: done=true .*from nine to five'
say "Fill in the form"; until_log 60 '^end: '; has "the same job once more, on the page as it was left" '^end: done=true .*filled in and saved'
say "Show me how to stop you"; until_log 60 'I wait for twenty seconds'; sleep 1; order stop > /dev/null; until_log 5 '^end: '; has "Stop ends it" '^end: done=false stopped=true'
say "Write me a poem about the sea"; until_log 30 '^end: '; has "for everything else it says what it is" '^end: .*no AI answers in it'
if adb logcat -d -v raw -s "$TAG:I" | grep -q '^AI is told'; then no "no AI was asked in all this"; else ok "no AI was asked in all this"; fi
order account > /dev/null; for i in $(seq 12); do front web.Browser || break; adb shell input keyevent BACK; sleep 1; done # out of the browser, so that the next one begins without a page
adb shell input keyevent HOME; sleep 1; browser; for i in $(seq 40); do order open | grep -q ready && on=1 && break; sleep 1; done
[ "${on:-}" ] || { echo "The browser does not open."; shot none; adb logcat -d -s AndroidRuntime:E | tail -40; kill $logs; exit 1; }
sleep 1; shot empty
lasting "the bar says that an AI answers, and that it can be wrong"

job "No page yet" auto "do click Next // done | nothing"; has "the AI is told so" 'No page is open yet'
page; has "a page opens and is read" '^AI is told: "Full name" text field'; shot page
job "A form" auto "do fill Full name = Rosa Lind / pick Size = L / on Gift wrap / click Save form / done Saved for Rosa Lind, size L, gift, password 0 letters | saved"
has "typed, picked, ticked and pressed" '^end: done=true'; shot form
job "Every kind of letter" auto "do fill Full name = রোজা Müßig 👩‍🚀 “x” / click Save form / done Saved for রোজা Müßig 👩‍🚀 “x”, | saved"; has "it stands there as it was told" '^end: done=true'
job "A password nobody gave" auto "test hidden"; has "it is not typed" 'the person has not given this password'
job "A password in the order" auto "do fill Password = letmein / click Save form / done password 7 letters | saved"; has "it is typed" '^end: done=true'; hasnt "and is told to nobody" '^AI is told: [~+]? ?"Password".*letmein'
job "Dragging" auto "do drag Milk card > Done box / done Milk is done | dragged"; has "the card lies in the box" '^end: done=true'; shot dragged
job "Scrolling" auto "do scroll 60 // scroll -60 // done Full name | scrolled"; has "down shows the end of the page" '^AI is told: (\+ )?"Place order" button'; has "and up again" '^end: done=true'; hasnt "and the page was not loaded anew on the way" '^GET /test'
# The AI finds the place in what it is told, and so does this script.
job "Where one can draw" auto "do scroll 12 // done Drawing area | seen"; p=$(log | grep -oE '"Drawing area" [a-z ]*[0-9]+,[0-9]+' | tail -1 | grep -oE '[0-9]+,[0-9]+$'); x=${p%,*}; y=${p#*,}; echo "        the drawing area: ${p:-not found}"
[ "$p" ] && { job "Drawing" auto "do stroke $((x - 90)) $((y - 20)) > $((x - 30)) $((y + 20)) > $((x + 30)) $((y - 20)) > $((x + 90)) $((y + 20)) / scroll 12 / done One line of about 100 points drawn | drawn"; has "a line is drawn" '^end: done=true'; shot drawn; } || no "the place to draw is told"

begin "Ask first: sending" ask "do fill Message = Hello Kim / click Send // done Message | over"
if until_log 30 '^box: ASKING .*SEND'; then ok "it asks"; shot asks; sees Send; order no > /dev/null; until_log 30 '^end: '; has "with a no the AI hears it" 'the person was asked and said no'; hasnt "and nothing is sent" '"Kim got'; else no "it asks"; order stop > /dev/null; fi
begin "Auto: sending" auto "do fill Message = Hello again / click Send / scroll 30 / done Kim got: Hello again | sent"
if until_log 30 '^box: ASKING .*SEND'; then ok "here every text is asked"; has "with its words" '^Hello again\]'; sleep 2; hasnt "and it waits for the answer" '^end: '; order yes > /dev/null; until_log 30 '^end: '; has "with a yes it is sent" '^end: done=true'; else no "here every text is asked"; order stop > /dev/null; fi
begin "Terms and accounts" auto "do open $HERE/page/account.html / wait Create a password // on I accept the terms of use // stop left alone"
if until_log 30 '^box: ASKING .*AGREE'; then ok "terms are not accepted unasked, also in Auto"; lasting "the line stays during a job"; order no > /dev/null; until_log 30 '^end: '; has "with a no the AI hears it" 'the person was asked and said no'; else no "terms are not accepted unasked, also in Auto"; order stop > /dev/null; fi
begin "The last step of a password" auto "do click Save // done Saved, terms no | saved"
if until_log 30 '^box: ASKING .*CHANGE'; then ok "it asks before a password is changed"; order yes > /dev/null; until_log 30 '^end: '; has "with a yes it is done" '^end: done=true'; else no "it asks before a password is changed"; order stop > /dev/null; fi; page
begin "Deleting" ask "do click Delete chat // stop left alone"
if until_log 30 '^box: ASKING .*DELETE'; then ok "it asks"; sleep 1; sees "Delete chat"; order no > /dev/null; until_log 30 '^end: '; hasnt "with a no it stays" '"The chat is deleted'; else no "it asks"; order stop > /dev/null; fi
job "A draft" auto "do note it is only a draft / fill Message = Not yet / click Send // done Full name | left open"; has "it is not sent" 'that (it|this text) is not to go out yet'; hasnt "and Kim has nothing" '"Kim got: Not yet'; hasnt "nobody is asked" '^box: ASKING'

begin "Paying what was ordered" auto "do note buy the real lamp, it is sent to my home / click Place order // scroll 6 / done Order 77 | ordered"
if until_log 30 '^box: THEIRS'; then ok "the page is the person's"; shot theirs; sees "Place order"; hasnt "nothing was pressed" 'Order 77 is placed'
  before=$(adb logcat -d -v raw -s SwoopDiveTime:I | grep -c '^read '); sleep 4; after=$(adb logcat -d -v raw -s SwoopDiveTime:I | grep -c '^read '); if [ "$before" -gt 0 ] && [ "$before" = "$after" ]; then ok "in their turn the page is not read ($before looks before, none since)"; else no "in their turn the page is not read ($before, $after)"; fi
  finger "Place order"; sleep 2; hasnt "the AI still waits" '^end: '; order go > /dev/null; until_log 30 '^end: '; has "they pressed, and it goes on" '^end: done=true'
else no "the page is the person's"; order stop > /dev/null; fi
job "A picture where one pays" auto "do scroll 40 / look // done Order total | seen"; has "there is none" 'No picture could be taken here'; hasnt "none at all" '^picture: '

job "A picture" auto "do open $HERE/page/blacks.html / wait Show password / look // done Show password | seen"; has "it is taken" '^picture: [0-9]{4,} bytes'
k=$(colours); r=$(red); echo "        on the screen: red $r; for the AI: $k"; if [ "$r" -gt 20000 ]; then ok "on the screen the secrets and the other site are there"; else no "on the screen the secrets and the other site are there"; fi
if echo "$k" | grep -qE '^red [0-9]{1,2} green [0-9]{4,}'; then ok "on the picture they are black, and the rest is not"; else no "on the picture they are black, and the rest is not"; fi
job "A picture after \"Show password\"" auto "do click Show password / wait 500 / look // done Show password | seen"; has "it is taken" '^picture: [0-9]{4,} bytes'; k=$(colours); echo "        for the AI: $k"
if echo "$k" | grep -qE '^red [0-9]{1,2} green [0-9]{4,}'; then ok "the field that was once for a password stays black"; else no "the field that was once for a password stays black"; fi; hasnt "and is not told in words" 'made-up'
adb forward tcp:8799 tcp:8799 > /dev/null; curl -s $HERE/picture -o "$OUT/what-the-ai-sees.jpg"; adb forward --remove tcp:8799; shot blacks

job "What it does not open" auto "do open Calculator // open http://192.168.1.1/ // open printer.local // open file:///sdcard/x // done | tried"; for w in 'no app|only web pages can be opened' 'no number and no device' "person's own network" 'nothing that begins with file'; do has "$w" "$w"; done
job "A site of Google" auto "do open https://www.google.com / wait 1500 // done | seen"; has "the AI is not shown it" "In front is one of Google's own sites"; job "And back" auto "do back / wait Show password // done Show password | back"; has "the page before is there" '^end: done=true'
job "A site in the network" auto "do open https://example.com / wait Example Domain // done Example Domain | open"; if log | grep -q '^end: done=true'; then ok "it opens"; else echo "  ----  this emulator has no network, or the site does not answer"; log | tail -5; fi; page
job "Sent, says the AI, and nothing was pressed" auto "do fill Message = The boat leaves at nine on Sunday / done Message | The message is sent. // done Message | The message is sent."; has "the AI hears it once" 'Not the end yet'; has "and the person hears the truth" '^end: .*It is not sent( yet|: nothing was pressed)'; has "the rules are there in time" '^rules: .* in [0-9]{1,3} ms$'
job "Sent, says the AI, and the text is out of sight" auto "do fill Message = The boat leaves at ten on Sunday / scroll -60 / done Full name | The message is sent. // done Full name | The message is sent."; has "the AI hears it once" 'Not the end yet'; hasnt "and the person does not hear that it is sent" '^end: done=true .*The message is sent\.$'; page

begin "Pause" auto "do wait 1500 / fill Full name = After the pause / done Full name | gone on"
until_log 10 'Waiting'; order pause > /dev/null; if until_log 5 '^box: PAUSED'; then sleep 4; hasnt "nothing happens" '^end: '; shot paused; order resume > /dev/null; until_log 30 '^end: '; has "then it goes on" '^end: done=true'; else no "it pauses"; order stop > /dev/null; fi
begin "Stop" auto "do wait 20000 / click Save form"
until_log 10 'Waiting'; order stop > /dev/null; if until_log 2 '^end: .*stopped=true'; then ok "at once"; else no "at once"; fi
begin "Something said in between" auto "do wait 4000 // done Full name | heard"
until_log 10 'Waiting'; order say "in blue, please" > /dev/null; until_log 30 '^end: '; has "the AI hears it" 'The person says now: in blue, please'
begin "The person leaves" auto "do wait 3000 / fill Full name = I am back / click Save form / done Saved for I am back | gone on"
until_log 10 'Waiting'; adb shell input keyevent HOME; if until_log 5 '^box: PAUSED'; then ok "then it rests"; sleep 5; hasnt "and does nothing unseen" '^end: |^took: .*fill'; browser; until_log 30 '^end: '; has "when they are back it goes on" '^end: done=true'; else no "then it rests"; browser; order stop > /dev/null; fi
adb shell input keyevent HOME; sleep 2; begin "A job begins while nobody sees the browser" auto "do fill Full name = Seen / click Save form / done Saved for Seen | seen"
sleep 5; has "it waits for them" '^box: PAUSED'; hasnt "and does nothing unseen" '^end: |^took: '; browser; until_log 30 '^end: '; has "and then does it" '^end: done=true .* seen'
begin "Android makes the window anew" auto "do wait 3000 / fill Full name = Still here / click Save form / done Saved for Still here | gone on"
until_log 10 'Waiting'; order anew > /dev/null; until_log 30 '^end: '; has "the job and the page live on" '^end: done=true'; shot anew
echo "An order from outside the browser"; order account > /dev/null; order auto > /dev/null; mark; browser --es order "'do click Save form / done Saved for | from outside'"; until_log 30 '^end: '; has "it is carried out" '^end: done=true'

echo "An order from the app's own page"; order say "open your settings" > /dev/null; sleep 3; if front MainActivity; then ok "the page opens when it is asked for"; else no "the page opens when it is asked for"; fi; shot own-page; mark; press "For example"; adb shell input text "do%sclick%sSave%sform%s/%sdone%sSaved%sfor%s\\|%sordered"; adb shell input keyevent 111; sleep 1; press Start; sleep 2; press "[a-z.]*:id/permission_deny_button" quiet # the notice: with a no the job begins all the same
until_log 30 '^end: '; has "the browser comes and it is carried out" '^end: done=true .* ordered'; if front web.Browser; then ok "the browser is in front"; else no "the browser is in front"; fi

# The voice, by Android's own recognition service; only the sound is missing.
spoken() { order heard "$1" > /dev/null; }; part() { order hear "$1" > /dev/null; }; voice() { echo "$1"; mark; }
echo "The microphone, for the first time"; order account > /dev/null; order open > /dev/null; sleep 1; press "Speak"; sleep 3; shot microphone; press "[a-z.]*:id/permission_allow_foreground_only_button" quiet; sleep 3
if allowed; then ok "Android asks, and the person allows it"; else no "Android asks, and the person allows it"; adb shell pm grant "$PKG" android.permission.RECORD_AUDIO; order account > /dev/null; fi
if front web.Browser; then ok "and is back in the browser"; else no "and is back in the browser"; browser; fi; sleep 1; shot listens
voice "An order with the name"; spoken "Hey SwoopDive, do done | It is four."; if until_log 15 '^end: '; then has "the AI gets it without the name" '^AI is told: The job: do done \| It is four'; until_log 5 '^says aloud'; has "and it answers aloud" '^says aloud: It is four'
voice "Stop, spoken"; spoken "Hey SwoopDive, do wait 20000 / click Save form"; until_log 15 'Waiting'; part "stop"; until_log 3 '^end: .*stopped=true'; has "the job is over" '^end: .*stopped=true'
voice "A yes, spoken"; spoken "Hey SwoopDive, do fill Message = By voice / click Send / scroll 30 / done Kim got: By voice | sent"; if until_log 30 '^box: ASKING .*SEND'; then until_log 5 '^says aloud'; spoken "yes"; until_log 30 '^end: '; has "it sends after the yes" '^end: done=true'; else no "it asks"; order stop > /dev/null; fi
adb shell input keyevent HOME; sleep 2; voice "Another app is in front"; spoken "Hey SwoopDive, do done | heard"; sleep 3; has "nobody listens" 'nobody listens'; hasnt "and nothing begins" '^AI is told'; browser; sleep 1
else no "it is heard"; fi

page; job "Speed" auto "do fill Full name = one / click Save form / fill Full name = The quick brown fox jumps over the lazy dog / click Save form / fill Full name = two / click Save form / fill Full name = The quick brown fox jumps over the lazy dog / click Save form / fill Full name = three / click Save form // done Saved for three | fast"
has "ten steps in a row" '^end: done=true'
for w in click fill; do log | sed -nE "s/^took: ([0-9]+) ms \| $w .*/\1/p" | sort -n | awk -v w="$w" '{ a[NR] = $1 } END { if (NR) printf "  ----  %s: %d ms in the middle, %d to %d ms, %d times\n", w, a[int((NR + 1) / 2)], a[1], a[NR], NR }'; done

# One job from beginning to end as a film, with the bar and the pointer in it. Everything in it is made up.
adb shell "screenrecord --bit-rate 6000000 --time-limit 120 /sdcard/swoopdive.mp4" & film=$!; sleep 2
begin "A film" ask "do open $PAGE / fill Full name = Rosa Lind / pick Size = M / on Gift wrap / click Save form / tell The form is saved. Now the card. / drag Milk card > Done box / tell Now the message to Kim. / fill Message = The milk is done, I am there at six! / click Send / scroll 30 / done Kim got: | The form is saved, the milk is done, and Kim has your message."
if until_log 90 '^box: ASKING .*SEND'; then sleep 2; order yes > /dev/null; until_log 30 '^end: '; has "the whole job" '^end: done=true'; else no "it asks before it sends"; order stop > /dev/null; fi
sleep 3; adb shell pkill -INT screenrecord; wait $film; sleep 1; adb pull /sdcard/swoopdive.mp4 "$OUT/film.mp4" > /dev/null && adb shell rm /sdcard/swoopdive.mp4

adb shell input keyevent HOME; sleep 1; order agree off > /dev/null; browser; sleep 3; echo "The yes is taken back"; if front MainActivity; then ok "the browser is closed, the first page is there"; else no "the browser is closed, the first page is there"; fi
if adb logcat -d -s AndroidRuntime:E | grep -q "$PKG"; then no "the app never broke down"; adb logcat -d -s AndroidRuntime:E | tail -30; else ok "the app never broke down"; fi
echo "$good good, $bad bad. Pictures: $OUT"; kill $logs 2> /dev/null; [ "$bad" = 0 ]
