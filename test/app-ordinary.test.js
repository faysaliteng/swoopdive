'use strict';
/**
 * The simple commands work without an AI, at once. So an ordinary sentence that looks like one must not be taken by them: "make it a bit longer" opened an app named "es etwas länger". Every sentence here goes
 * through the real service, with a made-up AI and made-up hands: what is meant for the AI has to reach it with nothing done before, and every real command has to be done without it.
 */
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { createStore } = require('../app/lib/store'); const { createService } = require('../app/lib/service'); const services = require('../src/services'); const simple = require('../src/simple'); const quick = require('../app/lib/quick'); const aiSwitch = require('../app/lib/ai-switch'); const calls = require('../src/call-words');
const rest = (ms) => new Promise((r) => { setTimeout(r, ms); }); const cipher = { encrypt: (s) => Buffer.from(s).toString('hex'), decrypt: (s) => Buffer.from(s, 'hex').toString() };
const HERE = ['Safari', 'Google Chrome', 'Slack', 'Spotify', 'WhatsApp', 'Notes', 'Calculator', 'Calendar', 'System Settings', 'Mail', 'Raycast', 'Day One', 'Final Cut Pro', 'Keep It', 'One Switch', 'The Unarchiver', 'Microsoft Word', 'Things', 'Find My'];
const find = (n) => HERE.find((h) => h.toLowerCase() === String(n).toLowerCase().trim()) || '';
/** What came before: nothing, a text that the AI wrote, a talk about something found, or a picture of numbers. */
const BEFORE = { text: ['Write a letter to the landlord about the heating', 'Here it is: Dear Mr Hill, the heating has been cold since Monday. Kind regards'], talk: ['Find a train to Bern for tomorrow morning', 'There are three trains: 7:02, 8:02 and 9:32.'], chart: ['Make a chart of the sales by month', 'Here is the chart: twelve bars.'] };

let late = 0; const real = Date.now; test.before(() => { Date.now = () => real() + late; }); test.after(() => { Date.now = real; });
function desk() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ordinary-')); const x = { runs: [], did: [], asked: 0, store: createStore({ dir, cipher }) }; x.store.set({ agreed: true, historyDays: 0 }); let end = null; let on = null;
  const core = { services, baseOf: services.baseOf, sending: require('../src/sending'), secrets: require('../src/secrets'), memory: require('../src/memory'), gate: { isBrowser: () => false }, AGENTS: {}, createAgent: () => ({ native: {}, close: async () => {}, hold: async () => true }),
    createClaudeDriver: () => ({ installed: () => true, here: () => true, warm() {}, close() {}, busy: () => !!end, steer: () => ({ ok: true }), stop: () => { x.finish({ status: 'stopped', message: 'You stopped it.' }); return true; }, run: (o) => { x.runs.push(o); on = o.onEvent; on({ kind: 'started', task: o.task }); return new Promise((r) => { end = r; }); } }) };
  x.finish = (e = {}) => { const f = end; if (!f) return; end = null; const r = { actions: 2, ms: 900, status: 'done', message: 'Done.', ...e }; on({ kind: 'ended', ...r }); f(r); };
  const say = (text, bad) => ({ content: [{ type: 'text', text }], ...(bad ? { isError: true } : {}) });
  const tools = { createBadge: () => ({ hide() {} }), createSign: () => ({ hud: {} }), askWithDialog: async () => false, createSwoopDiveTools: () => ({ hold: async () => true, close: async () => {}, call: async (name, a) => { for (const s of a && a.steps ? a.steps : name === 'swoopdive_step' && a && a.action && a.action !== 'look' ? [a.action === 'open' ? { action: 'open', app: a.app } : a] : []) { if (s.action === 'open' && s.app !== 'browser' && !find(s.app)) return say(`Unable to find application named '${s.app}'`, true); x.did.push(s.action === 'open' ? `open ${s.app}` : s.action === 'key' ? `key ${s.combo}` : s.action === 'type' ? `type ${s.text}` : s.action === 'click' ? `click ${s.name}` : s.action); } return say('Done. Picture 1, 100×100 pixels.'); } }) };
  x.service = createService({ core, tools, store: x.store, cipher, dir, platform: 'darwin', browserMs: 5, installed: async (n) => !!find(n), onHere: find, emit() {}, thinks: () => ({ ask: async () => { x.asked++; return { text: '{}' }; } }), access: { list: () => [], open() {} }, entry: { command: 'c', args: [], env: {} }, claudeFile: path.join(dir, 'c.json') });
  x.until = async (f) => { for (let i = 0; i < 800 && !f(); i++) await rest(2); return f(); }; return x;
}
/** Who took this sentence: 'the AI', or what was done without it. */
async function took(state, text) {
  const x = desk(); const before = BEFORE[state]; if (before) { await x.service.say(before[0]); await x.until(() => x.runs.length); x.finish({ message: before[1] }); await x.until(() => !x.service.busy()); x.runs.length = 0; late += 60000; }
  x.did.length = 0; x.asked = 0; const r = await x.service.say(text); let out; if (r.did !== 'run') out = `${r.did}${r.error ? `: ${r.error}` : ''}`; else { await x.until(() => x.runs.length || !x.service.busy()); out = [...x.did, ...(x.runs.length ? ['the AI'] : [])].join(', '); }
  if (out === 'the AI' && x.asked) out = 'an AI was asked about a setting first'; if (x.runs.length) x.finish(); await x.until(() => !x.service.busy()); await x.service.close(); return out;
}
const lines = (t) => t.trim().split('\n').map((l) => l.split('|').map((s) => s.trim()));

