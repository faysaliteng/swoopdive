'use strict';
/**
 * The way of SwoopDive's voice into a call. Programs that make calls take everything that comes out of a loudspeaker out of their microphone again, so the voice
 * goes past the room: into "SwoopDive Voice", a microphone made of software (native/voice-mac), which is the microphone of the computer while the call goes on.
 * Where there is none, `open` says so, and the loudspeaker is used as before.
 * @param {Function} native () → the helper: { line({ do, … }) }; without `line` this computer has no such way
 */
const NAME = 'SwoopDive Voice';
function createCallLine({ native, usb = () => false }) {
  const OPEN = () => ({ do: 'open', usb: usb() === true }); // `usb`: the user has ticked that the microphone calls itself one with a USB plug; without that some programs do not list it
  let on = false; const ask = async (x) => { try { const n = native(); return n && n.line ? (await n.line(x)) || { ok: false } : { ok: false }; } catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 160) }; } };
  const pcm = (s) => { const b = Buffer.alloc(s.samples.length * 2); for (let i = 0; i < s.samples.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s.samples[i])) * 32767), i * 2); return b.toString('base64'); };
  return {
    on: () => on,
    /** { there, mic, uses }: whether it is installed, the computer's microphone, and those the program with this pid has open. */
    state: (pid = 0) => ask({ do: 'state', pid }),
    async open() { const r = await ask(OPEN()); on = r.ok === true; const there = r.there !== undefined || on ? r.there === true : (await ask({ do: 'state' })).there === true; return { ok: on, there, error: r.error || '' }; } /* it may be there and still not open */,
    /** Resolves as soon as the sound is on its way: { ok, ms }. */
    async say(s) { const x = { do: 'say', pcm: pcm(s), rate: s.rate }; const r = await ask(x); if (r.ok || !on) return r; const b = await ask(OPEN()); return b.ok && on ? ask(x) : r; }, // the helper was started anew and knows nothing of the call: the line is opened again, and the sentence is not lost
    /** Asked every second or two while a call goes on: when the line has gone, it is there again before the next sentence. */
    async keep() { if (!on) return true; const s = await ask({ do: 'state' }); if (s.ok && s.on) return true; const r = await ask(OPEN()); if (!on) { ask({ do: 'close' }); return true; } return r.ok === true; },
    hush() { if (on) ask({ do: 'hush' }); },
    /** Before anything is dialled. A program that was started before the microphone was installed does not know it: when it is named in `text` and not in a call, it is started anew. → { restarted: [names] } */
    async ahead(text, speaks = true) { const f = await ask({ do: 'fresh', text: String(text || '').slice(0, 4000) }); if (speaks) { const r = await ask(OPEN()); on = r.ok === true; } return { ok: on, restarted: Array.isArray(f.restarted) ? f.restarted : [] }; },
    /** On Windows: the microphones it knows, what can be put right with them (mic-care.js), and how loud the loudspeaker is (absent-host.js). */
    mics: (x) => ask(x),
    /** On Windows: the user's own loudspeaker and microphone again, when the sound cable has become the usual one. */
    own: () => ask({ do: 'own' }),
    /** Has this program been running since before the microphone was installed? */
    async older(pid) { return pid ? (await ask({ do: 'state', pid })).older === true : false; },
    /** The tick was changed, or the computer has been started: told at once, so that a program that is opened later lists it. */
    dress: () => ask({ do: 'dress', usb: usb() === true }),
    async close() { if (!on) return; on = false; await ask({ do: 'close' }); },
    /** Does the program of the call listen to it? true, or the name of the microphone it has open instead; null when that cannot be told. */
    async taken(pid) { if (!on || !pid) return null; const { uses } = await ask({ do: 'state', pid }); return !Array.isArray(uses) || !uses.length ? null : uses.some((n) => n.includes(NAME)) ? true : uses[0]; },
  };
}
module.exports = { createCallLine, NAME };
