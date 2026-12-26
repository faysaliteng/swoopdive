'use strict';
/**
 * "Keep it, without an AI", inside of the app: what an AI did in a job is listened to (src/own/keep.js), and when it went well the page has a button that makes plain steps of it.
 * As it was done, with the words the AI wrote itself, it is known only until SwoopDive quits. In the history stands less: there, what did not come from the user's own order is asked for instead.
 */
const LAST = 5; const LONG = 150; // how many jobs are known as they were; the most steps that go into the history
/** `o`: way (src/own/keep.js), hide(text) without the user's secrets, past() → the history, saved() → the saved jobs, table(path) → { names }, choose() → a file, platform, home. */
function createKept(o) {
  const { way, hide, platform = process.platform } = o; const plain = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase(); let last = [];
  /** No secret of the user in it, whatever line it came into: such a step is one for their own hands. */
  const clean = (r) => { const lines = r.lines.map((l) => (hide(l) === l ? l : /^Ask me for /.test(l) ? l.replace(/, usually ".*"$/, '') : 'Wait for me "Type your password"')); const deep = (v) => (typeof v === 'string' ? hide(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v); return { name: hide(r.name), lines: lines.map(hide), notes: deep(r.notes), ...(r.told ? { told: hide(r.told) } : {}) }; };
  const job = (r) => ({ name: r.name, lines: r.lines, marks: r.notes, from: 'kept', ...(r.told ? { told: r.told } : {}) });
  const of = (b) => !!(b && b.trail && !b.away && !b.planned && !b.waits && !b.own);
  return {
    /** An AI begins with a job of the user. */
    begin(b) { if (!b.away && !b.planned && !b.waits && !b.own) b.trail = way.createTrail(); },
    note(b, x) { if (of(b) && !b.quick) b.trail.note(x); },
    /** Is there a button at its end? */
    worth: (b, e) => of(b) && !e.waits && !e.question && !b.held && way.worth(e, b.trail.list()),
    /** The job is over. What the history keeps of it, or null. */
    end(b, { at, message }) {
      const list = b.trail.list(); const make = (sealed) => { try { const r = way.keepOf(list, { order: b.task, said: message, platform, home: o.home, sealed }); return r.ok ? clean(r) : null; } catch (_) { return null; } };
      const full = make(false); if (!full) return null; last = [{ at, task: plain(hide(b.task)), kept: full }, ...last].slice(0, LAST); const s = make(true); b.trail.clear(); return s && s.lines.length <= LONG ? { name: s.name, lines: s.lines, notes: s.notes } : null;
    },
    forget(at) { last = at ? last.filter((x) => x.at !== at) : []; },
    ops: {
      /** `at`: a job in the history; `id`: a saved job that needs an AI, as it went the last time; neither: the one that has just ended. */
      keep: ({ at = 0, id = '' } = {}) => {
        let r = null; if (at) r = (last.find((x) => x.at === at) || {}).kept || (o.past().find((x) => x.at === at) || {}).keep; else if (id) { const j = o.saved().find((x) => x.id === id); if (!j) return { ok: false, error: 'This job is not there any more.' }; const t = plain(j.task); r = (last.find((x) => x.task === t) || {}).kept || (o.past().find((x) => x.keep && plain(x.task) === t) || {}).keep; if (!r) return { ok: false, error: `Run “${j.name}” once more. After it went well, its steps can be kept.` }; } else r = (last[0] || {}).kept;
        return r ? { ok: true, job: job(r) } : { ok: false, error: 'What was done in this job is not known any more. Run it once more, then keep it.' };
      },
      /** A step in which the AI had decided something, or a value from the order: always the same, asked for, or left to the AI. */
      decided: ({ lines = [], notes = [], at = 0, how = 'always', name = '' } = {}) => { const k = { lines: lines.map(String), notes }; const r = name ? way.fix(k, String(name)) : way.decide(k, Number(at), String(how)); return { ok: true, lines: r.lines, marks: r.notes }; },
      /** The same for every row of a table: its columns take the places of what would be asked for. */
      eachRow: async ({ lines = [], notes = [], path = '' } = {}) => { let p = path; if (!p) { const c = await o.choose(); if (!c || !c.ok || !c.path) return { none: true }; p = c.path; } let t; try { t = await o.table(p); } catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 200) }; } const r = way.perRow({ lines: lines.map(String), notes }, p, t.names); return r.why ? { ok: false, error: r.why } : { ok: true, lines: r.lines, marks: r.notes, rows: t.rows.length }; },
    },
  };
}
module.exports = { createKept };
