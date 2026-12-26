'use strict';
/**
 * All pages of the window, measured in a real page: started by `app-window-measure.test.js` as an Electron app without a visible window. It goes through every page and what opens on
 * it, from 340 to 1400 wide, with letters of 100 % and 130 %, in five languages, with empty and with very full lists, and writes what is wrong as JSON. With SHOTS=<folder> it also
 * keeps pictures; TONGUE=ar or en,ar takes only these languages, ONLY=history one page, WINDOW_UI=<folder> another copy of app/ui.
 */
const { app, BrowserWindow, ipcMain } = require('electron'); const path = require('path'); const fs = require('fs'); const { windowState } = require('./helpers/window-state'); const { reader } = require('./helpers/contrast'); const { CHOICES } = require('../app/lib/look'); const { tell, broke, mine } = require('./helpers/measure');
const UI = process.env.WINDOW_UI || path.join(__dirname, '..', 'app', 'ui'); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const shots = process.env.SHOTS || '';

/** Every page, and what is opened on it besides. */
const MORE = 'for (const b of document.querySelectorAll(".q")) b.click(); for (const d of document.querySelectorAll("details")) d.open = true; 0'; // what stands behind each "?" and each fold
const STEPS = ['Open TextEdit', 'Type "Hello {name}"', 'Repeat 5 times', 'If "Sign in" shows', 'Click "Sign in"', 'Otherwise', 'Press Return', 'End', 'End', 'Fetch the moon', 'Ask me for {name}'];
const PAGES = {
  job: { '': '', live: 'S.busy = { task: answers.state.busy.task, at: Date.now() }; event({ kind: "started", task: S.busy.task }); for (let i = 0; i < 9; i++) event({ kind: "action", text: S.busy.task, ok: i % 3 !== 1, why: "the page did not open" }); event({ kind: "ended", status: "failed", message: answers.words.long }); 0', error: 'note(answers.words.long, true); 0', find: '$("find-text").value = "pay"; $("find-text").dispatchEvent(new Event("input")); 0' },
  jobs: { '': MORE, more: 'for (const b of document.querySelectorAll("#own .own-job button[aria-expanded]")) b.click(); 0', edit: `own.open({ id: "o0", name: "A", lines: ${JSON.stringify(STEPS)}, say: "", key: "", start: false, ai: false }); ${MORE.slice(0, -1)}$("own-add").click(); $("own-ask-ai").click(); 0`, ai: '(document.querySelector("#own .sign.ai") || document.body).closest("li, body").querySelectorAll("button")[1]?.click(); 0', records: 'event({ kind: "own_record", on: true }); for (const t of ["Open Notes", answers.words.long]) event({ kind: "own_record", step: t }); 0', runs: 'const id = (document.querySelector("#own .own-job") || { dataset: {} }).dataset.id; if (id) event({ kind: "own_step", id, at: 2, n: 3, of: 5, how: "now" }); 0', asks: 'own.asked([{ name: "town", kind: "text", value: "A" }, { name: "names", kind: "list", value: "" }, { name: "table", kind: "table", value: "" }, { name: "file", kind: "file", value: "" }, { name: "pin", kind: "secret" }], document.querySelector("#own .own-job") || $("own-home"), "Start"); 0' },
  'ai-plans': { '': '', codex: 'S.who = "plan"; S.settings.plan = "codex"; draw(); for (const b of document.querySelectorAll("#plans .link")) b.click(); 0' }, 'ai-keys': { '': '', form: '$("key-new").click(); 0', other: '[...document.querySelectorAll("#ai-chips button")].pop().click(); 0' }, 'ai-local': { '': '', form: '$("local-other").click(); 0' }, claude: { '': MORE },
  permissions: { '': '', more: MORE, checked: '$("check").click(); 0', repair: '(document.querySelector("#access-list li:nth-child(2) .mend button") || document.body).click(); 0' }, 'look-bar': { '': MORE }, 'look-voice': { '': '', more: MORE, teach: 'event({ kind: "voice_teach", at: 2, of: 4, text: "The train to the sea leaves at a quarter past nine.", why: "That was very quiet." }); 0' }, 'look-keys': { '': '' },
  skills: { '': '', form: `$("skill-new").click(); ${MORE}` }, memory: { '': MORE }, schedule: { '': '', form: `$("plan-new").click(); ${MORE}` }, standby: { '': MORE }, emergency: { '': MORE }, wallet: { '': MORE, card: '$("card-new").click(); $("card-why").textContent = answers.words.long; $("card-why").hidden = false; 0', address: '$("address-new").click(); 0' },
  general: { '': MORE }, history: { '': '' }, rawlog: { '': '', open: `${MORE.slice(0, -1)}(document.querySelectorAll("#log-rows .line")[5] || document.body).click(); 0` },
  updates: { '': MORE, loads: 'updates.event({ ...answers.updates, phase: "loads", part: .42, error: "", came: null }); 0', hand: 'updates.event({ ...answers.updates, error: "", hand: { text: "The new version is in your Downloads. This line installs it; your system asks for your password. Then quit SwoopDive and start it again.", line: "sudo apt install \'/home/sam/Downloads/SwoopDive-0.12.4-linux-amd64.deb\'" } }); 0', store: 'updates.event({ ok: true, store: true, version: "0.11.0" }); 0' },
};

