'use strict';
/**
 * The camera of the computer. It is on only for a picture that the AI takes for the user (the line `camera`), and goes off right after it. The window of the settings opens it, as it does the microphone;
 * while it is on, the box beside the work shows what it sees. The picture goes to the AI that does the job, and nowhere else: it is kept in no file, in no history and in no log.
 */
const OFF = 'The camera is turned off in the settings of SwoopDive, on the page Permissions.'; const LATE = 'The camera did not answer.';
/**
 * @param {object} o
 * @param {function} o.page   (event) → the window that opens the camera
 * @param {function} [o.may]  async () → '' or, in words, why the computer does not let us
 * @param {function} [o.on]   () → has the user left it switched on?
 * @param {function} [o.show] (event) → the box beside the work: { kind: 'camera', on, frame?, took? }
 * @param {function} [o.log]  (text)
 */
function createCamera({ page, may = async () => '', on = () => true, show = () => {}, log = () => {}, lateMs = 12000, idleMs = 15000 }) {
  let id = 0; let open = false; let takes = null; let idle = null; let begun = null; let last = 0;
  const shut = (took = false) => { clearTimeout(idle); idle = null; begun = null; if (!open) return; open = false; page({ kind: 'camera', id, on: false }); show({ kind: 'camera', on: false, ...(took ? { took: true } : {}) }); log('The camera is off'); };
  const end = (r) => { if (!takes) return; const t = takes; takes = null; clearTimeout(t.late); shut(!!r.ok); t.done(r); };
  /** On, or why not. Whoever asks while it is being opened waits for the same. */
  function begin() {
    if (begun) return begun; const mine = ++id;
    begun = (async () => { if (!on()) return OFF; const no = await may(); if (no) return no; if (mine !== id || !begun) return LATE; open = true; page({ kind: 'camera', id: mine, on: true }); show({ kind: 'camera', on: true }); log('The camera is on'); return ''; })().catch((e) => String((e && e.message) || LATE));
    begun.then((no) => { if (no && mine === id) begun = null; }); return begun;
  }
  return {
    able: () => !!on(), on: () => open,
    /** The order leaves no doubt: it wakes up while the AI is still reading. When nobody takes a picture it goes off by itself. */
    warm() { if (!on() || open || takes) return; begin().then((no) => { if (!no && open && !takes) { clearTimeout(idle); idle = setTimeout(() => { if (!takes) shut(); }, idleMs); if (idle.unref) idle.unref(); } }); },
    /** One picture → { ok, data, mimeType, width, height } or { ok: false, error }. */
    async look() {
      if (takes) return takes.is; clearTimeout(idle); let done; const is = new Promise((r) => { done = r; }); const t = { done, is, late: null }; takes = t; const no = await begin(); if (takes !== t) return is; if (no) { takes = null; done({ ok: false, error: no }); return is; }
      t.late = setTimeout(() => { if (takes === t) end({ ok: false, error: LATE }); }, lateMs); page({ kind: 'camera', id, take: true }); return is;
    },
    /** From the window: what it took, what it sees at the moment, or why it cannot. */
    took(p) { if (!p || p.id !== id || !takes) return; const data = String(p.data || '').replace(/^data:image\/jpeg;base64,/, ''); end(/^[A-Za-z0-9+/=]{100,}$/.test(data) ? { ok: true, data, mimeType: 'image/jpeg', width: Number(p.width) || 0, height: Number(p.height) || 0 } : { ok: false, error: 'The camera gave no picture.' }); },
    sees(p) { if (!p || p.id !== id || !open) return; const f = String(p.frame || ''); if (f.length < 200000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f)) { last = Date.now(); show({ kind: 'camera', on: true, frame: f }); } },
    failed(p) { if (!p || p.id !== id) return; const e = String(p.error || LATE).slice(0, 200); log(`The camera: ${e}`); if (takes) end({ ok: false, error: e }); else shut(); },
    /** The job is over, or the user stopped it. */
    close() { if (takes) end({ ok: false, error: 'The job is over.' }); else shut(); id++; }, seenAt: () => last,
  };
}
module.exports = { createCamera, OFF };
