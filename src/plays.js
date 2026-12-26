'use strict';
/**
 * Small programs that the AI writes for a stretch in which everything goes too quickly to be asked about: things that move, fall, roll by or come up.
 * An answer of an AI takes a second or more, a picture of the screen a sixtieth of one. So the AI says once, as a program, what is to be done, and the hands run it on every new
 * picture: it sees where the things of a color are and how fast they go, works out where they will be, and is there in time. The AI looks on meanwhile, changes a value or writes a
 * better one. The language is small-js.js: such a program reaches nothing but the eyes and hands given here, no file, no network, nothing of SwoopDive.
 */
const { program, textOf } = require('./small-js'); const { colorOf, nameOfColor, shadesOf } = require('./colors');
const LONGEST = 600000; const PLAIN = /^(?:return|enter|delete|backspace|forwarddelete)$|\+./i;
/** The even way through some points of time: [place now, speed a second], and how far off the worst of them lies. */
function line(l, of) {
  const n = l.length; const t0 = l[n - 1].t; let st = 0; let sv = 0; let stt = 0; let stv = 0; for (const p of l) { const t = (p.t - t0) / 1000; st += t; sv += p[of]; stt += t * t; stv += t * p[of]; }
  const d = n * stt - st * st; const v = Math.abs(d) < 1e-9 ? 0 : (n * stv - st * sv) / d; const at = (sv - v * st) / n; let off = 0; for (const p of l) off = Math.max(off, Math.abs(at + v * (p.t - t0) / 1000 - p[of])); return { at, v, off };
}
/** How fast it goes: over the last two seconds where it goes evenly, which is the exactest, otherwise over the last moments. */
function pace(l) {
  const span = (x) => x[x.length - 1].t - x[0].t; const few = (x) => span(x) < 90 || (x.length < 3 && span(x) < 300); if (l.length < 2 || few(l)) return { vx: 0, vy: 0 }; // two looks are enough when they lie well apart
  for (const back of [2000, 700, 250]) { const p = l.filter((x) => l[l.length - 1].t - x.t <= back); if (p.length < 2 || few(p)) continue; const x = line(p, 'x'); const y = line(p, 'y'); if (back === 250 || (x.off < 2 && y.off < 2)) return { vx: x.v, vy: y.v }; }
  return { vx: 0, vy: 0 };
}
/** Which area of this picture is which one of the last: the nearest to where each should be by now, about as large. */
function createTracks() {
  let list = []; let last = 0;
  return (areas, t) => {
    const pairs = []; list = list.filter((k) => t - k.seen < 600);
    areas.forEach((a, i) => { for (const k of list) { const dt = (t - k.seen) / 1000; const d = Math.hypot(k.x + k.vx * dt - a.x, k.y + k.vy * dt - a.y); const size = Math.max(a.w, a.h, k.w, k.h); if (d <= Math.max(10, size * 0.8) + Math.hypot(k.vx, k.vy) * dt * 0.5 && a.size <= k.size * 2.5 && k.size <= a.size * 2.5) pairs.push({ i, k, d }); } });
    const taken = new Set(); const used = new Set(); for (const p of pairs.sort((a, b) => a.d - b.d)) { if (taken.has(p.i) || used.has(p.k)) continue; taken.add(p.i); used.add(p.k); areas[p.i].k = p.k; }
    return areas.map((a) => { let { k } = a; delete a.k; if (!k) { k = { id: ++last, way: [] }; list.push(k); } k.way.push({ t, x: a.x, y: a.y }); while (k.way.length > 200 || t - k.way[0].t > 2000) k.way.shift(); Object.assign(k, a, { seen: t }, pace(k.way)); return { ...a, vx: k.vx, vy: k.vy, id: k.id, known: t - k.way[0].t }; });
  };
}
/**
 * @param {string} o.source  the program
 * @param {number} o.ms  how long it may go on
 * @param {(q: object) => Promise} o.eyes  { after, wait, ask: [{ color, wide, within } | { x, y }] } → { frame, at, saw }, in points of the screen
 * @param {(q: object) => Promise} o.hand  { do, x, y, key, ms, when }
 * @param {(x: number, y: number) => {x: number, y: number}|null} o.toPoint  a place as the AI writes it → a point of the screen
 * @param {(p: {x: number, y: number}) => {x: number, y: number}} o.toSeen  and back
 * @param {number} [o.scale]  how many of the AI's own steps make one point
 * @param {() => Promise<object[]>} [o.moving]  what moves on the whole screen; @param {(o: object) => Promise<object[]>} [o.words]  where some words stand
 * @param {(part?: object) => Promise<string|null>} [o.picture]  how the screen, or that part of it, looks now, as a small picture
 * @param {() => string} [o.over]  why it has to end now, or ''; @param {() => boolean} [o.paused]  is their hand on the mouse?
 * @param {(deed: object) => void} [o.onDeed]  each thing that was done
 */