/** Runs in the page: everything that is not right, in words. */
function measure() {
  const bad = []; const once = (f) => { const had = new Map(); return (e) => { let x = had.get(e); if (!x) { x = f(e); had.set(e, x); } return x; }; }; const R = once((e) => e.getBoundingClientRect()); const main = document.querySelector('main') || document.body; const css = once((e) => getComputedStyle(e)); // nothing moves while it measures
  const seen = (e) => { if (!e.checkVisibility || !e.checkVisibility()) return false; const r = R(e); return r.width > 0 && r.height > 0; };
  const nameOf = (e) => { let n = e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`; if (!e.id) { const p = e.parentElement && e.parentElement.closest('[id]'); if (p) n = `#${p.id} ${n}`; } const t = (e.innerText || e.value || '').trim().slice(0, 28).replace(/\s+/g, ' '); return t ? `${n} “${t}”` : n; };
  if (document.documentElement.scrollWidth > innerWidth) bad.push(`the document scrolls sideways: ${document.documentElement.scrollWidth} in ${innerWidth}`);
  const all = [...document.body.querySelectorAll('*')].filter(seen);
  for (const e of all) { const c = css(e); if (['auto', 'scroll'].includes(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.matches('input, textarea')) bad.push(`${nameOf(e)} scrolls sideways: ${e.scrollWidth} in ${e.clientWidth}`); }
  // what stands outside of what holds it
  const holds = (e) => { let p = e.parentElement; while (p && css(p).display === 'contents') p = p.parentElement; return p; };
  for (const e of all) { if (e.closest('#note, .orb, #log-rows') || css(e).position === 'fixed') continue; const p = holds(e); if (!p || !seen(p)) continue; const r = R(e); const q = R(p); if (r.right > q.right + 1 || r.left < q.left - 1) bad.push(`${nameOf(e)} stands outside ${nameOf(p)} by ${Math.max(r.right - q.right, q.left - r.left).toFixed(0)}`); }
  // text cut without dots
  for (const e of all) { const c = css(e); if (e.matches('input')) { continue; } if (e.scrollWidth > e.clientWidth + 1 && c.overflowX === 'hidden' && c.textOverflow !== 'ellipsis') bad.push(`${nameOf(e)} is cut`); if (e.matches('button, select, label') && e.scrollWidth > e.clientWidth + 1 && c.overflowX !== 'hidden') bad.push(`${nameOf(e)}: words wider than it`); }
  // text over the edge of a box: ranges
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (!n.data.trim()) continue; const e = n.parentElement; if (!seen(e) || e.closest('script, option')) continue; const c = css(e); let clip = e; while (clip && css(clip).overflowX === 'visible' && clip !== main) clip = clip.parentElement; if (clip && clip !== main) continue; range.selectNodeContents(n); const box = e.closest('#note') ? { left: 0, right: innerWidth } : R(main); for (const r of range.getClientRects()) if (r.right > box.right + 1 || r.left < box.left - 1) { bad.push(`words over the edge: ${nameOf(e)}`); break; } }
  // words of a choice under the field that is laid over all of it
  for (const e of all.filter((x) => x.matches('label > input'))) { const c = css(e); if (c.position !== 'absolute' || Number(c.zIndex) < 0) continue; const r = R(e); for (const n of e.parentElement.childNodes) { if (n.nodeType !== 3 || !n.data.trim()) continue; range.selectNodeContents(n); const t = range.getBoundingClientRect(); if (t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top) bad.push(`${nameOf(e.parentElement)}: the words lie under the field`); } }
  // things that can be clicked: on each other, too near, too small
  const hits = all.filter((e) => e.matches('button, input, select, textarea, a[href]') && !e.closest('#log-rows, .orb, .picker-menu') && !(css(e).position === 'fixed'));
  for (const e of hits) { const r = R(e); if (e.matches('a, .link')) continue; if (r.height < 20 || r.width < 20) bad.push(`${nameOf(e)} is small: ${r.width.toFixed(0)}×${r.height.toFixed(0)}`); }
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) { const [a, b] = [hits[i], hits[j]]; if (a.contains(b) || b.contains(a)) continue; const [p, q] = [R(a), R(b)]; const dx = Math.max(p.left - q.right, q.left - p.right); const dy = Math.max(p.top - q.bottom, q.top - p.bottom); if (dx < -0.6 && dy < -0.6) bad.push(`${nameOf(a)} and ${nameOf(b)} lie on each other`); else if (!a.matches('a, .link, nav *') && !b.matches('a, .link, nav *') && ((dy < -4 && dx >= 0 && dx < 6) || (dx < -4 && dy >= 0 && dy < 6))) bad.push(`${nameOf(a)} and ${nameOf(b)}: a gap of ${Math.max(dx, dy).toFixed(1)}`); }
  // narrow columns: a word in every line
  for (const e of all) { if (!e.matches('p, small, label, .list li > div, .tick')) continue; const r = R(e); if (r.width < 130 && (e.innerText || '').length >= 60) bad.push(`${nameOf(e)}: a column of only ${r.width.toFixed(0)}`); }
  // direction
  for (const e of all.filter((x) => x.matches('input:not([type="checkbox"]):not([type="date"]):not([type="time"]):not([type="number"]):not([type="url"]):not([type="password"]):not(.keys), textarea, p, strong, small, li > div, .grow, bdi, dd, h3, .files span, .skill-when'))) {
    const t = e.matches('input, textarea') ? e.value : [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(''); const first = /\p{L}/u.exec((t || '').replace(/\u2068[^\u2069]*\u2069/g, '')); if (!first) continue; const from = /[\u0590-\u08ff]/.test(first[0]) ? 'rtl' : 'ltr'; const c = css(e); if (c.direction !== from && c.unicodeBidi !== 'plaintext') bad.push(`${nameOf(e)} does not run the way it is written (${from})`); }
  // the mark of an AI: one size, in one line of sight with the name however many lines are below it, before the name
  for (const e of all.filter((x) => x.matches('.maker'))) { const n = e.nextElementSibling || e.nextSibling; if (!n) { bad.push(`${nameOf(e)}: a mark without a name`); continue; } range.selectNodeContents(n); const [r, t] = [R(e), e.closest('button') ? range.getBoundingClientRect() : range.getClientRects()[0]]; /* on a button of two lines it stands in the middle */ const rtl = css(e.parentElement).direction === 'rtl'; if (Math.abs(r.width - 17) > 0.6 || Math.abs(r.height - 17) > 0.6) bad.push(`the mark of “${n.textContent.slice(0, 20)}” is ${r.width.toFixed(1)}×${r.height.toFixed(1)}`); if (!t) continue; const off = (r.top + r.bottom - t.top - t.bottom) / 2; const gap = rtl ? r.left - t.right : t.left - r.right; if (Math.abs(off) > 1.6) bad.push(`the mark of “${n.textContent.slice(0, 20)}” is ${off.toFixed(1)} beside its line`); if (gap < 4 || gap > 16) bad.push(`the mark of “${n.textContent.slice(0, 20)}” is ${gap.toFixed(1)} from its name`); }
  // names for a screen reader are read from the accessibility tree outside
  return [...new Set(bad)];
}

/** Runs in the page: letters that are too pale for what is under them, over white and over black behind the clear glass. */
function pale() {
  const bad = []; const had = new Map(); const css = (e) => { let c = had.get(e); if (!c) { c = getComputedStyle(e); had.set(e, c); } return c; }; const low = reader(css); const done = new Set();
  for (const e of document.body.querySelectorAll('*')) { if (!e.checkVisibility() || e.matches('option, .orb *') || e.closest('[aria-hidden="true"]')) continue; const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.matches('input, textarea, select'); if (!own || e.disabled || (e.closest('button') || {}).disabled || e.matches('input:is([type="checkbox"], [type="radio"], [type="range"])')) continue; const k = `${e.className}|${css(e).color}|${(e.parentElement || {}).className}|${e.tagName}`; if (done.has(k)) continue; done.add(k); const n = low(e); if (n < 4.5) bad.push(`contrast ${n.toFixed(2)}: ${e.id || e.className || e.tagName} “${(e.innerText || e.value || '').trim().slice(0, 28)}”`); }
  return bad;
}
/** Every theme and design on this page: the letters stay readable, and nothing gets another size by it. */
function themes(names, designs) {
  const bad = []; const all = document.querySelector('main').scrollHeight; for (const theme of names) for (const design of designs) { wear({ ...S.settings, theme, design }); void getComputedStyle(document.body).color; for (const a of document.getAnimations()) { try { a.finish(); } catch (_) { a.cancel(); } } for (const x of pale()) bad.push(`${theme}, ${design}: ${x}`); const h = document.querySelector('main').scrollHeight; if (Math.abs(h - all) > 1) bad.push(`${theme}, ${design}: the page is ${h} tall, not ${all}`); }
  wear(S.settings); return bad;
}

/** In a narrow window the pages are a list that opens: by a click, and closed by Escape, by a click beside it and by choosing a page. */
function list() {
  const bad = []; const b = document.getElementById('pages'); const l = document.getElementById('page-list'); if (!b || !l) return ['the pages have no list of their own']; const open = () => l.checkVisibility(); const say = (ok, what) => { if (!ok) bad.push(what); };
  say(!open() && b.checkVisibility() && b.textContent === 'General', 'at first the list is closed, and the button names the page'); b.click(); say(open() && b.getAttribute('aria-expanded') === 'true', 'a click opens the list');
  for (const x of l.children) { const r = x.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth) bad.push(`${x.textContent} stands outside the window`); }
  b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); say(!open(), 'Escape closes it'); b.click(); document.querySelector('main').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); say(!open(), 'a click beside it closes it');
  b.click(); l.querySelector('[data-page="look"]').click(); say(!open() && b.textContent === 'Look and voice' && b.getAttribute('aria-label') === 'Pages. This one: Look and voice', 'choosing a page closes it and names the page'); page('history'); return bad;
}

