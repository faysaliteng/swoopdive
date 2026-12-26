# The Rust core

`core/` is SwoopDive's logic as a plain Rust library, without Node. `core-node/` makes it an addon, so that the JavaScript tests judge it. The JavaScript in `src/` and `app/lib/` stays as it is until the last module has moved; whoever ports changes nothing there. A mistake found in the JavaScript is carried over as it is and reported.

What the owner allowed (OWNER-APPROVED.md, CLAUDE.md) holds here too: a port narrows nothing and adds no question. It does what the JavaScript does.

| where | what |
|---|---|
| `core/src/modules/<name>.rs` | one file for one of `src/`: `hand-lines.js` is `hand_lines.rs` |
| `core/src/app/<name>.rs` | the same for `app/lib/`; its name is `app/<name>` everywhere |
| `core/ported/<name>.json` | what is ported, its tests, and the commit and day of the JavaScript it was made from |
| `core/compare/<name>.js` | cases of your own for the difference finder (only for what keeps a state or takes functions) |
| `core/src/js/` | JavaScript's ways in Rust. `use crate::js::*;` brings all of it |
| `core/src/proc.rs` | other programs, below `js/programs.rs` and for the app itself |
| `core/src/wire.rs` | the door of the app: `call(op, args, body)` |
| `core/tests/` | tests in Rust, without Node: JavaScript's ways, the door, other threads. `cargo test -p swoopdive-core` |

There is no list of modules to enter yours in: the build finds the files. So nobody gets in anybody's way.

## Porting a module, step by step

`S` is the scratchpad, `<who>` your name. Your own clone and your own folder for what is built:

```sh
git clone -q -b core $S/sw-core $S/sw-core-<who> && cd $S/sw-core-<who>
ln -s $S/eleven-git/node_modules node_modules; ln -s $S/eleven-git/app/node_modules app/node_modules
printf 'node_modules\napp/node_modules\nhandoff.md\n' >> .git/info/exclude
export PATH=$PATH:$HOME/.cargo/bin CARGO_TARGET_DIR=$S/sw-core-<who>-target.noindex   # in every call: a shell forgets it
```

1. `node core/port.js <name>` writes the beginning: every constant of the file with its **final** value (also expressions that are put together with `new RegExp`), every expression inside a function with its line, and the list with its tests. Never copy a word list or an expression by hand.
2. Write the functions. Take typed arguments (`&str`, `f64`, a struct) for the logic, and `Value` where things come in many shapes. `exports()` at the end turns `Value` into those and back.
3. `core/ported/<name>.json`: move each finished export from `left` to `exports`. What stays in `left` stays JavaScript, with the reason; it is counted and told at each run.
4. `bash $S/cargo.sh core-<who> cargo build -j 2`. Names that begin with `core` have a place of their own, only for builds of the core that take seconds: no release build and no clippy over everything there. Those go through the two old places, under another name.
5. `node core/compare.js <name>` until it says `0 differences`. It takes seconds: do it before the tests. It works in a home folder of its own, starts no program and calls nobody. A function of a module that needs `fs` or `child_process` gets nothing by chance: write cases for it (`core/compare/journal.js` is an example with files and a clock, `one-at-a-time.js` with an async one, `hand-lines.js` with one that keeps a state), or enter it in `plain` of the list when it only computes. Whatever is tested by cases alone goes into `byHand`.
6. `node core/test.js <name>`: the tests of the module, on JavaScript and on Rust. It fails when Rust fails a test that JavaScript passes, when fewer tests ran, and when no call went to Rust. `--wire` sends plain data through JSON, the way of the app. It needs no `heavy.sh` for a single module, as long as it opens no window and ends within a minute; longer runs go through `bash $S/heavy.sh <who> …`. **Never a bare `node --test`**: it takes over the screen.
7. `node core/port.js --check <name>`: whether all expressions and lists are there, and whether the JavaScript has changed since. What you wrote in another way on purpose goes into `own` of the list: the name of the constant, or the expression as `/…/flags`.
8. `cargo fmt`, commit your three files.

When the JavaScript of a ported module changes, `--check` names the commit it was made from and the line `git diff <commit> -- <file>`; carry it over, then `node core/port.js --stamp <name>`.

