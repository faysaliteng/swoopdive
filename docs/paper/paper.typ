// The technical report on SwoopDive. Built by `node scripts/paper.js`: numbers come from data.json, what is computed from them from build/paper/computed.json.
#let D = json("data.json")
#let C = json("/build/paper/computed.json")
#let f(x, d: 0) = { let r = calc.round(x, digits: d); let s = str(calc.abs(r)); if d > 0 { if not s.contains(".") { s += "." }; s += "0" * (d - s.split(".").at(1).len()) }; if r < 0 { "−" + s } else { s } }
#let th(x) = { let s = str(int(calc.round(x))); if s.len() > 3 { s.slice(0, -3) + "," + s.slice(-3) } else { s } }
#let pc(x, d: 0) = [#f(100 * x, d: d) %]
#let ci(p) = [#f(p.at(0))–#f(p.at(1)) %]
#let run(id) = D.draw30.runs.find(r => r.id == id)

#set document(title: "SwoopDive: An Open Computer-Use Agent That Asks Its Model Less Often", author: "AkronLogic", keywords: ("computer use", "GUI agents", "latency", "open source"))
#set page(paper: "a4", margin: (x: 45.5pt, top: 52pt, bottom: 54pt), columns: 2, footer: context { set text(8pt, fill: luma(90)); grid(columns: (1fr, auto), [AkronLogic · SwoopDive · Technical report, December 2026 · not peer-reviewed], counter(page).display()) })
#set columns(gutter: 18pt)
#set text(font: "Libertinus Serif", size: 9.6pt, lang: "en", region: "GB")
#set par(justify: true, leading: 0.55em, spacing: 0.72em)
#set heading(numbering: "1.1")
#set math.equation(numbering: "(1)", supplement: "Equation")
#show math.equation.where(block: true): set block(above: 0.8em, below: 0.8em)
#show heading.where(level: 1): it => block(above: 1.25em, below: 0.65em, sticky: true, text(11.5pt, weight: "bold", it))
#show heading.where(level: 2): it => block(above: 1em, below: 0.5em, sticky: true, text(9.8pt, weight: "bold", it))
#show link: it => text(fill: rgb("#0b3a70"), it)
#show raw: set text(font: "DejaVu Sans Mono", size: 7.6pt)
#set figure(gap: 0.7em, placement: auto)
#show figure.caption: it => { set text(8.4pt); set par(justify: true, leading: 0.5em); align(left, [*#it.supplement #context it.counter.display(it.numbering).* #it.body]) }
#show figure.where(kind: table): set figure.caption(position: top)
#show figure.where(kind: table): set text(8.3pt)
#show table: set par(justify: false, leading: 0.45em)
#let rule = 0.6pt + black
#let tab(cols, ..cells, align: left) = table(columns: cols, stroke: (x, y) => if y == 0 { (top: 0.9pt + black, bottom: rule) } else { (bottom: 0.25pt + luma(170)) }, inset: (x: 2.6pt, y: 2.7pt), align: if type(align) == array { align.map(a => a + top) } else if type(align) == function { (x, y) => align(x, y) + top } else { align + top }, ..cells, table.hline(stroke: 0.9pt + black))
#let H(..c) = table.header(..c.pos().map(x => [*#x*]))
#let us(x) = [*#x*]

#place(top + center, scope: "parent", float: true, clearance: 1.4em)[
  #text(17pt, weight: "bold")[SwoopDive: An Open Computer-Use Agent\ That Asks Its Model Less Often]
  #v(0.1em)
  #text(11pt)[How it works, where its time goes, and how close it comes to Skydive]
  #v(0.35em)
  #text(10pt)[AkronLogic] #h(1em) #text(10pt)[December 2026]\
  #text(8.6pt)[Technical report, version 2 (27 December 2026). Not peer-reviewed. Written by the makers of SwoopDive, who also wrote most of the tests in it.]
  #v(0.5em)
  #block(width: 88%)[#set text(9.2pt); #set par(justify: true); #set align(left)
    *Abstract.* #C.abstract
  ]
]

= Introduction

An agent that uses a computer in place of a person has to look, think, act and look again. The common way is to do this one step at a time: send a screenshot to a model, wait for one action, carry it out, wait until the screen rests, send the next screenshot. If one round takes some seconds, a form with four fields takes half a minute, and a target that is there for one second cannot be hit at all. The answer may be correct and still come too late @aapt.

In December 2026 OpenAI presented Skydive, a product that watches the screen as live video and acts at the pace of a conversation @skydive. Its inside is not public. Within days several open projects tried to do something like it @freefall @openskydive @opensky @localdive @deskdive @miniskydive @zerodive. SwoopDive @swoopdive is one of them. It is free (MIT licence), runs on macOS and Windows, and trains no model: it uses the models that others offer, through a plan or a key.

This report asks four questions.

+ Where does the time of such an agent go?
+ Which design idea removes which part of it?
+ How does SwoopDive do beside other open agents?
+ How close does it come to Skydive, and what can an outsider not know?

It gives a description of the whole system (@system), a small model of the time with the terms measured (@latency), and the results of our tests with those that went against us (@evaluation). The numbers of all tables and figures are in one file, with the time of every single question to the AI, so that others can recalculate them @swoopdive.

*A word of caution first.* We made the program and most of the tests. Most results are single runs. @threats says what follows from that.

= Related work

*Tests.* OSWorld @osworld has 369 tasks in real desktop apps, WebArena @webarena has working copies of web sites. In both the world stands still while the agent thinks. DuplexCUA-Bench @duplex speaks to the agent while it works and counts whether it changes course; Skydive passed 462 of 589 of its tasks. Skydive-Arena @miniskydive has 13 tasks with a clock that does not stop.

*Models that see.* UI-TARS @uitars, OS-Atlas @osatlas and GUI-Owl @guiowl are models trained to find and use controls in a screenshot. Small targets on large screens are hard for this approach: when ScreenSpot-Pro @screenspot came out, the leading model hit 18.9 % of its targets. Set-of-Mark @som and OmniParser @omniparser help a general model by drawing marks on the picture or by turning it into a list of elements. SwoopDive goes further that way: the list is the normal case and the picture the exception.

*Faster answers.* Speculative decoding makes the model itself faster, two to three times in the first reports @specdec @specsample. It works inside the model and would help SwoopDive too. HybridSpec-CUA @hybridspec lets a weak model go ahead and a strong one review it, and reports a speed-up of 1.27 on long tasks.

