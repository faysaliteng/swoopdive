'use strict';
/**
 * What the screen itself says about how something is done, answered at the right moment with the one line of the hands that does it. A model
 * reads the whole list of lines once at the beginning and goes key by key all the same; said beside the screen where it counts, it takes it.
 */
/** Words of a page, a game, a plan of a building, a presentation: the arrow keys do something here. */
const ARROWS = /\b(?:arrow|cursor|direction(?:al)?) keys?\b|\bwasd\b|[←↑→↓⬅⬆➡⬇](?:[\s,/+|·-]*[←↑→↓⬅⬆➡⬇]){2,}|pfeiltasten|touches (?:fléchées|directionnelles)|teclas (?:de (?:flechas?|dirección|direção|setas?)|direccionales|direcionais)|(?:flechas del|setas do) teclado|tasti (?:freccia|direzionali)|frecce (?:direzionali|della tastiera)|pijl(?:tjes)?toetsen|strzałk(?:i|ami|ach)|стрелк(?:и|ами|ах)|yön tuşları|ok tuşları|矢印キー|方向キー|方向键|方向鍵|방향키|화살표 ?키|أسهم|مفاتيح الاتجاه|तीर (?:कुंजी|कुंजियों)/iu;
/** Something without a name is told with its place: only then a line can say where it begins and where it goes. */
const THING = /^[+~>]? ?(?:[a-z]+ )*(?:box|round) \d+x\d+/;
const LEAD = 'Something here is led with the arrow keys. Never key by key, that is too slow: one line does all of it, round what is in its way, and goes on by itself when the next one comes up: steer <x y of what moves> > <x y of what it has to reach>. Only in a table, a list or a menu, or to leaf through pages, use the keys.';

function createNoticed() {
  let words = ''; let said = '';
  /** `text`: a screen as it is told, all of it (`whole`) or only what is different. Gives what is to be said with it, or ''. */
  function screen(text, whole) {
    const lines = String(text || '').split('\n').filter((l) => !/^address field/.test(l.replace(/^[-+~>] /, ''))); const now = lines.find((l) => !/^- /.test(l) && ARROWS.test(l));
    if (now) words = now.replace(/^[+~>] /, '').replace(/ -?\d+,-?\d+.*$/, ''); else if (whole || lines.some((l) => /^- /.test(l) && ARROWS.test(l))) { words = ''; said = ''; }
    if (!words || words === said || !lines.some((l) => THING.test(l))) return ''; said = words; return LEAD;
  }
  return { screen };
}
module.exports = { createNoticed, LEAD };
