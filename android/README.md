# SwoopDive for Android, in the making

There is nothing to install yet. This is the source of the app, for people who want to look or build it.

You say or type what you want, and it does it in the apps on your phone. It works through Android's accessibility service: it reads what stands on the screen, taps, types, drags and scrolls, with a pointer of its own and a small box that tells what it does.

- **Voice.** It listens for its name while the box is on the screen, waits while you think, answers aloud when you spoke, and asks aloud. "Stop" ends everything. The phone's own recognition turns the sound into text, so which languages and accents it understands is up to the phone.
- **You decide.** "Ask first" or "Auto". Drafts stay drafts. Before something is paid that you ordered you have three seconds to say no; what you did not order waits for your yes. Each of these can be changed in the settings, by voice or in writing too.
- **Yours.** It remembers what you tell it to, learns skills in your own words, and keeps your last sessions on the phone until you delete them.
- **Your AI.** Your own key for OpenAI, Anthropic, Google, xAI, DeepSeek, Perplexity and others, or a model on a computer in your network.

**Tested** on 1 January 2027 on emulators, by `device-test.sh`: Android 11: 45 of 45 checks (without the voice), Android 12 and 13: 64 of 64, Android 14 and 16: 66 of 66. Among the checks: a form, a drag, scrolling, a contact, the questions before sending, deleting and paying, a draft that stays one, an order by voice with and without a pause, a spoken yes, memory, a skill, and the screen switched off. A spoken "stop" holds the hands within a few milliseconds and ends the job after about half a second. On top of that 155 tests without a phone.

In these tests the steps came from a script instead of an AI, and the words reached SwoopDive through Android's speech interface in writing, without sound.

**Not tried:** Android 17 (its emulator breaks down on the test machines), a real phone, a real microphone, how the voice sounds, a real AI on Android itself (four jobs with one were done on a simulated phone in December), the extra permission that Android asks for with apps from outside the Play Store.

**Limits that come from Android:**

- Android 11 gives the microphone only to the app that is in front. There SwoopDive is typed to.
- From Android 14 on, Android shows its own questions (may this app use the camera?) only to the person. SwoopDive says so, waits, and goes on.
- Google Play does not allow an app that uses this service to plan and carry out actions by itself, unless it is made first of all for people with disabilities. As it is, it will have to come from elsewhere.

```bash
./gradlew assembleDebug     # needs JDK 17 or newer and the Android SDK
./device-test.sh            # all checks, on the device or emulator that adb sees; it adds one made-up contact
```