test('ordinary sentences go to the AI, and nothing is done before', async () => {
  const wrong = []; for (const [state, all] of Object.entries({
    text: ['Mach es etwas länger.', 'Mach es kürzer.', 'Mach die Sätze kürzer.', 'Make it a bit longer.', 'Make it louder and prouder.', 'Make it bigger.', 'Redo it.', 'Open it with a question.', 'Open with the weather.', 'Close with a friendly line.', 'Start softly and build up.', 'Switch the two paragraphs.', 'Switch to past tense.', 'Switch to Italian.', 'Turn it up a notch.', 'Turn down the sarcasm.', 'Find a shorter title.', 'Find stronger verbs.', 'Type the whole thing again.', 'Just write it down.', 'Use a lively voice.', 'Use a haiku instead.', 'Öffne freundlicher.', 'Ändere die Sprache auf Spanisch.', 'Größer.', 'Cambia el idioma al inglés.', 'Abre más fuerte.', 'Ouvre plus fort.', 'Change la langue en anglais.', 'ভাষা ইংরেজি করো।'],
    talk: ['Cancel this, please.', 'How much longer?', 'Find earlier trains.', 'Open the second result.', 'Brich das ab.', 'Abre el segundo.', 'Ouvre la deuxième.'], chart: ['Make the bar smaller.'],
    '-': ['Open letters are powerful.', 'Open slow.', 'Open a can of beans.', 'Start running.', 'Start the washing machine.', 'Run home.', 'Run the numbers.', 'Launch the new campaign on Monday.', 'Type up my notes.', 'Type an apology to the whole team.', 'Google keeps crashing.', 'Google Maps is wrong about the street.', 'Find cheap flights.', 'Find nobody.', 'Press the dough into the pan.', 'Switch to winter tyres.', 'Ask me every 2 hours what I am working on.', 'Put the speaker on standby.', "I'll call you tonight.", 'Call customers and ask them to come on Friday.', 'Ring twice and say who you are.',
      'Mach die Tür auf.', 'Mach das Radio an.', 'Mach Feierabend.', 'Mach den Rechner an.', 'Starte gleich.', 'Öffne langsam.', 'Du heißt wirklich so?', 'Zurück zum Thema.', 'Abre la puerta.', 'Te llamas como mi hermano.', 'Teclea un poema corto.', 'Ouvre la porte.', "Tu t'appelles vraiment comme ça ?", 'Lance le dé.', 'জানালা খোলো।', 'افتح النافذة.', 'Remember that I need milk, and text Tom about it.'],
  })) for (const t of all) { const w = await took(state, t); if (w !== 'the AI') wrong.push(`${state}: ${t} → ${w}`); }
  // About its name it may ask the AI whether a new one is meant; it does not take the rest of the sentence for one.
  for (const t of ['Your name is hard to spell.', 'Your name is cute.', 'Ruf laut und sag deinen Namen.', 'তোমার নাম আমার ভালো লাগে।']) { const w = await took('-', t); if (!/^(?:the AI|an AI was asked about a setting first)$/.test(w)) wrong.push(`${t} → ${w}`); }
  assert.deepStrictEqual(wrong, []);
});

