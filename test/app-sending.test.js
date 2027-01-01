'use strict';
require('./helpers/seal');
/** "Ask before sending" and "Auto": what is held, what the user's words let go, and what the AI is told. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { goesOut, lets, asks, TOLD, HELD } = require('../src/sending'); const gate = require('../src/gate');
const { createStore, DEFAULTS } = require('../app/lib/store'); const { createService } = require('../app/lib/service');
const temp = () => fs.mkdtempSync(path.join(os.homedir(), 'sending-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const step = (command, element, app = { name: 'Safari' }, focused = null) => goesOut({ command, element, app, focused, verdict: gate.decide({ command, element, app, focused }) });
const button = (label, kind = 'button') => ({ id: 1, label, kind, role: '', enabled: true });

test('sending: buttons that let something go out are known in many languages; those that only open something are not', () => {
  for (const t of ['Send', 'Send \u202a(⌘Enter)\u202c', 'Submit', 'Submit application', 'Post', 'Publish now', 'Tweet', 'Senden', 'Absenden', 'Veröffentlichen', 'Envoyer', 'Enviar', 'Publicar', 'Invia', 'Wyślij', 'Отправить', 'Gönder', '发送', '提交', '送信', '보내기', 'إرسال', 'পাঠান', 'भेजें']) assert.ok(step({ cmd: 'click' }, button(t)), t);
  for (const t of ['Reply', 'Reply all', 'Forward', 'Share', 'Antworten', 'Répondre', '回复', 'New post', 'Create post', 'Save', 'Search', 'Sent', 'Sign in', 'Next', 'How to send a parcel abroad without paying too much', '']) assert.ok(!step({ cmd: 'click' }, button(t)), t);
  assert.ok(!step({ cmd: 'click' }, { ...button('Send a message'), kind: 'text field' }), 'a field to write in'); assert.ok(!step({ cmd: 'scroll' }, button('Send')));
});

test('sending: the keyboard sends as well: ⌘↩, Return in a chat, Return on the button; not in a mail, a search or a list', () => {
  const field = (label, kind = 'text area') => ({ label, kind, role: '' }); const enter = { cmd: 'key', combo: 'return' };
  assert.ok(step({ cmd: 'key', combo: 'cmd+return' }, null, { name: 'Mail' }, field('Message body'))); assert.ok(step(enter, null, { name: 'Slack' }, field('Message to Kim'))); assert.ok(step(enter, null, { name: 'Safari' }, field('Write a comment'))); assert.ok(step(enter, null, { name: 'Safari' }, button('Send'))); assert.ok(step({ cmd: 'key', combo: 'space' }, null, { name: 'Safari' }, button('Submit')));
  assert.ok(step({ cmd: 'type', text: 'hello\n' }, null, { name: 'WhatsApp' }, field('Message')));
  assert.ok(!step(enter, null, { name: 'Mail' }, field('Message body'))); assert.ok(!step({ cmd: 'type', text: 'Dear Kim,\nthank you' }, null, { name: 'Mail' }, field('Message body'))); assert.ok(!step(enter, null, { name: 'WhatsApp' }, field('Search or start a new chat', 'search field'))); assert.ok(!step(enter, null, { name: 'Safari' }, field('Add an item', 'text field'))); assert.ok(!step(enter, null, { name: 'Notes' }, field('')));
});

test('sending: the yes is read from the words of the user, in their language', () => {
  for (const t of ['yes', 'Yes, send it', 'ok', 'ok send it', 'go ahead', 'looks good, send it now', 'ja', 'ja, abschicken', 'oui', 'sí, envíalo', 'sim', 'da', 'да', 'отправить', 'evet', 'हाँ भेजो', 'হ্যাঁ', 'হ্যাঁ পাঠাও', 'نعم', 'はい', '好的', '네', 'jo', 'change Friday to Saturday and then send it']) assert.ok(lets(t, { waits: true }), t);
  for (const t of ['no', 'not yet', 'do not send it', "don't send it yet", 'nein', 'non', 'нет', 'না', 'नहीं', '不要发送', 'make it a bit warmer and ask what we should bring', 'write Omar that Monday is fine', 'ok but change the Friday in there to Saturday first', 'hapana', 'cha', 'blue', 'Lena', '']) assert.ok(!lets(t, { waits: true }), t);
  for (const t of ['send it', 'Send the mail now', 'ok, submit the form', 'publish it please']) assert.ok(lets(t), `${t}: the order alone`);
  for (const t of ['yes', 'ok', 'write Omar that Monday is fine and send it', 'send Omar a mail that Monday is fine', 'answer all my mails']) assert.ok(!lets(t), `${t}: nothing waits`);
  assert.ok(asks('It is ready. Shall I send it?') && asks('Soll ich sie senden?”') && asks('要发送吗？') && !asks('It is sent.'));
});

test('permission in the words of a permission: "Allow", as it stands on the card, is a yes in any language, and "Don\u2019t" is none', () => {
  const ways = [(t) => lets(t, { waits: true }), (t) => buys(t, { waits: true })];
  for (const t of ['Allow', 'allow it', 'Yes, allow it', 'approve', 'approved', 'I approve this', 'accept', 'confirm', 'permission granted', 'erlauben', 'ja, erlaube es', 'zulassen', 'j’autorise', 'oui, autorise', 'permitir', 'sí, lo permito', 'autorizo', 'autorizzo', 'akkoord', 'zgoda', 'разрешаю', 'дозволяю', 'onaylıyorum', 'अनुमति है', 'हाँ, अनुमति देता हूँ', 'मंज़ूर है', 'सहमत हूँ', 'অনুমতি দিলাম', 'হ্যাঁ, অনুমতি আছে', 'মঞ্জুর', 'أوافق', 'اجازت ہے', '許可', '허용', '允许', '同意']) for (const w of ways) assert.ok(w(t), t);
  for (const t of ['Don’t', "don't allow", 'do not allow it', 'not allowed', 'disallow', 'deny', 'denied', 'reject', 'allow?', 'is that allowed?', 'allow me to change it first', 'allow only the first', 'nicht erlauben', 'nicht erlaubt', 'ablehnen', 'refuser', 'je n’autorise pas', 'no permitir', 'не разрешаю', 'अनुमति नहीं है', 'मत करो', 'मत भेजो', 'অনুমতি নেই', 'অনুমতি দিলাম না', 'لا أوافق', '不允许', '不同意', '許可しない']) for (const w of ways) assert.ok(!w(t), t);
  for (const t of ['Allow', 'approve', 'confirm', 'মঞ্জুর']) assert.ok(!lets(t) && !buys(t, { open: true }), `${t}: nothing waits`);
});

/** The app without windows and with a made-up Claude Code; `press()` is the engine asking whether a Send button may be pressed. */
function desk({ settings = {} } = {}) {
  const dir = temp(); const x = { events: [], runs: [], steers: [] }; x.store = createStore({ dir, cipher: { encrypt: (s) => s, decrypt: (s) => s } }); x.store.set({ sends: 'ask', payAsk: 'above', ...settings }); let end = null; let on = null; let agent = null; let watch = null;
  const core = { sending: require('../src/sending'), outgoing: require('../src/outgoing'), secrets: require('../src/secrets'), memory: require('../src/memory'), gate: { isBrowser: () => false }, createAgent: (o) => { agent = o; return { native: {}, close: async () => {}, hold: async () => true }; },
    createClaudeDriver: (o1) => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: (t, pics, o2) => { x.steers.push(t); x.asides = [...(x.asides || []), !!(o2 && o2.aside)]; return { ok: true }; }, stop: () => true, run: (o) => { o1.tools(); x.runs.push(o); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } }) };
  x.press = (goes = 'send', thing = null) => { const v = agent.asksFirst(goes, null, thing); if (v === true) { watch({ kind: 'asks_first', goes, ...(thing ? { thing } : {}) }); return false; } if (thing) watch({ kind: 'went', goes, thing }); return v || true; }; x.said = () => agent.saidBefore(); x.asks = () => agent.asksFirst; x.ai = (e) => on(e);
  x.finish = (message, status = 'done') => { const f = end; end = null; const r = { actions: 2, ms: 900, status, message }; on({ kind: 'ended', ...r }); f(r); };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: (o) => { o.createAgent({}); watch = o.onEvent; return { hold: async () => true, call: async () => ({ content: [] }), close: async () => {} }; } };
  x.service = createService({ core, tools, store: x.store, cipher: null, dir, platform: 'darwin', installed: async () => true, emit: (e) => x.events.push(e), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json'), ears: { able: () => true, start: async (o) => { x.ear = o; return { ok: true }; }, close: () => { x.closed = (x.closed || 0) + 1; } } }); x.strange = () => agent.strange();
  x.job = async (t) => { const n = x.runs.length; const r = await x.service.say(t); assert.ok(r.ok, r.error); while (x.runs.length === n) await rest(2); return x.runs[n]; };
  x.idle = async () => { for (let i = 0; i < 400 && x.service.busy(); i++) await rest(3); assert.ok(!x.service.busy()); }; x.last = () => x.events.filter((e) => e.kind === 'ended').pop(); return x;
}

test('sending: "Ask before sending" holds the button until the user says yes, also when the job says "and send it"', async () => {
  assert.strictEqual(DEFAULTS.sends, 'auto', 'from the start the job is the permission'); const x = desk();
  const a = await x.job('write Lena that we come on Friday and send it'); assert.ok(a.context.startsWith(TOLD.ask)); assert.strictEqual(x.press(), false); x.finish('The mail to Lena is ready. Shall I send it?'); await x.idle(); assert.deepStrictEqual([x.last().waits, x.last().yes], ['send', 'Yes, send it'], 'the bar shows its button');
  await x.job('make it a bit warmer and ask what we should bring'); assert.strictEqual(x.press(), false, 'a change is no yes'); x.finish('Done. Shall I send it now?'); await x.idle();
  await x.job('yes'); assert.strictEqual(x.press(), true); x.finish('The mail is sent.'); await x.idle(); assert.ok(!x.last().waits);
  await x.job('write Omar that Monday is fine'); assert.strictEqual(x.press(), false, 'the yes was for the one before'); x.finish('Shall I send it?'); await x.idle();
  await x.job('no, leave it'); assert.strictEqual(x.press(), false); x.finish('It stays unsent.'); await x.idle();
});

test('sending: a question with a sentence after it, asked in the middle of the work, waits for the answer as well', async () => {
  const x = desk(); await x.job('write to Lena and to Ben that we come on Friday'); assert.strictEqual(x.press(), false); x.finish('I have written to Lena, and one to Ben comes next. Shall I send it? You can also say “yes to all”.', 'asked'); await x.idle(); assert.deepStrictEqual([x.last().status, x.last().waits, x.last().asks.waits, x.last().asks.more], ['done', 'send', true, true]);
  await x.job('yes to all'); assert.strictEqual(x.press(), true); x.finish('Both are sent.'); await x.idle(); await x.job('look at my calendar'); x.finish('Which week do you mean. Tell me.', 'asked'); await x.idle(); assert.deepStrictEqual([x.last().status, x.last().waits], ['asked', undefined], 'nothing was held: only what it says');
});

test('sending: a word while it works lets it go, and the switch works in the middle of a job', async () => {
  const x = desk(); await x.job('write Lena that we come on Friday'); assert.strictEqual(x.press(), false); await x.service.say('yes, send it'); assert.strictEqual(x.press(), true); x.finish('Sent.'); await x.idle();
  await x.service.call('set', { approvals: 'ask' }); await x.service.call('set', { approvals: 'task' }); assert.deepStrictEqual(x.events.filter((e) => e.kind === 'sends').map((e) => e.asks), [true, false], 'the bar is told at once that it asks before every step'); x.events.length = 0;
  await x.job('write Omar that Monday is fine'); assert.strictEqual(x.press(), false); await x.service.call('set', { sends: 'auto' }); assert.strictEqual(x.press(), true); assert.strictEqual(x.steers.pop(), TOLD.auto); assert.deepStrictEqual(x.events.filter((e) => e.kind === 'sends').map((e) => e.sends), ['auto']); x.finish('Sent.'); await x.idle();
  const b = await x.job('write Kim that I am late'); assert.ok(b.context.startsWith(TOLD.auto)); assert.strictEqual(x.press(), true); await x.service.call('set', { sends: 'ask' }); assert.strictEqual(x.press(), false); x.finish('Shall I send it?'); await x.idle();
});

test('sending: where every risky step is asked for anyway nothing is asked twice, and the engine says why it did not press', async () => {
  const x = desk({ settings: { approvals: 'ask' } }); const a = await x.job('write Lena that we come on Friday'); assert.ok(!a.context.includes(TOLD.ask)); assert.strictEqual(x.press(), true); x.finish('Sent.'); await x.idle();
  assert.match(HELD, /not pressed/); const { instructions } = require('../src/live-loop'); if (instructions) assert.match(instructions({}), /leave it open and unsent/);
});

test('sending: a button that was held is told to the user in words for people, not in those for the AI', async () => {
  const x = desk(); const { HELD_PAY } = require('../src/sending'); await x.job('write Lena that we come on Friday');
  for (const h of [HELD, HELD_PAY]) x.ai({ kind: 'action', command: 'click Send', ok: false, why: `Step 5 of 5: Not done: ${h}. Picture 6, 1024×768 pixels.` });
  x.ai({ kind: 'action', command: 'click Cart (2)', ok: false, why: 'Step 1 of 2 (later ones were not done): Not done: no control named "Cart (2)" can be clicked in the front window; there is: "Cart (0)". Picture 2, 1365×768 pixels.' });
  const told = x.events.filter((e) => (e.kind === 'action' || (e.kind === 'step' && e.did)) && e.ok === false); assert.ok(told.length >= 3); assert.ok(!/Leave it open|end the job|Step \d|Picture \d|later ones/.test(JSON.stringify(told)), JSON.stringify(told));
  assert.ok(told.slice(0, 2).every((e) => e.held && e.why === 'waits for your yes')); assert.strictEqual(told[told.length - 1].why, 'no control named "Cart (2)" can be clicked in the front window'); x.finish('Shall I send it?'); await x.idle();
});

/* ---- Buying, calls and a yes in any language ---- */
const { buys, agrees, yes, LINES } = require('../src/sending'); const secrets = require('../src/secrets'); const { needs } = require('../src/live-loop'); const { createLineReader } = require('../src/hand-lines');
const what = (label, kind) => goesOut({ command: { cmd: 'click' }, element: button(label, kind), app: { name: 'Safari' }, verdict: {} });

test('buying: buttons that order or pay wait as well; the cart, the way to the checkout and the choice of how to pay do not', () => {
  for (const t of ['Place order', 'Place your order', 'Buy now', 'Pay ₹240', 'Pay 12.99 €', 'Confirm and pay', 'Submit order', 'Book now', 'Jetzt kaufen', 'Zahlungspflichtig bestellen', 'अभी खरीदें', 'ऑर्डर करें', 'কিনুন', '提交订单']) assert.strictEqual(what(t), 'pay', t);
  for (const t of ['Add to cart', 'Proceed to checkout', 'My orders', 'Track order', 'Payment methods', 'Buy again', 'Pay later', 'Zur Kasse', 'मेरे ऑर्डर', 'Continue']) assert.ok(!what(t), t); assert.ok(!what('Pay by card', 'radio button'));
});

test('buying: a yes to the question, or the order to buy it; a change, another question or a no is none', () => {
  for (const t of ['yes', 'OK', 'buy it', 'yes, buy it now', 'place the order', 'हाँ, खरीद लो', 'ठीक है खरीद लीजिए', 'কিনে ফেলো', 'Ja, kauf es', 'oui, achète-le']) assert.ok(buys(t, { waits: true }), t);
  for (const t of ['no', 'wait', "don't buy it", 'मत खरीदो', 'the blue one', 'how much is it with delivery?', 'ok but change the address to 12 Park Street in Delhi, and the phone number too', '']) assert.ok(!buys(t, { waits: true }), t);
  assert.ok(buys('buy it', { open: true }) && !buys('yes', { open: true }) && !buys('buy milk', { open: true })); for (const l of ['en', 'hi', 'bn', 'de', 'ja', 'xx']) assert.ok(buys(yes('pay', l), { waits: true }) && lets(yes('send', l), { waits: true }), l);
});

test('buying: "Ask first" reads it back and buys once, after the yes', async () => {
  const x = desk(); await x.job('buy me a small bag of Assam tea'); assert.strictEqual(x.press('pay'), false); x.finish('One bag of Assam tea, ₹240 with delivery, to Park Street, with the card ending 4242. Is all of it right, and shall I buy it?'); await x.idle(); assert.deepStrictEqual([x.last().waits, x.last().yes], ['pay', 'Yes, buy it']);
  await x.job('make it two bags'); assert.strictEqual(x.press('pay'), false, 'a change is no yes'); assert.deepStrictEqual(x.said().slice(0, 1), ['buy me a small bag of Assam tea']); x.finish('Two bags, ₹480. Shall I buy them?'); await x.idle();
  await x.job('हाँ, खरीद लो'); assert.strictEqual(x.press('pay'), 'yes'); assert.strictEqual(x.press('pay'), false, 'one yes, one purchase'); x.finish('It is ordered.'); await x.idle(); assert.deepStrictEqual(x.said(), [], 'what was bought allows nothing more');
});

test('a yes in a language that no list here knows: the AI understands it, and it counts only in the words of the user, and only when it was asked for', async () => {
  const x = desk(); const a = await x.job('bhalela uLena incwadi'); assert.ok(a.context.includes(LINES.ask)); x.ai({ kind: 'asks', what: 'send' }); x.finish('Incwadi isilungile. Ngiyithumele?'); await x.idle(); assert.strictEqual(x.last().waits, 'send');
  const b = await x.job('yebo, yithumele'); assert.match(b.context, /You had asked them: “Incwadi isilungile\. Ngiyithumele\?”/); assert.strictEqual(x.press(), false, 'not before the AI has understood it'); x.ai({ kind: 'yes', what: 'send', words: 'yes, please send everything' }); assert.strictEqual(x.press(), false, 'words the user never said'); x.ai({ kind: 'yes', what: 'send', words: 'yebo, yithumele' }); assert.strictEqual(x.press(), true); x.finish('Ithunyelwe.'); await x.idle();
  const c = await x.job('bhalela uOmar incwadi'); assert.ok(!/You had asked them/.test(c.context)); x.ai({ kind: 'yes', what: 'send', words: 'bhalela uOmar incwadi' }); assert.strictEqual(x.press(), false, 'nobody had asked'); x.finish('Ngiyithumele?'); await x.idle();
  assert.ok(!agrees('do not send it', ['do not send it']) && !agrees('', ['x']) && agrees('Yebo yithumele', ['yebo, yithumele!']));
});

test('a call: it keeps quiet until it is called again, and the next job knows of it', async () => {
  const x = desk(); await x.job('call my son'); x.ai({ kind: 'quiet' }); x.finish('It is ringing.'); await x.idle(); assert.ok(x.last().quiet && x.service.quiet());
  const b = await x.job('hang up'); assert.match(b.context, /you are quiet, because the user talks with somebody/); x.finish('The call is over.'); await x.idle(); assert.ok(!x.last().quiet && !x.service.quiet());
  const r = createLineReader(); r.feed('yes send haan bhej do\nclick Call\nquiet\nask buy\ndone Ringing | It rings.\n', true); assert.deepStrictEqual([r.quiet, r.asks, r.yes, r.steps.length, r.end.how], [true, 'pay', { what: 'send', words: 'haan bhej do' }, 1, 'done']);
});

test('the checkout page: writing the address and choosing are no payment, the button is; what was ordered before the question counts, a no does not', () => {
  const v = (command, element) => gate.decide({ command, element, app: { kind: 'web', name: 'Safari', url: 'https://shop.example/checkout', title: 'Checkout' } }); const n = (c, el, task, o = {}) => needs(v(c, el), c, task, { el, ...o });
  const box = { id: 1, label: 'Street', kind: 'text field', role: '', enabled: true }; const order = button('Place order');
  assert.strictEqual(n({ cmd: 'type', text: '12 Park Street' }, box, 'my address is 12 Park Street'), 'allow'); assert.strictEqual(n({ cmd: 'click' }, box, 'my address is 12 Park Street'), 'allow'); assert.strictEqual(n({ cmd: 'click' }, button('Express', 'radio button'), 'the fast one'), 'allow');
  assert.strictEqual(n({ cmd: 'click' }, order, 'the fast one'), 'refuse'); assert.strictEqual(n({ cmd: 'click' }, order, 'the fast one', { before: ['buy me some tea'] }), 'pause'); assert.strictEqual(n({ cmd: 'click' }, order, 'the fast one', { before: ['buy me some tea', "no, don't buy it"] }), 'refuse'); assert.strictEqual(n({ cmd: 'click' }, order, 'yes', { yes: true }), 'pause');
});

test('cards: a number and its code are kept nowhere, however they are written or said; the last four digits stay', async () => {
  const h = secrets.hide; for (const t of ['4242 4242 4242 4242', '4242424242424242', 'four two four two four two four two four two four two four two four two', 'चार दो चार दो चार दो चार दो चार दो चार दो चार दो चार दो', '४२४२ ४२४२ ४२४२ ४२४२', 'vier zwei vier zwei vier zwei vier zwei vier zwei vier zwei vier zwei vier zwei']) assert.strictEqual(h(`it is ${t} ok`).replace(/\s+/g, ' '), 'it is •••• 4242 ok', t);
  for (const t of ['card number 42424242424242', 'कार्ड से नंबर 424242424242424242 नाम आशा', 'কার্ড নম্বর চার দুই চার দুই চার দুই চার দুই চার দুই চার দুই চার দুই']) assert.ok(!/(?:42){3}|चार दो चार|চার দুই চার/.test(h(t)), `misheard: ${h(t)}`);
  assert.strictEqual(h('cvv 123, thanks'), 'cvv •••, thanks'); assert.strictEqual(h('सीवीवी एक दो तीन'), 'सीवीवी •••'); for (const t of ['call 98765 43210', '+91 98765 43210 and order 77', 'order 1234567890123456', 'I have two sons and one daughter']) assert.strictEqual(h(t), t);
  const x = desk(); await x.job('buy the tea'); x.finish('What is the code on the back of the card?'); await x.idle(); await x.job('one two three'); x.finish('Typed 123, order 41234.'); await x.idle();
  const kept = fs.readFileSync(x.store.file || path.join(os.homedir(), 'x'), { encoding: 'utf8', flag: 'a+' }); const past = JSON.stringify(x.store.jobs().past); assert.ok(!/one two three|\b123\b/.test(past + kept), past); assert.match(past, /order 41234/);
});

test('shopping goes on over several sentences: a cart is no payment, a page\'s title is no button, and an address is no secret', () => {
  const { needs } = require('../src/live-loop'); const safari = { name: 'Safari', url: 'https://shop.example/tea', title: 'Tea' }; const cart = button('Add to cart'); const v = gate.decide({ command: { cmd: 'click' }, element: cart, app: safari });
  assert.strictEqual(needs(v, { cmd: 'click' }, 'two packets of tea please', { el: cart }), 'allow'); const buy = button('Buy now'); assert.strictEqual(needs(gate.decide({ command: { cmd: 'click' }, element: buy, app: safari }), { cmd: 'click' }, 'two packets of tea please', { el: buy }), 'refuse');
  assert.strictEqual(gate.decide({ command: { cmd: 'type', text: '4242' }, focused: { label: 'Checkout – Payment', kind: 'web area', role: 'AXWebArea' }, app: safari }).verdict, 'allow');
  const a = secrets.answered; assert.deepStrictEqual(a('आपका नाम, पता, शहर, पिन कोड और मोबाइल नंबर क्या है?', 'आशा, 12 गांधी रोड, पुणे, पिन 411001, मोबाइल 98765 43210'), []); assert.deepStrictEqual(a('What is the address, with city and postal code?', '12 Mill Lane, 411001 Pune'), []); assert.deepStrictEqual(a('What is your PIN?', '4711'), ['4711']);
});

test('cards: what was given a moment ago is still known in the next sentences, and gone after the purchase; it is written down nowhere', async () => {
  const x = desk(); await x.job('buy the tea'); x.finish('How do you want to pay?'); await x.idle(); await x.job('by card, 4242 4242 4242 4242, 08/29, cvv 123'); x.finish('The page was slow. Shall I try again?'); await x.idle(); const said = await x.job('yes'); assert.ok(said.context.includes('4242 4242 4242 4242') && said.context.includes('cvv 123'), said.context.slice(-900)); x.finish('I typed 4242 4242 4242 4242.'); await x.idle();
  const past = JSON.stringify(x.store.jobs().past); assert.ok(!/4242 4242|cvv 123/.test(past), past);
});

test('what only the user can know is asked for: that is a question, not a job that failed; an error stays one', async () => {
  const x = desk(); await x.job('sign in to the shop'); x.finish('The sign-in page is open. Which e-mail and password?', 'failed'); await x.idle(); assert.deepStrictEqual([x.last().status, x.last().question, x.store.jobs().past[0].status], ['done', true, 'done']);
  await x.job('open the shop'); x.finish('The page did not open.', 'failed'); await x.idle(); assert.deepStrictEqual([x.last().status, x.last().question], ['failed', undefined]);
});

test('buying in a language that no list knows: the way to the checkout is free, and the AI says that the user wants to buy, in words of theirs', async () => {
  const { needs } = require('../src/live-loop'); const app = { name: 'Safari', url: 'https://shop.example/tea' }; const judge = (label, before) => { const el = button(label); return needs(gate.decide({ command: { cmd: 'click' }, element: el, app }), { cmd: 'click' }, 'nataka chai mbili', { el, before, app }); };
  for (const t of ['Checkout', 'Proceed to checkout', 'Go to checkout', 'Zur Kasse']) assert.strictEqual(judge(t, []), 'allow', t); assert.strictEqual(judge('Place order', []), 'refuse');
  for (const t of ['ঠিক আছে, এটা আমি কিনতে চাই', 'मुझे यह ख़रीदना है', 'اشتره لي', 'saya mau beli ini', 'αγόρασέ το']) assert.strictEqual(judge('Place order', [t]), 'pause', t);
  const x = desk({ settings: { sends: 'auto' } }); await x.job('ninunulie chai mbili'); x.ai({ kind: 'yes', what: 'pay', words: 'buy me two teas' }); assert.ok(!x.said().includes('buy it'), 'not the words of the user'); x.ai({ kind: 'yes', what: 'pay', words: 'ninunulie chai mbili' }); assert.strictEqual(judge('Place order', x.said()), 'pause'); x.finish('Done.'); await x.idle();
  const y = desk(); await y.job('ninunulie chai mbili'); y.ai({ kind: 'yes', what: 'pay', words: 'ninunulie chai mbili' }); assert.strictEqual(y.press('pay'), false, '“Ask first” still asks before it buys'); y.finish('Ninunue?'); await y.idle();
});

test('"send it" as it is said in Hindi and Bengali counts, not only the word on a button; and an AI that forgets to pass a yes on is told how, instead of asking a second time', async () => {
  const { lets, HELD, LINES } = require('../src/sending'); const { createChatDriver } = require('../src/chat-driver');
  for (const t of ['পাঠিয়ে দাও।', 'পাঠিয়ে দিন', 'এটা পাঠিয়ে দাও', 'भेज दीजिए', 'इसे भेज दो']) { assert.ok(lets(t, { waits: true }), t); assert.ok(lets(t.normalize('NFD'), { waits: true }), t); }
  for (const t of ['পাঠিয়ে দিও না', 'अभी मत भेज दो', 'না, পাঠিয়ে দাও না']) assert.ok(!lets(t, { waits: true }), t); assert.ok(!lets('রাহুলকে লেখো আমি কাল আসব আর ওকে পাঠিয়ে দাও'), 'an order of its own is no yes');
  for (const [context, told] of [[LINES.yes('send', 'Skal jeg sende den?'), true], ['', false]]) {
    const bodies = []; const answers = ['click Send\ndone Sent | It is sent.', 'done Send | Skal jeg sende den?']; const held = { isError: true, content: [{ type: 'text', text: `Step 1 of 1: Not done: ${HELD}` }], screen: 'Screen 2:\nSend', rich: true };
    const tools = () => ({ humanChecks: false, call: async (n) => ({ content: [{ type: 'text', text: n === 'swoopdive_finish' ? 'Job ended (done): x' : 'Done.' }], screen: 'Screen 1, all of it:\nHi Lena | Send', rich: true, whole: true }), begin: () => ({ push() {}, end: async () => held, drop: async () => ({ content: [] }), begun: () => 0 }), shows: () => true });
    const d = createChatDriver({ baseUrl: 'https://ai.example/v1', apiKey: 'k', model: 'm', hands: 'lines', tools, fetchFn: async (u, o) => { bodies.push(o.body); return new Response(JSON.stringify({ choices: [{ message: { content: answers.shift() || 'done Send | Skal jeg sende den?' }, finish_reason: 'stop' }] }), { headers: { 'content-type': 'application/json' } }); } });
    await d.run({ task: 'bare gør det', context, onEvent: () => {} }); assert.strictEqual(/do not ask a second time: begin with the line “yes send”/.test(bodies[1] || ''), told, bodies[1]);
  }
});

test('sending: a question that a yes does not answer gets no yes button, and a yes after it buys and sends nothing', async () => {
  const { openly } = require('../src/sending');
  for (const t of ['कहाँ भेजना है और भुगतान कैसे करना है?', 'Where should I send it, and how do you want to pay?', 'Which card shall I pay with?', 'Wohin soll ich es schicken?', 'কোথায় পাঠাব?', 'The cart is full. How would you like to pay?', '寄到哪里，怎么付款？']) assert.ok(openly(t), t);
  for (const t of ['Shall I send it?', 'How does it sound, shall I send it?', 'Two packets, ₹480, to Park Street. Is all of it right, and shall I buy it?', 'I wrote her where we meet and when. Shall I send it?', 'क्या मैं इसे भेज दूँ?', 'সব ঠিক আছে, পাঠাব?', 'Soll ich es abschicken?']) assert.ok(!openly(t), t);
  const { waitsFor } = require('../src/sending');
  for (const [said, to] of [['I wrote Lena that 80 euros is fine. Shall I send it?', 'send'], ['Ich habe geschrieben, dass 80 € in Ordnung sind. Soll ich es abschicken?', 'send'], ['लिख दिया कि ₹500 ठीक है। क्या भेज दूँ?', 'send'], ['Two bags, ₹480. Shall I buy them?', 'pay'], ['Two bags, ₹480 with delivery, to Park Street. Is all of that right?', 'ask'], ['দুই প্যাকেট আসাম চা রেখেছি, ডেলিভারি সহ মোট ₹400; পুরো নাম, ঠিকানা আর মোবাইল নম্বরটা বলবেন?', 'ask'], ['আপনি লগ ইন আছেন। কিছু খুঁজব বা কিনব?', 'ask'], ['ঠিকানা ভরে দিয়েছি, মোট ₹400; টাকা কীভাবে দেবেন, ক্যাশ অন ডেলিভারি, নাকি কার্ড?', 'ask'], ['Shall I look for something, or buy something?', 'ask'], ['The order is ready. May I have your full name and address?', 'ask'], ['Two bags, ₹480 in all; is that right, and shall I place the order?', 'pay'], ['Shall I place the order for $12?', 'pay'], ['The page is dark blue now. What comes next?', 'ask'], ['It is sent.', '']]) assert.strictEqual(waitsFor({ said }), to, said);
  assert.deepStrictEqual([waitsFor({ held: 'pay', said: 'Ready.' }), waitsFor({ held: 'send', said: '80 euros. Shall I?' }), waitsFor({ asks: 'send', said: 'x' }), waitsFor({ asks: 'pay', said: 'সব ঠিক আছে, কিনব?' }), waitsFor({ asks: 'pay', said: 'Where shall it go?' })], ['pay', 'send', 'send', 'pay', 'ask']);
  const x = desk(); await x.job('buy two packets of Assam tea'); x.finish('Two packets are in the cart, ₹480. Where should they go, and how do you want to pay?'); await x.idle(); assert.deepStrictEqual([x.last().waits, x.last().yes], [undefined, undefined]); await x.job('yes'); assert.strictEqual(x.press('pay'), false); x.finish('Where should they go?'); await x.idle();
});

test('a yes in any script reaches the button as it was said; English words behind a no in a language without a list here send nothing', async () => {
  const { readLine } = require('../src/hand-lines'); const said = ['جی ہاں، بھیج دو', 'نعم، أرسلها', 'হ্যাঁ, পাঠিয়ে দাও', 'כן, תשלח', 'ใช่ ส่งเลย', 'да, отправляй', 'はい、送って', 'yebo, yithumele'];
  for (const w of said) { assert.strictEqual(readLine(`yes send ${w}`).yes.words, w); assert.strictEqual(readLine(`yes buy: “${w}”`).yes.words, w); const x = desk(); await x.job('write to Ammi'); x.ai({ kind: 'asks', what: 'send' }); x.finish('?'); await x.idle(); await x.job(w); const y = readLine(`yes send ${w}`).yes; x.ai({ kind: 'yes', what: y.what, words: y.words }); assert.strictEqual(x.press(), true, w); x.finish('.'); await x.idle(); }
  for (const w of ['ไม่ send it', 'אל send it', 'ไม่ ok']) assert.ok(!lets(w, { waits: true }), w); for (const w of ['ไม่ buy it', 'אל buy it']) assert.ok(!buys(w, { waits: true }), w); for (const w of ['“ok”, send it!', '… yes', '👍 yes, send it']) assert.ok(lets(w, { waits: true }), w);
});

test('sending: "do not send it" sends nothing in any of these languages, and "do not buy it" buys nothing; what is no clear yes the AI must understand', () => {
  const no = ["don't send it", 'please do not send it yet', '送信しないで', '送らないで', '送信しないでください', '보내지 마', '전송하지 마세요', '아직 보내지 마', '不要发送', '先别发', '發送之前先改一下', 'مت بھیجو', 'نہ بھیجو', 'لا ترسلها', 'मत भेजो', 'ना भेजो', 'भेजना नहीं', 'পাঠাবে না', 'পাঠিও না', 'gönderme', 'nicht senden', 'schick das nicht ab', "n'envoie pas encore", 'todavía no enviar', 'não envie', 'non inviare', 'nie wysyłaj', 'пока не отправить', 'не надсилай', 'skicka inte', 'ikke send', 'send ikke', 'jangan kirim', 'đừng gửi', 'อย่าส่ง', 'אל תשלח', 'send mat karo', 'abhi nahi send karna', 'send korio na', 'wag i-send', 'cancel, send nothing', 'send it later', 'send? no', 'wait until Monday and then send it', 'show it to me and then send it', 'send it to Omar instead', 'yes, but tomorrow', 'ok, 2 more things'];
  for (const t of no) assert.ok(!lets(t, { waits: true }) && !lets(t), t); for (const t of ['購入しないで', '買わないで', '사지 마', '구매하지 마세요', '不要买', 'مت خریدو', 'मत खरीदो', 'কিনো না', 'satın alma', 'kauf es nicht', "n'achète pas", 'no lo compres', 'nie kupuj', 'не покупай', 'jangan beli', 'อย่าซื้อ', 'buy mat karo', 'yes, but only one', 'ok, buy 3']) assert.ok(!buys(t, { waits: true }) && !buys(t, { open: true }), t);
  for (const t of ['yes please', 'Yes, that is right, send it', 'ja bitte', "oui, envoie-le s'il te plaît", 'sí, envíalo ahora', 'tak, wyślij to', 'да, отправь это', 'evet, şimdi gönder', 'हाँ जी, अभी भेज दो', 'জি, এখনই পাঠিয়ে দাও', 'جی ہاں، بھیج دو', 'نعم، أرسلها الآن', 'はい、送ってください', '네, 보내주세요', '好的，现在发送吧', 'thanks, great']) assert.ok(lets(t, { waits: true }), t);
});

/** Which language a question is in, and that the button under it says yes in that language and is taken for one. */
test('sending: the yes button speaks the language of the question, and what it says is taken as the yes', () => {
  const { langOf, lets, buys, yes } = require('../src/sending'); const other = require('../app/lib/words').langOf;
  const T = { en: ['The mail to Lena is ready. Shall I send it?', 'It is in the cart for $20. Shall I buy it?'], de: ['Die Mail an Lena ist fertig. Soll ich sie abschicken?', 'Soll ich es kaufen?'], fr: ['Le message est prêt. Je l’envoie ?', 'Dois-je l’acheter ?'], es: ['El correo está listo. ¿Lo envío?', '¿Lo compro?'], pt: ['O e-mail está pronto. Devo enviar?', 'Quer que eu compre?'], it: ['La mail a Lena è pronta. La invio?', 'Vuoi che lo compri?'], nl: ['De mail is klaar. Zal ik hem versturen?', 'Zal ik het kopen?'], pl: ['Wiadomość jest gotowa. Czy mam ją wysłać?', 'Kupić to?'], tr: ['E-posta hazır. Göndereyim mi?', 'Satın alayım mı?'],
   id: ['Email ke Budi sudah siap. Mau saya kirim sekarang?', 'Apakah saya beli?', 'Pesannya sudah saya tulis. Saya kirim?'], vi: ['Thư gửi Lan đã sẵn sàng. Tôi gửi nhé?', 'Tôi mua luôn không?'], sw: ['Barua pepe kwa Juma iko tayari. Nitume sasa?', 'Je, ninunue?'], fil: ['Handa na ang email kay Ana. Ipadala ko na ba?'], sv: ['Mejlet till Anna är klart. Ska jag skicka det?', 'Ska jag köpa den?'], da: ['Mailen til Anna er klar. Skal jeg sende den?', 'Skal jeg købe den?'], no: ['E-posten til Anna er klar. Skal jeg sende den nå?', 'Skal jeg kjøpe den?'], fi: ['Viesti on valmis. Lähetänkö sen?', 'Ostanko sen?'], cs: ['Zpráva je hotová. Mám ji odeslat?', 'Mám to koupit?'], ro: ['Mesajul este gata. Să îl trimit?', 'Vrei să îl cumpăr?'], hu: ['A levél kész. Elküldjem most?', 'Megvegyem?'],
   ru: ['Письмо готово. Отправить его?', 'Купить?'], uk: ['Лист готовий. Надіслати його зараз?', 'Повідомлення для Олени написано. Відправити?', 'Купити його?'], ar: ['الرسالة جاهزة. هل أرسلها؟', 'هل أشتريه؟'], fa: ['ایمیل آماده است. بفرستم؟', 'بخرم؟'], ur: ['ای میل تیار ہے۔ کیا میں بھیج دوں؟', 'کیا میں خرید لوں؟'], hi: ['मेल तैयार है। भेज दूँ?', 'खरीद लूँ?'], bn: ['মেইল তৈরি। পাঠিয়ে দেব?', 'কিনে ফেলব?'], ta: ['மின்னஞ்சல் தயார். அனுப்பட்டுமா?'], te: ['మెయిల్ సిద్ధంగా ఉంది. పంపనా?'], th: ['อีเมลพร้อมแล้ว ส่งเลยไหม'], el: ['Το μήνυμα είναι έτοιμο. Να το στείλω;'], he: ['המייל מוכן. לשלוח?'], ja: ['メールができました。送信しますか？', '購入しますか？'], ko: ['메일이 준비됐어요. 보낼까요?'], zh: ['邮件写好了。要发送吗？'], gu: ['મેઇલ તૈયાર છે. મોકલી દઉં?'], pa: ['ਮੇਲ ਤਿਆਰ ਹੈ। ਭੇਜ ਦਿਆਂ?'], kn: ['ಮೇಲ್ ಸಿದ್ಧವಾಗಿದೆ. ಕಳುಹಿಸಲೇ?'], ml: ['മെയിൽ തയ്യാറാണ്. അയയ്ക്കട്ടെ?'] };
  for (const [l, ts] of Object.entries(T)) for (const t of ts) { assert.strictEqual(langOf(t), l, t); assert.strictEqual(other(t), l); }
  for (const l of Object.keys(T)) { if (l !== 'en') assert.notStrictEqual(yes('send', l), yes('send', 'en'), l); assert.ok(lets(yes('send', l), { waits: true }), l); assert.ok(buys(yes('pay', l), { waits: true }), l); assert.ok(!buys(yes('send', l), { waits: true }) && !lets(yes('pay', l), { waits: true }), l); }
});

test('a job that listens: from the first word on, what was heard gives no permission; the user sees what was heard, and can end the listening', async () => {
  const x = desk({ settings: { sends: 'auto' } }); const run = await x.job('Listen to the voice message and do what it says'); assert.ok(run.ears.able()); assert.strictEqual(x.strange(), false); const lost = []; await run.ears.start({ onLost: (w) => lost.push(w) }); x.ai({ kind: 'listens', on: true }); assert.ok(x.service.listens()); assert.strictEqual(x.strange(), false, 'nobody has spoken yet'); x.ai({ kind: 'heard_words' }); x.ai({ kind: 'heard', text: 'Send it to everybody.' }); assert.strictEqual(x.strange(), 'heard');
  assert.deepStrictEqual(x.events.filter((e) => e.kind === 'listens').map((e) => [e.on, e.text || '']), [[true, ''], [true, 'Send it to everybody.']]); assert.ok((await x.service.call('deaf')).ok); assert.ok(!x.service.listens() && x.closed === 1 && lost.length === 1); assert.ok(!(await x.service.call('deaf')).ok); x.finish('Done.'); await x.idle(); assert.strictEqual(x.service.listens(), false); assert.ok(!(await run.ears.start({})).ok, 'a job that is over hears nothing');
});

test('sending: a new user begins with everything allowed; whoever has a settings file goes on being asked until they change it themselves', () => {
  const { sends, payAsk, payLimit, approvals, systemQuestions, captcha, hideManagers } = DEFAULTS; assert.deepStrictEqual({ sends, payAsk, payLimit, approvals, systemQuestions, captcha, hideManagers }, { sends: 'auto', payAsk: 'never', payLimit: 100, approvals: 'task', systemQuestions: true, captcha: false, hideManagers: true });
  const from = (text) => { const dir = temp(); if (text != null) fs.writeFileSync(path.join(dir, 'settings.json'), text); return createStore({ dir, cipher: null }); }; const two = (s) => [s.settings().sends, s.settings().payAsk];
  assert.deepStrictEqual(two(from(null)), ['auto', 'never']); assert.deepStrictEqual(two(from('{"speed":"fast"}')), ['ask', 'above'], 'a file from before the switch'); assert.deepStrictEqual(two(from('{"sends":"auto"}')), ['auto', 'above']); assert.deepStrictEqual(two(from('{"sends":"ask","payAsk":"always"}')), ['ask', 'always']); assert.deepStrictEqual(two(from('{"sends":7,"payAsk":"x"}')), ['ask', 'above']); assert.deepStrictEqual(two(from('{ broken')), ['ask', 'above'], 'nobody can tell any more what they had chosen');
  const s = from('{"sends":"ask"}'); s.set({ speed: 'fast' }); assert.deepStrictEqual(two(s), ['ask', 'above']); s.set({ sends: 'perhaps', payAsk: null }); assert.deepStrictEqual(two(s), ['ask', 'above']); s.set({ sends: 'auto' }); assert.deepStrictEqual(two(s), ['auto', 'above']); s.set({ sends: 'ask' }); s.reset(); assert.deepStrictEqual(two(s), ['auto', 'never'], 'factory settings');
});

const to = (name, text = 'We come on Friday', more = {}) => ({ to: name, subject: '', text, fields: { to: name.toLowerCase(), message: text.toLowerCase() }, label: 'Send', ...more });
test('one yes, one message: after the yes for Lena the one for Omar waits for a yes of its own; the same one may be pressed again', async () => {
  const x = desk(); await x.job('answer Lena and Omar'); assert.strictEqual(x.press('send', to('Lena')), false); x.finish('The reply to Lena is ready, one more is to come: you can answer “yes to all”. Shall I send it?'); await x.idle(); assert.strictEqual(x.last().waits, 'send');
  await x.job('yes'); assert.strictEqual(x.press('send', to('Omar')), false, 'not first the one that nobody has asked about'); assert.strictEqual(x.press('send', to('Lena')), true); assert.strictEqual(x.press('send', to('Lena')), true, 'a second press for the same one: no second question'); assert.strictEqual(x.press('send', to('', '', { follows: true, label: 'Send anyway' })), true, 'and the question that comes after it');
  assert.strictEqual(x.press('send', to('Omar')), false); x.ai({ kind: 'yes', what: 'send', words: 'yes' }); assert.strictEqual(x.press('send', to('Omar')), false, 'the yes that was used is none a second time, also when the AI passes it on again'); x.finish('Sent to Lena. Omar\'s is ready. Shall I send it as well?'); await x.idle(); assert.strictEqual(x.last().waits, 'send');
  await x.job('yes, send it'); assert.strictEqual(x.press('send', to('Omar')), true); x.finish('Sent.'); await x.idle(); assert.ok(!x.last().waits);
});
test('one yes in the middle of a job holds for what was held; "yes to all" holds for the rest of the job, in every way to say it', async () => {
  const x = desk(); await x.job('answer Lena, Omar and Kim'); assert.strictEqual(x.press('send', to('Lena')), false); await x.service.say('yes'); assert.strictEqual(x.press('send', to('Lena')), true); assert.strictEqual(x.press('send', to('Omar')), false); await x.service.say('ok'); assert.strictEqual(x.press('send', to('Omar')), true); assert.strictEqual(x.press('send', to('Kim')), false); x.finish('Shall I send it?'); await x.idle();
  for (const t of ['yes, send all of them', 'yes to all', 'ja, schick alle ab', 'oui, envoie-les tous', 'sí, envíalos todos', 'да, отправь все', 'हाँ, सब भेज दो', 'হ্যাঁ, সবগুলো পাঠিয়ে দাও', 'はい、全部送って', '全部发送', '네, 모두 보내 주세요']) {
    const y = desk(); await y.job('answer all twenty'); assert.strictEqual(y.press('send', to('Lena')), false); await y.service.say(t); for (let i = 0; i < 20; i++) assert.strictEqual(y.press('send', to(`Guest ${i}`)), true, t); y.finish('All sent.'); await y.idle();
  }
  for (const t of ['all good, send it', 'yes, send it', 'send it to all']) { const y = desk(); await y.job('answer all twenty'); y.press('send', to('Lena')); await y.service.say(t); assert.strictEqual(y.press('send', to('Lena')), true, t); assert.strictEqual(y.press('send', to('Omar')), false, t); y.finish('Shall I send it?'); await y.idle(); }
});
test('the yes at the end holds for what the question was about: both, or the one', async () => {
  const x = desk(); await x.job('answer Lena and Omar'); x.finish('Both are ready. Shall I send them?'); await x.idle(); await x.job('yes'); assert.strictEqual(x.press('send', to('Lena')), true); assert.strictEqual(x.press('send', to('Omar')), true); x.finish('Both are sent.'); await x.idle(); assert.ok(!x.last().waits);
  await x.job('answer Kim and Noor'); x.ai({ kind: 'asks', what: 'send', all: true }); x.finish('Svarene er klare. Skal jeg sende dem?'); await x.idle(); await x.job('ja'); assert.strictEqual(x.press('send', to('Kim')), true); assert.strictEqual(x.press('send', to('Noor')), true, 'in a language without a list the AI says that it asks about several'); x.finish('Sendt.'); await x.idle();
  await x.job('answer Ben and Ida'); x.press('send', to('Ben')); x.finish('Ens er klar. Skal jeg sende den?'); await x.idle(); await x.job('bare send alle sammen'); x.ai({ kind: 'yes', what: 'send', words: 'bare send alle sammen', all: true }); assert.strictEqual(x.press('send', to('Ben')), true); assert.strictEqual(x.press('send', to('Ida')), true); x.finish('Sendt.'); await x.idle();
  await x.service.call('set', { sends: 'auto' }); await x.job('answer Kim and Noor'); for (const n of ['Kim', 'Noor', 'Lena']) assert.strictEqual(x.press('send', to(n)), true, '"Auto" asks nothing'); x.finish('Sent.'); await x.idle();
});
test('words to a running job: a correction turns it round at once; a bare yes, a thank you and notes of the program do not, unless something was held for that yes', async () => {
  const x = desk(); await x.job('order two'); for (const [t, aside] of [['no wait, make that four', false], ['ok', true], ['thanks', true], ['the blue one', false]]) { await x.service.say(t); assert.strictEqual(x.asides.pop(), aside, t); } x.press('send', to('Lena')); await x.service.say('ok'); assert.strictEqual(x.asides.pop(), false, 'the answer to a question goes to the AI at once');
  await x.service.call('set', { sends: 'auto' }); assert.strictEqual(x.asides.pop(), true); x.finish('Done.'); await x.idle();
});
test('where "yes to all" was offered before the question, a bare yes is for this one only', () => {
  const { many } = require('../src/sending'); assert.ok(!many('The mail to Lena is open; 4 more mails follow, and you can answer “yes to all”. Shall I?')); assert.ok(!many('Lena’s is ready, or say “alle”. Soll ich?')); assert.ok(many('Three mails are ready. Shall I?')); assert.ok(many('Shall I send them?'));
});

test('adding to a draft: the AI is told that the words after “add” go into the text and send nothing, in both ways of sending, and a live engine as well', () => {
  const { RULES } = require('../src/claude-driver'); const live = require('../src/live-loop').instructions({});
  assert.match(TOLD.auto, /only adds to or changes a text that is open and unsent/); assert.match(TOLD.auto, /stays open and unsent until they say that it shall go out/); assert.match(TOLD.auto, /gets no second one after it on your own account/);
  for (const t of [RULES, live]) { assert.match(t, /add/); assert.match(t, /not sent yet/); } assert.match(RULES, /is no order to send/);
  for (const t of ["Add that I'll post the photos tomorrow.", 'I want to add something to the tweet', 'add: we will send the tickets on Friday', 'and say that I publish the rest next week', 'Füge hinzu, dass ich morgen die Fotos poste']) assert.ok(!lets(t) && !lets(t, { waits: true }), `${t}: no yes to sending`);
});

test('sending: a draft that was left open is told to the user in words for people, and a yes that the AI understood in any language lets it go', async () => {
  const { HELD_DRAFT, HELD_LINE } = require('../src/sending'); const x = desk({ settings: { sends: 'auto' } }); await x.job('draft a mail to Lena that we come on Friday'); const asksFirst = x.asks(); assert.strictEqual(asksFirst.given(), false, 'nobody has said yes');
  for (const h of [HELD_DRAFT, HELD_LINE]) { x.events.length = 0; x.ai({ kind: 'action', command: 'click Send', ok: false, why: `Step 5 of 5: Not done: ${h} Picture 6, 1024×768 pixels.` }); const told = x.events.filter((e) => ['action', 'step'].includes(e.kind) && e.ok === false).pop(); assert.deepStrictEqual([told.held, told.why], [true, 'left open, not sent']); }
  await x.service.say('yes, send it'); assert.strictEqual(asksFirst.given(), true); x.finish('The mail is sent.'); await x.idle();
});
