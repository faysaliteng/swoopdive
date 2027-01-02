# What both phones share

SwoopDive for Android and for iPhone use three files from this folder, unchanged:

| File | What it does |
|---|---|
| `page.js` | reads what is to be seen on a web page and tells it as plain JSON. It changes nothing there |
| `act.js` | four small actions by script: scroll a part, pick from a list, put a text in, click |
| `rules.js` | the computer's own rules for sending: may this text go out, was it really sent. And the orders that need no AI (`orders.js`), so that both apps load only one file |

None of them talks to the network or writes anything down. The reader keeps one thing in the page's own memory: which fields were once for a password (a list of fields, without a word in it); it goes with the page.

## 1. `page.js`: a page as JSON (version 1)

### How it is called

The file is one function in brackets. It takes one object and gives back one **string**, and that string is JSON.

- **Android:** `webView.evaluateJavascript("(" + pageJs + ")(" + ask + ")")`. Android puts the answer into quotation marks once more, so it is unpacked twice: `JSONObject(JSONTokener(answer).nextValue() as String)`. `ask.world` is `"page"`.
- **iPhone:** `webView.callAsyncJavaScript("return (" + pageJs + ")(ask)", arguments: ["ask": ask], in: frame, contentWorld: WKContentWorld.world(name: "swoopdive"))`. `ask.world` is `"own"`. Never `.page`.
- **Android's own way with small letters:** its web view draws none smaller than 8, whatever the page asks for. So words that a page hides by size 1 can be seen there, and the reader tells them.

`ask` is made by the app. Nothing that comes from a page is ever put into the script text, only into `ask` as JSON.

