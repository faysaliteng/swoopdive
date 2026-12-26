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
// Words that turn the meaning round are words of their own: who says "volume off" does not mean "Volume up", even where that is the only button like it.
const SURE = new Set('on off up down in out left right yes no not start stop next back more less first last open close show hide all none new old add'.split(' ')); const wordsOf = (t) => String(t || '').normalize('NFKC').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const alike = (a, b) => { const x = plain(a); const y = plain(b); const m = may(Math.min(x.length, y.length)); const l = wordsOf(b); return m > 0 && x !== y && apart(x, y, m) <= m && !wordsOf(a).some((w) => SURE.has(w) && !l.includes(w)); };
/** The one of these names that was meant, or '': only when a single one is that close and nothing else nearly is. `risky`: what must be said and heard exactly. */
function meantOf(heard, names, risky = () => false) {
  const l = [...new Set(names)].filter((n) => alike(heard, n)); if (l.length !== 1 || risky(l[0])) return ''; return l[0];
}
module.exports = { alike, meantOf };
