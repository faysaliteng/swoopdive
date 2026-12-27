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
  const t = String(text || ''); const all = new Map(); for (const s of t) { const b = block(s.codePointAt(0)); if (b >= 0) all.set(b, (all.get(b) || 0) + (isLetter(s) ? 1 : 0.5)); } if (all.size < 2) return t;
  const main = [...all].sort((a, b) => b[1] - a[1])[0][0]; const own = OF[lang];
  return t.replace(/[\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+/g, (w) => {
    const in1 = new Map(); let first = -1; for (const s of w) { const b = block(s.codePointAt(0)); if (b < 0) continue; if (first < 0) first = b; if (isLetter(s)) in1.set(b, (in1.get(b) || 0) + 1); else if (!in1.has(b)) in1.set(b, 0); } if (in1.size < 2) return w;
    const most = Math.max(...in1.values()); const best = [...in1].filter(([, n]) => n === most).map(([b]) => b); return into(w, best.length === 1 ? best[0] : best.includes(own) ? own : best.includes(main) ? main : first);
  });
}
module.exports = { oneScript };
