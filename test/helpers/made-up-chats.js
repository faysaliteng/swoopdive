'use strict';
/** A program for chats that is made up, under the real hands (app/lib/hands.js): for the tests of calls. Nobody is called. */
const { createHands } = require('../../app/lib/hands'); const rest = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });
/** A program for chats. `comes`: so long after the press its window of the call comes; `running`: with whom a call is on already (then a second press does nothing); `stuck`: that many presses on "End call" do nothing; `menu`: the one button opens a menu. */
function chats({ people = ['Ben', 'Anna', 'Carla'], open = 'Ben', buttons = ['Voice call', 'Video call'], comes = 0, running = '', stuck = 0, menu = false, slow = 5 } = {}) {
  if (menu) buttons = ['Call'];
  const w = { did: [], open, call: running ? { who: running, t: Date.now() - 65000 } : null, part: false, blind: false, closed: false, menu: false, rang: [] };
  const el = (id, kind, role, label, x, y, ww, h, win = 1) => ({ id, kind, role, label, value: '', placeholder: '', windowIndex: win, frame: { x, y, w: ww, h } });
  w.elements = () => { const l = [el('find', 'search field', 'AXTextField', 'Search', 10, 50, 300, 30), ...people.map((c, i) => el(`row:${c}`, 'button', 'AXButton', c, 0, 120 + 70 * i, 320, 68)), el('head', 'text', 'AXStaticText', w.open, 360, 30, 200, 30), ...buttons.map((b, i) => el(`b${i}`, 'button', 'AXButton', b, 900 + 50 * i, 30, 40, 30)), el('m1', 'text', 'AXStaticText', 'See you soon', 380, 300, 200, 30), el('field', 'text area', 'AXTextArea', 'Message', 360, 760, 600, 30)];
    if (w.menu) l.push(el('voice', 'menu item', 'AXMenuItem', 'Voice call', 900, 70, 120, 24), el('video', 'menu item', 'AXMenuItem', 'Video call', 900, 100, 120, 24));
    if (w.call && !w.part) { const s = Math.floor((Date.now() - w.call.t) / 1000); l.push(el('cw', 'text', 'AXStaticText', w.call.who, 500, 200, 200, 30, 2), el('ct', 'text', 'AXStaticText', w.call.rings ? 'Ringing…' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 500, 240, 100, 20, 2), el('end', 'button', 'AXButton', 'End call', 560, 600, 60, 40, 2)); } return l; };
  const starts = (b) => { w.did.push(b); w.rang.push(w.open); if (w.call) return; const who = w.open; setTimeout(() => { w.call = { who, rings: w.rings !== false, t: Date.now() }; if (w.onCall) w.onCall(who); }, comes); };
  w.agent = () => ({ see: async () => { await rest(slow); if (w.closed) throw Object.assign(new Error('not running'), { code: 'not_running' }); if (w.blind) throw new Error('it gave no answer'); return { snapshot: { elements: w.elements(), app: { name: 'WhatsApp' }, stats: w.part ? { timedOut: true } : {} } }; }, native: { activate: async () => ({ ok: true }), type: async () => {}, key: async () => {} }, close: async () => {},
    act: async (id) => { await rest(slow); if (id.startsWith('row:')) { w.open = id.slice(4); w.did.push(`open ${w.open}`); return; } if (id === 'voice') { w.menu = false; starts('Voice call'); } if (/^b\d/.test(id)) { if (menu) { w.menu = true; w.did.push('menu'); } else starts(buttons[Number(id[1])]); } if (id === 'end') { if (!w.call) throw new Error('gone'); w.did.push(`end ${w.call.who}`); if (stuck-- <= 0) w.call = null; } } });
  w.hands = createHands({ core: require('../..'), make: w.agent, sleep: rest, launch: async () => {} }); return w;
}
module.exports = { chats };
