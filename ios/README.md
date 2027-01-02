# SwoopDive for iPhone, in the making

There is nothing to install yet. This is the source of version 1.0, for people who want to look or build it.

You say or type what you want; it answers aloud, in your language, and does what an iPhone lets an app do. "Stop" ends everything at once. The first start asks only what you want to call it.

## What it can do

| | |
|---|---|
| Calendar | read, add, move, delete |
| Reminders, alarms, timers | read, add, tick off, delete |
| People | find somebody in your contacts; the AI gets the name and a mark, the number stays on the iPhone |
| Messages, mail | written for you in Apple's own window; you press Send. WhatsApp and Telegram open with the text in it |
| Calls | the iPhone asks you once more before it rings |
| Apps, pages, maps | opened by name or address, the way to a place |
| Websites | read, filled in and pressed in a browser of its own, which also works by hand. Before something is sent, accepted or deleted you see what it is, and only your yes lets it go |
| Plain orders without any AI | an alarm, a timer, a reminder, a day of the calendar, a call, an app, a way, a search; in English, German, French, Spanish, Portuguese, Italian, Hindi and Bengali. Nothing of them leaves the iPhone for an AI |
| Your own shortcuts | run by name, with the result brought back |
| Pictures | looks at a photo that you take or choose, only when you ask |
| Siri, Shortcuts, Action button | "Hey Siri, talk to SwoopDive"; "Ask SwoopDive" as a step in your own shortcuts |
| Memory, skills, talks | kept on the iPhone; you can read, change and delete all of it |

## What it cannot do

- **It cannot tap, type or read in other apps.** Apple allows that to no app from the App Store. On a computer SwoopDive can; on an iPhone it opens the app, and you do the rest.
- It never sends a message alone. It never presses the button that pays, and it never fills in a password, a card or a code: then the page is yours, and you say when it goes on.
- It does not help to buy tobacco, vapes, cannabis, prescription medicine or weapons, nor to bet.
- It does not hear you while it is closed. Siri opens it.
- Its pages are in English. You can speak to it in the languages that the iPhone's own speech recognition knows.

## What its hands cannot do on a web page

An app from the App Store cannot touch the screen for you, also not in its own browser. Everything there is done by a script, and a page can tell that from a finger. Tried in the simulators of iOS 26.5 and iOS 27.2, each on a page made for it:

| | |
|---|---|
| Works | pressing a button, also one that watches the finger go down and up; writing into a field, into a field for text with formatting and into one that wants a date; boxes, lists, scrolling; copying by a button; a new window that the page opens; the page's own question before deleting |
| Does not work | a button that accepts only a real finger; starting sound; a menu that opens under a pointer; a double press; holding down; sending with the Enter key; pulling something, a slider, drawing |

In the second row it says that the page did not react, and gives the page to you: you do that one thing, press "Go on", and it works on from there. It never takes a press without an effect for done. Passwords, cards, codes and the button that pays are yours in any case.

## Which AI answers

- **Apple's model on the iPhone**, where there is one: no key, no cost, no internet. It is small, good for everyday orders and wrong more often than the big ones.
- **Claude, GPT or Grok** with a key from your own account at the service, under its terms, or any other service that speaks OpenAI's format, also on a computer in your own network. DeepSeek and Perplexity are in the test builds only, until their makers have said yes to being named. You must be 18 or older. These services belong to their makers; none of them is connected with SwoopDive or has endorsed it.

The key is kept in the iPhone's Keychain and goes only to its service. Before the first word goes to a service, the app says to whom and asks. Your voice is turned into words on the iPhone.

## Build and test

```bash
cd ios/SwoopCore && swift test        # what needs no phone; on a Mac with Xcode 26 or later
open ios/SwoopDive.xcodeproj          # the app, for iOS 26 or later
```

`ios/tools/project.py` writes the Xcode project, `ios/tools/words.js` takes over the stop words of the computer's app. [What comes later](NEXT.md).

## What was tested, and what not

On simulators with iOS 26.5 and iOS 27.2, with a made-up AI service on the same machine: the first start, a wrong key, "stop" in the middle of an answer and in the three seconds before something is deleted, calendar, reminders, contacts, the new name, memory, old talks, and that nothing leaves the phone before you agree. Orders to DeepSeek and to Apple's own model were tried on a made-up phone. Apple's speech recognition was tried on a Mac, in English, with a voice made by the machine.

Known so far:

- **Nobody has used it on a real iPhone yet.** The microphone, hearing you while it speaks, the camera, real messages and calls, your own shortcuts and Siri are not proven.
- Alarms work on the simulator with iOS 26. The simulator with iOS 27.2 refuses them without asking the person. Another developer reports the same of the iOS 27 simulator, and that his alarms work on a real iPhone with iOS 27.0 ([Apple's forum](https://developer.apple.com/forums/thread/849449), no answer from Apple). SwoopDive itself was not tried on a real iPhone.
- Claude, GPT, Grok and Perplexity have not been tried in this app with a real key.