/** Waits for whatever a program can ask, looking at every picture; null when it did not come in time. In front of the program, in its own first line, so that a fault is told with the line that the AI wrote. */
const UNTIL = 'function until(f, ms) { const t = now(); while (true) { const v = f(); if (v) return v; if (ms !== undefined && now() - t >= ms) return null; next() } } ';
function createPlay({ source, ms = 60000, eyes, hand, toPoint, toSeen, scale = 1, moving = null, words = null, picture = null, voices = () => [], over = () => '', paused = () => false, onDeed = () => {}, now = Date.now, sleep = (n) => new Promise((r) => { setTimeout(r, n); }) }) {
  const began = now(); const until = began + Math.max(200, Math.min(LONGEST, Number(ms) || 60000)); const tracks = new Map(); const deeds = []; const notes = []; const shots = []; const said = []; const held = new Set(); let frame = -1; let down = false; let ended = null; let wake = null; let at = null; let looks = 0; let acts = 0;
  const clock = (t = now()) => Math.round(t - began); const bad = (t) => { throw new Error(t); }; const num = (v, what) => { const n = Number(v); if (v === null || v === undefined || !Number.isFinite(n)) bad(`${what} is ${v === undefined ? 'missing' : textOf(v)}: a number is needed`); return n; };
  let ending = ''; /** It ends here, whatever the program itself makes of errors. */ const quit = (why) => { ending = ending || why; if (p) p.stop(why); throw new Error(why); };
  /** Between two steps of the program: is it to end, and is their own hand on the mouse? Then nothing is pressed, and it goes on when they have let go. */
  const may = async () => { const why = () => ending || over() || (now() >= until ? 'time' : ''); if (why()) quit(why()); if (!paused()) return; await off(); while (paused()) { if (why()) quit(why()); await sleep(40); } if (why()) quit(why()); };
  const off = async () => { down = false; held.clear(); await Promise.resolve(hand({ do: 'off' })).catch(() => null); };
  const box = (b) => { const l = b.length === 1 && Array.isArray(b[0]) ? b[0] : b; if (!l.length || l[0] === undefined || l[0] === null) return undefined; if (l.length !== 4) bad('a part of the screen is given by four numbers: left, top, right, bottom'); const [x0, y0, x1, y1] = l.map((v) => num(v, 'a side of that part')); const p = toPoint(Math.max(0, Math.min(x0, x1)), Math.max(0, Math.min(y0, y1))) || null; const q = toPoint(Math.max(x0, x1), Math.max(y0, y1)); if (!p || !q) bad('that part is not in the picture'); return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y }; };
  const point = (x, y) => { const p = toPoint(num(x, 'x'), num(y, 'y')); if (!p) bad(`${Math.round(x)} ${Math.round(y)} is outside the picture`); return p; };
  const color = (c) => { const v = Array.isArray(c) && c.length === 3 ? c.map((n) => num(n, 'a color')) : colorOf(c); if (!v) bad(`${textOf(c).slice(0, 40)} is no color; use a plain name like "red" or "#rrggbb"`); return { color: v, wide: Array.isArray(c) ? 0 : shadesOf(c) }; };
  const see = async (q) => { const e = await eyes(q); if (!e || e.ok === false) quit(String((e && e.error) || 'the screen cannot be seen')); looks++; return e; };
  const deed = async (what, q) => {
    await may(); parts.clear(); let r; do { r = await hand(q); if (r && r.early) await may(); } while (r && r.early); if (!r || r.ok === false) { const why = String((r && r.error) || 'that did not work'); if (r && r.code === 'elsewhere') quit(why); bad(`${what}: ${why}`); }
    if (q.x != null) at = { x: q.x, y: q.y }; if (q.do !== 'move' || q.ms) { acts++; deeds.push({ at: clock(), what }); if (deeds.length > 60) deeds.splice(0, 20); } onDeed({ ...q, what }); return r;
  };
  /** What was on its way before the program looked for the first time: the eyes have watched the whole screen all along, so its speed is known from the first look on. */
  let movedAt = -1e9; let movedNow = []; const moved = async () => { if (now() - movedAt > 250) { movedAt = now(); movedNow = ((await moving()) || []).map((m) => { const p = toSeen(m); return { x: p.x, y: p.y, w: m.w * scale, h: m.h * scale, vx: m.vx * scale, vy: m.vy * scale }; }); } return movedNow; };
  const seen = async (c, ...b) => {
    const q = { ...color(c), within: box(b) }; const key = JSON.stringify(q); let k = tracks.get(key); await may(); const e = await see({ ask: [q] }); if (!k) { k = { frame: -1, last: [], track: createTracks() }; tracks.set(key, k); if (tracks.size > 60) tracks.delete(tracks.keys().next().value); }
    if (e.frame === k.frame) return k.last.map((a) => ({ ...a }));
    const l = (e.saw[0] || []).map(([x, y, x0, y0, x1, y1, n]) => { const m = toSeen({ x, y }); const p = toSeen({ x: x0, y: y0 }); const z = toSeen({ x: x1, y: y1 }); return { x: m.x, y: m.y, w: z.x - p.x, h: z.y - p.y, left: p.x, top: p.y, right: z.x, bottom: z.y, size: n * scale * scale, color: Array.isArray(c) ? [...c] : String(c) }; });
    k.frame = e.frame; k.last = k.track(l, e.at).map((a) => ({ ...a, t: clock(e.at) })); const young = moving ? k.last.filter((a) => a.known < 900) : []; if (young.length) { const l2 = await moved(); for (const a of young) { const m = l2.find((x) => Math.abs(x.x - a.x) <= Math.max(4 * scale, a.w * 0.6) && Math.abs(x.y - a.y) <= Math.max(4 * scale, a.h * 0.6) && x.w < a.w * 2.5 + 8 * scale && a.w < x.w * 2.5 + 8 * scale); if (m) { a.vx = m.vx; a.vy = m.vy; } } } for (const a of k.last) delete a.known; return k.last.map((a) => ({ ...a }));
  };
  /** Where it will be so many ms from now, by its place in the last picture, the time since then and its speed. */
  const ahead = (a, in1 = 0) => { if (!a || typeof a !== 'object') bad('ahead needs a thing, as areas or moves give it'); const s = (clock() - num(a.t, 'its time') + num(in1, 'ms')) / 1000; return { x: a.x + (a.vx || 0) * s, y: a.y + (a.vy || 0) * s }; };
  /** How long until its middle is at this x, or this y, or as near to the point as it comes. null: it does not go there. */
  const msTo = (a, x, y) => { if (!a || typeof a !== 'object') bad('msTo needs a thing, as areas or moves give it'); const p = ahead(a); const v = Math.hypot(a.vx, a.vy); if (v < 0.5) return null; const nx = x === null || x === undefined; const ny = y === null || y === undefined; if (nx && ny) bad('msTo needs an x or a y'); const s = ny ? (Math.abs(a.vx) < 0.5 ? null : (num(x, 'x') - p.x) / a.vx) : nx ? (Math.abs(a.vy) < 0.5 ? null : (num(y, 'y') - p.y) / a.vy) : ((num(x, 'x') - p.x) * a.vx + (num(y, 'y') - p.y) * a.vy) / (v * v); return s === null || s < 0 ? null : Math.round(s * 1000); };
  const plain = (k) => { const s = String(k === undefined ? '' : k).trim().toLowerCase(); if (!s || PLAIN.test(s)) bad(`a program presses only plain keys, like "space", "left" or a letter, not ${textOf(k)}`); return s; };
  const wait = async (n) => { const end = now() + Math.max(0, Math.min(LONGEST, num(n, 'ms'))); for (;;) { await may(); const left = end - now(); if (left <= 0) return clock(); if (left > 60) await sleep(Math.min(200, left - 40)); else await see({ after: Number.MAX_SAFE_INTEGER, wait: left }); } }; // the last bit is waited for where the clock is exact
  // A program that looks for an edge asks for hundreds of points one after the other, and each question goes to the helper and back. So from the fourth one in a row on, a whole piece of the picture round the point is fetched, and the next points come out of it. `old`: the pieces after the first may come out of the same picture as that one, which on Windows is taken only when it is asked for.
  const SIDE = 64; const parts = new Map(); let partsAt = -1e9; let askedAt1 = -1e9; let asked1 = 0; let pieces = true;
  const part = async (x, y, w, h, old) => { if (!pieces) return null; const e = await see({ ask: [{ part: { x, y, w, h } }], ...(old ? { old } : {}) }); const t = e.saw[0]; if (t === undefined || Array.isArray(t)) { pieces = false; return null; } return t && t.rgb ? { ...t, b: Buffer.from(t.rgb, 'base64') } : null; };
  const inPart = (t, px, py) => { const i = ((Math.floor(py) - t.y) * t.w + (Math.floor(px) - t.x)) * 3; return [t.b[i], t.b[i + 1], t.b[i + 2]]; };
  const rgb = async (x, y) => {
    const p = point(x, y); await may(); if (now() - askedAt1 > 25) asked1 = 0; if (now() - partsAt > 25) parts.clear(); const tx = Math.floor(p.x / SIDE) * SIDE; const ty = Math.floor(p.y / SIDE) * SIDE; const key = `${tx},${ty}`;
    if (!parts.has(key) && pieces && ++asked1 > 3) { const first = !parts.size; const t1 = await part(tx, ty, SIDE, SIDE, first ? 0 : 30); if (first) partsAt = now(); parts.set(key, t1); }
    const t = parts.get(key); const v = t ? inPart(t, p.x, p.y) : (await see({ ask: [p] })).saw[0]; askedAt1 = now(); return v;
  };
  /** The colors along a line, one after the other: where the ground ends, how long a bar is. What is thinner than two points between two others is only the soft edge between them. */
  const along = async (x0, y0, x1, y1) => {
    const a = point(Math.min(x0, x1), Math.min(y0, y1)); const z = point(Math.max(x0, x1), Math.max(y0, y1)); await may(); const flat = y0 === y1; const n = Math.max(1, Math.floor(flat ? z.x - a.x : z.y - a.y) + 1); const t = await part(a.x, a.y, flat ? n : 1, flat ? 1 : n); const runs = [];
    for (let i = 0; i < n; i++) { const px = flat ? a.x + i : a.x; const py = flat ? a.y : a.y + i; const c = t ? inPart(t, px, py) : (i % 4 && !t ? null : (await see({ ask: [{ x: px, y: py }] })).saw[0]); const name = c ? nameOfColor(c) : t ? 'hidden' : runs.length ? runs[runs.length - 1].color : 'hidden'; const r = runs[runs.length - 1]; if (r && r.color === name) r.n++; else runs.push({ color: name, i, n: 1 }); }
    const l = []; for (const r of runs) { const b = l[l.length - 1]; if (b && (r.n < 2 || b.color === r.color)) b.n = r.i + r.n - b.i; else if (b && b.n < 2) Object.assign(b, { color: r.color, n: r.i + r.n - b.i }); else l.push({ ...r }); }
    return l.map((r) => { const p = toSeen(flat ? { x: a.x + r.i, y: a.y } : { x: a.x, y: a.y + r.i }); const q = toSeen(flat ? { x: a.x + r.i + r.n, y: a.y } : { x: a.x, y: a.y + r.i + r.n }); return flat ? { color: r.color, left: p.x, right: q.x, w: q.x - p.x } : { color: r.color, top: p.y, bottom: q.y, h: q.y - p.y }; });
  };
  const gives = {
    row: (y, x0, x1) => along(num(x0, 'the left end'), num(y, 'y'), num(x1, 'the right end'), num(y, 'y')), column: (x, y0, y1) => along(num(x, 'x'), num(y0, 'the upper end'), num(x, 'x'), num(y1, 'the lower end')),
    now: () => clock(), wait: (n) => { parts.clear(); return wait(n); }, next: async () => { parts.clear(); await may(); const e = await see({ after: frame, wait: 60 }); frame = e.frame; return clock(); },
    areas: seen, area: async (...a) => (await seen(...a))[0] || null,
    color: async (x, y) => { const c = await rgb(x, y); return c ? nameOfColor(c) : 'hidden'; }, rgb,
    is: async (x, y, c) => { const v = await rgb(x, y); const w = color(c); if (!v) return false; const plainly = nameOfColor(v).replace(/^(?:light|dark) /, ''); return Math.abs(v[0] - w.color[0]) + Math.abs(v[1] - w.color[1]) + Math.abs(v[2] - w.color[2]) <= 90 || (typeof c === 'string' && plainly === c.trim().toLowerCase()); },
    moves: async (...b) => { const part = box(b); await may(); if (!moving) return []; const l = ((await moving()) || []).filter((m) => !part || (m.x >= part.x && m.x <= part.x + part.w && m.y >= part.y && m.y <= part.y + part.h)); const t = clock(); return l.map((m) => { const p = toSeen(m); return { x: p.x, y: p.y, w: m.w * scale, h: m.h * scale, left: p.x - m.w * scale / 2, top: p.y - m.h * scale / 2, right: p.x + m.w * scale / 2, bottom: p.y + m.h * scale / 2, size: m.w * m.h * scale * scale, vx: m.vx * scale, vy: m.vy * scale, color: nameOfColor(m.color), t }; }); },
    heard: (since = 0) => voices().filter((v) => v.at - began >= Number(since)).map((v) => v.text).join(' ').toLowerCase(),
    words: async (t, ...b) => { await may(); if (!words) return null; const l = (await words({ words: String(t), region: box(b) })) || []; const at = l.map((w) => { const p = toSeen({ x: w.x + w.w / 2, y: w.y + w.h / 2 }); return { x: p.x, y: p.y, w: w.w * scale, h: w.h * scale }; }); return at.length ? { ...at[0], all: at } : null; }, // null, so that `if (words(…))` means what it says
    ahead, msTo,
    click: async (x, y) => { const p = point(x, y); down = false; await deed(`click ${Math.round(x)} ${Math.round(y)}`, { do: 'click', ...p }); return clock(); },
    down: async (x, y) => { const p = x === undefined && at ? at : point(x, y); await deed(`button down at ${x === undefined ? 'the same place' : `${Math.round(x)} ${Math.round(y)}`}`, { do: 'down', ...p }); down = true; return clock(); },
    move: async (x, y, n) => { const p = point(x, y); await deed(`move to ${Math.round(x)} ${Math.round(y)}`, { do: 'move', ...p, ...(n ? { ms: num(n, 'ms') } : {}) }); return clock(); },
    up: async (x, y) => { const p = x === undefined ? at : point(x, y); if (!p) return clock(); if (down) await deed('button up', { do: 'up', ...p }); down = false; return clock(); },
    press: async (k, n) => { const key = plain(k); await deed(`press ${key}${n ? ` for ${Math.round(n)} ms` : ''}`, { do: 'keydown', key }); held.add(key); try { await wait(n ? Math.max(12, num(n, 'ms')) : 24); } finally { held.delete(key); await hand({ do: 'keyup', key }); } return clock(); },
    hold: async (k) => { const key = plain(k); if (held.has(key)) return clock(); await deed(`hold ${key}`, { do: 'keydown', key }); held.add(key); return clock(); },
    release: async (k) => { for (const key of k === undefined ? [...held] : [plain(k)]) { if (!held.has(key)) continue; held.delete(key); await deed(`release ${key}`, { do: 'keyup', key }); } return clock(); },
    // It does not wait for the picture: what goes by does not wait either.
    picture: (what, ...b) => { const part = box(b); const t = clock(); const last = shots[shots.length - 1]; if (!picture || (last && t - last.at < 60)) return t; const x = { at: t, what: textOf(what === undefined ? '' : what).slice(0, 80), data: null }; shots.push(x); if (shots.length > 8) shots.splice(2, 1); x.got = Promise.resolve(picture(part)).then((d) => { x.data = d || null; }, () => {}); return t; },
    note: (...t) => { notes.push(`${(clock() / 1000).toFixed(1)} s: ${t.map(textOf).join(' ').slice(0, 200)}`); if (notes.length > 24) notes.splice(4, 1); }, tell: (...t) => { said.push(t.map(textOf).join(' ').slice(0, 300)); if (wake) wake(); },
  };
  let p = null; const start = () => { p = program(`${/\b(?:function|let|const|var)\s+until\b/.test(source) ? '' : UNTIL}${source}`, { gives, rest: () => sleep(0) }); return p.run(); };
  const run = Promise.resolve().then(start).then((v) => ({ ok: true, why: v === undefined ? 'it was through' : `it gave back ${textOf(v).slice(0, 400)}` }), (e) => (ending ? { ok: ending === 'time', why: ending === 'time' ? 'its time was over' : ending } : { ok: false, wrong: true, why: String((e && e.message) || e).slice(0, 300) })).then(async (e) => { await off(); ended = { ...e, ms: clock() }; if (wake) wake(); return ended; });
  return {
    run, get ended() { return ended; }, stop: (why = 'it was stopped') => { if (!ended) { ending = ending || why; if (p) p.stop(why); } return run; }, change: async (t) => { if (ended || !p) return { ok: false, why: 'it does not run any more' }; try { await p.change(t); return { ok: true }; } catch (e) { return { ok: false, why: String((e && e.message) || e) }; } },
    /** It lasts until the program is over or has something to say, at most so long. */
    news: (n) => { if (ended || said.length) return Promise.resolve(); return new Promise((r) => { const t = setTimeout(r, n); wake = () => { clearTimeout(t); wake = null; r(); }; }); },
    /** What there is to say of it, once. */
    report() {
      const l = deeds.splice(0); const s = said.splice(0); const n = notes.splice(0); const did = l.length ? ` Done by it since you heard last: ${l.length > 14 ? `${l.length} things, the last ones ` : ''}${l.slice(-14).map((d) => `${(d.at / 1000).toFixed(1)} s ${d.what}`).join('; ')}.` : acts ? '' : ' It has not pressed anything.';
      return `${ended ? `Your program ended after ${(ended.ms / 1000).toFixed(1)} s: ${ended.why}.` : `Your program goes on, ${(clock() / 1000).toFixed(1)} s so far.`}${s.length ? ` It says: ${s.join(' | ')}.` : ''}${n.length ? ` Its notes: ${n.join(' | ')}.` : ''}${did}`;
    },
    /** The pictures that it took, once, each with what the program wrote to it. */
    async pictures() { const l = shots.splice(0); await Promise.race([Promise.all(l.map((x) => x.got)), sleep(400)]); return l.filter((x) => x.data).map((x) => ({ at: x.at, what: x.what, data: x.data })); }, get shots() { return shots.length; },
    /** Nothing in its hand: no button, no key. Only then another one takes over. */
    get free() { return !down && !held.size; }, get looks() { return looks; }, get speaks() { return said.length > 0; },
  };
}
/** Told once, where things go by the moment. */
const HOW_PLAYS = `(For a stretch in which things move, come up or go by too quickly for one line after the other, you may write a small program. The hands run it by themselves on every new picture, up to 60 a second, while you think on. It is plain JavaScript without class, import and regular expressions, between these two lines, and ends by itself after the time you give it:
program 60 s
// whatever comes from the left is clicked in the moment when it is at x 900
while (true) {
  const a = until(() => moves(100, 200, 850, 600).find((m) => m.vx > 5), 30000)
  if (!a) return "nothing came"
  wait(msTo(a, 900))
  click(900, a.y)
  if (!until(() => is(950, 40, "green"), 1500)) tell("clicked the " + a.color + " one, but the lamp stayed dark")
}
end program
What it can call, with the same coordinates that you write: next() waits for the next picture. areas(color, left, top, right, bottom) gives the areas of that color in that part (the whole screen without the four numbers), the largest first, each with x and y of its middle, w, h, left, top, right, bottom, size, vx and vy (how far it goes in a second, measured from picture to picture; 0: it stands, or it has only just come) id (the same thing keeps its number) and color (the one you asked for); area(…) gives only the largest, or null. moves(left, top, right, bottom) gives in the same way what moves there by itself, whatever its color is (.color): the surest way to find what goes by. until(() => …, ms) looks at every picture until that is so and gives it back, or null when the time is over. ahead(thing, ms) says where it will be so many ms from now, msTo(thing, x, y) how many ms it takes until it is there (null for the x or y that does not matter). is(x, y, color) and color(x, y): what stands at that one point now, right for a lamp or a filled button; a ring, a thin mark or letters are missed by one point: ask area(color, …) in the part around them. row(y, left, right) and column(x, top, bottom): all colors along that line at one look, as [{color, left, right, w}] or [{color, top, bottom, h}]: where the ground ends, how wide a gap is, how full a bar; quicker and surer than point by point. words("Ready", left, top, right, bottom): where these words stand (x and y of the first place, all of them in .all), or null (slow, a tenth of a second). heard(since): what was said aloud since that moment of now(), in small letters, "" when nothing was, about half a second behind the voice. What is spoken does not stand on the screen: words does not find it, only heard does. So where somebody may tell you something while you work, let the program listen for it (if (heard(t).includes("stop")) …), wait for the rest of it and choose by it without you, above all before a step that cannot be taken back. click(x, y), down(x, y), move(x, y, ms), up(): the mouse, also with the button held along a way. press(key, ms), hold(key), release(key): plain keys. wait(ms), now(). note(text) keeps something that you read afterwards. tell(text) calls you at once while it goes on. return text ends it and says what came of it.
You hear of it when it ends, fails or calls you, when somebody speaks, and now and then in between; it goes on while you think. program goes on: nothing to change. program goal = "left": this value of it is another one from now on. program stop: it ends. Anything else that you do with the mouse ends it, too. A new program takes over as soon as the one before has nothing in its hand, no button and no key, at the latest after 12 s; program back 60 s: the one before the last takes over again; program again 60 s: the last one from its beginning. While a program does its work right, let it, even when you could write it more finely: a new one has never been tried, and what it gets wrong costs more than what it does better. Write another only when the one that runs failed more than once for the same reason, change only what that needs, and do it between two rounds rather than in the middle. If it then does worse, go back at once. Call yourself with tell only for what needs your judgement.
Where it only begins when you press a button or a key, nothing is lost before that: write the program first, and let it press that button itself, so that it already watches when the first thing comes. Without a program made ready the first things are over before you have written one. What you do not know yet it can find out by itself: let it look for what moves, what lights up and what the words say, and choose by that. What you have to tell apart by its looks and have not seen yet: let the program take a picture in each such moment, picture("when the lamp came on", left, top, right, bottom), and note the colors there; you get the pictures with the next news, eight at most, and then write into the program by what color, shape or place it knows each of them. A program that knows it by such a sign is there within a few hundredths of a second, a look of an AI needs half a second and more. Once it runs, the first one has to be there soon: a short program that does the next thing right is worth more than a complete one that comes too late, and while it runs you have the time to write a better one. Write what comes next into it, not only what is there now: act where a thing will be, not where it was. What goes evenly is caught most surely by whoever is there before it: get ready on its way, let it come, and act in the moment when it is there, instead of running after it. If you do not know yet what a key or a drag does, or how far, let a first short program try it, look, and return the numbers. What you steer or carry comes after the mouse with a delay: keep the button down and let it look (until) whether it has arrived before the next step, instead of waiting for a guessed time. Let it check on the screen that each step worked (the thing is where it belongs, the count on the page went up) before the next one: a program that only says it did a thing has not seen it. When a step did not work, let it try again by itself, a little differently, and go on with whatever comes next, and only tell you meanwhile. Give each try an end of its own after a few seconds: whoever holds on to a thing that is lost misses the ones behind it. The program ends (return) only when all is done, for while you write a new one nobody plays.)`;
/** What it is told of the program that it kept from a job like this one. */
const playedBefore = (p) => `(You have done a job like this one before, and from it you kept this program of your own${p.note ? `, with this note: ${JSON.stringify(p.note)}` : ''}. The line "program again 600 s" runs it as it stands, at once, without writing it out; "program name = value" changes a value of it while it runs. Compare its places with the picture first: where they are the same, begin with it as soon as it can be of use, and let it do its work. Only when the note names something that went wrong, and why, and nothing is running yet that would not wait for you: put that one thing right first and begin with the program written out anew, else the same goes wrong again. Where the places are not the same, write a new one after its pattern.\nprogram\n${p.source}\nend program)`;
/** What is wrong with the way it is written, or '': found before the one that runs is ended for it. */
const amiss = (source) => { try { program(`${/\b(?:function|let|const|var)\s+until\b/.test(source) ? '' : UNTIL}${source}`, { gives: {} }); return ''; } catch (e) { return String((e && e.message) || e).slice(0, 300); } };
module.exports = { amiss, playedBefore, HOW_PLAYS, createPlay, createTracks, pace, LONGEST };
