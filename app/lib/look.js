'use strict';
/**
 * How the window and the floating bar look: what can be chosen, what it is at first, and how wide the bar and the box become by it. The colours stand in ui/style.css, under
 * the names of the themes; the pages put them on with ui/wear.js.
 */
const LOOK = { floats: 'bar', beside: 'box', boxSide: 'right', barSize: 100, barSeen: 100, boxWide: 'normal', boxShows: 'all', asksAt: 'top', theme: 'ocean', design: 'glass' }; const KEYS = Object.keys(LOOK);
const CHOICES = { floats: ['bar', 'voice', 'none'], beside: ['box', 'text', 'none'], boxSide: ['right', 'left'], boxWide: ['narrow', 'normal', 'wide'], boxShows: ['all', 'step'], asksAt: ['top', 'box'], theme: ['ocean', 'night', 'light', 'forest', 'sunset', 'contrast'], design: ['glass', 'solid', 'minimal'] };
const RANGE = { barSize: [60, 140], barSeen: [30, 100] }; // in percent
/** The ground of the window before its page is there, where the system does not blur what lies behind; the same as --ground in style.css. */
const GROUND = { ocean: '#061a3a', night: '#131417', light: '#e8eff6', forest: '#062419', sunset: '#2a0f14', contrast: '#000000' };
/** At 100 %, the 10 around it for the shadow included. "Are you OK?" is as wide as it is, whatever was chosen: it has to be read from across the room. */
const BAR = 440; const BOX = { narrow: 256, normal: 312, wide: 400 }; const ASK = 860;
/** The voice button: how large it is, the room round it, the room for the text beside it, and how tall the window is with the small buttons above or below it. The same numbers stand in style.css (#box.voice). */
const VOICE = { button: 52, room: 10, text: 300, tall: 168 };
/** The small button that stays when the bar goes: as large as the sign on the bar, the room round it, and by how much it may shrink with the bar, so that it can always be hit. The same numbers stand in style.css (#box.tiny). */
const SMALL = { button: 30, room: 8, least: 0.8 };

const lookOf = (s) => Object.fromEntries(KEYS.map((k) => [k, s && s[k] !== undefined ? s[k] : LOOK[k]]));
/** How large the page of that shape is drawn. */
const scale = (shape, s) => (shape === 'ask' ? 1 : Math.max(shape === 'small' ? SMALL.least : 0, lookOf(s).barSize / 100));
const width = (shape, s) => (shape === 'ask' ? ASK : shape === 'small' ? 2 * Math.round((SMALL.button / 2 + SMALL.room) * scale(shape, s)) /* even: its middle is a whole point */ : Math.round((shape === 'box' ? BOX[lookOf(s).boxWide] : shape === 'voice' ? VOICE.button + 2 * VOICE.room + VOICE.text : BAR) * scale(shape, s)));
/** The tallest it may become; the screen counts besides. */
/** The least height for the bar with the list of the AIs open: where neither side has that much, the bar gives way for as long as the list is there. */
const list = (shape, s) => Math.round(430 * scale(shape, s));
const most = (shape, s) => (shape === 'ask' ? 4000 : Math.round((shape === 'box' ? 770 : 680) * scale(shape, s)));
/** The height by which the box stands in the middle: that of a full list, or of the small box with one step. So its top stays where it is while it grows. */
const middle = (s) => Math.round((lookOf(s).boxShows === 'step' ? 150 : 560) * scale('box', s));
/**
 * Where the voice button stands on a screen (`a`: the part of it that is free), and its window with it. `at` is the middle of the button, where the user put it; without that it stands low at the side of
 * the box. The text goes to the side with more room, the small buttons go up, near the upper edge down: so the button itself is never moved by what comes beside it.
 */
function voiceSpot(s, a, at = null) {
  const k = scale('voice', s); const r = (VOICE.button / 2 + VOICE.room) * k; const h = Math.min(Math.round(VOICE.tall * k), a.height); const within = (v, from, size) => Math.round(Math.max(from + r, Math.min(from + size - r, v)));
  const x = within(at ? at.x : lookOf(s).boxSide === 'left' ? a.x + r + 16 : a.x + a.width - r - 16, a.x, a.width); const y = within(at ? at.y : a.y + a.height - r - 16, a.y, a.height);
  const left = x > a.x + a.width / 2; const w = Math.round(Math.min(width('voice', s), left ? x + r - a.x : a.x + a.width - x + r)); const up = y + r - h >= a.y; return { x, y, r, left, up, window: { x: Math.round(left ? x + r - w : x - r), y: Math.round(up ? y + r - h : y - r), width: w, height: h } };
}
/** Is the mouse on the button, or, while the small buttons are there, on their column? */
const onVoice = (spot, p, open = false) => (open ? Math.abs(p.x - spot.x) <= spot.r && p.y >= spot.window.y && p.y <= spot.window.y + spot.window.height : Math.hypot(p.x - spot.x, p.y - spot.y) <= (spot.r * VOICE.button) / (VOICE.button + 2 * VOICE.room) + 2);
/**
 * Where the small button stands on a screen (`a`: the part of it that is free): where that was which it is the trace of (`was`, a rectangle), pulled to the nearest edge, so that it covers little; or where the user put it
 * (`at`, its middle).
 */
function smallSpot(s, a, was, at = null) {
  const r = Math.round(width('small', s) / 2); const within = (v, from, size) => Math.round(Math.max(from + r, Math.min(from + size - r, v))); let x = at ? at.x : was.x + was.width / 2; let y = at ? at.y : was.y + was.height / 2;
  if (!at) { const ways = [[a.y + a.height - was.y - was.height, () => { y = a.y + a.height; }], [a.x + a.width - was.x - was.width, () => { x = a.x + a.width; }], [was.x - a.x, () => { x = a.x; }], [was.y - a.y, () => { y = a.y; }]]; ways.sort((p, q) => p[0] - q[0])[0][1](); }
  x = within(x, a.x, a.width); y = within(y, a.y, a.height); return { x, y, r, window: { x: x - r, y: y - r, width: 2 * r, height: 2 * r } };
}
/** Is the mouse on the small button? */
const onSmall = (spot, p) => Math.hypot(p.x - spot.x, p.y - spot.y) <= (spot.r * SMALL.button) / (SMALL.button + 2 * SMALL.room) + 2;
module.exports = { LOOK, KEYS, CHOICES, RANGE, GROUND, lookOf, scale, width, most, list, middle, VOICE, voiceSpot, onVoice, SMALL, smallSpot, onSmall };
