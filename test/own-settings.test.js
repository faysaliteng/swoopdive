'use strict';
/** The user changes SwoopDive's own settings by saying so. No AI is asked here: what it would answer is written down. */
require('./helpers/seal'); const test = require('node:test'); const assert = require('node:assert'); const { understand, suspects, readAnswer, createOwnSettings, ALL } = require('../app/lib/own-settings');
test('own settings: the language it listens for, the one it speaks, and both', () => {
  for (const [t, want] of [['set listening language to Bengali now.', { hear: 'bn' }], ['Set the listening language to Hindi', { hear: 'hi' }], ['I speak Bengali', { hear: 'bn' }], ['listen to any language', { hear: '' }], ['speak Bengali with me', { say: 'bn' }], ['talk to me in Hindi from now on', { say: 'hi' }], ['set your language to German', { hear: 'de', say: 'de' }], ['switch to Bengali', { hear: 'bn', say: 'bn' }],
    ['বাংলায় কথা বলো', { say: 'bn' }], ['শোনার ভাষা বাংলা করো।', { hear: 'bn' }], ['তোমার ভাষা বাংলা করে দাও', { hear: 'bn', say: 'bn' }], ['banglay kotha bolo', { say: 'bn' }], ['हिंदी में बात करो', { say: 'hi' }], ['Sprich Deutsch mit mir', { say: 'de' }], ['Stell die Sprache auf Bengalisch', { hear: 'bn', say: 'bn' }]]) assert.deepStrictEqual(understand(t), want, t);
});
test('own settings: what is a job stays a job', () => {
  for (const t of ['write a letter in Bengali', 'translate this to Bengali', 'answer the mail in Bengali', 'open the settings of Chrome', 'open settings', 'I will call you back', 'switch to Safari', 'talk to Mia', 'work faster', 'use the dark mode', 'make the window smaller', 'set the language of the document to Bengali', 'change the keyboard language to Bengali', 'listen to music', 'stop', 'mute', 'open facebook', 'search for a new mouse']) { assert.strictEqual(understand(t), null, t); }
  for (const t of ['open facebook', 'write an email to Ben', 'play some music', 'search for a new mouse', 'change the voice of the video', 'amake facebook khule dao']) assert.strictEqual(suspects(t, 'alex'), false, t);
});
test('own settings: name, voice, mouse, look, and asking before sending', () => {
  assert.deepStrictEqual(understand('Your name is Kiri'), { name: 'Kiri' }); assert.deepStrictEqual(understand('I will call you Alex.'), { name: 'Alex' }); const s = { talkSpeed: 1, pointer: 'normal', barSize: 65, barSeen: 100, talks: 'off', talkVoice: 'F5' };
  assert.deepStrictEqual(understand('talk a bit slower', s).set, { talkSpeed: 0.9 }); assert.deepStrictEqual(understand('make your bar smaller', s).set, { barSize: 60 }, 'never smaller than it may be'); assert.strictEqual(understand('use a male voice', s).set.talks, 'always'); assert.deepStrictEqual(understand('be quiet', s).set, { talks: 'off' }); assert.deepStrictEqual(understand('move the mouse faster', s).set, { pointer: 'quick' }); assert.deepStrictEqual(understand('always ask me before sending anything', s).set, { sends: 'ask' }); assert.strictEqual(understand('open your settings', s).page, 'look');
});
test('own settings: whether it asks before each step is changed by a sentence, and back', () => {
  const s = { approvals: 'task', sends: 'auto' }; for (const x of ['ask me before every step', 'Always ask me before each step.', 'please ask me for permission before every action', 'ask me for every click']) assert.deepStrictEqual(understand(x, s).set, { approvals: 'ask' }, x);
  for (const x of ['work without asking', 'stop asking me', 'don\'t ask me before every step', 'go on without asking me first']) assert.deepStrictEqual(understand(x, { ...s, approvals: 'ask' }).set, { approvals: 'task', sends: 'auto' }, x);
  for (const x of ['switch to auto mode', 'switch back to auto mode', 'go back to auto']) { assert.deepStrictEqual(understand(x, s).set, { sends: 'auto' }, x); assert.deepStrictEqual(understand(x, { ...s, approvals: 'ask' }).set, { approvals: 'task', sends: 'auto' }, x); }
  assert.deepStrictEqual(understand('ask me before you send anything', s).set, { sends: 'ask' }); for (const x of ['ask Anna before every meeting', 'ask me tomorrow', 'ask in the group before every step of the plan', 'stop asking Anna']) assert.strictEqual(understand(x, s), null, x);
  assert.deepStrictEqual(readAnswer('{"set":{"approvals":"ask"},"say":"ok"}').set, { approvals: 'ask' });
});
test('own settings: an answer of the AI counts only with a setting and a value that exist', () => {
  assert.deepStrictEqual(readAnswer('{"set": {"barSize": 130}, "say": "Larger."}'), { set: { barSize: 130 }, why: 'Larger.' }); assert.deepStrictEqual(readAnswer('{"set": {"barSize": 900}}').set, { barSize: 140 }); for (const t of ['', 'no', '{}', '{"set": {}}', '{"set": {"captcha": true}}', '{"set": {"services": []}}', '{"set": {"sends": "never"}}', '{"set": {"callName": "<b>"}}', '{"set": {"constructor": 1}}']) assert.strictEqual(readAnswer(t), null, t); assert.ok(!('captcha' in ALL));
});
test('own settings: a language that has to be fetched first is said; the AI gets the sentence of the user and nothing else', async () => {
  let now = { callName: 'Alex', talks: 'off', voiceLanguage: '', answerLanguage: '' }; const heard = []; const asked = []; const s = createOwnSettings({ settings: () => now, set: async (p) => { now = { ...now, ...p }; return { ok: true }; }, hears: async (l, least) => { heard.push([l, least]); return { ok: true, why: 'It is being downloaded.' }; }, think: () => ({ ask: async (t, p) => { asked.push([t, p.rules]); return { text: '{"set":{"theme":"forest"},"say":"Green now."}' }; } }) });
  const r = await s.said('set listening language to Bengali'); assert.deepStrictEqual(heard, [['bn', false]]); assert.match(r.why, /Bengali.*downloaded/); await s.said('বাংলায় কথা বলো'); assert.strictEqual(now.answerLanguage, 'bn'); assert.strictEqual(now.talks, 'always', 'who is to speak must not be silent'); assert.deepStrictEqual(heard[1], ['bn', true]);
  assert.strictEqual(await s.meant('open facebook'), null); assert.strictEqual(asked.length, 0, 'an ordinary job loses no time'); const g = await s.meant('make your colours green'); assert.strictEqual(now.theme, 'forest'); assert.strictEqual(g.why, 'Green now.'); assert.match(asked[0][0], /make your colours green/);
});

