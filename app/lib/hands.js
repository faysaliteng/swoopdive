'use strict';
/**
 * Hands that need no AI: they look at one chosen window, find a chat by the name of the person, write a text that is ready, start a call, take one and end it.
 * They work by the names of the controls, the same in every app that tells them. Standby uses them to look, for nothing; the emergency mode to call when no AI
 * answers. A public emergency service is never called. Nothing goes out unless the headline of the open chat says that it is this person's.
 */
const { publicOf } = require('./public-lines'); const { video } = require('../../src/call-video'); const { SHOWS } = require('./call-end');
const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });

/** @param {object} o { core, make: () → an agent, sleep?, now?, open?(url), makeWay?(points): the own floating window lets the click through, host?: its process, limit?: how long one look may take } */
function createHands({ core, make, sleep = wait, now = Date.now, open = null, makeWay = null, host = 0, limit = 20000, launch = null }) {
  const { rowOf, ofFront, ofPage, openChat, callState, calls, text, isField, finds, under, named, plain } = core.people; const { hostOf } = core.fence;
  let agent = null; let beside = ''; let line = Promise.resolve(); const the = () => agent || (agent = make());
  /** With a pointer of their own where the system has that: the keys go to the app they are meant for, whichever window has the keyboard, our own question too. */
  const aside = (f) => async () => { const n = the().native; const on = typeof n.beside === 'function' && typeof n.person === 'function'; if (on) await n.beside(true, { host }); try { return await f(); } finally { beside = ''; if (on) { try { await n.beside(false); } catch (_) {} } } };
  /** One thing at a time: what is pressed belongs to the last look. */
  const one = (f) => { const r = line.then(f, f); line = r.catch(() => {}); return r; };
  const no = (why) => ({ ok: false, why }); const later = (why) => ({ ok: false, why, pass: true }); // `pass`: nothing was pressed, and a moment later it may work
  const at = (place, url) => { if (!place.page) return true; return !!url && hostOf(url) === hostOf(place.page); };
  /** One thing comes after the other here, also the calls for help: a look that never came back would hold up all of them. */
  const inTime = (p) => { let t = null; return Promise.race([p, new Promise((_, no1) => { t = setTimeout(() => no1(new Error('it gave no answer')), limit); if (t.unref) t.unref(); })]).finally(() => clearTimeout(t)); };
  /** Under load a window is read only in part, and then the address of its page is missing, or the button that is looked for. It is read again with more time before anything is concluded from that. `whole`: also when only something in it may be missing. */
  const TIMES = [1500, 3000, 6000]; const need = {}; // the time a window needed the last time it had to be read to its end: the next look begins with that
  async function see(place, { whole = false } = {}) {
    const k = `${place.app}|${place.page || ''}`; let v = null; let i = whole ? need[k] || 0 : 0; for (; i < TIMES.length; i++) { const t0 = now(); v = await once(place, TIMES[i]); if (v.blank || (whole && v.part)) continue; if (whole) need[k] = now() - t0 < 1000 ? 0 : i; return v; }
    if (whole) need[k] = TIMES.length - 1; return v;
  }
  async function once(place, budgetMs) {
    try {
      const { snapshot: s } = await inTime(the().see({ app: place.app, maxElements: 400, budgetMs, full: true })); const url = s.page || (s.app && s.app.url) || ''; const part = !!(s.stats && s.stats.timedOut);
      if (place.page && !url) return { ...(part ? later(`${place.page} in ${place.app} could not be read in time`) : no(`no page is open in ${place.app}`)), blank: true, part, elements: [], url };
      if (place.page && !at(place, url)) return { ...no(`${place.page} is not the page that is open in ${place.app}`), elements: [], url }; return { ok: true, elements: s.elements || [], url, app: s.app || {}, ...(part ? { part } : {}) };
    } catch (e) { return { ...(/not running|no_app|not found/i.test(String(e && (e.code || e.message))) ? no(`${place.app} is not open`) : later(`${place.app} cannot be read (${String((e && e.message) || e).slice(0, 80)})`)), elements: [] }; }
  }
  /** Our own window lies over everything, at the lower edge, where a chat has its field: it lets the click through, and what was clicked is known, so that our own "I am OK" is never pressed by us. */
  let last = null; const over = async (x, y) => { last = { x, y, at: now() }; if (makeWay) { try { await makeWay([{ x, y }]); } catch (_) {} } last.at = now(); };
  const mine = (x, y) => !!last && now() - last.at < 1200 && Math.abs(x - last.x) <= 4 && Math.abs(y - last.y) <= 4;
  const press = async (el, how = 'press') => { if (el.frame) await over(Math.round(el.frame.x + el.frame.w / 2), Math.round(el.frame.y + el.frame.h / 2)); await the().act(el.id, { action: how }); };
  /** What the program shows is there, and not only its window: that comes first, still empty. */
  const there = (v) => { const own = ofFront(v.elements).filter((e) => e.frame && !e.off && !e.bar); const w = (v.elements.find((e) => e.windowIndex) || {}).windowIndex; const front = own.filter((e) => !e.windowIndex || e.windowIndex === w); const l = under(own) > -Infinity && under(front) === -Infinity ? front : own; // what a browser shows behind it is nothing of this program
    return l.length > 12 || l.some(isField); };
  /** The app in front, and the right page in it. */
  async function front(place, { start = false } = {}) { // `start`: a program that is not open is opened first
    const n = the().native; let fresh = false; if (n.activate) { const to = async () => { const a = await n.activate(place.app, { waitMs: 3000 }); beside = a && a.beside ? place.app : ''; if (a && a.ok === false) throw new Error('it is not open'); }; try { await to(); } catch (_) { if (!start || !launch || place.page) return later(`${place.app} cannot be brought to the front`); try { await launch(place.app, n); fresh = true; await to().catch(() => {}); } catch (__) { return no(`${place.app} could not be opened`); } } } await sleep(beside ? 40 : 250); // with a pointer of our own it is read where it lies
    let v = await see(place); if (!place.page) for (const t0 = now(); now() - t0 < (fresh ? 20000 : 3000) && v.ok && !there(v);) { await sleep(fresh ? 200 : 120); v = await see(place); } if (fresh && v.ok) v.fresh = true; if (v.ok || !place.page || v.pass) return v; // not read is not “another page”: no new tab for that
    if (!core.gate.isBrowser({ name: place.app })) return v;
    const key = process.platform === 'darwin' ? 'cmd' : 'ctrl'; await n.key({ combo: `${key}+t` }); await sleep(400); await n.key({ combo: `${key}+l` }); await sleep(200); await n.type({ text: place.page }); await n.key({ combo: 'return' });
    for (const t0 = now(); now() - t0 < 15000;) { await sleep(500); v = await see(place); if (v.ok && v.elements.length > 8) return v; } return v;
  }
  let searched = ''; // the field to search in keeps the last name: it is taken out before the next one is typed, or nobody else would be found
  const rows = (v, person) => { const near = ofFront(v.elements); const top = under(near); const c = openChat(near, [person]); const x = c.field ? c.field.frame.x - 40 : Infinity; return ofPage(near).filter((e) => e.frame && e.frame.y > top && !isField(e) && e.frame.x < x && rowOf(text(e), person) !== null); };
  /** The chat with this person, open. A row whose name goes on ("Rahul Mehra Office") is tried and left again: only the headline counts. */
  async function chat(place, person, o = {}) {
    const off = o.gone || never; const held = o.held || never; let v = await front(place, o); if (!v.ok) return v; const is = () => { const c = openChat(v.elements, [person]); return c.who ? { ok: true, chat: c, view: v } : null; }; let r = is(); if (r) return r;
    const settle = async (ms = 3000) => { for (const t0 = now(); now() - t0 < ms;) { await sleep(now() - t0 < 1000 ? 80 : 250); v = await see(place); r = v.ok && is(); if (!r && v.part) { v = await see(place, { whole: true }); r = v.ok && is(); } if (r) return r; } return null; };
    const search = () => { const near = ofFront(v.elements); return ofPage(near).find((e) => isField(e) && finds(e) && e.frame.y > under(near) && !/address|url/i.test(text(e))); }; const fresh = !!v.fresh; // just opened: its list of chats comes a little after its window
    if (fresh) for (const t0 = now(); now() - t0 < 15000 && v.ok && !rows(v, person).length && !search();) { await sleep(200); v = await see(place); r = v.ok && is(); if (r) return r; }
    const tried = new Set(); const others = []; const all = async () => { for (let i = 0; i < 4; i++) { if (off()) return no(BACK); if (await held()) v = await see(place); if (off()) return no(BACK); const next = rows(v, person).filter((e) => !tried.has(text(e))).sort((a, b) => Number(named(text(b), person)) - Number(named(text(a), person)))[0]; if (!next) return null; tried.add(text(next)); try { await press(next); } catch (_) { continue; } const ok = await settle(); if (ok) return { ...ok, others }; const h = ((openChat(v.elements || [], [person]).head) || []).find((t) => rowOf(t, person)); if (h) others.push(h); } return null; };
    r = await all(); if (r) return r; if (v.part) { v = await see(place, { whole: true }); r = (v.ok && is()) || (v.ok && await all()); if (r) return r; } const part = () => (v.part || v.pass ? { pass: true } : {}); if (await held()) v = await see(place); if (off()) return no(BACK);
    const find = search(); if (!find) return { ...no(`no chat with ${person.name} was found in ${place.page || place.app}`), others, ...part() };
    try { await press(find, 'click'); await sleep(200); if (String(find.value || '').trim() || searched) { await the().native.key({ combo: `${process.platform === 'darwin' ? 'cmd' : 'ctrl'}+a` }); await sleep(80); } searched = person.name; await the().native.type({ text: person.name }); } catch (_) { return later('the field to search in did not take the name'); }
    // On as soon as somebody of exactly this name is listed; what only begins with the name has until the list has come to rest.
    for (const t0 = now(); now() - t0 < (fresh ? 6000 : 1200);) { await sleep(100); v = await see(place); if (v.ok && rows(v, person).some((e) => !tried.has(text(e)) && named(text(e), person))) break; } if (!v.ok || v.part || !rows(v, person).length) v = await see(place, { whole: true }); r = await all(); return r || { ...no(`no chat with ${person.name} was found in ${place.page || place.app}`), others, ...part() };
  }
  /** The search is taken away again, so that the user finds their list as it was. */
  async function tidy(place) { if (!searched) return; try { const v = await see(place); const f = v.ok && ofPage(ofFront(v.elements)).find((e) => isField(e) && finds(e) && e.frame && e.frame.y > under(ofFront(v.elements))); const x = f && ofFront(v.elements).find((e) => /button/i.test(`${e.kind} ${e.role}`) && e.frame && !e.off && Math.abs(e.frame.y + e.frame.h / 2 - f.frame.y - f.frame.h / 2) < 24 && e.frame.x > f.frame.x && e.frame.x < f.frame.x + f.frame.w + 60 && /(?:close|clear|cancel|schließen|löschen|abbrechen|fermer|effacer|annuler|cerrar|borrar|cancelar|chiudi|cancella|fechar|limpar|sluiten|wissen|zamknij|wyczyść|закрыть|очистить|বন্ধ|মুছ|बंद|साफ़|मिटा|إغلاق|مسح|关闭|清除|閉じる|닫기|지우기)/iu.test(text(e))); if (x) { await press(x); searched = ''; } } catch (_) { /* the search stays as it is */ } }
  /** Beside the person the keys go to that app itself, whichever one is in front. */
  const inFront = async (place) => { const n = the().native; if (!n.front || beside === place.app) return true; try { const f = await n.front(); const name = ((f && f.front) || f || {}).name || ''; return !name || core.fence.same(name, place.app); } catch (_) { return false; } };
  /** Nearly all the words of the text: a spelling that the system "corrects" does not stop a call for help. A look cuts a long value and ends it with "…": then its beginning counts. */
  const holds = (value, words) => { const cut = /(?:…|\.\.\.)\s*$/.test(String(value || '')); const a = plain(value).split(' ').filter(Boolean); let b = plain(words).split(' ').filter(Boolean); if (cut && a.length > 6 && a.length < b.length) { a.pop(); b = b.slice(0, a.length); } return b.length > 0 && b.filter((x) => a.includes(x)).length >= Math.ceil(b.length * 0.8); };
  /** The keyboard into this field: with a pointer of its own a real click, which works whichever window is in front. */
  const into = async (field, second) => { const n = the().native; if (beside && n.clickAt && !second) { const x = Math.round(field.frame.x + Math.min(field.frame.w / 2, 120)); const y = Math.round(field.frame.y + field.frame.h / 2); await over(x, y); await n.clickAt({ button: 'left', clicks: 1, x, y }); } else await press(field, 'click'); };
  /** `gone`: whoever asked for it does not want it any more, for they are back. It is asked again right before anything that goes out. */
  const never = () => false; const BACK = 'the user was back before it went out';
  /** Writes this text to this person and sends it. It says "sent" only when the text stood in the field, and then stands in the chat. */
  async function write(place, person, words, { gone = never } = {}) {
    if (gone()) return no(BACK); const r = await chat(place, person); if (!r.ok) return r; if (gone()) return no(BACK); const one1 = String(words).replace(/\s*\n+\s*/g, ' ').trim(); const key = process.platform === 'darwin' ? 'cmd' : 'ctrl'; const inChat = (v) => { const c = openChat(v.elements || [], [person]); return { c, times: c.lines.filter((l) => holds(l, one1)).length }; };
    const before = inChat(r.view).times; let field = r.chat.field; let v = null; let c = null;
    for (let i = 0; i < 2; i++) {
      try { await into(field, i > 0); } catch (_) { return later('the field for the message cannot be used'); } await sleep(200); if (!(await inFront(place))) return later(`${place.app} is not in front`); if (String(field.value || '').trim()) { await the().native.key({ combo: `${key}+a` }); await sleep(80); }
      await the().native.type({ text: one1, prose: true }); await sleep(250); v = await see(place); c = openChat(v.elements || [], [person]); if (v.part && !(c.who && holds(c.field.value, one1))) { v = await see(place, { whole: true }); c = openChat(v.elements || [], [person]); } if (!v.ok || !c.who) return later('the chat was no longer open, so nothing was sent'); if (holds(c.field.value, one1)) break; field = c.field; if (i) return later('the field did not take the text, so nothing was sent');
    }
    const x = c.field.frame; const send = ofFront(v.elements).find((e) => (!e.windowIndex || !c.field.windowIndex || e.windowIndex === c.field.windowIndex) && /button/i.test(`${e.kind} ${e.role}`) && core.gate.decide({ command: { cmd: 'click' }, element: e, app: v.app }).category === 'send' && Math.abs(e.frame.y - x.y) < 90 && e.frame.x > x.x);
    if (gone()) return no(BACK); try { if (send) await press(send); else await the().native.key({ combo: 'return' }); } catch (_) { return no('the message could not be sent'); }
    for (let i = 0; i < 6; i++) { await sleep(500); const w = await see(place, { whole: i > 2 }); const now1 = inChat(w); if (w.ok && now1.c.field && !holds(now1.c.field.value, one1) && now1.times > before) return { ok: true }; if (i === 5) return now1.c.field && holds(now1.c.field.value, one1) ? later('the message still stands in its field') : { ...no('it cannot be seen in the chat whether the message went out'), unsure: true }; }
    return no('the message could not be sent');
  }
  const phone = (el) => (video(text(el)) ? 1 : 0);
  /** A button that says no more than "Call", and the entry of its menu that starts a call with the voice. */
  const plainCall = (t) => !video(t) && !/voice|audio|phone|sprach|vocal|voz|voce|áudio|głos|аудио|голос|sesli|ভয়েস|वॉ[यइ]स|صوت|语音|語音|音声|음성/iu.test(String(t || ''));
  const VOICE = /^(?:(?:start )?(?:a )?(?:voice|audio|phone)(?: call)?|sprachanruf(?: starten)?|audioanruf|appel (?:vocal|audio)|(?:llamada|chamada) de (?:voz|áudio)|chiamata vocale|spraakoproep|połączenie głosowe|аудиозвонок|голосовой звонок|голосовий дзвінок|sesli arama|ভয়েস কল|वॉ[यइ]स कॉल|مكالمة صوتية|语音通话|語音通話|音声通話|음성 ?통화)$/iu;
  /**
   * Finds the button that calls this person; `practice`: finds it and leaves it alone. `start`: the user ordered this call, and SwoopDive will speak in it: then a program that is closed is opened, nobody is called by video, and nothing
   * is pressed while another call is on, for SwoopDive would speak into that one. `held`: waits as long as the user wants it to rest → true when it had to, and then it is looked anew. `pressed` in the answer: a button for a call was pressed.
   */
  async function call(place, person, { practice = false, gone = never, start = false, held = never } = {}) {
    if (publicOf({ ...person, page: place.page })) return no('a public emergency service is never called by SwoopDive on its own');
    if (place.app === 'phone') { const n = String(person.number || '').replace(/[^\d+*#]/g, ''); if (!n) return no('there is no number'); if (practice) return { ok: true, button: `tel:${n}` }; if (!open) return no('this computer cannot open a phone number'); if (gone()) return no(BACK); await open(`tel:${n}`); return { ok: true }; }
    let r = await chat(place, person, { start, gone, held }); if (!r.ok) return r; while (await held()) { if (gone()) return no(BACK); r = await chat(place, person, { gone, held }); if (!r.ok) return r; }
    const those = (view, c) => { const near = ofFront(view.elements).filter((e) => !e.windowIndex || !c.field.windowIndex || e.windowIndex === c.field.windowIndex); const y = Math.min(...(c.head || []).length ? near.filter((e) => named(text(e), person) && e.frame.x > c.field.frame.x - 80).map((e) => e.frame.y) : [0]); return near.filter((e) => /button|link|menu/i.test(`${e.kind} ${e.role}`) && calls(text(e)) && (!Number.isFinite(y) || Math.abs(e.frame.y - y) < 120)).sort((a, b) => phone(a) - phone(b) || Math.abs(a.frame.y - y) - Math.abs(b.frame.y - y) || 0); };
    // What is pressed, and whether a call is on already, comes from one look, the last one: every look numbers what it sees anew, and a busy computer reads the window only in part at first.
    let buttons = those(r.view, r.chat); let part = r.view.part; if (part && (!buttons.length || (start && !callState(r.view.elements).state))) { const v = await see(place, { whole: true }); const c = openChat(v.elements, [person]); part = v.part || v.pass; buttons = []; if (v.ok && c.who) { r = { ...r, view: v, chat: c }; buttons = those(v, c); } } if (!buttons.length) return (part ? later : no)(`there is no button for a call in the chat with ${person.name}`);
    if (practice) return { ok: true, button: text(buttons[0]) };
    if (start && callState(r.view.elements).state) return { ...no(`a call is going on in ${place.app} already`), busy: true }; if (start && video(text(buttons[0]))) return no(`in the chat with ${person.name} only a video call can be started`); if (gone() || await held()) return gone() ? no(BACK) : call(place, person, { practice, gone, start, held }); const name = text(buttons[0]); const went = async (button) => { await tidy(place); return { ok: true, button }; }; const sure = { pressed: true }; if (!plainCall(name)) { try { await press(buttons[0]); } catch (_) { return { ...later('the button for the call did not work'), ...sure }; } return went(name); }
    // "Call" alone: in some programs (WhatsApp) it opens a small menu, and the voice call is chosen there. Only an entry that was not there before counts, never an old call that is written down in the chat.
    const key = (e) => `${text(e)}@${Math.round(e.frame.x / 4)},${Math.round(e.frame.y / 4)}`; const old = new Set(ofFront(r.view.elements).filter((e) => e.frame).map(key)); try { await press(buttons[0]); } catch (_) { return { ...later('the button for the call did not work'), ...sure }; }
    for (let t0 = now(); now() - t0 < SHOWS;) { // it is over as soon as a menu or a call is there
      await sleep(80); if (gone()) return { ...no(BACK), ...sure }; const t1 = now(); if (await held()) { t0 += now() - t1; continue; } const v = await see(place); if (!v.ok) continue; const entry = v.elements.filter((e) => e.frame && !e.off && /button|menu|link|cell|text/i.test(`${e.kind} ${e.role}`) && VOICE.test(text(e).replace(/[\u200b-\u200f\u202a-\u202e]/g, '').trim()) && !old.has(key(e))).sort((a, b) => Number(/menu/i.test(`${b.kind} ${b.role}`)) - Number(/menu/i.test(`${a.kind} ${a.role}`)))[0];
      if (entry) { if (gone()) return { ...no(BACK), ...sure }; try { await press(entry); } catch (_) { return { ...later('the entry for the voice call did not work'), ...sure }; } return went(text(entry)); } const is = callState(v.elements, [person]).state; if (is && is !== 'rings') return went(name); // somebody who calls just now is not the one who was called
    }
    return { ok: true, button: name, unsure: true };
  }
  let clocks = []; let ticks = false;
  const state = async (place, folk) => {
    let v = await see(place); if (!v.ok) return v; let s = callState(v.elements, folk, !!place.spoken); if (v.part && !s.state) { v = await see(place, { whole: true }); if (!v.ok) return v; s = callState(v.elements, folk, !!place.spoken); if (v.part && !s.state) return later(`${place.page || place.app} could not be read in time`); } // “no call” counts only when everything was read
    if (!s.clocks) { clocks = []; ticks = false; return { ok: true, ...s }; }
    // The time of a call goes on between two looks. Once it did, the call is on until its window is gone.
    if (s.clocks.some((c) => clocks.some((k) => k.at === c.at && c.s > k.s && c.s - k.s < 15))) ticks = true; clocks = s.clocks; return { ok: true, ...s, state: ticks ? 'on' : s.state };
  };
  async function answer(place, folk, { gone = never } = {}) { const s = await state(place, folk); if (gone()) return no(BACK); if (!s.ok || s.state !== 'rings' || !s.who) return no('nobody whom the user named is calling'); try { await press(s.take); } catch (_) { return no('the call could not be taken'); } return { ok: true, who: s.who }; }
  async function hangUp(place, folk) { const s = await state(place, folk); if (!s.ok || !s.end) return no('there is no call to end'); try { await press(s.end); } catch (_) { return no('the call could not be ended'); } return { ok: true }; }
  return {
    look: (place) => one(() => see(place, { whole: true })), chat: (p, who) => one(aside(() => chat(p, who))), write: (p, who, t, o) => one(aside(() => write(p, who, t, o))), call: (p, who, o) => one(aside(() => call(p, who, o))), state: (p, folk) => one(() => state(p, folk)), answer: (p, folk, o) => one(aside(() => answer(p, folk, o))), hangUp: (p, folk) => one(aside(() => hangUp(p, folk))),
    /** For the way of the voice into a call (call-line.js), and the program whose microphone is asked about. */
    native: () => the().native, pid: async (place) => { try { const { snapshot: s } = await inTime(the().see({ app: place.app, maxElements: 20, budgetMs: 300 })); return Number((s.app && s.app.pid) || 0); } catch (_) { return 0; } },
    /** The user's own keys, clicks and mouse, as they happen; what SwoopDive does itself is not among them. */
    input(fn) { const m = the().monitor; if (!m) return () => {}; m.start(); return m.on((e) => { if (e.type === 'input' || e.type === 'stop') fn(e.type === 'stop' ? 'key' : e.kind); }) || (() => {}); },
    /** Was it our own hands that clicked there just now? */
    mine, tidy: (p) => one(aside(() => tidy(p))),
    warm: () => Promise.resolve().then(() => the().native.ping()).catch(() => {}), async close() { const a = agent; agent = null; if (a) await a.close(); },
  };
}
module.exports = { createHands };
