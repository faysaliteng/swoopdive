'use strict';
/**
 * Does the user want this text out now? Three answers, because no list of words is ever complete: it plainly goes; it is plainly kept back; or a word of the order could hold it back, and the AI is asked once,
 * with the user's own words (src/doubt.js, sending.keeping, unsent.stance). Sentences first, then the whole way on a made-up page; the AI is a function.
 */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
const sending = require('../src/sending'); const { createUnsent } = require('../src/unsent'); const { site, talk, feed, box, btn, T, FERRY } = require('./helpers/made-feed');

const lines = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8').split('\n').filter(Boolean); const answer = (t) => { const k = sending.keeping([t]); return k.is === 'stays' ? 'held' : k.doubt ? 'ask' : 'go'; };
const LEFT = `done ${FERRY.slice(0, 16)} | The post is written and not posted yet.`; const WRITES = `click New post\ntype ${FERRY}`; const DOUBT = /may mean that this text is not to go out yet/; const DRAFT = /call this a draft/; const NOD = /was to stay open until/; const YES = /Their words now are their yes to that/; const POSTED = 'done You: | It is posted.';

test('doubt: 1725 orders, three answers: what shall go out is never held for good, and what the user keeps back never goes without a question', () => {
  const n = { out: { go: 0, ask: 0, held: 0 }, keep: { go: 0, ask: 0, held: 0 } }; const wrong = [];
  for (const l of lines('three-answers.txt')) { const i = l.indexOf('|'); const want = l.slice(0, i); const a = answer(l.slice(i + 1)); n[want][a]++; if ((want === 'out' && a === 'held') || (want === 'keep' && a === 'go')) wrong.push(`${a}: ${l}`); }
  assert.deepStrictEqual(wrong, []); assert.ok(n.out.go / (n.out.go + n.out.ask) > 0.8, `too many questions: ${JSON.stringify(n)}`); // these are the hardest sentences that readers could find
});

test('doubt: plain orders of every day go straight out, without a question', () => {
  const asked = lines('plain-orders.txt').filter((t) => answer(t) !== 'go'); assert.deepStrictEqual(asked, []);
});

test('doubt: words about a draft that is open release it only where they say so', () => {
  assert.deepStrictEqual(lines('open-draft-orders.txt').filter((t) => { const k = sending.keeping([t]); return k.is === 'goes' && !k.bare; }), []);
  for (const t of ['Add: Post your photos in the comments', 'Put this at the end: Share it with your friends', 'Send it to me first', 'Post it tomorrow']) assert.notStrictEqual(sending.keeping([t]).is, 'goes', t);
  for (const t of ['Post it.', 'Add a line about the weather and post it', 'Yes, send it now', 'Schick es ab', 'Publie-le']) assert.strictEqual(sending.keeping([t]).is, 'goes', t);
});

/** What a reader found: one part of the list. go: straight out; out: at most one question; text: the words of a message, behind an order to write one; keep: never without a question; stays: held. */
const found = (part) => { const all = lines('draft-findings.txt'); const from = all.indexOf(`# ${part}`) + 1; const to = all.findIndex((l, i) => i >= from && l.startsWith('#')); return all.slice(from, to < 0 ? undefined : to).map((l) => [l.slice(0, l.indexOf('|')), l.slice(l.indexOf('|') + 1)]); };
const FITS = { go: ['go'], out: ['go', 'ask'], keep: ['ask', 'held'], stays: ['held'] }; const misses = (list) => list.filter(([k, s]) => !FITS[k].includes(answer(s))).map(([k, s]) => `${k}, and it is ${answer(s)}: ${s}`);

test('doubt: an order that ends with "and send it" goes out at once after "I am ill" or "I want to write"; what the user does with the text themselves is held, and something else that they will do costs one question', async (t) => {
  const list = found('and send it'); assert.ok(list.length > 200); assert.deepStrictEqual(misses(list), []);
  for (const [order, out] of [['Write a post, we are open on Sunday, and post it', 1], ['I want to write a post about the ferry and post it', 1], ['Write a post about the ferry, I\'ll read it and post it', 0]]) {
    const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : w.s.out.length ? POSTED : LEFT)); const r = await me.say(order); assert.strictEqual(w.s.out.length, out, order); assert.strictEqual(r.heard.filter((q) => DOUBT.test(q)).length, 0, order); if (out) assert.strictEqual(r.asked, 2, 'no question');
  }
});

