# What comes after version 1.0

Each point names what it needs first. Nothing here is built yet.

## Before the app goes to App Review (for the owner)
1. **Ask Apple to approve the demo.** The reviewers get no key: the makers of the AI services do not allow a key to be passed on. For an app with an account Apple wants a way in, and takes a demo mode instead only "with prior approval by Apple" ([App Review Guidelines, 2.1(a)](https://developer.apple.com/app-store/review/guidelines/#app-completeness)). So ask first, through App Store Connect, and write the answer into the review notes. Apple also wants the demo to show "your app's full features and functionality". Three things it cannot show, because they need an AI: understanding free sentences, saying what is on a photo, and working on a website by itself. Say so when you ask, and offer a film of all three.
2. **Say in the review notes how to see everything without a key.** Plain orders (an alarm, a timer, the calendar of a day and so on) work on every iPhone with no AI at all. The text is ready in [store/review-notes.txt](store/review-notes.txt); what stands in [square brackets] is still missing. Where Apple's own model is on the iPhone it is already chosen. Everywhere else "Try the demo, without an AI" is on the first page after the name, and "Demo, without an AI" is in Settings under AI. The demo does real things with fixed orders: calendar, reminder, timer, contacts, message, mail, call, way, web page, photo, memory, shortcut. For the last one make a shortcut with the name "Pay the demo".
3. **Name, texts and the answers for the forms** are in [store/listing.txt](store/listing.txt). The age has to be 18+: the app asks for 18, and it has a browser of its own.
4. **DeepSeek and Perplexity** are not in the store build until their makers have said yes by mail (`Services.asked`).

## Apple's big model, without a key
Since iOS 27 an app can ask Apple's model in its private cloud: 32,000 tokens, no key, a daily limit for each person. Needed: Apple's entitlement `com.apple.developer.private-cloud-compute`, which the holder of the developer account asks for ([conditions](https://developer.apple.com/private-cloud-compute/)). In the code it becomes a third kind of `Brain` beside `Client` and `AppleBrain`. Without the entitlement the app would crash at the first question, so it stays out until Apple has given it.

## Looking at the screen
Since iOS 27 an app may see the whole screen after the person has chosen it in Apple's own picker ([ScreenCaptureKit](https://developer.apple.com/documentation/screencapturekit/capturing-screen-content-on-ios)). SwoopDive could then look at any app and say where to tap. It still could not tap. Needed: a real iPhone with iOS 27, because the simulator does not have this.

## Seen while the app is not in front
A Live Activity with what is being done and a Stop button. Apple asks for one as soon as a Siri action starts recording.

## SwoopDive's own voices
The computer's app has voices of its own. On the iPhone, 1.0 uses the best voice that iOS has. Needed: a measurement of memory, heat and speed on a real iPhone.

## SwoopDive on your computer, led from the phone
The phone gives orders, hears the answers, sees what is done and can stop it. The work is done on the computer, by the SwoopDive that is there.

Apple's rule for this (App Review 4.2.7): the computer belongs to the user, both are in the same local network, everything runs on the computer, and there is no shop.

The computer's app needs a new door for it:

1. **Off at first.** The user turns it on in the computer's settings. It listens only in the local network and shows itself by Bonjour as `_swoopdive._tcp`.
2. **Pairing by sight.** The computer shows a code for two minutes that the phone's camera reads: address, the fingerprint of a certificate made on this computer, and a secret for one use. From then on both talk over TLS and know each other by their certificates. Each phone can be thrown out on the computer.
3. **Few words.** From the phone: `order`, `stop`, `pause`, `go on`, `answer` (to a question). To the phone: the pieces of the answer, what is being done, the three seconds with what they are about, questions, and on request a small picture of the window that is worked in.
4. **Stop first.** `stop` goes past every queue and needs no AI. If the line breaks, the computer finishes nothing that pays or deletes.
5. **Keys stay where they are.** The computer's AI keys and its wallet never go to the phone.

On the phone most is there already: the talk, the hearing and the voice. New are a `Brain` that passes the order on, and the pairing page.

## Hands on the phone itself
No app from the App Store may tap in other apps. Apple's tools for that belong to Xcode's tests and need Developer Mode. That would be something for developers, outside the store, and a project of its own.