## What to write for what

| JavaScript | Rust |
|---|---|
| `x.a.b`, `x?.a` | `x.get("a")`, `x.path("a.b")`: undefined where there is none. `x.need("a")?` throws the TypeError of JavaScript |
| `String(x \|\| '')`, `String(x)`, `Number(x)`, `!!x` | `x.text()`, `x.string()`, `x.num()`, `x.truthy()` |
| `x \|\| d`, `x ?? d`, `{ a = d }`, `(a = d)` | `x.or(d)`, `x.nn(d)`, `x.un(d)`: three different things |
| `x === 'a'`, `x === y` | `x == "a"`, `x == y` |
| `{ a: 1 }`, `[1, 2]`, `{ ...x, a: 1 }` | `obj! { "a" => 1 }`, `arr![1, 2]`, `x.spread(&[&obj! { "a" => 1 }])` |
| `null`, `undefined`, an `Option` | `Null`, `Undefined`; `None` becomes undefined |
| `/…/iu.test(t)`, `t.replace(/…/g, f)` | `re!(r"…", "iu").test(t)`, `re!(r"…", "g").replace_with(t, \|m\| …)`, `m.s(1)`; the source between the slashes letter by letter |
| `t.length > 40`, `t.slice(0, 200)` | `s::len(t) > 40`, `s::slice(t, 0, 200)` |
| `t.toLowerCase()`, `.trim()`, `.normalize('NFC')` | `s::lower(t)`, `s::trim(t)`, `s::nfc(t)` |
| `${n}`, `Math.round`, `Math.hypot`, `toFixed`, `\| 0` | `num::to_str`, `num::round`, `num::hypot`, `num::to_fixed`, `num::int32` |
| `throw new Error(m)`, with a `code` | `throw!("…")`; `let e = Value::error("Error", m); e.set("code", c); return Err(e)` |
| `JSON.parse`, `JSON.stringify` | `json::parse(t)?`, `json::text(&v)`, `json::stringify(&v, 2)` |
| `fs.…Sync`, `path.join`, `os.…`, `process.env` | `fs::…`, `fs::join`, `os::…`, `os::var` with Node's errors (`e.get("code") == "ENOENT"`) |
| `new Date()`, `getHours()` … | `Date::now()`, `.parts()`, `Date::local(…)`, `.iso()`; the zone is the host's |
| `require('./words').count(x)` | `module("words").call("count", &[x])?` |
| `require('child_process')`, `Intl`, `fetch` | `builtin("child_process")`, `global("Intl")` |

`module("…")` gives the Rust module when it is ported and the JavaScript one until then. **So nobody waits for anybody**, and the order of the groups is free. Call it where it is used, not once at the start (modules that need each other would run in a circle). When both are in Rust and it is called often, call the function itself: `super::words::count(t)`.

`builtin` and `global` are Node's own while the tests run. The app without Node has only what is built in Rust: so far `child_process`; the rest its group builds in the end.

**Processes.** `builtin("child_process")` has `spawn`, `execFile`, `spawnSync` and `execFileSync`, in an app of its own from `core/src/js/programs.rs`, with Node's events, streams and errors. A port calls them as the JavaScript does: `builtin("child_process").call("spawn", &["sh".into(), arr!["-c", x], obj! { "windowsHide" => true }])?`, then `c.get("stdout").call("on", &["data".into(), func!(|d| …).into()])?`; `programs::lines(&c.get("stdout"), |line| …)?` gives whole lines, also from the made-up program of a test. `node core/processes.js` starts programs in 82 ways, with Node's and with ours, and compares what is told of them; `node core/processes.js <module>` runs the tests of a module with its JavaScript on both, `node core/test.js <module> --processes` those of a ported one with Rust on both sides of the pipe. The layer below, `swoopdive_core::proc`, knows no JavaScript and may be called from any thread. `Emitter` is Node's EventEmitter. One difference is known and stays: a pipe whose reader was destroyed (`c.stdout.destroy()`) is shut when the next bytes come out of it, Node shuts it at once; the program learns of it one write later. Not there, because no module uses it: `pipe()`, `read()`, `for await` of a stream, other encodings than UTF-8, `signal`, `uid`, `fork`, `exec`.