const told = new Map(); const row = (l, p) => { const n = l.rows.length; return { ...l, rows: n ? Array.from({ length: Math.max(0, Math.min(p.count || 100, l.total - (p.from || 0))) }, (_, i) => ({ ...l.rows[((p.from || 0) + i) % n], id: `r${(p.from || 0) + i}` })) : [] }; };
ipcMain.handle('swoopdive', (e, op, p) => { const a = told.get(e.sender.id); return op === 'log' ? row(a.log, p) : op === 'own' ? a.own(p) : op === 'skills' && p.action !== 'get' ? { ok: false, error: 'no' } : a[op] || { ok: true }; });
const ROLES = ['button', 'textbox', 'combobox', 'checkbox', 'link', 'searchbox', 'spinbutton', 'listbox', 'switch', 'slider', 'tab', 'option'];

/** The last view of each page: letters about 8 % wider, as another system font has them, and scroll bars that take 15 of the width and stay, as with a mouse on a Mac and on Windows. */
const TIGHT = '* { letter-spacing: .04em !important; scrollbar-color: auto !important; scrollbar-width: auto !important; } ::-webkit-scrollbar { width: 15px !important; height: 15px !important; }';

/**
 * Makes the page that wide, with letters that large, and says how wide it really is: it waits until the new width has reached the page, and then two frames more. A width that does not
 * come within a second is asked for anew by whoever called, from one point beside it, because the window takes a size that it has already for done.
 */
