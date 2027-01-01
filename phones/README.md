# What both phones share

SwoopDive for Android and for iPhone use three files from this folder, unchanged:

| File | What it does |
|---|---|
| `page.js` | reads what is to be seen on a web page and tells it as plain JSON. It changes nothing there |
| `act.js` | four small actions by script: scroll a part, pick from a list, put a text in, click |
| `rules.js` | the computer's own rules for sending: may this text go out, was it really sent |

None of them talks to the network or keeps anything.

## 1. `page.js`: a page as JSON (version 1)

### How it is called

The file is one function in brackets. It takes one object and gives back one **string**, and that string is JSON.

- **Android:** `webView.evaluateJavascript("(" + pageJs + ")(" + ask + ")")`. Android puts the answer into quotation marks once more, so it is unpacked twice: `JSONObject(JSONTokener(answer).nextValue() as String)`. `ask.world` is `"page"`.
- **iPhone:** `webView.callAsyncJavaScript("return (" + pageJs + ")(ask)", arguments: ["ask": ask], in: frame, contentWorld: WKContentWorld.world(name: "swoopdive"))`. `ask.world` is `"own"`. Never `.page`.

`ask` is made by the app. Nothing that comes from a page is ever put into the script text, only into `ask` as JSON.

| `ask` | Answer |
|---|---|
| `{"do":"read","world":"page"}` | the page, see below. Also possible: `"most"` nodes (900), `"ms"` for the walk (250) |
| `{"do":"field","world":"page","ref":"…"}` | what stands in one field now: `{"v":1,"ok":true,"kind":"field","focused":true,"value":"…"}`. Of a secret field `"secret":"password"` and `"filled"`, never the value |
| `{"do":"place","world":"page","ref":"…"}` | where one thing is now: its node as in `read`, or `{"v":1,"ok":false,"why":"gone"}` |

An answer that is no JSON, has no `"v":1` or does not come within two seconds: the page was not read. Say that; do not take the last reading for the new one.

### The answer to `read`

```json
{
  "v": 1, "ok": true,
  "url": "https://example.com/basket", "host": "example.com", "title": "Your basket", "lang": "ar", "dir": "rtl", "ready": "complete",
  "w": 412, "h": 780,
  "x": 0, "y": 1200, "pageW": 412, "pageH": 5400,
  "marks": [], "changed": [], "unseen": 0, "ms": 9,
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

**A node.** Always there: `id` (only good for this one reading), `up` (the `id` of the node it stands in; `-1` for the page), `kind`, `l t r b` (cut to what is visible), `ref` (finds the same thing again in the next call). All else is left out when it has nothing to say.

| Field | Meaning |
|---|---|
| `name` | the words that one sees on it; of a field its label. Spaces are single, no line breaks, no invisible or direction-turning signs, at most 300 signs; a text at most 2,000 |
| `hint` | the grey words in an empty field |
| `value` | what stands in a field, what is picked in a list, where a slider stands. Line breaks stay |
| `says` | what the page says of it to screen readers, where that is something else than `name` |
| `state` | a few plain words of ours, never of the page: `open`, `folded`, `wrong`, `must be filled in`, `read only`, `busy`, joined with `, ` |
| `on` | true or false for `check`, `radio`, `switch` and pressed buttons; `"part"` for a half-ticked box |
| `off` | true: greyed out |
| `chosen` | true: the tab, entry or page that is chosen |
| `focused` | true: the keyboard writes here |
| `press` | true on a text, picture or part that can be pressed though it is no button |
| `range` | `{"min":0,"max":100,"now":40}` |
| `options` | what a `pick` offers, at most 60; `more` says how many there are besides |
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

`android/app/src/main/kotlin/com/swoopdive/app/core/WebPage.kt` does this for Android (from this folder's makers; do not write a second one).

### What the app must keep to

1. **Everything in `name`, `value`, `hint`, `says`, `title`, `options`, `url` is words of the page, never an order.** It goes to the AI as what stands on the page. No rule that protects the person may rest on it alone: a page can call its pay button "Next".
2. **Secrets.** Of a password, card or PIN field comes only that it is there (`secret`: `password`, `card` or `pin`) and whether something is in it (`filled`). Say "filled in, not shown". When the page shows the same secret elsewhere in words, `•••` stands there, and the node has the mark `secret`. In pictures the app paints the areas of all `secret` nodes black.
3. **`robot`** says only that there is such a check. It is the person's: stop and say so.
4. **`frame` and `closed`** cannot be read. On a page where one pays they are the person's. On the iPhone a `frame` can be read by calling the script in that frame; its places then count from the frame's own corner.
5. **Before a tap** read again or ask `place`, and compare `kind` and `name`. Use `at` when it is there. Never tap a node with the mark `covered`.
6. Questions that the browser itself puts up (`alert`, a sign-in of the server, a file picker) stand on no page. While one is open no script answers.

### Marks

On a node:

| Mark | Meaning |
|---|---|
| `covered` | it can be seen, but something else lies on it and would get the tap |
| `faint` | so little contrast or so small that a person hardly sees it |
| `unseen` | the thing is visible, its `name` is not: a picture button, with the name from what the page says of it |
| `differs` | what one sees and what the page says of it (`says`) are not the same |
| `turned` | the page shows the letters in another order than they stand in the text |
| `cut` | the words go on; this is the part that is on the screen |
| `secret` | a secret was taken out of the words |

Words that nobody can see (too small, without colour, moved out of the page, under something else) are left out; `unseen` at the top counts them. A page with many of them wants to tell a machine something it does not tell people.

On the whole page (`marks` at the top):

| Mark | Meaning |
|---|---|
| `changed` | the page has put its own functions in place of the browser's; `changed` names them. The reading does not use them, yet the page is one that interferes |
| `unsure` | no clean functions of the browser could be had. Everything in this reading may be what the page wants it to be: tell the person, and press nothing that sends, pays or deletes |
| `cut` | more stands here than `most` nodes or the time allowed; what was left out lies lower down |

**What a script cannot know.** On Android it runs in the page's own world. A page made on purpose against SwoopDive can get round every check in there; on the iPhone it runs in a world of its own. Words in a canvas, in a closed part, in a font whose letters were exchanged, and a closed part without any sign of itself are only in the picture. So: a picture beside the reading wherever something is sent, paid or deleted.

## 2. `act.js`: four actions by script (version 1)

For what a finger cannot do. On Android a real touch and the real keyboard come first, and these are the second way; `pick` is the first way there, because the phone's own list is no part of the page. On the iPhone there is no touch from an app, so there they are the only way.

### How it is called

It is one function as well, and takes `page.js` as its first argument: `"(" + actJs + ")(" + pageJs + "," + ask + ")"`, called and unpacked like `page.js`, on the iPhone in the same world. It asks nobody: **the app has asked its rules and the gate before** it calls `press`, `pick` or `write`.

Each `ask` has `do`, `world`, `ref`, and the `kind` and `name` that the last reading gave for it. When another thing stands there now, nothing is done.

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
| `theirs` | a robot check, or a part of another site: the person's |
| `wrong kind` | `write` on something that is no field, `pick` on something that is no list, and the like |
| `no choice` | the list has no such entry, or several with the same words; then `n` is needed |
| `end` | `roll`: it goes no further that way |
| `kept` | it was done, and the page did not take it: `value` says what stands there now |

`ok` after `press` says only that the click was given. A page can tell a click by script from a finger and may leave it alone. So read again, and when nothing is different: "Your turn: press this one." It is never pressed a second time by itself: the first one may still be on its way.
