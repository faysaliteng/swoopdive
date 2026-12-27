'use strict';
/**
 * What app/main.js expects of Electron, done by Rust: windows of the system's web view, tray, menus, shortcuts, dialogs, permissions. Only what the app uses; what is asked for besides fails with its name.
 */
const { bridge, process, Buffer, EventEmitter, hello, fetch, buf, modules } = require('./node'); const { path, fs } = modules;
const call = (op, a, b) => bridge.now(op, a, b).v; const later = (op, a, b) => bridge.go(op, a, b).then((r) => r.v); const { setTimeout, setImmediate } = bridge.clock; const event = () => { const e = { defaultPrevented: false, preventDefault() { e.defaultPrevented = true; } }; return e; };

const folders = { home: hello.home, appData: hello.appData, userData: hello.userData, temp: hello.tmp, documents: hello.documents, downloads: hello.downloads, desktop: hello.desktop, exe: hello.exe, logs: hello.logs };
class App extends EventEmitter {
  constructor() { super(); this.name = 'SwoopDive'; this.isPackaged = hello.packaged; this.dock = hello.platform === 'darwin' ? { setIcon() {}, hide: () => call('app.dock', { on: false }), show: () => call('app.dock', { on: true }) } : undefined; this.commandLine = { appendSwitch() {}, getSwitchValue: () => '', hasSwitch: () => false }; this.leaves = false; }
  whenReady() { return Promise.resolve(); } isReady() { return true; } getVersion() { return hello.version; } getName() { return this.name; } setName(n) { this.name = n; } getAppPath() { return path.join(hello.root, 'app'); } getLocale() { return hello.locale; } getSystemLocale() { return hello.locale; } getPreferredSystemLanguages() { return hello.languages; }
  getPath(n) { if (!folders[n]) throw new Error(`Failed to get '${n}' path`); return folders[n]; } setPath(n, p) { folders[n] = p; if (n === 'userData') fs.mkdirSync(p, { recursive: true }); } setAppUserModelId() {} requestSingleInstanceLock() { return true; } setActivationPolicy(p) { call('app.dock', { on: p === 'regular' }); }
  quit() { if (this.leaves) return; const a = event(); this.emit('before-quit', a); if (a.defaultPrevented) return; const b = event(); this.leaves = true; this.emit('will-quit', b); if (!b.defaultPrevented) this.exit(0); } exit(code = 0) { call('app.exit', { code }); }
  relaunch(o) { this.again = o || {}; call('app.again', { args: (o && o.args) || [] }); } focus(o) { call('app.focus', { steal: !!(o && o.steal) }); } hide() { call('app.hide'); } show() { call('app.show'); } isHidden() { return call('app.state').hidden; } isActive() { return call('app.state').active; }
  setLoginItemSettings(o) { call('app.login', { on: !!o.openAtLogin, args: o.args || [] }); } getLoginItemSettings() { return { openAtLogin: call('app.loginIs') }; } getAppMetrics() { return []; }
}
const app = new App(); bridge.on('app', (e) => { if (e.e === 'quit') app.quit(); else app.emit(e.e, event(), ...(e.a || [])); });

