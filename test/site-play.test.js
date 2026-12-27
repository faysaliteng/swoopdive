'use strict';
/** The model of the bar on the website, and its downloads: what a visitor writes while it works counts and gets an answer, and the size of a file comes from the release. */
const test = require('node:test'); const assert = require('node:assert'); const { page } = require('./helpers/page');

/** The model with one order begun: `see` what stands there, `say` something into the bar. */
async function model(order, { auto = false } = {}) {
  const p = page(); const stage = p.add('stage'); p.run('play.js'); const one = (c) => stage.querySelector(`.${c}`); const box = one('box'); const field = stage.querySelector('input'); const row = one('row'); const pick = one('orders').querySelectorAll('button')[order];
  const seen = (e) => { for (let x = e; x; x = x.parentNode) if (x.hidden) return false; return !!e; };
  const m = { p, one, box, field, desk: one('desk'), pass: p.pass, say: (t) => { field.value = t; row.fire('submit'); }, text: () => (one('write') ? one('write').textContent : ''), told: () => box.children.filter((e) => e !== row && seen(e)).map((e) => e.textContent).join(' | '), asks: () => seen(one('answer')), works: () => box.classList.contains('works'), sent: () => !!one('sent'), rows: () => one('rows').textContent, button: (c) => one(c).click() };
  if (auto) m.button('sends'); pick.click(); await p.pass(20000, () => m.works()); assert.ok(m.works(), 'it began'); return m;
}

test('a correction while it writes counts at once, stands there, and what was right already stays', async () => {
  const m = await model(0); assert.ok(await m.pass(20000, () => /come on Fr/.test(m.text()))); m.say('no, on Saturday please');
  assert.match(m.told(), /no, on Saturday please.*on Saturday/); assert.equal(m.field.value, ''); const parts = new Set(); assert.ok(await m.pass(20000, () => { parts.add(m.text()); return m.asks(); }));
  assert.match(m.text(), /^Hi Lena,\n\nwe come on Saturday\. See you then!/); assert.ok([...parts].every((t) => t.startsWith('Hi Lena')), 'it did not begin from nothing'); assert.match(m.told(), /It says Saturday now/); assert.match(m.told(), /no, on Saturday please/, 'the answer still stands there'); assert.ok(!m.sent());
  m.say('Yes, send it'); await m.pass(20000); assert.match(m.told(), /is sent/);
});

test('a correction before the letter is open does not stop the work', async () => {
  const m = await model(3); m.say('lieber am Sonntag, und herzlicher'); assert.ok(await m.pass(30000, m.asks), 'it goes on to its question'); assert.match(m.text(), /^Liebe Lena,[^]*Wir kommen am Sonntag/); assert.match(m.told(), /Sonntag darin/);
});

test('numbers and hours are understood in the language of the order, and in English', async () => {
  const tea = await model(2); tea.say('না, তিনটা প্যাকেট'); assert.ok(await tea.pass(30000, tea.asks)); assert.match(tea.rows(), /3 packets₹540.*₹580/); assert.match(tea.told(), /৩ প্যাকেট.*₹৫৮০/);
  tea.say('six packets please'); assert.ok(!tea.asks(), 'this is a change and no yes'); assert.ok(await tea.pass(30000, tea.asks)); assert.match(tea.rows(), /6 packets/); assert.ok(!tea.sent());
  const chat = await model(1); await chat.pass(2000); chat.say('छह बजे'); assert.ok(await chat.pass(30000, chat.asks)); assert.match(chat.text(), /रविवार को छह बजे/); chat.say('on Saturday'); assert.ok(await chat.pass(30000, chat.asks)); assert.match(chat.text(), /शनिवार को छह बजे/);
});

test('“wait” holds it until “go on”, “stop” ends it, and both are answered', async () => {
  for (const [order, wait, go, stop] of [[0, 'Wait!', 'go on', 'Stop'], [1, 'रुको', 'जारी रखो', 'बंद करो'], [2, 'একটু দাঁড়াও', 'চালিয়ে যাও', 'থামো'], [3, 'Warte mal', 'weiter', 'Stopp!']]) {
    const m = await model(order); await m.pass(1500); m.say(wait); assert.match(m.told(), /It waits/, wait); assert.equal(m.one('rest').textContent, 'Go on'); const was = m.p.body.textContent; await m.pass(30000); assert.equal(m.p.body.textContent, was, `${wait}: nothing moves meanwhile`);
    m.say(go); assert.match(m.told(), /It goes on/, go); await m.pass(900); m.say(stop); assert.match(m.told(), /^Stopped\. Nothing was (sent|bought)\.$/, stop); await m.pass(30000); assert.ok(!m.sent() && !m.asks());
  }
  const m = await model(0); await m.pass(1500); m.say('wait'); m.say('on Monday'); assert.equal(m.one('rest').textContent, 'Pause'); assert.ok(await m.pass(30000, m.asks), 'a change goes on by itself'); assert.match(m.text(), /Monday/); m.say('no'); assert.match(m.told(), /Nothing was sent/);
});