## Functions, promises, clocks

- What a test hands in (a helper, a watcher, a session, a signal) stays where it is; Rust reads and calls it in place: `helper.call("click", &[x])?`, `hud.call_if("label", &[t])?` for `hud.label && hud.label(t)`. What is changed on either side is seen on both. Each such step costs about as much as a small call: read a big list once with `x.plain()`.
- `await x` is `aw(x).await?`, of anything: a promise of JavaScript, one of Rust, a plain value. It gives way for exactly one turn, as in JavaScript, so tests that look at the order hold. `helper.call("shot", &[])?` alone only starts it.
- An exported async function: `"run" => async_func!(|a| run(a[0].clone()).await)`. It runs at once up to its first `await`. Not awaited in JavaScript: `spawn(async move { … })` and go on.
- `Promise.race`, `Promise.all`: `aw(race(vec![…]))`, `aw(all(vec![…]))`. `new Promise((r) => { wake = r; })`: `let p = Promise::new();`, later `p.resolve(v)`, meanwhile `aw(p.clone())`.
- `now`, `sleep` that are handed in: use them when they are functions, otherwise `now()` and `sleep(ms)`. `set_timeout`, `set_interval`, `clear`; `.call_if("unref", &[])`.
- `src/one-at-a-time.js` shows all of this in one small file.
- `func!([state] |a| …)` clones `state` into the function. State that a closure of JavaScript keeps in `let` is an `Rc<Cell<…>>` or `Rc<RefCell<…>>`. **Never hold a `borrow()` across an `await` or a call to a function that was handed in**: take the value out first (`let t = state.borrow().text.clone();`).
- Everything lives on one thread. `Value` cannot go to another one, and nothing here blocks. What reads or waits gets a thread of its own and sends plain Rust data back: `let port = far::port(move |line: String| …);`, in the thread `port.send(line)`. Each piece is taken here in a turn of its own, in order, like an event of a pipe in Node, and as long as a port is there the process does not end. A port of `far::loose` lets it end (`unref`); `far::keep(1)` and `far::keep(-1)` say it by hand. For one answer: `aw(far::work(move || slow(&path), |r| Ok(r.into())))`.

## The kinds of numbers

`"n" => 5` and `"n" => 5.0` are the same. A `usize` or `u32` goes into a value as it is, back out it is an `f64` (`x.num()`); `x.num() as usize` cuts and turns NaN into 0.

## For the app

`swoopdive_core::wire::call("sending.goesOut", &json!([{…}]), &[])` gives `Result<(serde_json::Value, Vec<u8>), Fault>`; `start` is the same without waiting. A function or an object with functions comes back as a handle (`{ "$": "obj", "id": 7, "fns": ["append"] }`), called as `"#7.append"` and let go with `"free"`. A call from the page has its price, so many go together: `"batch"` with a list of `[op, args]`, `"map"` with `[op, [args, args, …]]`. A function of the page cannot be handed in this way: such exports are for callers in Rust.

A panic becomes an error with the code `EPANIC`, in the addon and at the door. For that the app must be built with `panic = "unwind"`.

## Mistakes that are easily made

