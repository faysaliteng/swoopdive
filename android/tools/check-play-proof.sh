#!/usr/bin/env bash
# Can tools/check-play.sh say no? Puts every forbidden thing into a build for Google Play on purpose, one after the other, and looks whether it is found in the
# finished APK and in the finished bundle, by its right name. Before and after that the clean build has to pass. Takes some minutes; GitHub runs it with every change.
set -u
cd "$(dirname "$0")/.." || exit 2
IN=app/src/playRelease; C=$IN/kotlin/com/swoopdive/app; APK=app/build/outputs/apk/play/release/app-play-release-unsigned.apk; AAB=app/build/outputs/bundle/playRelease/app-play-release.aab
[ -e $IN ] && { echo "$IN is there already. This puts its own things there and takes them out again, so it does not touch it."; exit 2; }
trap 'rm -rf app/src/playRelease' EXIT
good=0; bad=0; ok() { good=$((good + 1)); echo "ok    $1"; }; no() { bad=$((bad + 1)); echo "FAILS $1"; }
build() { rm -f $APK $AAB; ./gradlew --console=plain -q assemblePlayRelease bundlePlayRelease > build-proof.log 2>&1 && [ -f $APK ] && [ -f $AAB ] && return 0; tail -30 build-proof.log; return 1; }
clean() { rm -rf app/src/playRelease; build || { no "the clean build: it cannot be built"; return; }; for f in $APK $AAB; do if tools/check-play.sh $f; then ok "the clean build passes: ${f##*/}"; else no "the clean build passes: ${f##*/}"; fi; done; }
# found <what it is called> <what has to stand in the line>: builds it with what has just been put in
found() {
    build || { no "$1, $2: it cannot be built"; rm -rf app/src/playRelease; return; }
    for f in $APK $AAB; do
        out=$(tools/check-play.sh $f); r=$?
        if [ $r = 1 ] && echo "$out" | grep -F "FORBIDDEN $1: " | grep -F -- "$2" > /dev/null; then ok "$1, in ${f##*.}: $(echo "$out" | grep -F "FORBIDDEN $1: " | grep -F -- "$2" | head -1 | cut -c1-170)"; else no "$1, $2, in ${f##*.}: exit $r"; echo "$out"; fi
    done
    rm -rf app/src/playRelease
}
manifest() { mkdir -p $IN; echo "<?xml version=\"1.0\" encoding=\"utf-8\"?><manifest xmlns:android=\"http://schemas.android.com/apk/res/android\">$1</manifest>" > $IN/AndroidManifest.xml; }
code() { mkdir -p $C; printf 'package com.swoopdive.app\n\n%s\n' "$1" > $C/Poison.kt; }

