'use strict';
/**
 * Opens the microphone for the window. The one that the computer uses comes first. When it does not open, it is tried in the plainest way, and then every other one is, so that one broken device
 * or one that another program holds does not make SwoopDive deaf. A microphone made of software, for calls, is never taken, and a telephone only when there is nothing else and the user has chosen it.
 * @param {object} o
 * @param {MediaDevices} o.media
 * @param {Function} o.listen (stream, ms) → whether any sound at all came out of it in that time (a quiet room is sound, too: a real microphone is never exactly still)
 */
const MADE = /SwoopDive Voice|VB-Audio (?:Virtual )?Cable/i; const PHONE = /iphone|ipad/i; const PLAIN = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
/** What the computer itself plays, offered as if it were a microphone: never taken. The same words stand in app/lib/mic-care.js. */
const OWN = /^(?:stereo ?mix\b|mixage st[eé]r[eé]o|mezcla est[eé]reo|missaggio stereo|mix(?:agem)? est[eé]reo|miks stereo|mistura est[eé]reo|стерео ?микшер|стерео ?мікшер|stereo kar[ıi][sş][ıi]m[ıi]|立体声混音|立體聲混音|ステレオ ?ミキサー|스테레오 ?믹스|what (?:u|you) hear|wave ?out ?mix|mono ?mix\b|loopback\b(?! audio)|moni(?:tor|teur) (?:of|von|de|di|van) )/i;
const eq = (a, b) => a === b || (!!a && !!b && (a.startsWith(`${b} (`) || b.startsWith(`${a} (`))); // “X” and “X (Built-in)”: the computer and the page do not always write the same
const clean = (label) => String(label || '').replace(/^(?:Default|Communications|Standard|Kommunikation) - /, '').replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '').trim();
function createMic({ media, listen }) {
  let last = ''; let found = ''; // the one before a call; the one that gave sound when the usual one gave none
  let skip = ''; // it gave no sound: the one that was found is taken for now, also when this one is the user's choice
  const close = (s) => { for (const t of s.getTracks()) t.stop(); }; const label = (s) => { const t = s.getAudioTracks()[0]; return clean(t && t.label); };
  const all = async () => { try { return (await media.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId && !['default', 'communications'].includes(d.deviceId) && !MADE.test(d.label) && !OWN.test(clean(d.label))); } catch (_) { return []; } };
  const one = (d, audio) => media.getUserMedia({ audio: { ...audio, deviceId: { exact: d.deviceId } }, video: false }); const named = (l, n) => l.find((d) => clean(d.label) === n) || l.find((d) => eq(clean(d.label), n)); const names = (l) => [...new Set(l.map((d) => clean(d.label)).filter(Boolean))];
  /**
   * → { stream, name, other }: `other` is 'usual' when the computer's own choice could not be used, 'chosen' when the user's own is not here, 'silent' when it is here and gives no sound. Otherwise it throws { why: 'off' | 'none' | 'busy', names, phone }.
   * `wish`: the name of the one that the user has chosen. Some systems tell the names only after the first one is open: then that is looked for once more.
   */
  async function open({ audio, wish = '' }) {
    let no = null; let usual = ''; let tried = false; const took = (stream, other = '') => { const name = label(stream); last = name; return { stream, name, other: other || (wish && !eq(name, wish) ? (eq(wish, skip) ? 'silent' : 'chosen') : '') }; }; const want = wish && !eq(wish, skip) ? wish : found;
    const mine = async () => { const d = want && !tried && named(await all(), want); if (d) { tried = true; for (const a of [audio, PLAIN]) try { return took(await one(d, a), wish ? '' : 'usual'); } catch (e) { no = e; } } return null; };
    const first = await mine(); if (first) return first;
    for (const a of [audio, PLAIN]) {
      try {
        let s = await media.getUserMedia({ audio: a, video: false }); let n = label(s); if (want && !eq(n, want) && !tried && named(await all(), want)) { close(s); const m = await mine(); if (m) return m; s = await media.getUserMedia({ audio: a, video: false }); n = label(s); }
        if (eq(n, wish) || (!MADE.test(n) && !PHONE.test(n) && !OWN.test(n))) return took(s); usual = n; const l = (await all()).filter((d) => d.label && !PHONE.test(d.label)); const d = l.find((x) => clean(x.label) === last) || l[0];
        if (!d) { if (MADE.test(n)) return took(s); close(s); throw Object.assign(new Error('only a telephone'), { name: 'NotFoundError', phone: PHONE.test(n) ? n : '' }); } close(s); return took(await one(d, a));
      } catch (e) { no = e; if (['NotAllowedError', 'SecurityError', 'NotFoundError'].includes(e.name)) break; }
    }
    if (no.name === 'NotAllowedError' || no.name === 'SecurityError') throw Object.assign(new Error('off'), { why: 'off', names: [] });
    const rest = (await all()).filter((d) => clean(d.label) !== usual && !PHONE.test(d.label)); for (const d of rest) for (const a of [audio, PLAIN]) try { return took(await one(d, a), 'usual'); } catch (_) { /* the next one */ }
    throw Object.assign(new Error('none'), { why: no.name === 'NotFoundError' ? 'none' : 'busy', names: names(rest), phone: no.phone || '' });
  }
  /**
   * The open one gives nothing at all. It is heard once more in the plainest way; when it is really still, the others are tried. → { name, sound, found }: whether this one gives sound after all, or which other one does.
   * `stay`: it has given sound before, so somebody has muted it: then nothing else is tried.
   */
  async function look({ name = last, stay = false } = {}) {
    const l = await all(); const heard = async (d) => { let s = null; try { s = await one(d, PLAIN); return await listen(s, 700); } catch (_) { return false; } finally { if (s) close(s); } };
    const me = named(l, name); if (me && await heard(me)) return { name, sound: true, found: '' }; if (stay) return { name, sound: false, found: '' };
    for (const d of l) if (d !== me && d.label && !PHONE.test(d.label) && await heard(d)) { found = clean(d.label); skip = name; return { name, sound: false, found }; } return { name, sound: false, found: '' };
  }
  /** Something was plugged in or out. Is there a better one now than the open one: the user's own, or the one that the computer has changed to? */
  async function better(wish = '') {
    const l = await all(); if (wish) { const here = !!named(l, wish); if (!here && eq(skip, wish)) skip = ''; return here && !eq(last, wish) && !eq(skip, wish); } let u = ''; try { u = clean(((await media.enumerateDevices()).find((d) => d.kind === 'audioinput' && d.deviceId === 'default') || {}).label); } catch (_) { /* nobody says it */ }
    if (!u || u === last || MADE.test(u) || PHONE.test(u) || OWN.test(u)) return false; found = ''; return true;
  }
  return { open, look, better, names: async () => names(await all()), forget: () => { found = ''; skip = ''; } };
}
if (typeof module !== 'undefined') module.exports = { createMic, clean };
