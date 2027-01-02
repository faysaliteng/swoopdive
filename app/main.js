'use strict';
/**
 * The SwoopDive app: a window for keys, permissions, jobs and settings, and one floating bar that turns into a box at the right
 * edge that tells what SwoopDive is doing. The engine is the
 * package itself (`core/` in a built app, the folder above in the repository). The windows load only local files, get
 * no Node, and talk to this process through one channel; no port is opened. Sound comes from the main window only, goes to
 * the speech engine in a process of its own, and stays on this computer.
 */
const { app, BrowserWindow, clipboard, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, net, protocol, safeStorage, screen, session, shell, systemPreferences, utilityProcess } = require('electron');
const fs = require('fs');
const path = require('path');

const CORE = fs.existsSync(path.join(__dirname, 'core', 'index.js')) ? path.join(__dirname, 'core') : path.join(__dirname, '..');
const mac = process.platform === 'darwin';
const testFile = !app.isPackaged && process.env.SWOOPDIVE_APP_TEST; // drives the windows in the automated test; never in a built app
if (!app.isPackaged && process.env.SWOOPDIVE_APP_DATA) app.setPath('userData', process.env.SWOOPDIVE_APP_DATA);
if (testFile && process.platform === 'darwin' && require(path.resolve(testFile)).unseen) app.setActivationPolicy('accessory'); // a test nobody is to see stands in no Dock
const sealedAs = testFile ? '' : require('./lib/moved').takeAlong(app.getPath('userData'));
require('./lib/hear-window').early(app);
const linux = process.platform === 'linux' ? require('./lib/linux') : null; const mcpOnly = !!linux && (linux.handOver(app, CORE) || linux.keyring.asks(app, safeStorage, { before: () => linux.early(app) })); const again = linux && !mcpOnly && linux.early(app); // again: how it has to be started to be able to work on this desktop
app.setName(sealedAs || 'SwoopDive'); // the Keychain looks for the key under the name the app has before it is ready
require('./lib/peek').register(protocol);
if (process.platform === 'win32') app.setAppUserModelId('com.akronlogic.swoopdive');

/** The copy from the Microsoft Store: updates come from there, and it asks once before an AI sees the screen. */
const SHOP = !!process.windowsStore || (!app.isPackaged && process.env.SWOOPDIVE_STORE === '1');
let win = null; let micOf = null; let awake = null; let box = null; let tray = null; let service = null; let store = null; let quitting = false; let wasVisible = false; let asker = 'win'; let voice = null; let icons = {}; let hiding = null; let absent = null; let owns = null; let hears = null; let upkeep = null; let closedMic = null; const looks = require('./lib/look'); const floats = require('./lib/floats'); const loudness = require('./lib/loudness').createLoudness(); // upkeep: new versions, and permissions that got stuck; hears: what the computer plays, in calls and for a check of what is said; closedMic: the window has let go of the microphone

function secure(w) {
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e) => e.preventDefault());
}
/** Blue glass: a Mac and Windows 11 (22H2 and later) blur what is behind the window themselves; elsewhere the page brings its own blue ground. The app is as dark or as light as its theme on every system, so the menus and lists the system draws fit to it. */
const CLEAR = mac || (process.platform === 'win32' && Number(require('os').release().split('.')[2]) >= 22621);
const glass = CLEAR ? { backgroundColor: '#00000000', ...(mac ? { vibrancy: 'under-window', visualEffectState: 'active' } : { backgroundMaterial: 'acrylic' }) } : {};
const prefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false };
/** Windows and Linux: the three buttons of the window lie on the page, so they need a colour that is seen on it. */
function cornerButtons() { if (!mac && win.setTitleBarOverlay) win.setTitleBarOverlay({ color: '#00000000', symbolColor: worn.theme === 'light' ? '#0f2338' : '#dff1ff', height: 36 }); }
function makeWindow() {
  win = new BrowserWindow({ width: 960, height: 680, minWidth: 720, minHeight: 520, show: false, title: 'SwoopDive', ...glass, ...(CLEAR ? {} : { backgroundColor: looks.GROUND[worn.theme] }), titleBarStyle: mac ? 'hiddenInset' : 'hidden', ...(mac ? {} : { titleBarOverlay: { color: '#00000000', symbolColor: '#dff1ff', height: 36 } }), autoHideMenuBar: true, icon: path.join(CORE, 'assets', 'logo.png'), webPreferences: { ...prefs, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } }); // it holds the microphone, also while it is hidden
  cornerButtons(); secure(win); win.loadFile(path.join(__dirname, 'ui', 'index.html'), { query: { os: mac ? 'mac' : process.platform, glass: CLEAR ? 'clear' : 'solid', ...worn } });
  if (testFile) { win.on('page-title-updated', (e) => e.preventDefault()); win.setTitle('SwoopDive (test build, hears recordings only)'); }
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } });
}
/**
 * The one floating thing: a bar to write and talk to, and beside a job the box at the right edge that tells what is done, what is being done and what comes
 * next. It takes the keyboard only while the user writes in it, and it is not in SwoopDive's own pictures (on a Mac by the app's name, on Windows by the window itself).
 */
