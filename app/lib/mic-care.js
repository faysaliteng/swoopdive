'use strict';
/**
 * Looks after the microphone. Without one SwoopDive is deaf, and nobody can tell it so by voice: so it finds out by itself what is wrong, says it in one sentence that stays until it is over, puts
 * right what it can, and notices within two seconds when somebody else has. A microphone that is found muted or switched off is switched on by itself, once, and said. What a person switches off
 * while SwoopDive hears them is meant so: it stays off until the user wants it back, with one press or one sentence. So does the switch for privacy, which goes for all programs: there the first press is
 * the user's word for later times. That it works is said only when sound has come out of it.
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
 * @param {Function} o.chosen   () → the name of the one that the user has chosen; '': the computer's own
 * @param {Function} o.stays    (list) → what the user has switched off while they were heard, as short texts; with a value: that is so from now on, also after the next start
 * @param {Function} o.listen   () → listening is turned on where the user has turned it off: { ok, why, error }, `why` only when something has to be fetched first; null, it is on already
 * @param {Function} o.voiced   () → whether it can be talked to at all
 * @param {number} o.proof      so many ms it waits for the first sound before it says whether a repair has helped
 */
const QUIET = 5; const RATE = 16000;
/** What the computer itself plays, offered as if it were a microphone: never listened to and never switched on. The same words stand in app/ui/mic.js. */
const OWN = /^(?:stereo ?mix\b|mixage st[eé]r[eé]o|mezcla est[eé]reo|missaggio stereo|mix(?:agem)? est[eé]reo|miks stereo|mistura est[eé]reo|стерео ?микшер|стерео ?мікшер|stereo kar[ıi][sş][ıi]m[ıi]|立体声混音|立體聲混音|ステレオ ?ミキサー|스테레오 ?믹스|what (?:u|you) hear|wave ?out ?mix|mono ?mix\b|loopback\b(?! audio)|moni(?:tor|teur) (?:of|von|de|di|van) )/i;
/** Clearly a microphone, by the kind that Windows tells or by its name. Only such a one is switched on without asking: on a line there may be anything. */
const SURE = /mi[ck]ro(?:f|ph|\b)|\bmi[ck]s?\b|headset|head ?phone|ear(?:phone|bud|pod)|air ?pods|web ?cam|[ck]amera|hands[- ]?free|микрофон|мікрофон|гарнитур|μικρ|ميكروفون|מיקרופון|माइक|মাইক|麦克风|麥克風|マイク|ヘッドセット|마이크|헤드셋|ไมโครโฟน/i; const LINE = /^(?:line|aux|s\/?p-?dif|digital|ligne|entr[eé]e ligne|l[ií]nea|linha|линей|лін|线路|線路|ライン|라인)/i;
const sure = (d) => [4, 5, 6].includes(d.form) || (![8, 9].includes(d.form) && !LINE.test(d.name) && (SURE.test(d.name) || SURE.test(String(d.name).normalize('NFD').replace(/\p{M}/gu, ''))));
function createMicCare({ platform = process.platform, native = async () => null, allowed = () => 'granted', ask = null, page = () => {}, reopen = () => {}, wanted = () => true, emit = () => {}, settings = () => {}, choose = async () => ({ ok: true }), hushed = () => '', self = () => false, agreed = () => false, chosen = () => '', stays = () => [], listen = null, voiced = () => true, run = null, clock = Date.now, log = () => {}, every = 2000, proof = 3000 }) {
  const mac = platform === 'darwin'; const win = platform === 'win32'; const OS = mac ? 'macOS' : win ? 'Windows' : 'This computer'; const tried = new Set(); let trouble = null; let timer = null; let was = ''; let looks = 0; let fixing = null; let closed = false; let hidden = false; // the user does not want to read it any more; it is looked after all the same
  let now = { name: '', names: [], other: false }; let still = 0; let last = -Infinity; /* when sound came out of it */ let opens = 0; /* so many times it was opened */ const sounded = new Set(); const gates = new Map(); /* between two sentences the computer itself makes this one exactly still: looked at again only after so many seconds */ let told = ''; const quoted = (n) => `“${n}”`;
  const meant = new Set(stays() || []); const keep = () => stays([...meant].slice(-12)); let back = null; /* it could be opened again: that it is heard again is said with the first sound */ let ear = null; let fresh = true; // who waits for the first sound; false: what comes now may still be from the one before
  const exec = (file, args) => (run || ((f, a, more) => new Promise((yes) => require('child_process').execFile(f, a, { timeout: 8000, env: { ...process.env, ...more } }, (e, out) => yes(e ? null : String(out).trim())))))(file, args, { LC_ALL: 'C' }); // pactl says “yes” in the language of the user otherwise
  const mics = async () => { if (!win) return null; try { const r = await native({ do: 'mics' }); return r && r.ok && Array.isArray(r.mics) ? { mics: r.mics, off: Array.isArray(r.off) ? r.off : [] } : null; } catch (_) { return null; } };
  const same = (a, b) => a === b || (!!a && !!b && (a.startsWith(b) || b.startsWith(a) || a.endsWith(` - ${b}`) || b.endsWith(` - ${a}`)));
  /** Is this the one that the computer uses? On a Mac only that one has a volume that can be read and set from here. */
  async function usual(name) { if (!name) return true; if (mac) { let r = null; try { r = await native({ do: 'state' }); } catch (_) { /* nobody says it */ } if (r && r.ok && r.mic) return same(String(r.mic), name); } return !chosen() && !now.other; }
  const source = () => now.id || '@DEFAULT_SOURCE@';
  /** How loud the computer lets it be: 0 is muted; null, nobody knows. */
  async function level(name) {
    if (win) { const m = await mics(); const l = m ? m.mics.filter((d) => d.state === 'on') : []; const x = l.find((d) => d.name === name) || l.find((d) => same(d.name, name)) || (await usual(name) ? l.find((d) => d.usual) : null); return x ? { loud: x.muted ? 0 : x.loud, id: x.id, muted: x.muted } : null; }
    if (!(mac ? await usual(name) : now.id || await usual(name))) return null;
    if (mac) { const v = parseInt(await exec('/usr/bin/osascript', ['-e', 'input volume of (get volume settings)']), 10); return Number.isFinite(v) ? { loud: v } : null; }
    const mute = await exec('pactl', ['get-source-mute', source()]); const loud = /(\d+)%/.exec((await exec('pactl', ['get-source-volume', source()])) || ''); return mute === null && !loud ? null : { loud: /yes/i.test(mute || '') ? 0 : loud ? Number(loud[1]) : 100, set: loud ? Number(loud[1]) : 100 };
  }
  /** What is wrong, in one sentence, with what can be done about it: { why, text, button, mic }. */
  async function explain({ why, names = [], phone = '', name = '', known = null }) {
    if (why === 'off') {
      const m = await mics(); if (m && m.off.includes('rule')) return { why: 'rule', text: 'I cannot hear you: the administrator of this PC has switched the microphone off for all programs. Only they can change that.' };
      return { why, text: `I cannot hear you: ${OS} does not let me use the microphone.`, button: 'Turn it on' };
    }
    if (why === 'none') {
      const m = await mics(); const l = m ? m.mics.filter((d) => !OWN.test(d.name)) : []; const offs = l.filter((d) => d.state === 'off'); const off = offs.find(sure); if (off) return { why: 'disabled', text: `I cannot hear you: the microphone ${quoted(off.name)} is switched off in Windows.`, button: 'Switch it on', mic: off.id, name: off.name, offs: offs.map((d) => d.name) };
      const outs = l.filter((d) => d.state === 'unplugged'); const out = outs.find(sure) || outs.find((d) => ![8, 9].includes(d.form) && !LINE.test(d.name)); const line = offs[0]; if (line && !phone && !out) return { why: 'line', text: `I cannot hear you: I find no microphone on this computer. ${quoted(line.name)} is switched off in Windows. If yours is connected there, switch it on.`, button: 'Switch it on', mic: line.id, name: line.name }; if (out) return { why, text: `I cannot hear you: ${quoted(out.name)} is not plugged in. Plug it in, and I hear you at once.` };
      if (phone) return { why: 'phone', text: `I cannot hear you: this computer has no microphone of its own, only ${quoted(phone)}, and I do not take a telephone by myself.`, button: 'Use it', mic: phone };
      return { why, text: 'I cannot hear you: I find no microphone on this computer. Connect one, for example a headset, and I hear you at once.' };
    }
    if (why === 'busy') return { why, text: `I cannot hear you: another program holds the microphone${names.length === 1 ? ` ${quoted(names[0])}` : ''} for itself. Close that program; I try again all the time.` };
    const l = known || await level(name); if (l && l.loud < 3) return { why: 'muted', text: `I cannot hear you: the microphone${name ? ` ${quoted(name)}` : ''} is ${l.muted || !win ? 'muted' : 'turned down to zero'}.`, button: 'Unmute it', mic: l.id || '', name, set: l.set };
    return { why: 'silent', text: `I cannot hear you: the microphone${name ? ` ${quoted(name)}` : ''} gives no sound at all. Many laptops and headsets have a switch or a key that turns it off${mac ? ', and a closed Mac turns its own off' : ''}.` };
  }
  const shown = () => (trouble && !hidden ? { on: true, why: trouble.why, text: trouble.text, button: trouble.button || '', busy: !!fixing } : { on: false });
  const show = () => emit({ kind: 'mic_trouble', ...shown() });
  let turn = 0; async function wrong(x) {
    const mine = ++turn; const t = await explain(x); if (closed || mine !== turn) return; back = null; if (ear) ear('no'); if (trouble && trouble.text === t.text) { if (x.asked && hidden) { hidden = false; show(); } return; }
    trouble = t; note(t); hidden = !x.asked && hushed() === t.why; log(t.text, t.why); while (fixing) await fixing; if (closed || trouble !== t) return;
    if (alone(t)) { const r = await this0.fix(true); if (closed || trouble !== t) return; if (r.ok) { const late = setTimeout(() => anew(t), 3000); if (late.unref) late.unref(); } /* the sound is there in a moment */ else { show(); if (t.why === 'muted') look(false); } } else show(); was = await mark(); watch(true);
  }
  /** It was put right, and nothing is heard all the same: is it still that, or something else? */
  async function anew(t) { if (closed || trouble !== t) return; if (t.why === 'muted') { const l = await level(now.name); if (closed || trouble !== t) return; if (!l || l.loud >= 3) { looks = clock(); look(false); return; } } show(); }
  /** What goes silent or away while they are heard, somebody has switched off: that is kept over the next start. */
  function note(t) { const heard = (n) => [...sounded].some((s) => same(s, n)); const l = ['muted', 'silent'].includes(t.why) ? (sounded.has(now.name) ? [`muted ${now.name}`] : []) : t.why === 'disabled' ? (t.offs.some(heard) ? t.offs.map((n) => `disabled ${n}`) : []) : t.why === 'off' && sounded.size ? ['off'] : []; const n = meant.size; for (const k of l) meant.add(k); if (meant.size !== n) keep(); }
  const isMeant = (why, name) => [...meant].some((k) => k.startsWith(`${why} `) && same(k.slice(why.length + 1), name));
  /** Sound comes out of this one: what was kept of it is over. */
  function heard(name) { if (!sounded.has(name)) sounded.add(name); if (!meant.size) return; const n = meant.size; for (const k of meant) if (k === 'off' || same(k.slice(k.indexOf(' ') + 1), name)) meant.delete(k); if (meant.size !== n) keep(); }
  /** The user wants it back: what they switched off before does not count any more. */
  function free() { sounded.clear(); tried.clear(); if (meant.size) { meant.clear(); keep(); } }
  /** May it be put right without asking? Only what was so when it was found: what somebody switched off while they were heard is meant so, and what came back after that too. */
  function alone(t) { const k = `${t.why} ${t.mic || ''}`; if (hidden || !self() || tried.has(k) || (t.why === 'muted' ? sounded.has(now.name) || isMeant('muted', now.name) : t.why === 'disabled' ? sounded.size || isMeant('disabled', t.name) : t.why === 'off' ? !win || !agreed() || sounded.size || meant.has('off') : true)) return false; tried.add(k); return true; }
  const DID = { muted: 'was muted or turned down. I have turned it up', disabled: 'was switched off. I have switched it on' };
  /** The message goes. `sure`: because sound comes out of it; only then the window may say that it hears them again. */
  function fine(sure1) { turn++; if (!trouble) return; back = { read: !hidden }; trouble = null; watch(false); if (hushed()) hushed(''); if (sure1) again(); else show(); }
  function again() { const b = back; back = null; log('the microphone works again'); emit({ kind: 'mic_trouble', on: false, ...(b.read ? { works: true } : {}) }); }
  /** Nobody is to be heard now, and something has changed: is what was wrong still so? */
  async function gone(t) { if (t.why === 'muted') { const l = await level(now.name); return !l || l.loud >= 3; } const m = await mics(); if (t.why === 'off') return allowed() === 'granted' && !(m && m.off.length); return !m || !['none', 'disabled', 'line'].includes(t.why) || m.mics.some((d) => d.state === 'on' && !OWN.test(d.name)); }
  /** What the system says about it, as one text: when that changes, somebody has done something. */
  const mark = async () => { const m = await mics(); return JSON.stringify([allowed(), m && m.mics.map((d) => [d.id, d.state, d.muted, d.loud < 3]), m && m.off, platform === 'linux' ? String((await exec('pactl', ['list', 'short', 'sources'])) || '').split('\n').map((x) => x.split('\t')[1]) : '']); };
  function watch(on) { if (!on) { clearInterval(timer); timer = null; return; } if (timer) return; let busy = false; timer = setInterval(async () => { if (busy || fixing || !trouble) return; busy = true; try { const n = await mark(); if (trouble && !fixing && n !== was) { was = n; if (wanted()) reopen(); else { const t = trouble; if (await gone(t) && trouble === t) fine(false); } } } finally { busy = false; } }, every); if (timer.unref) timer.unref(); }

  /** Resolves with true at the first sound, with false when none comes in time or something else turns out to be wrong. */
  const comes = () => new Promise((yes) => { const end = (v) => { clearTimeout(over); if (ear === end) ear = null; yes(v); }; const over = setTimeout(() => end(false), proof); ear = end; });
  /** It is asked whether another one gives sound. `stay`: this one was heard before, so somebody has muted it: nothing else is tried. */
  function look(stay) { page({ kind: 'mic_look', name: now.name, stay }); if (platform === 'linux') this0.looked({ name: now.name }); }
  /** Nothing at all comes out of it. First the computer is asked whether it is muted: that is put right, or said, before another one is taken. */
  async function silent() { const { name } = now; let l = null; try { l = await level(name); } catch (_) { /* then nobody knows */ } if (closed || name !== now.name || !looks) return; if (l && l.loud < 3) { looks = 0; wrong({ why: 'silent', name, known: l }); } else look(sounded.has(name) || isMeant('muted', name)); }
  /** What a repair has come to, as it is: `r.did` is what was changed. */
  async function truth(r, t, sound, open = () => true) {
    if (!sound) return { ok: true, why: r.did ? `${r.did} Press the button and talk to me.` : t ? 'Press the button and talk to me, then I try it again.' : voiced() ? 'I listen only while you press the button or the key, so I cannot tell now whether it works. Say or type “turn on your microphone”, and I listen for my name all the time.' : 'Talking to me is turned off. Type “turn on your microphone”, and I listen.' };
    const came = await sound; if (came === true) return { ok: true, why: r.did ? `${r.did} I hear you now.` : now.name ? `I listen through ${quoted(now.name)}. It works.` : 'The microphone works, I hear you.' };
    if (mac && allowed() === 'not-determined') return { ok: true, why: 'macOS asks you whether I may use the microphone. Allow it there, and I hear you.' };
    if (trouble && (trouble !== t || !r.did || came === 'no')) return { ok: false, error: trouble.text }; const of = now.name ? ` ${quoted(now.name)}` : ''; return r.did ? { ok: true, why: `${r.did} But no sound comes out of it yet.` } : !open() ? { ok: true, why: `I open the microphone${of} again, that takes a moment.` } : { ok: false, error: `The microphone${of} is open, but no sound comes out of it yet.` };
  }
  /** How it is, in one sentence. Nothing is opened, turned up or turned on for that, and nothing that the user has switched off is forgotten. */
  async function how() {
    if (trouble) return trouble.text; const { name } = now; const live = wanted() && clock() - last < 2000; const through = name ? ` through ${quoted(name)}` : ''; if (!live) {
      const m = await mics(); if (allowed() === 'denied' || (m && m.off.length)) return (await explain({ why: 'off' })).text; if (m && m.mics.length && !m.mics.some((d) => d.state === 'on' && !OWN.test(d.name))) return (await explain({ why: 'none' })).text; const l = await level(name); if (trouble) return trouble.text; if (l && l.loud < 3) return (await explain({ why: 'silent', name, known: l })).text;
      if (!wanted()) return (await truth({}, null, null)).why; return sounded.has(name) ? `I listen${through}.` : `I listen${through}, but no sound has come out of ${name ? 'it' : 'the microphone'} yet.`;
    }
    return `I hear you.${name ? ` I listen${through}.` : ''}`;
  }
  /** The names of all that are there, and which one the computer uses: from the window that has opened one, otherwise from the computer. */
  async function known() { if (now.names.length) return { l: now.names, at: now.name }; let r = null; try { r = await native({ do: 'mics' }); } catch (_) { /* nobody says it */ } const l = ((r && r.ok && Array.isArray(r.mics) && r.mics) || []).filter((d) => !['off', 'unplugged'].includes(d.state) && !OWN.test(d.name)); return { l: l.map((d) => String(d.name)), at: chosen() || (l.find((d) => d.usual) || { name: '' }).name }; }

  const this0 = {
    /** The window has it open. Whether it gives sound shows itself in a moment. */
    opened(p = {}) { const name = String(p.name || ''); still = 0; fresh = true; opens++; now = { name, id: String(p.id || ''), names: Array.isArray(p.names) ? p.names.map(String) : now.names, other: !!p.other }; if (trouble && !['silent', 'muted'].includes(trouble.why)) fine(false); if (p.other && told !== name && name) { told = name; emit({ kind: 'mic_other', text: `I listen through ${quoted(name)}, because ${p.other === 'chosen' ? 'the microphone that you have chosen is not here' : p.other === 'silent' ? 'the microphone that you have chosen gives no sound' : 'the usual microphone did not work'}.` }); } },
    /** It could not be opened. */
    failed(p = {}) { now = { ...now, names: Array.isArray(p.names) ? p.names.map(String) : now.names }; if (p.why) wrong(p); },
    /** Every piece of sound comes by here. A real microphone is never exactly still, not even in a silent room. */
    sound(s) {
      let i = 0; while (i < s.length && s[i] === 0) i++; if (i < s.length) { still = 0; last = clock(); if (trouble) fine(true); else if (back) again(); heard(now.name); if (ear && fresh) ear(true); return; }
      still += s.length; if (clock() - looks < 15000 || still < (trouble ? 60 : gates.get(now.name) || QUIET) * RATE) return; still = 0; looks = clock(); silent();
    },
    /** The window has looked for one that gives sound. */
    looked({ name = '', sound = false, found = '' } = {}) { looks = 0; if (sound) { gates.set(name, Math.min(600, (gates.get(name) || QUIET) * 6)); return; } if (found) { reopen(); return; } wrong({ why: 'silent', name }); },
    /** Chosen by the user: 'state' only looks and says how it is; 'fix'; 'use' with a name or a part of it, '' is the computer's own; 'next', another one; 'pick', exactly this one. Null: no microphone is called that, so something else was meant. */
    async want(what, name = '') {
      if (what === 'state') return { ok: true, why: await how() }; if (what === 'fix') return this.fix(); if (what === 'on') return this.on(); const { l, at } = await known(); const low = (t) => t.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); let to = '';
      if (what === 'next') { if (l.length < 2) return { ok: false, error: l.length ? `There is only one microphone here, ${quoted(l[0])}.` : 'I know of no other microphone here.' }; to = l[(l.indexOf(at) + 1) % l.length]; }
      else if (name) { const w = low(name).split(' '); const hits = what === 'pick' ? [name] : l.filter((n) => w.every((x) => low(n).includes(x))); if (!hits.length) return null; if (hits.length > 1 && !hits.some((n) => low(n) === low(name))) return { ok: false, error: `I know ${hits.map(quoted).join(' and ')}. Which one?` }; to = hits.find((n) => low(n) === low(name)) || hits[0]; }
      const r = await choose(to); if (r && r.ok === false) return r; told = to; page({ kind: 'mic_forget' }); const sound = wanted() && to ? comes() : null; fresh = !sound; reopen(); if (!to) return { ok: true, why: 'I take the microphone that the computer uses.' }; if (!sound) return { ok: true, why: `I take ${quoted(to)} from now on, as soon as I listen.` };
      const v = await sound; const heard1 = v === true; const came = fresh; fresh = true; if (!came) return v === 'no' && trouble ? { ok: false, error: trouble.text } : { ok: true, why: `I change to ${quoted(to)}, that takes a moment.` }; /* a headset without a cable may need longer */ if (now.name && !same(now.name, to)) return { ok: false, error: `${quoted(to)} cannot be used now. I listen through ${quoted(now.name)}.` }; return { ok: true, why: heard1 ? `I listen through ${quoted(to)} now.` : `I have changed to ${quoted(to)}, but no sound comes out of it yet.` };
    },
    /** “Turn on your microphone”: what is wrong with it is put right; where the user has turned the listening off, that is turned on. */
    async on() { const r = trouble || !listen ? null : await listen(); if (!r) return this.fix(); if (r.ok === false || r.why) return r; const f = await this.fix(); return f.ok ? { ...f, why: `I listen for my name now. ${f.why}` } : f; },
    /** The user has turned the voice or the listening off: then nobody has to read that it hears nothing. */
    off() { if (wanted()) return; turn++; back = null; if (!trouble) return; trouble = null; watch(false); show(); },
    hide() { if (!trouble) return; hidden = true; hushed(trouble.why); show(); },
    /** The user wants it put right. → { ok, why, error } */
    fix(byItself = false) {
      if (fixing) return fixing; const t = trouble;
      fixing = (async () => {
        await null; if (!byItself) { hidden = false; free(); show(); } if (!t) { const l = await level(now.name); return l && l.loud < 3 ? mend({ why: 'muted', mic: l.id, set: l.set }) : { ok: true }; }
        const r = await mend(t); if (r.ok && !r.waits) { if (t.why === 'off' && win && !byItself) agreed(true); if (byItself) emit({ kind: 'mic_other', text: t.why === 'off' ? 'Windows did not let me use the microphone. I have turned that on again.' : `The microphone${t.name ? ` ${quoted(t.name)}` : ''} ${DID[t.why]}.` }); } return r;
      })().catch((e) => ({ ok: false, error: String((e && e.message) || e).slice(0, 200) })).then(async (r) => { if (r.ok && !r.waits) { const sound = wanted() && !byItself ? comes() : null; const n = opens; reopen(); if (!byItself) r = await truth(r, t, sound, () => opens !== n); was = await mark(); } fixing = null; if (!byItself || !r.ok) show(); if (!byItself && r.ok && t && !r.waits) anew(t); return r; });
      return fixing;
    },
    state: () => ({ ...shown(), ...(trouble ? { why: trouble.why, text: trouble.text } : {}), name: now.name, names: now.names }), list: async () => (await known()).l, names: (l) => { now = { ...now, names: l.map(String) }; }, close() { closed = true; watch(false); },
  }; return this0;
  async function mend(t) {
    if (t.why === 'off') {
      if (win) {
        const r = await native({ do: 'flip' }); const left = (r && Array.isArray(r.left) && r.left) || []; const m = r && !r.ok && !left.length ? await mics() : null; if ((r && r.ok) || (m && !m.off.length)) return { ok: true, did: 'Windows lets me use the microphone now.' };
        settings(); return { ok: false, error: `${left.length ? `Windows did not let me turn on ${left.map(quoted).join(' and ')}` : 'I could not turn on the switch for the microphone in Windows myself'}. I have opened the page: please turn it on there, and I hear you at once.` };
      }
      if (mac && allowed() === 'not-determined' && ask) return (await ask()) ? { ok: true, did: 'macOS lets me use the microphone now.' } : { ok: false, error: 'macOS does not let me use the microphone.' };
      settings(); return { ok: true, waits: true, why: `I have opened the page of ${OS}. Turn on the switch beside SwoopDive, and I hear you at once.` };
    }
    if (t.why === 'phone') { const r = await this0.want('pick', t.mic); return r.ok ? { ...r, waits: true } : r; }
    if (['disabled', 'line'].includes(t.why) || (t.why === 'muted' && win)) { const r = await native({ do: 'mend', mic: t.mic }); return r && r.ok ? { ok: true, did: t.why === 'muted' ? 'I have turned the microphone up.' : 'I have switched the microphone on.' } : { ok: false, error: `It did not work: ${(r && r.error) || 'Windows gave no answer'}.` }; }
    if (t.why === 'muted') { // a volume that the user has set is left as it is, where it is not nearly nothing
      const r = mac ? await exec('/usr/bin/osascript', ['-e', 'set volume input volume 80']) : (await exec('pactl', ['set-source-mute', source(), '0']), t.set >= 20 ? '' : await exec('pactl', ['set-source-volume', source(), '80%'])); const l = r === null ? null : await level(now.name); return r === null || (l && l.loud < 3) ? { ok: false, error: `${OS} did not take the mute away.` } : { ok: true, did: 'I have turned the microphone up.' };
    }
    return { ok: true };
  }
}
module.exports = { createMicCare, OWN };
