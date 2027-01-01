/**
 * Four actions by script for what a finger cannot do: scroll a part, pick from a list, put a text in, click. One function that takes the reader (page.js) as its first argument; how it is
 * called and what its answers mean: phones/README.md, part 2.
 *
 * It looks at the page anew first. When the thing is gone, covered, another one or not certain, nothing is done, and the answer says why. Whether it may be done at all, the app has asked before.
 */
function swoopAct(page, ask) {
  'use strict';
  const t = page({ do: 'tools', world: ask.world, most: 4000, ms: 600 }); if (typeof t === 'string') return t;
  const W = t.W; const give = (a) => W.JSON.stringify(a); const no = (why) => give(t.no(why)); const done = () => { const a = t.obj(); a.v = 1; a.ok = true; return a; }; const is = (r, s) => t.rx(r).test(s);
  const setter = (type, name) => { const d = W.Object.getOwnPropertyDescriptor(W.of[type], name); return d && d.set; };
  const active = t.get('Document', 'activeElement'); const owner = t.get('Node', 'ownerDocument'); const connected = t.get('Node', 'isConnected'); const dispatch = t.fn('EventTarget', 'dispatchEvent'); const focus = t.fn('HTMLElement', 'focus'); const has = t.fn('Element', 'hasAttribute'); const matches = t.fn('Element', 'matches');
  /** An event of the page's own kind: a window that is gone cannot make one everywhere. */
  function event(type, kind, more) { const o = { bubbles: true, cancelable: true, composed: true, view: window, ...more }; try { return new window[type](kind, o); } catch { /* an older way */ } const e = t.fn('Document', 'createEvent').call(document, 'Event'); t.fn('Event', 'initEvent').call(e, kind, true, true); return e; }
  const tell = (el, kind, more) => dispatch.call(el, event(kind === 'input' ? 'InputEvent' : 'Event', kind, { cancelable: false, ...more }));

  function act() {
    if (!t.sure) return no('unsure'); const what = `${ask.do}`; if (!is('^(?:roll|pick|write|press)$', what)) return no('unknown'); const o = t.one(ask.ref); if (o.why) return no(o.why);
    const n = o.node; const el = o.el; const marked = (m) => { const a = n.marks; for (let i = 0; a && i < a.length; i++) if (a[i] === m) return true; return false; };
    if (!(what === 'roll' && ask.ref === '') && (n.kind !== ask.kind || (n.name || '') !== (ask.name || ''))) return no('other');
    if (what === 'roll') return roll(n, el);
    if (is('^(?:robot|frame|closed)$', n.kind)) return no('theirs'); if (n.kind === 'secret') return no('secret'); if (marked('ad') && ask.named !== true) return no('ad'); if (marked('covered')) return no('covered'); if (n.off) return no('off');
    return what === 'pick' ? pick(n, el) : what === 'write' ? write(n, el) : press(n, el);
  }

  function roll(n, el) {
    if (!n.scroll) return no('wrong kind'); const tag = t.tagOf(el); let e = el; if (ask.ref === '') e = t.get('Document', 'scrollingElement').call(document) || el; else if (is('^(?:iframe|frame|object)$', tag)) { const d = t.get(tag === 'iframe' ? 'HTMLIFrameElement' : tag === 'frame' ? 'HTMLFrameElement' : 'HTMLObjectElement', 'contentDocument').call(el); e = d && (t.get('Document', 'scrollingElement').call(d) || t.get('Document', 'documentElement').call(d)); if (!e) return no('gone'); }
    if (ask.ref !== '') { let free = false; for (let i = 1; i < 6 && !free; i++) for (let k = 1; k < 6 && !free; k++) { const h = t.hit(t.view.x + n.l + (n.r - n.l) * i / 6, t.view.y + n.t + (n.b - n.t) * k / 6); if (h && t.inside(h, el)) free = true; } if (!free) return no('covered'); }
    const side = ask.way === 'left' || ask.way === 'right'; if (!side && ask.way !== 'up' && ask.way !== 'down') return no('unknown'); const where = t.get('Element', side ? 'scrollLeft' : 'scrollTop'); const size = t.get('Element', side ? 'clientWidth' : 'clientHeight').call(e); const by = typeof ask.by === 'number' && ask.by > 0 ? ask.by : size * 0.8; const way = ask.way === 'up' || ask.way === 'left' ? -by : by;
    const was = where.call(e); t.fn('Element', 'scrollBy').call(e, { left: side ? way : 0, top: side ? 0 : way, behavior: 'instant' }); const moved = W.Math.round(W.Math.abs(where.call(e) - was)); if (!moved) return no('end'); const a = done(); a.moved = moved; a.scroll = t.scrollOf(e, n.scroll.mostX > 0, n.scroll.mostY > 0); return give(a);
  }

  function pick(n, el) {
    if (n.kind !== 'pick') return no('wrong kind'); const all = t.get('HTMLSelectElement', 'options').call(el); const count = t.get('HTMLCollection', 'length').call(all); const text = t.get('HTMLOptionElement', 'text'); let at = -1;
    if (typeof ask.n === 'number') at = ask.n >= 0 && ask.n < count ? W.Math.floor(ask.n) : -1; else if (typeof ask.value === 'string') { const want = t.line(ask.value); for (let i = 0; i < count; i++) if (t.line(text.call(all[i]) || '') === want) { if (at >= 0) return no('no choice'); at = i; } }
    if (at < 0) return no('no choice'); const one = all[at]; if (matches.call(one, ':disabled')) return no('off'); const on = t.get('HTMLOptionElement', 'selected'); const many = has.call(el, 'multiple');
    if (!on.call(one)) { focus.call(el, { preventScroll: true }); if (many) setter('HTMLOptionElement', 'selected').call(one, true); else setter('HTMLSelectElement', 'selectedIndex').call(el, at); tell(el, 'input'); tell(el, 'change'); }
    const now = t.obj(); now.v = 1; now.ok = !!on.call(one); if (!now.ok) now.why = 'kept'; let s = ''; for (let i = 0; i < count; i++) if (on.call(all[i])) s += (s ? ', ' : '') + t.line(text.call(all[i]) || ''); now.value = s; return give(now);
  }

  function write(n, el) {
    if (n.kind !== 'field') return no('wrong kind'); const tag = t.tagOf(el); const plainField = tag === 'input' || tag === 'textarea'; if (plainField && has.call(el, 'readonly')) return no('off'); const type = tag === 'input' ? 'HTMLInputElement' : 'HTMLTextAreaElement'; const doc = owner.call(el); const was = t.fieldValue(el, tag);
    let text = t.rep(`${ask.text === undefined ? '' : ask.text}`, t.rx('\\r\\n?', 'g'), '\n'); if (tag === 'input') text = t.rep(text, t.rx('\\n+', 'g'), ' '); const want = ask.add ? was + text : text; const same = () => { const x = t.fieldValue(el, tag); return plainField ? x === want : t.line(x) === t.line(want); };
    const word = (c, v) => { try { return t.fn('Document', 'execCommand').call(doc, c, false, v); } catch { return false; } };
    focus.call(el, { preventScroll: true }); if (tag === 'input' && t.get(type, 'type').call(el) === 'password') return no('secret');
    // A day, a time, a colour: only the value itself can be put in, and the field empties itself when the form is wrong. Then it gets back what it had.
    if (n.form) { const set = setter(type, 'value'); const low = (x) => W.String.prototype.toLowerCase.call(x); if (!same()) { set.call(el, text); if (low(t.fieldValue(el, tag)) !== low(text)) { set.call(el, was); const a = t.no('form'); a.value = t.plain(was); return give(a); } tell(el, 'input'); tell(el, 'change'); } const a = t.obj(); a.v = 1; a.ok = true; a.value = t.plain(t.fieldValue(el, tag)); return give(a); }
    // First as if it were typed: editors that keep their own copy of the text, and limits of a field, work only so.
    if (!same()) {
      let ready = true; try { if (plainField) { if (ask.add) t.fn(type, 'setSelectionRange').call(el, was.length, was.length); else t.fn(type, 'select').call(el); } else { const sel = W.getSelection.call(window); if (sel) { t.fn('Selection', 'selectAllChildren').call(sel, el); if (ask.add) t.fn('Selection', 'collapseToEnd').call(sel); } else ready = false; } } catch { ready = false; }
      if (ready) { if (text) word('insertText', text); else if (!ask.add) word('delete'); }
    }
    if (!same() && plainField) { const limit = t.get(type, 'maxLength').call(el); const v = limit > 0 && want.length > limit ? W.String.prototype.slice.call(want, 0, limit) : want; if (t.fieldValue(el, tag) !== v) { setter(type, 'value').call(el, v); tell(el, 'input', { inputType: 'insertText', data: text }); } }
    if (plainField) tell(el, 'change'); const a = t.obj(); a.v = 1; a.ok = same(); if (!a.ok) a.why = 'kept'; a.value = t.plain(t.fieldValue(el, tag)); return give(a);
  }

  function press(n, el) {
    if (!is('^(?:button|link|entry|file|check|radio|switch|tab|field)$', n.kind) && !n.press) return no('wrong kind'); const x = n.at ? n.at[0] : W.Math.round((n.l + n.r) / 2); const y = n.at ? n.at[1] : W.Math.round((n.t + n.b) / 2); const h = t.hit(x + t.view.x, y + t.view.y); if (!h) return no('covered');
    const f = t.frameFor(h); const p = { clientX: (x + t.view.x - f.dx) / f.k, clientY: (y + t.view.y - f.dy) / f.k, button: 0, detail: 1 }; const touch = { ...p, pointerId: 1, pointerType: 'touch', isPrimary: true, width: 1, height: 1 }; const there = () => connected.call(h);
    dispatch.call(h, event('PointerEvent', 'pointerdown', { ...touch, buttons: 1 })); if (there()) { const go = dispatch.call(h, event('MouseEvent', 'mousedown', { ...p, buttons: 1 })); if (go && t.tagOf(el)[0] !== ':') { let e = h; while (e && e !== el && !matches.call(e, 'input,textarea,select,button,a[href],[tabindex],[contenteditable]')) e = t.up(e); if (e && t.tagOf(e)[0] !== ':') focus.call(e, { preventScroll: true }); } }
    if (there()) dispatch.call(h, event('PointerEvent', 'pointerup', { ...touch, buttons: 0 })); if (there()) dispatch.call(h, event('MouseEvent', 'mouseup', { ...p, buttons: 0 })); if (!there()) return no('gone'); dispatch.call(h, event('MouseEvent', 'click', { ...p, buttons: 0 }));
    const a = done(); a.at = t.arr(); t.push(a.at, x); t.push(a.at, y); return give(a);
  }
  try { return act(); } catch (e) { const a = t.no('error'); a.what = `${e && e.message}`; return give(a); }
}
