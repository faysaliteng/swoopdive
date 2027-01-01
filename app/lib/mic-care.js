'use strict';
/**
 * Looks after the microphone. Without one SwoopDive is deaf, and nobody can tell it so by voice: so it finds out by itself what is wrong, says it in one sentence that stays until it is over, puts
 * right what it can, and notices within two seconds when somebody else has. A microphone that is found muted or switched off is switched on by itself, once, and said. What a person switches off
 * while SwoopDive hears them is meant so: it stays off until the user wants it back, with one press or one sentence. So does the switch for privacy, which goes for all programs: there the first press is
 * the user's word for later times.
 *
 * @param {object} o
 * @param {Function} o.native   (what) → what the computer knows about its microphones ({ do: 'mics' | 'mend' | 'flip' }), or null where there is nobody to ask
 * @param {Function} o.allowed  () → 'granted', 'denied' or 'not-determined'
 * @param {Function} o.ask      () → the system asks the user itself (the Mac, the first time): true or false
 * @param {Function} o.page     (e) → to the window that holds the microphone
 * @param {Function} o.reopen   () → it is opened anew
 * @param {Function} o.wanted   () → whether it should be listening now
 * @param {Function} o.emit     ({ kind: 'mic_trouble', on, text, button })
 * @param {Function} o.settings () → opens the page of the system for it
 * @param {Function} o.hushed   (why) → what the user did not want to read any more; with a value: that is so from now on, also after the next start
 * @param {Function} o.self     () → the user lets it put the microphone right by itself
 * @param {Function} o.agreed   (yes) → the user has turned on the switch for privacy here once; with a value: that is so from now on
 * @param {Function} o.choose   (name) → this one is the user's choice from now on; '': the computer's own
 */
