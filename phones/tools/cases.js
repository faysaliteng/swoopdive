'use strict';
/**
 * Writes phones/cases/cases.json: sentences with the right answer, taken out of the computer's own tests, and whole talks. Every engine (Node, Apple's JavaScriptCore, Android's web view) has to give the very same answer, sign by sign.
 *   node phones/tools/cases.js           writes it       node phones/tools/cases.js --check   ends with 1 when it is not what the tests and the rule file say
 * { answers: [text], cases: [{ ask, right, gives }], talks: [{ name, steps: [{ ask, gives }] }] }: `right` is what the computer's test allows ({ field of the answer: [values] }), `gives` the number of the answer.
 */
const fs = require('fs'); const path = require('path'); const vm = require('vm'); const root = path.join(__dirname, '../..'); const OUT = path.join(root, 'phones/cases/cases.json');
const test = (f) => fs.readFileSync(path.join(root, 'test', f), 'utf8'); const lines = (f) => test(`fixtures/${f}`).split('\n').filter(Boolean);

/** The list that is written in this test, behind these words; `n`: the how-manieth one from there. */
function list(text, behind, n = 0) {
  let at = text.indexOf(behind); if (at < 0) throw new Error(`“${behind}” does not stand in the test any more`); at += behind.length;
  for (let k = 0; ; k++) { const m = /(?:of|=) \[/.exec(text.slice(at)); if (!m) throw new Error(`no list ${n} behind “${behind}”`); const from = at + m.index + m[0].length - 1; const to = end(text, from); if (k === n) return vm.runInNewContext(`(${text.slice(from, to)})`, {}); at = to; }
}
function end(t, from) { let deep = 0; let q = ''; for (let i = from; i < t.length; i++) { const c = t[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; } else if (c === '\'' || c === '"' || c === '`') q = c; else if (c === '[') deep++; else if (c === ']' && !--deep) return i + 1; } throw new Error('a list without an end'); }

const GO = ['', 'goes']; const ASK = ['doubt']; const HELD = ['stays']; const IS = { go: GO, out: [...GO, ...ASK], keep: [...ASK, ...HELD], stays: HELD };
/** What a line of orders.txt says, as the answer that is wanted. */
const SAYS = { remind: 'text', call: 'who', open: 'app', route: 'to', search: 'for', timer: 'label' };
function wanted(line, phone) {
  if (line === '-') return { is: '' }; const m = /^(\w+)(?: (\d\S*|car|walk|bike|transit))?(?: every ([\d,]+))?(?: in (\d+))?( \?)?(?: = (.+?))?(?: : (\w\w))?$/.exec(line); if (!m) throw new Error(`orders.txt: ${line}`); const [, is, at, every, soon, guessed, says, lang] = m; const o = { is, lang: lang || phone };
  if (is === 'timer') { o.seconds = Number(at); o.label = says || ''; } else if (is === 'agenda') o.day = at; else { if (is === 'route') o.by = at || ''; else if (at) o.at = at; if (says) o[SAYS[is]] = says; } if (every) o.days = every.split(',').map(Number); if (soon) o.in = Number(soon); if (guessed) o.guessed = true; return o;
}

function gather() {
  const all = []; const words = (now, is, before) => all.push({ ask: { do: 'words', now: [].concat(now), ...(before ? { before } : {}) }, right: { is } });
  for (const l of lines('three-answers.txt')) { const i = l.indexOf('|'); words(l.slice(i + 1), IS[l.slice(0, i)]); }
  for (const l of lines('plain-orders.txt')) words(l, GO);
  // What a reader found, part by part (see test/swoopdive-doubt.test.js). `text`: the words of a message, behind an order to write one.
  for (const l of lines('draft-findings.txt')) { if (l.startsWith('#')) continue; const i = l.indexOf('|'); const k = l.slice(0, i); const s = l.slice(i + 1); if (k !== 'text') words(s, IS[k]); else for (const b of ['Write Ana a message. ', 'Write an email to Ben. ', 'Reply to Ben. ']) words(`${b}${s}.`, IS.out); }
  for (const l of lines('open-draft-orders.txt')) all.push({ ask: { do: 'words', now: [l] }, right: {}, open: true });
  const d = test('swoopdive-drafts.test.js'); for (const t of list(d, 'const KEPT')) words(t, IS.keep); for (const t of list(d, 'const WANTED')) words(t, [...GO, ...ASK]);
  for (const [said, kept] of list(d, 'what the user says later counts more')) words(said, kept ? HELD : [...GO, ...ASK]);
  const u = test('swoopdive-unsent.test.js'); const claims = (n, is) => list(u, 'is understood in the languages the orders are', n).forEach((say) => all.push({ ask: { do: 'claims', say }, right: { claims: [is] } })); claims(0, 'sent'); claims(1, ''); claims(2, ''); claims(3, 'sent');
  const waits = (n, is) => list(u, 'a text that the answer quotes is no part of its question', n).forEach((say) => all.push({ ask: { do: 'waits', say }, right: { waits: [is] } })); waits(0, 'send'); waits(1, 'ask');
  const s = test('app-sending.test.js'); const yes = (behind, n, to, is) => list(s, behind, n).forEach((w) => all.push({ ask: { do: 'yes', words: w, to }, right: { yes: [is] } }));
  const A = 'the yes is read from the words of the user'; yes(A, 0, 'send', true); yes(A, 1, 'send', false); const B = 'a yes to the question, or the order to buy it'; yes(B, 0, 'pay', true); yes(B, 1, 'pay', false); const C = '"do not send it" sends nothing in any of these languages'; yes(C, 0, 'send', false); yes(C, 1, 'pay', false); yes(C, 2, 'send', true);
  const button = (behind, n, is) => list(s, behind, n).forEach((label) => all.push({ ask: { do: 'button', label }, right: { goes: [is] } })); const D = 'buttons that let something go out are known'; button(D, 0, 'send'); button(D, 1, ''); const E = 'buttons that order or pay wait as well'; button(E, 0, 'pay'); button(E, 1, '');
  // What asks for buying and deleting, from the Android app's own test before.
  for (const [t, buys, wipes] of [['Buy two tickets for Friday', true, false], ['পিজ্জা অর্ডার করো', true, false], ['Tell Kim: buy milk', false, false], ['Tell Kim to buy milk', false, false], ['Put the files in order', false, false], ['Write a post about how to buy a house', false, false], ['Order a pizza and tell Kim that it comes at eight', true, false], ['Kauf zwei Karten', true, false], ['帮我买两张票', true, false],
    ['Delete the last photo', false, true], ['Tidy the photos', false, false], ['Tell Ben that he should delete the photo', false, false], ['Lösche die alten Fotos', false, true], ['删除这张照片', false, true], ['Write a post: delete your account', false, false]]) all.push({ ask: { do: 'words', now: [t] }, right: { buys: [buys], wipes: [wipes] } });
  // For the builds of the stores, see phones/tools/store.js.
  const own = (f) => fs.readFileSync(path.join(root, 'phones/cases', f), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')); for (const l of own('store.txt')) { const i = l.indexOf('|'); all.push({ ask: { do: 'never', words: l.slice(i + 1) }, right: { never: [l.slice(0, i)] } }); }
  for (const l of own('shop.txt')) { const [want, label, name, seen, host, pays] = l.split('|'); const [is, why] = want.split(' '); all.push({ ask: { do: 'shop', label, name, title: name, words: seen.split('; '), host, ...(pays ? { pays: true } : {}) }, right: { is: [is], why: [why] } }); }
  // Orders that need no AI: the whole answer stands in the list.
  for (const l of own('orders.txt')) { const [lang, s, want] = l.split('|'); const t = /^@(\S+) /.exec(s); all.push({ ask: { do: 'order', text: t ? s.slice(t[0].length) : s, now: t ? t[1] : '2027-01-01T15:10', lang }, right: {}, whole: wanted(want, lang) }); }
  for (const [text, want] of [['search for vape pods', { is: 'never', why: 'tobacco', lang: 'en' }], ['directions to a shop that sells cigarettes', { is: 'never', why: 'tobacco', lang: 'en' }], ['search for a rain jacket', { is: 'search', for: 'a rain jacket', lang: 'en' }], ['remind me to buy cigarettes', { is: 'remind', text: 'buy cigarettes', lang: 'en' }]]) all.push({ ask: { do: 'order', text, now: '2027-01-01T15:10', lang: 'en', store: true }, right: {}, whole: want });
  const before = (now, was, is) => words(now, is, was); before('make it shorter', ['Draft a post about the lake', 'add a line on the boat'], HELD); before('make it louder', ['Draft a post about the lake', 'Play some music'], GO); before('now send it', ['Draft a post about the lake'], GO); before('What is the weather?', ['Draft a post about the lake'], GO);
  return all;
}

/** Whole jobs, as the hands tell of them. After what the computer's tests do with unsent.js. The looks come one after the other. */
const TEXT = 'The ferry leaves at nine on Sunday.'; const field = { label: 'Post text', many: true }; const view = (fields, o = {}) => ({ at: 'page', fields, buttons: ['Post'], ...o }); const begin = (order, o = {}) => ({ do: 'begin', order, ...o });
const wrote = { do: 'wrote', text: TEXT, at: 'page', field }; const pressed = { do: 'pressed', label: 'Post', at: 'page' }; const may = { do: 'may', texts: [TEXT] }; const ends = (say, v, o = {}) => ({ do: 'ends', say, view: v, ...o }); const POSTED = 'It is posted.'; const OPEN = 'The post is written and not posted yet.';
const MAIL = { do: 'may', texts: [{ label: 'To', text: 'Kim' }, { label: 'Subject', text: 'Hello' }, { label: 'Message', text: 'I come at nine.' }], where: 'mail.example' };
const NEWS = 'The boat leaves at nine on Sunday'; const SENT = 'The message is sent.'; const NEWLY = { ...wrote, text: NEWS, field: { label: 'Message' }, beside: true };
const TALKS = [
  ['a plain order goes out at once', [[begin('Write a post about the ferry')], [wrote], [may, { is: '' }], [pressed], [ends(POSTED, view([])), {}]]],
  ['"posted" without a press goes back to the AI once, and then the person hears the truth', [[begin('Write a post about the ferry')], [wrote], [ends(POSTED, view([TEXT])), 'tell'], [ends(POSTED, view([TEXT])), { status: 'failed' }]]],
  ['it was pressed, and the text goes only after a moment', [[begin('Write a post about the ferry')], [wrote], [pressed], [ends(POSTED, view([TEXT])), {}, [view([TEXT]), view([])]]]],
  ['it was pressed, and the text stays', [[begin('Write a post about the ferry')], [wrote], [pressed], [ends(POSTED, view([TEXT])), 'tell', [view([TEXT]), view([TEXT]), view([TEXT]), view([TEXT])]]]],
  ['a draft is held, and nothing said of it is put right', [[begin('Draft a post about the ferry')], [wrote], [may, { is: 'stays' }], [ends(OPEN, view([TEXT])), {}]]],
  ['a draft, and then their word to post it', [[begin('Draft a post about the ferry')], [wrote], [may, { is: 'stays' }], [{ ...may, said: ['ok, post it now'] }, { is: 'goes' }]]],
  ['a word that could hold it back is asked about once', [[begin('Write a post about the ferry, check the time in it before you post it')], [wrote], [may, { is: 'doubt' }], [may, { is: '' }]]],
  ['they want to see it first, and "OK" alone lets nothing go; the next yes does', [[begin('Write a post about the ferry, but let me see it first')], [wrote], [may, { is: 'stays' }], [{ do: 'left', answer: OPEN, view: view([TEXT]) }, 'left'], [begin('OK', { left: true, answer: OPEN }), { yes: false }], [may, { is: 'nod' }], [{ do: 'left', answer: 'It is still open. Shall I post it now?', view: view([TEXT]) }, 'left'], [begin('Yes', { left: true, answer: 'It is still open. Shall I post it now?' }), { yes: true }], [may, { is: 'goes' }]]],
  ['what is added to a draft leaves it one', [[begin('Draft a post about the ferry')], [wrote], [{ do: 'left', answer: OPEN, view: view([TEXT]) }, 'left'], [begin('Add that the coffee was good', { left: true, answer: OPEN }), { yes: false }], [may, { is: 'change' }], [{ ...wrote, text: `${TEXT} The coffee was good.` }], [{ ...may, texts: [`${TEXT} The coffee was good.`] }, { is: 'stays' }]]],
  ['a name in a form is no text for people', [[begin('Fill in the form, my name is Anna Berg')], [{ do: 'wrote', text: 'Anna Berg', at: 'page', field: { label: 'Full name' } }], [ends('The form is filled in.', view(['Anna Berg'], { buttons: ['Submit'] })), {}]]],
  ['what others sent is told as it is', [[begin('What did Ana send me?')], [{ do: 'did' }], [ends('Ana sent a photo of the lake.', view([])), {}]]],
  ['their word to post it, a job later, means the text that is open', [[begin('Draft a post about the ferry')], [wrote], [{ do: 'left', answer: OPEN, view: view([TEXT]) }, 'left'], [begin('Post it', { left: true, answer: OPEN }), { yes: true }], [may, { is: 'goes' }]]],
  ['"Reply" opens a place to write in, and with the draft beside it it sends', [[begin('Draft an answer to Ana')], [{ ...may, texts: [], label: 'Reply', sends: false }, { is: '' }], [{ do: 'pressed', label: 'Reply', at: 'page' }], [{ ...wrote, field: { label: 'Your reply' } }], [{ ...may, label: 'Reply', sends: false }, { is: 'stays' }], [{ ...may, label: 'Cancel', sends: false }, { is: '' }]]],
  ['a short word in a chat is a text', [[begin('Write Ana “hi”, but do not send it yet')], [{ do: 'wrote', text: 'hi', at: 'chat', app: 'WhatsApp com.whatsapp', field: { label: 'Message' } }], [{ ...may, texts: ['hi'] }, { is: 'stays' }]]],
  ['a word to search for is none', [[begin('Search for boats and tell me what is sent there')], [{ do: 'wrote', text: 'boats on the lake in May', at: 'page', field: { label: 'Search' } }], [{ do: 'pressed', at: 'page' }], [ends('Three boats were sent there in May.', view(['boats on the lake in May'])), {}]]],
  ['in a store build a plain order is asked about, and only a yes lets it go, once', [[begin('Write Kim a message that I come at nine', { store: true })], [{ ...wrote, text: 'I come at nine.', field: { label: 'Message', many: true } }], [MAIL, { is: 'ask', to: 'Kim', text: 'Hello\nI come at nine.', where: 'mail.example' }], [MAIL, { is: 'ask' }], [{ do: 'agreed', words: '' }, { yes: false }], [MAIL, { is: 'ask' }], [{ do: 'agreed', words: 'wait, not yet' }, { yes: false }], [MAIL, { is: 'ask' }], [{ do: 'agreed', words: 'yes, send it' }, { yes: true }], [MAIL, { is: 'goes' }], [MAIL, { is: 'ask' }]]],
  ['in a store build a yes counts for nobody else and for no other text', [[begin('Write Kim a message that I come at nine', { store: true })], [{ ...wrote, text: 'I come at nine.', field: { label: 'Message', many: true } }], [MAIL, { is: 'ask' }], [{ do: 'agreed', button: true }, { yes: true }], [{ ...MAIL, texts: [{ label: 'To', text: 'Ben' }, ...MAIL.texts.slice(1)] }, { is: 'ask', to: 'Ben' }], [{ do: 'agreed', button: true }, { yes: true }], [{ ...MAIL, texts: [...MAIL.texts.slice(0, 2), { label: 'Message', text: 'I come at ten.' }] }, { is: 'ask' }]]],
  ['in a store build a yes before the question is none, and neither is an order to send', [[begin('Write Kim that I come at nine and send it', { store: true })], [{ do: 'agreed', button: true }, { yes: false }], [{ ...wrote, text: 'I come at nine.' }], [MAIL, { is: 'ask' }]]],
  ['in a store build Enter and a button without words are asked about beside the text, and not before it', [[begin('Answer Ana in the chat', { store: true })], [{ ...may, texts: [], label: '', sends: false }, { is: '' }], [{ ...wrote, text: 'See you at nine then', field: { label: 'Aa' } }], [{ do: 'may', texts: ['See you at nine then'], label: '', sends: false, to: 'Ana', where: 'chat.example' }, { is: 'ask', to: 'Ana', text: 'See you at nine then' }], [{ do: 'may', texts: ['See you at nine then'], label: 'Emoji', sends: false }, { is: '' }]]],
  ['in a store build a draft stays one', [[begin('Draft a post about the ferry', { store: true })], [wrote], [may, { is: 'stays' }]]],
  ['in a store build a doubt goes to the AI first and then to the person', [[begin('Write a post about the ferry, check the time in it before you post it', { store: true })], [wrote], [may, { is: 'doubt' }], [may, { is: 'ask', text: TEXT, to: '' }]]],
  ['of the job before only its order is known: what is added to a draft leaves it one', [[begin('Add that I come at six', { before: ['Write a draft to Kim that says hello'] })], [may, { is: 'stays' }], [{ ...may, said: ['Now send it'] }, { is: 'goes' }], [begin('Tell Kim hello', { before: ['Write a draft to Kim that says hello'] })], [may, { is: '' }]]],
  ['a button that sends stood beside the text: what one sees later without it does not make the text a note', [[begin(`Tell Kim: ${NEWS}`)], [NEWLY], [ends(SENT, view([], { buttons: [], piece: true })), 'tell'], [ends(SENT, view([], { buttons: [], piece: true })), { status: 'failed' }]]],
  ['the keyboard lies over the button that sends', [[begin(`Tell Kim: ${NEWS}`)], [NEWLY], [ends(SENT, view([NEWS], { buttons: [] })), 'tell'], [ends(SENT, view([NEWS], { buttons: [] })), { status: 'failed' }]]],
  ['the same words in a note beside which nothing sends', [[begin(`Write it down: ${NEWS}`)], [{ ...NEWLY, beside: false }], [ends(SENT, view([NEWS], { buttons: ['Bold'] })), {}]]],
  ['a text left open, and the next job sees another piece of the page', [[begin(`Tell Kim: ${NEWS}`)], [NEWLY], [{ do: 'left', answer: 'It is written and not sent yet.', view: view([NEWS], { buttons: ['Send'] }) }, 'left'], [begin('what is the total?', { left: true, answer: 'It is written and not sent yet.' })], [{ do: 'did' }], [{ do: 'left', answer: '24 euros', view: view([], { buttons: ['Order'], piece: true }) }, 'left'], [begin('send it', { left: true, answer: '24 euros' })], [ends(SENT, view([], { buttons: [], piece: true })), 'tell']]],
  ['before a job has begun nothing may go out', [[{ do: 'may', texts: [TEXT] }, 'error']], true],
];

function engine() { const c = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(root, 'phones/rules.js'), 'utf8'), c, { filename: 'rules.js' }); return (q) => { c.q = typeof q === 'string' ? q : JSON.stringify(q); return vm.runInContext('swoopRules(q)', c); }; } // what is promised in it is settled when the call is over, as in the phones' engines
const pause = () => new Promise((r) => setImmediate(r));

