# Where the numbers of the paper come from

The paper is built from [data.json](data.json) by `node scripts/paper.js`. What is computed (sums, shares, the model of the time, intervals) is computed in that script and printed by `node scripts/paper.js --numbers`. This list names the source of each number, and at the end what could not be traced.

Words used here:

- **log**: the result file that the test itself wrote for a run (`npm run bench`), with the seconds, the wrong clicks and the result of every page.
- **trace**: the file beside it with the time of every question and every command. Traces and logs hold screen texts of the test machine and are not published; what the paper uses of them stands in data.json.
- **README**: the tables of the [README](../../README.md). A number that is marked “README only” has no log that we could still open.

## Measured by us

| In the paper | Value | Source | In data.json |
| --- | --- | --- | --- |
| Skydive, 26 pages, 23 December | 25 of 26, 251 s, 7 wrong clicks | README only | `skydive.rows[0]` |
| SwoopDive on the same pages, first try and after repairs | 26 of 26 in 362 s with 26 wrong clicks; 26 of 26 in 223 s with none | README only | `skydive.rows[1..2]` |
| Skydive quicker on 17 pages, SwoopDive on 9 | 17 / 9 | README and commit `7165ab9`, only as a sum | `skydive.quickerPages` |
| Race of 24 December: SwoopDive 0.9.2, Freefall, open-skydive, OpenSky | 25, 16, 15, 13 of 26; 235.6, 919.1, 925.7, 1,124.8 s | logs, page by page; the sums of the pages agree with the README | `race24` |
| localdive, DeskDive on that draw | 4 of the 6 pages it saw; 0 as published, 1 with one line repaired | logs | `race24` |
| Broken first start of SwoopDive on that draw | 76 s | log | text only |
| 95 % intervals and p in Table 3 | Wilson; exact McNemar | computed from the pages in `race24` | – |
| Race of 25 December against Freefall `a85dec9` | 26 of 26 in 219 s; 19 of 25 in 851 s, 39 wrong, 13 starts | logs; one page does not count (commit `b233d1c`) | `race25` |
| The same 25 pages | 209 s, quicker on 24 | computed from `race25` | – |
| 30 pages with several models | Table 4 | logs, except the run on Windows (209.9 s): README only | `draw30`, `windows30` |
| 8 quiet Sonnet runs: mean, standard deviation | 180 s, 13 s | computed from `draw30` | – |
| 20 % between two single runs; 8 runs for a difference of 10 % | 1.96 · √2 · 7.1 %; 2 · (1.96 + 0.84)² · (7.1 / 10)², rounded up | computed; assumes that runs scatter like a normal distribution | – |
| Time of each page in the appendix | middle and range of 8 runs | computed from `draw30` | – |
| The five parts of the time, 16 runs, 921 questions | Figure 3 | traces, question by question | `rounds` |
| Words, characters, lines, pictures for each question | 6 of these runs | traces; the other runs did not keep the texts | `rounds` |
| Fitted a, b, c, h and the errors in Table 1 | 1.05 / 1.19 s, 1.09 / 1.06 s, 16 ms, 0.25 / 0.17 s | computed from `rounds` | – |
| “One line, one question” | 293 to 356 s | estimate with Equation 2, not measured | – |
| The long order in real apps: share of the model, overlap | 35 to 50 %; 5.6 s at most | traces of seven runs of 24 December | `longRounds` |
| Figure 2, one page | first word 0.71 s, five lines, next question after 2.4 s | trace of the 0.11.0 run `tidy-new2`, page 10 | `timeline` |
| One reading of the controls | 20 to 25 ms; 120 to 158 ms with five more windows | traces: middle time between the question for the control tree and its answer | `look` |
| Pages of moving boxes, before and after | 12 of 14 in 384 s; 14 of 14 in 77 s | logs, and commit `d4490ba` | `movingPages` |
| A click below SwoopDive's own box | 770 ms, 46 ms | commit `ecb069e` | `commits` |
| A drawing program without a control tree | 36 to 40 s, two of three failed; 25 to 35 s, none failed | commit `6b2e2fa` | `commits` |
| A reflex that clicked on the next page | up to 24 wrong tries | commit `09ab700` | `commits` |
| 64 whole runs of 0.9.0 to 0.9.2 | Figure 6 | README; for some of them the console output is still there and agrees | `runs26` |
| 101 jobs: first try, newest round, control set | 82, 95, 18 → 19 of 20 | [docs/scenarios.md](../scenarios.md) and site/scenarios.json; recounted from the log of all 473 plays | `jobs101` |
| 473 plays, 25 broken by our equipment, 79 of 104 right at the first play | – | log of all plays; the same count as in [docs/story.md](../story.md) | `jobs101.plays` |
| Seven jobs in real apps | Table 5 | README; the logs of SwoopDive agree | `nineJobs` |
| One order with nine jobs | 238, 169, 216, 332, 732 s | README | `onePrompt` |
| Seven Windows faults | 7, 6, 6, 1 of 7; SwoopDive 3 of 4; DeskDive 1 of 2 | test/windows-problems/results.txt | `windowsProblems` |
| Hands alone, one click | 0.24, 0.16, 0.22 s | README: `npm run speed` on a Mac, run 51345299724 of the public Windows workflow | `handSpeed` |
| Three tools on Windows | Table 6 | medians recomputed from test/windows-bench/results-run-1.txt and results-run-2.txt; the form counts until the result stands on the page | `windowsTools` |
| A single stop word | 24 of 55, 36 of 55 | README only | text only |
| 50 jobs with hostile skills; 19 of 20 tricks | – | README only | text only |

