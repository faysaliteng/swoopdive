# SwoopDive for Android, in the making

There is nothing to install yet. This is the source of the app, for people who want to look or build it.

You say or type what you want, and it does it in the apps on your phone. It works through Android's accessibility service: it reads what stands on the screen, taps, types, drags and scrolls, with a pointer of its own and a small box that tells what it does.

**Two versions come from this one source.**

| | `full` | `play` |
|---|---|---|
| Where it works | in all your apps | in a browser of its own |
| How | Android's accessibility service | no such service is in it, not even one that is switched off |
| Where it will come from | an APK outside the store | Google Play |
| Its name for Android | `com.swoopdive.full` | `com.swoopdive.app` |
| State | works, see below | only begun: its browser is not built yet, and the app says so |

What both share lies in `app/src/main`, what only one of them has in `app/src/full` and `app/src/play`. `tools/check-play.sh` reads a finished `play` build and refuses it when anything of the other one, or anything else that Google Play does not allow, is in it; `tools/check-play-proof.sh` puts each of these things in on purpose to see that it does.

What follows is about the full version.

- **Voice.** It listens for its name while the box is on the screen, waits while you think, answers aloud when you spoke, and asks aloud. "Stop" ends everything. The phone's own recognition turns the sound into text, so which languages and accents it understands is up to the phone.
- **You decide.** "Ask first" or "Auto". Drafts stay drafts. Before something is paid that you ordered you have three seconds to say no; what you did not order waits for your yes. Each of these can be changed in the settings, by voice or in writing too.
- **Yours.** It remembers what you tell it to, learns skills in your own words, and keeps your last sessions on the phone until you delete them.
- **Your AI.** Your own key for OpenAI, Anthropic, Google, xAI, DeepSeek, Perplexity and others, or a model on a computer in your network.

**Tested** on 2 January 2027 on emulators, by `device-test.sh`: Android 11, 12 and 13: 84 of 84 checks, Android 14 and 16: 86 of 86. Among the checks: a form, a drag, scrolling, a contact, the questions before sending, deleting and paying, a draft that stays one, an order by voice with and without a pause, a spoken yes, memory, a skill, and the screen switched off. A spoken "stop" holds the hands within a few milliseconds and ends the job after about half a second. On top of that 186 tests without a phone.

The version for Google Play was tested by `browser-test.sh` in its own browser: 104 of 104 checks on Android 11, 12, 13, 14 and 16. Among them: a form, every kind of letter, a drag, a drawn line, the questions before sending and deleting, before terms are accepted and before a password is changed, the demo without a key, a payment that is left to the person's own press, pictures in which password and card fields are black, pause and stop, and a page that Android builds anew in the middle of a job.

In these tests the steps came from a script instead of an AI, and the words reached SwoopDive through Android's speech interface in writing, without sound.

**Not tried:** Android 17 (its emulator breaks down on the test machines), a real phone, a real microphone (on Android 11 also whether it hears while another app is in front), how the voice sounds, a real AI on Android itself (four jobs with one were done on a simulated phone in December), the extra permission that Android asks for with apps from outside the Play Store.

**Limits that come from Android:**

- From Android 14 on, Android shows its own questions (may this app use the camera?) only to the person. SwoopDive says so, waits, and goes on.
- Google Play does not allow an app that uses this service to plan and carry out actions by itself, unless it is made first of all for people with disabilities. So the full version comes from elsewhere, and there is a second one for Google Play.

```bash
./gradlew assembleFullDebug assemblePlayDebug     # needs JDK 17 or newer and the Android SDK
./device-test.sh                                  # all checks of the full version, on the device or emulator that adb sees; it adds one made-up contact
./gradlew bundlePlayRelease && tools/check-play.sh app/build/outputs/bundle/playRelease/app-play-release.aab
```