- `t.replace("a", "b")` replaces the first one in JavaScript, all of them in Rust: `t.replacen("a", "b", 1)`.
- `[…].sort()` sorts as text, also numbers: `v.sort_by(|a, b| s::cmp(&a.string(), &b.string()))`.
- `HashMap` has no order. Where the order is ever seen, `Obj`, `IndexMap` or a list.
- Rust's own `is_alphanumeric`, `is_whitespace`, `trim`, `to_string()` of an `f64`, `f64::round`, `as i32` do not do what JavaScript does. `js::s` and `js::num` do.
- A place that was found (`find`, `m.start()`) is in bytes and is used with Rust's slices; a number that goes out or stands in the source counts UTF-16 units (`m.index16()`, `s::slice`). Never mix them.
- `/x/g.test(t)` in JavaScript goes on where it stopped the last time. Ours always begins at the front. Where the JavaScript sets `lastIndex = 0` first, that is the same; where it does not, look closely.
- `for (const x of list)` sees what is added meanwhile, `list.iter()` is the list as it stood.
- `catch (_) {}` is `let _ = …;`, not `?`.
- A constant that depends on `process.platform`: `port.js` writes the one of this Mac and says which ones differ. Make those by `os::platform()`.
- What a function holds stays as long as the function: an object with a function in it that holds the same object is never freed. Use `a.this` in there, as `createLineReader` in `hand_lines.rs` does.
- `sort_by` of Rust may panic with a comparison that is no proper order (NaN). `num::sort(&mut v, |a, b| a.n - b.n)` takes it as JavaScript does.
- A function returns what JavaScript returns, not only the same truth: `waits && x` gives `waits` back when that is `""` or undefined.
- `x.get("a")` of something the host holds may be a getter with an effect. Read it as often as the JavaScript does.
- What differs, on purpose: half an emoji (a text cut inside a pair) is left away. Where a text is cut into pieces that belong together again, cut with `s::chars` or `char_indices`. The words of a `JSON.parse` error are V8's in the usual cases, not in all.

## "I am not a robot"

`src/human-check.js` and the parts about such checks are moved later, by somebody else. They stay JavaScript: call them with `module("human-check")`, exactly where the JavaScript does, and do not write them anew. Called in: `gate.js` (100, 145, 198, 240, 241, 278 to 282, 318), `loop.js` (287 to 292, 327), `live-loop.js` (50, 96, 102, 216, 593 to 610, 1575), `mcp.js` (16, 34, 110, 372, 397, 449), `planner.js` (116, 129), `ax-snapshot.js` (2, 105), `claude-driver.js` (13, 31, 114), `claude-lines.js` (8, 30, 33), `line-driver.js` (8, 104), `chat-driver.js` (7, 186). The lines are those of commit e364d99.

## The groups

Sizes in KB of JavaScript, state of e364d99, with the modules that came with de28ea5. amounts, curve, hand-lines, journal, language, one-at-a-time and sending belong to the foundation and are in no group. Because of `module("…")` all can begin at the same time; the numbers behind say on whom a group leans most.

1. **Rules** (201): gate 34, secrets 23, card-fields 15, fence 14, people 13, wipes 9, planned 9, managers 9, named 9, grounding 8, judge 8, corrections 8, habits 7, early 6, stray 5, outgoing 5, ask-card 5, addresses 5, grants 4, used 2, system-asks 2, home 1. Leans on nobody; nearly everybody leans on it, so gate, secrets and people first.
2. **The screen** (205): screen-words 40, ax-snapshot 30, icons 22, steer 14, perceive 12, rows 11, watch 11, screen-stream 11, one-window 10, web 9, which-screen 8, marks 8, monitor 4, keypad 4, speed 3, icon-math 3, choice 3, colors 2. Leans on 1. Rows, colors and marks first.
3. **Lines and drivers** (229): line-driver 74, chat-driver 36, cli-lines 28, claude-driver 27, claude-lines 18, packed 17, formats 16, simple 13. Leans on hand-lines, 1 and 4.
4. **What it knows** (211): skills 36, schedule 31, files 28, listening 27, skill-finder 22, memory 19, plans 12, guides 12, known 12, pdf-words 7, tunes 5. Leans on 1.
5. **The edge** (228): mcp 74, loop 51, native 15, helper-client 14, planner 10, native-mac 10, services 10, badge 9, tempmail 7, ask 6, dialog 4, voice 4, model 3, caller-session 3, linux-helper 3, win-helper 2, open-file 2, words 1. Leans on 1, 2, 4. First of all processes and pipes in Rust (`builtin("child_process")` without Node), which others need too.
6. **Wallet, files and updates of the app** (224): app/raw-log 24, wallet-hand 20, app/updates 18, app/store 16, wallet 15, app/models 15, app/log-words 14, app/swap 13, wallet-rules 10, app/linux 10, vault 9, app/peek 8, app/files 7, app/unpack 7, app/keyring 6, app/keys 5, app/upkeep 5, app/claude 4, app/repair 4, app/look 4, app/reach 3, app/mac-app 2, app/installed 2, app/reader 2, app/moved 1, app/permission-names. Leans on nobody.
7. **The service of the app** (195): app/service 97, app/schedule 25, app/plan-book 20, app/skills 16, app/fact-check 16, app/skill-files 8, app/noted 3, app/steps 3, app/look-up 2, app/fade 2, app/floats 2, app/awake 1. Leans on 6, 8 and 9.
8. **Voice** (188): app/quick 30, app/voice 28, app/words 20, app/ears 18, app/wording 16, app/hear 16, app/sounds 10, app/near 12, app/spotter 8, app/mouth 7, app/names 6, app/letters 5, app/voice-worker 5, app/hear-window 3, app/one-ear 2, app/loudness 1, app/talk-worker 1. Leans on nobody. The two workers load a native library (sherpa-onnx) and stay until last.
9. **While nobody is there, and the card at the top** (191): app/standby 34, app/help-words 29, app/watch-over 23, app/absent 19, app/hands 17, app/call-voice 8, app/public-lines 5, app/absent-host 4, app/ai-switch 33, app/card 8, app/card-host 7, app/answers 4. Leans on 8. Whoever is done first helps group 5 with `loop`.