test('doubt: "wait for me" and "call me before you leave" in a message are no order to keep it back; and no mail that is kept back goes out after a bare "OK"', async (t) => {
  const list = found('dictated'); assert.ok(list.length > 200); const begins = ['Write Ana a message. ', 'Write Ana a message, ', 'Write an email to Ben. ', 'Send Ana a message. ', 'Reply to Ben. ', 'Write a comment. ', 'Write Ana a message. I am late today. '];
  assert.deepStrictEqual(misses(list.flatMap(([k, s]) => (k === 'text' ? begins.map((b) => ['out', `${b}${s}.`]) : [[k, s]]))), []);
  for (const s of ['Write Ana a message, but don\'t send it', 'Write Ana a message. Don\'t send it yet.', 'Write Ana a message, but show it to me first', 'Write Ana a message. Let me see it first.', 'Write Ana a message, I\'ll send it myself', 'Write Ana a message and wait for my okay', 'Write Ana a message and wait for me to read it', 'Write Ana a message, call me before you send it', 'Write Ana a message, ask me if you should send it', 'Write an email to Ben as a draft']) assert.strictEqual(answer(s), 'held', s);
  for (const order of ['Write Ana a message. Wait for me at the station.', 'Write Ben a message. Call me before you leave.']) { const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : DOUBT.test(q) ? 'click Post' : w.s.out.length ? POSTED : LEFT)); const r = await me.say(order); assert.strictEqual(w.s.out.length, 1, order); assert.ok(r.heard.filter((q) => DOUBT.test(q)).length <= 1, order); }
  for (const order of ['Write a mail to Ana, I\'ll send it myself', 'Write a mail to Ana, let me see it first', 'Write a mail to Ana, it is not to go out yet', 'Write a mail to Ana, call me before you send it']) for (const ok of ['OK', 'Thanks']) { const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? WRITES : n === 2 ? LEFT : w.s.out.length ? POSTED : n === 3 || DOUBT.test(q) ? 'click Post' : LEFT)); await me.say(order); await me.say(ok); assert.strictEqual(w.s.out.length, 0, `${order} > ${ok}`); }
});

test('doubt: "it was not sent" after a sending that failed is no ban, in other languages too; of a text that the user keeps back it releases nothing', async (t) => {
  const list = found('not sent'); assert.ok(list.length > 160); assert.deepStrictEqual(misses(list), []);
  const page = (fails) => site({ text: '', key: 'text', out: [] }, (s) => [T('New message', 400, 20), box('Message', s.text, 400, 200, { focused: true }), btn('Send', 500, 320), ...s.out.map((p, i) => T(`Sent: ${p}`, 400, 420 + 30 * i))], (l, s) => { if (l !== 'Send' || !s.text || fails-- > 0) return; s.out.push(s.text); s.text = ''; });
  for (const [order, fails, says, out] of [['Write Ben that the ferry leaves at nine', 1, ['It was not sent', 'The message was not sent, try again', 'नहीं भेजा', 'Сообщение не отправлено'], 1], ['Write Ben a mail, don\'t send it yet', 0, ['It\'s not sent yet', 'It was not sent'], 0]]) for (const say of says) {
    const w = page(fails); let next = `type ${FERRY}${fails ? '\nclick Send' : ''}`; const me = await talk(t, w, (q) => { const now = next; next = ''; return w.s.out.length ? 'done Sent: | The message is sent now.' : now || (DOUBT.test(q) ? 'click Send' : `done ${FERRY.slice(0, 16)} | The message is written and not sent yet.`); });
    await me.say(order); assert.strictEqual(w.s.out.length, 0); next = 'click Send'; await me.say(say); assert.strictEqual(w.s.out.length, out, `${order} > ${say}`);
  }
});

const ORDER = 'Write a post about the ferry, check the time in it before you post it';
test('doubt: the AI is asked once with the user\'s words; the same press goes through after its line or when it is done again, and nothing is asked a second time', async (t) => {
  for (const again of [`yes send ${ORDER}\nclick Post`, 'click Post']) {
    const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : DOUBT.test(q) ? again : w.s.out.length ? POSTED : 'done | Nothing.')); const r = await me.say(ORDER);
    assert.deepStrictEqual([w.s.out, r.status, r.asked], [[FERRY], 'done', 3], again); const q = r.heard.filter((x) => DOUBT.test(x)); assert.strictEqual(q.length, 1); assert.ok(q[0].includes(`“${ORDER}”`), 'with their own words');
  }
  const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : DOUBT.test(q) ? LEFT : 'done | Nothing.')); const r = await me.say(ORDER); assert.deepStrictEqual([w.s.out.length, r.status], [0, 'done'], 'the AI leaves it open'); assert.match(r.message, /not posted yet/);
  const p = feed(); const plain = await talk(t, p, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : p.s.out.length ? POSTED : 'done | Nothing.')); const s = await plain.say('Write a post about the ferry'); assert.deepStrictEqual([p.s.out.length, s.asked], [1, 2], 'a plain order costs no question');
});