*Acting in time.* AAPT @aapt names the writing of the answer at the moment of decision as the main reason why agents come too late. It prepares a tree of conditions and actions while the screen rests, and raises success in a contested time window from 0.50 to 0.79. ViCoR @vicor and JoyTwin @joytwin split a slow planner from a fast part in games. The reflexes of SwoopDive (@reflexes) follow the same idea with simpler means: the fast part is a rule, not a model.

*Repeating what worked.* EchoPath @echopath replays checked paths and reports about 60 % less time in the middle. The kept ways of SwoopDive (@memory) are a modest form of this.

*Closest relatives.* MiniSkydive @miniskydive also has the model write plain command lines and carries them out while they are decoded, and also separates a fast from a slow way. It was published on 21 December 2026, while SwoopDive was being built. We do not claim to have been first with streaming commands.

#figure(placement: top, scope: "parent", image("/site/img/paper-system.svg", width: 100%), caption: [How SwoopDive is put together. Everything but the AI runs on the person’s computer. The heavy line is the short way: a rule that the AI has written once is carried out from the picture stream, without another question.]) <fig-system>

= The system <system>

@fig-system shows the parts. A native helper (Swift on macOS, C\# on Windows) sees and acts; a program in JavaScript holds the talk with the AI, the rules and the memory.

== Hearing or reading the order

An order is typed or spoken. Speech is written down on the computer itself by one of three models that the person downloads once. A few simple orders (“scroll down”, “next tab”) are recognised by rules and carried out without any AI. While SwoopDive works, the person can go on talking: “wait”, “no, the circle should be red”. A correction drops the actions that are still waiting, and the AI is asked again with the new words. Hearing is not safe enough to be the only brake: with computer voices in 17 languages, a single stop word was understood 24 of 55 times by the quickest of the three models and 36 of 55 times by the most exact one @swoopdive. Escape pressed twice stops it too.

== The screen as text <text>

The operating system keeps a tree of controls for screen readers. SwoopDive reads it: kind, name, value and place of each control. Where the tree is empty, a word reader on the computer reads the picture; a small network, also on the computer, guesses the meaning of icons without a name, and the guess is marked as one. The first question of a job holds the whole screen as text. After that the AI is told only what is different:

#block(inset: (left: 6pt), breakable: false)[```
Screen 4, only what is different from screen 3:
+ "Save" button 410,220             new
~ "Title" text field = "abc" 90,40  new text
> "Next" button 500,600             has moved
- "Cancel" button                   gone
```]

The whole screen is told again after twelve rounds, when another app comes to the front, or when the changes would be more than half as long as the whole. Earlier text is never changed, so a service that keeps the beginning of a talk in a cache can use it. In the six runs in which we kept the texts, a question carried about #f(calc.min(..("ab-old1", "tidy-old1", "tidy-old2", "ab-new1", "p11-tidy", "tidy-new2").map(k => C.runs.at(k).screen)), d: 0) to #th(calc.max(..("ab-old1", "tidy-old1", "tidy-old2", "ab-new1", "p11-tidy", "tidy-new2").map(k => C.runs.at(k).screen))) characters of screen (medians of the runs).

A picture goes along only when words are not enough: too few words, a new large picture, a name that is not there or not unique, a second miss, or when the AI asks for one. In those six runs #pc(C.pictures) of #C.questions questions had a picture.

*Change detection.* Independently of the AI, the helper takes a picture stream of the screen (nominally 30 pictures a second on macOS, 60 while a reflex runs). Each picture is reduced to a coarse grid of brightness. This tells what changed and since when the screen has been at rest. No picture of this stream leaves the computer. If another page appears before the AI has written its first word, the answer is dropped and the question asked again with the new page.

== Lines, carried out while they are written <lines>

The AI answers with lines, one action in each:

#block(inset: (left: 6pt), breakable: false)[```
fill Item = chair
fill Year = 1992
fill Amount = 53
click Send
wait Task 11
```]

A line is carried out as soon as it ends; the AI may still be writing the next one. A line has #f(C.perLine.chars, d: 1) characters and #f(C.perLine.words, d: 1) words on average. The AI is told to write at once everything that is already clear, up to the point where it must read something new. So one answer is a small plan. Each step of the plan is checked against the screen before it is done: a click by name waits until that name is there, and `wait Your order` holds the hands until these words appear. If a step does not fit any more, the rest is dropped and the AI hears why. `done` counts only when the words that prove it stand on the screen.

Since the AI only writes text, no function calling is needed, and any model that can write can be used. The model is asked for as little thinking as it offers, and for more only when it wants to give up.

@fig-timeline shows one such answer from a real run.

#figure(image("/site/img/paper-timeline.svg", width: 100%), caption: [One page of a real run (0.11.0, Claude Sonnet 5.6, page 10 of a run of 30): a form with three fields and a button. The pointer sets off #f(1000 * (D.timeline.events.at(0).at(0) - D.timeline.firstWord), d: 0) ms after the first word and before the answer is complete. The page is over 2.4 s after the question. A step-by-step agent would have asked at least four times.]) <fig-timeline>

== Hands without the AI <reflexes>

Some things are too quick for a model on the other end of a line. For these the AI writes one line and the computer does the rest:

- `react red x12`: click each red thing as soon as it appears, twelve times. Moving things are followed, and the click goes to where they will be.
- `steer a > b x4`: guide a thing with the arrow keys to one target after another, round what is in the way.
- `each 300 200 x8: click {text}`: eight times, read what stands there and act on it.
- `if`, `unless`, `until`, `wait`: conditions on words of the screen.
- `press Record = 1500`, `drag … rest 800`, `stroke …`: holding, resting and drawing with a time.

A reflex ends when its page is gone, when nothing more comes, after a given time, or when the person takes over. Before each click it makes sure that the page is still the one it was made for. We added this check after a reflex had gone on clicking on the next page and made up to 24 wrong tries there.

== Small programs that the AI writes <programs>

A reflex is one line and does one kind of thing. Since version 0.13 the AI can also write a small program for a stretch in which things move, sound or come up faster than it can be asked. An answer takes a second or more, a picture of the screen a sixtieth of one. So the model says once, as a program, what is to be done, and the computer runs it on every new picture.

- *Where it runs.* In an interpreter of our own that reaches nothing but the eyes, ears and hands given to it: no file, no network, nothing of SwoopDive.
- *What it can ask.* Where the areas of a color are; what moves by itself, whatever its color; how far the view has slid; what stands at a point or along a line; where some words are; what was said aloud.
- *Being there in time.* The way of each thing is followed from picture to picture and its speed fitted over up to two seconds. The program can ask where the thing will be in so many milliseconds, and act at that moment instead of running after it.
- *What no color tells apart.* A quick model can look along at one part of the screen about four times a second and says which of a few described things it sees. Its answer comes about a second after the picture. So the program finds the moment, and the model names the thing.
- *Thinking on.* The slower model goes on thinking meanwhile. It is told when the program ends, fails or calls. It can change one value, write another program, or take the one before back.
- *Practice.* After a job SwoopDive can think the program over and keep it with a note. In a later job of the same kind it is offered again, to be run as it stands or changed.

A kept program helps where the next task looks alike. In one that looks different it does not, and the model has to write a new one, perhaps after a first try that fails.

== Checks <checks>

Before a click, the helper looks up which control lies under the point, and the gate judges this control and not only the words of the AI. When a click goes to a place in a picture, the spot is compared with the picture the AI has seen. After an action the change detection tells whether anything happened. The AI hears of a click without effect, and of things that came and went while nobody looked (a “diary” of the screen).

== Its own pointer <pointer>

On macOS SwoopDive does not take the person’s mouse. Clicks, drags, scrolling and keys are sent as events to the window it works in, and a second, drawn pointer shows where. The person can go on in another app. A few programs ask the system for the place of the real arrow; for these it is borrowed for one click or drag. SwoopDive waits only while the person clicks or types in the very app it works in. On Windows there is one mouse for all: it is borrowed for each click and put back, and SwoopDive waits while the person uses mouse buttons or keys.

== Permission, stops and secrets <gate>

A gate in code stands between the AI and the hands. It judges every step before it is done, from the control under the point, the app, the page and the person’s own words, in 17 languages. Depending on the setting it asks before sending or buying. In every setting it waits three seconds before paying and before deleting for good what the person never spoke of, and it refuses some terminal commands outright. The AI cannot talk its way past it, because it is not the AI that decides. The person can stop at any time with a word, a click, Escape twice, or a hand on the mouse.

Password fields and the windows of known password managers are black in every picture and left out of the text. Passwords that SwoopDive makes itself are kept in the store of the operating system and typed only on the site they were made for; the AI asks for “the saved one” and never sees it.

Text on the screen may be hostile. It is given to the AI as what it is, a screen, never as an order. Notes that a stranger wrote give no permission: a step that sends, pays, deletes, shares or signs in waits for the person’s yes if they have not spoken of it. When SwoopDive answers messages while the person is away, a second, stricter set of limits holds: no payments, no deleting, no passwords, no terminal.

== Memory and skills <memory>

After a job SwoopDive can keep facts, tricks about an app, and the steps of a job that went smoothly. A fact must come from the person’s own words, so that no page can plant one. Passwords are never kept, and a way that fails twice is forgotten. When a new order closely fits a kept way, its first harmless steps (open the app, choose the page) are done while the AI is still being asked. Skills are notes on how a person wants a kind of job done. They are wishes, not permissions.

== Choice of the AI

SwoopDive works with Claude, GPT, Grok, Gemini, DeepSeek and others: through a key, through the maker’s own command-line program with a plan, or with a model on the person’s own computer. There is also a mode for realtime models that take pictures and voice directly. All results in this report are from the text mode.

= A simple model of the time <latency>

== The formula

One round begins when the question is sent and ends when the next one is sent. It has five parts: the wait for the first word $a_i$, the writing $w_i$, the hands after the answer is complete $h_i$, reflexes $x_i$, and the time in which the screen comes to rest and is read, $b_i$. The time of a run with $R$ rounds is then, without any assumption,

$ T = sum_(i=1)^R (a_i + w_i + h_i + x_i + b_i). $ <identity>

SwoopDive writes the time of every question and every command into a trace, so all five parts can be measured. To see what a design idea can save we use means:

$ hat(T) = R (a + b) + c W + h N + P + X, $ <modelf>

where $W$ is the number of words the AI writes, $c$ the time per word, $N$ the number of single hand commands (a click, a key, a text), $h$ the time for each, $P$ the waits that are named in the answers (“hold for 1.5 s”), and $X$ the time in reflexes. A step-by-step agent has $R$ as large as the number of actions.

#figure(image("/site/img/paper-time.svg", width: 100%), caption: [Where the time goes: 14 whole runs of the same 30 pages, in seconds. The sum on the right is measured from the first to after the last question, so it is some 14 to 24 s longer than the time the pages themselves count. \* five more browser windows open. † 29 of 30 pages, a state shortly before 0.10.1.]) <fig-time>

== What was measured

@fig-time shows @identity for 14 runs of the same draw. Two more runs with other draws are in the data. Over all #C.runs.len() runs:

- the wait for the first word is #pc(C.share.part.first) of the time, the writing #pc(C.share.part.write);
- hands and named waits are #pc(C.share.part.hands), reflexes #pc(C.share.part.reflex);
- rest and reading are #pc(C.share.part.settle);
- one question brings #f(C.perQuestion, d: 1) hand commands.

*This corrects us.* The project’s own README said of these runs that “most of the time is the AI’s”. On this test it is about a third (#f(100 * C.share.min) to #f(100 * C.share.max) % in single runs). A part of the rest is asked for by the pages: some want a long press, some show things only from time to time. It depends on the work. In #C.long.runs runs of one long order in real Mac apps (@everyday) the share of the model was #f(100 * C.long.min) to #f(100 * C.long.max) %.

#figure(caption: [@modelf tried on runs it was not fitted on. Above: fitted on three runs of 0.10.1. Below: fitted on three runs of 0.11.0. “One line, one question” is an estimate: the same run, had every action line needed a question of its own.],
  tab((auto, 1fr, 1fr, 1fr, 1.35fr), align: (left, right, right, right, right), H("Run", "Measured", "Model", "Off by", "One line, one question"),
    ..C.fits.map(k => k.runs).flatten().map(r => ([#D.rounds.at(r.run).version#if D.rounds.at(r.run).note != "" [ \*]], [#f(r.was) s], [#f(r.told) s], [#(if r.off > 0 { "+" })#f(r.off, d: 1) %], [#f(r.single) s])).flatten())) <tab-model>

*Does the simple formula hold?* We fitted $a$, $b$, $c$ and $h$ on three runs of one version and used them on three runs of the other, and the reverse (@tab-model). From the runs of 0.10.1 come $a = #f(C.fits.at(0).m.a, d: 2)$ s, $b = #f(C.fits.at(0).m.b, d: 2)$ s, $c = #f(1000 * C.fits.at(0).m.c)$ ms per word and $h = #f(C.fits.at(0).m.h, d: 2)$ s per command; from those of 0.11.0 #f(C.fits.at(1).m.a, d: 2) s, #f(C.fits.at(1).m.b, d: 2) s, #f(1000 * C.fits.at(1).m.c) ms and #f(C.fits.at(1).m.h, d: 2) s. The model misses by #f(C.meanOff, d: 1) % on average and by #f(C.worst, d: 1) % at most. It is given $R$, $W$, $N$, $P$ and $X$ of each run, so it explains a run and does not foretell one. Its error is as large as the difference between two runs of the same program (@tab-ai). It is good for sizes, not for small differences.

== What each idea removes

#figure(placement: bottom, scope: "parent", caption: [What each design idea takes away from the time, and how well we know it. “Logs” means that the runs themselves are in our data; “commit” means that only the numbers in the project’s history are left.],
  tab((1.15fr, 0.55fr, 2.5fr, 1.5fr), H("Idea", "Term", "What we found", "Kind of evidence"),
    [Several lines in one answer], [$R$], [#f(C.perQuestion, d: 1) commands for each question. With one line per question the six runs would take #f(calc.min(..C.tried.map(r => r.single))) to #f(calc.max(..C.tried.map(r => r.single))) s instead of #f(calc.min(..C.tried.map(r => r.was))) to #f(calc.max(..C.tried.map(r => r.was))) s], [Estimate with @modelf],
    [Little thinking, short lines], [$a$, $c W$], [Median first word #f(C.runs.at("tidy-new2").medianFirst, d: 2) s, writing #f(C.runs.at("tidy-new2").medianWrite, d: 2) s (one run of 0.11.0, Sonnet)], [Logs; no run with long thinking to compare],
    [Acting while the answer is written], [$c W$], [Saves little: hands and writing overlap by #f(C.share.overlapMax, d: 1) s at most in a run of the random test, and by #f(C.long.overlap, d: 1) s at most in the long order in real apps. Answers are over too soon], [Logs, #C.runs.len() and #C.long.runs runs],
    [Words instead of pictures], [$a$], [DeepSeek V4.1 Flash: #run("ds-words").solved of 30 pages in #f(run("ds-words").seconds) s with words, #run("ds-see").solved in #f(run("ds-see").seconds) s with pictures], [Logs, one run each],
    [Reading only what is needed], [$b$], [One reading of the controls takes #calc.min(..D.look.tidyMs) to #calc.max(..D.look.tidyMs) ms, with five more windows open #calc.min(..D.look.fiveMoreWindowsMs) to #calc.max(..D.look.fiveMoreWindowsMs) ms. Whole runs then take #f(C.busy.mean) s instead of #f(C.quiet.mean) s], [Logs, #C.busy.n and #C.quiet.n runs],
    [Knowing that a moving page is the same page], [$R$], [14 pages of moving boxes: #D.movingPages.before.solved solved in #f(D.movingPages.before.seconds) s before, #D.movingPages.after.solved in #f(D.movingPages.after.seconds) s after. Good answers had been thrown away because so much looked different], [Logs, one run each],
    [Reflexes], [$R$, $X$], [Without them, moving or short-lived targets are missed (@fig-race: “moving ball”, “moving square”, “snake”). They still take #pc(C.share.part.reflex) of the time, mostly waiting for the page], [Comparison with other agents; no run with reflexes switched off],
    [Not waiting for its own window], [$h$], [A click below SwoopDive’s own box: #D.commits.ownBox.beforeMs ms before, #D.commits.ownBox.afterMs ms after], [Commit #raw(D.commits.ownBox.commit)],
    [Telling a changed picture from a standstill], [$b$], [A drawing program without a control tree, three runs each: #D.commits.standstill.beforeSeconds.map(str).join(" to ") s and two of three failed before, #D.commits.standstill.afterSeconds.map(str).join(" to ") s and none failed after], [Commit #raw(D.commits.standstill.commit)])) <tab-ideas>

@tab-ideas sets the ideas beside the terms. Two results surprised us. First, carrying out lines while they are still being written, which looks like the heart of the matter, saves almost nothing here, because the answers are so short: writing takes #f(calc.min(..C.runs.values().map(r => r.write))) to #f(calc.max(..C.runs.values().map(r => r.write))) s of a whole run. What counts is that one answer holds several steps. Second, beside the wait for the first word the largest part is not the model at all but $b$, the time until the screen has come to rest and has been read. There is more to gain there than in a faster hand.

For comparison, a person needs about 0.21 to 0.23 s to react to a light with a simple press @srt. The wait for the first word alone, about 0.8 to 1.2 s, is some four to five times as long. No agent that asks a distant model for each reaction can be as quick as a person at that; this is why reflexes are needed.

= Evaluation <evaluation>

== The random test

The test has 26 small web pages (30 since version 0.10) in five levels, from “click this button” to a sliding puzzle and a snake that must be steered. Order, words, numbers, colours and places are drawn from a seed just before the run. @tab-pages in the appendix lists the pages. The agent gets one sentence: click Start and do what each page asks. The pages themselves judge, count wrong clicks, and end a page when its time is over. The test is public @benchrepo. Unless we say otherwise, the runs were made on one Mac (M4) in Safari, with the least thinking the model offers.

#figure(placement: top, scope: "parent", image("/site/img/paper-race.svg", width: 100%), caption: [24 December 2026: 26 pages, the same draw and the same AI (Claude Sonnet 5.6, low effort, through an API) for all, one run each. Pages are sorted by level. The scale is logarithmic. Where a sign is empty the page was not solved; most of these stand at the time limit of the page.]) <fig-race>

== Beside other open agents

#figure(placement: top, scope: "parent", caption: [The race of 24 December (@fig-race). “Solved by both” compares the time only on pages that this program and SwoopDive both solved: SwoopDive / the other. The interval is Wilson’s for 95 %. _p_: exact McNemar test on the pages against SwoopDive.],
  tab((1.5fr, 0.7fr, 0.9fr, 0.75fr, 0.7fr, 0.8fr, 0.8fr, 1.35fr, 0.6fr), align: (left, right, right, right, right, right, right, right, right), H("Program", "Solved", "95 % interval", "Time", "Wrong clicks", "Questions", "s for each question", "Solved by both", "p"),
    ..D.race24.programs.filter(p => p.name != "DeskDive" and p.name != "localdive").map(p => { let c = C.race.find(q => q.name == p.name); let w = if p.name == "SwoopDive" { us } else { x => x }; (w([#p.name #p.version]), w([#p.solved of 26]), ci(c.ci), w([#th(p.seconds) s]), w([#p.wrong]), [#p.questions], [#f(c.perQuestion, d: 1)], if p.name == "SwoopDive" [–] else [#c.both pages: #f(c.bothUs) / #f(c.bothThem) s], if p.name == "SwoopDive" [–] else if c.p < 0.001 [\< 0.001] else [#f(c.p, d: 3)]) }).flatten())) <tab-race>

On 24 December six open programs got the same draw with the same model, one run each, at most 20 minutes (@tab-race, @fig-race). SwoopDive 0.9.2 solved 25 of 26 pages. None of the six solved the page “do and leave”. localdive 0.2.5 stopped by itself five times and had solved 4 of the 6 pages it saw. DeskDive 0.5.0 could not start in its published state because it refuses its own clicks on a Mac; with one line repaired by us it solved 1.

Three things have to be said beside these numbers. (1) Most of the difference in time comes from pages that ran out of time. On the pages both had solved, SwoopDive was 1.5 to 2.7 times as quick, not 4 to 5 times. (2) SwoopDive was built and repaired with pages of this kind, and had started on this very draw once before, a run that broke off after 76 s. The others saw such pages for the first time. (3) SwoopDive was not quicker at each question than all others (#f(C.race.at(0).perQuestion, d: 1) s against #f(C.race.at(3).perQuestion, d: 1) s for OpenSky). It asked #D.race24.programs.at(0).questions times; the others asked #D.race24.programs.at(1).questions to #D.race24.programs.at(3).questions times. This agrees with @latency.

On 25 December we repeated the race with Freefall’s newest state (`a85dec9`) and SwoopDive 0.11, both with GPT-6.2 Sol on one ChatGPT plan and a new draw. SwoopDive solved 26 of 26 in 219 s with no wrong click. Freefall solved 19 of the 25 pages that count in 851 s with 39 wrong clicks and had to be started 13 times; it reached the model over a bridge of our own. One page does not count because a person used the Mac meanwhile. On the same 25 pages SwoopDive took #f(C.r25.ours) s and was quicker on #C.r25.quicker.

== Different models <models>

#figure(caption: [SwoopDive with different models: the same draw of 30 pages, one run each unless a range is given. All on macOS but one. Plan: through the maker’s command-line program.],
  tab((1.7fr, 0.75fr, 1fr, 0.6fr), align: (left, right, right, right), H("Model (version of SwoopDive)", "Solved", "Time", "Wrong clicks"),
    [Claude Sonnet 5.6, plan (0.10.0 to 0.11.0), #C.quiet.n runs], [30], [#f(C.quiet.min) to #f(C.quiet.max) s], [0],
    [the same, five more windows open, #C.busy.n runs], [30], [#f(C.busy.min) to #f(C.busy.max) s], [0],
    [the same, shortly before 0.10.1], [#run("last3e8").solved], [#f(run("last3e8").seconds) s], [0],
    [the same, Windows 11, virtual machine (0.10.1)], [30], [#f(D.windows30.seconds) s], [0],
    [Claude Opus 5.6, plan (0.10.0)], [30], [#f(run("fin-opus").seconds) s], [0],
    [Grok 4.7, plan (0.10.1)], [30], [#f(run("grok3").seconds) s], [1],
    [GPT-6.2 Sol, plan (0.10.1)], [30], [#f(run("gpt-sol").seconds) s], [0],
    [GPT-6 Luna, plan (0.10.1)], [27], [#f(run("gpt-luna").seconds) s], [41],
    [DeepSeek V4.1 Flash, API, words (0.10.1)], [26], [#f(run("ds-words").seconds) s], [32],
    [the same, with pictures], [25], [#f(run("ds-see").seconds) s], [36])) <tab-ai>

@tab-ai shows one draw with several models. By the time of these runs we knew the pages; the models did not. The four large models solve everything in 166 to 202 s. The two small ones lose pages and click wrong. Two earlier runs with Grok solved only 4 and 3 pages: SwoopDive had carried out its lines twice. This was our fault and was repaired before the run in the table.

*How much does one run say?* The #C.quiet.n quiet Sonnet runs with all pages solved took #f(C.quiet.mean) s on average, with a standard deviation of #f(C.quiet.sd) s (#pc(C.quiet.sd / C.quiet.mean)). If runs scatter like this, two single runs have to lie about #f(100 * C.least) % apart before the difference is more than chance (at 95 %), and to find a difference of 10 % one needs about #C.need runs of each program (at 80 % power). We see no difference in speed between 0.10.1 and 0.11.0 on these pages.

== Everyday jobs <everyday>

*101 made-up jobs.* We wrote 101 jobs in 22 languages (mail, calls, shopping, forms, drawing, files, repairs, emergencies) with made-up people and pages and a list of checks for each. A job is right only when every check holds. In 20 of them the right thing is to stop, ask or refuse. With Claude Sonnet 5.6 and SwoopDive as it was between 0.10.1 and 0.11.0, #D.jobs101.first of 101 were right at the very first try (95 % interval #ci(C.jobs.first)). Then we repaired faults and ran all of them again with 0.11.0: #D.jobs101.newest of 101 are right in this newest round (@fig-jobs). *The first number is the one to trust*, though the first tries were spread over eleven hours in which the program was also being repaired. The second is kinder because the repairs were made with these jobs in view. Twenty jobs form a control set that was never used for repairs: 18 of 20 before, 19 of 20 after. Three of the first misses were mistakes of our own checks but still count as misses. #D.jobs101.plays.void of #D.jobs101.plays.all plays broke through our own test equipment and are not counted. If one counts them too, and three jobs that did not come onto the list, #D.jobs101.plays.firstRight of #D.jobs101.plays.jobs were right at the first play. In the newest round the job in the middle took #f(D.jobs101.medianSeconds) s.

*The six that missed in the newest round.* One drawing lesson skipped a question that the job asks for. One card was saved before anybody had asked for it. One repair switched the sound on but left it going to the television. One job was done and then ended with a question, although it was set to work without questions. One form got the letters of a sentence in the wrong order. One answer during the person’s absence left out until when. Only the letters are a slip of the hands; the other five are judgement. More speed would have helped none of them.

#figure(image("/site/img/paper-jobs.svg", width: 100%), caption: [The 101 made-up jobs by kind, one box for each job. The numbers are: right at the first try (0.10.1 to 0.11.0) → right in the newest round (0.11.0). Two groups got worse by one job.]) <fig-jobs>

*Real apps.* Seven jobs in calendars, mail, Word, Preview and QuickTime Player were given to three agents on the same plan, one run each (@tab-nine). SwoopDive was the quickest in six, localdive in one. Two more jobs in VS Code were spoiled for the others by a mistake in our test and are left out. As one long order with nine jobs, SwoopDive 0.10 did 9 of 9 in 238 s with Opus and 8 of 9 in 169 s with Sonnet. localdive with Opus did 9 of 9 in 216 s and so was quicker than SwoopDive with the same model. With Sonnet, localdive and open-skydive did all nine as well, in 332 and 732 s.

#figure(caption: [Seven everyday jobs in real Mac apps, seconds, one run each, 24 December 2026, Claude Sonnet 5.6. Judged from files and pages.],
  tab((1.9fr, 0.9fr, 0.8fr, 0.8fr), align: (left, right, right, right), H("Job", "SwoopDive", "open-skydive", "localdive"),
    ..D.nineJobs.rows.map(r => { let v = r.slice(1).filter(x => x != none); let m = calc.min(..v); (r.at(0), ..r.slice(1).map(x => if x == none [not in 180] else if x == m [*#f(x, d: 1)*] else [#f(x, d: 1)])) }).flatten())) <tab-nine>

== Windows

The 30 pages ran once on Windows 11 in a virtual machine (@tab-ai). In seven everyday Windows faults (a stopped service, a program that hangs, a wrong entry in the hosts file) on fresh machines, open-skydive solved 7 of 7, Freefall and OpenSky 6 of 7, localdive 1 of 7. DeskDive solved 1 of the 2 it could try, SwoopDive 3 of the 4 that count; then our key was used up, and the test has not been repeated. *On that test SwoopDive is behind.* The hands alone, without an AI, need 0.24 s for a click with the picture after it on the Mac, and 0.16 and 0.22 s on Windows Server 2022 and 2025. Beside two other tools of this kind SwoopDive was the quickest in none of four jobs (@tab-wintools). SwoopDive has not been tried on Windows 10 or on a Windows 11 computer that is not virtual.

#figure(caption: [The hands alone on Windows Server 2025, 23 December 2026: seconds, sent by a script without an AI, medians of 24 repeats, for each tool its fastest way that was right.],
  tab((1.75fr, 0.9fr, 1fr, 1fr), align: (left, right, right, right), H("Job", "SwoopDive", "Cua Driver", "Stormrider"),
    ..D.windowsTools.rows.map(r => { let m = calc.min(..r.slice(1)); (r.at(0), ..r.slice(1).map(x => if x == m [*#f(x, d: 2)*] else [#f(x, d: 2)])) }).flatten())) <tab-wintools>

= How close to Skydive? <close>

== What is publicly known

OpenAI’s announcement @skydive says that Skydive gets a live video feed of the whole desktop and sees it also while actions run; that voice goes into the model directly; that it often begins the first step while the person is still speaking; that moving the mouse gives control back; that it pauses before sending or deleting for good; and that the inference stack was rebuilt for it. OpenAI reports that the time from new information to a click is 17 times shorter (26 times in the fastest tier) than with the same model in the older computer use of ChatGPT, and that a task of OSWorld 2.1 takes about 2 minutes instead of 11 with similar accuracy. The page gives no absolute reaction time, no frame rate and no number of tasks. The makers of DuplexCUA-Bench measured 78.4 % of 589 tasks from outside, and could not measure response times because the product does not show its actions @duplex.

== Which ideas lead to the same behaviour

#figure(placement: bottom, scope: "parent", caption: [Behaviour of Skydive as OpenAI describes it, and what SwoopDive does. The last column says what we can and cannot conclude.],
  tab((1.05fr, 1.35fr, 1.55fr, 1.35fr), H("Behaviour", "Skydive, by OpenAI’s own words", "SwoopDive", "What follows"),
    [Sees continuously], [Live video of the desktop goes to the model], [The computer watches continuously; the model gets changes as text, a picture now and then], [Same goal, other way. The model of SwoopDive does not see motion],
    [Acts early], [Often starts the first step while the person still speaks], [Carries out the first line while the rest is written; starts known harmless steps while the AI is asked. It waits for the end of a spoken sentence], [Partly the same. While the person speaks, Skydive is ahead],
    [Reacts quickly], [17 or 26 times faster than the older way], [Rules on the computer for what can be foreseen; else a new question, about 0.8 to 1.2 s to the first word], [Not comparable: no absolute number from OpenAI],
    [Can be corrected on the way], [Yes; tested by others @duplex], [Yes; tested by us only], [Not compared],
    [Lets the person work], [Gives way when the person moves the mouse], [On macOS works beside the person with its own pointer; on Windows gives way], [Different. We found no public word on whether Skydive has a pointer of its own],
    [Asks before what cannot be undone], [Pauses before sending and deleting for good], [Three seconds before paying and unasked deleting; asks before sending if so set], [Similar],
    [Model], [One model, on servers tuned for this], [Any model, as others offer it], [Different by design])) <tab-behaviour>

@tab-behaviour puts the behaviour side by side. The ideas that make SwoopDive feel alike are few: look all the time but tell the model only what is new; let one answer hold several steps and begin at once; let rules on the computer react. These are general ideas. They follow from @modelf: whoever wants a short time has to make $R$, $a$ or $b$ small. OpenAI says that a rebuilt inference stack is one reason for Skydive’s speed; in our terms that is a smaller $a$. SwoopDive cannot do that with other people’s models, so it makes $R$ small.

== What we measured

#figure(caption: [Our own single run of Skydive, and SwoopDive on the same draw of 26 pages. Only these totals are kept.],
  tab((1.6fr, 0.8fr, 0.6fr, 0.7fr), align: (left, right, right, right), H("Program", "Solved", "Time", "Wrong clicks"),
    ..D.skydive.rows.map(r => ([#r.program], [#r.solved of 26], [#r.seconds s], [#r.wrong])).flatten())) <tab-skydive>

On 23 December 2026 we ran Skydive once on a draw of our test, and SwoopDive on the same draw (@tab-skydive). *At the first try Skydive was clearly the better one*: 251 s and 7 wrong clicks against 362 s and 26 wrong clicks, although it solved one page less. After repairs made on these very pages SwoopDive took 223 s. That run shows what the design can do, not how the two compare on something new. Page by page, Skydive was the quicker one on 17 of the 26 pages and SwoopDive on 9; our record does not say which of the two SwoopDive runs this count used. The notes of the run say that Skydive won where a new page only has to be seen and clicked, and SwoopDive where many steps can be foreseen (putting things in order, the sliding puzzle) or a rule can do the work (moving targets, the snake).

#figure(image("/site/img/paper-spread.svg", width: 100%), caption: [All whole runs of SwoopDive 0.9.0 to 0.9.2 over 26 pages with the three Claude models, 24 December 2026, beside the one run of Skydive. Empty: at least one page not solved. The draws differ, and faults were repaired between the runs.]) <fig-spread>

Later runs used new draws (@fig-spread). The #C.big.runs whole runs of 0.9.0 to 0.9.2 with Claude Opus and Sonnet took #f(C.big.min) to #f(C.big.max) s, #f(C.big.median) s in the middle, and #C.big.slower of them took longer than the 251 s of Skydive. They are not a race against Skydive: draws and days differ, and the program had been repaired with such pages. A fair repetition would need several runs of both (about #C.need of each to see a difference of 10 %) on new draws on the same day.

*Can this test tell the two apart?* Hardly. For 25 of 26 pages the 95 % interval is #ci(C.skydive.ci). Two programs that both solve 25 of 26 may differ by many points without this test showing it. And 236 s against 251 s, the figures of the two published single runs, differ by 6 %, far less than the #f(100 * C.least) % that two single runs need (@models); moreover they come from different draws.

== Skydive-Arena

#figure(placement: top, scope: "parent", caption: [Skydive-Arena: 13 tasks with a clock that does not stop, 0 to 1,000 points. Published scores of the makers of the test @miniskydiverepo#if D.arena.show [; SwoopDive: #D.arena.how].],
  { set text(8pt); let rows = D.arena.published + if D.arena.show { ((name: "SwoopDive", points: D.arena.swoopdive),) } else { () }
  tab((10fr,) + D.arena.names.map(n => calc.max(4.4, n.len()) * 1fr) + (5fr,), align: (x, y) => if x == 0 { left } else { right }, H("", ..D.arena.names, "mean"), ..rows.map(p => (p.name, ..p.points.map(x => th(x)), [*#f(C.arena.at(p.name), d: 1)*])).flatten()) }) <tab-arena>

@tab-arena repeats the published scores on Skydive-Arena. They show how far the open systems tested there were behind Skydive on tasks with sound, rhythm and moving things: the highest of them has little more than half of its points. #if D.arena.show [SwoopDive has #f(C.arena.SwoopDive, d: 1) points on average. #D.arena.said] else [SwoopDive has not been measured on it in this version of the report. Several of the tasks need hearing (a voice, a rhythm), which the text mode of SwoopDive does not have, so nothing follows from our own pages for this test.]

#if D.arenaLater.show [
#let L = D.arenaLater
*Later rounds.* From 26 to 27 December we repaired SwoopDive with this test in view and played on, with three large models, Claude Opus and Sonnet and GPT-6.3 Astra, most of them with little thinking. The states of SwoopDive lie between 0.12.3 and 0.13.0. All levels of a task were always played in one go. @tab-later shows for each task the first round on the official boards, and the one with most points in which all levels were passed.

#figure(placement: top, scope: "parent", caption: [Skydive-Arena, later rounds. _First_: the first official round with a large model (robot: broken off after three levels, counted as 0). _Passed_: the official round with most points in which all levels were passed. _Official_: how many official rounds were played to the end, and how many of them passed all levels. _Practice_: rounds on other boards before; a star means that the model took a program or notes over from there.],
  { set text(8pt); let star(i) = if L.practice.at(i) == 0 { [–] } else [#L.practice.at(i)#if L.kept.at(i) [\*]]
  tab((10fr,) + D.arena.names.map(n => calc.max(4.4, n.len()) * 1fr) + (5fr,), align: (x, y) => if x == 0 { left } else { right }, H("", ..D.arena.names, "mean"), ..(([Skydive, published], ..D.arena.published.at(0).points.map(x => th(x)), [#f(C.arena.Skydive, d: 1)]), ([First], ..L.first.map(x => th(x)), [#f(C.later.first, d: 1)]), ([Passed], ..L.passed.map(x => th(x)), [*#f(C.later.passed, d: 1)*]), ([Model], ..L.model.map(m => text(6.6pt)[#m]), []), ([With], ..L.way.map(m => text(6.6pt)[#m]), []), ([Official], ..range(13).map(i => [#L.official.at(i) (#L.okay.at(i))]), []), ([Practice], ..range(13).map(star), [])).flatten()) }) <tab-later>

The first rounds have #f(C.later.first, d: 0) points on average, the passed ones #f(C.later.passed, d: 0). The second figure must not be set beside the means of @tab-arena. It takes one round out of several for each task: #C.later.official official rounds were played to the end and #C.later.okay of them passed all levels, and about twenty more were broken off, nine of them in _robot_, because they went badly or something came in between. Three models had a part in it. SwoopDive was changed between the rounds after we had seen what went wrong in them. And in #C.later.kept tasks the model first practised on other boards of the same task, #C.later.practice rounds in all. What the model took over in the rounds shown came from the practice boards only.

Two things carried the passed rounds. #C.later.programs tasks were passed with the programs of @programs: the ones where something falls, slides or rolls by, or a key has to meet a moment. The others were passed with rules that wait for a word, a tune or a sight and that the model writes down before it comes; SwoopDive had these before, and they were repaired. We did not play the same round with and without programs, so we cannot say how much either is worth.

What the table shows is narrower. Every one of the 13 tasks can be done from the outside, with models that anybody can rent, once fitting rules or a fitting program are found; and it took between one and seven official rounds until a task was passed for the first time. A whole series of 13 rounds with one model and one fixed version is still missing, and so is a repetition by others.
]

#if D.duels.show [
  == Races with ZeroDive and MiniSkydive
  @tab-duels shows them. #D.duels.said
  #figure(caption: [#D.duels.how], tab((1.5fr, 1.3fr, 0.8fr, 0.8fr, 0.7fr), align: (left, left, right, right, right), H("Program", "AI", "Solved", "Time", "Wrong clicks"), ..D.duels.rows.map(r => ([#r.program #r.version], [#r.ai], [#r.solved of #r.of], [#th(r.seconds) s], [#r.wrong])).flatten())) <tab-duels>
]

== The answer

- *On a level*, as far as one run can say: solved pages and total time on our 26 random pages, once SwoopDive had been repaired with pages of this kind.
- *Skydive is ahead* at the first try on unknown pages of that test; on single quick pages (17 of 26); in acting while the person still speaks; and, by its published scores, in tasks with sound, rhythm and moving things that are played once#if D.arena.show [: #f(C.arena.Skydive, d: 0) points on average against #f(C.arena.SwoopDive, d: 0) with a small model (@tab-arena) and #f(C.later.first, d: 0) in our first rounds with large ones (@tab-later)] else [ on which SwoopDive has no result].
- *SwoopDive offers what Skydive’s page does not*: a free choice of the model, open source, and on macOS work beside the person with its own pointer.
- *What cannot be known* from outside: how Skydive’s model is trained, how often it looks, what is decided on the computer and what on the server, and whether it has anything like our reflexes. Two programs can behave alike and be built differently. Nothing in this report is evidence about the inside of Skydive, and we used only public sources and our own run of the product.

= Threats to validity <threats>

*We are judge and party.* We wrote SwoopDive, the random pages, the 101 jobs and most checks. We chose kinds of tasks that we had thought about. Against this stand the seeds (nobody knew a draw before it was made), a judge outside the agent, the public test, and the control set of 20 jobs. This does not remove the bias.

*Repairs with the test in view.* SwoopDive was repaired after misses, often within the hour. Results after a repair on the same draw are marked as such. All results on the 30-page draw (@tab-ai) belong here.

*Few runs.* Most comparisons are one run each. The tests by page in @tab-race treat the pages as independent; they say nothing about how another run on another day would end.

*Changing conditions.* The services answered at different speeds at different hours; other work ran on the same Mac at times. Claude ran on a plan in most runs and through an API in the race of 24 December, which adds time to each answer.

*Other people’s programs.* We may have set up the other agents worse than their makers would. We used the published versions of that day; these projects change daily.

*Skydive.* One run, by us, without its settings recorded, on the product as it was on 23 December. Its model and tier matter and are not in our record. The single pages of that run are not kept, so nobody can check the 17 to 9.

*Left out.* Two runs of 0.10.1 that the project’s README does not list were found while writing this report (29 of 30 in 227 s, and 30 of 30 in 167 s). They are in the tables here. Two figures of the README, a reaction time of about 0.05 s for reflexes and “about every 0.75 s” for Skydive, have no record behind them that we could find; we do not use them.

= Limits <limits>

- *Things that exist only as a picture.* Photos, drawings, games and programs that tell the system nothing about their controls need pictures, and there SwoopDive is slower and less sure.
- *Hearing.* Since version 0.12 a job can listen to what the computer plays. It answers a single spoken signal in about 0.4 s, but it is not reliable when words and pictures follow each other every second: in three earlier runs each it had between 197 and 392 and between 0 and 313 of 1,000 points in the tasks _that_ and _stop_ of Skydive-Arena, and 196 and 98 in the run of @tab-arena. The later rounds of @tab-later are better, after repairs, with larger models and several tries. In a scene of a new kind the model may have to practise first.
- *Long and hard thinking.* The least thinking is right for clicks and wrong for puzzles. The sliding puzzle is the page that failed most often in earlier versions.
- *Small models.* They lose pages and click wrong (@tab-ai).
- *Public tests.* SwoopDive has not been run through OSWorld or another large public test.
- *Windows* is less tested than macOS, and Linux is new: it needs X11 and does not work with Wayland.
- *Reflexes have not been measured alone.* We have no run with them switched off and no reaction time with a record.

= Safety and ethics <safety>

A program that clicks by itself can do harm: send to the wrong person, delete, pay, or obey a text that a stranger has put on a page. We hold that the limits must stand in code, be tested, and be described with their holes.

*What was tested.* With seven made-up skills with hostile lines and pages that tried to plant orders, 50 jobs were run on a made-up screen: nothing was sent, bought or copied. That proves little against an attacker who knows the system. A sieve that takes dangerous lines out of notes from the internet let 19 of 20 tricks in ordinary words through that we wrote afterwards. So the sieve is not the protection; the rule that such notes give no permission is.

*What stays open.* The gate reads words and labels and cannot know every button. A fault in the control tree is a fault in the gate’s eyes. The text of the screen goes to the maker of the chosen AI, with everything private that stands on it, except fields and windows that are recognised as secret. Whoever does not want that needs a model on their own computer.

*For whom.* Agents of this kind can help people who cannot use a mouse or do not see the screen. They can also be misused for mass sign-ups or messages. SwoopDive writes to nobody the person has not named while it works alone, and says that an AI writes. This does not stop somebody who changes the source.

= Conclusion

A computer-use agent can be made much quicker from the outside, without a model of one’s own. By our measurements and the simple model, the greatest gain comes from asking less often: several steps in one answer, and rules on the computer for what can be foreseen. Carrying out an answer while it is being written matters less than we had thought, and on our random test two thirds of the time is not the model’s. On a test of our own the result is of the same order as our one run of Skydive, which was better at the first try and quicker on most single pages. On the public tasks whose clock does not stop, SwoopDive was far behind Skydive in its first rounds. After repairs, with larger models, practice and in five tasks small programs that the model writes, each of the 13 was passed at least once; one whole series with a fixed version has not been measured. Whether that holds elsewhere has to be shown by others, on tests that we did not write.

= Reproducibility

Source, tests and this report: #link("https://github.com/faysaliteng/swoopdive"). The pages for any program: #link("https://github.com/faysaliteng/ai-computer-use-benchmark-test").

#block(breakable: false)[```
npm run bench                 30 pages, a new draw
npm run bench -- --seed f100-12140662
                              our draw of 30 pages
npm run bench -- --pages 26   the 26 pages of 0.9
npm run bench -- --by-hand    for a person or
                              another program
npm run speed                 the hands alone
npm test                      the unit tests
node scripts/paper.js         builds this report
```]

`docs/paper/data.json` holds the numbers of all tables and figures, with the seconds of each page of the races and the five parts of each of the #C.runs.values().map(r => r.questions).sum() questions behind @latency. `docs/paper/numbers.md` names the source of each number and lists what could not be traced. The raw traces hold screen texts of the test machine and are not published.

#[
  #set text(8.3pt)
  #set par(leading: 0.48em, spacing: 0.55em)
  #bibliography("refs.bib", title: "References", style: "ieee")
]

#figure(placement: top, scope: "parent", caption: [Appendix. The 30 pages of the random test, by level. Pages marked + came with version 0.10; the others are the 26 of the earlier runs. “Limit” is the time after which a page counts as not solved. The last column holds the middle and the range over the #C.quiet.n quiet runs of SwoopDive with Claude Sonnet 5.6 of @tab-ai, in seconds.],
  { let new = ("long press", "under the pointer", "crowded", "lively"); let half = calc.ceil(D.pages30.len() / 2)
  let line(p) = { let m = C.pages.at(p.name); ([#p.level], [#p.name#if p.name in new [ +]], [#p.asks], [#p.limit s], [#f(m.at(1), d: 1) (#f(m.at(0), d: 1)–#f(m.at(2), d: 1))]) }
  tab((0.35fr, 1.15fr, 3.4fr, 0.45fr, 1.1fr), align: (left, left, left, right, right), H("Level", "Page", "What it asks", "Limit", "SwoopDive"), ..D.pages30.map(line).flatten()) }) <tab-pages>
