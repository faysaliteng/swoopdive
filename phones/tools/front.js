/**
 * The phones' side of the computer's rules: one question as JSON text, one answer as JSON text. It is the last part of phones/rules.js (made by phones/tools/rules.js) and holds no rule of its own about
 * sending; only the two lists at its end, what asks for buying and for deleting, come from the Android app (core/Drafts.kt before). The questions stand in phones/README.md, part 3.
 */
const sending = need('sending'); const doubt = need('doubt'); const { createUnsent } = need('unsent'); const field = need('writing-field'); const store = need('store'); const orders = need('orders');
const list = (x) => [].concat(x == null ? [] : x).map((t) => String(t == null ? '' : t)).filter((t) => t.trim()); const text = (x) => String(x == null ? '' : x);
/** The computer's texts for the AI speak of a line that the phones do not have. */
const ours = (t) => t.replace('; where you write lines, begin with this one, their words copied as they stand: yes send <their words>', '');

let un = null; let job = null;
const words = () => [job.order, ...job.said]; const hear = (q) => { if (!un) throw new Error('no job has begun'); if (q.said) job.said = list(q.said); };

/** What the hands see now, as unsent.js wants it: { app, at, fields: the texts in the fields, buttons: the names of what can be pressed, hand: has the person touched the screen since the text was written, piece: no field that was written in is in sight, so nobody knows what stands beside it }. A phone shows a piece of a page: a button that sends, once seen beside the text, is still there when it is covered or scrolled away. */
const seen = (v) => { if (!v) return null; const t = list(v.buttons); const sends = chats(v) || t.some(sends1) || (!!job && job.near !== null && job.near === text(v.at)); return { at: text(v.at), fields: list(v.fields), names: t, button: sends || t.some(sending.replies) || (v.piece === true ? null : false), sends, hand: !!v.hand, chat: chats(v) }; };
const chats = (q) => need('gate').isChatApp({ name: text(q.app) });
/** Words as in a text, and not the name of a town in a field (live-loop.js); and a field to search with. */
const prose = (s) => (/\s/.test(s) && (s.length >= 20 || s.split(/\s+/).length >= 4)) || /[\u3040-\u30ff\u3400-\u9fff]{6}/.test(s); const SEEKS = /search|find|address|url|suche|buscar|recherch|cerca|szukaj|поиск|搜|検索|검색|بحث|खोज|খুঁজ/i;
/** What stands in the fields: texts, or { label, text }. */
const written = (x) => [].concat(x == null ? [] : x).map((t) => (t && typeof t === 'object' ? { label: text(t.label), text: text(t.text) } : { label: '', text: text(t) })).filter((t) => t.text.trim());
/** A field for the person it goes to. */
const TO = /^\W*(?:to|recipients?|an|empfänger|à|destinataires?|para|destinatarios?|destinatári[oa]s?|a|destinatar[io]+|aan|ontvangers?|do|odbiorc[ay]|кому|получател[ьи]|одержувач|kime|alıcı(?:lar)?|إلى|المستلم|को|प्राप्तकर्ता|প্রাপক|收件人|宛先|받는 ?사람)(?:\W*$|[:：,(])/iu;
/** What the job before left open, while it is still meant: after twelve hours nobody means it any more. */
const still = (l) => (l && l.open && (l.texts || []).length ? l : null);
const sends1 = (label) => sending.goesOut({ command: { cmd: 'click' }, element: { kind: 'button', label: text(label) } }) === 'send';

/** An answer for which the hands may have to look again. Until it is there every call gives { later: true }, or { look: true } when a new look is wanted. */
let open = null;
function slowly(view, f) {
  const me = { view: seen(view), want: null, out: null }; open = me;
  un.looks = (again) => (again ? new Promise((done) => { me.want = done; }) : Promise.resolve(me.view));
  f().then((out) => { me.out = out || {}; }, (e) => { me.out = { error: text(e && e.message) }; }); return { later: true };
}
function more(q) {
  if (!open) throw new Error('nothing is on its way'); if (open.out) { const o = open.out; open = null; return o; }
  if (open.want && q.view !== undefined) { const f = open.want; open.want = null; open.view = seen(q.view); f(open.view); return { later: true }; } return open.want ? { look: true } : { later: true };
}

/** "Make it shorter" after "Draft a post": what is added to a draft leaves it a draft. The job that began the text counts, and what was changed in it since. null: it is none of that. */
function adds(now, before) { const k = sending.keeping(now); if (k.is || k.doubt || !now.length || !before.length || !sending.asksChange(now.slice(0, 1))) return null; let i = before.length - 1; while (i > 0 && sending.asksChange([before[i]])) i--; const old = sending.keeping(before.slice(i)); return old.is === 'stays' || old.doubt ? old : null; }

const DO = {
  /** What these words say about sending, without a job: `now` the order and what was said since, `before` the orders before it in the same talk. */
  words(q) {
    const now = list(q.now); const before = list(q.before); const k = adds(now, before) || sending.keeping(now);
    const own = now.flatMap(speaks);
    return { is: k.is || (k.doubt ? 'doubt' : ''), kind: k.kind || '', of: text(k.of), bare: !!k.bare, wants: sending.wantsOut(now), change: sending.asksChange(now), buys: own.some((t) => BUYS.test(t) || BUYS_PACKED.test(t)), wipes: own.some((t) => WIPES.test(t) || WIPES_PACKED.test(t)) };
  },
  /** A new job. `left`: what the job before gave at its end, `answer`: what the person was told then, `done`: was that job done; `before`: the orders before it in this talk, for when nothing else is known of them. Gives { yes }: these words are their yes to what was left open. The steps are those of the computer's app (app/lib/service.js). */
  begin(q) {
    const order = text(q.order); const old = q.left || null; const answer = text(q.answer); const waits1 = answer ? sending.waitsFor({ said: answer, wipes: true }) : ''; const bids = !!still(old) && !['pay', 'delete', 'send'].includes(waits1) && sending.bids(order);
    const open1 = bids || ((!waits1 || waits1 === 'ask') && !!old && !!old.waits && (q.done !== false || !!old.owed) && !sending.asks(sending.unquoted(answer)) && !sending.lauds(order) && (!old.by || !!old.owed) && !!sending.lets(order, { waits: 'send' }) && !sending.lets(order, { waits: '' }));
    const waits = open1 ? 'send' : waits1; const yes = waits === 'send' && !!sending.lets(order, { waits }); job = { order, said: list(q.said), settled: [], typed: '', before: old ? [] : list(q.before), store: !!q.store, asked: '', agreed: '', near: null }; un = createUnsent(); open = null; un.begin({ order, said: () => job.said, before: old, yes, asked: waits1 === 'send' }); return { yes };
  },
  /** A text was written. `field`: { label, hint, many: has it room for many lines }, `beside`: does a button that sends stand there too. Of a password nothing is told. */
  wrote(q) {
    hear(q); if (q.beside) job.near = text(q.at); else if (job.near !== text(q.at)) job.near = null; const t = text(q.text).trim(); const f = q.field || {}; const e = { kind: f.many ? 'text area' : 'text field', label: text(f.label), placeholder: text(f.hint) };
    if (t && !SEEKS.test(`${e.label} ${e.placeholder}`) && (f.many || prose(t) || (field.said(t) && (q.beside || chats(q) || field.writesIn(e))))) { job.typed = t.slice(0, 300); un.wrote(job.typed, text(q.at), !chats(q) && field.plain(e, !prose(t))); }
    un.acted(); un.touched(/[\p{L}\p{N}]/u.test(t)); return {};
  },
  /** Something was pressed that is no field: a button with this name, or Enter (no name). `sends`: the phone's own rules say that it sends. */
  pressed(q) { hear(q); const l = text(q.label); const goes = !!q.sends || (!!l && sends1(l)); const opens = !goes && sending.replies(l); un.pressed(goes || opens, opens, text(q.at)); if (!goes && !opens) un.touched(false); return {}; },
  /** Something else was done: an app opened, a page scrolled, a switch set. `changed`: it can have changed what stands in a text. */
  did(q) { hear(q); un.acted(); if (q.changed) un.touched(false); return {}; },
  /** Before something is pressed that lets a text go: may it? `texts`: what stands in the fields now; `label` and not `sends`: a button whose name alone does not say so ("Reply", "Share"), which sends when the text that was written stands beside it. is: '' or 'goes' yes; 'stays', 'nod', 'change' no; 'doubt' not now, and once it was said the same press goes through. `tell`: what the AI hears. */
  may(q) {
    hear(q); const own = written(q.texts); const texts = own.map((t) => t.text); const label = text(q.label).trim(); const open1 = (job.typed || un.drafts()) && texts.length > 0; const mute = job.store && !label && open1; if (q.sends === false && !sends1(label) && !(sending.replies(label) && open1) && !mute) return { is: '' };
    if (un.untouched() && sending.asksChange(words())) { const same = un.untouched(texts); if (same && (!un.wasTouched || (same === 'same' && !job.saidSame && !sending.beside(words())))) { job.saidSame = true; return { is: 'change', tell: sending.HELD_CHANGE }; } }
    const past = adds(words(), job.before); if (past && past.is === 'stays') { un.held(); return { is: 'stays', tell: sending.HELD_DRAFT }; }
    const w = un.stance(texts, !!job.typed) || (past && { words: past.of, old: '' }); if (!w) return goes(q, own, sending.keeping(words()).is);
    if (w === 'stays' || w === 'nod') { un.held(); return { is: w, tell: w === 'nod' ? sending.HELD_NOD : sending.HELD_DRAFT }; }
    if (job.settled.includes(w.words)) return goes(q, own, ''); job.settled.push(w.words); return { is: 'doubt', tell: ours(sending.HELD_DOUBT(text(w.words).slice(0, 400), text(w.old).slice(0, 300))) };
  },
  /** The person's answer to "Send it?", as words or a pressed button. Nothing else is a yes, and it counts for the text and the receiver they were asked about, once. */
  agreed(q) { hear(q); const yes = !!job.asked && (q.button === true || (!!text(q.words).trim() && !!sending.lets(text(q.words), { waits: true }))); job.agreed = yes ? job.asked : ''; job.asked = ''; return { yes }; },
  /** Do these words order something that the stores' builds do not help to get? Of which kind, or ''. */
  never(q) { const k = store.never(text(q.words)); return k ? { never: k, tell: NEVER } : { never: '' }; },
  /** In the stores' builds, before every press on a page. */
  shop(q) {
    const l = text(q.label); const pays = sending.goesOut({ command: { cmd: 'click' }, element: { kind: 'button', label: l }, app: { kind: 'web', name: 'web', url: text(q.url), title: text(q.title) } }) === 'pay' || q.pays === true; const basket = store.basket(l); const account = store.account(l); if (!pays && !basket && !account) return { is: '' };
    const k = store.goods(`${text(q.name)}\n${text(q.title)}\n${l}`, q.host); if (k) return { is: 'never', why: k, tell: NEVER }; if (pays) return { is: 'theirs', why: 'pay', tell: 'Here it costs money, and that press is always the person’s. The page is theirs now.' };
    const t = basket ? store.thing({ name: text(q.name), title: text(q.title), words: list(q.words) }) : 'real'; return t === 'real' ? { is: '' } : { is: 'theirs', why: t, tell: t === 'digital' ? 'This is no thing that somebody brings, but a file, a code, credit or a subscription. SwoopDive puts none of that into a basket: the page is the person’s now.' : 'It does not stand on this page for certain that this is a real thing or a service at a place, so SwoopDive does not put it into a basket: the page is the person’s now.' };
  },
  /** Before a job ends with this sentence. Gives { tell } for the AI, once; or { status, message } where the person hears something else; or {} when it is right. Then `more` until it is there. */
  ends(q) { hear(q); return slowly(q.view, async () => { const tell = await un.doubt(text(q.say), text(q.proof), !!q.filed); return tell ? { tell } : un.truth(text(q.say)) || {}; }); },
  /** At the end of a job: what it leaves open, for the next `begin`. */
  left(q) { hear(q); return slowly(q.view, async () => ({ left: await un.left(text(q.answer)) })); },
  more,
  /** An order that needs no AI (phones/orders.js), or { is: '' }. `store`: in the stores' builds neither a search nor a route leads to what they do not help to get. */
  order(q) { const a = orders.order(q); const k = q.store && (a.is === 'search' || a.is === 'route') ? store.never(text(q.text)) || store.goods(text(a.for || a.to), '') : ''; return k ? { is: 'never', why: k, lang: a.lang } : a; },
  /** What does a button of this name do: send, pay or ''? `url`, `title`: of the page it stands on. */
  button(q) { return { goes: sending.goesOut({ command: { cmd: 'click' }, element: { kind: text(q.kind) || 'button', label: text(q.label) }, app: { kind: 'web', name: 'web', url: text(q.url), title: text(q.title) } }) }; },
  /** Are these words the person's yes to what they were asked? `to`: send, pay or delete. */
  yes(q) { const t = text(q.words); return { yes: q.to === 'pay' ? sending.buys(t, { waits: true }) : q.to === 'delete' ? sending.wipes(t, { waits: true }) : sending.lets(t, { waits: true }) }; },
  /** What would a yes do after this sentence? send, pay, delete, ask (something else) or ''. */
  waits(q) { return { waits: sending.waitsFor({ said: text(q.say), wipes: true }) }; },
  /** Does this sentence say that something has gone out ('sent') or was saved ('saved')? */
  claims(q) { return { claims: need('unsent').claims(text(q.say)) }; },
};

const NEVER = 'SwoopDive does not help to get this: no shop is looked for, nothing is put into a basket and no account is made. End the job and say so in one sentence.';
/** In a build for a store nothing goes out before the person has said yes to this very text and receiver. */
function goes(q, own, is) {
  if (!job.store) return { is }; const field1 = own.find((t) => TO.test(t.label)); const to = field1 ? field1.text.trim() : text(q.to).trim(); const say = own.filter((t) => t !== field1).map((t) => t.text.trim()).join('\n'); const where = text(q.where || q.at); const key = JSON.stringify([to, say, where]);
  if (job.agreed && job.agreed === key) { job.agreed = ''; return { is: 'goes' }; } job.agreed = ''; job.asked = key; return { is: 'ask', to, text: say, where };
}

/** The parts of an order that speak to the app, and not what it dictates or what a text is to be about. */
const WRITES = /^[^\p{L}]*(?:(?:please|now|and|then|bitte|und|dann)[\s,]+)*(?:write|draft|compose|comment|schreib\p{L}*|verfass\p{L}*|entw\p{L}*|écri\p{L}*|rédig\p{L}*|escrib\p{L}*|redact\p{L}*|scriv\p{L}*|napisz|напиши|লেখো|लिखो)(?!\p{L})/iu;
const speaks = (t) => doubt.apart(t).asks.map((p) => p.trim()).filter((p) => p && !WRITES.test(p));
const whole = (s) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${s})(?![\\p{L}\\p{M}\\p{N}])`.normalize('NFC'), 'iu');

/** Words that ask for something to be bought. Only then the hands may press the button that pays after three seconds; otherwise they wait for a yes. */
const BUYS = whole(String.raw`buy(?:ing)?|purchase|order(?:ing)?\s+(?:it|this|that|them|me|us|a|an|the|some|one|two|three|four|five|six|\d+|more|another|my\s+usual|food|pizza)|pay(?:ing)?|book(?:ing)?\s+(?:it|this|that|me|us|a|an|the|one|two|three|\d+|tickets?)|place\s+(?:the\s+|my\s+|an\s+)?order|subscribe|donate|top\s+up|check\s*out|transfer|send\s+(?:\S+\s+){0,3}[$€£¥₹৳]?\d+|kauf(?:e|en)?|bestell(?:e|en)?|(?:be)?zahl(?:e|en)?|buch(?:e|en)?|überweis(?:e|en)?|achète(?:r|z)?|commande(?:r|z)?|paie|paye(?:r|z)?|réserve(?:r|z)?|compra(?:r)?|cómpra(?:me|lo)|pide|pedir|paga(?:r)?|reserva(?:r)?|compre|peça|pague|reserve|acquista(?:re)?|ordina(?:re)?|prenota(?:re)?|kup|zamów|zapłać|купи(?:ть)?|закажи|оплати|satın\s+al|sipariş\s+ver|öde|खरीदो|खरीदें|खरीद|ऑर्डर|भुगतान|बुक|কিনো|কেনো|কিনে|কিনুন|অর্ডার|পেমেন্ট|বুক|اشتر|اطلب|ادفع`);
const BUYS_PACKED = /买|購買|购买|下单|付款|支付|预订|買って|購入|注文|予約|支払|구매|주문|결제|예약/u;
/** Did the person themself speak of deleting? */
const PACKED = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; const DELETES = need('gate').LOCAL_FLOOR.delete; const plain = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WIPES = whole([String.raw`delete|remove|erase|uninstall|discard|clear|empty|trash|wipe|throw (?:it |them )?away|get rid of|cancel|unsubscribe|deactivate|close (?:the |my )?account|clean up`, ...DELETES.filter((t) => !PACKED.test(t)).map(plain), 'lösche', 'entferne', 'leere', 'deinstalliere', 'supprime', 'efface', 'vide', 'désinstalle', 'borra', 'vacía', 'apague', 'exclua', 'remova', 'cancella', 'svuota', 'удали', 'сотри', 'видали', 'हटाओ', 'मिटाओ', 'डिलीट', 'মুছে', 'মোছো', 'ডিলিট'].join('|'));
const WIPES_PACKED = new RegExp(DELETES.filter((t) => PACKED.test(t)).map(plain).join('|'), 'u');

module.exports = (asked) => { let a; try { const q = JSON.parse(asked); const f = Object.prototype.hasOwnProperty.call(DO, q.do) ? DO[q.do] : null; a = f ? f(q) : { error: 'no such question' }; } catch (e) { a = { error: String((e && e.message) || e) }; } return JSON.stringify(a); };