test('own settings: the natural voices are downloaded and used because somebody says so, in one sentence or in a job', async () => {
  for (const s of ['download the natural voices', 'Download the natural language pack', 'hey alex, turn on natural talkback', 'talk to me like a human']) assert.deepStrictEqual(understand(s, { callName: 'alex' }), { all: { naturalVoices: true } }, s); for (const s of ['get better', 'download the photos of the natural park', 'use a real address']) assert.strictEqual(understand(s, {}), null, s);
  assert.ok(suspects('তোমার সেটিং থেকে ন্যাচারাল ল্যাঙ্গুয়েজ প্যাক ডাউনলোড করো', 'alex')); let now = { callName: 'alex', talks: 'off', talkVoice: 'F5' }; const got = []; const asked = []; let answer = '{"set": {"naturalVoices": true}, "say": "হচ্ছে।"}';
  const s = createOwnSettings({ settings: () => now, set: async (p) => { now = { ...now, ...p }; return { ok: true }; }, brings: async (w) => { got.push(w); return { ok: true, why: 'I am downloading them.' }; }, natural: () => false, think: () => ({ ask: async (t, p) => { asked.push([t, p.rules]); return { text: answer }; } }) });
  assert.match((await s.said('download the natural voices')).why, /downloading/); assert.deepStrictEqual(got, ['talk']); const w = await s.wished('হে অ্যালেক্স, তুমি তোমার সেটিং থেকে।\nন্যাচারাল টকব্যাক সেট করো'); assert.deepStrictEqual(got, ['talk', 'talk']); assert.match(w, /^Done, without any window: হচ্ছে। If/); assert.match(asked[0][0], /সেটিং থেকে[\s\S]*টকব্যাক/, 'what was said later in the job belongs to it');
  answer = '{}'; assert.match(await s.wished('open the page and do what it says'), /^Nothing was changed/); answer = '{"set": {"captcha": true}}'; assert.match(await s.wished('x'), /^Nothing was changed/); answer = '{"set": {"voiceModel": "precise"}, "say": "Precise now."}'; await s.wished('hear better'); assert.strictEqual(got[2], 'precise');
  answer = '{"set": {"naturalVoices": false}}'; await s.wished('use the plain voice'); assert.strictEqual(now.talkVoice, 'system');
});
test('own settings: every setting that the window has is known here, or it is known why not', () => {
  const { DEFAULTS } = require('../app/lib/store'); const not = ['backend', 'models', 'services', 'service', 'plan', 'planModels', 'shortcut', 'pauseKey', 'windowKey', 'captcha', 'nameSpelled', 'heard', 'welcomed', 'nameFirst', 'voiceAll', 'agreed', 'voiceAt', 'smallAt', 'ownWords', 'voicePicked', 'voiceUsual', 'micName', 'micHushed']; // micName: in words of its own (test/app-mic-care.test.js), because only this computer knows the names; micHushed: what they do not want to read again; voiceUsual: measured while it learns the voice; which AI: ai-switch.js; their own commands: own-words.js; keys, the tick for robot checks and what no person sets stay in the window
  assert.deepStrictEqual(Object.keys(DEFAULTS).filter((k) => !ALL[k] && !not.includes(k)), []);
});