function floating(size, title) {
  const w = new BrowserWindow({ ...size, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, focusable: false, acceptFirstMouse: true, skipTaskbar: true, alwaysOnTop: true, title, ...(mac ? { type: 'panel' } : linux ? { type: 'toolbar', focusable: true, transparent: seeThrough, ...(seeThrough ? {} : { backgroundColor: '#0a2650' }) } : {}), webPreferences: prefs });
  w.setAlwaysOnTop(true, 'pop-up-menu'); /* above every window, menus and full-screen apps too; only SwoopDive's own pointer goes over it */ if (mac) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); else if (linux) w.setVisibleOnAllWorkspaces(true); else w.setContentProtection(true);
  secure(w); return w;
}
function makeBox() {
  box = floating({ width: looks.width('bar', worn), height: tall }, 'SwoopDive bar'); box.loadFile(path.join(__dirname, 'ui', 'box.html'), { query: { ...(linux && !seeThrough ? { glass: 'solid' } : {}), ...worn } }); keysFor(false); if (linux) box.setOpacity = (n) => toBoxWindow({ kind: 'fade', to: n }); // on Linux Electron has no such thing: the page does it
  box.webContents.on('did-finish-load', () => sayShape()); box.on('close', (e) => { if (!quitting) { e.preventDefault(); hideBar(); } }); box.on('moved', () => { seat = null; if (!gliding && Date.now() - stepped > 400 && !ROUND.includes(shape)) putAt[shape] = box.getPosition(); }); // where the user put it, it stays; on a slow computer the word about a step of its own way comes late, and that is no place of the user's
  box.on('blur', () => { if (writes && Date.now() - wroteAt > 300) write(false, true); }); const beat = () => { if (box.isDestroyed()) return; if (!mac) stayOnTop(); if (shape === 'small' && called()) grow(); setTimeout(beat, idle.look()).unref(); }; setTimeout(beat, 300).unref(); // every second or two is enough to see that nobody uses the bar; the small button, and a bar that is away, have nothing to wait for: what is told or called opens it at once (toBox)
  for (const n of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(n, () => { if (paper) paper.settle(); if (ROUND.includes(shape) && !box.isDestroyed() && box.isVisible() && !held) { set(spotFor(shape)); sayShape(); } }); // the button goes back to the screen it was put on as soon as that is there again
}
/** May the floating window have the keyboard? Only while the user writes in it. On Linux Electron cannot change that for a window that is there; the helper tells the window manager. */
function keysFor(on, then = () => {}) { if (!linux) { box.setFocusable(on); then(); return null; } return linux.windowHint(CORE, linux.idOf(box.getNativeWindowHandle()), on ? 'keys' : 'nokeys').then(() => { if (!box.isDestroyed()) then(); }); }
/** Now and then Windows lays an ordinary window over one that is on top of everything, and leaves it there. So it is said again as long as the box is seen; not while the user writes in it: the small window for Chinese or Japanese letters lies over the field. */
function stayOnTop() { if (!box || box.isDestroyed()) return; if (box.keepOnTop) box.keepOnTop(!writes); else if (box.isVisible() && !writes) box.setAlwaysOnTop(true, 'pop-up-menu'); }
let worn = looks.lookOf(); const putAt = { bar: null, box: null }; let shape = 'bar'; // worn: how the user wants it to look; shape: what it is now: 'bar', 'box', 'voice', 'small' or 'ask'
const ROUND = ['voice', 'small']; let dot = null; let came = ''; let left = null; // the small button: where it stands, what it is the trace of, and where that was
let spot = null; let quick = false; let full = ''; // where the voice button stands; the job is a simple command; something is there that has to be seen whole (floats.js)
let seat = null; let onBar = false; /* where the bar stands, as the system's side was told; the mouse is on it */ let stepped = 0; let writes = false; let wroteAt = 0; let tall = 132; let gliding = 0; let turning = null; let loose = 0; // until then the box may get smaller, too: the user has just changed its size
const GAP = 56; // half an inch to the edge
const set = (b) => { stepped = Date.now(); seat = null; box.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }); if (ROUND.includes(shape) && !held) clocks(box.isVisible()); };
const mute = new Set();
/** The user waits for a voice that never comes: said once for each language, in the bar and in the window. */
function voiceless(lang) {
  if (mute.has(lang) || !/^[a-z]{2,3}$/.test(lang)) return; mute.add(lang); const e = { kind: 'voiceless', text: require('./lib/mouth').noVoice(lang) }; service.heard(e); toBoxWindow(e); if (win && !win.isDestroyed()) win.webContents.send('event', e);
  if (shape === 'small' && !service.busy()) grow(); idle.use(READS.voiceless);
}
const toBoxWindow = (e) => { if (box && !box.isDestroyed()) box.webContents.send('event', e); };
/** When nobody uses the bar or the voice button it shrinks to a small one, and is there again when the mouse comes to that (shrink.js). Under Wayland no program is told where the mouse is, nor may it say where a window stands: there the bar stays; and where a Linux desktop shows no window see-through it stays, too. */
const mouse = linux && { from: linux.createPointer({ core: CORE }), at() { const p = this.from.at(); return p && screen.screenToDipPoint(p); } }; // Electron on X11 does not know where the mouse is over other windows
const free = () => !process.env.WAYLAND_DISPLAY && process.env.XDG_SESSION_TYPE !== 'wayland' && (!linux || (seeThrough && mouse.from.works()));
const pointer = () => (mouse ? mouse.at() : screen.getCursorScreenPoint()); let choosing = false; let typed = false; // the menu of the bar is open; words stand in its field that are not sent
const idle = require('./lib/shrink').makeShrink({
  after: () => (floats.trace(worn, free()) ? store.settings().shrinkAfter * 1000 || (due() === 'small' ? 10000 : 0) : 0), seen: () => !!box && !box.isDestroyed() && box.isVisible(), small: () => shape === 'small', go: (small) => { if (!small) { grow(); return; } full = ''; Promise.resolve(writes ? write(false) : null).then(() => { if (!writes && !asked) become('small'); }); }, // an empty field in which nobody writes gives the keyboard back
  used: () => recs() || !(['bar', 'voice'].includes(shape) || (shape === 'box' && due() === 'small')) || !!listed || choosing || opened || (writes && typed) || asked || !!held || picking || ['job', 'end'].includes(full) || ((service.busy() || !!service.facts()) && due() !== 'small') || service.holds() || !!(voice && voice.status().listening) || !!(service.absent && (service.absent.standby.on() || service.absent.watch.on())) || !!(service.schedule && service.schedule.show()),
  at: () => { const p = pointer(); const b = box.getBounds(); if (!p) return null; if (shape === 'voice') return spot && looks.onVoice(spot, p, opened) ? p : null; return within(b, p) ? p : null; },
  quiet: screen.near && !mouse ? unasked : null,
});
const within = (b, p) => p.x > b.x + 10 && p.x < b.x + b.width - 10 && p.y > b.y + 10 && p.y < b.y + b.height - 10;
/** Until the bar is due to shrink nobody asks where the mouse is: the system's side says when it has moved there, and once when it has gone. Where the bar stands is asked when it has been moved, and every ten seconds all the same. */
function unasked() {
  if (!box || box.isDestroyed() || held) return; if (ROUND.includes(shape)) { if (over || opened) idle.use(); return; } const t = Date.now(); if (!seat || Math.abs(t - seat.at) > 10000) seat = { at: t, r: box.isVisible() ? box.getBounds() : null };
  const p = screen.near(seat.r, unasked); const on = !!p && !!seat.r && within(seat.r, p); if (on || onBar) idle.use(); onBar = on;
}
/** They talk to it. While the card or the window listens, that is where they look. */
const called = () => { const v = voice && voice.status(); return !!(v && v.listening && !['card', 'win'].includes(v.from)); };
/** How long there is something to read in the bar after these. */
const READS = { noted: 12000, voiceless: 12000, voice_text: 12000, ended: 12000, schedule: 20000, standby: 60000, watch: 20000, mic_trouble: 30000 };
const reads = (e) => (['schedule', 'standby', 'watch', 'mic_trouble'].includes(e.kind) && !e.text && !e.report ? 0 : READS[e.kind] || (/^voice(?:_did)?$/.test(e.kind) && (e.error || e.why || e.nothing) ? 10000 : 0));
/** Where it stands: the box at the right in the middle, the bar at the lower edge, where it covers least; or where the user put it. */
function spotFor(kind) {
  if (kind === 'voice') { spot = voiceAt(); return spot.window; } if (kind === 'small') { dot = smallAt(); return dot.window; }
  const a = (box.isVisible() ? screen.getDisplayMatching(box.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea; const w = Math.min(looks.width(kind, worn), a.width - 24);
  const [x, y] = putAt[kind] || (kind === 'ask' ? [a.x + (a.width - w) / 2, a.y + (a.height - tall) / 2] : kind === 'box' ? [worn.boxSide === 'left' ? a.x + GAP - 10 : a.x + a.width - w - GAP + 10, a.y + Math.max(0, (a.height - looks.middle(worn)) / 2)] : [a.x + (a.width - w) / 2, a.y + a.height - tall - 12]);
  return { x: Math.round(Math.max(a.x, Math.min(a.x + a.width - w, x))), y: Math.round(Math.max(a.y, Math.min(a.y + a.height - tall, y))), width: w, height: tall };
}
const kept1 = (k) => { const m = /^(-?\d+),(-?\d+)$/.exec(store.settings()[k]); return m && { x: Number(m[1]), y: Number(m[2]) }; };
/** The small button stands at the edge nearest to where that was which it is the trace of, or where the user put it; when that screen is gone, on the nearest one. */
function smallAt() { const at = kept1('smallAt'); const was = left || spotFor(rest()); return looks.smallSpot(worn, (at ? screen.getDisplayNearestPoint(at) : screen.getDisplayMatching(was)).workArea, was, at); }
/** The user has put the small button there: that is kept, for the next start too, and what comes out of it comes there. */
function putSmall(x, y) { store.set({ smallAt: `${x},${y}`, ...(came === 'voice' ? { voiceAt: `${x},${y}` } : {}) }); barTo({ x, y }); if (came === 'box') putAt.box = [x - looks.width('box', worn) / 2, y - tall / 2]; }
const barTo = (p) => { if (p) putAt.bar = [Math.round(p.x - looks.width('bar', worn) / 2), Math.round(p.y - 66)]; };
/** What is seen of it now, without the room round it. */
const round = (s) => ({ x: s.x - s.r, y: s.y - s.r, width: 2 * s.r, height: 2 * s.r }); const seenPart = () => (shape === 'small' && dot ? round(dot) : shape === 'voice' && spot && !aired && !opened ? round(spot) : box.getBounds());
/** The voice button stands where the user put it, on any screen; when that screen is gone, on the nearest one. */
function voiceAt() {
  const at = kept1('voiceAt'); const a = (at ? screen.getDisplayNearestPoint(at) : box.isVisible() ? screen.getDisplayMatching(box.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea;
  return looks.voiceSpot(worn, a, at);
}
const sayShape = () => toBoxWindow({ kind: 'shape', shape, ...(shape === 'voice' && spot ? { left: spot.left, up: spot.up } : {}) });
/** What there is while nothing goes on, and what is due now, by the user's choice (floats.js). */
const rest = () => floats.rests(worn, free()); /* what comes out of the small button: what is due, or, where beside a job nothing else is wanted, the box for as long as the mouse is there */ const large = () => { const d = due(); return d !== 'small' && d !== 'none' ? d : service.busy() || service.facts() ? 'box' : rest(); }; const grow = () => become(large(), true); const due = () => floats.due({ look: worn, free: free(), facts: !!service.facts(), busy: !!service.busy(), quick, records: recs() }); const recs = () => !!(service && service.own && service.own.recording());
/**
 * Where the mouse goes: through the window while it is away or makes way for a click of SwoopDive, and through everything of the voice button but the button itself, so the text beside it is never in
 * anybody's way. Whether the mouse is on the button is decided here, from where both are. The page hears of the mouse while it passes (forward) and says so at once; the clock finds it all the same.
 */
let over = false; let opened = false; let aired = false; let since = 0; let passing = ''; let nearby = null; // the mouse is on the button; the small buttons are there; so is a text beside it
function pass() {
  if (!box || box.isDestroyed()) return; const is = ROUND.includes(shape) && box.isVisible(); if (!is || shape === 'small') opens(false); if (!is) over = false;
  const on = passes || (is && !over && !held); const how = `${on} ${on && !passes && !linux}`; if (how !== passing) { passing = how; if (on && !passes && !linux) box.setIgnoreMouseEvents(true, { forward: true }); else box.setIgnoreMouseEvents(on); }
  clocks(is);
}
/** The clock of the round buttons. Where the system's side can say that the mouse is near one (screen.near), it runs only then, and as long as something is open there: while nothing happens nothing is asked and nothing ticks. */
function clocks(is) {
  const at = shape === 'small' ? dot : spot; const wakes = is && at && screen.near && !mouse; const runs = is && (!wakes || over || opened || !!screen.near(at.window, reach)); if (!is && screen.near) { screen.near(null); seat = null; }
  if (runs && !nearby) { nearby = setInterval(reach, 50); if (nearby.unref) nearby.unref(); } else if (!runs && nearby) { clearInterval(nearby); nearby = null; }
}
const opens = (on) => { if (on === opened) return; opened = on; since = Date.now(); toBoxWindow({ kind: 'over', on }); };
/** Where the mouse is, if it is near `r`: the system's side looks and says it when it is new. Asked for twenty times a second it took a fifth of a processor core on Windows while nothing happened. */
const beside = (r) => (screen.near && !mouse ? screen.near(r, reach) : pointer());
/** The small buttons come when the mouse rests on the button, and go a moment after it has left. */
function reach() {
  if (box.isDestroyed() || !ROUND.includes(shape) || !box.isVisible()) { pass(); return; } if (held || gliding) return; const at = shape === 'small' ? dot : spot; if (!at) return; const p = beside(at.window); const t = Date.now();
  if (shape === 'small') { const here = !!p && looks.onSmall(dot, p); if (here !== over) { over = here; pass(); } if (!passes) idle.hover(here ? p : null); clocks(true); return; }
  const on = !!p && looks.onVoice(spot, p, opened); if (on !== over) { over = on; since = t; idle.use(); pass(); }
  if (passes) return; if (on && !opened && t - since >= 400) opens(true); else if (!on && opened && t - since >= 700) opens(false); clocks(true);
}
/** The wave on the voice button shows how loud the microphone is, while it listens. */
let care = null; const said = (samples) => { voice.hear(samples); wave(samples); if (care) care.sound(samples); }; // the microphone; `care`: who looks after it (lib/mic-care.js)
function wave(samples) { if (!(samples instanceof Float32Array) || !samples.length || samples.length > 16000) return; const level = loudness.hear(samples); if (level === null) return; if (cards && cards.id()) paper.send({ kind: 'level', level }); if (shape !== 'voice' || !box.isVisible()) return; const v = voice.status(); if (v.listening && v.from !== 'win') toBoxWindow({ kind: 'level', level }); }
/**
 * The user has chosen another look, or tries one while a slider moves: the window and what the system draws in it follow at once, and the bar or the box, where it stands. How see-through it is
 * the page does itself (--own in style.css): so whatever makes the window more see-through for a moment, solid() brings it back to what the user has chosen, and a question is there whole.
 */
function dress(s) {
  const was = worn; worn = looks.lookOf(s); nativeTheme.themeSource = worn.theme === 'light' ? 'light' : 'dark'; if (looks.KEYS.every((k) => was[k] === worn[k])) return;
  if (win && !win.isDestroyed()) { if (!CLEAR) win.setBackgroundColor(looks.GROUND[worn.theme]); cornerButtons(); }
  if (paper) paper.dress(worn); if (!box || box.isDestroyed()) return; toBoxWindow({ kind: 'look', look: worn }); if (asked) return; idle.use(4000); if (shape === 'small' && !floats.trace(worn, free())) become('none'); else if (shape === 'small' && !service.busy() && !service.facts()) grow(); // what is changed is seen on it
  if (['barSize', 'boxWide', 'boxShows', 'boxSide'].some((k) => was[k] !== worn[k])) { if (was.boxSide !== worn.boxSide) putAt.box = null; if (was.barSize !== worn.barSize) tall = Math.max(56, Math.round((tall * worn.barSize) / was.barSize)); loose = Date.now() + 800; if (box.isVisible() && !gliding && !(held && held.moves)) { set(spotFor(shape)); if (ROUND.includes(shape)) sayShape(); } }
}
/** The user has taken hold of it: it goes with the mouse, everywhere, until they let go; there it stays. */
let held = null;
function grab({ on, moves } = {}) {
  if (on) { const c = screen.getCursorScreenPoint(); const [x, y] = box.getPosition(); letDrop(); held = { dx: c.x - x, dy: c.y - y, moves: false, timer: null, at: Date.now() }; return; }
  if (!held) return; if (!moves) { letDrop(); return; } if (held.moves) return; held.moves = true; clearTimeout(hiding); gliding++;
  const follow = () => { if (!held || box.isDestroyed()) return; if (Date.now() - held.at > 60000) { letDrop(); return; } const c = screen.getCursorScreenPoint(); const b = box.getBounds(); const x = c.x - held.dx; const y = c.y - held.dy; if (x !== b.x || y !== b.y) set({ ...b, x, y }); }; follow(); held.timer = setInterval(follow, 8);
}
function letDrop() {
  if (!held) return; const h = held; held = null; clearInterval(h.timer); if (!h.moves || box.isDestroyed()) return; if (shape === 'voice') { gliding = 0; stays(); return; } if (shape === 'small') { gliding = 0; const w = box.getBounds(); putSmall(Math.round(w.x + w.width / 2), Math.round(w.y + w.height / 2)); const to = spotFor('small'); if (w.x !== to.x || w.y !== to.y) glide('small', 120); pass(); idle.shrunk(pointer()); /* the hand that let it go there does not open it */ return; } if (shape === 'bar') follows(); putAt[shape] = box.getPosition(); const to = spotFor(shape); putAt[shape] = [to.x, to.y]; const b = box.getBounds();
  if (b.x !== to.x || b.y !== to.y || b.width !== to.width || b.height !== to.height) glide(shape, 120); // never left half outside the screen
}
/** The bar or the voice button was moved: from now on its trace is where that is again. */
const follows = () => { if (store.settings().smallAt) store.set({ smallAt: '' }); };
/** The voice button was put there: that is kept, for the next start too. Its text and its small buttons go to the side that has room for them now, and the button stays where it is. */
function stays() {
  const b = box.getBounds(); const was = spot; if (!was) return; follows(); store.set({ voiceAt: `${b.x + was.x - was.window.x},${b.y + was.y - was.window.y}` }); const to = spotFor('voice'); since = Date.now();
  if (was.left !== spot.left || was.up !== spot.up) swap('voice'); else if (b.x !== to.x || b.y !== to.y) glide('voice', 120); pass();
}
/** Between a round button and the bar or the box nothing glides: the window is clear for a moment, and there it is as the other. */
let swaps = 0; function swap(kind) { letDrop(); const me = ++gliding; const last = ++swaps; if (!ROUND.includes(kind)) tall = 132; /* not as tall as the last box was: it only grows, and what is too much would take the clicks unseen */ box.setOpacity(0); set(spotFor(kind)); sayShape(); setTimeout(() => { if (box.isDestroyed()) return; if (me === gliding) { gliding = 0; set(spotFor(kind)); } if (last === swaps) box.setOpacity(clear ? 0.3 : 1); /* also when it is on its way to somewhere else by now: or it would stay unseen */ }, 90); }
/** One swift way from here to there; it can be turned round in the middle. */
function glide(kind, ms = 260) {
  const from = box.getBounds(); const t0 = Date.now(); const me = ++gliding; let calm = false; try { calm = require('electron').systemPreferences.getAnimationSettings().prefersReducedMotion; } catch (_) {}
  const step = () => {
    if (me !== gliding || box.isDestroyed()) return; const to = spotFor(kind); if (held && held.moves) { set({ ...box.getBounds(), width: to.width, height: tall }); gliding = 0; return; } const p = calm ? 1 : Math.min(1, (Date.now() - t0) / ms); const k = 1 - (1 - p) ** 3; const mix = (n) => from[n] + (to[n] - from[n]) * k;
    set({ x: mix('x'), y: mix('y'), width: mix('width'), height: ROUND.includes(kind) ? to.height : Math.max(tall, p < 1 ? mix('height') : tall) }); if (p < 1) setTimeout(step, 8); else gliding = 0;
  }; step();
}
/** From the bar to the box when a job begins, and back when the work is over; or whatever the user has chosen for the one and the other. `must`: there is something to be seen, also when nothing is to float. */
function become(kind, must = false) {
  if ((asked && kind !== 'ask') || (writes && ['voice', 'small', 'none'].includes(kind))) return; idle.use(); clearTimeout(turning); clearTimeout(hiding); const was = shape; const none = kind === 'none'; if (kind === 'small' && was !== 'small') { came = box.isVisible() ? was : rest(); left = !box.isVisible() ? null : was === 'voice' && spot ? round(spot) : box.getBounds(); }
  shape = none ? 'box' : kind; if (shape === 'box' && was !== shape && !(was === 'small' && came === 'box')) putAt.box = null; if (ROUND.includes(kind)) spotFor(kind); sayShape(); // where it was dragged to counts for that job
  if (none) { box.hide(); pass(); return; }
  if (!box.isVisible()) { if (kind === 'bar' && !must && !lasts()) return; appear(); } else if (was !== kind) { if (ROUND.includes(was) || ROUND.includes(kind)) swap(kind); else glide(kind); } pass(); if (kind === 'small' && was !== kind) { const p = pointer(); over = false; idle.shrunk(p && looks.onSmall(dot, p) ? p : null); }
}
/** It is there again, whole, in its place. */
function appear() { gliding = 0; set(spotFor(shape)); solid(); if (ROUND.includes(shape)) sayShape(); box.showInactive(); pass(); }
/** "Are you OK?" takes the middle of the screen, large enough to be read from across the room, and the keyboard, so that any key is an answer. Then everything is as before. */
let asked = false; let stood = false;
function askLoud(on) {
  if (on === asked || box.isDestroyed()) return;
  if (on) { stood = box.isVisible(); clearTimeout(hiding); clearTimeout(turning); if (writes) write(false, true); letDrop(); solid(); asked = true; become('ask'); keysFor(true, () => box.focus()); return; }
  asked = false; keysFor(false); become(!full ? due() : service.busy() ? 'box' : 'bar', !!full); if (!stood) hideSoon(8000); if (!win.isVisible()) handBack();
}
/** The user wants to write: first SwoopDive's hands rest, then the keyboard goes there, so nothing it types can land in it. Afterwards the app they were in has the keyboard again. `gone`: they went to another window themselves. */
async function write(on, gone = false) {
  if (on === writes || (on && asked)) return; writes = on; if (box.keepOnTop) stayOnTop();
  if (on) { clearTimeout(hiding); if (shape === 'voice') become('bar'); else if (shape === 'small') become(service.busy() ? 'box' : 'bar'); await service.writing(true); if (!writes || box.isDestroyed()) return; wroteAt = Date.now(); const may = keysFor(true, () => box.focus()); if (may) await may; toBoxWindow({ kind: 'bar', write: true }); return; }
  if (!box.isDestroyed()) { toBoxWindow({ kind: 'bar', wrote: true }); const back0 = !gone && box.isVisible(); if (back0) box.hide(); const may = keysFor(false, () => { if (back0) box.showInactive(); }); if (may) await may; if (!gone && !win.isVisible()) await handBack(); }
  await service.writing(false); hideSoon(service.busy() ? 3000 : 8000);
}
function toBox(e) {
  const ms = reads(e); if (shape === 'small' && (called() || (ms && e.kind !== 'ended' && !service.busy() && !service.facts()))) grow(); if (ms) idle.use(ms); // something is told there, or they talk to it
  if (awake) { if (e.kind === 'started') awake.work('job', true); else if (e.kind === 'ended') awake.work('job', false); else if (e.kind === 'facts' && (e.starts || e.over || e.failed)) awake.work('facts', !!e.starts); }
  if (e.kind === 'facts') { if (e.starts) become(due()); toBoxWindow(e.ready && voice && voice.on() && store.settings().voiceWake ? { ...e, name: store.settings().callName } : e); if (e.starts || e.over || e.failed) menus(); return; }
  if (e.kind === 'started' || e.kind === 'switched') quick = e.kind === 'started' && !!e.quick; const was = full; const now = floats.whole(e); if (now || ['started', 'ended'].includes(e.kind) || (was === 'job' && floats.goesOn(e)) || (was !== 'job' && (['schedule', 'watch', 'standby'].includes(e.kind) || (e.kind === 'voice_did' && !e.error)))) full = now;
  if ((e.kind === 'started' && !e.quick) || e.kind === 'switched') become(service.facts() ? due() : floats.works(worn, free())); else if (now === 'job') { if (ROUND.includes(shape) || !box.isVisible()) become('box'); } else if (now && e.kind !== 'ended') { if (ROUND.includes(shape)) become('bar'); } else if (was && !full && e.kind !== 'ended') { if (was === 'job') { if (shape !== due()) become(due()); } else hideSoon(6000); } toBoxWindow(e); if (e.kind === 'files' && !service.busy()) hideSoon(8000); if (e.kind === 'listens' && !e.text) menus(); if (e.kind === 'noted' && !service.busy()) hideSoon(12000);
  if (e.kind === 'ended') { clearTimeout(turning); turning = setTimeout(() => { if (service.facts()) return; become(full || shape === 'bar' ? 'bar' : shape === 'voice' && worn.floats === 'none' ? 'voice' : rest(), !!full); hideSoon(e.passed ? 1500 : e.tells ? 25000 : e.status === 'done' ? 8000 : 15000); }, shape === 'box' ? 500 : 0); } // "Done" is seen where one was looking
}
/**
 * The bar and the box lie on top of everything and stay where they are: SwoopDive works underneath. Where it is about to click or drag they turn see-through, so
 * the user watches the real click, and let the mouse pass, where the click comes from the system's own mouse. A moment later they are as before.
 */
async function makeWay(points) {
  const at = points.map(onScreen); worked = at[at.length - 1] || worked; if (paper && paper.makeWay(at) && !mac) await new Promise((r) => setTimeout(r, 40)); if (!box || box.isDestroyed() || !box.isVisible()) return;
  const b = seenPart(); if (!at.some((p) => p.x > b.x - 14 && p.x < b.x + b.width + 14 && p.y > b.y - 14 && p.y < b.y + b.height + 14)) return;
  if (held) return; const drags = points.length > 1; clearTimeout(clearing); clearing = setTimeout(solid, drags ? 5000 : 900);
  if (!clear) { clear = true; box.setOpacity(0.3); } if ((!mac || drags) && !passes) { passes = true; pass(); await new Promise((r) => setTimeout(r, 40)); }
}
let clear = false; let passes = false; let clearing = null; // see-through; the mouse goes through it; until when
function solid() { clearTimeout(clearing); clear = false; if (box.isDestroyed()) return; box.setOpacity(1); if (passes) { passes = false; pass(); } }
function showWindow() { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function hideBar() { if (asked) return; clearTimeout(hiding); full = ''; if (writes) write(false, true); if (shape !== 'voice' && box.isVisible() && due() === 'voice') { become('voice'); return; } if (floats.trace(worn, free())) become('small'); else { box.hide(); pass(); } if (voice && ['bar', 'next'].includes(voice.status().from)) voice.cancel(); }
/** `quietly`: without taking the keyboard from the app in front, which a running job may be typing into. */
function showBar(quietly = false) {
  if (asked) return;
  clearTimeout(hiding); idle.use(); asker = 'bar'; const was = shape; if (recs()) shape = 'box'; else if (!service.busy() && !service.facts()) { clearTimeout(turning); shape = quietly && !full && !writes && !service.holds() ? rest() : 'bar'; } else { if (shape === 'small') { shape = large(); if (shape === 'box' && came !== 'box') putAt.box = null; } if (!quietly && shape === 'voice') shape = 'bar'; }
  if (!box.isVisible()) appear(); else if (was !== shape && [was, shape].some((x) => ROUND.includes(x))) swap(shape); sayShape(); pass(); toBoxWindow({ kind: 'bar' }); if (!quietly && !testFile) write(true);
}
/** The list of the AIs in the bar (ui/ai-menu.js): it opens where there is room, above the bar or below it, and as long as it is there nothing hides the bar. The voice button has no room for it: there the bar comes for as long (`soon`: and goes again at once). */
let listed = ''; let cameFrom = null;
function listAis(on, soon = false) {
  if (!on) { const b = box.getBounds(); if (cameFrom && listed && cameFrom.shape === shape && cameFrom.x === b.x) set({ ...b, y: listed === 'up' ? cameFrom.y + cameFrom.height - b.height : cameFrom.y }); cameFrom = null; listed = ''; hideSoon(soon ? 300 : 4000); return { ok: true }; } clearTimeout(hiding); idle.use(); if (ROUND.includes(shape) || !box.isVisible()) { full = 'read'; become('bar', true); }
  const b = box.getBounds(); const a = screen.getDisplayMatching(b).workArea; const over = b.y + b.height - a.y; const under = a.y + a.height - b.y; listed = shape === 'bar' && (!putAt.bar || over > under) ? 'up' : 'down'; cameFrom = { ...b, shape }; const room = Math.max(listed === 'up' ? over : under, Math.min(a.height, looks.list(shape, worn))); return { ok: true, up: listed === 'up', room: Math.min(looks.most(shape, worn), room) };
}
/** The + button: the system's own dialog. A running job rests meanwhile, so that nothing it types can land there. */
let picking = false;
async function pick(inWindow) {
  if (picking) return { ok: true, none: true }; picking = true; const o = { title: 'Files for SwoopDive', message: 'Photos, videos, documents or any other file, up to 300 MB each', buttonLabel: 'Add', properties: ['openFile', 'multiSelections'] };
  try { await service.writing(true); if (mac && !inWindow) app.focus({ steal: true }); const r = await (inWindow ? dialog.showOpenDialog(win, o) : dialog.showOpenDialog(o)); return r.canceled || !r.filePaths.length ? { ok: true, none: true } : await service.call('addFiles', { paths: r.filePaths }); } finally { picking = false; if (!writes) await service.writing(false); if (!inWindow && !writes && !win.isVisible()) await handBack(); }
}
/** A right click on the bar, the box or a round button. */
function barMenu() {
  if (asked) return; choosing = true; const to = (page, set1) => { if (writes) write(false, true); showWindow(); win.webContents.send('event', { kind: 'goto', page, ...(set1 ? { set: set1 } : {}) }); };
  Menu.buildFromTemplate([...(shape === 'small' ? [{ label: 'Open the bar', click: () => showBar() }] : floats.trace(worn, free()) ? [{ label: 'Shrink to the small button', click: () => { full = ''; if (writes) write(false, true); become('small'); } }] : []), ...(floats.trace(worn, free()) ? [{ label: 'When it shrinks…', click: () => to('look-bar', 'shrinkAfter') }] : []), { type: 'separator' }, { label: 'Settings and history…', click: () => to('settings') }]).popup({ window: box, callback: () => { choosing = false; idle.use(); } });
}
const hid = () => !box.isVisible() || shape === 'small';
function toggleBar() { if (!hid() && (writes || testFile)) hideBar(); else showBar(); }
/** What opening the app shows: the bar; the window as long as something is missing for the first job, or when the bar is there already. */
/** The first page is still to be shown: it asks for the name. */
let asksName = !testFile; const greets = (s) => asksName && !((s && s.settings) || {}).welcomed;
function open() { const s = service.call('state'); Promise.resolve(s).then((v) => { if (!v || !v.who || greets(v) || v.access.some((x) => x.needed && !x.on) || (!hid() && !service.busy())) showWindow(); else showBar(rest() === 'voice'); }).catch(showWindow); }
/** Between jobs the bar stays, to write or talk to, unless the user wants it gone. In a talk it stays until they close it. */
/**
 * The card at the top of the screen (lib/card.js, its window in lib/card-host.js): what is about to happen, "Don't" and "Allow". What it shows, the box and the bar need not show whole. Where the user wants the questions
 * in the box, or a desktop tells no program where the mouse is, everything is asked there. `worked`: where SwoopDive clicked last, so the card comes on that screen.
 */
let paper = null; let cards = null; let worked = null; let open1 = null; const atTop = () => !!paper && worn.asksAt === 'top' && free(); const onScreen = (p) => (mac ? { x: p.x, y: p.y } : screen.screenToDipPoint({ x: Math.round(p.x), y: Math.round(p.y) }));
function makeCard(fake) {
  const { createCards } = require('./lib/card'); let esc = false; const file = path.join(__dirname, 'ui', 'card.html'); const keys = { on(f) { if (esc) return; try { esc = globalShortcut.register('Escape', f); } catch (_) {} }, off() { if (esc) { esc = false; globalShortcut.unregister('Escape'); } } };
  cards = createCards({ sending: require(CORE).sending, show: (c, where) => { if (c) toBoxWindow({ kind: 'carded' }); return paper.show(c, where); }, /* a list that is open in the bar closes: the question goes first */ ear: (on) => { if (voice) voice.asks(on); if (!on) paper.send({ kind: 'ear', on: false }); } });
  paper = require('./lib/card-host').createCardHost({ pane: (size) => { const w = floating(size, 'SwoopDive asks'); if (linux) linux.windowHint(CORE, linux.idOf(w.getNativeWindowHandle()), 'nokeys').catch(() => {}); return w; }, page: file, screen, look: () => worn, box: () => (box && !box.isDestroyed() && box.isVisible() ? (listed && cameFrom ? cameFrom : shape === 'voice' && spot && !aired ? round(spot) : seenPart()) : null), cursor: () => (mouse ? mouse.at() : screen.getCursorScreenPoint()), near: () => worked, esc: keys, press: (id, what) => cards.press(id, what), seen: (id) => cards.seen(id), unseen: !!(fake && fake.unseen), linux: !!linux, signed: !!linux || process.platform === 'win32' });
}
/** Does the card show this? Then the event says so, and the box does not become a question. */
function toCard(e) {
  if (e.kind === 'pill') { if (cards && e.over) { if (cards.kind() === 'soon') cards.close(); } else if (paper) paper.send({ kind: 'still', still: e.still, left: e.left }); return null; } if (!cards) return e;
  if (e.kind === 'started') { if (cards.kind() !== 'asks' || !e.quick) cards.close(); if (atTop()) paper.warm(); if (voice && atTop()) voice.near(); return e; }
  if (e.kind === 'ended') { cards.close(); if (e.passed && open1 && atTop()) { ask(open1); return e; } open1 = null; } if (!atTop()) return e; const { cardFor, cardOf } = require('./lib/card'); const how = cardFor(e, store.settings()); if (!how) return e;
  if (how === 'tells') { cards.open({ kind: 'tells', about: '', title: 'Your computer asks you something', more: e.reason || '', ms: 0, no: '', yes: 'OK', all: '' }, () => {}, { reads: 12000 }); return { ...e, card: true }; }
  if (how === 'soon') { cards.open(cardOf(e), (a) => { if (a) service.answer(a !== 'no'); }, { where: e.spot ? onScreen(e.spot) : null, failed: () => toBox(e) }); return { ...e, card: true }; }
  if (e.kind === 'confirm') { last = e; return { ...e, card: true }; } open1 = e; ask(e); return { ...e, card: true };
}
let last = null; // what the engine's question is about, told just before it asks
/** The question at the end of a job. It stands there for some minutes; after that a "yes" in the bar or the box counts as before. */
function ask(e) { const { cardOf } = require('./lib/card'); cards.open(cardOf(e), (a) => { if (!a) return; open1 = null; if (a === 'no') { service.call('no'); toBoxWindow({ kind: 'left' }); if (!service.busy()) hideSoon(3000); } else { asker = 'bar'; full = ''; Promise.resolve(service.call('yes', { all: a === 'all' })).then((r) => { if (!r || !r.ok) { showBar(true); toBoxWindow({ kind: 'voice_did', did: 'run', error: (r && (r.error || r.why)) || 'That did not work.' }); } }); } }, { reads: 300000, failed: () => { open1 = null; toBox(e); } }); }
/** A question in the middle of a job that waits (service.js). When the card cannot be seen, the computer's own window asks. */
function askHere(x, dialog) {
  if (!atTop()) return dialog(); const { cardOf } = require('./lib/card'); const e = last && x && x.category ? last : { kind: 'confirm', asks: { kind: '', title: String(((x && x.lines) || ['Do this'])[0]), detail: '', waits: true } }; last = null;
  return new Promise((done) => { let id = 0; const off = () => { if (cards.id() === id) cards.close(); }; const end = (yes) => { if (x && x.signal) x.signal.removeEventListener('abort', off); done(yes); }; id = cards.open(cardOf(e), (a) => end(a === 'yes' || a === 'all'), { reads: 118000, where: e.spot ? onScreen(e.spot) : null, failed: () => Promise.resolve(dialog()).then(end) }); if (x && x.signal) { if (x.signal.aborted) off(); else x.signal.addEventListener('abort', off, { once: true }); } });
}
/** An example of the card, for whoever chooses when it comes: it says so, and does nothing. */
function showCard() {
  if (worn.asksAt !== 'top') return { ok: false, error: 'Questions show in the box now. You can change that under Look and voice, Floating bar.' }; if (!atTop()) return { ok: false, error: 'On this desktop questions show in the box.' }; if (cards.id()) return { ok: false, error: 'A question is there already.' };
  const s = store.settings(); const waits = s.approvals === 'ask' || s.sends === 'ask' || s.payAsk !== 'never'; const { cardOf } = require('./lib/card'); cards.open({ ...cardOf({ asks: { kind: 'pay', title: 'Pay $64 at Bloom & Co.', detail: 'Only an example: nothing is paid.', waits, ms: 6000 } }), about: 'example' }, () => {}, { listens: false, reads: waits ? 12000 : 6000 }); return { ok: true };
}
/** What the microphone hears while a card asks: the time stands still from the first sound of a voice on, and the card shows that it listens. True: this is for the card alone. */
function hearsCard(e) {
  if (!cards || !/^voice/.test(e.kind)) return false; const own = e.kind === 'voice' && (e.from === 'card' || e.was === 'card') && !e.error; if (cards.id()) { if (e.speaks) service.speaks(cards.meant(e.text)); if (e.kind === 'voice_did' || (e.final && !e.text)) service.speaks(false); if (e.kind === 'voice') paper.send({ kind: 'ear', on: !!voice && voice.status().listening && !!cards.card().no, text: e.text || '' }); } return own || e.did === 'card';
}
const lasts = () => store.settings().floats !== 'none' || !!(service && service.absent && (service.absent.standby.on() || service.absent.watch.on())) || !!(service && service.schedule && service.schedule.show()) || !!(voice && voice.on() && store.settings().voiceStay);
/** Something was to be read, or the user was writing: soon it is as they have chosen, the voice button, the box, or nothing. A question stays until it is answered. */
function hideSoon(ms) {
  clearTimeout(hiding); if (recs()) return; if (lasts() && !full && !service.busy() && [rest(), 'small'].includes(shape)) return;
  hiding = setTimeout(() => {
    if (hid() || writes || picking || listed || ['job', 'end'].includes(full) || (voice.status().listening && !voice.status().lasting)) return; if (full === 'read' && shape !== 'voice' && idle.at()) { hideSoon(3000); return; } full = ''; // not while the mouse rests on what is read
    if (service.busy() || service.facts() || recs()) { if (shape !== due() && !(quick && shape === 'bar')) become(due()); } else if (service.holds()) return; else if (!lasts()) hideBar(); else if (shape !== rest()) become(rest());
  }, ms);
} // a file that lies there waits for its words

let pressed = 0; let letGo = null; let rests = false; // the user has paused the job
/** The shortcut: with voice on it listens at once, for as long as it is held or until the sentence is over; without, it opens the bar. */
function shortcut() {
  if (!voice || !voice.on()) { toggleBar(); return; }
  const now = Date.now(); const held = now - pressed < 600; pressed = now;
  // Windows calls again and again while the keys are down; when that ends, they were let go.
  if (held && voice.status().from === 'bar') { voice.hold(); clearTimeout(letGo); letGo = setTimeout(() => voice.done(), 250); return; }
  if (voice.status().listening) { voice.done(); return; }
  showBar(service.busy() || rest() === 'voice'); voice.begin({ from: 'bar' });
}
/** For a run from source only, when asked for: what was heard and done, one line each. A built app never writes it. */
const log = !app.isPackaged && process.env.SWOOPDIVE_APP_LOG ? (t) => console.log(`${new Date().toTimeString().slice(0, 8)} ${t}`) : () => {};
const told = (e) => {
  if (service && /^voice/.test(e.kind)) service.heard(e); // for the raw log; what the service tells itself is in it already
  const q = (t) => `“${String(t || '').slice(0, 300)}”`;
  if (e.kind === 'voice' && e.final) log(e.text ? `HEARD ${q(e.text)}` : 'HEARD nothing that was a word'); else if (e.kind === 'voice' && e.error) log(`voice: ${e.error}`); else if (e.kind === 'voice' && e.next) log('listening for what comes next'); else if (e.kind === 'voice_passed') log('(somebody spoke, without “Hey SwoopDive”: not kept)');
  else if (e.kind === 'voice_did') log(`  → ${e.error || e.why || { run: e.quick ? 'a simple command' : 'a job for the AI', steer: 'told to the running job', stop: 'stop', bye: 'the talk is over', nothing: 'nothing is running', rest: 'paused', goon: 'goes on' }[e.did] || e.did}`);
  else if (e.kind === 'action') log(`  step: ${e.command}${e.ok === false ? ` (failed)${e.why ? `: ${e.why}` : ''}` : ''}`); else if (e.kind === 'switched') log(`  ${e.text}`); else if (e.kind === 'ended') log(`  ${e.status}: ${e.message}`);
};
const liveLog = require('./lib/live-log').createLiveLog(); // the log on the Job page follows the job step by step
const tell = (e) => {
  if (e.kind === 'voice' && e.error && care && care.state().why) { e = { ...e }; delete e.error; } // why it hears nothing stands in the bar already, with what helps
  if (e.kind === 'own_record') { // the red sign, for as long as what the user does is written down; then the window with the steps
    if (e.on) { full = ''; become('box', true); menus(); } toBoxWindow(e); if (e.on === false) { menus(); clearTimeout(turning); turning = setTimeout(() => { if (recs() || service.busy()) return; become(rest(), true); hideSoon(1500); }, 1200); if (e.job && e.job.lines.length) { showWindow(); win.webContents.send('event', { kind: 'goto', page: 'jobs' }); } }
  }
  if (/^own_/.test(e.kind)) { if (owns) owns.event(e); if (win && !win.isDestroyed()) win.webContents.send('event', e); return; } // the user's own jobs: only the page and the menus want to know
  if (e.kind === 'ended' && upkeep) upkeep.ended(e);
  if (/^mic_/.test(e.kind)) { if (win && !win.isDestroyed()) win.webContents.send('event', e); toBox(e); const says = e.kind === 'mic_other'; if ((e.on || says) && hid()) showBar(true); if (e.on !== undefined || says) hideSoon(e.on ? 30000 : says ? 9000 : 4000); return; } // it is deaf, hears again, or tells which microphone it has taken or put right: nobody would read that on the small button
  if (absent && ['sound', 'speak', 'hush'].includes(e.kind)) hears.own(absent.speaks(e)); // what SwoopDive says itself is no part of a call or a talk
  if (e.kind === 'sound') { if (win && !win.isDestroyed()) win.webContents.send('event', e); toBoxWindow({ kind: 'talks', on: true }); return; } // our own voice: the main window plays it, the ring on the bar shows it
  if (e.kind === 'voice_maybe') { toBoxWindow({ kind: 'maybe' }); return; } if (hearsCard(e)) return; e = toCard(e); if (!e) return; told(e); if (e.kind === 'voice_passed') return; toBox(e); { const seen = liveLog(e); if (seen && win && !win.isDestroyed()) win.webContents.send('event', seen); } if (e.kind === 'step') return; if (voice && !e.away) voice.aloud(e); if (e.kind === 'watch') { askLoud(!!e.on && ['asks', 'loud'].includes(e.phase)); if (e.on && ['calls', 'over'].includes(e.phase) && hid()) showBar(true); } if (e.kind === 'standby' && (e.on ? hid() : e.report)) showBar(true); if (e.kind === 'schedule') { if (e.text && hid()) showBar(true); if (e.text && e.show && e.show.type === 'remind') shell.beep(); if (!e.show && !service.busy() && !writes) hideSoon(e.text ? 20000 : 4000); return; } if (['started', 'idle', 'rests'].includes(e.kind)) { rests = e.kind === 'rests' && e.on; menus(); setKeys(); }
  if (e.kind === 'voice_text' && e.from !== 'win') { showBar(); return; } if (writes) return; if (service.busy()) { if (/^voice/.test(e.kind) && voice && !voice.status().listening && box.isVisible() && shape !== due()) hideSoon(e.error ? 12000 : 4000); return; }
  if (e.kind === 'voice_did' && e.did === 'setting' && e.page && win && !win.isDestroyed()) { showWindow(); win.webContents.send('event', { kind: 'goto', page: e.page }); }
  if (e.kind === 'voice_did' && e.did === 'bye') hideSoon(300); else if (e.kind === 'voice_did' && !(e.did === 'run' && e.ok)) hideSoon(e.error ? 12000 : e.why ? 4000 : 1500); if (e.kind === 'voice' && (e.nothing || e.error)) hideSoon(e.error ? 8000 : 3000);
};

/** On a Mac the app of a window that was written in can stay the one in front, without any window: "the browser in front" would be nobody's. Hidden for a moment, it gives the front back to the app the user was in; the bar comes back at once. */
async function handBack() {
  if (!mac || !app.isActive()) return false; const seen = box.isVisible(); app.hide(); for (let i = 0; i < 40 && !(app.isHidden() && !app.isActive()); i++) await new Promise((r) => setTimeout(r, 10)); if (seen) box.showInactive(); return true;
}

/** Before a job the app's windows leave the screen, so the app the user was in is in front again. */
async function away() {
  const front = mac ? app.isActive() : win.isFocused(); wasVisible = win.isVisible() && !win.isMinimized(); clearTimeout(hiding); const wrote = writes; if (wrote) await write(false);
  if (!mac) { if (wasVisible) win.minimize(); } else {
    // Hiding the whole app gives the screen back to the app the user was in, but takes the bar along, and showing that brings every window back. So the window is hidden by itself, the app only when it is in front, and the bar comes back at once.
    if (wasVisible) win.hide(); await handBack();
  }
  // Only a window of ours that was in front has to be waited for; called by name there is none.
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (wasVisible) await wait(front || !mac ? 350 : 120); else if (wrote || front) { for (let i = 0; i < 10 && BrowserWindow.getFocusedWindow(); i++) await wait(20); await wait(120); }
  // The field in the bar has given the keyboard back before the order comes here, but the system may take a moment to bring another window to the front. A job that begins before that looks at SwoopDive itself and finds nothing to click.
  const ours = () => (mac && app.isActive()) || BrowserWindow.getAllWindows().some((w) => w.isVisible() && w.isFocused()); const since = Date.now(); let pushed = false;
  while (ours() && Date.now() - since < 600) { if (!pushed && Date.now() - since > 200) { pushed = true; if (mac) await handBack(); else if (box && !box.isDestroyed()) box.blur(); } await wait(20); }
  if (Date.now() - since > 200) service.log('helper', { text: ours() ? 'SwoopDive itself is still in front, no other window came there' : 'It took a moment until another window was in front', ok: !ours(), why: `${Date.now() - since} ms` });
}
/** The window comes back when the job was started there; otherwise the bar tells what came of it. */
function back() { if (wasVisible && asker === 'win') { if (win.isMinimized()) win.restore(); win.showInactive(); } }

const desk = linux && linux.createAccess({ core: CORE }); let seeThrough = false; // what this Linux desktop lets us do; can windows be see-through
const { controlName } = require('./lib/permission-names');
const PANES = { screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture', control: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility', mic: mac ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone' : 'ms-settings:privacy-microphone', camera: mac ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera' : 'ms-settings:privacy-webcam' };
let mayLook = null; /* tests with a made-up camera answer for the system */
/** The camera is opened by the same window, only for a picture that the AI takes for the user; on a Mac the system asks the user the first time. */
const camera = require('./lib/camera').createCamera({
  page: (e) => { if (win && !win.isDestroyed()) win.webContents.send('event', e); }, show: (e) => toBoxWindow(e), on: () => !!store && store.settings().camera !== false, log: (t) => { log(t); if (service && !/^The camera is (?:on|off)$/.test(t)) service.log('note', { text: t, ok: false }); },
  may: async () => { if (mayLook) return mayLook(); if (linux) return ''; let s = systemPreferences.getMediaAccessStatus('camera'); if (mac && s === 'not-determined') { log('camera: macOS asks the user now'); s = (await systemPreferences.askForMediaAccess('camera').catch(() => false)) ? 'granted' : 'denied'; } return s === 'granted' ? '' : mac ? 'macOS does not let SwoopDive use the camera. Turn it on in System Settings, Privacy & Security, Camera.' : 'Windows does not let SwoopDive use the camera. Turn it on in the Settings of Windows, Privacy & security, Camera.'; },
});
const noMic = (p) => { const asked = voice.status().listening; voice.micFailed(p.error); if (care) care.failed({ ...p, asked }); };
/** The window opens the microphone; on a Mac the system is asked first, and a no is said, not silence. */
function micSwitch() {
  let want = false; let asks = null; let last = false; let bare = false; const page = (on, was = !on) => { if (!win || win.isDestroyed()) return null; const gone = !on && was ? new Promise((r) => { closedMic = r; setTimeout(r, 800); }) : null; win.webContents.send('event', { kind: 'mic', on, ...(on && bare ? { bare } : {}), ...(on ? { wish: store.settings().micName } : {}) }); return gone; }; // closing is over when the window says so
  const own = linux && linux.microphone ? linux.microphone({ hear: said, failed: (error) => noMic({ error, why: 'none' }), page, opened: (p) => { if (care) care.opened(p); if (win && !win.isDestroyed()) win.webContents.send('event', { kind: 'mic_names', name: p.name, names: p.names }); } }) : null; // where the app hears by itself, the window is asked only when that does not work
  const send = (on) => { const was = last; last = on; if (!!on !== !!was && service) service.log('voice', { text: `The microphone is ${on ? 'on' : 'off'}` }); return own ? own(on, store.settings().micName) : page(on, was); };
  return async (on, raw = false) => {
    want = on; bare = raw; if (!on || !mac) return send(on);
    let s = systemPreferences.getMediaAccessStatus('microphone'); if (s === 'not-determined') { log('microphone: macOS asks the user now'); asks = asks || systemPreferences.askForMediaAccess('microphone').catch(() => false); s = (await asks) ? 'granted' : 'denied'; asks = null; } else await null;
    log(`microphone: ${s}`); if (!want) return null;
    return s === 'granted' ? send(true) : noMic({ why: 'off', error: 'macOS does not let SwoopDive use the microphone. Turn it on in System Settings, Privacy & Security, Microphone.' });
  };
}
const micLine = () => (voice && voice.on() ? [{ id: 'mic', name: 'Microphone', needed: false, on: !!linux || systemPreferences.getMediaAccessStatus('microphone') === 'granted', why: 'Lets SwoopDive hear you while you talk to it. The sound stays on this computer.' }] : []);
const eyeLine = () => (linux || !store || store.settings().camera === false ? [] : [{ id: 'camera', name: 'Camera', needed: false, on: systemPreferences.getMediaAccessStatus('camera') === 'granted', why: 'Lets SwoopDive look when you say “look at me” or hold something up. It is on only for that one picture.' }]);
const access = {
  list: () => [...(mac ? [
    { id: 'control', name: controlName(process.getSystemVersion()), needed: true, on: systemPreferences.isTrustedAccessibilityClient(false), why: 'Lets SwoopDive use the mouse and keyboard.' },
    { id: 'screen', name: 'Screen Recording', needed: true, on: systemPreferences.getMediaAccessStatus('screen') === 'granted', why: 'Lets SwoopDive see the screen while a job runs. macOS may ask you to quit and reopen the app.' },
  ].map((a) => (upkeep ? upkeep.mark(a) : a)) : linux ? desk.list() : [{ id: 'none', name: 'Windows', needed: false, on: true, why: 'Windows needs no permission. Programs that run as administrator do not take clicks from SwoopDive.' }]), ...micLine(), ...eyeLine()],
  open: (id) => {
    if (linux) { const x = desk.list().find((a) => a.id === id); if (x && x.line) clipboard.writeText(x.line); return; }
    if (!PANES[id] || (!mac && !['mic', 'camera'].includes(id))) return; if (id === 'camera') { if (mac && systemPreferences.getMediaAccessStatus('camera') === 'not-determined') systemPreferences.askForMediaAccess('camera').catch(() => {}); else shell.openExternal(PANES.camera); return; }
    if (id === 'mic') { if (mac && systemPreferences.getMediaAccessStatus('microphone') === 'not-determined') systemPreferences.askForMediaAccess('microphone').catch(() => {}); else shell.openExternal(PANES.mic); return; }
    if (id === 'control') systemPreferences.isTrustedAccessibilityClient(true); else require('electron').desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }).catch(() => {}); // so the app is in the list
    shell.openExternal(PANES[id]);
  },
};

/** The keys that work in every app. The one for the pause belongs to SwoopDive only while a job runs, so no other app misses it in between. */
const KEYS = { shortcut, pauseKey: () => { service.call('rest'); }, windowKey: () => showWindow() };
let kept = {}; let ownActs = {}; let ownWas = ''; /* the shortcuts of the user's own jobs, with what each does */ // which keys are ours now, and what they do
function setKeys(s = store.settings()) {
  const want = {}; const all = new Set(); let error = ''; for (const [k, act] of Object.entries(KEYS)) if (s[k]) { if (all.has(s[k])) error = 'Two shortcuts cannot have the same keys.'; else if (k !== 'pauseKey' || service.busy()) want[s[k]] = act; all.add(s[k]); } // the one for the pause counts too while no job runs
  const theirs = owns ? owns.keys() : {}; const now = Object.keys(theirs).join('\n'); if (now !== ownWas) { ownWas = now; ownActs = Object.fromEntries(Object.keys(theirs).map((k) => [k, () => { const f = owns.keys()[k]; if (f) f(); }])); } for (const [k, act] of Object.entries(ownActs)) if (!all.has(k)) want[k] = act;
  for (const k of Object.keys(kept)) if (want[k] !== kept[k]) { globalShortcut.unregister(k); delete kept[k]; }
  for (const [k, act] of Object.entries(want)) if (!kept[k]) { try { if (globalShortcut.register(k, act)) kept[k] = act; else error = 'Another app uses this shortcut already. Choose a different one.'; } catch (_) { error = 'This is not a shortcut the system knows.'; } }
  return error;
}
/** The keys for the pause are ours only while a job runs: whether another app has them is found out when they are chosen, not in the middle of a job. */
function taken(k) { if (kept[k]) return ''; try { if (!globalShortcut.register(k, () => {})) return 'Another app uses this shortcut already. Choose a different one.'; globalShortcut.unregister(k); return ''; } catch (_) { return 'This is not a shortcut the system knows.'; } }
function onSettings(s, before) {
  if (Object.keys(KEYS).some((k) => s[k] !== before[k])) { const error = setKeys(s) || (s.pauseKey && s.pauseKey !== before.pauseKey && taken(s.pauseKey)); if (error) { setKeys(before); return { error }; } }
  if (awake) awake.choose(s.awake);
  if (s.openAtLogin !== before.openAtLogin && app.isPackaged && linux) { try { linux.openAtLogin(s.openAtLogin); } catch (e) { return { error: `It could not be set: ${String((e && e.message) || e).slice(0, 160)}` }; } } else if (s.openAtLogin !== before.openAtLogin && app.isPackaged) app.setLoginItemSettings({ openAtLogin: s.openAtLogin, args: ['--hidden'] });
  if (voice && ['voice', 'voiceModel', 'voiceLanguage', 'voiceWake', 'voiceOnly', 'voicePause', 'callName'].some((k) => s[k] !== before[k])) voice.apply(); if (care && ['voice', 'voiceWake'].some((k) => before[k] && !s[k])) care.off();
  dress(s); if (s.beside !== before.beside && (service.busy() || service.facts()) && full !== 'job') become(due()); if (s.floats !== before.floats && service.busy() && hid() && full !== 'job') become(due()); if (s.floats !== before.floats && !service.busy()) { if (s.floats !== 'none') showBar(true); else hideBar(); }
  menus(); for (const [w, kind] of [[win, 'settings'], [box, 'bar']]) if (w && !w.isDestroyed()) w.webContents.send('event', { kind }); return null; // changed in the menu bar, the floating bar or the window: all of them show it at once
}
/** A skill from a file: the page Skills shows it whole, and only the button there adds it. */
async function pickSkill() {
  if (picking) return { ok: true, none: true }; picking = true;
  try { const r = await dialog.showOpenDialog(win, { title: 'A skill from a file', message: 'A SKILL.md, a text, a .zip, or the folder of a skill', buttonLabel: 'Look at it', properties: mac ? ['openFile', 'openDirectory'] : ['openFile'], filters: [{ name: 'Skills', extensions: ['md', 'markdown', 'txt', 'zip'] }] }); return r.canceled || !r.filePaths.length ? { ok: true, none: true } : await service.call('skills', { action: 'read', path: r.filePaths[0] }); } finally { picking = false; }
}
async function saveSkill(p) {
  const r = await service.call('skills', { action: 'file', id: p.id }); if (!r.ok) return r; const to = await dialog.showSaveDialog(win, { title: 'Save the skill', defaultPath: path.join(app.getPath('documents'), r.name), filters: [{ name: 'Skill', extensions: ['md'] }] }); if (to.canceled || !to.filePath) return { ok: true, no: true };
  try { fs.writeFileSync(to.filePath, r.page); return { ok: true, name: path.basename(to.filePath) }; } catch (e) { return { ok: false, error: `It could not be saved: ${String((e && e.message) || e).slice(0, 160)}` }; }
}
/** The list of what was checked, as a page in a file that the user chooses. */
async function saveFacts(p) {
  const r = await service.call('factsPage', p || {}); if (!r.ok) return r; const two = (n) => String(n).padStart(2, '0'); const d = new Date(r.at); const name = `Fact check ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.html`;
  const to = await dialog.showSaveDialog({ title: 'Save the list', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'Web page', extensions: ['html'] }] }); if (to.canceled || !to.filePath) return { ok: true, no: true };
  try { fs.writeFileSync(to.filePath, r.page); return { ok: true, name: path.basename(to.filePath) }; } catch (e) { return { ok: false, error: `It could not be saved: ${String((e && e.message) || e).slice(0, 160)}` }; }
}
/** The raw log as a file that the user chooses: to be read, or one JSON object for each line. */
async function saveLog(p) {
  const as = p && p.as === 'jsonl' ? 'jsonl' : 'txt'; const two = (n) => String(n).padStart(2, '0'); const d = new Date(); const name = `SwoopDive log ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${as}`; const kinds = [{ name: 'Text', extensions: ['txt'] }, { name: 'JSON lines', extensions: ['jsonl'] }];
  const to = await dialog.showSaveDialog(win, { title: 'Save the log', defaultPath: path.join(app.getPath('documents'), name), filters: as === 'txt' ? kinds : kinds.reverse() }); if (to.canceled || !to.filePath) return { ok: true, no: true };
  const r = await service.saveLog(to.filePath, { ...p, as: /\.jsonl$/i.test(to.filePath) ? 'jsonl' : /\.txt$/i.test(to.filePath) ? 'txt' : as }); return r.ok ? { ...r, name: path.basename(to.filePath) } : r;
}
/** The tray picture with a red dot: the microphone is on. */
function dotted(icon) {
  const { width: w, height: h } = icon.getSize(); const b = Buffer.from(icon.toBitmap()); const r = Math.max(3, w * 0.24);
  if (b.length !== w * h * 4) return icon;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x + 0.5 - (w - r), y + 0.5 - (h - r)) <= r) b.set([0x3b, 0x3b, 0xff, 0xff], (y * w + x) * 4);
  return nativeImage.createFromBitmap(b, { width: w, height: h });
}
function menus() {
  const busy = !!(service && service.busy()); const ears = !!(voice && voice.handsFree());
  const common = [{ label: 'Open SwoopDive', click: () => showBar() }, { label: 'Settings and history…', click: showWindow }, { label: 'New job…', accelerator: store.settings().shortcut || undefined, registerAccelerator: false, click: shortcut }, ...(owns && service ? owns.menu() : []), { label: rests ? 'Go on' : 'Pause the job', enabled: busy, accelerator: store.settings().pauseKey || undefined, registerAccelerator: false, click: KEYS.pauseKey }, { label: 'Stop the job', enabled: busy, click: () => service.stop() }, { label: 'Keep this computer awake', type: 'checkbox', checked: store.settings().awake === 'open', click: () => { service.call('set', { awake: store.settings().awake === 'open' ? 'job' : 'open' }); } }, ...(service && (service.facts() || service.listens()) ? [{ label: 'Stop listening to this computer', click: () => service.call(service.facts() ? 'facts' : 'deaf', { on: false }) }] : []), { type: 'separator' }, { label: 'Quit SwoopDive', accelerator: mac ? 'Cmd+Q' : undefined, click: () => app.quit() }];
  if (tray) {
    tray.setContextMenu(Menu.buildFromTemplate([...(ears ? [{ label: `The microphone is on: say “Hey ${store.settings().callName}”`, enabled: false }, { label: 'Turn the microphone off', click: () => { service.call('set', { voiceWake: false }).then(() => tell({ kind: 'idle' })); } }, { type: 'separator' }] : []), ...common]));
    tray.setToolTip(`${busy ? 'SwoopDive is working' : 'SwoopDive'}${ears ? ' (microphone on)' : ''}`); if (mac) tray.setTitle(ears ? '●' : ''); else tray.setImage(ears ? icons.dot : icons.plain);
  }
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([{ label: 'SwoopDive', submenu: [{ role: 'about' }, { type: 'separator' }, ...common.slice(0, -2), { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { type: 'separator' }, common[common.length - 1]] }, { role: 'editMenu' }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'close' }] }]) : null);
}
function cipher() {
  try {
    // macOS asks for the password when another copy of the app wants the key it made: so it is not touched before there is something to read or to save.
    if (linux ? linux.unsafe(safeStorage) : !mac && !safeStorage.isEncryptionAvailable()) return null;
    return { encrypt: (s) => safeStorage.encryptString(String(s)).toString('base64'), decrypt: (b) => safeStorage.decryptString(Buffer.from(String(b), 'base64')) };
  } catch (_) { return null; }
}

