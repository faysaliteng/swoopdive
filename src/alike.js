'use strict';
/** A name that was spoken and heard almost right: "count op" for "Count up". */
const plain = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
/** How many letters have to be put in, taken out or changed to come from one to the other; more than `most` is not counted out. */
function apart(a, b, most = 2) {
  if (Math.abs(a.length - b.length) > most) return most + 1; let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; if (Math.min(...row) > most) return most + 1; }
  return row[b.length];
}
const may = (n) => (n < 4 ? 0 : n < 10 ? 1 : 2); // the shorter a word, the sooner another letter makes another word of it
/** How it sounds, roughly and for Latin letters only: "count off" and "count up" are one, "turn off" and "turn on" are two. */
const KINDS = [[/ph/g, 'f'], [/ck/g, 'k'], [/[aeiouy]+/g, 'a'], [/[pbfvw]+/g, 'p'], [/[td]+/g, 't'], [/[kgcq]+/g, 'k'], [/[szx]+/g, 's'], [/[mn]+/g, 'n']];
const sound = (t) => { const x = plain(String(t || '').normalize('NFD').replace(/\p{M}/gu, '')); return /^[a-z]+$/.test(x) ? KINDS.reduce((s, [re, k]) => s.replace(re, k), x) : ''; };
const alike = (a, b) => { const x = plain(a); const y = plain(b); const m = may(Math.min(x.length, y.length)); if (x === y) return false; if (m > 0 && apart(x, y, m) <= m) return true; const s = sound(a); return s.length > 4 && s === sound(b); };
/** The one of these names that was meant, or '': only when a single one is that close and nothing else nearly is. `risky`: what must be said and heard exactly. */
function meantOf(heard, names, risky = () => false) {
  const l = [...new Set(names)].filter((n) => alike(heard, n)); if (l.length !== 1 || risky(l[0])) return ''; return l[0];
}
module.exports = { alike, meantOf };
