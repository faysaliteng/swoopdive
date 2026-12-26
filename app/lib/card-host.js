'use strict';
/**
 * The window of the card (card.js) at the top of the screen on which the work is, below the menu bar. It never takes the keyboard; only the card itself takes clicks, not the room round it; and it stands aside when
 * what SwoopDive is about to press lies under it. Like the floating bar it is no part of the picture the AI gets.
 */
const PAD = 10; const WIDE = 330; const NEAR = 14; const REACH = 80; // so near the card the pointer is on its way to it
const SIGN = 28; // Linux and Windows: so much lower the card stands, below the sign "SwoopDive is using this PC" that the helper draws at the top (3 + 30 high); without it the sign lies over the question
const hits = (r, p, by = 0) => p.x >= r.x - by && p.x <= r.x + r.width + by && p.y >= r.y - by && p.y <= r.y + r.height + by; const meet = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/**
 * Where there is room on a screen: below the menu bar. When that is hidden the room begins at the very top, and there, in the middle, a MacBook has its camera, with nothing to be seen behind it: then below that.
 * Such a screen is 16:10 and as much taller as the strip beside the camera.
 */
function roomOn(d, mac = process.platform === 'darwin') { const a = d.workArea; const b = d.bounds; const strip = mac && d.internal && b ? b.height - Math.round(b.width * 0.625) : 0; const y = b ? b.y + strip : a.y; return strip < 20 || strip > 60 || a.y - b.y >= 20 ? a : { ...a, y, height: a.y + a.height - y }; }
/** Where it stands: in the middle at the top; beside that when the place that is about to be pressed (`at`) or our own box (`box`) is there. The place that is pressed counts more. */
function place(area, size, at = null, box = null) {
  const w = Math.min(size.width, area.width); const h = Math.min(size.height, area.height); const y = area.y; const mid = Math.round(area.x + (area.width - w) / 2); const right = area.x + area.width - w; const xs = [mid];
  for (const x of [box ? box.x - w : null, box ? box.x + box.width : null, at ? Math.round(at.x - NEAR - w - 1) : null, at ? Math.round(at.x + NEAR + 1) : null, area.x, right]) if (x !== null && x >= area.x && x <= right) xs.push(x); const all = xs.map((x) => ({ x, y, width: w, height: h })); const free = (r) => !at || !hits(r, at, NEAR);
  const near = (l) => l.sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0]; return near(all.filter((r) => free(r) && (!box || !meet(r, box)))) || near(all.filter(free)) || { x: mid, y: Math.round(Math.min(area.y + area.height - h, at.y + NEAR + 1)), width: w, height: h };
}

/**
 * pane(size) → a new window of our own kind, unseen; page: its file; look(): how it is dressed; box(): where our own box stands, or null; cursor(): where the mouse is; near(): where the work is; esc: { on(f) → is it ours, off() }; seen(id): the card is there now.
 */