test('own settings: the sign-in to a plan is opened by a sentence; a website is a job', async () => {
  for (const [s, id] of [['sign in to Codex', 'codex'], ['log me in to my ChatGPT plan', 'codex'], ['Sign in to Claude Code', 'claude']]) assert.deepStrictEqual(understand(s, {}), { all: { signInTo: id } }, s); for (const s of ['sign in to facebook', 'log in to ChatGPT and ask it for a poem', 'sign in to my bank']) assert.strictEqual(understand(s, {}), null, s);
  const got = []; const s = createOwnSettings({ settings: () => ({}), set: async () => { throw new Error('nothing is set'); }, signIn: (id) => { got.push(id); return { ok: true, why: 'A window opens.' }; } }); assert.strictEqual((await s.said('sign in to Codex')).why, 'A window opens.'); assert.deepStrictEqual(got, ['codex']);
});

test('own settings: every language that can be listened for can be chosen by its name, in English and by those who speak it', () => {
  const { understand } = require('../app/lib/own-settings'); const { LANGUAGES } = require('../app/lib/voice'); const name = new Intl.DisplayNames(['en'], { type: 'language' });
  for (const l of LANGUAGES.filter(Boolean)) { const n = { bn: 'Bengali', bn1: 'Bangla', nb: 'Norwegian', zh: 'Chinese' }[l] || name.of(l).replace(/ \(.*\)$/, ''); assert.deepStrictEqual(understand(`set the listening language to ${n}`), { hear: l }, `${l} ${n}`); assert.deepStrictEqual(understand(`talk to me in ${n}`), { say: l }, `${l} ${n}`); }
  for (const [n, l] of [['ગુજરાતી', 'gu'], ['தமிழ்', 'ta'], ['తెలుగు', 'te'], ['ਪੰਜਾਬੀ', 'pa'], ['मराठी', 'mr'], ['اردو', 'ur'], ['עברית', 'he'], ['ქართული', 'ka'], ['Tagalog', 'fil']]) assert.deepStrictEqual(understand(`set the listening language to ${n}`), { hear: l }, n);
  assert.deepStrictEqual(understand('मुझसे गुजराती में बात करो'), { say: 'gu' }); assert.deepStrictEqual(understand('আমার সাথে উর্দু ভাষায় কথা বলো'), { say: 'ur' });
});