test('the real simple commands are done at once, without an AI', async () => {
  const wrong = []; for (const [want, text, state = '-'] of lines(`
    open Spotify | Open Spotify.
    open Keep It | Open Keep It.
    open One Switch | Run One Switch.
    open the unarchiver | open the unarchiver app
    open Google Chrome | Open Chrome.
    open Google Chrome | ক্রোম খোলো।
    open Microsoft Word | Start Word.
    open Spotify | Mach mal Spotify an.
    open Raycast | Mach Raycast auf.
    open Calendar | Mach den Kalender auf.
    open System Settings | Mach die Einstellungen auf.
    open Final Cut Pro | Final Cut Pro starten.
    open Day One | Start Day One.
    open Notes | Abre las notas.
    open WhatsApp | Lance WhatsApp.
    open Calendar | ক্যালেন্ডার খোলো।
    open Calendar | افتح التقويم.
    open Mail | Could you open Mail?
    open Spotify | Open Spotify. | text
    open Safari | Switch to Safari. | text
    key volumeup, key volumeup | Make it louder.
    key volumeup, key volumeup | Turn it up.
    key volumedown, key volumedown | Mach leiser.
    key mute | Mute the sound.
    key cmd+c | Copy that.
    key cmd+z | Undo.
    key cmd+z | Rückgängig.
    key cmd+t | Open a new tab.
    key cmd+w | Close the tab.
    scroll | Scroll down.
    click Next | Click Next.
    click Log out | Click the Log out button.
    type Dear Sir | Type Dear Sir.
    type das ist gut | Tippe das ist gut.
    nothing | Stop.
    nothing | Abbrechen.
    nothing | বন্ধ করো।
    setting | Speak German with me.
    setting | Stell deine Sprache auf Englisch. | text
    setting | Use a calm voice.
    setting | Make your bar smaller. | chart
    setting | I'll call you Kiri.
    setting | তোমার নাম কিরি।
    memory | Remember that I am allergic to nuts.
    everyday | What time is it?
    everyday | Can you hear me?`)) { const w = await took(state, text); if (w !== want) wrong.push(`${text} → ${w}, not ${want}`); }
  assert.deepStrictEqual(wrong, []);
});

test('the parts that say which is which', () => {
  for (const t of ['make it bigger', 'mach es kleiner', 'redo it']) assert.ok(quick.ofText(t), t); for (const t of ['louder', 'scroll down', 'open Notes']) assert.ok(!quick.ofText(t), t);
  assert.strictEqual(quick.parse('find Miller on this page', 'darwin', find)[1].text, 'Miller'); assert.strictEqual(quick.searches('find Miller on this page'), false); assert.strictEqual(quick.searches('find a better word'), true);
  assert.strictEqual(quick.parse('open Blorp', 'win32', find)[0].action, 'open', 'a name with a large letter is tried'); assert.strictEqual(quick.parse('open blorp', 'darwin', find), null, 'a word that is no app here is none'); assert.ok(quick.parse('open blorp', 'darwin'), 'where nobody knows what is installed, it is tried as before');
  assert.strictEqual(aiSwitch.understand('use a haiku instead'), null); assert.ok(aiSwitch.understand('use Haiku instead')); assert.ok(aiSwitch.understand('use the model Haiku'));
  const written = 'Your talk with the user before this:\nThe user: write a letter'; assert.strictEqual(simple.meant('größer', written), null); assert.ok(simple.meant('größer')); assert.ok(simple.meant('scroll down', written));
  for (const t of ['Call people and tell them the news', 'Ring bells and say a prayer', 'Call the function by its name and say what it does']) assert.strictEqual(calls.direct(t), null, t); for (const t of ['Call Anna and say I am late', 'Call mum and tell her I am home', 'Ruf Anna an und sag ihr, dass ich komme']) assert.ok(calls.direct(t), t);
});
