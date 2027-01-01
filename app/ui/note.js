'use strict';
/**
 * The message of the window. The floating bar and the card with a question lie over every window, and the bar likes to stand just where the message comes up: "Cursor answered in 5.6 s" could not be read. So the
 * page asks where they are and puts the message where nothing covers it, and again while it is seen, since the bar can be moved.
 */
/** A place for a thing of this size in a page that `covers` lie over, all measured from the page's corner → { x, y }: below in the middle, else the nearest place that is free, and where none is, the one where the least is hidden. */
function freePlace(size, page, covers = [], { edge = 20, top = 44, gap = 12 } = {}) {
  const mid = { x: (page.width - size.width) / 2, y: page.height - edge - size.height }; const over = covers.filter((c) => c.width > 0 && c.height > 0 && c.x < page.width && c.y < page.height && c.x + c.width > 0 && c.y + c.height > 0);
  const within = (v, low, high) => Math.max(low, Math.min(v, Math.max(low, high))); const xs = [mid.x, edge, page.width]; const ys = [mid.y, top]; for (const c of over) { xs.push(c.x - gap - size.width, c.x + c.width + gap); ys.push(c.y - gap - size.height, c.y + c.height + gap); }
  const hidden = (p) => over.reduce((n, c) => n + Math.max(0, Math.min(p.x + size.width, c.x + c.width) - Math.max(p.x, c.x)) * Math.max(0, Math.min(p.y + size.height, c.y + c.height) - Math.max(p.y, c.y)), 0);
  const all = xs.flatMap((x) => ys.map((y) => { const p = { x: within(x, edge, page.width - edge - size.width), y: within(y, top, page.height - edge - size.height) }; return { ...p, hides: hidden(p), far: Math.hypot(p.x - mid.x, p.y - mid.y) }; })); all.sort((a, b) => a.hides - b.hides || a.far - b.far);
  return { x: Math.round(all[0].x), y: Math.round(all[0].y) };
}
/** createNote(the element, covers() → what lies over the page) → note(text, bad): seen for 4 seconds, and 9 when something is wrong. */
function createNote(el, covers, { every = 400 } = {}) {
  let hides = 0; let looks = 0; let shown = 0; const hide = () => { shown++; el.hidden = true; clearTimeout(hides); clearTimeout(looks); }; el.addEventListener('click', hide); // it may lie over something
  const put = (at) => { const s = el.style; if (at) { s.left = `${at.x}px`; s.top = `${at.y}px`; s.bottom = 'auto'; s.transform = 'none'; } else for (const k of ['left', 'top', 'bottom', 'transform']) s[k] = ''; };
  async function look(mine) { let list = []; try { list = (await covers()) || []; } catch (_) {} if (mine !== shown) return; put(list.length ? freePlace({ width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, list) : null); looks = setTimeout(() => look(mine), every); }
  return (text, bad = false) => { clearTimeout(hides); clearTimeout(looks); const mine = ++shown; el.textContent = text; el.className = bad ? 'bad' : ''; put(null); el.hidden = false; hides = setTimeout(hide, bad ? 9000 : 4000); look(mine); };
}
/** What the app says of the places, in the page's own measure: on Windows a window is a little larger than its page. */
const inPage = (r, page) => { if (!r || !r.ok) return []; const side = Math.max(0, (r.size.width - page.width) / 2); const head = Math.max(0, r.size.height - page.height - side); return r.covers.map((c) => ({ ...c, x: c.x - side, y: c.y - head })); };
if (typeof module !== 'undefined') module.exports = { freePlace, createNote, inPage };