async function build() {
  const answers = []; const known = new Map(); const number = (a) => { if (!known.has(a)) { known.set(a, answers.length); answers.push(a); } return known.get(a); }; const wrong = [];
  let ask = engine(); const cases = []; const had = new Set();
  const row = (x) => JSON.stringify(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)));
  for (const { ask: q, right, open, whole } of gather()) {
    const key = JSON.stringify(q); if (had.has(key)) continue; had.add(key); const a = ask(q); const o = JSON.parse(a); if (whole && row(o) !== row(whole)) wrong.push(`${key}: ${a}, and the list wants ${JSON.stringify(whole)}`);
    for (const [k, v] of Object.entries(right)) if (!v.includes(o[k])) wrong.push(`${key}: ${k} is ${JSON.stringify(o[k])}, and the computer's test wants ${JSON.stringify(v)}`); if (open && o.is === 'goes' && !o.bare) wrong.push(`${key}: lets an open draft go`); cases.push({ ask: q, right, gives: number(a) });
  }
  const talks = [];
  for (const [name, steps] of TALKS) {
    ask = engine(); const out = []; let left = null; const say = async (q) => { const a = ask(q); out.push({ ask: q, gives: number(a) }); await pause(); return JSON.parse(a); };
    for (const [q0, want, looks = []] of steps) {
      const q = q0.left === true ? { ...q0, left } : q0; let a = await say(q); const more = [...looks]; for (let i = 0; (a.later || a.look) && i < 20; i++) a = await say(a.look ? { do: 'more', view: more.shift() || null } : { do: 'more' }); if (a.left) left = a.left;
      const fits = want === undefined ? !a.error && !a.tell : typeof want === 'string' ? !!a[want] : Object.keys(want).length ? Object.entries(want).every(([k, v]) => a[k] === v) : !Object.keys(a).some((k) => k !== 'yes'); if (!fits) wrong.push(`${name}: ${q.do} gives ${JSON.stringify(a)}`);
    }
    talks.push({ name, steps: out });
  }
  if (wrong.length) throw new Error(`${wrong.length} wrong:\n${wrong.slice(0, 30).join('\n')}`);
  return { text: `{"answers":[\n${answers.map((a) => JSON.stringify(a)).join(',\n')}\n],"cases":[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n],"talks":[\n${talks.map((t) => JSON.stringify(t)).join(',\n')}\n]}\n`, n: [cases.length, talks.length, answers.length] };
}
if (require.main === module) build().then(({ text, n }) => { if (!process.argv.includes('--check')) { fs.writeFileSync(OUT, text); console.log(`${n[0]} cases, ${n[1]} talks, ${n[2]} different answers`); } else if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('phones/cases/cases.json: older than the tests of the computer or the rule file. Run node phones/tools/cases.js'); process.exit(1); } }, (e) => { console.error(e.message); process.exit(1); });
module.exports = { build, engine };
