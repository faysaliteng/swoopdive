'use strict';
/**
 * The plans of the user, carried out in time and never twice.
 *   before   twenty seconds ahead the bar says what is about to begin, with "Cancel" and "Later"
 *   once     that a run begins is on the disk before it begins. After a crash in the middle nobody knows whether the message went out: it is said, and nothing is repeated by itself
 *   late     this computer was off, asleep or locked: up to ten minutes later it is done all the same. After that it is not done but asked, however many times were missed
 *   in turn  while another job is running, or the user is asked by the emergency mode, a plan waits up to half an hour, and the bar says so
 *   a yes    who gets which words was agreed to when it was planned; planned.js holds every step to that. What was never agreed to is asked, not sent
 */
const { createBook } = require('./plan-book');
const NOTICE = 20000; const LEAST = 10000; const GRACE = 600000; const HOLD = 1800000; const SNOOZE = 600000; const TICK = 20000; const RING = 45000; const RUNS = 20;
const line = (t, n) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, n);

/**
 * @param {object} o { core, keep: { read, write }, emit, run({ task, planned }) → { ok, error, done }, busy() → does something else work, ask or call now?, calls() → is the user in a call?, hands() → the hands that need no AI,
 *   speak({ text, lang, call }), asksFirst(), zone(), locale(), days(), awake(on), publicOf, namesPublic, saysAI, asksBack(text) → does it end with a question?, now?, sleep?, timer? }
 */
