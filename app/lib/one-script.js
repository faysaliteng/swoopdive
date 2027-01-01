'use strict';
/**
 * The scripts of India stand in Unicode one beside the other, each letter at the same place of its own block. A part that listens in many languages sometimes takes a sign out of the neighbour's block: "ন্যাচারাল"
 * with a Hindi ā in it looks broken and is no word that anybody could find. Here such a word is put into the one script that it is meant to be in. Whole words of another script stay: people do mix languages.
 */
const FIRST = 0x0900; const LAST = 0x0d7f; const SIZE = 0x80; const SHARED = new Set([0x0964, 0x0965]); // the danda and the double danda belong to all of them
const block = (c) => (c < FIRST || c > LAST || SHARED.has(c) ? -1 : Math.floor((c - FIRST) / SIZE)); const BENGALI = 1;
/** Letters that one of them has not, by their place in the block: what is written instead. */
const INSTEAD = { [BENGALI]: { 0x04: 'অ', 0x0d: 'এ', 0x0e: 'এ', 0x11: 'অ', 0x12: 'ও', 0x29: 'ন', 0x31: 'র', 0x33: 'ল', 0x34: 'ল', 0x35: 'ব', 0x45: '্যা', 0x46: 'ে', 0x49: 'া', 0x4a: 'ো', 0x50: 'ওঁ' }, 0: { 0x4e: 'त्', 0x57: '' } };
const isLetter = (s) => /^\p{L}$/u.test(s);
function into(word, b) {
  let r = ''; for (const s of word) { const c = s.codePointAt(0); const of = block(c); if (of < 0 || of === b) { r += s; continue; } const at = (c - FIRST) % SIZE; const has = (INSTEAD[b] || {})[at]; if (has !== undefined) { r += has; continue; } const t = String.fromCodePoint(FIRST + b * SIZE + at); r += /\p{Cn}/u.test(t) ? '' : t; } return r.normalize('NFC');
}
/** `lang`: the language the user has chosen, which decides where a word is half and half. */
const OF = { hi: 0, mr: 0, ne: 0, bn: 1, as: 1, pa: 2, gu: 3, or: 4, ta: 5, te: 6, kn: 7, ml: 8 };
function oneScript(text, lang = '') {
  let t = untangled(unarabic(String(text || ''), lang)); if (OF[lang] !== undefined && !lettersOf[lang]) t = t.replace(/[\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+/g, (w) => into(w, OF[lang])); const all = new Map(); for (const s of t) { const b = block(s.codePointAt(0)); if (b >= 0) all.set(b, (all.get(b) || 0) + (isLetter(s) ? 1 : 0.5)); } if (all.size < 2) return t;
  const main = [...all].sort((a, b) => b[1] - a[1])[0][0]; const own = OF[lang];
  return t.replace(/[\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+/g, (w) => {
    const in1 = new Map(); let first = -1; for (const s of w) { const b = block(s.codePointAt(0)); if (b < 0) continue; if (first < 0) first = b; if (isLetter(s)) in1.set(b, (in1.get(b) || 0) + 1); else if (!in1.has(b)) in1.set(b, 0); } if (in1.size < 2) return w;
    const most = Math.max(...in1.values()); const best = [...in1].filter(([, n]) => n === most).map(([b]) => b); return into(w, best.length === 1 ? best[0] : best.includes(own) ? own : best.includes(main) ? main : first);
  });
}

/**
 * Latin letters inside a word of India ("ম্ানেজাr"), and its signs inside an English one ("sেting"): the part that knows most languages writes sign by sign and falls from one alphabet into the other. The word is put
 * into the one that most of it is written in. An English name with an ending behind it ("Facebookে") is no such word: people write that.
 */
const LATIN = { 0x01: 'n', 0x02: 'n', 0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ri', 0x0f: 'e', 0x10: 'ai', 0x13: 'o', 0x14: 'au', 0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'n', 0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x2a: 'p', 0x2b: 'f', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x32: 'l', 0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h', 0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ri', 0x47: 'e', 0x48: 'ai', 0x4b: 'o', 0x4c: 'au' };
const SIGN = { a: 0x3e, i: 0x3f, u: 0x41, e: 0x47, o: 0x4b }; const FREE = { a: 0x06, i: 0x07, u: 0x09, e: 0x0f, o: 0x13 }; const SOUND = { b: 0x2c, c: 0x15, d: 0x21, f: 0x2b, g: 0x17, h: 0x39, j: 0x1c, k: 0x15, l: 0x32, m: 0x2e, n: 0x28, p: 0x2a, q: 0x15, r: 0x30, s: 0x38, t: 0x1f, v: 0x2d, w: 0x2c, y: 0x2f, z: 0x1c };
/** Punjabi and its neighbours are written in Arabic letters, too, and the part with the most languages mixes both in one word ("ਤੁਹਾڈے"). Such a word is put into the letters of India; one that is all Arabic stays, it can be read. */
const ARABIC = { 'ا': 'V\u003e', 'آ': 'V\u003e', 'ب': '\u002c', 'پ': '\u002a', 'ت': '\u0024', 'ٹ': '\u001f', 'ث': '\u0038', 'ج': '\u001c', 'چ': '\u001a', 'ح': '\u0039', 'خ': '\u0016', 'د': '\u0026', 'ڈ': '\u0021', 'ذ': '\u001c', 'ر': '\u0030', 'ڑ': '\u0021', 'ز': '\u001c', 'ژ': '\u001c', 'س': '\u0038', 'ش': '\u0036', 'ص': '\u0038', 'ض': '\u001c', 'ط': '\u0024', 'ظ': '\u001c', 'ع': 'V\u003e', 'غ': '\u0017', 'ف': '\u002b', 'ق': '\u0015', 'ک': '\u0015', 'ك': '\u0015', 'گ': '\u0017', 'ل': '\u0032', 'م': '\u002e', 'ن': '\u0028', 'ں': 'S\u0002', 'و': 'V\u004b', 'ہ': '\u0039', 'ه': '\u0039', 'ھ': 'S\u004d\u0039', 'ی': 'V\u0040', 'ي': 'V\u0040', 'ے': 'V\u0047', 'ئ': 'V\u0040' };
function unarabic(t, lang) { const all = OF[lang] !== undefined && [...t].some(isIndian); // both alphabets in one sentence of a language that they have chosen
  return t.replace(/[\u0620-\u06ff\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+/g, (w) => {
    if (!/[\u0620-\u06ff]/.test(w)) return w; const first = [...w].find(isIndian); if (!first && !all) return w; const b = OF[lang] === undefined ? block(first.codePointAt(0)) : OF[lang];
    let r = ''; for (const s of w) { const a = ARABIC[s]; if (!a) { r += /[\u0620-\u06ff]/.test(s) ? '' : s; continue; } if (a[0] === 'S') { r += [...a.slice(1)].map((x) => sign(b, x.codePointAt(0))).join(''); continue; } if (a[0] === 'V') { const at = a.codePointAt(1); r += r && isLetter([...r].at(-1)) ? sign(b, at) : sign(b, { 0x3e: 0x06, 0x4b: 0x13, 0x40: 0x08, 0x47: 0x0f }[at]); continue; } r += sign(b, a.codePointAt(0)); }
    return into(r, b);
  });
}
const sign = (b, at) => String.fromCodePoint(FIRST + b * SIZE + at); const isIndian = (s) => block(s.codePointAt(0)) >= 0;
function untangled(t) {
  const out = t.replace(/[A-Za-z\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+/g, (w) => {
    const runs = w.match(/[A-Za-z]+|[^A-Za-z]+/g); if (runs.length < 2) return w; const first = /[A-Za-z]/.test(runs[0]); if (runs.length === 2 && (first ? runs[0].length > 1 : runs[1].length > 2)) return w;
    const latin = (w.match(/[A-Za-z]/g) || []).length; const theirs = [...w].filter((s) => isIndian(s) && isLetter(s)).length;
    if (latin > theirs) return [...w].map((s) => (isIndian(s) ? LATIN[(s.codePointAt(0) - FIRST) % SIZE] || '' : s)).join('');
    const b = block([...w].find((s) => isIndian(s) && isLetter(s)).codePointAt(0)); let r = ''; for (const s of w) { const l = s.toLowerCase(); if (l === 'x') r += sign(b, 0x15) + sign(b, 0x4d) + sign(b, 0x38); else if (SOUND[l]) r += sign(b, SOUND[l]); else if (SIGN[l]) r += sign(b, r && isLetter([...r].at(-1)) ? SIGN[l] : FREE[l]); else r += s; } return r;
  });
  return out.replace(/\u09cd\u09be/g, '\u09cd\u09af\u09be').replace(/([\u094d\u09cd\u0a4d\u0acd\u0b4d\u0bcd\u0c4d\u0ccd\u0d4d])(?=[\u093e-\u094c\u09be-\u09cc\u0a3e-\u0a4c\u0abe-\u0acc\u0b3e-\u0b4c\u0bbe-\u0bcc\u0c3e-\u0c4c\u0cbe-\u0ccc\u0d3e-\u0d4c])/g, ''); // a sign for “no vowel” with a vowel behind it: in Bengali the y between them is what was meant (“ম্যানেজার”)
}

/**
 * Bengali and Hindi sound alike to a machine, all the more when English words stand between: Bengali is then written down in Hindi letters ("पासवर्ड मैनेजर थेके देखे नाओ"). The small words tell which one it was.
 * Only words that the other language does not have in the same sound.
 */
const same = (w) => w.replace(/\u09df|\u09af\u09bc/g, 'য').replace(/\u095f|\u092f\u093c/g, 'य').replace(/[\u0901\u0981]/g, ''); const words = (l, b) => new Set(l.split(' ').map((w) => same(into(w, b))));
const BN = words('আমি আমার আমাকে আমাদের আমরা তুমি তোমার তোমাকে তোমাদের আপনি আপনার আপনাকে এটা এটাকে ওটা সেটা কোনটা এইটা কেন কোথায় কখন কিভাবে কেমন থেকে থাকে জন্য সাথে সঙ্গে আছে আছো আছি নেই নাই ছিল ছিলাম হবে হয়েছে হয়ে গেছে গেলে দাও দেন নাও নেন যাও পাঠাও দেখাও শোনাও বানাও লেখো বলো একটা একটু দুইটা আরেকটা এখন এখানে ওখানে সেখানে আজকে কালকে এবং তারপর তারপরে তাহলে তাই চাই ভালো খারাপ করছি করছে করছো করেছি করেছে করেছো করবে করব করবো করবেন করেন নিজের নিজেই ওর ওকে তার তাকে যেটা সেই এই কিছু কোনো সব মধ্যে উপরে নিচে ভাই বন্ধু ধন্যবাদ আর দুই এগারো বারো তেরো চোদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ একশো', BENGALI); for (const w of ['সেই', 'এই', 'সব', 'ভাই', 'তার', 'নেই']) BN.delete(same(w));
const HI = words('है हैं हूँ हूं हो था थी थे में मैं हम का को ने और यह यहां यहाँ वह वहां वहाँ मेरा मेरी मेरे मुझे तुम तुम्हारा तुम्हारी तुम्हारे आप आपका आपकी आपके क्या क्यों कहां कहाँ कैसे नहीं नही करो करना करें करता करती करते रहा रही रहे दो लो जाओ खोलो बोलो देखो वाला वाली वाले भी अब कुछ बहुत चाहिए गया गयी गई अपना अपनी अपने दीजिए कीजिए लिखो भेजो बताओ दिखाओ लिए इसे उसे इसका उसका', 0);
const ENDS = /[\u0995-\u09b9\u09dc-\u09df]\u09c7র$|গুলো$|গুলি$|[\u0995-\u09b9]টা$|চ্ছি$|চ্ছে$|লাম$/;
/** 'bn' or 'hi' when the text is written in the letters of the other one, else ''. `home`: what they spoke before, or want to be answered in; it decides where little speaks for either. */
function meant(text, home = '') { const { bn, hi, hindi, none } = signs(text, home); return none ? '' : hindi ? (bn > hi ? 'bn' : '') : (hi > bn && hi > 1 ? 'hi' : ''); }
/** How many words speak for the one and for the other. */
function signs(text, home = '') {
  const all = String(text || '').match(/[\u0900-\u0963\u0970-\u097f]+|[\u0980-\u09e3\u09f0-\u09ff]+/g) || []; if (!all.length) return { bn: 0, hi: 0, hindi: false, none: true }; const hindi = all.filter((w) => block(w.codePointAt(0)) === 0).length * 2 > all.length;
  let bn = home === 'bn' ? 1 : 0; let hi = home === 'hi' ? 1 : 0; for (const w of all) { const b = same(into(w, BENGALI)); if (BN.has(b)) bn++; else if (ENDS.test(b)) bn += 0.5; if (HI.has(same(into(w, 0)))) hi++; }
  return { bn, hi, hindi, none: false };
}
/** Too little speaks for the language that it was written in: it is worth being read once more as the other one, and `better` says which of the two readings has more words that are any. */
function doubtful(text, home = '') { const { bn, hi, hindi, none } = signs(text); if (none) return ''; const [own, other, to] = hindi ? [hi, bn, 'bn'] : [bn, hi, 'hi']; return other > own || (own < 2 && (home === to || other > 0 || (!home && String(text).trim().split(/\s+/).length > 2))) || (hindi && home === to && own < 3) ? to : ''; }
function better(first, second, to, home = '') { const a = signs(first); const b = signs(second); const was = to === 'bn' ? a.hi : a.bn; const is = to === 'bn' ? b.bn : b.hi; return is > was || (is === was && home === to) ? second : first; }
const lettersOf = { bn: BENGALI, hi: 0 }; /** The whole text in the letters of this language. */
const inLetters = (text, lang) => (lettersOf[lang] === undefined ? text : String(text).replace(/[\u0900-\u0963\u0966-\u09ff]+/g, (w) => into(w, lettersOf[lang])));
/**
 * A part that writes sign by sign can fall into a circle and write one thing without an end: `etu, "a" "a" "a" "a" …` instead of a Bengali sentence (seen on Linux, 31 Dec 2026). The one to four words that
 * stand there at least five times in a row, or ''. People do say "no no no no no": whether it was that only a second hearing tells.
 */
function circles(text) {
  const w = String(text || '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []; for (let k = 1; k <= 4; k++) for (let i = 0, run = 0; i + k < w.length; i++) { run = w[i] === w[i + k] ? run + 1 : 0; if (run >= 4 * k) return w.slice(i, i + k).join(' '); } return '';
}
/** "Stop! Stop! Stop! Stop! Stop!": whoever shouts a word like that, `is(word)`, wants it at once, and a second hearing would only count it differently. The text with that word once in place of the row ("Hey Alex, stop"), or ''. */
function shouted(text, is) {
  const w = [...String(text || '').matchAll(/[\p{L}\p{M}\p{N}]+/gu)]; const same = (a, b) => w[a][0].toLowerCase() === w[b][0].toLowerCase();
  for (let k = 1; k <= 4; k++) for (let i = 0, run = 0; i + k < w.length; i++) { run = same(i, i + k) ? run + 1 : 0; if (run < 4 * k) continue; const from = i - run + 1; let to = i + k; while (to + 1 < w.length && same(to + 1, to + 1 - k)) to++; const end = (n) => w[n].index + w[n][0].length; const one = text.slice(w[from].index, end(from + k - 1)); return is(one) ? (text.slice(0, w[from].index) + one + text.slice(end(to))).trim() : ''; } return '';
}
/** One thing said over and over and nothing else, as often as somebody has breath for: what it is, else ''. A machine that goes in circles does not end so soon. */
const again = (t) => { const w = String(t || '').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []; for (let k = 1; k <= 4; k++) if (w.length >= 4 * k && w.length <= 12 * k && w.every((x, i) => x === w[i % k])) return w.slice(0, k).join(' '); return ''; };
/** What counts of two or three hearings of the same sound, the first of which went in circles: the first one that does not; else what was heard twice alike, if it is made of words, however often each of them counted it; else nothing. */
function outOf(heard) { const free = heard.find((t) => t && !circles(t)); if (free) return free; const bare = (t) => (String(t).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' '); const twice = heard.find((t, i) => t && heard.some((o, j) => j > i && (bare(o) === bare(t) || (again(t) && again(o) === again(t))))); return twice && circles(twice).split(' ').some((x) => [...x].length > 1) ? twice : ''; }

/** Asked for no language, the model says first which one it hears, and its engine takes that away. Not always: on Windows, on Linux and on Intel Macs "language German. Schreib bitte …" came out as if somebody had said it
 * (1 January 2027). { name, text } of such a hearing, or null. What a person says begins with a capital or ends with a stop: "Language German." stays. */
function labelled(text) { if (/^\s*language\s*$/.test(String(text || ''))) return { name: 'None', text: '' }; /* it broke off there: nothing was said */ const m = /^\s*language ([A-Z][a-z]+)(?![\p{L}\p{M}\p{N}'’-])[\s.,:;।。，、]*/u.exec(String(text || '')); return m ? { name: m[1], text: text.slice(m[0].length) } : null; }

module.exports = { circles, shouted, outOf, labelled, oneScript, meant, inLetters, doubtful, better, signs };