if (mcpOnly) { /* another program does the work, or this one only asks the keyring */ } else if (again) { app.relaunch(again); app.exit(0); } else if (!app.requestSingleInstanceLock()) app.quit();
else {
  /** A job file that was opened from outside, by a double click: the page shows what is in it, and nothing of it runs. */
  let early = []; const jobFile = (l) => { const f = l.filter((a) => /\.akron$/i.test(String(a)) && path.isAbsolute(String(a))); if (!f.length) return false; if (service && service.jobFiles) service.jobFiles.open(f).catch(() => {}); else early.push(...f); return true; }; app.on('open-file', (e, p) => { e.preventDefault(); jobFile([p]); });
  app.on('second-instance', (_e, args) => { if (!jobFile((Array.isArray(args) ? args : []).slice(1)) && service) open(); }); app.on('activate', () => { if (win && service && !service.busy()) open(); });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => { quitting = true; });
  let closed = false;
  app.on('will-quit', (e) => { globalShortcut.unregisterAll(); if (mouse) mouse.from.stop(); if (awake) awake.close(); if (voice) voice.close(); if (hears) hears.close(); if (absent) absent.close(); if (upkeep) upkeep.close(); if (closed || !service) return; e.preventDefault(); closed = true; Promise.race([service.close(), new Promise((r) => setTimeout(r, 3000))]).catch(() => {}).finally(() => app.exit(0)); }); // a second quit() does not end the app once this one was held up
  app.whenReady().then(async () => {
    app.setName('SwoopDive');
    // The windows get nothing from the system but sound, and that only while voice is on.
    const { createVoice, mayListen } = require('./lib/voice');
    const allowed = (w, permission, details) => mayListen({ permission, details, ours: !!w && !!win && !win.isDestroyed() && w === win.webContents, on: !!(voice && voice.status().mic) });
    session.defaultSession.setPermissionRequestHandler((w, permission, cb, details) => cb(allowed(w, permission, details)));
    session.defaultSession.setPermissionCheckHandler((w, permission, _origin, details) => allowed(w, permission, details));
    if (linux) await linux.keyring.open({ state: () => linux.keyringState(CORE), show: linux.keyring.show({ BrowserWindow, ipcMain, screen, prefs, icon: path.join(CORE, 'assets', 'logo.png') }), ask: (how) => (how ? linux.keyring.helperAsks(linux.program(CORE)) : linux.keyring.appAsks({ main: app.isPackaged ? [] : [app.getAppPath()] })), leaving: (f) => app.once('will-quit', f) });
    const dir = app.getPath('userData'); const seal = cipher(); const fake = testFile ? require(path.resolve(testFile)) : null; if (fake && fake.hello) asksName = true; if (fake && fake.eye) mayLook = fake.eye;
    upkeep = require('./lib/upkeep').createUpkeep({ electron: require('electron'), dir, core: CORE, shop: SHOP, store: () => store, service: () => service, voice: () => voice, openAccess: access.open, send: (e) => { if (win && !win.isDestroyed()) win.webContents.send('event', e); }, show: (page) => { showWindow(); win.webContents.send('event', { kind: 'goto', page }); } }); // before anything that may wait for the user: after an update it says that the new version runs
    store = require('./lib/store').createStore({ dir, cipher: seal, shop: SHOP });
    const models = require('./lib/models').createModels({ dir: path.join(dir, 'voice'), fetch: (url, o) => net.fetch(url, o) }); const ears = () => utilityProcess.fork(path.join(__dirname, 'lib', 'voice-worker.js'), [], { serviceName: 'SwoopDive voice', stdio: 'ignore' });
    const mouth = require('./lib/mouth').createMouth({ store, models, emit: tell, spawn: () => utilityProcess.fork(path.join(__dirname, 'lib', 'talk-worker.js'), [], { serviceName: 'SwoopDive talks', stdio: 'ignore' }) });
    const reader = (fake && fake.reader) || require('./lib/reader').createReader(); const lookForReader = () => reader.look().catch(() => {}); if (process.platform === 'win32' && !fake) setTimeout(lookForReader, 2500).unref(); else lookForReader(); // on Windows that is a list of all programs in thousands of pieces, in the way of the first window; each job looks again
    const heard = require('./lib/hear-window').createHearWindow({ electron: require('electron'), onSound: (x) => hears.hear(x), onOver: (why) => hears.lost(why) }); const one = require('./lib/one-ear').createOneEar(); // one window for the sound of the computer, and only one thing that listens, the microphone among them
    hears = require('./lib/hear').createHear({ one, models, settings: () => store.settings(), spawn: ears, sound: (fake && fake.computerSound && fake.computerSound((x) => hears.hear(x))) || ((on) => heard.open(on)) });
    awake = require('./lib/awake').createAwake({ blocker: require('electron').powerSaveBlocker, mode: store.settings().awake });
    absent = require('./lib/absent-host').createAbsentHost({ electron: require('electron'), ear: hears.line('call'), mouth: () => mouth, voice: () => voice, service: () => service, native: (x) => (service.absent && service.absent.line ? service.absent.line.mics(x) : null) });
    owns = require('./lib/own-window').createOwnWindow({ electron: require('electron'), win: () => win, service: () => service, tell: (e) => tell(e), show: (page) => { showWindow(); win.webContents.send('event', { kind: 'goto', page }); }, record: () => { showWindow(); win.webContents.send('event', { kind: 'goto', page: 'jobs', record: true }); }, ours: (k) => Object.keys(KEYS).some((x) => store.settings()[x] === k), taken: (k) => taken(k), busy: async (f) => { if (picking) return { ok: true, none: true }; picking = true; try { return await f(); } finally { picking = false; } }, changed: () => { setKeys(); menus(); } });
    const readsWords = process.platform === 'win32' && require('electron').shell.readWords; service = require('./lib/service').createService({ aloud: mac && require('electron').shell.playSound ? require('./lib/call-aloud').createCallAloud({ play: (f) => require('electron').shell.playSound(f), stop: () => require('electron').shell.stopSound() }) : null, freshPath: require(CORE).freshPath, hears: (lang, least) => (voice ? voice.learns(lang, least) : Promise.resolve(null)), mic: (what, name) => (care ? care.want(what, name) : Promise.resolve(null)), deaf: () => !!care && !!care.state().on, whyDeaf: () => (care && care.state().text) || '', brings: (what, more) => (voice ? voice.brings(what, more) : Promise.resolve({ ok: false, error: 'The voice is not ready yet. Say it once more in a moment.' })), natural: () => !!voice && voice.natural(), ...(readsWords ? { agentOptions: { readPart: (p) => readsWords(p) } } : {}), absent: absent.options, schedule: absent.plans, camera, ...owns.options,
      hear: hears.line('facts'), ears: hears.line('job'), snaps: { start: (x) => (voice ? voice.snaps.start(x) : Promise.resolve({ ok: false, error: 'the voice is not ready yet' })), stop: () => (voice ? voice.snaps.stop() : undefined) }, reader, core: require(CORE), store, shop: SHOP, cipher: seal, dir, peek: require('./lib/peek').createPeek({ BrowserWindow, session, nativeImage }), emit: tell, away, back, makeWay, ask: askHere, cards: Object.assign(() => atTop(), { holds: () => paper.near() || !!(voice && voice.on() && voice.speaking()) }), bundle: mac ? (app.isPackaged ? 'com.akronlogic.swoopdive' : 'com.github.Electron') : '', voice: () => voice && voice.info(), access: (fake && fake.access) || access, onSettings, version: `${app.getVersion()}${testFile ? ' (test build)' : ''}`,
      tools: { ...require(path.join(CORE, 'src', 'mcp')), ...require(path.join(CORE, 'src', 'badge')), ...require(path.join(CORE, 'src', 'dialog')) },
      copy: (t) => { clipboard.writeText(t); setTimeout(() => { if (clipboard.readText() === t) clipboard.clear(); }, 60000).unref(); },
      entry: (linux && linux.entry()) || { command: process.execPath, args: [path.join(CORE, 'bin', 'swoopdive.js'), 'mcp'], env: { ELECTRON_RUN_AS_NODE: '1' } }, ...((fake && fake.options) || {}),
    });
    if (!fake) service.call('findPlans').catch(() => {}); // an app from the Dock or the Start menu does not know the folders of a terminal
    service.begin({ version: app.getVersion(), system: linux ? linux.systemName() : `${mac ? 'macOS' : process.platform === 'win32' ? 'Windows' : process.platform} ${process.getSystemVersion()}` });
    app.on('child-process-gone', (_e, d) => { if (!quitting && !['clean-exit', 'killed'].includes(d.reason)) service.log('helper', { text: `A part of SwoopDive ended by itself: ${d.name || d.type}`, ok: false, why: d.reason, code: d.exitCode }); });
    voice = createVoice({
      mouth, reader, one, card: { is: (t) => cards.means(t), answer: (t, since, own) => (own ? { is: '', more: false } : cards.heard(t, since)) },
      store, service, models, emit: tell, changed: menus, warm: () => service.warm(), show: () => showBar(true),
      mic: (fake && fake.mic) || micSwitch(), note: (text, why) => service.log('voice', { text, ok: false, why }),
      spawn: (fake && fake.ears && fake.ears(ears)) || ears,
    });
    care = require('./lib/mic-care').createMicCare({
      native: (x) => (x.do === 'mics' && linux && linux.mics ? linux.mics() : service.absent && service.absent.line ? service.absent.line.mics(x) : null), allowed: () => (linux ? 'granted' : systemPreferences.getMediaAccessStatus('microphone')), ask: mac ? () => systemPreferences.askForMediaAccess('microphone').catch(() => false) : null,
      page: (e) => { if (win && !win.isDestroyed()) win.webContents.send('event', e); }, reopen: () => voice.reopen(), wanted: () => voice.wants(), voiced: () => voice.on(), listen: () => voice.wakes(), chosen: () => store.settings().micName, stays: (list) => { if (list !== undefined) store.set({ micStays: list }); return store.settings().micStays; }, emit: (e) => tell({ at: Date.now(), ...e }), settings: () => access.open('mic'), choose: (name) => service.call('set', { micName: name }), hushed: (why) => { if (why !== undefined) store.set({ micHushed: why }); return store.settings().micHushed; }, self: () => store.settings().micCare === 'self', agreed: (yes) => { if (yes !== undefined) store.set({ micAgreed: !!yes }); return store.settings().micAgreed; }, log: (t, why) => { log(`microphone: ${t}`); service.log('voice', why ? { text: 'The microphone does not work', ok: false, why } : { text: 'The microphone works again' }); },
    });
    const talk = {
      listen: (p) => voice.begin({ mode: p.mode, from: p.from }), held: () => voice.hold(), release: () => voice.release(), done: () => voice.done(), unlisten: () => voice.cancel(), micFailed: (p) => noMic(p), micOpen: (p) => care.opened(p), micLooked: (p) => care.looked(p), micNames: (p) => care.names(Array.isArray(p.names) ? p.names : []), micState: () => care.state(), micAll: async () => ({ names: await care.list() }), micFix: () => care.fix(), micHide: () => care.hide(), micUse: (p) => care.want('pick', String(p.name || '')), micClosed: () => { if (closedMic) closedMic(); }, micChanged: (p) => { const v = voice.status(); if (!v.mic || (p && p.better && !v.listening)) voice.reopen(); }, speaking: (p) => { if (!p.text) { toBoxWindow({ kind: 'talks', on: false }); hears.own(false); } if (p.none) voiceless(String(p.none)); return voice.spoken(p.text || ''); },
      getModel: (p) => voice.get(String(p.id), { calls: !!p.calls }), stopGet: (p) => voice.stopGet(p && p.id ? String(p.id) : ''), dropModel: (p) => voice.drop(String(p.id)), teach: () => voice.teach(), stopTeach: () => voice.stopTeach(), forgetVoice: () => voice.forgetVoice(), sampleVoice: () => voice.sample(), hello: (p) => voice.hello(p),
    };
    ipcMain.on('sound', (e, samples) => { if (win && !win.isDestroyed() && e.sender === win.webContents) said(samples); });
    ipcMain.handle('swoopdive', (e, op, payload) => {
      if (paper && paper.is(e.sender)) return Object.prototype.hasOwnProperty.call(paper.ops, op) ? paper.ops[op](payload || {}) : { ok: false, error: 'not allowed' }; // the card answers its question, and nothing else
      const theirs = !!win && !win.isDestroyed() && e.sender === win.webContents; const float = !!box && !box.isDestroyed() && e.sender === box.webContents; if (!theirs && !float) return { ok: false, error: 'not allowed' };
      if (float && !['fit', 'near', 'stop', 'rest', 'hide', 'write', 'tell', 'state', 'window', 'settings', 'listen', 'held', 'release', 'done', 'unlisten', 'grab', 'sends', 'yes', 'addFiles', 'pasteFile', 'dropFile', 'pickFiles', 'watch', 'standby', 'schedule', 'facts', 'saveFacts', 'unnote', 'micState', 'micFix', 'micHide', 'ai', 'menu'].includes(op)) return { ok: false, error: 'not allowed' };
      if (float && ['watch', 'standby'].includes(op) && !['ok', 'help', 'stop', 'state'].includes(payload && payload.action)) return { ok: false, error: 'not allowed' }; // it answers and ends, the setting up is in the window
      if (float && op === 'schedule') { const { action, n } = payload || {}; if (action === 'state') return service.call('schedule', { action }).then((r) => ({ ok: r.ok, show: r.show })); return ['cancel', 'later', 'now', 'leave'].includes(action) ? service.call('schedule', { action, n }) : { ok: false, error: 'not allowed' }; }
      if (['run', 'tell', 'yes', 'listen'].includes(op)) asker = theirs ? 'win' : 'bar'; if (float && ['tell', 'yes'].includes(op) && full !== 'job') { full = ''; hideSoon(15000); }
      if (float) {
        if (op === 'window') { if (writes) write(false, true); showWindow(); if (payload && ['standby', 'emergency', 'schedule', 'look-voice', 'ai'].includes(payload.page)) win.webContents.send('event', { kind: 'goto', page: payload.page, at: String(payload.at || '').slice(0, 80) }); return { ok: true }; }
        if (op === 'settings') { if (writes) write(false, true); showWindow(); win.webContents.send('event', { kind: 'goto', page: 'settings' }); return { ok: true }; }
        if (op === 'sends') return service.call('set', { sends: payload && payload.how === 'auto' ? 'auto' : 'ask' }); // the one setting it may change
        if (op === 'hide') { hideBar(); if (service.facts()) service.call('facts', { on: false }); if (recs()) service.own.recordStop(); return { ok: true }; } // it never listens on unseen, and writes nothing down unseen; the list is in the history
        if (op === 'near' && payload && 'list' in payload) return listAis(!!payload.list, !!payload.soon);
        if (op === 'near' && payload && 'typed' in payload) { typed = !!payload.typed; idle.use(); return { ok: true }; }
        if (op === 'near') { if (payload && 'text' in payload) aired = !!payload.text; else if (payload && payload.open && shape === 'small') grow(); else if (payload && payload.open && shape === 'voice') opens(true); else if (payload && payload.read && shape === 'voice') { full = 'read'; become('bar', true); hideSoon(20000); } else reach(); return { ok: true }; } // the mouse moves over the voice button's window; a text is there beside it; the button was clicked while it works; the whole answer is wanted
        if (op === 'menu') { barMenu(); return { ok: true }; }
        if (op === 'grab') { if (float) grab(payload || {}); return { ok: true }; }
        if (op === 'write') return write(!!(payload && payload.on)).then(() => ({ ok: true }));
        if (op === 'fit' && ROUND.includes(shape)) return { ok: true }; // always the same size
        if (op === 'fit') { const wants = Math.round(Number(payload && payload.height)) || 132; const only = shape === 'box' && Date.now() > loose && Math.abs(box.getBounds().width - spotFor('box').width) < 2 && !(worn.boxShows === 'step' && wants < tall - 24); /* beside a job it only grows: a window that changes its height at every step is drawn a moment out of place; the small box with one step gets small again when a question or the field is gone */ const h = Math.max(56, Math.min(looks.most(shape, worn), screen.getDisplayMatching(box.getBounds()).workArea.height, wants), only ? tall : 0); if (tall !== h) { const b = box.getBounds(); const a = screen.getDisplayMatching(b).workArea; const low = shape === 'bar' && (!putAt.bar || listed === 'up'); tall = h; if (!gliding) set({ ...b, height: h, y: Math.max(a.y, Math.min(low ? b.y + b.height - h : b.y, a.y + a.height - h)) }); } return { ok: true }; } // the whole answer is seen, with the question at its end; the bar grows upwards from the lower edge
      }
      if (['cameraTook', 'cameraSees', 'cameraFailed'].includes(op)) { camera[{ cameraTook: 'took', cameraSees: 'sees', cameraFailed: 'failed' }[op]](payload || {}); return { ok: true }; } // the window only
      if (op === 'showCard') return showCard();
      if (op === 'covers') { const w = win.getBounds(); return { ok: true, size: { width: w.width, height: w.height }, covers: [box && !box.isDestroyed() && box.isVisible() ? seenPart() : null, paper ? paper.bounds() : null].filter(Boolean).map((r) => ({ x: r.x - w.x, y: r.y - w.y, width: r.width, height: r.height })) }; } // what lies over the window: its message goes beside it
      if (op === 'tryLook') { dress(store.check(Object.fromEntries(looks.KEYS.filter((k) => payload && payload[k] !== undefined).map((k) => [k, payload[k]])))); return { ok: true }; } // a slider moves: seen at once, kept when it is let go
      if (op === 'pickFiles') return pick(theirs); if (op === 'pickSkill') return pickSkill(); if (op === 'saveSkill') return saveSkill(payload || {}); if (op === 'updates' || op === 'repair') return upkeep.op(op, payload || {}); // the window only: the floating bar is stopped above
      if (Object.prototype.hasOwnProperty.call(talk, op)) return talk[op](payload || {}) || { ok: true };
      if (op === 'callMic') { micOf = micOf || require('./lib/call-mic').createCallMic({ root: path.join(__dirname, '..'), line: () => (service && service.absent && service.absent.line) || null }); return payload && payload.action === 'install' ? micOf.install() : payload && payload.action === 'own' ? micOf.own() : micOf.state(); }
      if (op === 'callsFolder') { const d = path.join(require('os').homedir(), 'SwoopDive Calls'); try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); } catch (e) { return { ok: false, error: `The folder could not be made: ${e.message}` }; } return shell.openPath(d).then((why) => (why ? { ok: false, error: why } : { ok: true })); }
      if (op === 'saveFacts') return saveFacts(theirs ? payload : {}); if (op === 'saveLog') return saveLog(payload || {});
      if (op === 'state') return Promise.resolve(service.call(op, payload)).then((s) => (s && typeof s === 'object' ? { ...s, greets: greets(s), tongues: app.getPreferredSystemLanguages(), ...(linux && !s.sealed ? { unsafe: linux.unsafe(safeStorage) } : {}) } : s));
      const answer = service.call(op, payload); if (op === 'tell' || op === 'run') Promise.resolve(answer).then((r) => voice.reply(r)).catch(() => {}); return answer;
    });
    if (mac && !app.isPackaged && app.dock) app.dock.setIcon(path.join(__dirname, 'icons', 'icon.png')); // started from its source it would wear Electron's
    if (linux) { await Promise.race([desk.look(), new Promise((r) => setTimeout(r, 3000))]); seeThrough = !!(desk.last() && desk.last().composited); }
    worn = looks.lookOf(store.settings()); nativeTheme.themeSource = worn.theme === 'light' ? 'light' : 'dark'; makeWindow(); makeBox(); makeCard(fake);
    const icon = nativeImage.createFromPath(path.join(__dirname, 'ui', mac ? 'trayTemplate.png' : 'tray.png'));
    if (!icon.isEmpty()) { icons = { plain: icon, dot: mac ? icon : dotted(icon) }; tray = new Tray(icon); if (!mac) tray.on('click', () => open()); }
    owns.look(); const error = setKeys(); menus();
    await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r()));
    barTo(kept1('smallAt')); if (!process.argv.includes('--hidden')) { if (!testFile) open(); else if (!fake.unseen) win.showInactive(); } else if (floats.trace(worn, free())) become('small'); // started with the computer: it is there to be found
    { const f = [...early, ...(testFile ? [] : process.argv.slice(1))]; early = []; jobFile(f); }
    voice.apply(); setTimeout(() => { if (voice) voice.fill(); }, 8000); for (const e of ['resume', 'unlock-screen']) require('electron').powerMonitor.on(e, () => voice.reopen()); // a stream that was open before the sleep often stays silent
    win.webContents.on('render-process-gone', () => { if (!quitting) { win.webContents.once('did-finish-load', () => voice.reopen()); win.webContents.reload(); } }); // the microphone lives in it
    absent.begin(); upkeep.begin(); if (!testFile) setTimeout(() => owns.boot().catch(() => {}), 12000).unref(); /* a computer that has just started opens its own things first */ if (error) tell({ kind: 'note', text: `${error} (Look and voice, Keyboard shortcuts)` });
    if (!testFile) setTimeout(() => service.ready(), process.argv.includes('--hidden') ? 8000 : 600).unref(); // a computer that is still signing in has enough to do
    if (fake && fake.start) fake.start({ app, win, bar: box, box, service, store, open, toggleBar, shortcut, voice, models });
  }).catch((e) => { dialog.showErrorBox('SwoopDive could not start', String((e && e.message) || e)); app.exit(1); });
}