/** How a planned job came out, for the raw log. */
const HOWS = { failed: 'was not done', missed: 'was missed', asks: 'waits for the yes of the user', unclear: 'may or may not have been done', stopped: 'was stopped', cancelled: 'was cancelled for this time', asked: 'has a question', handover: 'was left to the user' };
const DONE = { add: 'was written down', change: 'was changed', set: 'was changed', later: 'was put off', clear: 'All planned jobs were deleted', yes: 'was agreed to', pause: 'was paused', go: 'goes on', now: 'was started by hand', skip: 'was left out once', delete: 'was deleted', back: 'was put back' };
function createSchedule(o) {
  /** For the raw log. The words of a plan and what the AI said of it are not among it when no history is kept. */
  const log = (said, t, more = {}, whole = false) => { const words = !o.words || o.words(); const { why, ...rest } = more; try { if (o.log) o.log({ text: whole ? said : `${t && words ? `“${P.inShort(t)}”` : 'A planned job'} ${said}`, ...rest, ...(why && words ? { why } : {}) }); } catch (_) {} };
  const did = (op, t, all = false) => { if (op === 'clear' || all) log(op === 'clear' ? DONE.clear : `All planned jobs: ${op}`, null, {}, true); else if (Object.hasOwn(DONE, op)) log(DONE[op], t); };
  const { core, emit } = o; const now = o.now || Date.now; const sleep = o.sleep || ((ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); })); const timer = o.timer || { set: (f, ms) => { const t = setTimeout(f, ms); if (t.unref) t.unref(); return t; }, clear: clearTimeout };
  const P = core.plans; const S = core.schedule; const zone = o.zone || (() => new Intl.DateTimeFormat().resolvedOptions().timeZone); const locale = o.locale || (() => 'en');
  const book = createBook({ core, keep: o.keep, now, zone, locale, asksFirst: o.asksFirst, publicOf: o.publicOf, saysAI: o.saysAI, days: o.days, soon: () => soon() });
  let cur = null; let ticked = 0; let clock = null; let locked = false; let closed = false; let inCall = false; let shown = ''; let cut = 0; const held = new Map(); const seen = new WeakMap(); let awake = false;
  const say = (at) => S.say(at, { locale: S.localeOf('en', locale()), zone: zone(), short: true }); const hour = (at) => new Intl.DateTimeFormat(S.localeOf('en', locale()), { hour: 'numeric', minute: '2-digit', timeZone: zone() }).format(new Date(at));
  const due = (t) => { const k = `${t.last} ${zone()}`; const s = seen.get(t); if (s && s.k === k && s.rule === t.rule) return s.x; const x = book.next(t); seen.set(t, { k, rule: t.rule, x }); return x; };
  const over = (t) => { if (!due(t) && !t.later && t.state === 'on') t.state = 'over'; }; const often = (t) => t.rule.kind === 'minutes'; const noted = (t, how, at, said = '') => { t.runs.unshift({ at, began: now(), how, said: line(said, 300) }); t.runs.length = Math.min(t.runs.length, RUNS); const ok = how === 'done'; log(ok ? 'was done' : HOWS[how] || how, t, { ok, ...(said ? { why: line(said, 200) } : {}) }); };

  /** What the bar shows of it now: what is about to begin, then what asks something, then what waits for its turn. */
  function show() {
    const one = (t) => ({ n: t.n, title: P.inShort(t), line: P.deedIn(t, 200), lang: t.lang }); if (inCall && cur) return { type: 'speaks', ...one(cur.t), text: `${P.inShort(cur.t)}: I say your words when somebody answers.` }; if (cur && cur.phase === 'notice') return { type: 'notice', ...one(cur.t), at: cur.at, until: cur.until, in: Math.max(0, cur.until - now()) };
    const c = book.list().filter((t) => t.card).sort((a, b) => (b.card.kind === 'remind') - (a.card.kind === 'remind') || a.card.at - b.card.at)[0]; const more = book.list().filter((t) => t.card).length - 1;
    if (c) return { type: c.card.kind, ...one(c), at: c.card.at, when: say(c.card.at), text: textOf(c), again: c.kind !== 'remind', more }; const w = [...held.keys()].map((n) => book.get(n)).find(Boolean); return w ? { type: 'waits', ...one(w), at: held.get(w.n).at, text: held.get(w.n).why } : null;
  }
  const textOf = (t) => ({ remind: () => (t.card.late ? `${say(t.card.at)}: ${t.words}` : t.words), missed: () => `${P.inShort(t)}: not done ${t.card.count > 1 ? `${t.card.count} times, last ` : ''}${say(t.card.at)}, because ${t.card.why}. Shall I do it now?`, asks: () => `${P.inShort(t)}: it is time for this, and you have not said yes to it. Shall I do it now?`, unclear: () => `${P.inShort(t)}: this was begun ${say(t.card.at)} and broken off, so it may have been done or not. Please look. I do not repeat it by myself.`, failed: () => `${P.inShort(t)}: ${t.card.why}` }[t.card.kind]());
  /** To the windows, when something is different. `aloud`: what the voice says, if it talks at all. */
  function tell(aloud = null) { const s = show(); const k = JSON.stringify(s && { ...s, in: 0 }); if (k !== shown || aloud) { shown = k; emit({ at: now(), kind: 'schedule', show: s, ...(aloud ? { text: aloud.text, lang: aloud.lang } : {}) }); } }
  const changed = () => { emit({ at: now(), kind: 'schedule', show: show(), changed: true }); }; const card = (t, kind, at, more = {}) => { t.card = { kind, at, ...more }; };
  /** On the disk, or it is not begun. */
  const safe = () => { try { book.save(); return ''; } catch (e) { return String((e && e.message) || e).slice(0, 120); } };

  function remind(t, x, late) { t.last = x.key; delete t.later; card(t, 'remind', x.at, late ? { late: true } : {}); noted(t, 'done', x.at); over(t); safe(); tell({ text: textOf(t), lang: t.lang }); }
  /** Its time has gone by. Something that comes every few minutes is only left out; of everything else the user hears, once for all the times. */
  function missed(t, x, count, why) {
    t.last = x.key; delete t.later; held.delete(t.n); if (often(t)) { over(t); safe(); return; } if (t.kind === 'remind') { remind(t, x, true); return; }
    noted(t, 'missed', x.at, why); card(t, 'missed', x.at, { why, count }); over(t); safe(); tell({ text: textOf(t), lang: 'en' });
  }
  /** Which one is due, and which one is too late. */
  function look() {
    const T = now(); const gap = !ticked ? 'this computer was off or SwoopDive was closed' : T - ticked > 90000 ? 'this computer was asleep' : ''; const want = [];
    for (const t of [...book.list()]) {
      if (cur && cur.t === t) continue;
      // The clock was wrong when it was thought to be missed.
      if (t.state === 'over' && t.card && t.card.kind === 'missed' && t.card.at > T + 60000) { t.state = 'on'; t.last = book.wallKey(t, T); delete t.card; t.runs.shift(); safe(); }
      if (t.now) { want.push({ t, key: '', at: t.now, asked: true }); continue; } if (t.state !== 'on') continue;
      // The clock was wrong for a while, or was set back by days: what was done counts, and what was only thought to be missed does not.
      if (t.last > book.wallKey(t, T + 26 * 3600000)) { t.last = book.wallKey(t, T); if (t.card && t.card.at > T) delete t.card; safe(); }
      const room = held.has(t.n) ? HOLD : GRACE; if (t.later) { if (T - t.later > room) { missed(t, { key: t.last, at: t.later }, 1, why(t, gap)); continue; } const y = due(t); if (y && y.at <= T) delete t.later; else { if (t.later - (t.kind === 'remind' ? 0 : NOTICE) <= T) want.push({ t, key: t.last, at: t.later }); continue; } }
      let x = due(t); let n = 0; let was = null; while (x && T - x.at > room) { was = x; if (++n > 60) t.last = [x.key, book.wallKey(t, T - GRACE)].sort().pop(); else t.last = x.key; x = due(t); }
      if (was && !(x && x.at <= T && t.kind !== 'remind')) { missed(t, was, n, why(t, gap)); continue; } if (was) safe(); if (x && x.at - (t.kind === 'remind' ? 0 : NOTICE) <= T) want.push({ t, key: x.key, at: x.at });
    }
    return want.sort((a, b) => a.at - b.at || a.t.n - b.t.n);
  }
  const why = (t, gap) => (held.has(t.n) ? held.get(t.n).late : gap || (locked ? 'the screen was locked' : 'this computer was busy'));
  const inTheWay = (t) => (locked ? { why: 'It waits until the screen is unlocked.', late: 'the screen was locked' } : cur ? { why: 'It waits for its turn: another plan is being carried out.', late: 'another plan was being carried out' } : o.busy() ? { why: 'It waits for its turn: another job is still going on.', late: 'another job was going on' } : t.kind === 'call' && o.calls && o.calls() ? { why: 'It waits until your call is over.', late: 'you were in a call' } : null);

  function tick() {
    if (closed) return; timer.clear(clock); const T = now(); let next = TICK;
    try {
      // The twenty seconds are over. What has come between them and the work meanwhile counts: another job, a call of the user, a yes that does not hold any more, a computer that fell asleep.
      moved(); if (cur && cur.phase === 'notice' && T >= cur.until) { const c = cur; cur = null; if (!inTheWay(c.t) && !book.waits(c.t) && T - c.until <= GRACE) begin(c); }
      for (const w of look()) {
        if (w.t.kind === 'remind') { if (w.asked) { delete w.t.now; w.key = w.t.last; } remind(w.t, w, T - w.at > 60000 && !w.asked); continue; }
        if (!w.asked && book.waits(w.t)) { if (T < w.at) continue; w.t.last = w.key; delete w.t.later; held.delete(w.t.n); noted(w.t, 'asks', w.at, 'You had not said yes to it.'); card(w.t, 'asks', w.at); over(w.t); safe(); tell({ text: textOf(w.t), lang: 'en' }); continue; }
        const b = inTheWay(w.t); if (b) { if (T >= w.at && !(cur && cur.phase === 'notice' && cur.t === w.t)) { const h = held.get(w.t.n); if (!h) { held.set(w.t.n, { at: w.at, ...b }); tell({ text: `${P.inShort(w.t)}: ${b.why}`, lang: 'en' }); } else if (h.why !== b.why) held.set(w.t.n, { at: w.at, ...b }); } next = Math.min(next, 2000); continue; }
        held.delete(w.t.n); cur = { ...w, phase: 'notice', until: w.asked ? T : Math.max(w.at, T + LEAST) }; if (w.asked) begin(cur); else tell({ text: `${P.inShort(w.t)}: this begins in a moment.`, lang: 'en' });
      }
      for (const n of [...held.keys()]) { const t = book.get(n); if (!t || t.state !== 'on') held.delete(n); } if (book.tidy()) changed();
    } catch (e) { emit({ at: T, kind: 'schedule', show: null, failed: line((e && e.message) || e, 200) }); }
    ticked = T; if (cur && cur.phase === 'notice') next = Math.min(next, Math.max(50, cur.until - T)); let soon1 = Infinity; try { for (const t of book.list()) { if (t.state !== 'on') continue; const x = t.later ? { at: t.later } : due(t); if (x) { const at = x.at - (t.kind === 'remind' ? 0 : NOTICE); soon1 = Math.min(soon1, x.at); if (at > T) next = Math.min(next, at - T); } } } catch (_) {} // whatever is wrong with one of them, the clock goes on
    const stay = !!cur || held.size > 0 || soon1 - T < 180000; if (stay !== awake && o.awake) { awake = stay; o.awake(stay); } tell(); clock = timer.set(tick, Math.max(50, next));
  }
  const soon = () => { timer.clear(clock); clock = timer.set(tick, 50); };
  /** This computer stands in another time zone now: the plans go by its clock, and the user hears that once. */
  function moved() { const st = book.st(); const z = zone(); if (st.zone === z) return; const was = st.zone; st.zone = z; const n = book.list().filter((t) => t.state === 'on' && !t.rule.zone && t.rule.kind !== 'moment'); if (!book.list().length) return; safe(); if (was && n.length) { const x = n.map((t) => ({ t, x: due(t) })).filter((y) => y.x).sort((a, b) => a.x.at - b.x.at)[0]; emit({ at: now(), kind: 'schedule', show: show(), moved: true, text: `The clock of this computer goes by ${S.city(z)} now, no longer by ${S.city(was)}. Your plans go by the new clock.${x ? ` The next one: ${P.inShort(x.t)}, ${say(x.x.at)}.` : ''}`, lang: 'en' }); } }

  /** Carried out now. First it is written down that it begins. */
  function begin(c) {
    const t = c.t; const was = { last: t.last, later: t.later, now: t.now }; if (!c.asked) t.last = c.key;
    // A message for one time goes out once: when it is sent by hand before that, its time is used up by it.
    const rest = P.SENDS.has(t.kind) && book.single(t) ? due(t) : null; if (rest) { c.back = t.last; t.last = rest.key; } delete t.later; delete t.now; if (c.asked) delete t.card; t.open = { key: c.key, at: c.at, begun: now() }; const bad = safe();
    if (bad) { Object.assign(t, was); delete t.open; delete t.now; t.last = c.asked ? was.last : c.key; delete t.later; card(t, 'failed', c.at, { why: `not done, because it could not be written down on this computer that it begins (${bad})` }); cur = null; tell({ text: textOf(t), lang: 'en' }); return; }
    cur = { ...c, phase: 'run' }; log('begins', t); tell(); work(t, c).catch((e) => ({ how: 'unclear', said: line((e && e.message) || e, 200) })).then((r) => ended(t, c, r));
  }
  function ended(t, c, r) {
    if (closed) return; cur = null; delete t.open; if (c.back !== undefined && ['failed', 'stopped', 'asks'].includes(r.how)) { const used = t.last; t.last = c.back; const x = due(t); if (!x || x.at < now() + NOTICE) t.last = used; } noted(t, r.how, c.at, r.said); if (r.how === 'failed') card(t, 'failed', c.at, { why: r.said || 'it did not work' }); else if (r.how === 'unclear') card(t, 'unclear', c.at); over(t); const bad = safe();
    emit({ at: now(), kind: 'schedule', show: show(), changed: true, n: t.n, how: r.how, ...(r.told ? {} : r.said ? { text: t.card ? textOf(t) : `${P.inShort(t)}: ${r.said}`, lang: 'en' } : {}), ...(bad ? { failed: bad } : {}) }); shown = JSON.stringify(show()); soon();
  }
  /** The work itself: an AI does it, and planned.js looks at every step. */
  async function work(t, c) {
    const deed = { kind: t.kind, to: t.to, by: t.by, address: t.address, subject: t.subject, words: t.words, do: t.do }; const person = { name: t.to[0] || '', also: t.address ? [t.address] : [], number: /@/.test(t.address || '') ? '' : t.address }; const phone = t.kind === 'call' && person.number && (!t.by || /^(?:tele)?(?:phone|fon|telefon\w*|téléphone|teléfono|facetime|call)$/i.test(t.by)) && o.hands;
    if (phone) { const me = ++cut; const gone = () => closed || me !== cut; const r = await o.hands().call({ app: 'phone' }, person, { gone }); if (gone()) return { how: 'stopped', said: 'You stopped it.' }; if (!r.ok) return { how: 'failed', said: r.why }; return t.words ? speak({ app: 'phone' }, person, t) : { how: 'done', said: `${t.to[0]} is being called.` }; }
    const guard = core.planned.createPlanned({ deed, barred: o.namesPublic || null }); const theirs = t.kind === 'do' && o.own ? o.own(t) : null; /* a job of the user that needs no AI (own-host.js) */ const r = await (theirs ? theirs.run : o.run)({ task: core.planned.taskOf(deed, { at: c.asked ? '' : say(c.at) }), planned: { check: guard.check, title: `${P.inShort(t)} (planned${c.asked ? '' : ` for ${hour(c.at)}`})`, sends: P.SENDS.has(t.kind), n: t.n } });
    if (!r.ok) return { how: 'failed', said: r.error || 'no AI is ready' }; const p = await r.done; const said = p.message || ''; const asks = p.status === 'done' && o.asksBack && o.asksBack(said);
    if (t.kind === 'do') return { how: p.status === 'done' ? (asks ? 'asks' : 'done') : p.status === 'stopped' ? 'stopped' : 'failed', said, told: true };
    if (t.kind === 'call') { if (!guard.called()) return { how: p.status === 'stopped' ? 'stopped' : asks ? 'asks' : 'failed', said: said || 'no call was started', told: true }; if (p.status === 'stopped') return { how: 'stopped', said, told: true }; return t.words ? speak(guard.where(), person, t) : { how: 'done', said, told: true }; }
    if (guard.all() && p.status === 'done') return { how: 'done', said, told: true }; if (guard.sent()) return { how: 'unclear', said }; return { how: p.status === 'stopped' ? 'stopped' : asks ? 'asks' : 'failed', said: said || 'nothing was sent', told: true };
  }
  /** The words are said into the call as soon as somebody has taken it, twice, since the first word is often not heard. Then it hangs up. */
  async function speak(place, person, t) {
    const me = ++cut; const gone = () => closed || me !== cut; const hands = o.hands && o.hands(); if (!hands || !o.speak) return { how: 'failed', said: 'nothing here can speak in a call' }; const t0 = now(); let seen1 = false; let blank = 0; let blind = false; inCall = true; tell();
    try {
      for (;;) {
        await sleep(1000); if (gone()) { await hands.hangUp(place, [person]).catch(() => {}); return { how: 'stopped', said: 'You stopped it.' }; } const s = place.app === 'phone' ? { ok: false } : await hands.state(place, [person]).catch(() => ({ ok: false })); const ms = now() - t0; const is = s.ok ? s.state : '';
        if (!is) { blank++; if (seen1 && blank > 1) return { how: 'failed', said: ms < 12000 ? 'busy or declined' : 'nobody answered' }; if (!seen1 && ms > 12000) { if (s.ok) return { how: 'failed', said: 'busy or declined: no call is to be seen' }; blind = true; break; } continue; } blank = 0; seen1 = true;
        if (is === 'on') break; if (is === 'on?' && ms > 12000) { blind = true; break; } if (ms > RING) { await hands.hangUp(place, [person]).catch(() => {}); return { how: 'failed', said: 'nobody answered' }; }
      }
      await sleep(1200); let said = 0; for (let i = 0; i < 2 && !gone(); i++) { const ok = await o.speak({ text: t.words, lang: t.lang, call: true }); if (ok === false) return { how: 'failed', said: 'the voice did not work' }; if (gone()) break; const s = blind ? { ok: false } : await hands.state(place, [person]).catch(() => ({ ok: false })); if (s.ok && !s.state) { said += i ? 1 : 0.5; break; } said++; await sleep(2500); }
      const stopped = gone(); await hands.hangUp(place, [person]).catch(() => {}); if (stopped) return { how: 'stopped', said: 'You stopped it.' }; return said >= 1 ? (blind ? { how: 'done', said: 'The words were said, but it cannot be seen whether somebody took the call.' } : { how: 'done', said: `${person.name} was told.` }) : { how: 'failed', said: 'they hung up before it was said' };
    } finally { inCall = false; }
  }

  /** The one time that waits for its turn is taken out, and no other: what was put off or begun by hand has no later time to lose. */
  function thisOnce(t) { if (t.now) { delete t.now; return; } if (t.later) return; const x = due(t); if (x) t.last = x.key; }
  /** What the user presses, in the bar or on the page. */
  function press({ action, n, x } = {}) {
    const t = n ? book.get(n) : null; const you = (s) => String(s || '').replace(/\b[Dd]o they\b/g, (m) => `${m[0]}o you`).replace(/\bthey\b/g, 'you').replace(/\btheir\b/g, 'your'); const ok = (more = {}) => { soon(); changed(); return { ok: true, ...more }; }; if (action === 'state' || !action) return { ok: true, list: book.view(), show: show(), zone: zone(), present: S.present(now(), zone(), locale()) };
    if (action === 'clear') { if (cur && cur.phase === 'notice') cur = null; if (cur) return { ok: false, error: 'A plan is being carried out. Stop it first.' }; const r = book.clear(); if (r) return { ok: false, error: you(r.why) }; held.clear(); return ok(); } if (action === 'add') { const r = book.add(x || {}, [], { page: true }); return r.ok ? ok({ n: r.n }) : { ok: false, error: you(r.ask || r.why) }; }
    if (!t) return { ok: false, error: 'This plan is not there any more.' }; const mine = cur && cur.t === t; if (mine && cur.phase === 'run') return { ok: false, error: 'This is being done right now.' };
    if (action === 'cancel') { if (mine) { t.last = cur.key; delete t.later; delete t.now; noted(t, 'cancelled', cur.at); cur = null; } else if (held.has(n)) { thisOnce(t); delete t.later; noted(t, 'cancelled', held.get(n).at); held.delete(n); } else return { ok: false, error: 'It is not about to begin.' }; over(t); safe(); return ok(); }
    if (action === 'later') { if (mine) { t.last = cur.key; cur = null; } else if (t.card && t.card.kind === 'remind') delete t.card; else if (held.has(n)) { thisOnce(t); held.delete(n); } else return { ok: false, error: 'It is not about to begin.' }; t.later = now() + SNOOZE; t.state = 'on'; safe(); return ok({ at: t.later }); }
    if (mine) cur = null; held.delete(n); if (action === 'now') { if (book.waits(t)) book.yes(t); delete t.card; t.now = now(); safe(); return ok(); } if (action === 'leave') { delete t.card; safe(); return ok(); }
    const then = (r) => (r && r.ok === false ? { ok: false, error: you(r.why) } : ok()); if (action === 'yes') return then(book.yes(t)); if (action === 'pause') return then(book.pause(t)); if (action === 'go') { const r = book.go(t); return r ? then(r) : { ok: false, error: 'Its time has passed. Give it a new one.' }; } if (action === 'delete') return then(book.drop([t]));
    if (action === 'set') { const r = book.change(t, x || {}, [], { page: true }); return r.ok ? ok() : { ok: false, error: you(r.ask || r.why) }; } return { ok: false, error: 'unknown request' };
  }
  /** SwoopDive was closed or fell over in the middle of a run. */
  function wake() { let n = 0; for (const t of book.list()) { if (!t.open) continue; n++; noted(t, 'unclear', t.open.at, 'SwoopDive was closed in the middle of it.'); card(t, 'unclear', t.open.at); delete t.open; over(t); } if (n) { safe(); tell({ text: textOf(book.list().find((t) => t.card && t.card.kind === 'unclear')), lang: 'en' }); }
    const gone = [...(o.keep.lost ? o.keep.lost() : []), ...(book.lost ? [book.lost === 1 ? 'one of your planned jobs' : `${book.lost} of your planned jobs`] : [])]; if (gone.length) { const text = `What was saved for ${gone.join(', ')} could not be read any more, so nothing of it is carried out. Please set it up again.`; log(text, null, { ok: false }, true); emit({ at: now(), kind: 'schedule', show: show(), text, lang: 'en' }); } soon(); }
  /** For one job: what the AI is told, and where its lines go. A plan is taken out of the bar when it is changed there. */
  const forJob = (heard = () => []) => { let asked = null; return { how: '', told: book.told(), meant: book.meant, take: (p, said) => {
    // What the user has to be asked is not answered by the AI: it wrote the missing word itself, and they have said nothing since.
    if (asked && said.length <= asked.n && p.x && ['clear', 'short', 'second'].some((k) => p.x[k])) return asked.r;
    if (asked && said.length <= asked.n && !asked.again && ['add', 'change'].includes(p.op)) { asked.again = true; return { ok: false, why: 'this has to be asked first; only when their own words have said it already, write that line once more instead', ask: asked.r.ask }; }
    const was = p.op === 'delete' && p.n !== 'all' ? book.get(p.n) : null; const r = book.take(p, [...said, ...heard()]); asked = !r.ok && r.ask ? { n: said.length, r } : r.ok ? null : asked; if (r.ok) { did(p.op, was || book.get(r.n), p.n === 'all'); if (cur && cur.phase === 'notice' && (!book.get(cur.t.n) || book.get(cur.t.n) !== cur.t || cur.t.state !== 'on')) cur = null; soon(); changed(); } return r; } }; };
  /** A plain yes right after a plan was read back needs no AI. */
  const agree = (list) => { const all = list.map(book.get).filter((t) => t && book.waits(t)); if (!all.length) return null; for (const t of all) { const r = book.yes(t); if (r && r.ok === false) return null; did('yes', t); } soon(); changed(); return all.map((t) => `✓ ${book.facts(t)}`).join('\n\n'); };
  /** The plans that run a job of the user: which ones, and that they follow it when it gets another name or goes. */
  const runs = (name) => book.list().filter((t) => t.kind === 'do' && o.own && (o.own(t) || {}).name === name); const ofJob = (name) => { const l = runs(name).map((t) => t.n); return book.view().filter((v) => l.includes(v.n)).map((v) => ({ n: v.n, rule: v.rule, next: v.next, state: v.state })); };
  const renamed = (list, text) => { for (const t of list) t.do = text; if (list.length) { safe(); changed(); } };
  return { book, tick, wake, runs, ofJob, renamed, drop: (list) => { if (list.length) { book.drop(list); soon(); changed(); } }, press: (q = {}) => { const t = q && q.n ? book.get(q.n) : null; const r = press(q); if (r && r.ok && q) did(q.action, t || (r.n ? book.get(r.n) : null)); return r; }, forJob, agree, show, soon, running: () => !!cur && cur.phase === 'run', calling: () => inCall, waiting: () => book.waiting().map((t) => t.n), lock(on) { locked = !!on; soon(); }, stop() { cut++; }, forget() { cur = null; held.clear(); book.clear(); shown = ''; }, close() { closed = true; cut++; timer.clear(clock); if (awake && o.awake) o.awake(false); }, how: P.HOW };
}
module.exports = { createSchedule, NOTICE, GRACE, HOLD, SNOOZE };