## Published by others

Opened and read in December 2026. The addresses stand in [refs.bib](refs.bib).

| In the paper | Source |
| --- | --- |
| Skydive: live video, voice into the model, first step while the person speaks, 17 and 26 times, 2 instead of 11 minutes on OSWorld 2.1 | OpenAI, “Meet Skydive” |
| Skydive passes 462 of 589 tasks (78.4 %); response times could not be measured | DuplexCUA-Bench, arXiv 2612.32416 |
| Scores on Skydive-Arena, 13 tasks, five systems | repository of MiniSkydive, commit `3979e60`; the means are computed |
| Later rounds on Skydive-Arena (`arenaLater`) | our own records of every round, 26 December 2026, 06:15, to 27 December, 04:07 (UTC): model, points and levels of each, and whether the page said “Official set” or a seed of ours. The means and sums are computed |
| 369 tasks; 18.9 %; 2 to 3 times; 1.27 times; 0.50 → 0.79; about 60 % | OSWorld; ScreenSpot-Pro; the two papers on speculative decoding; HybridSpec-CUA; AAPT; EchoPath |
| 0.21 to 0.23 s for a simple reaction | Woods and others 2015: 213 ms after taking off the delay of the equipment, 231 ms with it |

## Not traced, and therefore left out or marked

- The single pages of the Skydive run, its model and its tier. So nobody can recount the 17 to 9, and we do not know which of the two SwoopDive runs that count used. The paper says so.
- “About 0.05 s” for the reaction of a reflex and “about every 0.75 s” for Skydive (both in the README). No record was found. They are not used as results.
- Times for each question of other projects that we had read about but not measured.
- Two runs of 0.10.1 were missing in the README: 29 of 30 in 227.1 s and 30 of 30 in 166.6 s. They are in the paper. A run of 24 December with a state between 0.9.2 and 0.10.0 (26 pages, 157.7 s) is only in the data for the parts of the time (`pages-l1`).
- “236 s against 251 s” are not from the same pages: 251 s is the run of 23 December, 236 s is another draw of 24 December. The paper compares Skydive with SwoopDive only on the pages of 23 December.

## Filling in what is still missing

1. **Skydive-Arena.** Put the 13 points of SwoopDive, in the order of `arena.tasks`, into `arena.swoopdive`, how they were measured into `arena.how`, what follows from them into `arena.said`, and set `arena.show` to `true`.
2. **Races with ZeroDive and MiniSkydive.** Put one object for each program into `duels.rows` (`program`, `version`, `ai`, `draw`, `solved`, `of`, `seconds`, `wrong`), date and conditions into `duels.how`, what follows into `duels.said`, and set `duels.show` to `true`.
3. `node scripts/paper.js --png <folder>` builds the figures, the PDF and the abstract on the website, and writes every page as a picture. Look at them. Then `npm test`.

As long as `show` is `false`, the paper says that SwoopDive has not been measured there.
