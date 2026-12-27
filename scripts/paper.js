#!/usr/bin/env node
'use strict';
/**
 * The technical report: docs/paper/data.json (all numbers) → the figures in site/img/paper-*.svg → docs/paper/swoopdive-paper.pdf. It needs `typst` (https://typst.app, one program, no packages).
 *   node scripts/paper.js                 builds the figures and the PDF
 *   node scripts/paper.js --png <folder>  also writes every page as a picture, to look at
 *   node scripts/paper.js --numbers       prints what is computed from the data, and builds nothing
 * The abstract (docs/paper/abstract.txt) also goes into site/paper.html. What the paper computes (sums, shares, the latency model, intervals) is computed here, so that no such number is typed by hand.
 */
const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'); const DIR = path.join(root, 'docs', 'paper'); const IMG = path.join(root, 'site', 'img');
const PAGE = path.join(root, 'site', 'paper.html'); const load = () => JSON.parse(fs.readFileSync(path.join(DIR, 'data.json'), 'utf8'));

// ---------- computing
const sum = (a) => a.reduce((x, y) => x + y, 0); const mean = (a) => sum(a) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const sd = (a) => { const m = mean(a); return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1)); };
/** Wilson's 95 % interval for k of n, in percent. */
const wilson = (k, n, z = 1.959964) => { const p = k / n; const d = 1 + z * z / n; const c = p + z * z / (2 * n); const e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [100 * (c - e) / d, 100 * (c + e) / d]; };
/** McNemar's exact test: b pages only the one solved, c only the other. Two-sided. */
const mcnemar = (b, c) => { const n = b + c; if (!n) return 1; const pick = (k) => { let x = 1; for (let i = 0; i < k; i++) x = x * (n - i) / (i + 1); return x; }; let p = 0; for (let k = 0; k <= Math.min(b, c); k++) p += pick(k); return Math.min(1, 2 * p / 2 ** n); };
const total = (R, k) => sum(R.map((r) => r[k] || 0));
/** The time of a run, taken apart: until the first word, writing, hands, reflexes, settling and reading. */
const split = (run) => { const R = run.rounds; const s = { questions: R.length, commands: total(R, 'n'), first: total(R, 'f'), write: total(R, 'w'), hands: total(R, 'h'), reflex: total(R, 'x'), settle: total(R, 'b'), overlap: total(R, 'o') }; s.span = s.first + s.write + s.hands + s.reflex + s.settle; s.ai = (s.first + s.write) / s.span; s.medianFirst = median(R.map((r) => r.f)); s.medianWrite = median(R.map((r) => r.w)); if (R[0].lines) Object.assign(s, { words: total(R, 'words'), chars: total(R, 'chars'), lines: total(R, 'lines'), acts: total(R, 'acts'), waits: total(R, 'wait'), pictures: R.filter((r) => r.pics).length, screen: median(R.map((r) => r.screen)) }); return s; };
/** T = R (a + b) + c W + h N + P + X, with a, b, c and h fitted on some runs and tried on others. */
function model(S, names) { const q = (k) => sum(names.map((n) => S[n][k])); return { a: q('first') / q('questions'), b: q('settle') / q('questions'), c: q('write') / q('words'), h: (q('hands') - q('waits')) / q('commands') }; }
const tell = (m, s, rounds = s.questions) => rounds * (m.a + m.b) + m.c * s.words + m.h * s.commands + s.waits + s.reflex;
/** The long order in real apps: how much of the time is the model's, and how long writing and hands overlap. */
const far = (D) => { const r = Object.values(D.longRounds.runs).map(({ rounds }) => { const c = (i) => sum(rounds.map((q) => q[i])); const span = sum([0, 1, 2, 3, 4].map(c)); return { ai: (c(0) + c(1)) / span, span, overlap: c(5), questions: rounds.length }; }); return { runs: r.length, min: Math.min(...r.map((x) => x.ai)), max: Math.max(...r.map((x) => x.ai)), overlap: Math.max(...r.map((x) => x.overlap)), questions: sum(r.map((x) => x.questions)) }; };
function compute(D) {
  const S = Object.fromEntries(Object.entries(D.rounds).map(([k, r]) => [k, split(r)])); const old = ['ab-old1', 'tidy-old1', 'tidy-old2']; const now = ['ab-new1', 'p11-tidy', 'tidy-new2'];
  const fits = [[old, now], [now, old]].map(([from, to]) => { const m = model(S, from); return { m, from, runs: to.map((n) => { const t = tell(m, S[n]); return { run: n, told: t, was: S[n].span, off: 100 * (t / S[n].span - 1), single: tell(m, S[n], S[n].acts) }; }) }; });
  const tried = fits.flatMap((f) => f.runs); const said = [...old, ...now].map((n) => S[n]); const all = Object.values(S);
  const quiet = D.draw30.runs.filter((r) => r.ai === 'Claude Sonnet 5.6' && !r.note.includes('windows') && r.solved === r.of && r.draw === D.draw30.draw).map((r) => r.seconds); const busy = D.draw30.runs.filter((r) => r.note === 'five more windows open').map((r) => r.seconds);
  const us = D.race24.programs[0]; const race = D.race24.programs.filter((p) => p.pages && p.pages.seconds.length === 26).map((p) => { const both = us.pages.solved.map((x, i) => i).filter((i) => us.pages.solved[i] && p.pages.solved[i]); const only = us.pages.solved.filter((x, i) => x && !p.pages.solved[i]).length; const they = us.pages.solved.filter((x, i) => !x && p.pages.solved[i]).length; return { name: p.name, solved: p.solved, ci: wilson(p.solved, 26), perQuestion: p.seconds / p.questions, both: both.length, bothUs: sum(both.map((i) => us.pages.seconds[i])), bothThem: sum(both.map((i) => p.pages.seconds[i])), quicker: both.filter((i) => us.pages.seconds[i] < p.pages.seconds[i]).length, slower: both.filter((i) => us.pages.seconds[i] > p.pages.seconds[i]).length, only, they, p: mcnemar(only, they) }; });
  const [a, b] = D.race25.programs; const same = b.pages.names.map((n, k) => [D.race25.pageNames.indexOf(n), k]); const r25 = { quicker: same.filter(([i, k]) => a.pages.seconds[i] < b.pages.seconds[k]).length, of: same.length, ours: sum(same.map(([i]) => a.pages.seconds[i])), theirs: b.seconds };
  const by = (ai) => { const r = D.runs26.filter((x) => x.ai === ai); const s = r.map((x) => x.seconds); return { runs: r.length, solved: sum(r.map((x) => x.solved)), pages: 26 * r.length, median: median(s), min: Math.min(...s), max: Math.max(...s), clean: r.filter((x) => !x.wrong).length }; };
  const J = D.jobs101; const big = D.runs26.filter((r) => /Opus|Sonnet/.test(r.ai));
  const out = { runs: S, fits, worst: Math.max(...tried.map((t) => Math.abs(t.off))), meanOff: mean(tried.map((t) => Math.abs(t.off))), tried,
    share: { min: Math.min(...all.map((s) => s.ai)), max: Math.max(...all.map((s) => s.ai)), mean: mean(all.map((s) => s.ai)), write: sum(all.map((s) => s.write)) / sum(all.map((s) => s.span)), overlapMax: Math.max(...all.map((s) => s.overlap)), part: Object.fromEntries(['first', 'write', 'hands', 'reflex', 'settle'].map((k) => [k, sum(all.map((s) => s[k])) / sum(all.map((s) => s.span))])) },
    perQuestion: sum(all.map((s) => s.commands)) / sum(all.map((s) => s.questions)), perLine: { chars: sum(said.map((s) => s.chars)) / sum(said.map((s) => s.lines)), words: sum(said.map((s) => s.words)) / sum(said.map((s) => s.lines)) }, pictures: sum(said.map((s) => s.pictures)) / sum(said.map((s) => s.questions)), questions: sum(said.map((s) => s.questions)), waits: [Math.min(...said.map((s) => s.waits)), Math.max(...said.map((s) => s.waits))],
    quiet: { n: quiet.length, mean: mean(quiet), sd: sd(quiet), min: Math.min(...quiet), max: Math.max(...quiet) }, busy: { n: busy.length, mean: mean(busy), min: Math.min(...busy), max: Math.max(...busy) }, race, r25,
    opus: by('Opus 5.6'), sonnet: by('Sonnet 5.6'), haiku: by('Haiku 5.5'), big: { runs: big.length, median: median(big.map((r) => r.seconds)), slower: big.filter((r) => r.seconds > D.skydive.rows[0].seconds).length, min: Math.min(...big.map((r) => r.seconds)), max: Math.max(...big.map((r) => r.seconds)) },
    pages: Object.fromEntries(D.draw30.pageNames.map((p, i) => { const s = D.draw30.runs.filter((r) => r.ai === 'Claude Sonnet 5.6' && !r.note.includes('windows') && r.solved === r.of && r.draw === D.draw30.draw).map((r) => r.pageSeconds[i]); return [p, [Math.min(...s), median(s), Math.max(...s)]]; })),
    skydive: { ci: wilson(25, 26) }, least: 1.959964 * Math.SQRT2 * sd(quiet) / mean(quiet), need: Math.ceil(2 * (1.959964 + 0.841621) ** 2 * (sd(quiet) / mean(quiet) / 0.1) ** 2), long: far(D), jobs: { first: wilson(J.first, J.of), newest: wilson(J.newest, J.of), control: wilson(J.control.first, J.control.of) },
    arena: Object.fromEntries([...D.arena.published, ...(D.arena.show ? [{ name: 'SwoopDive', points: D.arena.swoopdive }] : [])].map((p) => { if (!Array.isArray(p.points) || p.points.length !== D.arena.tasks.length) throw new Error(`arena: ${p.name} needs ${D.arena.tasks.length} numbers`); return [p.name, mean(p.points)]; })) };
  const others = race.filter((p) => p.name !== 'SwoopDive').map((p) => D.race24.programs.find((q) => q.name === p.name)); const span = (k) => { const s = others.map((p) => p[k]); return `${Math.min(...s.map(Math.round)).toLocaleString('en-US')} to ${Math.max(...s.map(Math.round)).toLocaleString('en-US')}`; }; const [sky, one, two] = D.skydive.rows;
  const L = D.arenaLater; const T = D.arena.tasks.length; if (L.show) for (const k of ['first', 'passed', 'model', 'official', 'okay', 'practice', 'kept', 'way']) if (!Array.isArray(L[k]) || L[k].length !== T) throw new Error(`arenaLater: ${k} needs ${T} entries`);
  out.later = { first: mean(L.first), passed: mean(L.passed), official: sum(L.official), okay: sum(L.okay), practice: sum(L.practice), kept: L.kept.filter(Boolean).length, programs: L.way.filter((w) => w === 'program').length };
  const say = { runs: all.length, arenaFirst: Math.round(out.later.first), arenaPassed: Math.round(out.later.passed), aiMin: Math.round(100 * out.share.min), aiMax: Math.round(100 * out.share.max), write: Math.round(100 * out.share.part.write), ours: us.solved, oursTime: Math.round(us.seconds), theirs: span('solved'), theirsTime: span('seconds'), sky: sky.solved, skyTime: sky.seconds, tryTime: one.seconds, repairedTime: two.seconds, skyQuicker: D.skydive.quickerPages.skydive, jobs: J.of, first: J.first, ...(D.arena.show ? { arena: Math.round(out.arena.SwoopDive), arenaSky: Math.round(out.arena.Skydive), arenaLow: Math.round(Math.min(...D.arena.published.slice(1).map((p) => out.arena[p.name]))), arenaHigh: Math.round(Math.max(...D.arena.published.slice(1).map((p) => out.arena[p.name]))) } : {}) };
  return { ...out, abstract: fs.readFileSync(path.join(DIR, 'abstract.txt'), 'utf8').trim().replace(/\{(\w+)\}/g, (_, k) => { if (say[k] === undefined) throw new Error(`abstract: no {${k}}`); return say[k]; }) };
}
/** The website's page with the abstract of the paper in it. */
const page = (C, html = fs.readFileSync(PAGE, 'utf8')) => html.replace(/(<!--abstract-->\n)[\s\S]*?(<!--\/abstract-->)/, (_, a, b) => `${a}  <p>${esc(C.abstract)}</p>\n${b}`);