async function widen(w, js, wide, letters, inside) {
  if (w.getContentSize()[0] !== wide || w.webContents.getZoomFactor() !== letters) { w.setContentSize(wide, 680); w.webContents.setZoomFactor(letters); }
  const real = await js(`new Promise((done) => { const end = Date.now() + 1000; const say = () => done(innerWidth); const look = () => { if (Math.abs(innerWidth - ${inside}) <= 1) { requestAnimationFrame(() => requestAnimationFrame(say)); setTimeout(say, 1000); } else if (Date.now() > end) say(); else setTimeout(look, 4); }; look(); })`);
  if (Math.abs(real - inside) > 1) { w.setContentSize(wide + 1, 680); await wait(60); } return real;
}

async function through(jobs, found, n) {
  const w = new BrowserWindow({ width: 1000, height: 680, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { preload: path.join(__dirname, '..', 'app', 'preload.js'), sandbox: true, contextIsolation: true, backgroundThrottling: false, partition: `window-${n}` /* the size of the letters is kept by session */ } }); const js = (t) => w.webContents.executeJavaScript(t);
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [lang, much, page, kind, how] = j; const { answers, words } = windowState({ lang, much, busy: kind === 'live' }); told.set(w.webContents.id, answers); const long = `${words.error} ${answers.state.jobs.past[5] ? answers.state.jobs.past[5].message : ''}`;
    w.webContents.setZoomFactor(1); w.setContentSize(1000, 680); await w.loadFile(path.join(UI, 'index.html'), { query: { os: 'mac', glass: 'clear' } }); if (!w.webContents.debugger.isAttached()) { w.webContents.debugger.attach('1.3'); await w.webContents.debugger.sendCommand('Accessibility.enable'); } for (let i = 0; i < 100 && !(await js('typeof S === "object" && !!S')); i++) await wait(20);
    await js(`window.answers = ${JSON.stringify({ state: answers.state, updates: answers.updates, words: { long } })}; page(${JSON.stringify(page)}); refresh().then(() => 0)`); if (how) { await js(how); await wait(60); }
    for (const [wide, letters, tight = false] of [[340, 1], [480, 1], [720, 1], [720, 1.3], [1000, 1], [1400, 1], [720, 1, true]]) {
      if (tight) await js(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(TIGHT)}; document.head.append(s); })()`); const inside = Math.round(wide / letters); let bad = []; let real = 0; let bar = 0; let same = 0;
      for (let i = 0; i < 20; i++) { real = await widen(w, js, wide, letters, inside); if (Math.abs(real - inside) > 1) continue; let now; [real, now, bar] = await js(`document.querySelector('main').scrollTop = 0; [innerWidth, [...(${measure})(), ...(() => { ${reader}; return (${pale})(); })()], document.querySelector('nav').offsetWidth - document.querySelector('nav').clientWidth - 2]`); if (Math.abs(real - inside) > 1) continue; same = String(now) === String(bad) ? same + 1 : 0; bad = now; if (!bad.length || same === 3) break; await wait(120); } // a slow computer: again, until all has settled
      if (wide === 1000 && !tight && lang === 'en' && much) { bad.push(...await js(`(() => { ${reader}; ${pale}; return (${themes})(${JSON.stringify(CHOICES.theme)}, ${JSON.stringify(CHOICES.design)}); })()`)); if (shots) for (const [theme, design] of [...CHOICES.theme.map((t) => [t, 'glass']), ['ocean', 'solid'], ['ocean', 'minimal'], ['light', 'minimal']]) { await js(`wear({ theme: '${theme}', design: '${design}' }); 0`); await wait(300); fs.writeFileSync(path.join(shots, `theme-${page}${kind ? `-${kind}` : ''}-${much}-${theme}-${design}.png`), (await w.webContents.capturePage()).toPNG()); } if (shots) await js('wear(S.settings); 0'); }
      if (inside < 620 && page === 'history') bad.push(...await js(`(${list})()`));
      if (wide === 340 || wide === 1000) { const { nodes } = await w.webContents.debugger.sendCommand('Accessibility.getFullAXTree'); for (const n of nodes) if (!n.ignored && ROLES.includes((n.role || {}).value) && !((n.name || {}).value || '').trim()) bad.push(`a ${n.role.value} has no name`); }
      found.push({ lang, much, page, kind, wide, letters, tight, bar, real, bad: [...new Set(bad)] }); if (shots) fs.writeFileSync(path.join(shots, `${page}${kind ? `-${kind}` : ''}-${wide}-${letters * 100}${tight ? '-tight' : ''}-${lang}-${much}.png`), (await w.webContents.capturePage()).toPNG());
    }
  }
  w.destroy();
}
app.dock && app.dock.hide(); app.on('window-all-closed', () => {});
app.whenReady().then(async () => { const found = []; const jobs = []; try { for (const lang of (process.env.TONGUE || 'en,de,ar,hi,bn').split(',')) for (const much of lang === 'en' ? [0, 1, 2] : lang === 'ar' ? [1, 2] : [2]) for (const [page, kinds] of Object.entries(PAGES)) if (!process.env.ONLY || page === process.env.ONLY) for (const [kind, how] of Object.entries(kinds)) jobs.push([lang, much, page, kind, how]);
  const own = mine(jobs); await Promise.all(Array.from({ length: 3 }, (_, n) => through(own, found, n))); /* three windows at the same time: that is quicker, and leaves the computer some room */ tell(app, found); } catch (e) { broke(app, e); } });