// Windows.
/** What is run in a page may be more than one statement, and the value is that of the last one: Rust can only put one expression there (src/host.rs). `new Function` looks at the words and runs nothing. */
const oneValue = (code) => { const good = (c) => { try { new (async () => {}).constructor(c); return true; } catch (_) { return false; } }; if (good(`return (${code}\n)`)) return code; for (let i = code.lastIndexOf(';'); i > 0; i = code.lastIndexOf(';', i - 1)) { const end = code.slice(i + 1); if (end.trim() && good(code.slice(0, i)) && good(`return (${end}\n)`)) return `(async () => { ${code.slice(0, i)}\n; return (${end}\n); })()`; } return `(async () => { ${code}\n })()`; };
const all = new Map(); let nth = 0; const evals = new Map(); const point = (x, y) => ({ x: Math.round(x), y: Math.round(y) });
class WebContents extends EventEmitter {
  constructor(w) { super(); this.w = w; this.loads = false; this.opens = null; this.id = w.id; }
  send(channel, ...args) { if (this.w.gone) return; const { head, bytes } = bridge.wrap(args); bridge.now('win.send', { w: this.w.label, channel, args: head }, bytes); }
  isLoading() { return this.loads; } getURL() { return this.url || ''; } getUserAgent() { return ''; } reload() { this.loads = true; call('win.do', { w: this.w.label, do: 'reload' }); } setWindowOpenHandler(f) { this.opens = f; } setAudioMuted() {} isDestroyed() { return this.w.gone; }
  executeJavaScript(code) { const id = ++nth; return new Promise((yes, no) => { evals.set(id, { yes, no }); later('win.run', { w: this.w.label, id, code: oneValue(String(code)) }).catch((e) => { evals.delete(id); no(e); }); }); }
  get debugger() { return this.hand || (this.hand = app.hand ? app.hand(this) : null); } setZoomFactor(n) { this.zoom = n; call('win.do', { w: this.w.label, do: 'zoom-to', n }); } getZoomFactor() { return this.zoom || 1; }
  capturePage() { return bridge.go('win.picture', { w: this.w.label }).then((r) => picture(buf(r.body), r.v)); } openDevTools() { call('win.do', { w: this.w.label, do: 'devtools' }); }
}
class BrowserWindow extends EventEmitter {
  constructor(o = {}) {
    super(); this.id = ++nth; this.label = `w${this.id}`; this.gone = false; this.title = o.title || 'SwoopDive'; const p = (o.webPreferences && o.webPreferences.preload) || ''; const { webPreferences, icon, ...rest } = o; this.webContents = new WebContents(this); all.set(this.label, this);
    call('win.new', { ...rest, w: this.label, preload: p ? path.relative(hello.root, p).replace(/\\/g, '/') : '', throttled: !(webPreferences && webPreferences.backgroundThrottling === false) });
  }
  /** Whether it can be seen is asked twenty times a second while a round button is there: after what happened to it at once, otherwise once a second. */
  #seen = null; #seenAt = 0; unsure() { this.#seen = null; }
  #do(what, a) { if (this.gone) throw new TypeError('Object has been destroyed'); if (['show', 'showInactive', 'hide', 'minimize', 'restore'].includes(what)) this.unsure(); return call('win.do', { w: this.label, do: what, ...a }); } #is() { return this.#do('state'); }
  load(to) { const own = /^(\w+):\/\/[^/]*\/(.*)$/.exec(to); const url = own && served.has(own[1]) ? own[2] : to; this.webContents.loads = true; this.webContents.url = `ui://localhost/${url}`; return new Promise((yes) => { this.webContents.once('did-finish-load', () => yes()); this.#do('load', { url }); }); }
  loadFile(f, o = {}) { const q = new URLSearchParams(Object.entries(o.query || {}).map(([k, v]) => [k, String(v)])).toString(); return this.load(`${path.relative(hello.root, f).split(path.sep).map(encodeURIComponent).join('/')}${q ? `?${q}` : ''}`); } loadURL(u) { return this.load(u); }
  moveTop() { this.#do('front'); } removeMenu() {} setMenu() {} setContentSize(width, height) { this.#do('content', { width, height }); } getContentSize() { return this.getSize(); } setMinimumSize(width, height) { this.#do('least', { width, height }); }
  show() { this.#do('show'); } showInactive() { this.#do('showInactive'); } hide() { this.#do('hide'); } focus() { this.#do('focus'); } blur() { this.#do('blur'); } minimize() { this.#do('minimize'); } restore() { this.#do('restore'); } maximize() { this.#do('maximize'); }
  close() { const e = event(); this.emit('close', e); if (!e.defaultPrevented) this.destroy(); } destroy() { if (this.gone) return; this.#do('destroy'); this.gone = true; all.delete(this.label); this.emit('closed'); } isDestroyed() { return this.gone; }
  isVisible() { if (this.#seen === null || performance.now() - this.#seenAt > 1000) { this.#seen = this.#is().visible; this.#seenAt = performance.now(); } return this.#seen; } isMinimized() { return this.#is().minimized; } isFocused() { return this.#is().focused; } getBounds() { const s = this.#is(); return { x: s.x, y: s.y, width: s.width, height: s.height }; } getPosition() { const s = this.#is(); return [s.x, s.y]; } getSize() { const s = this.#is(); return [s.width, s.height]; }
  setBounds(b) { this.#do('bounds', b); } setPosition(x, y) { this.#do('bounds', { x, y }); } setSize(width, height) { this.#do('bounds', { width, height }); } setOpacity(n) { this.#do('opacity', { n }); } setFocusable(on) { this.#do('focusable', { on: !!on }); } setIgnoreMouseEvents(on, o) { this.#do('through', { on: !!on, forward: !!(o && o.forward) }); }
  /** Said three times a second by the app, so only what is new goes to the system's side, which sees to it itself (Windows). */
  #kept = null; keepOnTop = hello.platform === 'win32' ? (on) => { if (on !== this.#kept) { this.#kept = on; this.#do('keep-top', { on: !!on }); } } : undefined;
  setAlwaysOnTop(on, level) { this.#do('top', { on: !!on, level: level || 'floating' }); } setVisibleOnAllWorkspaces(on, o) { this.#do('everywhere', { on: !!on, full: !!(o && o.visibleOnFullScreen) }); } setContentProtection(on) { this.#do('protect', { on: !!on }); } setTitle(t) { this.title = t; this.#do('title', { t }); } getTitle() { return this.title; }
  setBackgroundColor(c) { this.#do('ground', { c }); } setTitleBarOverlay(o) { this.#do('corner', o); } setSkipTaskbar(on) { this.#do('taskbar', { on: !on }); } getNativeWindowHandle() { const b = Buffer.alloc(8); b.writeUInt32LE(this.#do('handle') >>> 0, 0); return b; }
  static getFocusedWindow() { for (const w of all.values()) if (w.isFocused()) return w; return null; } static getAllWindows() { return [...all.values()]; } static fromWebContents(c) { return c && c.w; }
}
bridge.on('win', (e) => {
  const w = all.get(e.w); if (!w) return; if (e.e !== 'moved') w.unsure(); if (e.e === 'loaded') { w.webContents.loads = false; w.webContents.emit('did-finish-load'); return; } if (e.e === 'close') { w.close(); return; } if (e.e === 'broke') { w.webContents.emit('render-process-gone', event(), { reason: 'crashed' }); return; }
  if (e.e === 'opens') { const o = w.webContents.opens; if (o) o({ url: e.url }); return; } if (e.e === 'moved') w.emit('move'); w.emit(e.e, event()); if (['focus', 'blur'].includes(e.e)) app.emit(`browser-window-${e.e}`, event(), w);
});
bridge.on('ran', (e, body) => { const x = evals.get(e.id); if (!x) return; evals.delete(e.id); const v = bridge.drop(e.v === undefined ? null : e.v, body); if (e.error) x.no(new Error(e.error)); else x.yes(v); });

const handlers = new Map(); const ipcMain = Object.assign(new EventEmitter(), { handle(ch, f) { if (handlers.has(ch)) throw new Error(`Attempted to register a second handler for '${ch}'`); handlers.set(ch, f); }, removeHandler(ch) { handlers.delete(ch); } });
bridge.on('ipc', (e, body) => {
  const w = all.get(e.w); if (!w) return; const args = bridge.drop(e.args, body); const from = { sender: w.webContents, senderFrame: { url: e.url || '' } }; if (e.way === 'send') { ipcMain.emit(e.channel, from, ...args); return; }
  const f = handlers.get(e.channel); Promise.resolve().then(() => { if (!f) throw new Error(`No handler registered for '${e.channel}'`); return f(from, ...args); }).then((v) => { const { head, bytes } = bridge.wrap(v === undefined ? null : v); return bridge.go('ipc.answer', { id: e.id, v: head }, bytes); }, (x) => bridge.go('ipc.answer', { id: e.id, error: String((x && x.message) || x) })).catch(bridge.oops);
});

// Screens, mouse, theme.
let seen = null; let seenAt = 0; const displays = () => { if (!seen || performance.now() - seenAt > 500) { seen = call('screen.all'); seenAt = performance.now(); } return seen; }; const far = (a, p) => { const x = Math.max(a.x - p.x, 0, p.x - (a.x + a.width)); const y = Math.max(a.y - p.y, 0, p.y - (a.y + a.height)); return x * x + y * y; };
/** The mouse near a place: Rust looks, and speaks when it has moved there and once when it has gone (src/host.rs); `f` is called then. Null: it is somewhere else. */
let place = ''; let round = 0; let mouseBy = null; let tells = null; bridge.on('near', (e) => { if (e.n !== round) return; mouseBy = e.p ? point(e.p.x, e.p.y) : null; if (tells) tells(); });
function near(r, f = null) { tells = f; const key = r ? [r.x, r.y, r.width, r.height].join() : ''; if (key !== place) { place = key; const v = call('screen.near', { at: r || null }); round = (v && v.n) || 0; mouseBy = v && v.p ? point(v.p.x, v.p.y) : null; } return mouseBy; }
const screen = Object.assign(new EventEmitter(), { near,
  getAllDisplays: displays, getPrimaryDisplay: () => displays().find((d) => d.primary) || displays()[0], getCursorScreenPoint: () => { const p = call('screen.mouse'); return point(p.x, p.y); }, getDisplayNearestPoint: (p) => displays().reduce((a, b) => (far(b.bounds, p) < far(a.bounds, p) ? b : a)),
  getDisplayMatching: (r) => { const over = (b) => Math.max(0, Math.min(b.x + b.width, r.x + r.width) - Math.max(b.x, r.x)) * Math.max(0, Math.min(b.y + b.height, r.y + r.height) - Math.max(b.y, r.y)); const best = displays().reduce((a, b) => (over(b.bounds) > over(a.bounds) ? b : a)); return over(best.bounds) ? best : screen.getDisplayNearestPoint({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); },
  screenToDipPoint: (p) => (hello.platform === 'win32' ? call('screen.toDip', p) : p), dipToScreenPoint: (p) => (hello.platform === 'win32' ? call('screen.toPixel', p) : p),
});
bridge.on('screen', (e) => { seen = null; for (const x of e.e || ['display-metrics-changed']) screen.emit(x, event(), displays()[0]); });
const nativeTheme = Object.assign(new EventEmitter(), { get themeSource() { return this.chosen || 'system'; }, set themeSource(t) { this.chosen = t; later('app.theme', { t }).catch(bridge.oops); }, get shouldUseDarkColors() { return this.chosen ? this.chosen === 'dark' : call('app.state').dark; } });

// Pictures: the points of it, and what Rust makes of them.
function picture(rgba, size, png = null) { const it = { isEmpty: () => !rgba || !size.width, getSize: () => ({ width: size.width, height: size.height }), toBitmap: () => { const b = Buffer.from(rgba); for (let i = 0; i < b.length; i += 4) { const r = b[i]; b[i] = b[i + 2]; b[i + 2] = r; } return b; }, toPNG: () => png || buf(bridge.now('image.png', size, rgba).body), toJPEG: (q) => buf(bridge.now('image.jpeg', { ...size, q }, rgba).body), toDataURL: () => `data:image/png;base64,${it.toPNG().toString('base64')}`, resize: (o) => { const r = bridge.now('image.resize', { ...size, to: o }, rgba); return picture(buf(r.body), r.v); }, setTemplateImage() {} }; return it; }
const none = () => picture(null, { width: 0, height: 0 });
const nativeImage = { createEmpty: none, createFromPath: (p) => { try { const big = p.replace(/(\.\w+)$/, '@2x$1'); const r = bridge.now('image.load', { p: fs.existsSync(big) ? big : p }); return Object.assign(picture(buf(r.body), r.v), { from: p }); } catch (_) { return none(); } }, createFromBitmap: (b, s) => { const c = Buffer.from(b); for (let i = 0; i < c.length; i += 4) { const r = c[i]; c[i] = c[i + 2]; c[i + 2] = r; } return picture(c, s); }, createThumbnailFromPath: async (p, s) => { const r = await bridge.go('image.thumb', { p, ...s }); return picture(buf(r.body), r.v); } };

// Menus, tray, keys.
const clicks = new Map(); let items = 0; const drawn = (t, owner) => t.filter((x) => x.visible !== false).map((x) => { const o = { type: x.type || (x.submenu ? 'submenu' : x.role ? 'role' : 'normal'), label: x.label || '', role: x.role, enabled: x.enabled !== false, checked: !!x.checked, accelerator: x.accelerator }; if (x.click) { o.id = `m${++items}`; clicks.set(o.id, { f: () => x.click(x, BrowserWindow.getFocusedWindow(), {}), owner }); } if (x.submenu) o.items = drawn(x.submenu.template || x.submenu, owner); return o; }); const fresh = (owner) => { for (const [id, c] of clicks) if (c.owner === owner) clicks.delete(id); };
bridge.on('menu', (e) => { const c = clicks.get(e.id); if (c) c.f(); });
let pops = null; bridge.on('popped', (e) => { const p = pops; if (!p || p.id !== e.id) return; pops = null; setTimeout(() => { if (p.over) p.over(); }, 0); }); // first what was chosen, then that it is closed
const Menu = { buildFromTemplate: (template) => ({ template, popup: ({ window: w, callback } = {}) => { fresh('pop'); if (pops && pops.over) pops.over(); pops = { id: ++items, over: callback }; call('menu.pop', { w: (w || BrowserWindow.getFocusedWindow() || [...all.values()][0]).label, id: pops.id, items: drawn(template, 'pop') }); } }), setApplicationMenu: (m) => { fresh('app'); call('menu.app', { items: m ? drawn(m.template, 'app') : null }); }, getApplicationMenu: () => null };
class Tray extends EventEmitter {
  constructor(i) { super(); Tray.one = this; call('tray.new', { ...i.getSize(), template: /Template(?:@2x)?\.\w+$/.test(i.from || '') }, i.isEmpty() ? undefined : new Uint8Array(buf(swapped(i)))); } setImage(i) { call('tray.image', { ...i.getSize(), template: /Template(?:@2x)?\.\w+$/.test(i.from || '') }, new Uint8Array(buf(swapped(i)))); }
  setToolTip(t) { call('tray.tip', { t }); } setTitle(t) { call('tray.title', { t }); } setContextMenu(m) { fresh('tray'); call('tray.menu', { items: drawn(m.template, 'tray') }); } destroy() { call('tray.gone'); }
}
const swapped = (i) => { const b = i.toBitmap(); for (let k = 0; k < b.length; k += 4) { const r = b[k]; b[k] = b[k + 2]; b[k + 2] = r; } return b; }; bridge.on('tray', (e) => { if (Tray.one) Tray.one.emit(e.e, event()); });
const keys = new Map(); const globalShortcut = { register: (k, f) => { if (keys.has(k)) return false; const ok = call('keys.on', { k }); if (ok) keys.set(k, f); return ok; }, unregister: (k) => { if (keys.delete(k)) call('keys.off', { k }); }, unregisterAll: () => { for (const k of [...keys.keys()]) globalShortcut.unregister(k); }, isRegistered: (k) => keys.has(k) }; bridge.on('key', (e) => { const f = keys.get(e.key); if (f) f(); });

const parentOf = (a) => (a[0] instanceof BrowserWindow ? [a[0].label, a[1] || {}] : [null, a[0] || {}]);
const dialog = { showOpenDialog: (...a) => { const [w, o] = parentOf(a); return later('dialog.open', { w, ...o }).then((l) => ({ canceled: !l.length, filePaths: l })); }, showSaveDialog: (...a) => { const [w, o] = parentOf(a); return later('dialog.save', { w, ...o }).then((p) => ({ canceled: !p, filePath: p || '' })); }, showMessageBox: (...a) => { const [w, o] = parentOf(a); return later('dialog.ask', { w, ...o }).then((response) => ({ response, checkboxChecked: false })); }, showErrorBox: (title, text) => { call('dialog.error', { title, text }); } };
const clipboard = { readText: () => call('clip.read'), writeText: (t) => call('clip.write', { t: String(t) }), clear: () => call('clip.clear') };
const shell = { openExternal: (u) => later('app.open', { url: String(u) }), openPath: (p) => later('app.open', { path: p }).then(() => '', (e) => e.message), showItemInFolder: (p) => { call('app.reveal', { p }); }, trashItem: (p) => later('app.trash', { p }), readWords: ({ x, y, w, h }) => later('screen.words', { x, y, w, h }), beep: () => { call('app.beep'); } };
const systemPreferences = Object.assign(new EventEmitter(), { getMediaAccessStatus: (k) => call('allow.is', { k }), askForMediaAccess: (k) => later('allow.ask', { k }), isTrustedAccessibilityClient: (ask) => call('allow.control', { ask: !!ask }), getAnimationSettings: () => ({ shouldRenderRichAnimation: true, prefersReducedMotion: call('app.state').calm }) });
const safeStorage = { isEncryptionAvailable: () => call('seal.there', { dir: folders.userData }), encryptString: (t) => buf(bridge.now('seal.close', { dir: folders.userData }, bridge.enc.encode(String(t))).body), decryptString: (b) => bridge.dec.decode(bridge.now('seal.open', { dir: folders.userData }, new Uint8Array(b)).body), getSelectedStorageBackend: () => call('seal.kind') };
let holds = 0; const held = new Set(); const powerSaveBlocker = { start: (type) => { const id = ++holds; held.add(id); call('sound.awake', { id, kind: type }); return id; }, stop: (id) => { if (held.delete(id)) call('sound.rest', { id }); return true; }, isStarted: (id) => held.has(id) };
const powerMonitor = Object.assign(new EventEmitter(), { getSystemIdleTime: () => Math.floor(call('power.idle').seconds), getSystemIdleState: (n) => { const s = call('power.idle'); return s.locked ? 'locked' : s.seconds >= n ? 'idle' : 'active'; }, isOnBatteryPower: () => false }); bridge.on('power', (e) => powerMonitor.emit(e.e, event()));
const desktopCapturer = { getSources: () => later('allow.ask', { k: 'screen' }).then(() => []) };

// The network, the way app/lib/upkeep.js asks for it.
class Request extends EventEmitter {
  constructor(o) { super(); this.o = typeof o === 'string' ? { url: o } : o; this.h = {}; this.parts = []; this.stop = new AbortController(); this.next = null; } setHeader(k, v) { this.h[k] = v; } write(d) { this.parts.push(Buffer.from(d)); } abort() { this.stop.abort(); this.emit('abort'); } followRedirect() { if (this.next) { const u = this.next; this.next = null; this.go(u); } }
  end(d) { if (d) this.write(d); this.go(this.o.url || `${this.o.protocol || 'https:'}//${this.o.hostname}${this.o.path || '/'}`); }
  go(u) {
    fetch(u, { method: this.o.method || 'GET', headers: { ...(this.o.headers || {}), ...this.h }, signal: this.stop.signal, redirect: this.o.redirect === 'follow' || !this.o.redirect ? 'follow' : 'manual', ...(this.parts.length ? { body: Buffer.concat(this.parts) } : {}) }).then(async (r) => {
      const to = r.headers.get('location'); if (r.status >= 300 && r.status < 400 && to && this.o.redirect === 'manual') { this.next = new URL(to, u).href; this.emit('redirect', r.status, 'GET', this.next, Object.fromEntries([...r.headers].map(([k, v]) => [k, [v]]))); return; } if (r.status >= 300 && r.status < 400 && to && this.o.redirect === 'error') throw new Error('Attempted to redirect, but redirect policy was \'error\'');
      const m = Object.assign(new EventEmitter(), { statusCode: r.status, statusMessage: r.statusText, headers: Object.fromEntries([...r.headers]) }); m.pause = m.resume = () => m; this.emit('response', m); try { if (r.body) for await (const c of r.body) m.emit('data', Buffer.from(c)); m.emit('end'); } catch (e) { m.emit(m.listenerCount('error') ? 'error' : 'aborted', e); }
    }).catch((e) => { if (!this.stop.signal.aborted) this.emit('error', e.cause || e); });
  }
}
const net = { fetch, request: (o) => new Request(o), isOnline: () => call('app.online') };
const sessions = new Map(); const sessionFor = (n) => { if (!sessions.has(n)) sessions.set(n, { setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, setDisplayMediaRequestHandler() {}, webRequest: { onBeforeRequest() {}, onHeadersReceived() {} }, protocol: { handle: (s, f) => { served.set(s, f); } }, clearCache: async () => {}, clearStorageData: async () => {} }); return sessions.get(n); };
const served = new Map(); bridge.on('serve', async (e) => { try { const [scheme, f] = [...served][0] || []; const r = f ? await f(new Request0(`${scheme}://file/${e.path}`, { headers: new Headers(e.headers) })) : new Response('', { status: 404 }); const h = [...r.headers].map(([k, v]) => [k, k === 'content-security-policy' ? v.replace("default-src 'none';", "default-src 'none'; connect-src 'self';") : v]); /* the page has to be able to answer */ await bridge.go('ipc.answer', { id: e.id, status: r.status, headers: h }, new Uint8Array(await r.arrayBuffer())); } catch (_) { bridge.go('ipc.answer', { id: e.id, status: 500, headers: [] }).catch(() => {}); } }); class Request0 { constructor(url, o) { this.url = url; this.headers = o.headers; this.method = 'GET'; } }
const session = { defaultSession: sessionFor(''), fromPartition: sessionFor }; const protocol = { registerSchemesAsPrivileged() {}, handle: (s, f) => { served.set(s, f); } };

/** The speech engine in a process of its own: this program once more, as what listens or what talks (src/speech.rs). */
const parts = new Map(); class Part extends EventEmitter { constructor(file) { super(); this.id = ++nth; parts.set(this.id, this); this.pid = undefined; try { this.pid = call('speech.start', { id: this.id, what: /talk-worker/.test(file) ? 'mouth' : 'ears', root: hello.root }); setImmediate(() => this.emit('spawn')); } catch (e) { bridge.oops(e); parts.delete(this.id); setImmediate(() => this.emit('exit', 1)); } } postMessage(m) { if (!parts.has(this.id)) return; const { head, bytes } = bridge.wrap(m); bridge.now('speech.post', { id: this.id, m: head }, bytes); } kill() { if (!parts.has(this.id)) return false; call('speech.stop', { id: this.id }); return true; } }
bridge.on('speech', (e, body) => { const p = parts.get(e.id); if (!p) return; if (e.over) { parts.delete(e.id); p.emit('exit', e.code || 0); return; } p.emit('message', bridge.drop(e.m, body)); }); const utilityProcess = { fork: (f) => new Part(f) };

module.exports = { app, BrowserWindow, ipcMain, screen, nativeTheme, nativeImage, Menu, Tray, globalShortcut, dialog, clipboard, shell, systemPreferences, safeStorage, powerSaveBlocker, powerMonitor, desktopCapturer, net, session, protocol, utilityProcess };