// ---------- figures: SVG in points, black and white first. One column of the paper is 243 points wide, the page 504.
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); const n = (x) => String(Math.round(x * 100) / 100);
const INK = '#14181f'; const BLUE = '#0b3a70'; const MID = '#8593a6'; const PALE = '#d5dce5'; const FONT = 'Helvetica, Arial, sans-serif';
const T = (x, y, t, { size = 7.3, at = 'start', bold, fill = INK, turn, italic } = {}) => `<text x="${n(x)}" y="${n(y)}" font-size="${size}"${at !== 'start' ? ` text-anchor="${at}"` : ''}${bold ? ' font-weight="bold"' : ''}${italic ? ' font-style="italic"' : ''} fill="${fill}"${turn ? ` transform="rotate(${turn} ${n(x)} ${n(y)})"` : ''}>${esc(t)}</text>`;
const R = (x, y, w, h, fill = 'none', { stroke = INK, line = 0.6, round = 0, dash } = {}) => `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(w, 0))}" height="${n(h)}"${round ? ` rx="${round}"` : ''} fill="${fill}" stroke="${stroke}" stroke-width="${line}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const P = (d, { stroke = INK, line = 0.8, dash, end, fill = 'none' } = {}) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${line}"${dash ? ` stroke-dasharray="${dash}"` : ''}${end ? ' marker-end="url(#tip)"' : ''}/>`;
const L = (x1, y1, x2, y2, o) => P(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, o);
const svg = (w, h, title, body, top = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} ${w} ${h - top}" width="${w}" height="${h - top}" font-family="${FONT}" role="img"><title>${esc(title)}</title><defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.6L8 4L0 7.4Z" fill="${INK}"/></marker><pattern id="hatch" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.2" height="3.2" fill="#fff"/><rect width="1.1" height="3.2" fill="${INK}"/></pattern></defs><rect width="${w}" height="${h}" fill="#fff"/>\n${body.join('\n')}\n</svg>\n`;
/** A sign for each program: filled when solved, empty when not. */
const SIGN = { circle: (x, y, r) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`, square: (x, y, r) => `M${n(x - r)} ${n(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`, up: (x, y, r) => `M${n(x)} ${n(y - 1.2 * r)}L${n(x + 1.15 * r)} ${n(y + r)}L${n(x - 1.15 * r)} ${n(y + r)}Z`, diamond: (x, y, r) => `M${n(x)} ${n(y - 1.35 * r)}L${n(x + 1.35 * r)} ${n(y)}L${n(x)} ${n(y + 1.35 * r)}L${n(x - 1.35 * r)} ${n(y)}Z` };
const sign = (kind, x, y, r, fill, full = true) => P(SIGN[kind](x, y, r), { fill: full ? fill : '#fff', stroke: full ? '#fff' : fill, line: full ? 0.35 : 0.9 });

const FIGURES = {
  /** How it is put together. */
  system() {
    const b = []; const box = (x, y, w, h, head, lines, o = {}) => { b.push(R(x, y, w, h, o.fill || '#fff', { round: 4, line: o.line || 0.8, dash: o.dash })); b.push(T(x + w / 2, y + 11.5, head, { size: 8, at: 'middle', bold: true })); lines.forEach((t, i) => b.push(T(x + w / 2, y + 21.5 + 9 * i, t, { size: 7.2, at: 'middle' }))); };
    box(6, 58, 84, 66, 'The screen', ['the person’s own apps', 'and windows', 'on a Mac or a PC']);
    box(116, 22, 122, 44, 'Words', ['control tree: names, places', 'word reader for the rest']); box(116, 74, 122, 53, 'Pictures', ['30 a second, never all sent', 'what changed, and since when', 'colour areas, small icons']);
    box(264, 22, 104, 62, 'The screen as text', ['whole once, then only', '+ new   ~ changed', '> moved   - gone']); box(394, 22, 104, 62, 'The AI', ['any model that writes text;', 'one line for each action,', 'several in an answer'], { fill: PALE });
    box(394, 114, 104, 53, 'Gate', ['rules in code before', 'every step; asks, waits', 'or refuses']); box(264, 114, 104, 53, 'Reflexes', ['react, steer, each,', 'if, unless, wait: carried', 'out without the AI'], { line: 1.4 }); box(116, 146, 122, 44, 'Hands', ['own pointer and keys; checks', 'what lies under the point']);
    box(6, 146, 84, 44, 'The person', ['gives orders, can stop', 'it, works beside it'], { dash: '3 2' });
    const go = (d, o = {}) => b.push(P(d, { end: true, ...o }));
    go('M90 80H103V44H115'); go('M90 98H115'); go('M238 44H263'); go('M238 90H251V64H263'); go('M368 53H393'); go('M446 84V113'); go('M394 140H369'); go('M394 158H380V179H239'); go('M264 130H251V160H239'); go('M238 116H251V122H263', { line: 1.4 }); go('M177 146V135H103V112H91', {}); go('M90 168H115', { dash: '3 2' }); go('M48 190V198H501V53H499', { dash: '3 2' }); b.push(R(236, 193, 88, 10, '#fff', { line: 0 }), T(280, 200.5, 'orders and corrections', { size: 6.8, at: 'middle', italic: true }));
    b.push(T(441, 97, 'lines, carried out', { size: 6.8, at: 'end', italic: true }), T(441, 105.5, 'while they are written', { size: 6.8, at: 'end', italic: true }));
    return svg(504, 206, 'How SwoopDive is put together: the screen becomes text, the AI writes lines, a gate checks them, hands and reflexes carry them out', b, 18);
  },
  /** One page of a real run. */
  timeline(D) {
    const t = D.timeline; const x0 = 36; const X = (s) => x0 + s * 79; const b = []; const row = (y, a) => b.push(T(x0 - 4, y, a, { at: 'end', bold: true }));
    row(25, 'AI'); b.push(R(X(0), 16, X(t.firstWord) - X(0), 14, '#fff'), R(X(t.firstWord), 16, X(t.answerEnd) - X(t.firstWord), 14, BLUE)); b.push(T((X(0) + X(t.firstWord)) / 2, 25.5, 'first word: 0.71 s', { at: 'middle', size: 6.8 }), T(X(t.answerEnd) + 3, 25.5, 'writes five lines, 0.24 s', {}));
    row(51, 'Hands'); b.push(L(X(t.events[0][0]), 48.5, X(t.events[t.events.length - 1][0]), 48.5, { stroke: MID, line: 0.6 }));
    for (const [s, k] of t.events) b.push(k === 'click' ? sign('up', X(s), 48.5, 3.4, INK) : k === 'type' ? sign('square', X(s), 48.5, 2.7, MID) : sign('circle', X(s), 48.5, 2.6, INK, false));
    row(76, 'Screen'); const last = t.events[t.events.length - 1][0]; for (let s = 0; s < last; s += t.watchEveryMs / 1000) b.push(L(X(s), 69, X(s), 78, { stroke: MID, line: 0.5 })); b.push(R(X(last), 67, X(t.nextQuestion) - X(last), 13, 'url(#hatch)')); 
    b.push(L(X(0), 86, X(2.5), 86, { line: 0.6 })); for (let s = 0; s <= 2.5; s += 0.5) b.push(L(X(s), 86, X(s), 89, { line: 0.6 }), T(X(s), 96.5, s === 2.5 ? '2.5 s' : s.toFixed(1), { at: 'middle' })); 
    b.push(L(X(t.nextQuestion), 10, X(t.nextQuestion), 86, { dash: '2 2', line: 0.6 }), T(X(t.nextQuestion), 8, 'next question', { at: 'end' }));
    b.push(sign('circle', 6, 108, 2.6, INK, false), T(12, 110.5, 'pointer sets off'), sign('up', 72, 108, 3.4, INK), T(78, 110.5, 'click'), sign('square', 102, 108, 2.7, MID), T(107, 110.5, 'text'), L(128, 104, 128, 112, { stroke: MID, line: 0.5 }), L(130, 104, 130, 112, { stroke: MID, line: 0.5 }), T(133, 110.5, 'change watch'), R(184, 104, 10, 8, 'url(#hatch)'), T(197, 110.5, 'settle, read'));
    return svg(243, 115, 'One page of a real run: a form with three fields and a button, filled in with one answer of the AI', b);
  },
  /** Where the time goes. */
  time(D, C) {
    const order = ['fin-opus', 'fin-sonnet', 'grok3', 'sonnet-0101', 'final0101', 'last-calm', 'tidy-old1', 'tidy-old2', 'tidy-new2', 'p11-tidy', 'last3e8', 'ab-old1', 'ab-new1', 'p11-same']; const b = []; const x0 = 62; const k = (243 - x0 - 17) / 252; const parts = [['first', '#fff', 'until the first word'], ['write', BLUE, 'writing'], ['hands', MID, 'hands and waits'], ['reflex', 'url(#hatch)', 'reflexes'], ['settle', PALE, 'settle and read']];
    let lx = 2; let ly = 7; parts.forEach(([, f, t], i) => { if (i === 3) { lx = 2; ly = 17; } b.push(R(lx, ly - 5.5, 8, 6.5, f), T(lx + 11, ly, t)); lx += 19 + t.length * 3.6; });
    order.forEach((id, i) => { const y = 24 + i * 11.5; const s = C.runs[id]; const r = D.rounds[id]; let x = x0; b.push(T(x0 - 3, y + 7, `${r.version} ${r.ai.replace(/^Claude /, '').split(' ')[0]}${r.note.startsWith('five') ? ' *' : r.solved < r.of ? ' †' : ''}`, { at: 'end', size: 7 })); for (const [p, f] of parts) { b.push(R(x, y, s[p] * k, 8.6, f, { line: 0.45 })); if (p !== 'write' && s[p] * k > 14) { if (p === 'reflex') b.push(R(x + s[p] * k / 2 - 4.6, y + 1.2, 9.2, 6.2, '#fff', { line: 0 })); b.push(T(x + s[p] * k / 2, y + 6.8, Math.round(s[p]), { at: 'middle', size: 7 })); } x += s[p] * k; } b.push(T(x + 2.5, y + 7, Math.round(s.span), { size: 7, bold: true })); });
    return svg(243, 24 + order.length * 11.5 + 2, 'Where the time goes in fourteen whole runs of thirty pages, in seconds', b);
  },
  /** The race of 24 December, page by page. */
  race(D) {
    const r = D.race24; const x0 = 30; const w = 504 - x0 - 6; const Y = (s) => 128 - 108 * Math.log(s / 2.5) / Math.log(120 / 2.5); const b = []; const order = r.pageNames.map((p, i) => i).sort((i, j) => r.levels[i] - r.levels[j] || r.programs[0].pages.seconds[i] - r.programs[0].pages.seconds[j]); const X = (i) => x0 + (i + 0.5) * w / 26;
    for (const s of [3, 5, 10, 20, 50, 100]) b.push(L(x0, Y(s), x0 + w, Y(s), { stroke: PALE, line: 0.5 }), T(x0 - 4, Y(s) + 2.5, `${s} s`, { at: 'end' }));
    let from = 0; order.forEach((i, k) => { if (k === 25 || r.levels[order[k + 1]] !== r.levels[i]) { b.push(T((X(from) + X(k)) / 2, 13, `level ${r.levels[i]}`, { at: 'middle', bold: true })); if (k < 25) b.push(L((X(k) + X(k + 1)) / 2, 6, (X(k) + X(k + 1)) / 2, 132, { stroke: MID, line: 0.5, dash: '1.5 2' })); from = k + 1; } });
    const S = [['Freefall', 'square', MID], ['open-skydive', 'up', MID], ['OpenSky', 'diamond', MID], ['SwoopDive', 'circle', BLUE]]; const shift = { SwoopDive: -6, Freefall: -1.6, 'open-skydive': 2.4, OpenSky: 6.4 };
    order.forEach((i, k) => { for (const [name, kind, f] of S) { const p = r.programs.find((q) => q.name === name).pages; b.push(sign(kind, X(k) + shift[name], Y(p.seconds[i]), name === 'SwoopDive' ? 2.8 : 2.2, f, !!p.solved[i])); } b.push(T(X(k) + 3, 137, r.pageNames[i], { at: 'end', turn: -42 })); });
    b.push(L(x0, 132, x0 + w, 132, { line: 0.6 })); let x = x0 + 58; for (const [name, kind, f] of [S[3], S[0], S[1], S[2]]) { b.push(sign(kind, x, 190, name === 'SwoopDive' ? 3 : 2.3, f), T(x + 6, 192.5, name)); x += 22 + name.length * 4; } b.push(sign('circle', x + 6, 190, 2.8, INK, false), T(x + 13, 192.5, 'empty sign: not solved, the time ran out or it gave up'));
    return svg(504, 197, 'Seconds for each of the 26 pages, four programs with the same AI', b);
  },
  /** All whole runs of 26 pages beside the one run of Skydive. */
  spread(D, C) {
    const b = []; const x0 = 62; const X = (s) => x0 + (s - 120) * (243 - x0 - 8) / 320; const rows = [['Opus 5.6', D.runs26.filter((r) => r.ai === 'Opus 5.6'), C.opus.runs], ['Sonnet 5.6', D.runs26.filter((r) => r.ai === 'Sonnet 5.6'), C.sonnet.runs], ['Haiku 5.5', D.runs26.filter((r) => r.ai === 'Haiku 5.5'), C.haiku.runs]];
    for (let s = 150; s <= 400; s += 50) b.push(L(X(s), 14, X(s), 121, { stroke: PALE, line: 0.5 }), T(X(s), 130, s === 400 ? '400 s' : s, { at: 'middle' }));
    const sky = D.skydive.rows[0].seconds; b.push(L(X(sky), 12, X(sky), 121, { dash: '3 2', line: 0.9 }), T(X(sky), 8, `Skydive, one run: ${sky} s`, { at: 'middle', bold: true }));
    rows.forEach(([name, list, k], i) => { const y = 30 + i * 27; b.push(T(2, y, name, { bold: true }), T(2, y + 8, `${k} runs`)); const put = []; for (const r of [...list].sort((p, q) => p.seconds - q.seconds)) { let lane = 0; while (put.some((q) => q.lane === lane && Math.abs(q.x - X(r.seconds)) < 5)) lane++; put.push({ x: X(r.seconds), lane, r }); } for (const q of put) b.push(sign('circle', q.x, y - 8 + (q.lane % 5) * 4.6, 2.2, BLUE, q.r.solved === q.r.of)); });
    const y = 111; b.push(T(2, y, 'Skydive’s draw', { bold: true }), T(2, y + 8, 'SwoopDive')); const [, one, two] = D.skydive.rows; b.push(L(X(one.seconds) - 4, y, X(two.seconds) + 5, y, { end: true, stroke: MID }), sign('diamond', X(one.seconds), y, 2.8, INK), sign('diamond', X(two.seconds), y, 2.8, INK), T(X(one.seconds) + 6, y + 2.5, 'first try'), T(X(two.seconds) - 5, y + 2.5, 'repaired', { at: 'end' }));
    return svg(243, 133, 'Whole runs of SwoopDive over 26 pages beside the one run of Skydive, in seconds', b);
  },
  /** The 101 jobs. */
  jobs(D) {
    const b = []; const x0 = 100; const k = 11.3; b.push(R(2, 2, 8, 6.5, BLUE), T(13, 8, 'right at the first try'), R(86, 2, 8, 6.5, 'url(#hatch)'), T(97, 8, 'right in the newest round'), R(191, 2, 8, 6.5, '#fff'), T(202, 8, 'not right'));
    D.jobs101.groups.forEach((g, i) => { const y = 15 + i * 10.2; b.push(T(x0 - 4, y + 6.6, g.name, { at: 'end' })); const more = Math.max(0, g.newest - g.first); const first = Math.min(g.first, g.newest); for (let j = 0; j < g.n; j++) b.push(R(x0 + j * k, y, k - 1.6, 7.6, j < first ? BLUE : j < first + more ? 'url(#hatch)' : '#fff', { line: 0.5 })); b.push(T(x0 + g.n * k + 2, y + 6.6, `${g.first} → ${g.newest}`)); });
    return svg(243, 15 + D.jobs101.groups.length * 10.2 + 2, 'The 101 made-up jobs by kind: right at the first try and in the newest round', b);
  },
};
const figures = (D = load(), C = compute(D)) => Object.fromEntries(Object.entries(FIGURES).map(([name, make]) => [`paper-${name}.svg`, make(D, C)]));

function build({ png } = {}) {
  const D = load(); const C = compute(D); const out = path.join(root, 'build', 'paper'); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'computed.json'), JSON.stringify(C, null, 1));
  for (const [f, text] of Object.entries(figures(D, C))) fs.writeFileSync(path.join(IMG, f), text);
  fs.writeFileSync(PAGE, page(C));
  const typst = (to, ...more) => { const r = spawnSync('typst', ['compile', '--root', root, '--creation-timestamp', '1798156800', ...more, path.join(DIR, 'paper.typ'), to], { stdio: 'inherit' }); if (r.error) throw new Error(`typst is needed: ${r.error.message}`); if (r.status) process.exit(r.status); };
  const pdf = path.join(DIR, 'swoopdive-paper.pdf'); typst(pdf); if (png) { fs.mkdirSync(png, { recursive: true }); typst(path.join(png, 'page-{0p}.png'), '--ppi', '130'); }
  console.log(`${path.relative(process.cwd(), pdf)}: ${Math.round(fs.statSync(pdf).size / 1024)} KB`);
}
module.exports = { load, compute, figures, page };
if (require.main === module) { const a = process.argv; if (a.includes('--numbers')) console.log(JSON.stringify(compute(load()), null, 1)); else build({ png: a.includes('--png') ? path.resolve(a[a.indexOf('--png') + 1]) : null }); }
