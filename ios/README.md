# SwoopDive for iPhone, in the making

There is nothing to install yet. This is the source of version 0.1, for people who want to look or build it.

You say or type what you want; it answers aloud, in your language, and does what an iPhone lets an app do. "Stop" ends everything at once. The first start asks only what you want to call it.

## What it can do

| | |
|---|---|
| Calendar | read, add, move, delete |
| Reminders, alarms, timers | read, add, tick off, delete |
| People | find a number or address in your contacts |
| Messages, mail | written for you in Apple's own window; you press Send. WhatsApp and Telegram open with the text in it |
| Calls | the iPhone asks you once more before it rings |
| Apps, pages, maps | opened by name or address, the way to a place |
| Your own shortcuts | run by name, with the result brought back |
| Pictures | looks at a photo that you take or choose, only when you ask |
| Siri, Shortcuts, Action button | "Hey Siri, talk to SwoopDive"; "Ask SwoopDive" as a step in your own shortcuts |
| Memory, skills, talks | kept on the iPhone; you can read, change and delete all of it |

## What it cannot do

- **It cannot tap, type or read in other apps.** Apple allows that to no app from the App Store. On a computer SwoopDive can; on an iPhone it opens the app, and you do the rest.
- It never sends a message alone, and it cannot pay.
- It does not hear you while it is closed. Siri opens it.
- Its pages are in English. You can speak to it in the languages that the iPhone's own speech recognition knows.

## Which AI answers

- **Apple's model on the iPhone**, where there is one: no key, no cost, no internet. It is small, good for everyday orders and wrong more often than the big ones.
- **Claude, GPT, Grok, DeepSeek or Perplexity** with your own key, or any other service that speaks OpenAI's format, also on a computer in your own network.

The key is kept in the iPhone's Keychain and goes only to its service. Before the first word goes to a service, the app says to whom and asks. Your voice is turned into words on the iPhone.

## Build and test

```bash
cd ios/SwoopCore && swift test        # what needs no phone; on a Mac with Xcode 26 or later
open ios/SwoopDive.xcodeproj          # the app, for iOS 26 or later
```

`ios/tools/project.py` writes the Xcode project, `ios/tools/words.js` takes over the stop words of the computer's app. [What comes later](NEXT.md).

## What was tested, and what not

Everything so far ran on test machines: the unit tests, the app's own tests inside iOS simulators, and orders to real AIs on a made-up phone. **Nobody has used it on a real iPhone yet.** So the microphone, its own voice in the room, the camera, real messages and calls, and Siri are not proven.