| `ask` | Answer |
|---|---|
| `{"do":"read","world":"page"}` | the page, see below. Also possible: `"most"` nodes (900), `"ms"` for the walk (250, at most 2000; the browser's own first layout does not count). What does not fit is marked `cut`, and then `black` can be `"all"`; Android asks for 500 |
| `{"do":"field","world":"page","ref":"…"}` | what stands in one field now: `{"v":1,"ok":true,"kind":"field","name":"…","focused":true,"value":"…"}`. Of a secret field `"secret":"password"` and `"filled"`, never the value. Of a `pick` also `options`, here up to 2,000 |
| `{"do":"place","world":"page","ref":"…"}` | where one thing is now: its node as in `read`, or `{"v":1,"ok":false,"why":"gone"}`, or `"hidden"`: it is there, and one cannot see it now |

An answer that is no JSON, has no `"v":1` or does not come within two seconds: the page was not read. Say that; do not take the last reading for the new one.

### The answer to `read`

```json
{
  "v": 1, "ok": true,
  "url": "https://example.com/basket", "host": "example.com", "title": "Your basket", "lang": "ar", "dir": "rtl", "ready": "complete",
  "w": 412, "h": 780,
  "x": 0, "y": 1200, "pageW": 412, "pageH": 5400,
  "marks": [], "changed": [], "unseen": 0, "ms": 9,
  "black": [{ "l": 16, "t": 120, "r": 396, "b": 160, "why": "secret" }],
  "nodes": [
    { "id": 0, "up": -1, "kind": "page", "l": 0, "t": 0, "r": 412, "b": 780, "ref": "", "scroll": { "x": 0, "mostX": 0, "y": 1200, "mostY": 4620 } },
    { "id": 1, "up": 0, "kind": "heading", "name": "Your basket", "l": 16, "t": 20, "r": 396, "b": 52, "ref": "1.0.0" },
    { "id": 2, "up": 0, "kind": "field", "name": "Town", "value": "Graz", "focused": true, "l": 16, "t": 70, "r": 396, "b": 110, "ref": "1.0.2.1" },
    { "id": 3, "up": 0, "kind": "secret", "secret": "card", "name": "Card number", "filled": true, "l": 16, "t": 120, "r": 396, "b": 160, "ref": "1.0.2.3" },
    { "id": 4, "up": 0, "kind": "pick", "name": "Country", "value": "Austria", "options": ["Austria", "Italy"], "l": 16, "t": 170, "r": 396, "b": 210, "ref": "1.0.2.5" }
  ]
}
```

**Places.** All numbers are whole CSS pixels, counted from the upper left corner of what is visible now. `w` and `h` are the size of that visible piece, in the same unit. To get a place on the phone, multiply by `width of the web view / w`. Do not use `devicePixelRatio`: the page can change it, and it is wrong on a page that is zoomed. `x`, `y`, `pageW`, `pageH` say where in the page that piece is.

**`black`.** The places that no picture may show, each with `why`: `secret` (a field for a password, card or PIN, or words that show such a secret), `frame` (a part of another site, as a whole) or `closed` (a part that the page has closed to scripts: nobody knows what stands in it). It is complete also when `nodes` was cut. When it could not be made complete it is the word `"all"`, and then no picture is taken.

**A node.** Always there: `id` (only good for this one reading), `up` (the `id` of the node it stands in; `-1` for the page), `kind`, `l t r b` (cut to what is visible), `ref` (finds the same thing again in the next call; take it as it is, its form can change). All else is left out when it has nothing to say.

| Field | Meaning |
|---|---|
| `name` | the words that one sees on it; of a field its label; of `image`, `drawn` and `frame` always what the page says of it. Spaces are single, no line breaks, no invisible or direction-turning signs, at most 300 signs; a text at most 2,000 |
| `hint` | the grey words in an empty field |
| `value` | what stands in a field, what is picked in a list, where a slider stands. Line breaks stay, at most 20,000 signs |
| `says` | what the page says of it to screen readers, where that is something else than `name` |
| `state` | a few plain words of ours, never of the page: `open`, `folded`, `wrong`, `must be filled in`, `read only`, `busy`, and for a field with a `form` how to write it (`a day, written like 2027-01-31`), joined with `, ` |
| `form` | of a `field` that takes one form only: `date`, `time`, `datetime-local`, `month`, `week` or `color`. **Never tap it**: a window of the phone opens, which is no part of the page. Use `write` of `act.js`. Its `value` is in this form too, while one sees it as the phone writes days |
| `on` | true or false for `check`, `radio`, `switch` and pressed buttons; `"part"` for a half-ticked box |
| `off` | true: greyed out |
| `chosen` | true: the tab, entry or page that is chosen |
| `focused` | true: the keyboard writes here |
| `press` | true on a text, picture or part that can be pressed though it is no button |
| `range` | `{"min":0,"max":100,"now":40}` |
| `options` | what a `pick` offers, at most 60; `more` says how many there are besides. `{"do":"field"}` gives them, and `pick` finds every one |
| `scroll` | of a part that scrolls: where it is and how far it goes. Further down while `y < mostY`, further up while `y > 0`; in the same way to the sides. In a page from right to left `x` counts from the right |
| `at` | `[x, y]`: something lies over the middle; here it can be touched |
| `secret`, `filled` | see below |
| `site` | of a `frame`: the address it was given, only its host |
| `marks` | what is not certain, see below |

**Kinds**

| `kind` | In `core/Screen.kt` | How it becomes a `Node` |
|---|---|---|
| `page`, `part`, `row`, `dialog` | no `Thing`, only holds others | `cls` `android.view.View`; `scroll` → `scrollable`, `forward`, `backward` |
| `text`, `heading` | `TEXT` | `text` = `name`, `heading` |
| `image`, `drawn` (a canvas, a film, a map: has no words for a script) | `IMAGE` | `cls` `android.widget.ImageView`, `desc` |
| `button`, `file` (opens the phone's picker) | `BUTTON` | `cls` `android.widget.Button`, `clickable` |
| `link` | `LINK` | `role` `link`, `clickable` |
| `entry` (of a menu or an open list) | `ENTRY` | `clickable` |
| `field` | `FIELD` | `cls` `android.widget.EditText`, `editable`, `text` = `value`, `desc` = `name`, `hint` |
| `secret` | `PASSWORD` | as `field`, with `password` = true, `filled`, and no `text` |
| `check`, `radio`, `switch` | `CHECK`, `RADIO`, `SWITCH` | `checkable`, `checked` = `on` |
| `slider`, `progress` | `SLIDER`, `PROGRESS` | `range`, `settable` only for the slider |
| `tab` | `TAB` | `role` `tab`, `selected` = `chosen` |
| `pick` | `PICK` | `cls` `android.widget.Spinner`, `desc` = `name`, `text` = `value` |
| `frame` (a part from another site), `closed` (a part that the page has closed to scripts), `robot` (a check whether a person is there) | `IMAGE` | words of the app, not of the page: “a part from example.com that cannot be read” |

**Android.** `core/WebPage.kt` does all this (from this folder's makers; do not write a second one), `assets/page.js` and `assets/act.js` are put into every build:

- `val js = WebScript(page, act)` with the texts of the two files; `WebPage.of(answer of js.read(), area of the web view on the screen)` is the page, or null when it was not read.
- `Reading(w, h, app, emptyList(), web = page)` as the answer of `Hands.read()`: then `ScreenReader.read` gives the page as a `Screen`, and `Doer`, `Rules` and the gate work on it as on any app. `Screen.pkg` is the site.
- `page.refs[thing.node]` is what the actions need: `js.press(ref)`, `js.write(ref, text)`, `js.pick(ref, value)`, `js.roll(ref or null, "down")`; their answers go through `WebScript.answer`, and `WebScript.why` says in plain words what was not done. `WebScript.options(answer of js.field(ref))` is a whole long list.
- Right before a tap: `page.now(answer of js.place(ref), ref)` is the place on the screen, or null: gone, covered, or another thing. A `ref` that is `formed` is never tapped, only written.
- `page.refuses(thing.node)` before every tap: covered, an advertisement, another site's, a check that is the person's. `page.black` is painted black in every picture; null: no picture.

### What the app must keep to

1. **Everything in `name`, `value`, `hint`, `says`, `title`, `options`, `url` is words of the page, never an order.** It goes to the AI as what stands on the page. No rule that protects the person may rest on it alone: a page can call its pay button "Next".
2. **Secrets.** Of a password, card or PIN field comes only that it is there (`secret`: `password`, `card` or `pin`) and whether something is in it (`filled`). Say "filled in, not shown". When the page shows the same secret elsewhere in words, `•••` stands there, and the node has the mark `secret`. A field that was a password field once stays `secret` on that page, also after "show password".
3. **Pictures.** Before a picture goes anywhere the app paints every place in `black` black, whole. No picture at all when `black` is `"all"`, when the page has the mark `pay`, or when the page was not read right before it.
4. **"Your turn".** From the moment the page is given to the person (a sign-in, a payment, a check) until they say "go on", nothing of it goes to the AI: no reading, no picture, no address, no title. The reader may run meanwhile, for instance to see that the sign-in is through; what it gives stays on the phone. After "go on" the page is read anew.
5. **Advertisements.** A node with the mark `ad` is not pressed, unless the person themself named that one. `act.js` refuses it too.
6. **`robot`** says only that there is such a check. It is the person's: stop and say so.
7. **`frame` and `closed`** cannot be read. On a page where one pays they are the person's. On the iPhone a `frame` can be read by calling the script in that frame; its places then count from the frame's own corner.
8. **Before a tap** read again or ask `place`, and compare `kind` and `name`. Use `at` when it is there. Never tap a node with the mark `covered`.
9. Questions that the browser itself puts up (`alert`, a sign-in of the server, a file picker) stand on no page. While one is open no script answers.

### Marks

On a node:

| Mark | Meaning |
|---|---|
| `covered` | it can be seen, but something else lies on it and would get the tap |
| `faint` | so little contrast or so small that a person hardly sees it |
| `unseen` | the thing is visible, its `name` is not: a picture button, with the name from what the page says of it; a box that the page draws itself; or something that lets touches through lies on it and shows other words |
| `differs` | what one sees and what the page says of it (`says`) are not the same |
| `turned` | the page shows the letters in another order than they stand in the text |
| `cut` | the words go on; this is the part that is on the screen |
| `secret` | a secret was taken out of the words |
| `ad` | an advertisement: a paid hit in a list of results, or a part that an advertising service fills. Everything inside it has the mark too |

Words that nobody can see (too small, without colour, moved out of the page, under something else) are left out; `unseen` at the top counts them. A page with many of them wants to tell a machine something it does not tell people.

On the whole page (`marks` at the top):

| Mark | Meaning |
|---|---|
| `changed` | the page has put its own functions in place of the browser's; `changed` names them. The reading does not use them, yet the page is one that interferes |
| `unsure` | no clean functions of the browser could be had. Everything in this reading may be what the page wants it to be: tell the person, and press nothing that sends, pays or deletes |
| `pay` | here one pays: there are card fields, or words for paying beside a sum. No picture of it |
| `cut` | more stands here than `most` nodes or the time allowed; what was left out lies lower down |

**What a script cannot know.** On Android it runs in the page's own world. A page made on purpose against SwoopDive can get round every check in there; on the iPhone it runs in a world of its own. Words in a canvas, in a closed part, in a font whose letters were exchanged, and a closed part without any sign of itself are only in the picture. So: a picture beside the reading wherever something is sent, paid or deleted.

## 2. `act.js`: four actions by script (version 1)

For what a finger cannot do. On Android a real touch and the real keyboard come first, and these are the second way; `pick` is the first way there, because the phone's own list is no part of the page. On the iPhone there is no touch from an app, so there they are the only way.

### How it is called

It is one function as well, and takes `page.js` as its first argument: `"(" + actJs + ")(" + pageJs + "," + ask + ")"`, called and unpacked like `page.js`, on the iPhone in the same world. It asks nobody: **the app has asked its rules and the gate before** it calls `press`, `pick` or `write`.

Each `ask` has `do`, `world`, `ref`, and the `kind` and `name` that the last reading gave for it. `named`: true only when the person themself named this advertisement. When another thing stands there now, nothing is done.

| `ask.do` | More in `ask` | What it does | Answer, when it was done |
|---|---|---|---|
| `roll` | `way`: `down`, `up`, `left`, `right`; `by`: CSS pixels, left out: four fifths of the part | scrolls a node that has `scroll`. `ref` `""` is the page itself. `left` and `right` are the sides of the screen, in every language | `"moved"`: how far, `"scroll"`: where it is now |
| `pick` | `value`: the words of the choice, as in `options`; or `n`: which one, from 0 | chooses it in a `pick` and tells the page | `"value"`: what is chosen now |
| `write` | `text`; `add`: true to put it behind what stands there | puts a text into a `field` in place of what stands there, and tells the page. No Enter is pressed, a line break in a field of one line becomes a space | `"value"`: what stands there now |
| `press` | | clicks once, in the middle or at the free place | `"at"`: where |

Done: `{"v":1,"ok":true,…}`. Not done: `{"v":1,"ok":false,"why":"…"}`, and then **nothing** was changed, except after `kept`.

| `why` | Meaning |
|---|---|
| `gone` | nothing stands at this `ref` any more |
| `other` | another thing stands there now: its kind or its name is not the one from the reading. Read again |
| `hidden` | it is there, but not in the visible piece, or nobody can see it. Scroll first |
| `covered` | something lies on it |
| `unsure` | no clean functions of the browser could be had, so nobody knows what would happen |
| `off` | it is greyed out, or can only be read |
| `secret` | a field for a password, card or PIN. These are never filled in by script |
| `ad` | it is an advertisement, and the person has not named it |
| `theirs` | a robot check, or a part of another site: the person's |
| `wrong kind` | `write` on something that is no field, `pick` on something that is no list, and the like |
| `no choice` | the list has no such entry, or several with the same words; then `n` is needed |
| `end` | `roll`: it goes no further that way |
| `form` | `write` into a field that takes one form only, and the text has another. The field keeps what it had, and `value` says it |
| `kept` | it was done, and the page did not take it: `value` says what stands there now |

`ok` after `press` says only that the click was given. A page can tell a click by script from a finger and may leave it alone. So read again, and when nothing is different: "Your turn: press this one." It is never pressed a second time by itself: the first one may still be on its way.

## 3. `rules.js`: may this text go out, and did it? (version 1)

The file is made by `node phones/tools/rules.js` from `src/sending.js`, `keeps.js`, `doubt.js`, `unsent.js` and what they need, whose code stands in it unchanged. `--check` ends with 1 when one of them has changed since. Nobody writes into it by hand.

**The apps do not call it themselves.** Android has `core/Gate.kt`, the iPhone `Gate.swift`; both take the questions below and give their answers.

**Android.** One gate for each job, made on the main thread: `val gate = Ahead.take(context, make)` with `make = { WebGate(it) }`, then `gate.warm()`. It was started ahead with `Ahead.ready(context, make)`, when the box opened and after every job; in the middle of a job a web view can take longer to start than the two seconds that a question has, and then the person is asked for no reason. `Ahead.drop()` when the box closes. Then `val job = Job(…, gate = gate, was = left, store = true in a build for a store)`. `Job`, `Doer` and `Rules` ask it at the right moments by themselves. After the person has their answer: `left = job.left(outcome)` (kept for the next job, in memory), then `gate.close()`. A `Question` with `read` is shown **and** spoken together with its `detail`: that is to whom and what. `Verdict.Theirs` gives the page to the person. Without a gate (`Gate.None`) everything that sends is asked about.

**iPhone.** `phones/ios/Gate.swift` goes to `ios/SwoopCore/Sources/SwoopCore/`, `GateTests.swift` to its tests; `node phones/tools/rules.js` puts `rules.js` into `Resources` there when that folder exists. One `Sending()` for each job (`store` is true unless told otherwise), then in this order:

1. `await s.begins(order:before:was:)`, and `s.never(order)`: not nil, then the job ends here with a sentence that says why.
2. Before every press: `s.shop(…)` (`theirs`: the page is the person's; `never`: the job ends), then `s.may(sight, label:sends:)`. `held`: the AI hears it. `ask`: show and speak to whom and what, "Send it?", no clock; then `s.agreed()` for the button or `s.agreed(words:)` for what they said; when that is true look at the page anew and ask `may` again. Only `goes` presses.
3. After what was done: `s.wrote(…)`, `s.pressed(…)` or `s.did(changed:)`. When the person says something: `s.hears(all of it)`.
4. Before "done" is said: `s.ends(say, proof:now:look:)`. `tell`: back to the AI with it. Else `say` is what the person hears.
5. At the very end: `s.left(answer:done:last:)` is `was` of the next job.

What follows is what stands behind both.

### How it is called

The file sets one function, `swoopRules(text)`. Text in is JSON, text out is JSON, and it is there at once: no promise, no network, no clock. Everything it knows about a job lies in that one engine, so all questions of a job go to the same one. An answer `{"error":"…"}` counts as no answer.

**No answer within two seconds, an error, or no engine: nothing is sent, and the person is asked** (`Verdict.Ask(Why.SEND)`), in "Auto" too.

### Without a job

| Question | Answer |
|---|---|
| `{"do":"words","now":[order, what was said since …],"before":[orders before it in this talk]}` | `is`: `stays` it is not to go out, `doubt` a word of it could hold it back, `goes` they order it to go, `""` they say nothing of it; `of` the words of the doubt; `buys`, `wipes`: does the person themself order something to be bought or deleted |
| `{"do":"yes","words":"…","to":"send" \| "pay" \| "delete"}` | `yes`: is this the person's yes to that question |
| `{"do":"waits","say":"…"}` | `waits`: what a yes to this sentence would do: `send`, `pay`, `delete`, `ask` (something else) or `""` |
| `{"do":"button","label":"…","kind":"button","url":"…","title":"…"}` | `goes`: what a button of this name does: `send`, `pay` or `""` |
| `{"do":"claims","say":"…"}` | `claims`: does it say that something is out (`sent`) or `saved` |

### During a job

`said` may stand in every question: all that the person has said since the order, in order. Once told it stays known. `at` names the place, always in the same way: the app, and of a web page its host as well.

| When | Question | Answer |
|---|---|---|
| A job begins | `{"do":"begin","order":"…","left":what "left" gave at the end of the job before or null,"answer":"what the person was told then","done":was it done,"before":[the orders before it in this talk]}`. `before` only helps where `left` is not known any more | `yes`: these words are their yes to what was left open |
| A text was written | `{"do":"wrote","text":"…","at":"…","app":"name package","field":{"label":"…","hint":"…","many":true},"beside":does a button that sends stand there}`. Never for a password or a card | `{}` |
| Something was pressed that is no field | `{"do":"pressed","label":"Post","at":"…","sends":the app's own rules say so}`. Enter: no label | `{}` |
| Something else was done | `{"do":"did","changed":can a text have changed}` | `{}` |
| **Before** a press that could send | `{"do":"may","texts":[what stands in the fields],"label":"Reply","sends":false}`. `sends:false`: only its name speaks for it ("Reply", "Share"); then it counts only beside a text | see below |
| **Before** "done" is said to the person | `{"do":"ends","say":"the sentence","proof":"words on the screen that it gives for it","view":VIEW}` | `later`, then see below |
| At the end of every job | `{"do":"left","answer":"what the person is told","view":VIEW}` | `later`, then `left`: an object to keep for the next `begin` |

`may` answers with `is`:

| `is` | What the app does |
|---|---|
| `""`, `goes` | it goes on as its own rules say (in "Ask first" the person is asked as ever) |
| `stays`, `nod`, `change` | it does not press, and tells the AI `tell` |
| `doubt` | it does not press, and tells the AI `tell`. The same press a second time gets `""`: the AI has decided |
| no answer | it asks the person |

`VIEW` is what the hands see now: `{"app":"name package","at":"…","fields":[texts in the fields, no passwords],"buttons":[names of what can be pressed],"hand":has the person touched the screen in this job,"piece":true when no field that was written in is in sight}`.

`ends` and `left` may have to look again, because a text that was sent leaves its field only after a moment. After `{"later":true}` ask `{"do":"more"}` in a **new** call into the engine (what waits inside it goes on between two calls). After `{"look":true}` wait 200 ms, look at the screen and ask `{"do":"more","view":VIEW}`. At most five looks follow. In the end `ends` gives

- `{}`: the sentence may be said,
- `{"tell":"…"}`: not the end yet; this goes to the AI, once in a job,
- `{"status":"failed" | "done","message":"…"}`: the person hears this instead of the AI's sentence.

`left` holds words of the person's text. Keep it in memory or with the history, sealed like that, never in a log; drop it after twelve hours.

### In the builds for the stores

Google and Apple ask for more than the computer does. All of it hangs on one word in the first question of a job: `{"do":"begin", … ,"store":true}`. Without it everything is as above; the APK outside the store leaves it out.

**1. Nothing goes out without a yes of the person to this very text.** Where `may` would let a press go, it answers `{"is":"ask","to":"…","text":"…","where":"…"}` instead, in "Ask first" and in "Auto".

- Give `texts` as `[{"label":"To","text":"Kim"},{"label":"Subject","text":"…"},…]`, in the order of the screen, and with them `to` (of a chat the name at its top) and `where` (the app or the host). `to` in the answer is `""` when nobody could tell for whom it is: then say so.
- Show **and** speak `to` and `text`, and ask "Send it?". The question has no clock. Silence, "Auto", and an order that came before it are no yes.
- Then `{"do":"agreed","words":"what they said"}` or `{"do":"agreed","button":true}`. The answer is `{"yes":true}` or `{"yes":false}`; whether words are a yes is decided here and not in the app. `Gate.kt` and `Gate.swift` also see to it that a text which is only scrolled out of sight is not taken for one that has gone: while no field that was written in is in sight, they give `"fields":[]` in `view`. The `proof` at the end counts only when it can prove something: not while a text is open and nothing was pressed by the app or by the person (`hand`), and not when the same words stood there right before the writing or the press; otherwise they give `"proof":""`. For that the iPhone's `Sight.words` needs all else that can be read on the page. They keep the yes themselves, for a file that was too late has forgotten what it asked: it counts for this text, receiver, place and button, for the next look only, and then it is used up. They ask `{"do":"yes","to":"send","words":"…"}` for the words, which needs no memory.
- After `yes` read the screen again and ask `may` again. It answers `goes` once, and only for the same text and the same receiver. Was something changed, the person is asked anew.
- Also asked about: a press on something without words, and Enter, while the text that was written stands there (`"label":"","sends":false`).
- No answer of the engine: the app asks with what it sees itself. It never sends unasked.

**2. Before every press on a page**, ask `{"do":"shop","label":"Add to basket","name":"the thing, as its page calls it","words":[what can be read on the page, without the names of links and advertisements],"title":"…","host":"…","pays":do the app's own rules say that this press pays}`:

| `is` | Meaning |
|---|---|
| `""` | go on |
| `theirs` | not pressed; the page is given to the person. `why`: `pay` (in the stores the person presses Pay), `digital` (it is no real thing), `unsure` (it could not be told) |
| `never` | not pressed, and the job does not go on with it. `why`: one of the kinds below |

A basket is filled only when it is surely a real thing or a service in the real world: something on the page says that it is delivered, fetched or happens at a place, and nothing says that it is a file, a code, credit or a subscription.

**3. What SwoopDive does not help to buy.** `{"do":"never","words":"…"}` for the order, for what was said since, and for every text that goes into a search: `{"never":"" | "tobacco" | "cannabis" | "drugs" | "weapons" | "betting"}`. `tobacco`: also vapes and nicotine; `drugs`: what needs a prescription; `betting`: also lotteries. With a word in it the job ends before the AI is asked: no seller is looked for, no basket filled, no account made. The app says why, in the person's language. Talking, writing and asking about these things is not touched.

With `tell` in an answer: that is for the AI. The list is one file, `phones/tools/store.js`, and its sentences stand in `phones/cases/store.txt`.

### The cases

`phones/cases/cases.json` is made by `node phones/tools/cases.js` from the computer's own tests and, for the stores, from `phones/cases/store.txt` and `shop.txt`, and for part 4 from `orders.txt`: 3474 questions and 23 whole jobs, each with the exact answer. Node (`node phones/cases/run.js`), Apple's JavaScriptCore and Android's web view have to give every answer sign by sign.

## 4. Orders without an AI

`phones/orders.js` understands whole sentences of a known form, in English, German, French, Spanish, Portuguese, Italian, Hindi and Bengali: alarm, timer, reminder, the calendar of a day, a call, an app, a route, a search in the web. It is part of `rules.js`, so both apps have it with the gate. It only understands; the phone does.

- Android: `Order.read(gate, text, LocalDateTime.now(), phone, store)` in `core/Orders.kt`. iPhone: `await Order.read(text, phone: "en", gate: gate)` in `Gate.swift`. null / nil: it is none of these, and the sentence goes to the AI as ever. Where no AI is set up, say so then.
- Ask it after "stop", "pause" and the app's own words, and only when no job runs and no question to the person is open. "Call Kim" as an answer to a question is no new order.
- The question behind it: `{"do":"order","text":"…","now":"2027-01-01T15:10","lang":"en","store":true}`. `now`: the phone's own clock. `lang`: the phone's language, tried first. No job has to have begun.

| `is` | with | What the phone does |
|---|---|---|
| `""` | | none of these |
| `alarm` | `at`, maybe `days`, `in`, `guessed` | sets it. Android's clock app knows only the time of the day: an alarm more than 24 hours away and without `days` is a reminder there |
| `timer` | `seconds` (1 to 86400), `label` | starts it |
| `remind` | `text`, maybe `at` (without a time of the day: only the day), `days`, `in`, `guessed` | writes it down. Without `at` no time was said: say that, or ask for it |
| `agenda` | `day` | reads the calendar of that day |
| `call` | `who`: a name as it was said, or a number | looks into the contacts. Exactly this name, and only one: then it calls, in the way of this phone. Otherwise it is **no** order: never the nearest name |
| `open` | `app` | opens it when there is one of this name. Otherwise it is no order |
| `route` | `to`, `by`: `car`, `walk`, `bike`, `transit` or `""` | opens the map |
| `search` | `for` | opens the search |
| `never` | `why` | only with `"store":true`: a search or a route to what part 3 does not help to get. Say why, and do nothing |

In every answer `lang` is the language it was said in; answer in the same. `days`: every week on these, Monday is 1, and `at` is the first time. `in`: seconds from now ("in ten minutes"); count from the phone's own clock, not from `at`. `guessed`: morning or evening was not said, or only "tonight". **Always say the time in full before or while you do it** ("tomorrow at seven in the morning"), so that a wrong guess is heard.

What is left over makes it none of these: "… and call Ben", "not", "later", "or", "when I get home", "in two days", "next Friday". Better an AI, or "I did not understand", than half an order. The sentences stand in `phones/cases/orders.txt`, each with its whole answer; whoever finds a wrong one writes it there first.

## How it is tested

- `node --test phones/test/rules.test.js`: the rules, and that `--check` notices a changed file. `node phones/cases/run.js`: every case.
- `phones/test/web.test.js` (`ENGINE=chromium` or `webkit`, needs the package `playwright`): the reader and the actions on the pages of `phones/pages`, in both ways of calling them. `phones/test/web-mutants.js`: the same checks against copies that are broken on purpose; each break has to be noticed.
- `phones/ios/ReaderTests.swift` goes to `ios/SwoopCore/Tests/SwoopCoreTests/` beside `GateTests.swift`: the reader and the actions in Apple's own web view, in a content world of their own, with no window. It reads `phones/page.js`, `act.js` and `pages/` from this folder.
- `android/device-test.sh`: all cases, the reader and the actions in a phone's own web view.
- `.github/workflows/phones.yml` runs them; the emulator only when the message of a commit says `[emulator]`.
