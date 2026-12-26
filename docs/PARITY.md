# The Rust app beside 0.12.4, on the Mac

State of 26 December 2026, 16:30, commit 14f147c. A line stands under "Seen" only when it ran in the Rust app on a Mac on this day and somebody looked at the result. What only stands in the code, compiles or has tests of its own parts is under "Not seen". Windows and Linux are not in this list.

How it was seen:

- **unseen**: the whole app on a Mac with Apple chip, with no window on the screen, as a debug build. The AI is a made-up one unless a name stands there.
- **screen**: the same app with its windows on the screen and real clicks.
- **GitHub**: the packed app on a Mac of GitHub, opened and used with a real mouse and real keys (`tiny/test/mac-hands.js`), about 15:25, so before the last repairs.

## Seen

| What 0.12.4 can do | How it was seen in the Rust app |
|---|---|
| Opens, and its window is there | GitHub |
| Started a second time it shows the first one, there is only one | GitHub |
| The red button closes the window, the app stays | GitHub |
| The buttons of the window on the same points as in 0.12.4 | screen, compared in pictures |
| All pages of the settings | unseen: 534 presses on 180 controls, 0 wrong; after a second start everything was still set, 0 wrong. This says that each control does something and is kept, not that what it sets works in a job |
| Sign in the menu bar with its menu | GitHub: seven entries read |
| The shortcut brings the bar, with the keyboard | GitHub |
| An order written in the bar, Return | GitHub: 1.9 s to the first click |
| Real clicks and real typing in another program | screen: two jobs in a small test window, which kept its own record. GitHub: the same |
| Job page follows the steps | screen |
| Box beside the work | screen |
| Small round button, and back to the bar | unseen (`features.js`) |
| Round voice button | unseen: its shape in a picture |
| Choice of the AI in the bar, with its models | unseen: opened, in a picture |
| Claude Code, Codex, Grok, DeepSeek | unseen: one job each on a made-up shop, all four right |
| Card at the top: "Allow now", "Don't", no answer | unseen, on a made-up computer (`asks.js`) |
| Files chosen and pasted, a job with files | unseen (`features.js`) |
| A plan starts at its time | unseen (`features.js`) |
| Locked: a plan waits and starts after the unlock | unseen, with a notice under a name of our own (`ONLY=lock`) |
| Learns of sleep and waking | unseen: the notices arrive |
| Escape twice ends the job | unseen: the helper's line was given to the app, no key was pressed (`rest.js`) |
| "Hey SwoopDive" and an order, understood and done | unseen: the sound of a file, put in behind the microphone (`voice.js`) |
| The microphone opens although the settings window was never opened | unseen, with WebKit's made-up microphone (`unseen-mic.js`) |
| Natural voice for the answer | unseen: made, and its words understood; not played |
| Two screens: bar, card and small button | unseen: five made-up pairs, also one screen pulled out (`screens.js`) |
| Keeps the computer awake during a job | unseen: asked for, macOS said yes, given back |
| The page or the engine breaks off, and is there again | unseen (`rest.js`) |
| Half a settings file: told, put aside, "Ask first" stays | unseen |
| Links go to the browser, not into the window | unseen: the address was handed over, no browser opened (`features.js`) |
| Program for Claude (MCP) | started in both ways, six tools listed; none of them called |
| Command line `run`, `see`, `services` | the packed app for tests, without a window |

## Not seen

None of the results that this list is made from shows these in the Rust app on a Mac. Runs on GitHub after 15:25 are not in it.

Sound
- a real microphone, a room, and macOS's own question for the microphone
- anything played aloud: answers, the system's voices, the alarm
- hearing the sound of the computer, and with it the fact check, lessons, and calls
- volume, mute, and next song by command (a test for GitHub exists, no result seen)
- the speech models fetched by the app itself

Mouse, keyboard and windows
- a file dropped with the mouse (a test for GitHub exists, no result seen)
- "Quit" in the menu: at 15:25 it failed on GitHub twice; no later result seen
- the yellow and the green button of the window, pressed
- real Escape keys, and the pause when a hand takes the mouse
- the card, the voice button and the choice of the AI, used with a real mouse
- two real screens
- macOS's own notice of the lock, and real sleep

Jobs
- calls, messages, mail and shopping in real programs
- signing in with a stored password, a new account, the wallet in a payment
- black password fields in the picture for the AI
- memory, skills and guides used in a job (only their pages were pressed)
- a correction while a job runs, and orders in other languages than English
- standby and emergency (only their pages were pressed)
- work behind another window
- a key of one's own for OpenAI, Google, Anthropic, OpenRouter and the others, except DeepSeek; OpenCode; a real model on this computer

The app itself
- settings, keys and history that 0.12.4 has left behind, in the real Keychain
- the update from 0.12.4, and the next update after it
- start at login (a test for GitHub exists, no result seen)
- the packed app for Macs with Intel chip
- hours of running