const QUIET = 5; const RATE = 16000;
function createMicCare({ platform = process.platform, native = async () => null, allowed = () => 'granted', ask = null, page = () => {}, reopen = () => {}, wanted = () => true, emit = () => {}, settings = () => {}, choose = async () => ({ ok: true }), hushed = () => '', self = () => false, agreed = () => false, run = null, clock = Date.now, log = () => {}, every = 2000 }) {
  const mac = platform === 'darwin'; const win = platform === 'win32'; const OS = mac ? 'macOS' : win ? 'Windows' : 'This computer'; const tried = new Set(); let trouble = null; let timer = null; let was = ''; let looks = 0; let fixing = null; let closed = false; let hidden = false; // the user does not want to read it any more; it is looked after all the same
  let now = { name: '', names: [], other: false }; let still = 0; const sounded = new Set(); const gates = new Map(); /* between two sentences the computer itself makes this one exactly still: looked at again only after so many seconds */ let told = ''; const quoted = (n) => `“${n}”`;
  const exec = run || ((file, args) => new Promise((yes) => require('child_process').execFile(file, args, { timeout: 8000 }, (e, out) => yes(e ? null : String(out).trim()))));
  const mics = async () => { if (!win) return null; try { const r = await native({ do: 'mics' }); return r && r.ok && Array.isArray(r.mics) ? { mics: r.mics, off: Array.isArray(r.off) ? r.off : [] } : null; } catch (_) { return null; } };
  const same = (a, b) => !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a));
  /** How loud the computer lets it be: 0 is muted; null, nobody knows. */
  async function level(name) {
    if (win) { const m = await mics(); const x = m && (m.mics.find((d) => d.state === 'on' && same(d.name, name)) || m.mics.find((d) => d.usual)); return x ? { loud: x.muted ? 0 : x.loud, id: x.id, muted: x.muted } : null; }
    if (mac) { const v = parseInt(await exec('/usr/bin/osascript', ['-e', 'input volume of (get volume settings)']), 10); return Number.isFinite(v) ? { loud: v } : null; }
    const mute = await exec('pactl', ['get-source-mute', '@DEFAULT_SOURCE@']); const loud = /(\d+)%/.exec((await exec('pactl', ['get-source-volume', '@DEFAULT_SOURCE@'])) || ''); return mute === null && !loud ? null : { loud: /yes|oui|ja|sí|да/i.test(mute || '') ? 0 : loud ? Number(loud[1]) : 100 };
  }
  /** What is wrong, in one sentence, with what can be done about it: { why, text, button, mic }. */
  async function explain({ why, names = [], phone = '', name = '' }) {
    if (why === 'off') {
      const m = await mics(); if (m && m.off.includes('rule')) return { why: 'rule', text: 'I cannot hear you: the administrator of this PC has switched the microphone off for all programs. Only they can change that.' };
      return { why, text: `I cannot hear you: ${OS} does not let me use the microphone.`, button: 'Turn it on' };
    }
    if (why === 'none') {
      const m = await mics(); const off = m && m.mics.find((d) => d.state === 'off'); if (off) return { why: 'disabled', text: `I cannot hear you: the microphone ${quoted(off.name)} is switched off in Windows.`, button: 'Switch it on', mic: off.id };
      const out = m && m.mics.find((d) => d.state === 'unplugged'); if (out) return { why, text: `I cannot hear you: ${quoted(out.name)} is not plugged in. Plug it in, and I hear you at once.` };
      if (phone) return { why: 'phone', text: `I cannot hear you: this computer has no microphone of its own, only ${quoted(phone)}, and I do not take a telephone by myself.`, button: 'Use it', mic: phone };
      return { why, text: 'I cannot hear you: I find no microphone on this computer. Connect one, for example a headset, and I hear you at once.' };
    }
    if (why === 'busy') return { why, text: `I cannot hear you: another program holds the microphone${names.length === 1 ? ` ${quoted(names[0])}` : ''} for itself. Close that program; I try again all the time.` };
    const l = await level(name); if (l && l.loud < 3) return { why: 'muted', text: `I cannot hear you: the microphone${name ? ` ${quoted(name)}` : ''} is ${l.muted || !win ? 'muted' : 'turned down to zero'}.`, button: 'Unmute it', mic: l.id || '' };
    return { why: 'silent', text: `I cannot hear you: the microphone${name ? ` ${quoted(name)}` : ''} gives no sound at all. Many laptops and headsets have a switch or a key that turns it off${mac ? ', and a closed Mac turns its own off' : ''}.` };
  }
  const shown = () => (trouble && !hidden ? { on: true, why: trouble.why, text: trouble.text, button: trouble.button || '', busy: !!fixing } : { on: false });
  const show = () => emit({ kind: 'mic_trouble', ...shown() });
  let turn = 0; async function wrong(x) { const mine = ++turn; const t = await explain(x); if (closed || mine !== turn) return; if (trouble && trouble.text === t.text) { if (x.asked && hidden) { hidden = false; show(); } return; } trouble = t; hidden = !x.asked && hushed() === t.why; log(t.text, t.why); if (!x.asked && alone(t)) { const r = await this0.fix(true); if (closed || trouble !== t) return; if (r.ok) { const late = setTimeout(() => { if (trouble === t) show(); }, 3000); if (late.unref) late.unref(); } /* the sound is there in a moment */ else show(); } else show(); was = await mark(); watch(true); }
  /** May it be put right without asking? Only what was so when it was found: what somebody switched off while they were heard is meant so, and what came back after that too. */
  function alone(t) { const k = `${t.why} ${t.mic || ''}`; if (hidden || !self() || tried.has(k) || (t.why === 'muted' ? sounded.has(now.name) : t.why === 'disabled' ? sounded.size : t.why === 'off' ? !win || !agreed() || sounded.size : true)) return false; tried.add(k); return true; }
  const DID = { muted: 'was muted or turned down. I have turned it up', disabled: 'was switched off. I have switched it on' };
  function fine() { turn++; if (!trouble) return; trouble = null; watch(false); if (hushed()) hushed(''); log('the microphone works again'); show(); }
  /** What the system says about it, as one text: when that changes, somebody has done something. */
  const mark = async () => { const m = await mics(); return JSON.stringify([allowed(), m && m.mics.map((d) => [d.id, d.state, d.muted, d.loud < 3]), m && m.off, platform === 'linux' ? String((await exec('pactl', ['list', 'short', 'sources'])) || '').split('\n').map((x) => x.split('\t')[1]) : '']); };
  function watch(on) { if (!on) { clearInterval(timer); timer = null; return; } if (timer) return; let busy = false; timer = setInterval(async () => { if (busy || fixing || !trouble) return; busy = true; try { const n = await mark(); if (trouble && !fixing && n !== was) { was = n; if (wanted()) reopen(); else fine(); } } finally { busy = false; } }, every); if (timer.unref) timer.unref(); }

  const this0 = {
    /** The window has it open. Whether it gives sound shows itself in a moment. */
    opened(p = {}) { const name = String(p.name || ''); still = 0; now = { name, names: Array.isArray(p.names) ? p.names.map(String) : now.names, other: !!p.other }; if (trouble && !['silent', 'muted'].includes(trouble.why)) fine(); if (p.other && told !== name && name) { told = name; emit({ kind: 'mic_other', text: `I listen through ${quoted(name)}, because ${p.other === 'chosen' ? 'the microphone that you have chosen is not here' : 'the usual microphone did not work'}.` }); } },
    /** It could not be opened. */
    failed(p = {}) { now = { ...now, names: Array.isArray(p.names) ? p.names.map(String) : now.names }; if (p.why) wrong(p); },
    /** Every piece of sound comes by here. A real microphone is never exactly still, not even in a silent room. */
    sound(s) {
      let i = 0; while (i < s.length && s[i] === 0) i++; if (i < s.length) { if (still || trouble) { still = 0; if (trouble) fine(); } if (now.name && !sounded.has(now.name)) sounded.add(now.name); return; }
      still += s.length; if (clock() - looks < 15000 || still < (trouble ? 60 : gates.get(now.name) || QUIET) * RATE) return; still = 0; looks = clock(); page({ kind: 'mic_look', name: now.name, stay: sounded.has(now.name) }); if (platform === 'linux') this.looked({ name: now.name });
    },
    /** The window has looked for one that gives sound. */
    looked({ name = '', sound = false, found = '' } = {}) { looks = 0; if (sound) { gates.set(name, Math.min(600, (gates.get(name) || QUIET) * 6)); return; } if (found) { reopen(); return; } wrong({ why: 'silent', name }); },
    /** Chosen by the user: 'fix'; 'use' with a name or a part of it, '' is the computer's own; 'next', another one; 'pick', exactly this one. Null: no microphone is called that, so something else was meant. */
    async want(what, name = '') {
      if (what === 'fix') return this.fix(); const l = now.names; const low = (t) => t.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); let to = '';
      if (what === 'next') { if (l.length < 2) return { ok: false, error: l.length ? `There is only one microphone here, ${quoted(l[0])}.` : 'I know of no other microphone here.' }; to = l[(l.indexOf(now.name) + 1) % l.length]; }
      else if (name) { const w = low(name).split(' '); const hits = what === 'pick' ? [name] : l.filter((n) => w.every((x) => low(n).includes(x))); if (!hits.length) return null; if (hits.length > 1 && !hits.some((n) => low(n) === low(name))) return { ok: false, error: `I know ${hits.map(quoted).join(' and ')}. Which one?` }; to = hits.find((n) => low(n) === low(name)) || hits[0]; }
      const r = await choose(to); if (r && r.ok === false) return r; told = to; page({ kind: 'mic_forget' }); reopen(); return { ok: true, why: to ? `I listen through ${quoted(to)} now.` : 'I take the microphone that the computer uses.' };
    },
    hide() { if (!trouble) return; hidden = true; hushed(trouble.why); show(); },
    /** The user wants it put right. → { ok, why, error } */
    fix(byItself = false) {
      if (fixing) return fixing; const t = trouble;
      fixing = (async () => {
        if (!byItself) { hidden = false; show(); } if (!t) { if (wanted()) reopen(); const l = await level(now.name); if (l && l.loud < 3) return mend({ why: 'muted', mic: l.id }); return { ok: true, why: now.name ? `I listen through ${quoted(now.name)}. It works.` : 'I have opened the microphone anew.' }; } const r = await mend(t); if (r.ok && !r.waits) { if (t.why === 'off' && win && !byItself) agreed(true); if (byItself) emit({ kind: 'mic_other', text: t.why === 'off' ? 'Windows did not let me use the microphone. I have turned that on again.' : `The microphone${now.name && t.why === 'muted' ? ` ${quoted(now.name)}` : ''} ${DID[t.why]}.` }); } return r;
      })().catch((e) => ({ ok: false, error: String((e && e.message) || e).slice(0, 200) })).then(async (r) => { fixing = null; if (r.ok && !r.waits) { reopen(); was = await mark(); } if (!byItself || !r.ok) show(); return r; });
      return fixing;
    },
    state: () => ({ ...shown(), ...(trouble ? { why: trouble.why } : {}), name: now.name, names: now.names }), names: (l) => { now = { ...now, names: l.map(String) }; }, close() { closed = true; watch(false); },
  }; return this0;
  async function mend(t) {
    if (t.why === 'off') {
      if (win) { const r = await native({ do: 'flip' }); if (r && r.ok) return { ok: true, why: 'The microphone is on. I hear you now.' }; settings(); return { ok: false, error: `Windows did not let me turn on ${r && r.left && r.left.length ? r.left.map(quoted).join(' and ') : 'the switch for the microphone'}. I have opened the page: please turn it on there, and I hear you at once.` }; }
      if (mac && allowed() === 'not-determined' && ask) return (await ask()) ? { ok: true, why: 'I hear you now.' } : { ok: false, error: 'macOS does not let me use the microphone.' };
      settings(); return { ok: true, waits: true, why: `I have opened the page of ${OS}. Turn on the switch beside SwoopDive, and I hear you at once.` };
    }
    if (t.why === 'phone') return this0.want('pick', t.mic);
    if (t.why === 'disabled' || (t.why === 'muted' && win)) { const r = await native({ do: 'mend', mic: t.mic }); return r && r.ok ? { ok: true, why: 'The microphone is on. I hear you now.' } : { ok: false, error: `It did not work: ${(r && r.error) || 'Windows gave no answer'}.` }; }
    if (t.why === 'muted') { const r = mac ? await exec('/usr/bin/osascript', ['-e', 'set volume input volume 80']) : (await exec('pactl', ['set-source-mute', '@DEFAULT_SOURCE@', '0']), await exec('pactl', ['set-source-volume', '@DEFAULT_SOURCE@', '80%'])); return r === null ? { ok: false, error: `${OS} did not take the mute away.` } : { ok: true, why: 'The microphone is on. I hear you now.' }; }
    return { ok: true, why: 'I try the microphone again.' };
  }
}
module.exports = { createMicCare };
