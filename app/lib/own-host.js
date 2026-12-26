'use strict';
/**
 * The jobs without an AI (src/own) inside of the app: they take their turn with all other jobs, with the same bar, the same history, the same stop and pause, and the same settings for sending,
 * paying and deleting. Free of Electron: what only a window can do (choosing a file, a shortcut, a notification) is given in.
 *
 * `s`: job() → the running job or null, begin(fields) → the running job, over(past), free() → why it cannot begin now, access() → which permission is missing, runAI(text), who(), agreed(), send, emit, jot, told,
 *   hide, heldWords(what), waitsFor(entry), last() → the last entry of the talk, buys(text), makeAgent(more), makeTools(more), pause(on)
 */
const quick = require('./quick'); const { isStop, isPause, isGoOn } = require('./words');
const NAMED = (n) => `Run my job “${n}”`; const NAME_IN = /^Run my job “(.+)”$/;
/** Words for "I have done my part", while a job waits for the user's hands. */
const READY = /^\W*(?:done|ready|ok(?:ay)?|yes|fertig|erledigt|ja|gut|hecho|listo|si|fini|prêt|oui|fatto|pronto|klaar|gotowe|tamam|হয়েছে|हो गया|تم)\W*$/iu;

function createOwnHost(o, s) { // o: core, store, tools, away(), clipboard, notify, trash, key, choose, folders, home, and of the schedule plansSeen(name), plansOf(name), addPlan(x), renamed(list, text), dropPlans(list)
  const { core, store, platform = process.platform, tools } = o; let hands = null; let engine = null; let allowed = []; let waits = null; let held = null; // waits: the job that was held at a button that pays or deletes; held: what was to be deleted there
  const settings = () => store.settings(); const mine = () => { const b = s.job(); return b && b.own ? b : null; };
  const theHands = () => hands || (hands = s.makeTools({ createAgent: (x) => (engine = s.makeAgent(x, { files: () => allowed })), onEvent: (e) => { if (e.kind === 'asks_first') s.heldBack(e); if (e.kind === 'went') { s.wentOut(e); return; } if (['confirm_pill', 'your_turn', 'paused', 'resumed', 'system_asks'].includes(e.kind)) s.send(e); } }));

  /** One job takes its turn: `work` does it, and here is everything around it. */
  function turn(x, work) {
    const no = s.free(); if (no) return { ok: false, error: no }; const lacks = x.screen ? s.access() : ''; if (lacks) return { ok: false, needsAccess: true, error: lacks };
    const real = !x.trying; const task = real ? NAMED(x.name) : x.name; const b = s.begin({ task, quick: true, planned: x.planned || null, secrets: (x.secrets || []).slice(), buys: x.yes === 'pay', ...(x.yes === 'delete' ? { wipes: 'one', wipeMeant: held } : {}), own: { id: x.id, name: x.name, words: x.words || [], inner: false, wait: null, trying: x.trying } }); allowed = []; if (!x.yes) waits = null;
    s.jot('order', { text: s.told(task), ai: 'none, steps of the user', from: x.planned ? 'a plan' : x.by || 'click' }, { when: b.at }); let byAI = ''; const t0 = Date.now();
    const ctx = {
      stopped: () => b.stopped,
      now: (text, next) => { s.emit({ at: Date.now(), kind: 'step', now: s.hide(text) }); if (next && next.length) s.emit({ at: Date.now(), kind: 'step', next: next.map(s.hide) }); },
      step: (e) => { const text = s.hide(e.text); s.jot('step', { text: s.told(text), ok: e.ok !== false, ...(e.why ? { why: s.told(e.why) } : {}) }); s.emit({ at: Date.now(), kind: 'step', did: text, ok: e.ok !== false, ...(e.why ? { why: s.hide(e.why) } : {}) }); s.send({ kind: 'action', command: text, text, ms: null, ok: e.ok !== false, ...(e.why ? { why: s.hide(e.why) } : {}) }); },
      /** One part by an AI: with everything an AI job has, under the same job, and nothing is learned from it. */
      async ai(text) {
        if (!s.agreed()) return { ok: false, why: 'First say yes, in SwoopDive\'s window, that your AI may see your screen while a job runs.' }; if (!s.who()) return { ok: false, why: 'This step needs an AI, and none is set up.' };
        b.quick = false; b.own.inner = true; const t1 = Date.now(); let r = null; try { r = await s.runAI(text); } catch (e) { r = { status: 'failed', message: String((e && e.message) || e).slice(0, 300) }; } finally { b.own.inner = false; b.quick = true; byAI = b.by || byAI; }
        if (b.stopped) return { ok: false, why: 'You stopped it.' }; const asks = r && r.status === 'done' && core.sending && core.sending.asks(r.message); return r && r.status === 'done' && !asks ? { ok: true, text: r.message || '', ms: Date.now() - t1 } : { ok: false, why: (r && r.message) || 'The AI did not get it done.', asks: !!asks };
      },
    };
    const done = (async () => {
      let out; try { if (x.screen) await o.away(); s.send({ kind: 'started', task, quick: !x.screen || x.trying === 'step', own: true, by: 'none' }); out = await work(ctx); } catch (e) { out = { status: 'failed', message: String((e && e.message) || e).slice(0, 300), actions: 0 }; }
      out = { actions: 0, ms: Date.now() - t0, ...out }; if (out.held && ['pay', 'delete'].includes(b.held)) waits = { id: x.id, at: Date.now(), what: b.held, thing: b.thing || null }; const e = s.send({ kind: 'ended', status: out.status, message: out.message, actions: out.actions, ms: out.ms, own: x.id || '', ...(out.line ? { line: out.line } : {}), ...(out.ai ? { ai: true } : {}), ...(out.tells ? { tells: x.planned ? 'stays' : 'read' } : {}) });
      s.over({ job: b, real, screen: x.screen, past: { at: b.at, task: s.hide(x.planned ? x.planned.title : task), app: '', status: (e && e.status) || out.status, message: s.hide(out.message).slice(0, 600), actions: out.actions, ms: out.ms, by: byAI || 'none', own: x.id || '', ...(x.planned ? { planned: true } : {}) } }); return out;
    })(); s.running(done); return { ok: true, done };
  }
  /** The bar shows what the user has to do, with "Go on"; the hands rest until then. */
  const me = (text) => new Promise((go) => { const b = mine(); if (!b || b.stopped) { go('stop'); return; } b.own.wait = go; s.pause(true); s.send({ kind: 'say', text: `${text}${/[.!?]$/.test(text) ? '' : '.'} Then press “Go on”.`, turn: true }); });
  const mayDelete = async (path) => { const t = settings(); const b = s.job(); if (b && b.planned) return { why: `${path} is not deleted by a plan: nothing is deleted without your yes at that time.` }; if (t.approvals !== 'ask' && t.deleteAsk !== 'always') return true; return !!(await s.confirm({ title: 'SwoopDive', lines: [`Delete ${path}?`, 'It goes to the bin.'], yes: 'Delete' })); };
  /** Words that have a meaning already cannot start a job of the user. */
  const taken = (t) => (isStop(t) || isPause(t) || isGoOn(t) || READY.test(t) ? 'These words mean something already. Take others.' : quick.parse(t, platform) || quick.isAgain(t) ? 'That is a simple command already. Take other words.' : '');

  const own = core.createOwnJobs({
    keep: store.own, tools: theHands, agent: () => engine, allow: (p) => { if (!allowed.includes(p)) allowed.push(p); }, turn, clipboard: o.clipboard || { read: async () => '', write: async () => {} }, me, mayDelete, trash: o.trash || null, platform, home: o.home, folders: o.folders || null, locale: o.locale || (() => 'en'),
    say: async (text) => { s.send({ kind: 'say', text, aloud: true }); return true; }, tell: async (text, { name } = {}) => { s.send({ kind: 'say', text }); if (o.notify) o.notify({ title: name || 'SwoopDive', text: s.hide(text) }); },
    isBrowser: (a) => (core.gate ? core.gate.isBrowser(a) : true), installed: o.installed || null, held: () => { const b = s.job(); return b && b.held ? s.heldWords(b.held, true) : ''; }, canAI: () => !!s.who() && s.agreed(),
    more: (line, p) => quick.parse(line, p), others: () => store.jobs().saved, plans: (id) => { const j = own.by(id); return j && o.plansSeen ? o.plansSeen(j.name) : []; }, taken, key: o.key || null, emit: (e) => { s.emit({ at: Date.now(), ...e }); }, gone: (id) => { if (waits && waits.id === id) waits = null; },
  });

  /** Words that mean a job of the user, typed or spoken. null: they mean something else. */
  function words(text, { by = 'words' } = {}) {
    const l = s.last(); if (waits && l && l.own === waits.id && Date.now() - waits.at < 3600000 && s.waitsFor(l) === waits.what && (waits.what === 'pay' ? s.buys(text) : s.wipes(text))) return goOn({ id: waits.id, by, yes: true });
    const m = NAME_IN.exec(String(text).trim()); const j = m ? own.called(m[1]) : own.match(text); if (!j) return null; if (j.needsAI) return { needsAI: true, task: j.task, app: j.app || '' }; return start(j, { by });
  }
  /** Started from somewhere else than its page: what it asks for is asked there. */
  function start(j, x = {}) { const r = own.begin(j, x); if (r.needs) { s.emit({ at: Date.now(), kind: 'own_ask', id: j.id, name: j.name, needs: r.needs }); return { ...r, asks: true, error: `“${j.name}” asks for ${r.needs.map((a) => a.name).join(', ')} first. The window is open for it.` }; } return r; }
  /** A plan that runs a job of the user (schedule.js): at its time it begins with the answers that were given when it was planned, and no AI is asked. null: another kind of plan. */
  function planned(t) {
    const named = (NAME_IN.exec(String(t.do || '').trim()) || [])[1]; const j = named ? own.called(named) : own.match(t.do || ''); if (!named && (!j || j.needsAI)) return null;
    return { name: j ? j.name : named, run: async ({ planned: p }) => (j ? own.begin(j, { planned: p, by: 'plan', fixed: true, values: own.fixed(t.n) }) : { ok: false, error: `There is no job of yours called “${named}” any more.` }) };
  }
  /** Written down for later. Nobody is there to answer then, so what it asks for is answered now, or it is not planned. */
  function plan(p) { // n: the plan that is being changed
    const j = own.by(p.id); if (!j) return { ok: false, error: 'This job is not there any more.' }; const open = own.open(j); if (open) return { ok: false, error: open }; const asks = own.asksOf(j.id); const hid = asks.find((a) => a.kind === 'secret'); if (hid) return { ok: false, error: `It asks for “${hid.name}”, which is a password, and nobody is there to type it at that time. This job cannot be planned.` };
    const given = p.values || null; const none = asks.filter((a) => !String((given || {})[a.name] || '').trim()); if (asks.length && (!given || none.length)) return { ok: false, needs: asks, error: given ? `Nobody is there to answer at that time. Write what to take for ${none.map((a) => `“${a.name}”`).join(', ')}.` : '' };
    const r = o.addPlan ? o.addPlan({ ...(p.x || {}), kind: 'do', do: NAMED(j.name) }, p.n) : { ok: false, error: 'There are no plans here.' }; if (r.ok && asks.length) own.fix(r.n || p.n, given); if (r.ok) s.emit({ at: Date.now(), kind: 'own_list' }); return r;
  }
  /** "Show me once": from now on what the user does by hand becomes steps, until they stop it. SwoopDive's own window goes away first; the bar shows a red sign as long as it listens. */
  const rec = o.recorder || null; const recorded = (lines) => { const d = new Date(); const two = (n) => String(n).padStart(2, '0'); let name = `Recorded ${d.getDate()}.${d.getMonth() + 1}., ${two(d.getHours())}:${two(d.getMinutes())}`; for (let i = 2; own.called(name); i++) name = `${name.replace(/ \(\d+\)$/, '')} (${i})`; return { name, lines, say: '', key: '', ai: false, from: 'recorded' }; };
  const over = (lines) => { s.jot('notice', { text: 'Recording a job ended', actions: lines.length }); s.emit({ at: Date.now(), kind: 'own_record', on: false, steps: lines.length, job: recorded(lines) }); };
  async function record() {
    if (!rec) return { ok: false, error: 'Recording does not work on this computer yet. Write the steps instead.' }; const no = s.free(); if (no) return { ok: false, error: no }; const lacks = s.access(); if (lacks) return { ok: false, needsAccess: true, error: lacks };
    let n = 0; const r = await rec.start((text, all) => { n = all.length; s.emit({ at: Date.now(), kind: 'own_record', step: text, steps: n, last: all.slice(-6) }); }, over); if (!r.ok) return r.access ? { ok: false, needsAccess: true, error: 'Accessibility must be turned on first.' } : r;
    s.jot('notice', { text: 'Recording a job began' }); s.emit({ at: Date.now(), kind: 'own_record', on: true, steps: 0 }); await o.away(); return { ok: true };
  }
  async function recordStop() { if (!rec || !rec.on()) return { ok: false, error: 'Nothing is being recorded.' }; const r = await rec.stop(); if (r.ok) over(r.lines); return r.ok ? { ok: true } : r; }
  const page = (r) => { if (!r) return r; const { done, ...x } = r; void done; return x; };
  /** The yes is one to what was held, and to nothing else. */
  const goOn = (p) => { const w = waits && waits.id === p.id ? waits : null; const yes = p.yes && w ? w.what : ''; held = yes === 'delete' ? w.thing : null; return own.goOn({ ...p, yes }); };
  const recording = () => !!rec && rec.on();
  const OPS = ['get', 'read', 'copy', 'remove', 'tryStep', 'tryAll', 'example', 'unpractise', 'back'];
  const ops = {
    ...Object.fromEntries(OPS.map((k) => [k, (p) => own[k](p)])), list: async () => ({ ...own.list(), kinds: own.read({ lines: [], kinds: true }).kinds, ai: !!s.who() && s.agreed(), busy: !!s.job(), practising: !!(await own.files.stat(own.practice).catch(() => null)), recording: recording(), ...(rec ? {} : { recorder: false }) }),
    /** The folder the examples work in. */
    practice: async () => { const p = own.files.place(own.practice); if (!o.openFolder || !(await own.files.stat(p))) return { ok: false, error: 'There is no such folder.' }; await o.openFolder(p); return { ok: true }; }, goOn: (p) => { const r = goOn(p); return page(r); },
    /** One that needs an AI is a sentence and an app; it is kept where those have always been. */
    save: (p) => { if (!p.needsAI) { const was = p.id && own.by(p.id); const l = was && o.plansOf ? o.plansOf(was.name) : []; const r = own.save(p); if (r.ok && was && was.name !== r.name && l.length) o.renamed(l, NAMED(r.name)); return r; } const task = String(p.task || '').trim(); if (!task) return { ok: false, field: 'task', error: 'Say what it should do.' }; if (own.all().some((j) => core.ownPlain(j.name) === core.ownPlain(p.name || task.slice(0, 48)))) return { ok: false, field: 'name', error: 'There is already a job with this name. Take another name.' }; if (p.id) store.unsave(p.id); const j = store.save({ name: s.hide(p.name || ''), task: s.hide(task), app: p.app }); s.emit({ at: Date.now(), kind: 'own_list' }); return { ok: true, id: j.id, name: j.name }; },
    remove: (p) => { if (!p.needsAI) { const j = own.by(p.id); const l = j && o.plansOf ? o.plansOf(j.name) : []; const r = own.remove(p); if (r.ok && l.length) o.dropPlans(l); return r; } store.unsave(p.id); s.emit({ at: Date.now(), kind: 'own_list' }); return { ok: true }; },
    run: async (p) => { const ai = p.needsAI ? store.jobs().saved.find((j) => j.id === p.id) : null; if (p.needsAI) return ai ? s.run({ task: ai.task, app: ai.app || '' }) : { ok: false, error: 'This job is not there any more.' }; const j = p.id ? own.by(p.id) : own.called(p.name); if (!j) return { ok: false, error: 'This job is not there any more.' }; return page(p.by && p.by !== 'click' ? start(j, { by: p.by }) : own.begin(j, { values: p.values, by: 'click' })); },
    /** An AI proposes other steps, only when the user asks for it. It gets the list and, where a job got stuck, the words that stood on the screen then. */
    async repair(p) {
      const t = s.think ? s.think() : null; if (!s.who() || !t) return { ok: false, needsKey: true, error: 'This needs an AI. Install Claude Code and sign in (it needs no key), or add a key on the page AI.' }; if (!s.agreed()) return { ok: false, needsYes: true, error: 'First say yes, in SwoopDive\'s window, that your AI may see your screen while a job runs.' };
      const h = p.stuck ? own.stuckAt(p.id) : null; const say = String(p.say || '').trim(); if (!h && !say) return { ok: false, error: 'Say what should be different.' }; const lines = (p.lines || []).map((l) => s.hide(String(l))); if (lines.join('') !== (p.lines || []).join('')) return { ok: false, error: 'A password stands in these steps. Take it out first, so that no AI gets to see it.' };
      s.jot('notice', { text: 'An AI was asked for other steps' }); try { return await core.ownHelp.repair(t.ask, { name: s.hide((own.by(p.id) || {}).name || ''), lines, say: s.hide(say), ...(h ? { stuck: { line: h.line, why: s.hide(h.why) }, seen: s.hide(h.seen) } : {}) }, { platform, more: (l) => quick.parse(l, platform) }); } catch (e) { return { ok: false, error: `The AI did not answer: ${String((e && e.message) || e).slice(0, 200)}` }; }
    },
    record, recordStop, plan, choose: async (p) => (o.choose ? o.choose({ what: p.what === 'folder' ? 'folder' : p.what === 'new' ? 'new' : 'file' }) : { ok: false, error: 'No file can be chosen here.' }),
  };
  return {
    own, words, start, planned, recording, recordStop,
    op: async ({ action, ...p } = {}) => (Object.hasOwn(ops, String(action)) ? ops[action](p) : { ok: false, error: 'unknown request' }), add: (more) => Object.assign(ops, more),
    /** While one runs: a word that ends the waiting for the user, or why nothing else is taken. */
    said(text) { const b = mine(); if (!b || b.own.inner) return null; if (b.own.wait && (READY.test(text) || isGoOn(text))) return 'go'; return b.own.trying ? 'The steps are being tried. Say “stop” to end that.' : `“${b.own.name}” is running. Say “stop” to end it.`; },
    stop() { const b = mine(); if (!b) return; const w = b.own.wait; b.own.wait = null; if (hands) Promise.resolve(hands.call('swoopdive_stop')).catch(() => {}); if (w) w('stop'); },
    wentOn() { const b = mine(); const w = b && b.own.wait; if (w) { b.own.wait = null; w('go'); } }, hands: () => hands,
    /** Those that begin after the start of the computer, one after the other. */
    async boot(up) { const l = own.boot(up); for (const j of l) { const r = own.begin(j, { by: 'start', fixed: true }); if (r.ok) await r.done.catch(() => {}); else s.emit({ at: Date.now(), kind: 'note', text: `“${j.name}” did not start: ${r.error}` }); } return l.length; },
    forget() { waits = null; own.forget(); }, async close() { if (recording()) await rec.stop(); if (hands) await hands.close(); },
  };
}
module.exports = { createOwnHost, NAMED };