**live-loop** (335), two people; the lines are those of e364d99. It is one function, `createLiveLoop`, and in it one more, `run`, in which 116 KB are one function `execute`. A folder `core/src/modules/live_loop/` with `mod.rs`:
- first, together and before anything else, `state.rs`: what `createLiveLoop` keeps (`struct Live`) and what `run` keeps in `r` and its `let`s (`struct Run`), each field a `Cell` or `RefCell`, both handed on as `Rc`. A closure of JavaScript becomes a function that takes them.
- person A: `words.rs`, all that stands before line 206 and after 2201 (63 KB, no state: `needs`, `pays`, `forbids`, `instructions`, `describeCall`, …; it can be ported, compared and committed on its own first), then `session.rs`, the frame, the pictures, the talk with the model and the reflexes: 206 to 592 and 1799 to 2201.
- person B: `places.rs`, 593 to 1098 (where something stands, what is in front, scrolling, `byItsName`), with `typing.js` (5), then `execute.rs`, 1099 to 1798: cut into one function for what is checked before a step, one for the question or the pause, one for each kind of step, one for what is told afterwards.
- `run` moves over as a whole or not at all: until both halves stand, `createLiveLoop` stays in `left` of the list and only `words.rs` counts as ported.

## What is ported

From these states of the JavaScript the foundation was made:

| module | commit | its time |
|---|---|---|
| src/amounts.js | 2b2a5fe | 2026-12-25 20:13 |
| src/curve.js | 1e7e965 | 2026-12-25 03:02 |
| src/hand-lines.js | 1a0fa97 | 2026-12-26 12:36 |
| src/journal.js | f74d991 | 2026-12-26 11:15 |
| src/language.js | d3c8773 | 2026-12-25 05:16 |
| src/one-at-a-time.js | 944f058 | 2026-12-26 03:41 |
| src/sending.js | 1a0fa97 | 2026-12-26 12:36 |

Every later one is not entered here (eight people would meet in this table) but by the tool, as `from` in `core/ported/<name>.json`. `node core/port.js --check` goes through all of them, names each one's commit and time, and says which JavaScript has changed since.

## Dependencies

regress 0.12 (MIT or Apache-2.0; the expressions, with ECMAScript's grammar; a copy in `core/vendor/regress` with four small changes, see there), memchr (MIT or Unlicense), unicode-normalization (MIT or Apache-2.0, its tables Unicode-3.0) with tinyvec (Zlib, Apache-2.0 or MIT), indexmap, equivalent and hashbrown (MIT or Apache-2.0) with foldhash (Zlib), serde_json with serde_core and itoa (MIT or Apache-2.0) and zmij (MIT); only in the addon: napi-sys (MIT), libloading (ISC) with cfg-if or, on Windows, windows-link (MIT or Apache-2.0). This is what `cargo tree` names for macOS, Windows and Linux; Cargo.lock lists a few more that are not built.
