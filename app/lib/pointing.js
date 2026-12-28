'use strict';
/** "Make this one blue", "put it there": which thing the person's own mouse was on while they said it. The page may have moved on by the time the sentence is over, so it is looked up at that moment and kept by its name. */
const B = '(?<![\\p{L}\\p{M}])'; const E = '(?![\\p{L}\\p{M}])';
const POINTS = new RegExp([
  `${B}(?:this|these|those|that one|that (?:button|link|line|picture|image|file|row|box|word|field|tab|icon|card|part)|here|over there|(?:put|move|drag|go|click|paste|write|type)\\b.*\\bthere|pointing|(?:my|the) (?:mouse|cursor|pointer))${E}`,
  `${B}(?:dies(?:e[rsnm]?)?|das (?:da|hier)|hier(?:hin)?|dorthin|da drauf|ceci|celui-(?:ci|là)|celle-(?:ci|là)|cet(?:te)?|ici|est[eoa]s?|es[eoa]s?|aquí|ahí|quest[oaei]|quell[oaei]|qui|isto|isso|aqui|deze|dit|daar|ten|tę|tego|tutaj|этот|эту|это|эти|этого|сюда|здесь|туда|bu|şu|bunu|şunu|buraya|burada|هذا|هذه|هنا|ذلك|यह|ये|इस|इसे|इसको|यहाँ|यहां|वहाँ|এটা|এইটা|এটাকে|ওটা|ওইটা|এখানে|ওখানে|এই|ওই)${E}`,
  '[这那](?:个|里|边|张|行)|これ|それ|あれ|ここ|そこ|この|その|이거|이것|그거|저거|여기|저기',
].join('|'), 'iu');
const points = (text) => POINTS.test(String(text || ''));
const KINDS = { AXButton: 'button', AXLink: 'link', AXImage: 'picture', AXTextField: 'field', AXTextArea: 'text field', AXSearchField: 'search field', AXCheckBox: 'tick', AXRadioButton: 'choice', AXPopUpButton: 'list', AXComboBox: 'list', AXMenuItem: 'menu entry', AXMenuButton: 'menu', AXRow: 'row', AXCell: 'cell', AXHeading: 'heading', AXTab: 'tab', AXSlider: 'slider', AXStaticText: 'text' };
const one = (s, n = 90) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
/** What the thing is called. What stands in a field is the person's own matter and is left out; so is all of a password field. */
function called(node) {
  if (!node || /secure/i.test(`${node.role} ${node.subrole || ''}`)) return ''; const name = one(node.title || node.desc || node.description || node.label || node.name || (node.role === 'AXStaticText' ? node.value : '')); const kind = KINDS[node.role] || '';
  return name ? `${kind ? `the ${kind} ` : ''}“${name}”` : kind ? `a ${kind} without a name` : '';
}
const STILL = 6; const RESTS = 220; const LONGEST = 20000; const MOST = 4;
/** @param {object} o { cursor: async () => { x, y } | null, under: async (x, y) => { node, app } | null, screen: async () => [{ x, y, w, h, name }] | null, every: ms between two looks } */
function createPointing({ cursor, under, screen = async () => null, every = 110, now = Date.now }) {
  let run = null;
  async function look(r) {
    const c = await cursor().catch(() => null); if (run !== r || !c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return; const t = now(); const l = r.places; const p = l[l.length - 1];
    if (!p || Math.hypot(p.x - c.x, p.y - c.y) > STILL) { l.push({ x: c.x, y: c.y, from: t, till: t, thing: null }); if (l.length > 60) l.shift(); return; }
    p.till = t; if (p.thing === null && p.till - p.from >= RESTS) { p.thing = {}; const h = await under(p.x, p.y).catch(() => null); if (h) p.thing = { name: called(h.node), app: one(h.app && (h.app.name || h.app), 40) }; }
  }
  function start() { stop(); const r = run = { began: now(), places: [] }; const go = async () => { if (run !== r) return; if (now() - r.began > LONGEST) { stop(); return; } await look(r); if (run === r) { r.timer = setTimeout(go, every); if (r.timer.unref) r.timer.unref(); } }; go(); }
  function stop() { const r = run; run = null; if (r) clearTimeout(r.timer); return r; }
  /** The note for the AI, once the sentence is over; '' when it points at nothing or the mouse rested nowhere. */
  async function told(text) {
    const r = stop(); if (!r || !points(text)) return ''; const l = r.places.filter((p) => p.till - p.from >= RESTS && p.thing).slice(-MOST); if (!l.length) return ''; const screens = await screen().catch(() => null); const boxes = (Array.isArray(screens) ? screens : [screens]).filter(Boolean);
    const at = (p, s = boxes.find((b) => p.x >= (b.x || 0) && p.x < (b.x || 0) + b.w && p.y >= (b.y || 0) && p.y < (b.y || 0) + b.h)) => (s && s.w > 0 && s.h > 0 ? `${Math.round((p.x - (s.x || 0)) / s.w * 100)} % from the left and ${Math.round((p.y - (s.y || 0)) / s.h * 100)} % from the top of ${boxes.length > 1 && s.name ? `the screen “${one(s.name, 40)}”` : 'the screen'}` : '');
    const say = (p) => [`${(Math.max(0, p.from - r.began) / 1000).toFixed(1)} s after they began to speak:`, p.thing.name || 'something without a name', p.thing.app ? `in ${p.thing.app}` : '', at(p) ? `(${at(p)})` : ''].filter(Boolean).join(' ');
    return `Where their own mouse rested while they said this: ${l.map(say).join('; ')}. Words like “this”, “that one” or “here” mean these things, as they were at that moment, if it fits what they say. The page may have moved since: look for the thing by its name. If two fit, ask.`;
  }
  return { start, stop, told };
}
module.exports = { createPointing, points, called };
