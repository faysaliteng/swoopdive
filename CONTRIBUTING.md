# Help build SwoopDive

SwoopDive is free and open source, and it gets better with every computer, app and AI it meets. You do not have to write code to help:
a job that went wrong, told well, is worth as much as a repair.

## What would help most

- **Try it on your Windows 10 or 11 PC.** So far it is tested on GitHub's Windows Server machines and on Windows 11 in a virtual machine.
- **Try what is new in 0.11 for real.** Standby, "Are you OK?" and plans were tested on a Mac with made-up pages and people. Nobody has tried them with WhatsApp, Teams, a phone app or a mail program yet, and not on Windows. Agree on it first with the person who gets the call or the message.
- **Check a guide.** [`guides/`](guides) tells the AI how 107 programs are used. Only the one for Blender was tried in the real program. Take one for a program that you know well, correct what is wrong or has moved, and name the page where it stands.
- **Do you use a screen reader, or do you know somebody who does?** No blind person has tried yet how SwoopDive reads the screen aloud. What is missing, what is too much?
- **Try it on a Mac with an Intel chip.** The app is built for it, but nobody has tested it there yet.
- **Run the random test with another AI:** `npm run bench`, on a Mac. Send us the result, also when it is bad. Bad ones show us what to mend.
- **Linux.** It works with X11 and was tried on Ubuntu 24.04 with GNOME, on an ARM computer. Wayland is missing (portals for the screen and for remote control), and so are tries on KDE, Xfce and Fedora. `sh scripts/linux-desk.sh node test/linux-live.js` tests the helper on a small desktop of its own.
- **Working behind your window on Windows.** On a Mac SwoopDive can do that; on Windows not yet.
- **The sliding puzzle.** It is the one page of the random test that is still missed now and then, out of time.
- **Languages.** The rules for sending, paying and deleting know 17 languages, and the name is still missed in some, Tamil and Vietnamese among them. Real voices and more languages would help most.

## Something went wrong?

[Open an issue](https://github.com/faysaliteng/swoopdive/issues) and tell us:

1. what you asked for, in your own words;
2. what it did, and what it should have done;
3. your system (macOS or Windows, and its version), the SwoopDive version, and the AI you used.

A picture or a film helps. **Look at it first:** no passwords, keys, addresses or messages of other people in it, please.

**You found a security hole?** Do not describe it in public. Report it privately, as [SECURITY.md](SECURITY.md) says.

## Change the code

You need Node 20 or newer; on a Mac also Apple's Command Line Tools (`xcode-select --install`).

```bash
git clone https://github.com/faysaliteng/swoopdive.git
cd swoopdive
npm ci
npm run build:helper     # on a Mac only: builds the helper that moves the mouse
npm test                 # every test, without network
npm run app              # starts the app from the source; it needs Rust (https://rustup.rs)
```

[Layout](README.md#layout) says what lies where. Then:

1. For something big, open an issue first, so that nobody works for nothing.
2. Make a branch in your own fork and keep the change to one thing.
3. Add a test that fails without your change and passes with it.
4. Run `npm test`, and try it on a real screen when it touches the mouse, the keyboard or the pictures.
5. Open a pull request against `main`. Say what changes for the user and how you tested it. GitHub then runs the tests on macOS and Windows.

## What we hold on to

- **No false talk.** A number in the README comes from a run that somebody really did. Say it when something was not tested, and where others are better.
- **No answers in advance.** What the AI is told must not contain solutions or examples made for our own test pages.
- **Any AI.** A change must not work with one company's models only, unless it is about that company's service.
- **A guide or a skill is no permission.** Neither may loosen what is asked before something is sent, paid for or deleted.
- **You see what it does.** Its pointer goes to every place it clicks, and Escape twice always stops it.
- **Private things stay private.** No telemetry, no open port, no keys in files or logs. What goes out, and where to, stands on the [privacy page](https://swoopdive.com/privacy.html).
- **Some behaviour is the owner's decision** and written down in [OWNER-APPROVED.md](OWNER-APPROVED.md). Please open an issue before you change any of it.

Be kind to each other. Questions are welcome, also the simple ones.

## Licence

SwoopDive is under the [MIT licence](LICENSE.md). By sending a change you agree that it is published under the same licence, and you confirm that you may give it.
The names and logos have [a page of their own](TRADEMARKS.md).
