# The Rust app beside the version with Electron

State of branch `tiny`, 26 December 2026, 14:30. Measured against `twelve` b4b37c5.

- **works**: it ran in the Rust app and the result was looked at; how, stands behind it.
- **part**: its Rust part has tests of its own, or the call was answered, but nobody has used it through the app yet.
- **written**: it compiles for that system and has never run there.
- **missing**: it is not there.

On Windows and Linux the app has never started. Everything there that is the app's own JavaScript or its pages is the same file as on the Mac, so it counts as written.

| What | macOS | Windows | Linux |
|---|---|---|---|
| Window with its eight pages | works: every page opened, Job page seen in a real picture (tiny/test/try.js) | written | written |
| Minimize, maximize, close | works, on the same points as in 0.12.4 | written: drawn by the page, looks right on the Mac (tiny/test/corner.js) | written, the same |
| Job with real clicks and typing | works: 2 real runs in a small test window, which kept its own record | written | written |
| Job page follows the steps live | works, seen (test/app-live-log.test.js) | written | written |
| Floating bar | works: opened, seen after a job; typing a job into it by hand not tried | written | written |
| Box beside the work | works, seen during a job | written | written |
| Voice button | written | written | written |
| Card at the top for questions | part: its window opened in an unseen run; answering not tried | written | written |
| Choice of the AI in the bar | written | written | written |
| Volume and music commands | written | written | written |
| Files dropped in | written | written | written |
| Files pasted | written | written | written |
| Small picture of a file | written | missing: the sign of its kind is shown | missing, as in 0.12.4 |
| Voice in (microphone, "Hey") | part: microphone and sound parts of the web view are there; nobody has spoken to it | written | missing: the web view's switch for the microphone is not turned on yet |
| Voice out | part: 94 voices of the system are offered; not heard | written | written |
| Hearing the computer's sound | part: tests of crates/sound; not captured in the app | written | written |
| Standby and emergency | written | written | written |
| Schedule | written: its clock starts with the app; no plan has run | written | written |
| Wallet and passwords in the keychain | part: tests of crates/seal; from source only a mark is written, never the real keychain | written | written |
| Skills, memory, history, log | part: the history of the test jobs was written and read back; the rest not tried | written | written |
| One window only | written: a test run leaves this out | written | written |
| Which screen | works with one screen; two not tried | written | written |
| Stay awake | part: asked for during each job and given back after it, macOS said yes | written | written |
| Shortcut for the bar | part: macOS took it; not pressed | written | written |
| Icon in the menu bar or tray, menus | part: made without an error; not clicked | written | written |
| Updates | part: tests of crates/update with a stand-in for the app; the real app never | written | written |
| Start at login | written: not tried, it would change this Mac | written | written: the app's own file, as before |
| Program for Claude (MCP) | works: both ways of starting it, 0.6 s, six tools listed | written | written |
| Command line | part: its help comes; `see` and `run` not tried | written | written |
| Settings, keys and history of an old version | part: tests of crates/seal; never in a packed app | written | written |
| Sleep, lock, other screens plugged in | written | written | written |
| All AIs (own key, subscription, on this computer) | part: only the made-up AI on this computer | written | written |
| Packed and signed app | part: packed, never started | written | written |