function createCardHost({ pane, page, screen, look, box = () => null, cursor, near = () => null, esc, press, seen = () => {}, unseen = false, linux = false, signed = linux, now = Date.now }) {
  let w = null; let ready = false; let card = null; let at = null; let tall = 125; let clock = null; let over = null; let away = false; let back = null; let shown = null; let from = false; /* it has not moved since the card came */ let last = null; let moved = 0; const size = () => (look().barSize || 100) / 100;
  const send = (e) => { if (w && !w.isDestroyed() && ready) w.webContents.send('event', e); };
  function open() { if (w && !w.isDestroyed()) return; ready = false; w = pane({ width: WIDE + 2 * PAD, height: tall }); w.loadFile(page, { query: look() }); w.webContents.on('render-process-gone', () => { const x = w; w = null; ready = false; if (!x.isDestroyed()) x.destroy(); if (shown) shown(false); }); w.on('close', (e) => { if (card) e.preventDefault(); }); }
  const real = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null); const area = () => { const a = roomOn(screen.getDisplayNearestPoint(real(at) || real(near()) || real(cursor()) || { x: 0, y: 0 })); return signed ? { ...a, y: a.y + SIGN, height: a.height - SIGN } : a; };
  function put() { const k = size(); const b = place(area(), { width: Math.round((WIDE + 2 * PAD) * k), height: tall }, at, box()); const is = w.getBounds(); if (['x', 'y', 'width', 'height'].some((n) => is[n] !== b[n])) w.setBounds(b); }
  /** Only on the card itself the mouse stops; and only while it is there, Esc means "Don't". */
  function look1() { if (!w || w.isDestroyed() || !card) return; const k = size() * PAD; const b = w.getBounds(); const p = cursor(); if (p && (!last || p.x !== last.x || p.y !== last.y)) { if (last) { moved = now(); from = false; } last = p; } const on = !away && (!p || hits({ x: b.x + k, y: b.y + k, width: b.width - 2 * k, height: b.height - 2 * k }, p)); if (on === over) return; over = on; if (on) w.setIgnoreMouseEvents(false); else w.setIgnoreMouseEvents(true, linux ? undefined : { forward: true }); if (on && p && card.no) esc.on(() => { if (card) press(card.id, 'no'); }); else esc.off(); }
  /** Shows it, or takes it away. True: it is there to be seen; false: that did not work, and the question has to be asked in another way. */
  function show(c, where = null) {
    if (shown) { const f = shown; shown = null; f(false); } card = c; if (!c) { clearInterval(clock); clock = null; esc.off(); over = null; if (w && !w.isDestroyed()) { w.hide(); send({ kind: 'card', card: null }); } return Promise.resolve(true); }
    at = real(where); open(); if (w.isVisible()) w.hide(); send({ kind: 'card', card: c }); return new Promise((done) => { const late = setTimeout(() => { if (shown === f) { shown = null; done(false); } }, c.ms ? 700 : 2500); /* of three seconds enough are left to tell it in the box */ const f = (ok) => { clearTimeout(late); done(ok); }; shown = f; });
  }
  const ops = {
    cardReady() { ready = true; send({ kind: 'look', look: look() }); if (card) send({ kind: 'card', card }); return { ok: true }; },
    cardFit(p) {
      if (!card || !p || p.id !== card.id) return { ok: true }; const h = Math.round(Number(p.height)); if (!(h >= 40 && h <= 900)) return { ok: true }; tall = h; put(); if (w.isVisible()) return { ok: true };
      over = null; away = false; last = null; moved = 0; from = true; w.setOpacity(1); if (!unseen) { w.showInactive(); w.moveTop(); } seen(card.id); look1(); clearInterval(clock); clock = setInterval(look1, 50); if (clock.unref) clock.unref(); if (shown) { const f = shown; shown = null; f(true); } return { ok: true };
    },
    card: (p) => (p && card && p.id === card.id ? press(p.id, String(p.answer)) : { ok: false, why: 'gone' }),
  };
  return {
    show, send, ops, look: look1, warm: open, is: (sender) => !!w && !w.isDestroyed() && sender === w.webContents, bounds: () => (card && w && !w.isDestroyed() ? w.getBounds() : null),
    /** Is the user's pointer at the card? On it, or moving close by it. A pointer that was lying there before the card came, or that moves anywhere else, has nothing to do with it. */
    near() { if (!card || !w || w.isDestroyed() || from || away) return false; const p = cursor(); if (!p) return false; const k = size() * PAD; const b = w.getBounds(); const r = { x: b.x + k, y: b.y + k, width: b.width - 2 * k, height: b.height - 2 * k }; return hits(r, p) || (now() - moved < 700 && hits(r, p, REACH)); },
    /** A screen has gone, come or changed: a question that waits must not stay where nobody sees it. */
    settle() { if (card && w && !w.isDestroyed() && w.isVisible()) { put(); look1(); } },
    dress(l) { send({ kind: 'look', look: l }); if (card && w && w.isVisible()) put(); },
    /** SwoopDive clicks there: the card is no obstacle for a moment. */
    makeWay(points) { if (!card || !w || w.isDestroyed() || !w.isVisible()) return false; const b = w.getBounds(); if (!points.some((p) => hits(b, p, NEAR))) return false; away = true; look1(); w.setOpacity(0.3); clearTimeout(back); back = setTimeout(() => { away = false; if (w && !w.isDestroyed()) w.setOpacity(1); look1(); }, 900); if (back.unref) back.unref(); return true; },
  };
}
module.exports = { createCardHost, place, roomOn, PAD, WIDE };
