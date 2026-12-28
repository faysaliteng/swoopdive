'use strict';
require('./helpers/seal');
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { sexOf, voiceFor } = require('../app/lib/name-voice'); const { VOICES } = require('../app/lib/mouth'); const { createStore } = require('../app/lib/store');
const sex = (id) => (VOICES.find((v) => v.id === id) || {}).sex; const seal = { isEncryptionAvailable: () => false };
test('a name tells whether the voice is a man\'s or a woman\'s, and an unknown one changes nothing', () => {
  assert.strictEqual(sexOf('Alex'), 'Male'); assert.strictEqual(sexOf('José'), 'Male'); assert.strictEqual(sexOf('মিনু'), 'Female'); assert.strictEqual(sexOf('SwoopDive'), ''); assert.strictEqual(sexOf(''), '');
  assert.strictEqual(sex(voiceFor('alex', 'F5', VOICES)), 'Male'); assert.strictEqual(voiceFor('alex', 'M2', VOICES), 'M2'); assert.strictEqual(voiceFor('Kirin', 'F3', VOICES), 'F3');
});
test('the voice goes with the name until the user has chosen one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'name-voice-')); const make = () => createStore({ dir, safeStorage: seal }); let s = make(); s.set({ callName: 'Alex' }); assert.strictEqual(sex(s.settings().talkVoice), 'Male'); s.set({ callName: 'Maria' }); assert.strictEqual(sex(s.settings().talkVoice), 'Female');
  s.set({ talkVoice: 'F2' }); s.set({ callName: 'Alex' }); assert.strictEqual(s.settings().talkVoice, 'F2', 'what was chosen stays');
  const old = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')); delete old.voicePicked; fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ ...old, talkVoice: VOICES[0].id })); s = make(); assert.strictEqual(sex(s.settings().talkVoice), 'Male', 'settings from before this version'); fs.rmSync(dir, { recursive: true });
});
