'use strict';
/**
 * Stands for Electron's `webContents.debugger` in the tests that press and type in a page (test/helpers/window-app.js, …-page.js): the few questions they ask, answered with events in the page itself. Only from source.
 * A press is what a mouse makes: pointer, mouse, focus, click, and the page's own `preventDefault` counts. A key that no script takes does what it does in a field, a list, on a button and with Tab.
 */
const PAGE = `(() => { if (window.__hand) return; const insert = Document.prototype.execCommand; const can = 'a[href],button,input,select,textarea,summary,[tabindex],[contenteditable]:not([contenteditable=false])'; let down = null; let start = null; let shown = false;
const ok = (e) => !e.disabled && e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length > 0; const say = (e, C, type, o) => e.dispatchEvent(new C(type, { bubbles: true, cancelable: true, composed: true, view: window, ...o }));
const text = (e) => e && (e.isContentEditable || (e.matches && e.matches('textarea,input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=range],[type=file])')));
const put = (t) => insert.call(document, 'insertText', false, t);
window.__hand = {
  mouse(type, x, y, button, count) {
    const e = document.elementFromPoint(x, y) || document.body; const o = { clientX: x, clientY: y, button: 0, detail: count || 0 }; const P = { ...o, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
    if (type === 'mouseMoved') { if (window.__over !== e) { const old = window.__over; window.__over = e; if (old && old.isConnected) { say(old, PointerEvent, 'pointerout', { ...P, relatedTarget: e }); say(old, MouseEvent, 'mouseout', { ...o, relatedTarget: e }); } say(e, PointerEvent, 'pointerover', { ...P, relatedTarget: old }); say(e, MouseEvent, 'mouseover', { ...o, relatedTarget: old }); } say(e, PointerEvent, 'pointermove', { ...P, buttons: down ? 1 : 0 }); say(e, MouseEvent, 'mousemove', { ...o, buttons: down ? 1 : 0, movementX: 1, movementY: 1 }); return; }
    if (type === 'mousePressed') { down = e; const a = say(e, PointerEvent, 'pointerdown', { ...P, buttons: 1 }); if (say(e, MouseEvent, 'mousedown', { ...o, buttons: 1 }) && a) { const l = e.closest('label'); const f = e.closest(can) || (l && l.control); const to = f && ok(f) ? f : null; if (to) to.focus({ preventScroll: true, focusVisible: false }); else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } return; }
    if (type === 'mouseReleased') { const was = down; down = null; say(e, PointerEvent, 'pointerup', { ...P }); say(e, MouseEvent, 'mouseup', o); if (!was) return; let c = was; while (c && !c.contains(e)) c = c.parentElement; if (c && !c.closest(':disabled')) { say(c, MouseEvent, 'click', o); if (count === 2) say(c, MouseEvent, 'dblclick', o); } }
  },
  key(type, k, code, keyCode, mods, t) {
    const e = document.activeElement || document.body; const o = { key: k, code, keyCode, which: keyCode, altKey: !!(mods & 1), ctrlKey: !!(mods & 2), metaKey: !!(mods & 4), shiftKey: !!(mods & 8) }; const say1 = (n, x = e) => say(x, KeyboardEvent, n, o);
    if (type === 'keyUp') { say1('keyup'); if (k === ' ' && start === e && e.matches('button,summary,input[type=checkbox],input[type=radio],input[type=button],input[type=submit]') && !e.disabled) e.click(); start = null; return; }
    start = e; if (!say1('keydown')) { start = null; return; } const plain = !(mods & 7); if (t && plain) say(e, KeyboardEvent, 'keypress', { ...o, keyCode: t.charCodeAt(0) });
    if (k === 'Tab') { const all = [...document.querySelectorAll(can)].filter((x) => x.tabIndex >= 0 && ok(x) && !x.closest('[inert]')).filter((x) => x.type !== 'radio' || x.checked || ![...document.getElementsByName(x.name)].some((y) => y.checked)); const i = all.indexOf(e); const n = all[(i + (mods & 8 ? -1 : 1) + all.length) % all.length]; if (n) { n.focus({ focusVisible: true }); if (text(n) && n.select) n.select(); } else e.blur(); return; }
    if (k === 'Enter' && plain) { if (e.matches('button,summary,a[href]')) { if (!e.disabled) e.click(); } else if (e.matches('input') && e.form) { const b = e.form.querySelector('button:not([type=button]):not([type=reset]),input[type=submit]'); e.blur(); e.focus(); if (b) b.click(); else e.form.requestSubmit(); } else if (e.matches('input')) { const v = e.value; e.blur(); e.focus(); void v; } else if (text(e)) insert.call(document, e.isContentEditable ? 'insertLineBreak' : 'insertText', false, String.fromCharCode(10)); return; }
    if (k === 'Backspace' && text(e)) { insert.call(document, 'delete'); return; } if (k === 'Delete' && text(e)) { insert.call(document, 'forwardDelete'); return; }
    if (k === 'Escape') { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d && say(d, Event, 'cancel', {})) d.close(); return; }
    if (e.matches('input[type=range]') && /^(Arrow|Home|End|Page)/.test(k)) { const v = Number(e.value); if (/Right|Up$/.test(k)) e.stepUp(); else if (/Left|Down$/.test(k)) e.stepDown(); else e.value = k === 'Home' ? e.min : k === 'End' ? e.max : v; if (Number(e.value) !== v) { say(e, Event, 'input', {}); say(e, Event, 'change', {}); } return; }
    if (e.matches('input[type=radio]') && /^Arrow/.test(k)) { const g = [...document.getElementsByName(e.name)].filter((x) => x.type === 'radio' && ok(x)); const n = g[(g.indexOf(e) + (/Right|Down/.test(k) ? 1 : -1) + g.length) % g.length]; if (n && n !== e) { n.focus(); n.click(); } return; }
    if (text(e) && (mods & 6) && k.toLowerCase() === 'a') { if (e.select) e.select(); else getSelection().selectAllChildren(e); return; }
    if (t && plain && text(e)) put(t);
  },
  put,
}; })()`;
const { show } = require('electron').BrowserWindow.prototype; // the tests take it away later (test/helpers/window-app.js)
module.exports = function createDebugger(w) {
  let on = false; const run = (c) => w.executeJavaScript(`${PAGE}; ${c}; 0`);
  return {
    attach() { on = true; }, detach() { on = false; }, isAttached: () => on, on() {},
    async sendCommand(m, p = {}) {
      switch (m) {
        case 'Input.dispatchMouseEvent': return run(`__hand.mouse(${JSON.stringify(p.type)},${p.x},${p.y},${JSON.stringify(p.button || '')},${p.clickCount || 0})`);
        case 'Input.dispatchKeyEvent': return run(`__hand.key(${JSON.stringify(p.type)},${JSON.stringify(p.key)},${JSON.stringify(p.code)},${p.windowsVirtualKeyCode || 0},${p.modifiers || 0},${JSON.stringify(p.text || '')})`);
        case 'Input.insertText': return run(`__hand.put(${JSON.stringify(p.text)})`);
        case 'Emulation.setFocusEmulationEnabled': show.call(w.w); return {}; // unseen, a window that is shown has the keyboard as far as its page knows
        case 'Network.emulateNetworkConditions': return w.executeJavaScript(`Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => ${!p.offline} }); dispatchEvent(new Event('${p.offline ? 'offline' : 'online'}')); 0`);
        case 'Network.enable': case 'Accessibility.enable': return {};
        case 'Emulation.setEmulatedMedia': return w.w.emulate(p.features || []);
        case 'Accessibility.getFullAXTree': return { nodes: [] };
        default: throw new Error(`the stand-in knows no ${m}`);
      }
    },
  };
};