clean
A="an accessibility service"
code 'class Poison : android.accessibilityservice.AccessibilityService() { override fun onAccessibilityEvent(e: android.view.accessibility.AccessibilityEvent?) {}; override fun onInterrupt() {} }'
manifest '<application><service android:name="com.swoopdive.app.Poison" android:exported="false" android:enabled="false" android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"><intent-filter><action android:name="android.accessibilityservice.AccessibilityService" /></intent-filter></service></application>'
found "$A" "AndroidManifest.xml)"
code 'class Poison : android.accessibilityservice.AccessibilityService() { override fun onAccessibilityEvent(e: android.view.accessibility.AccessibilityEvent?) {}; override fun onInterrupt() {} }'
found "$A" ".dex)"
mkdir -p $IN/res/xml; cp app/src/full/res/xml/hands.xml $IN/res/xml/hands.xml; sed -i.bak 's/@string\/[a-z_]*/@string\/app_name/g' $IN/res/xml/hands.xml; rm $IN/res/xml/hands.xml.bak; found "$A" "accessibility-service (" # an APK gives its files other names, so what stands in them counts
mkdir -p $IN/res/xml; cp app/src/full/res/xml/hands.xml $IN/res/xml/another_name.xml; sed -i.bak 's/@string\/[a-z_]*/@string\/app_name/g' $IN/res/xml/another_name.xml; rm $IN/res/xml/another_name.xml.bak; found "$A" "accessibility-service ("
p() { manifest "<uses-permission android:name=\"android.permission.$2\" />"; found "$1" "android.permission.$2"; }
p "drawing over other apps" SYSTEM_ALERT_WINDOW
p "the list of all apps" QUERY_ALL_PACKAGES
p "messages or the list of calls" READ_SMS
p "messages or the list of calls" SEND_SMS
p "messages or the list of calls" READ_CALL_LOG
p "installing apps" REQUEST_INSTALL_PACKAGES
p "a permission that is not on the list" READ_CONTACTS
code 'class Poison { @android.webkit.JavascriptInterface fun press() {} }; fun poison(w: android.webkit.WebView) = w.addJavascriptInterface(Poison(), "poison")'; found "a bridge from web pages into the app" "avascriptInterface"
code 'fun poison() = "https://console.x.ai"'; found "a page where AI keys are sold" "console.x.ai"
code 'fun poison() = "https://example.com/settings/billing"'; found "a page where AI keys are sold" "example.com/settings/billing"
mkdir -p $IN/res/values; echo '<?xml version="1.0" encoding="utf-8"?><resources><string name="poison" translatable="false">Get a key at https://openrouter.ai/settings/keys</string></resources>' > $IN/res/values/poison.xml; found "a page where AI keys are sold" "openrouter.ai/settings/keys"
mkdir -p $C/test; printf 'package com.swoopdive.app.test\n\nclass Poison\n' > $C/test/Poison.kt; found "the test build" "com/swoopdive/app/test/"
W="words of the full version"
mkdir -p $IN/res/values; echo '<?xml version="1.0" encoding="utf-8"?><resources><string name="poison" translatable="false">First switch on my accessibility service</string></resources>' > $IN/res/values/poison.xml; found "$W" "accessibility service"
code 'fun poison() = "What you order is paid after three seconds."'; found "$W" "three seconds"
mkdir -p $IN/assets; printf '/** A note. */ const say = "What you order is paid after three seconds."; /* Another note. */\n' > $IN/assets/poison.js; found "$W" "three seconds"
mkdir -p $IN/assets; printf '/** A note with\n * https://console.x.ai in it. */\n' > $IN/assets/poison.js; found "a page where AI keys are sold" "console.x.ai"
# One sentence of its texts, one of its code, one of its pages, and one of its classes, each as it stands there.
L=$(grep -m1 'name="step_access_idle"' app/src/full/res/values/strings_full.xml); [ "$L" ] || no "a sentence of the full version to try with"
mkdir -p $IN/res/values; echo "<?xml version=\"1.0\" encoding=\"utf-8\"?><resources>$(echo "$L" | sed 's/name="[a-z_]*"/name="poison" translatable="false"/')</resources>" > $IN/res/values/poison.xml; found "$W" "$(echo "$L" | sed 's/^[^>]*>//; s/<.*//' | cut -c1-20)"
code 'fun poison() = "may a browser at \u0022no app here is called \u0022"'; found "$W" "no app here is called"
mkdir -p $IN/res/raw; grep -m1 -i "other apps" app/src/full/res/raw/privacy.txt > $IN/res/raw/poison.txt; [ -s $IN/res/raw/poison.txt ] || head -3 app/src/full/res/raw/privacy.txt > $IN/res/raw/poison.txt; found "$W" ".txt)"
mkdir -p $C/phone; printf 'package com.swoopdive.app.phone\n\nclass HandsService\n' > $C/phone/Poison.kt; found "code of the full version" "Lcom/swoopdive/app/phone/HandsService"
clean
# The other version is another app, and has all of it.
./gradlew --console=plain -q assembleFullRelease > build-proof.log 2>&1 || tail -30 build-proof.log
out=$(tools/check-play.sh app/build/outputs/apk/full/release/app-full-release-unsigned.apk); r=$?; echo "$out"
if [ $r = 1 ] && echo "$out" | grep "FORBIDDEN $A: .*Manifest" > /dev/null && echo "$out" | grep "FORBIDDEN another app: it is called com.swoopdive.full" > /dev/null; then ok "the full version is refused"; else no "the full version is refused: exit $r"; fi
# What cannot be read is no proof.
echo nothing > build/no-build.apk; tools/check-play.sh build/no-build.apk; [ $? = 2 ] && ok "a file that is no build is neither good nor bad" || no "a file that is no build is neither good nor bad"
rm -f build-proof.log; echo; echo "$good good, $bad bad"; [ $bad = 0 ]