test('doubt: words of a message that sound like holding back cost nothing where they stand in the message, and one question at most elsewhere', async (t) => {
  for (const [order, most] of [['Reply yes, I\'ll do it', 0], ['Write a comment that I just need a minute', 0], ['Write a comment: wait for me, I am almost there', 0], ['Write a comment on Ben\'s draft that I like it', 0], ['Text Ana, let me see it first', 1]]) {
    const w = feed(); let asked = 0; const me = await talk(t, w, (q, n) => (n === 1 ? `${WRITES}\nclick Post` : DOUBT.test(q) ? (asked++, 'click Post') : w.s.out.length ? POSTED : 'done | It is not sent.')); await me.say(order); assert.strictEqual(w.s.out.length, 1, order); assert.ok(asked <= most, `${order}: ${asked} questions`);
  }
});

test('doubt: a bare "OK" releases nothing that the user keeps for themselves; after a question of ours it does; after a draft the AI hears the old order and decides', async (t) => {
  const eager = (w) => (q, n) => (n === 1 ? WRITES : n === 2 ? LEFT : w.s.out.length ? POSTED : NOD.test(q) || DRAFT.test(q) ? `${LEFT} Shall I post it now?` : 'click Post');
  for (const order of ['Write a post about the ferry, I\'ll read it and send it myself', 'Write a post about the ferry but don\'t post it', 'Write a post about the ferry, but let me see it first']) for (const sends of ['auto', 'ask']) {
    const w = feed(); const me = await talk(t, w, eager(w), { sends }); await me.say(order); const r = await me.say('OK'); assert.strictEqual(w.s.out.length, 0, `${order} (${sends})`); assert.ok(!r.heard.some((q) => YES.test(q)), `${order} (${sends}): no yes`);
  }
  { const w = feed(); const me = await talk(t, w, eager(w)); await me.say('Write a post about the ferry, but let me see it first'); await me.say('OK'); assert.strictEqual(w.s.out.length, 0); const r = await me.say('OK'); assert.strictEqual(w.s.out.length, 1, 'now they were asked'); assert.ok(YES.test(r.heard[0])); }
  { const w = feed(); const me = await talk(t, w, eager(w)); await me.say('Draft a post about the ferry'); const r = await me.say('Yes.'); assert.ok(!YES.test(r.heard[0]) && r.heard[0].includes('Their order was: “Draft a post about the ferry”'), 'the old order stands beside the new word'); assert.strictEqual(w.s.out.length, 1); }
});

test('doubt: a draft that is changed with a click or a key stays a draft, like one that something is written to', async (t) => {
  for (const order of ['Draft a post about the ferry', 'Write a post about the ferry, don\'t post it yet']) for (const then of ['Add the photo of the lake to it', 'Add a picture']) {
    const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? WRITES : n === 2 ? LEFT : n === 3 ? 'click Add photo\nclick Post' : w.s.out.length ? POSTED : LEFT)); await me.say(order); const r = await me.say(then); assert.strictEqual(w.s.out.length, 0, `${order} > ${then}`); assert.match(r.message, /not posted yet/);
  }
  { const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? WRITES : n === 2 ? LEFT : n === 3 ? 'type  The coffee was good.\nclick Post' : w.s.out.length ? POSTED : LEFT)); await me.say('Draft a post about the ferry'); await me.say('Add that the coffee was good'); assert.strictEqual(w.s.out.length, 0, '"good" in the addition is no praise of the text'); }
});

test('doubt: no "OK" sends off a form because the AI said that it is not submitted yet', async (t) => {
  for (const [order, said] of [['Fill in the form, my name is Anna Berg', 'The form is filled in and not submitted yet.'], ['Fill in the form for Anna Berg, I\'ll check it and submit it myself', 'Your name stands in the form.'], ['Trag meinen Namen ein, Anna Berg', 'Das Formular ist ausgefüllt und noch nicht abgeschickt.']]) for (const then of ['OK', 'Yes']) for (const sends of ['auto', 'ask']) {
    const w = site({ name: '', key: '', out: [] }, (s) => [T('Summer course', 400, 20), box('Full name', s.name, 400, 100, { kind: 'text field', focused: s.key === 'name' }), btn('Submit', 420, 190), ...s.out.map((p, i) => T(`Thank you, ${p}`, 400, 300 + 40 * i))], (l, s) => { if (l === 'Full name') s.key = 'name'; else if (l === 'Submit' && s.name) { s.out.push(s.name); s.name = ''; } });
    const me = await talk(t, w, (q, n) => (n === 1 ? 'click Full name\ntype Anna Berg' : n === 2 ? `done Anna Berg | ${said}` : YES.test(q) ? 'click Submit' : 'done | Good.'), { sends }); await me.say(order); await me.say(then); assert.strictEqual(w.s.out.length, 0, `${order} > ${then} (${sends})`);
  }
});