test('a word that it does not know is answered too, and the work goes on; a yes comes only at the question', async () => {
  const m = await model(0); m.say('Yes, send it'); assert.match(m.told(), /It asks you when it is ready/); m.say('sing me a song'); assert.match(m.told(), /sing me a song.*knows only.*on Saturday/); assert.ok(await m.pass(30000, m.asks)); assert.ok(!m.sent()); assert.match(m.text(), /Friday/);
  m.say('simpler, and take your time'); assert.ok(m.asks() && !m.sent(), 'words that only begin like a yes in another language'); m.button('yes'); await m.pass(30000); assert.ok(m.sent());
});

test('with Auto a correction in the last three seconds still counts, and after the click it says that it is too late', async () => {
  const m = await model(2, { auto: true }); assert.ok(await m.pass(30000, () => /pays in 2 s/.test(m.told()))); m.say('3 packets'); assert.ok(await m.pass(30000, () => /pays in 3 s/.test(m.told()))); assert.match(m.rows(), /3 packets/); assert.ok(!m.sent());
  assert.ok(await m.pass(30000, m.sent)); m.say('stop'); assert.match(m.told(), /Too late/); await m.pass(5000); assert.match(m.told(), /কেনা হয়ে গেছে/);
});

test('whoever writes when the question comes keeps the keyboard and the words', async () => {
  const m = await model(0); m.field.focus(); m.field.value = 'on Sun'; assert.ok(await m.pass(30000, m.asks)); assert.equal(m.p.w.document.activeElement, m.field); assert.equal(m.field.value, 'on Sun');
});

test('the visitor’s mouse stops nothing: the other pointer says so and works on', async () => {
  const m = await model(0); await m.pass(300); const was = m.one('hand').style.transform; m.p.w.fire('pointermove', { pointerType: 'mouse' }); assert.ok(m.desk.classList.contains('both')); assert.match(m.one('tag').textContent, /mouse/);
  for (let i = 0; i < 40; i++) { m.p.w.fire('pointermove', { pointerType: 'mouse' }); await m.pass(100); } assert.notEqual(m.one('hand').style.transform, undefined); assert.ok(m.text().length > 5, `it wrote meanwhile (${was})`); await m.pass(2000); assert.ok(!m.desk.classList.contains('both'), 'gone again when the mouse rests');
});

/** The downloads as they stand on the page, and a release of GitHub. */
async function downloads({ ua, sizes, chip }) {
  const p = page(); const get = p.add('get', 'a'); get.textContent = 'Download'; const list = p.add('list', 'ul'); const names = ['mac-arm64.dmg', 'mac-x64.dmg', 'linux-amd64.deb', 'linux-arm64.deb'];
  for (const n of names) { const li = new p.El('li'); const a = new p.El('a'); a.dataset.file = n; a.href = `https://github.com/faysaliteng/swoopdive/releases/download/v1.0.0/SwoopDive-1.0.0-${n}`; a.append(new p.El('b'), new p.El('span')); li.append(a); list.append(li); }
  { const li = new p.El('li'); const a = new p.El('a'); a.dataset.file = 'store'; a.dataset.own = 'store'; a.href = 'https://apps.microsoft.com/detail/9PF7ZT6XZHSL'; a.append(new p.El('b'), new p.El('span')); li.append(a); list.append(li); }
  Object.assign(p.w.navigator, { userAgent: ua, ...(chip ? { userAgentData: { getHighEntropyValues: async () => ({ architecture: chip }) } } : {}) });
  p.w.fetch = async () => ({ ok: !!sizes, json: async () => ({ tag_name: 'v9.8.7', assets: names.map((n, i) => ({ name: `SwoopDive-9.8.7-${n}`, size: sizes[i], browser_download_url: `https://github.com/faysaliteng/swoopdive/releases/download/v9.8.7/SwoopDive-9.8.7-${n}` })) }) });
  p.run('page.js'); await p.pass(1000); return { get, size: (n) => { const a = list.querySelectorAll('a').find((x) => x.dataset.file === n); const s = a.querySelector('.size'); return s ? s.textContent : ''; }, count: () => list.querySelectorAll('.size').length };
}

test('beside each download stands how large it is, as the release says it', async () => {
  const sizes = [131_400_000, 137_600_000, 104_200_000, 101_900_000]; const win = await downloads({ ua: 'Windows NT 10.0', sizes });
  assert.deepEqual(['mac-arm64.dmg', 'store', 'mac-x64.dmg', 'linux-amd64.deb', 'linux-arm64.deb'].map(win.size), ['131 MB', '', '138 MB', '104 MB', '102 MB']); assert.equal(win.get.textContent, 'Get it from the Microsoft Store'); assert.equal(win.get.href, 'https://apps.microsoft.com/detail/9PF7ZT6XZHSL'); assert.equal(win.count(), 4);
  assert.match((await downloads({ ua: 'Macintosh; Intel Mac OS X', chip: 'arm', sizes })).get.textContent, /^Download for Mac\s*131 MB$/); assert.equal((await downloads({ ua: 'Macintosh; Intel Mac OS X', sizes })).get.textContent, 'Download for Mac', 'which Mac it is nobody knows');
  const none = await downloads({ ua: 'Windows NT 10.0' }); assert.equal(none.count(), 0, 'without an answer no size, and never a made-up one'); assert.equal(none.get.textContent, 'Get it from the Microsoft Store');
});

test('no size of a download is written into the page by hand', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'site', 'index.html'), 'utf8'); assert.ok(!/\d\s*[MG]B/.test(html.split('id="download"')[1].split('</ul>')[0]));
});
