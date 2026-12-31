'use strict';
require('./helpers/seal');
/** Sessions: "new session", "forget this session", one particular session, and the whole history, typed or spoken, in the languages of the app. */
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const sessions = require('../app/lib/sessions'); const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const { createRawLog } = require('../app/lib/raw-log');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-')); const rest = (ms = 0) => new Promise((r) => setTimeout(r, ms)); const HOUR = 3600000; const DAY = 24 * HOUR;
const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };

/** The app without windows; the AI is made up. `past`: jobs that stand in the history already, [hours ago, task, answer]. */
function desk({ dir = temp(), past = [], settings = {} } = {}) {
  const x = { dir, runs: [], events: [], steers: [] }; let end = null; let on = null; x.store = createStore({ dir, cipher }); x.store.set({ historyDays: 0, ...settings });
  for (const [ago, task, message] of past) x.store.past({ at: Date.now() - ago * HOUR, ms: 60000, task, app: '', status: 'done', message, by: 'claude' });
  const core = { secrets: require('../src/secrets'), memory: require('../src/memory'), sending: require('../src/sending'), gate: { isBrowser: () => false }, createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true }),
    createClaudeDriver: (o1) => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: (t) => { x.steers.push(t); return { ok: true }; }, stop: () => { x.finish({ status: 'stopped', message: 'You stopped it.' }); return true; },
      run: (o) => { o1.tools(); x.runs.push({ ...o, hint: o.before() }); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } }) };
  x.finish = (e) => { const f = end; end = null; const r = { actions: 2, ms: 900, status: 'done', message: 'Done.', ...e }; on({ kind: 'ended', ...r }); f(r); };
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: () => ({ hold: async () => true, call: async () => ({ content: [{ type: 'text', text: 'Done. Picture 1, 100×100 pixels.' }] }), close: async () => {} }) };
  x.service = createService({ core, tools, store: x.store, cipher, dir, platform: 'darwin', browserMs: 20, installed: async () => true, emit: (e) => x.events.push(e), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') });
  x.idle = async () => { for (let i = 0; i < 400 && x.service.busy(); i++) await rest(3); assert.ok(!x.service.busy()); };
  x.job = async (t, message = 'Done.') => { const n = x.runs.length; const r = await x.service.say(t); assert.ok(r.ok, r.error); for (let i = 0; i < 500 && x.runs.length === n; i++) await rest(2); assert.ok(x.runs.length > n, `no job for “${t}”: ${JSON.stringify(r)}`); x.finish({ message }); await x.idle(); return x.runs[n]; };
  x.tasks = () => x.store.jobs().past.map((j) => j.task); return x;
}

test('words: a new session, this one, the last one, a day, a subject and all of them, in the eight languages', () => {
  const is = (t, want) => { const g = sessions.asked(t); assert.ok(g, `not understood: ${t}`); assert.strictEqual(g.op === 'new' ? 'new' : `${g.which}${g.sure ? '' : '?'}${g.words ? `:${g.words}` : ''}${g.many ? '+' : ''}`, want, t); };
  for (const t of ['New session', 'new session please', 'Start a new session.', 'create new session', 'please open a new conversation', 'Neue Sitzung', 'Starte bitte eine neue Sitzung', 'Nouvelle session', 'Commence une nouvelle conversation', 'Nueva sesión', 'Empieza una nueva sesión', 'Nova sessão', 'Nuova sessione', 'नया सेशन शुरू करो', 'নতুন সেশন শুরু করো']) is(t, 'new');
  for (const t of ['Forget this session', 'delete this session', 'Delete this session from the history', 'can you forget this conversation', 'Vergiss diese Sitzung', 'Lösche diese Unterhaltung', 'Oublie cette session', 'Olvida esta sesión', 'Apague esta sessão', 'Dimentica questa sessione', 'यह सेशन भूल जाओ', 'এই সেশন ভুলে যাও']) is(t, 'this');
  for (const t of ['forget the last session', 'Delete the previous session', 'Lösche die letzte Sitzung', 'Oublie la dernière session', 'Borra la última sesión', 'apague a sessão anterior', "cancella l'ultima sessione", 'पिछला सेशन डिलीट करो', 'আগের সেশন মুছে ফেলো']) is(t, 'last');
  is("forget yesterday's session", 'yesterday'); is('forget all sessions from yesterday', 'yesterday+'); is('Vergiss die Sitzungen von gestern', 'yesterday+'); is('oublie les sessions d’hier', 'yesterday+'); is('delete all sessions from today', 'today?+'); is('কালকের সেশন ভুলে যাও', 'yesterday');
  is('forget the session about the invoices', 'about:invoices'); is('delete the session with Anna from the history', 'about:anna'); is('delete the session with Anna', 'about?:anna'); is('Lösche die Sitzung über die Rechnungen aus dem Verlauf', 'about:rechnungen'); is('olvida la sesión sobre las facturas', 'about:facturas'); is('बिल वाला सेशन भूल जाओ', 'about:बिल'); is('বিল নিয়ে সেশন ভুলে যাও', 'about:বিল');
  is('delete all sessions', 'all'); is('clear your history', 'all'); is('Clear the history', 'all?'); is('Lösche den Verlauf', 'all?'); is('सारे सेशन हटाओ', 'all');
});

test('words: the other languages that it speaks', () => {
  const all = { nl: ['Nieuwe sessie', 'Vergeet deze sessie', 'Verwijder de laatste sessie', 'Verwijder alle sessies', 'Wis de geschiedenis', 'Vergeet de sessie over de facturen'], pl: ['Nowa sesja', 'Zapomnij tę sesję', 'Usuń ostatnią sesję', 'Usuń wszystkie sesje', 'Wyczyść historię', 'Zapomnij sesję o fakturach'], ru: ['Новая сессия', 'Забудь эту сессию', 'Удали последнюю сессию', 'Удали все сессии', 'Очисти историю', 'Забудь сессию про счета'], uk: ['Нова сесія', 'Забудь цю сесію', 'Видали останню сесію', 'Видали всі сесії', 'Очисти історію', 'Забудь сесію про рахунки'],
    tr: ['Yeni oturum başlat', 'Bu oturumu unut', 'Son oturumu sil', 'Tüm oturumları sil', 'Geçmişi temizle', 'Faturalar hakkındaki oturumu unut'], ar: ['جلسة جديدة', 'انسَ هذه الجلسة', 'احذف الجلسة السابقة', 'احذف كل الجلسات', 'امسح السجل', 'انس الجلسة عن الفواتير'], zh: ['新会话', '忘记这个会话', '删除上一个会话', '删除所有会话', '清除历史记录', '忘记关于发票的会话'], ja: ['新しいセッション', 'このセッションを忘れて', '前のセッションを削除して', 'すべてのセッションを削除して', '履歴を消去して', '請求書についてのセッションを忘れて'], ko: ['새 세션', '이 세션을 잊어줘', '지난 세션을 삭제해 줘', '모든 세션을 삭제해 줘', '기록을 지워 줘', '청구서에 대한 세션을 잊어줘'],
    sv: ['Ny session', 'Glöm den här sessionen', 'Ta bort senaste sessionen', 'Ta bort alla sessioner', 'Rensa historiken', 'Glöm sessionen om fakturorna'], da: ['Ny session', 'Glem denne session', 'Slet den sidste session', 'Slet alle sessioner', 'Ryd historikken', 'Glem sessionen om fakturaerne'], fi: ['Uusi istunto', 'Unohda tämä istunto', 'Poista edellinen istunto', 'Poista kaikki istunnot', 'Tyhjennä historia', 'Unohda istunto aiheesta laskut'], cs: ['Nová relace', 'Zapomeň tuto relaci', 'Smaž poslední relaci', 'Smaž všechny relace', 'Vymaž historii', 'Zapomeň relaci o fakturách'], sk: ['Nová relácia', 'Zabudni túto reláciu', 'Zmaž poslednú reláciu', 'Zmaž všetky relácie', 'Vymaž históriu', 'Zabudni reláciu o faktúrach'],
    sl: ['Nova seja', 'Pozabi to sejo', 'Izbriši zadnjo sejo', 'Izbriši vse seje', 'Izbriši zgodovino', 'Pozabi sejo o računih'], hr: ['Nova sesija', 'Zaboravi ovu sesiju', 'Izbriši zadnju sesiju', 'Izbriši sve sesije', 'Izbriši povijest', 'Zaboravi sesiju o računima'], bg: ['Нова сесия', 'Забрави тази сесия', 'Изтрий последната сесия', 'Изтрий всички сесии', 'Изчисти историята', 'Забрави сесията за фактурите'], el: ['Νέα συνεδρία', 'Ξέχασε αυτή τη συνεδρία', 'Διάγραψε την τελευταία συνεδρία', 'Διάγραψε όλες τις συνεδρίες', 'Καθάρισε το ιστορικό', 'Ξέχασε τη συνεδρία για τα τιμολόγια'], ro: ['Sesiune nouă', 'Uită această sesiune', 'Șterge ultima sesiune', 'Șterge toate sesiunile', 'Șterge istoricul', 'Uită sesiunea despre facturi'],
    hu: ['Új munkamenet', 'Felejtsd el ezt a munkamenetet', 'Töröld az utolsó munkamenetet', 'Töröld az összes munkamenetet', 'Töröld az előzményeket', 'Felejtsd el a számlákról szóló munkamenetet'], id: ['Sesi baru', 'Lupakan sesi ini', 'Hapus sesi terakhir', 'Hapus semua sesi', 'Hapus riwayat', 'Lupakan sesi tentang faktur'], vi: ['Phiên mới', 'Quên phiên này', 'Xóa phiên trước', 'Xóa tất cả các phiên', 'Xóa lịch sử', 'Quên phiên về hóa đơn'], et: ['Uus seanss', 'Unusta see seanss', 'Kustuta viimane seanss', 'Kustuta kõik seansid', 'Kustuta ajalugu', 'Unusta seanss teemal arved'], lt: ['Nauja sesija', 'Pamiršk šią sesiją', 'Ištrink paskutinę sesiją', 'Ištrink visas sesijas', 'Išvalyk istoriją', 'Pamiršk sesiją apie sąskaitas'], lv: ['Jauna sesija', 'Aizmirsti šo sesiju', 'Izdzēs pēdējo sesiju', 'Izdzēs visas sesijas', 'Notīri vēsturi', 'Aizmirsti sesiju par rēķiniem'] };
  const bad = []; for (const [l, six] of Object.entries(all)) six.forEach((t, i) => { const g = sessions.asked(t); const got = !g ? 'nothing' : g.op === 'new' ? 'new' : `${g.which}${g.sure ? '' : '?'}`; if (got !== ['new', 'this', 'last', 'all', 'all?', 'about'][i]) bad.push(`${l} “${t}”: ${got}`); }); assert.deepStrictEqual(bad, []);
});

test('words: what belongs to other programs, or is no such wish, stays a job', () => {
  for (const t of ['start a new chat with Anna', 'open a new session in Claude', 'delete my browser history', 'clear the history in Safari', 'delete the yoga session', 'forget that my name is Kim', 'forget it', 'delete everything', 'open the history', 'what did we do in the last session', 'start a new session in Zoom and invite Kim', 'forget the recording session file on my desktop', 'new', 'session', 'summarise this session', 'delete the photo of the session', 'join the session', 'Öffne eine neue Sitzung in Teams', 'log out of all sessions']) assert.strictEqual(sessions.asked(t), null, t);
});

test('a new session: the next job knows nothing of the one before, also after a new start of the app; the history keeps both', async () => {
  const x = desk(); await x.job('open the mail from Kim about the invoice', 'It is open.'); assert.match((await x.job('answer that I pay on Friday')).context, /the mail from Kim/);
  const r = await x.service.say('New session'); assert.deepStrictEqual([r.ok, r.did], [true, 'session']); assert.match(r.why, /stays in the history/); assert.strictEqual(x.runs.length, 2, 'no AI is asked');
  const c = await x.job('write to Kim about the invoice'); assert.doesNotMatch(String(c.context || ''), /It is open|pay on Friday/); assert.strictEqual(x.tasks().length, 3);
  assert.deepStrictEqual(x.service.call ? (await x.service.call('state')).jobs.sessions.map((g) => g.ats.length) : [1, 2], [1, 2]);
  await x.service.say('Start a new session'); const y = desk({ dir: x.dir }); assert.doesNotMatch(String((await y.job('open Notes for me and write a list')).context || ''), /Kim/, 'the app was closed in between'); assert.strictEqual(y.tasks().length, 4);
});

test('forget this session: its jobs leave the history and the talk, the ones before it stay', async () => {
  const x = desk({ past: [[30, 'book the train to Bern', 'Booked.']] }); await x.job('find a present for Mia', 'A blue kite.'); await x.job('and one for Leo', 'A book.'); assert.strictEqual(x.tasks().length, 3);
  const r = await x.service.say('Forget this session'); assert.ok(r.ok); assert.match(r.why, /Forgotten: .*2 jobs.*A new session begins/s); assert.deepStrictEqual(x.tasks(), ['book the train to Bern']);
  assert.doesNotMatch(String((await x.job('write a card for Mia')).context || ''), /kite/); assert.doesNotMatch(fs.readFileSync(path.join(x.dir, 'jobs.bin'), 'utf8'), new RegExp(Buffer.from('blue kite').toString('hex')));
  const y = desk(); assert.match((await y.service.say('forget this session')).why, /nothing in this session yet/);
});

test('one particular session: by its subject, by the day, the last one; several that fit are named and none is touched', async () => {
  const past = [[80, 'open the invoices of March', 'Three are open.'], [79.9, 'send them to Kim', 'Sent.'], [55, 'play some jazz', 'It plays.'], [28, 'rename the holiday photos', 'Done.'], [2, 'pay the invoice of the plumber', 'It is filled in.']].map(([h, a, b]) => [h, a, b]);
  const x = desk({ past }); const r = await x.service.say('forget the session about the jazz'); assert.match(r.why, /^Forgotten: the session of .* with 1 job\.$/); assert.ok(!x.tasks().includes('play some jazz')); assert.strictEqual(x.tasks().length, 4);
  const two = await x.service.say('forget the session about the invoices'); assert.match(two.why, /I have 2 sessions about “invoices”/); assert.match(two.why, /pay the invoice of the plumber/); assert.match(two.why, /open the invoices of March/); assert.strictEqual(x.tasks().length, 4);
  assert.match((await x.service.say('forget the session about the invoices of March')).why, /Forgotten: .*2 jobs/); assert.deepStrictEqual(x.tasks(), ['pay the invoice of the plumber', 'rename the holiday photos'], 'the whole session went, also the job that did not name it');
  await x.service.say('forget the last session'); assert.deepStrictEqual(x.tasks(), ['pay the invoice of the plumber'], 'the one before the open one'); assert.match((await x.service.say('forget the session about the dentist')).why, /no session about “dentist”/); assert.strictEqual(x.runs.length, 0);
});

test('what could mean another program is asked first, and a yes counts only right after it; with nothing like it in the history it is a job', async () => {
  const x = desk({ past: [[30, 'write to Anna', 'Sent.'], [1, 'open Mail', 'Open.']] }); const q = await x.service.say('delete the session with Anna'); assert.match(q.why, /Do you mean .*“write to Anna”.*Say yes, and I delete it/); assert.strictEqual(x.tasks().length, 2);
  assert.match((await x.service.say('yes')).why, /out of my history/); assert.deepStrictEqual(x.tasks(), ['open Mail']);
  await x.service.say('clear the history'); await x.service.say('stop'); const later = x.service.say('yes'); await Promise.race([later, rest(60)]); assert.ok(x.tasks().includes('open Mail'), 'something else was said in between'); if (x.runs.length) { x.finish({}); await x.idle(); } await later;
  await x.service.say('clear the history'); assert.match((await x.service.say('yes, do it')).why, /history is empty/); assert.deepStrictEqual(x.tasks(), []);
  const y = desk(); assert.strictEqual((await y.job('delete the session with Anna')).task, 'delete the session with Anna'); const z = desk(); assert.strictEqual((await z.job('clear the history')).task, 'clear the history', 'its own is empty: a browser is meant');
});

test('while a job runs it says so and touches nothing; without a history "forget this session" clears the talk', async () => {
  const x = desk({ past: [[30, 'write to Anna', 'Sent.']] }); await x.service.say('sort the pictures by their year'); for (let i = 0; i < 300 && !x.runs.length; i++) await rest(2); const r = await x.service.say('forget all sessions'); assert.match(r.why, /still working/); assert.deepStrictEqual(x.steers, []); assert.strictEqual(x.tasks().length, 1); assert.ok(x.service.busy()); x.finish({}); await x.idle();
  const y = desk({ settings: { history: false } }); await y.job('find a present for Mia', 'A blue kite.'); assert.match((await y.service.say('forget this session')).why, /Forgotten/); assert.doesNotMatch(String((await y.job('write a card')).context || ''), /kite/);
});

test('the buttons of the page: a new session, and one session deleted; the marks of old versions are told by the time between the jobs', async () => {
  const x = desk({ past: [[60, 'a', '1'], [59, 'b', '2'], [40, 'c', '3'], [1, 'd', '4']] }); const raw = JSON.parse(cipher.decrypt(fs.readFileSync(path.join(x.dir, 'jobs.bin'), 'utf8'))); for (const j of raw.past) delete j.s; fs.writeFileSync(path.join(x.dir, 'jobs.bin'), cipher.encrypt(JSON.stringify(raw)));
  const y = desk({ dir: x.dir }); const gs = () => y.service.call('state').then((s) => s.jobs.sessions); assert.deepStrictEqual((await gs()).map((g) => [g.ats.length, !!g.open]), [[1, true], [1, false], [2, false]]);
  assert.deepStrictEqual(await y.service.call('session', { action: 'drop', s: (await gs())[2].s }), { ok: true }); assert.deepStrictEqual(y.tasks(), ['d', 'c']); assert.strictEqual((await y.service.call('session', { action: 'drop', s: 1 })).ok, false);
  assert.deepStrictEqual(await y.service.call('session', { action: 'new' }), { ok: true }); assert.deepStrictEqual((await gs()).map((g) => !!g.open), [false, false]); await y.job('and now something else entirely'); assert.deepStrictEqual((await gs()).map((g) => g.ats.length), [1, 1, 1]);
});

test('the log forgets it, too: every line of those jobs, and what was heard just before them; the others stay', async () => {
  const dir = path.join(temp(), 'log'); const t0 = Date.now() - 2 * DAY; const make = () => createRawLog({ dir, cipher, days: () => 30 }); const l = make(); if (l.begin) await l.begin({ version: '1' });
  const line = (kind, text, when, job) => l.log(kind, { text }, { when, job }); line('voice', 'heard the kite', t0 - 4000, 0); line('order', 'find the kite', t0, t0); line('step', 'opened the kite', t0 + 5000, t0); line('order', 'open the jazz', t0 + HOUR, t0 + HOUR); await l.flush();
  assert.deepStrictEqual(await l.drop([{ at: t0, to: t0 + 60000 }]), { ok: true }); await l.close(); const all = fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((s) => { try { return cipher.decrypt(s); } catch (_) { return s; } }).join('\n')).join('\n'); assert.doesNotMatch(all, /kite/); assert.match(all, /jazz/);
});