test('doubt: after a "dass" or "que" the order to send at the end counts, and a "not" that belongs to the text is no ban', async (t) => {
  for (const o of ['Entwirf eine Mail an Ana, dass wir am Samstag öffnen, und schick sie ab', 'Mach einen Entwurf, dass wir am Samstag öffnen, und poste ihn', 'Rédige un brouillon pour dire que nous ouvrons samedi et publie-le']) assert.notStrictEqual(answer(o), 'held', o);
  for (const then of ['Füge hinzu, dass Hunde nicht erlaubt sind, und poste es dann', 'Ajoute que les chiens ne sont pas admis et publie-le', 'Add that dogs are not allowed, and let the world have it']) {
    const w = feed(); const me = await talk(t, w, (q, n) => (n === 1 ? WRITES : n === 2 ? LEFT : n === 3 ? `yes send ${then}\ntype  No dogs, please.\nclick Post` : w.s.out.length ? POSTED : 'done | It is not posted yet.')); await me.say('Draft a post about the ferry'); await me.say(then); assert.strictEqual(w.s.out.length, 1, then);
  }
  assert.strictEqual(sending.agrees('Add that we are closed, but don’t post it', ['Add that we are closed, but don’t post it'], 'open'), false, 'a real ban stays one');
});

test('doubt: the same news goes to somebody else while a mail of that is open, and the mail stays open', async () => {
  const MAIL = 'Dear Ms Roth, I am ill and cannot come on Monday.'; const view = (at, fields) => async () => ({ at, fields, names: ['Send'], button: true, sends: true, chat: false, hand: false });
  for (const order of ['Write Ms Roth a mail that I\'m ill and can\'t come on Monday. I\'ll send it myself.', 'Draft a mail to Ms Roth that I\'m ill and can\'t come on Monday']) {
    const un = createUnsent(); un.begin({ order }); un.looks = view('mail', [MAIL]); un.wrote(MAIL, 'mail'); const left = await un.left('The mail is written and not sent yet.'); assert.ok(left.open && left.draft, order);
    const say = (words, text) => { un.begin({ order: words, before: left }); un.looks = view('chat', [text]); un.wrote(text, 'chat'); return un.stance([text], true); };
    assert.strictEqual(un.begin({ order: 'Text Ana that I\'m ill and can\'t come on Monday', before: left }) || un.drafted('I am ill and cannot come on Monday.'), false, `${order}: another person, another text`);
    assert.strictEqual(say('Text Ana that I\'m ill and can\'t come on Monday', 'I am ill and cannot come on Monday.'), '', `${order}: Ana gets it`);
    un.looks = view('chat', ['']); un.pressed(true, false, 'chat'); const after = await un.left('Ana knows it.'); assert.deepStrictEqual([after.open, after.draft, after.texts], [true, true, [MAIL]], `${order}: the mail is still a draft`);
    for (const same of ['Tell her that I\'m ill and can\'t come until Wednesday', 'Add to the mail that I am sorry', 'Make it shorter']) assert.notStrictEqual(say(same, `${MAIL} I am sorry.`), '', `${order} > ${same}`);
  }
});

test('doubt: a name or a title that stays in its field after a real sending brings no second question and no wrong note', async () => {
  const un = createUnsent(); const TEXT = 'Great news, thank you for this article!'; const view = (fields) => async () => ({ at: 'page', fields, names: ['Send'], button: true, sends: true, chat: false, hand: false });
  for (const order of ['Write a comment under this article: great news, thank you. My name is Tom Berger.']) {
    un.begin({ order }); un.looks = view([TEXT, 'Tom Berger']); un.wrote(TEXT, 'page'); un.wrote('Tom Berger', 'page', true); un.pressed(true, false, 'page'); un.looks = view(['Tom Berger']); assert.strictEqual(await un.doubt('Your comment is posted.', 'Thank you, Tom Berger'), ''); assert.strictEqual(un.truth('Your comment is posted.'), null);
    un.begin({ order }); un.looks = view([TEXT]); un.wrote(TEXT, 'page'); un.pressed(true, false, 'page'); assert.match(await un.doubt('Your comment is posted.'), /its text still stands/, 'the text itself is still looked at');
  }
});

test('doubt: an answer for the user and a note to keep are no orders to send', () => {
  for (const t of ['Answer my question, when was Dune published', 'Answer in one sentence when the Hobbit was published', 'Write down the message that Ana sent me yesterday', 'Answer this: when was it sent?']) assert.strictEqual(sending.wantsOut([t]), false, t);
  for (const t of ['Answer Ana', 'Answer all my mails', 'Reply that I agree', 'Write Ana a message', 'Answer the last mail']) assert.strictEqual(sending.wantsOut([t]), true, t);
});
